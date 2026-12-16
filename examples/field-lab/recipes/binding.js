// 使用同一源刻求分镜和画面；机位只改变观察点。
import { add, sub, mul, dot, norm, cross, mix, clamp, sm, cut, hex, TAU, rand } from '../math.js';
import { loadShaders, program, buffer } from '../renderer.js';

export async function open(screenOut) {
  const sh = await loadShaders({
    screen: 'screen.vert',
    space: 'trail.vert',
    world: 'caster-scene.frag',
    air: 'binding-trail.frag',
    copy: 'binding-light.frag',
  });

  const O = [0, 0, 0],
    Y = [0, 1, 0],
    below = [0, -20, 0],
    P = (x, z, y = 0) => [x, y, z],
    lift = (a, h) => add(a, [0, h, 0]),
    len = (a) => Math.hypot(...a),
    unit = (a) => (len(a) < 1e-6 ? Y : norm(a)),
    rad = (a, r = 1) => P(Math.cos(a) * r, Math.sin(a) * r),
    frac = (x) => x - Math.floor(x);

  const cv = document.createElement('canvas');
  cv.width = screenOut.width;
  cv.height = screenOut.height;
  const gl = cv.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true });
  if (!gl) throw Error('需要启用 WebGL 2');
  const scene = program(gl, '石庭', sh.screen, sh.world),
    chunk = program(gl, '光迹', sh.space, sh.air),
    copy = program(gl, '底图', sh.screen, sh.copy),
    bg = buffer(gl, 2, 0);
  const vao = gl.createVertexArray(),
    vbo = gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  let stride = 0;
  [3, 4, 3].forEach((n, i) => {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, n, gl.FLOAT, false, 40, stride);
    stride += 4 * n;
  });
  gl.bindVertexArray(null);
  let oldScene = '';

  // 视觉排练使用源刻，分支只选择镜头脚本，不模拟服务器命中。
  const state = {
    route: 0,
    view: 0,
    tick: 0,
    playing: true,
    rate: 12,
    day: 0,
    wall: 0,
    quiet: 0,
    lighting: 1,
    body: 1,
    hud: 1,
    blank: 0,
    loop: 1,
    needed: 8,
  };
  const keys = [],
    at = (x, a, b) => clamp((x - a) / (b - a), 0, 1),
    ease = (x) => 1 - (1 - clamp(x, 0, 1)) ** 3;
  const routes = ['主动挣脱', '移步躲开', '自然到期', '施法者消失', '手动 A / D', '预警中断'],
    views = ['斜侧全景', '受控者视角', '近看锁链', '正顶纹路', '施法者近景', '低位掠视', '施法侧视'];
  function progress(s, t) {
    let last = -100,
      n = 0,
      key = '',
      ended = 154,
      events = [];
    const attempt =
      s.route === 4
        ? keys
        : s.route === 0
          ? Array.from({ length: s.needed }, (_, i) => [46 + i * 5, i % 2 ? 'D' : 'A'])
          : [];
    for (const [time, k] of attempt) {
      if (time > t || time >= 154) break;
      if (time < 34 || k === key || time - last < 1.5) continue;
      n = Math.max(0, n - Math.max(0, time - last - 14) / 100) + 1 / s.needed;
      key = k;
      last = time;
      events.push(time);
      if (n >= 1 - 1e-6) {
        n = 1;
        ended = time;
        break;
      }
    }
    return {
      value: Math.max(0, n - Math.max(0, Math.min(ended, t) - last - 14) / 100),
      last,
      key,
      ended,
      events,
    };
  }
  function snap(s = state) {
    const t = s.tick,
      r = s.route,
      step = progress(s, t),
      stop = r === 0 ? 46 + (s.needed - 1) * 5 : r === 3 ? 77 : r === 5 ? 25 : r === 1 ? 34 : step.ended,
      hit = r !== 1 && r !== 5 && t >= 34,
      age = t - 34,
      rel = t - stop,
      held = hit && rel < 0,
      end = stop + 21,
      clear = t >= stop + 16,
      markPower = sm(0, 6, t) * cut(20, 31, t),
      peak = sm(27, 32, t) * cut(32, 34, t),
      bossPower = sm(0, 8, t) * (0.34 + 0.33 * sm(13, 30, t) + 0.33 * peak) * cut(32, 34, t),
      release = cut(0, 16, rel),
      sealPower = hit ? sm(0.7, 2.55, age) * release : 0,
      boom = hit ? sm(-0.3, 1.35, age) * cut(1.35, 6.7, age) : 0,
      pin = held ? cut(0, 4.5, t - step.last) : 0,
      off = s.blank ? 0 : 1,
      pre = r === 5 ? cut(25, 31, t) : 1,
      player = P(r === 1 ? -1.97 * sm(22, 35, t) : 0, 0),
      owner = P(0, -5.9),
      raise = sm(1, 26, t) * cut(33, 46, t);
    let phase =
      t < 20
        ? '锁定 · 粒雾聚拢'
        : t < 30
          ? '封印 · 向掌心聚光'
          : t < 32.4
            ? '施法 · 峰值'
            : t < 34
              ? '施法 · 引线'
              : !hit
                ? '闪避成功'
                : age < 4
                  ? '命中 · 成阵'
                  : '禁锢 · 链环升起';
    if (rel >= 0 && r !== 1)
      phase =
        r === 5
          ? '前摇取消'
          : rel >= 16
            ? '退场完成'
            : (r === 3 ? '施法中断' : r === 2 || stop === 154 ? '自然到期' : '挣脱成功') + ' · 消散';
    return {
      t,
      r,
      step,
      stop,
      hit,
      age,
      rel,
      held,
      end,
      clear,
      markPower: markPower * pre * off,
      peak: peak * pre * off,
      bossPower: bossPower * pre * off,
      release,
      sealPower: sealPower * off,
      boom: boom * off,
      pin: pin * off,
      player,
      owner,
      raise: r === 5 ? raise * pre : raise,
      phase,
      showOwner: +(!(r === 3 && rel >= 0) && !!s.body),
    };
  }
  function camera(s) {
    const { player: a, owner: b, age, rel } = s,
      v = state.view;
    let eye = P(7.8, 3.75, 3.96),
      look = P(0, -2.52, 1.08),
      lens = 0.389,
      guard = 0,
      show = true;
    if (v === 1) {
      const f = s.hit ? sm(0, 7, age) * cut(4, 13, rel) : 0;
      eye = add(a, P(1.29 * f, 5.44 * f, 1.62 + 2.23 * f));
      look = mix(lift(b, 1.62), P(-0.18, -0.95, 0.39), f);
      lens = 0.635 - 0.145 * f;
      guard = 1;
      show = f > 0.255;
    }
    if (v === 2) {
      eye = P(3.01, 4.95, 2.76);
      look = P(0, 0, 0.72);
      lens = 0.394;
    }
    if (v === 3) {
      eye = P(0, 0.002, 7.2);
      look = O;
      lens = 0.36;
    }
    if (v === 4) {
      eye = add(b, P(1.83, 5.55, 2.22));
      look = lift(b, 1.75);
      lens = 0.396;
    }
    if (v === 5) {
      eye = P(1.2, 5.16, 1.03);
      look = P(0, 0, 1.0);
      lens = 0.364;
    }
    if (v === 6) {
      eye = P(-8.32, -2.95, 2.64);
      look = P(0, -2.04, 1.35);
      lens = 0.345;
    }
    const fw = unit(sub(look, eye)),
      rt = unit(cross(fw, Y)),
      up = cross(rt, fw);
    return { eye, fw, rt, up, lens, guard, show };
  }

  // 一条边线同时贡献窄光芯和外晕，所有世界层沿同一深度裁切。
  const plum = hex('7135ff'),
    lilac = hex('ae80ff'),
    ice = hex('81dcff'),
    milk = hex('fff2ed'),
    gold = hex('ffc677'),
    silver = hex('e1d5ff');
  function compose(s, cam) {
    const { t, age: u, rel: v, player: a, owner: b, markPower: m, bossPower: g, peak, pin, boom, release } = s,
      q = !!state.quiet,
      A = [];
    if (state.blank) return A;
    function quad(a, b, d, e, color, alpha, type = 0) {
      if (alpha <= 0.001) return;
      for (let [x, u, v] of [
        [a, -1, -1],
        [b, -1, 1],
        [d, 1, 1],
        [a, -1, -1],
        [d, 1, 1],
        [e, 1, -1],
      ])
        A.push(...x, ...color, alpha, u, v, type);
    }
    function line(a, b, w, color = lilac, al = 1, flat = false, type = 0) {
      let diff = sub(b, a),
        side = mul(unit(cross(diff, flat ? Y : sub(cam.eye, mix(a, b, 0.5)))), w);
      quad(sub(a, side), add(a, side), add(b, side), sub(b, side), color, al, type);
    }
    function stroke(pts, w, color, al, flat = false, type = 0) {
      for (let j = 1; j < pts.length; j++) {
        let a = pts[j - 1],
          b = pts[j];
        line(mix(a, b, -0.026), mix(a, b, 1.026), w, color, al, flat, type);
      }
    }
    function halo(a, r, col, al, flat = false, y = r, star = false) {
      if ((q && !star) || (flat && !state.lighting)) return;
      let u = mul(flat ? P(1, 0) : cam.rt, r),
        v = mul(flat ? P(0, 1) : cam.up, y);
      quad(
        sub(sub(a, u), v),
        add(sub(a, u), v),
        add(add(a, u), v),
        sub(add(a, u), v),
        col,
        al,
        flat ? 3 : star ? 4 : 1
      );
    }

    const ray = (a, b, w, c, p, flat = false) => {
      if (p < 0.002) return;
      if (!q) line(a, b, w * 3.4, plum, p * 0.31, flat);
      line(a, b, w, c, p, flat);
    };
    function point(a, r, c, f) {
      halo(a, r * 3, c, f * 0.26);
      halo(a, r, c, f, false, r, true);
    }
    function flare(o, size, al) {
      if (q) halo(o, size * 0.32, silver, al, false, size * 0.32, true);
      halo(o, 1.45 * size, plum, al * 0.58);
      halo(o, 0.64 * size, lilac, 0.78 * al);
      halo(o, 0.3 * size, milk, al);
      halo(o, 1.72 * size, silver, al * 0.72, false, 0.045 * size);
      halo(o, 0.049 * size, milk, 0.87 * al, false, 0.68 * size, true);
    }
    function burst(o, age, count, r, life, seed, col) {
      if (age < 0 || q || age > life) return;
      for (let j = 0; j < count; j++) {
        const k = seed + j * 107,
          l = life * (0.52 + 0.48 * rand(k + 1)),
          f = age / l;
        if (f >= 1) continue;
        let dir = unit(lift(rad(rand(k) * TAU), rand(k + 3) * 1.8 - 0.72)),
          pt = add(o, mul(dir, r * (0.45 + 0.55 * rand(k + 4)) * ease(f)));
        pt[1] -= f * f * 0.3;
        let alpha = cut(0.16, 1, f);
        line(
          pt,
          add(pt, mul(dir, 0.012 + r * 0.17 * (1 - f) ** 2)),
          0.015 + 0.015 * rand(k + 6),
          col,
          0.93 * alpha
        );
        point(pt, 0.032, col, 0.75 * alpha);
      }
    }
    // 锁定时只有身侧飘雾与向上旋散的光子，第一人称给两侧视野留出近端提示。
    if (m > 0) {
      const fp = cam.guard > 0 && !cam.show;
      for (let k = 0; k < 46; k++) {
        let id = 23 + k * 93,
          ph = frac(rand(id) + t * (0.018 + 0.02 * rand(id + 1))),
          ang = rand(id + 3) * TAU + ph * 1.53,
          h = 0.24 + 1.94 * ph,
          r = 0.41 + 0.35 * rand(id + 2) + ph * 0.17,
          pt = lift(add(a, rad(ang, r)), h),
          al = m * Math.sin(ph * Math.PI);
        if (fp) {
          let dist = 0.52 + 0.45 * rand(id + 8);
          pt = add(
            cam.eye,
            add(
              mul(cam.fw, dist),
              add(
                mul(cam.rt, (k % 2 ? 1 : -1) * dist * cam.lens * (1.04 + rand(id + 6) * 0.88)),
                mul(cam.up, dist * cam.lens * (ph * 2.55 - 1.32))
              )
            )
          );
        }
        if (k % 3 === 0) halo(pt, fp ? 0.16 : 0.33, lilac, 0.33 * al, false, fp ? 0.33 : 0.65);
        else {
          let len = fp ? 0.024 : 0.068;
          ray(pt, lift(pt, len), fp ? 0.009 : 0.022, k % 4 ? ice : milk, al);
          point(pt, fp ? 0.014 : 0.044, silver, al);
        }
      }
      if (!fp)
        for (let side of [-1, 1]) {
          for (let i = 0; i < 19; i++) {
            let f = i / 19,
              pt = (k) =>
                lift(
                  add(a, rad(k * 1.98 + t * 0.11 + side * 1.54, 0.66 + 0.12 * Math.sin(k * 5))),
                  0.28 + 1.66 * k
                );
            ray(pt(f), pt(f + 0.055), 0.028, lilac, 0.64 * m * Math.sin(Math.PI * f));
          }
        }
    }
    // 先在双掌间蓄势，随后将能量压进出手掌心。最高亮度保留在施法前。
    const releaseHand = add(b, P(-0.704, 0.892 + 0.135 * s.raise, 1.64 + 0.79 * s.raise));
    const converge = sm(23, 32.4, t),
      castHue = mix(lilac, [1, 0.67, 0.24], converge);
    const center = mix(add(b, P(0, 1.04, 2.08 + 0.35 * s.raise)), releaseHand, converge);
    if (g > 0) {
      for (let side of [-1, 1]) {
        const hand = add(b, P(side * 0.703, 0.89, 1.64 + 0.79 * s.raise)),
          own = g * (side > 0 ? 1 - 0.76 * converge : 1 - 0.34 * converge);
        flare(hand, 0.41 + g * 0.18, own * 1.08 * (1 - 0.87 * converge));
        for (let i = 0; i < (q ? 8 : 30); i++) {
          const k = 991 + side * 183 + i * 7,
            f = frac(t * 0.038 + rand(k)),
            ang = rand(k + 2) * TAU + f * 2.5,
            pt = add(hand, lift(rad(ang, (1 - f) * (0.5 + rand(k + 4))), (0.5 - rand(k + 6)) * 1.85 * (1 - f)));
          point(pt, 0.025 + 0.048 * f, i % 3 ? lilac : gold, own * sm(0, 0.24, f));
          line(pt, mix(pt, hand, 0.17), 0.021, ice, own * 0.53);
        }
        for (let h = 0; h < 3; h++) {
          const track = (f) =>
            lift(
              mix(hand, center, f),
              (0.19 * h - 0.18) * Math.sin(Math.PI * f) + 0.043 * Math.sin(f * 9 + t * 0.65 + h)
            );
          for (let i = 0; i < 12; i++)
            ray(
              track(i / 12),
              track((i + 1) / 12),
              0.025 + h * 0.009,
              h === 1 ? milk : lilac,
              g *
                sm(10, 27, t) *
                (0.41 + 0.26 * Math.sin(i * 0.54 - t * 0.8 + h)) *
                (side < 0 ? 1 - converge : 1 - 0.95 * converge)
            );
        }
      }
      const charge = g * sm(11, 27, t),
        pulse = charge * (0.32 + 0.68 * peak),
        aspect = cam.guard ? 0.8 : 1;
      flare(center, 0.48 + 0.37 * peak, charge * (1 - 0.91 * converge));
      // 斜向光须从外向内收束，消去后剩下温暖的紧实亮核。
      if (t > 19) {
        const flareIn = sm(19, 26, t) * cut(30.4, 32.7, t) * g;
        for (let i = 0; i < (q ? 4 : 7); i++) {
          const id = 704 + i * 83,
            ang = i * 2.399 + 0.31 * rand(id) + 0.046 * t,
            span = (0.67 + 0.66 * rand(id + 8)) * (1 - 0.53 * peak);
          const pos = (f) => {
            const u = ang + 0.36 * Math.sin(f * 4 + 0.17 * t + i) + 0.11 * Math.sin(10 * f + i) + 0.12 * f;
            return add(center, add(mul(cam.rt, span * f * Math.cos(u)), mul(cam.up, span * f * Math.sin(u))));
          };
          for (let j = 0; j < 13; j++) {
            const f = j / 13,
              amp = flareIn * (1 - f) * (0.4 + 0.6 * sm(0.38, 1, frac(f + t * 0.143 + rand(id))));
            ray(pos(f), pos(f + 0.08), 0.013 + 0.025 * (1 - f), mix(castHue, lilac, f), amp);
            if (!q) line(pos(f), pos(f + 0.08), 0.16, lilac, 0.14 * amp);
          }
        }
        halo(center, 1.57, castHue, pulse * 0.7 * aspect);
        halo(center, 0.73, castHue, 0.95 * pulse);
        halo(center, 0.255, milk, 1.44 * pulse, false, 0.29, true);
        if (!q && converge > 0.3) halo(lift(b, 0.03), 2.65, castHue, 0.31 * pulse, true);
      }
    }
    // 出手指向已锁定的上身高度。闪避时绝不跟随已经侧移的目标。
    if (t > 32.4 && t < 45 && s.r !== 5) {
      const miss = s.r === 1,
        goal = lift(O, 1.43),
        src = releaseHand;
      const front = at(t, 32.4, 34),
        arcAge = Math.max(0, t - 34),
        decay = sm(1.2, 10, arcAge);
      const power = sm(32.4, 32.9, t) * (miss ? cut(33.58, 34, t) : cut(3.7, 9.7, arcAge));
      const bend = sm(33.55, 36.5, t),
        flow = Math.min(5, arcAge) - 0.5 * (1 - front),
        n = q ? 42 : 86;
      const mid = (f, k = 0) => {
        const w = Math.sin(Math.PI * f),
          p = f * TAU,
          angle = p * 2.75 - flow * 0.39;
        const curl =
          0.088 * Math.sin(2.15 * p + 0.4 - flow * 0.4) +
          0.048 * Math.sin(p * 5.6 + 0.37 * flow) +
          0.02 * Math.sin(p * 14.5 - flow * 0.7);
        const loop = Math.exp(-Math.pow((f - 0.69) * 6, 2));
        const shift = w * (0.065 * Math.cos(p * 2.74 + flow * 0.35) + 0.08 * k * Math.cos(angle));
        const h =
          w *
          (0.14 +
            0.19 * Math.sin(p * 1.39 - flow * 0.15) +
            0.135 * Math.cos(angle * 1.3) * k +
            curl * (0.55 + bend));
        return add(
          mix(src, goal, f),
          P(
            shift * (0.19 + 0.81 * bend),
            -0.16 * loop * Math.sin(9 * p + 0.2 * flow) * bend,
            h * (0.18 + 0.82 * bend) + 0.15 * loop * Math.cos(9 * p + 0.2 * flow) * bend
          )
        );
      };
      const guardAt = (f) =>
        cam.guard
          ? (0.17 + 0.62 * sm(1, 4.5, u)) * cut(0.63 + 0.27 * sm(1, 4, u), 0.95 + 0.05 * sm(1, 4, u), f)
          : 1;
      if (power > 0) {
        const handGlow = power * cut(0.45, 4.1, arcAge),
          warm = [1, 0.63, 0.295];
        halo(src, 1.35, warm, handGlow * 0.55);
        halo(src, 0.54, warm, handGlow * 0.86);
        halo(src, 0.23, milk, handGlow * 1.3, false, 0.22, true);
        // 波纹在手掌周围向外放散，露出细小的余火。
        if (!q && u > 0 && !miss) {
          for (let l = 0; l < 3; l++) {
            const arcPos = (f) => {
              let ang = (l * TAU) / 3 + 1.76 * f + 0.15 * u,
                r = (0.126 + 0.52 * ease(u / 5)) * (1 + 0.057 * Math.sin(ang * 6 - 0.45 * u));
              return add(src, add(mul(cam.rt, Math.cos(ang) * r), mul(cam.up, Math.sin(ang) * r)));
            };
            for (let j = 0; j < 18; j++) {
              const f = j / 18,
                amp = Math.sin(f * Math.PI) * sm(0, 0.92, u) * cut(1.6, 5.3, u);
              line(arcPos(f), arcPos(f + 0.06), 0.115, plum, 0.31 * amp);
              line(arcPos(f), arcPos(f + 0.06), 0.037, lilac, 0.58 * amp);
            }
          }
          burst(src, u, 16, 0.89, 6.4, 6581, gold);
        }

        for (let i = 0; i < n; i++) {
          const f = i / n;
          if (f >= front) break;
          let end = Math.min(front, (i + 1.25) / n);
          const seed = rand(390 + i),
            breakup = cut(0.23 + seed * 0.49, 0.74 + seed * 0.25, decay);
          const width = 0.034 + 0.018 * Math.sin(6 * TAU * f - 0.48 * flow) + 0.026 * seed;
          const g =
            power *
            guardAt(f) *
            breakup *
            cut(0.12 + f * 5, 2.52 + 6.8 * f, arcAge) *
            (0.8 + seed * 0.33) *
            cut(0.4 + 0.4 * f, 1.0, decay);
          if (g < 0.003) continue;
          const x = mid(f),
            y = mid(end);
          if (!q) {
            line(x, y, width * 5.3, plum, g * 0.24);
            line(x, y, width * 2.4, lilac, 0.43 * g);
          }
          ray(
            x,
            y,
            width,
            mix(mix(milk, gold, 0.6 * cut(0.05, 0.46, f)), lilac, 0.22 + 0.19 * Math.sin(f * 19)),
            g * 1.08
          );
          if (!q && i % 2 === 0) {
            for (const k of [-1, 1]) {
              line(mid(f, k), mid(end, k), 0.022, k > 0 ? silver : lilac, g * (0.26 + 0.48 * seed));
            }
          }
          if (i % 8 === 0) point(x, 0.06, silver, g * 0.95);
        }
        if (front < 1) flare(mid(front), 0.53, guardAt(front) * power);
      }
      // 亮线从掌侧开始瓦解。游离光点停留在旧轨迹上，飞散后逐个熄灭。
      if (!q && !miss && u >= 0) {
        for (let i = 0; i < 214; i++) {
          const id = 9000 + i,
            f = rand(id + 57),
            ttl = 3.5 + rand(id) * 6.5,
            fraction = at(u, 0, ttl),
            angle = rand(7 + id) * TAU;
          const g =
            guardAt(f) *
            sm(0, 0.9, u) *
            cut(0.4, 1, fraction) *
            (0.36 + 0.64 * sm(0.08, 0.58, f)) *
            (0.3 + rand(id + 141) * 0.64);
          if (g < 0.002) continue;
          let drift = (0.014 + rand(id + 645) * 0.35) * (fraction ** 2 + 0.05),
            p = add(
              mid(f, 0.62 * Math.sin(angle)),
              P(Math.cos(angle) * drift, drift * 0.25, Math.sin(angle) * drift - 0.05 * fraction * fraction)
            );
          const d = unit(sub(mid(f + 0.012), mid(f)));
          line(p, add(p, mul(d, 0.008 + 0.076 * (1 - fraction) ** 2)), 0.016 + rand(id + 20) * 0.017, ice, g);
          point(p, 0.018 + 0.026 * rand(id + 17), i % 4 ? lilac : milk, g);
        }
        // 薄金色回旋丝贴近受击点，横芒仅维持命中瞬间。
        for (let k = 0; k < 4; k++) {
          const curl = (f) =>
            lift(
              add(
                mid(1 - f * 0.32),
                P(0.1 * Math.sin(f * 8 + 0.6 * k), 0.24 * Math.sin(f * 6 + k * 0.12), 0.05)
              ),
              Math.sin(f * Math.PI) * (0.38 + 0.73 * sm(1, 5, u) - 0.1 * k)
            );
          for (let i = 0; i < 31; i++) {
            let f = i / 31,
              vis =
                sm(0.4 + f, 1.8 + f, u) *
                cut(3.4 + f, 7.6 + f, u) *
                Math.sin(f * Math.PI) *
                guardAt(1 - 0.28 * f);
            if (vis > 0) ray(curl(f), curl(f + 0.033), 0.036 + k * 0.005, k % 2 ? milk : gold, 0.23 * vis);
          }
        }
      }
    }
    if (!s.hit || s.clear) return A;
    const torso = lift(a, 1.34),
      near = cam.guard ? 0.27 + 0.73 * sm(1.8, 4.1, u) : 1;
    if (boom > 0 && (!cam.guard || u >= 1.72)) {
      flare(add(torso, mul(unit(sub(cam.eye, torso)), 0.44)), 1.21, boom * near);
      for (let i = 0; i < 44; i++) {
        const pt = (k) =>
          add(torso, mul(add(mul(cam.rt, Math.cos(k)), mul(cam.up, Math.sin(k))), 0.19 + 1.46 * ease(u / 6)));
        ray(pt((i * TAU) / 44), pt(((i + 1) * TAU) / 44), 0.062, ice, boom * 0.43 * near);
      }
    }
    if (!cam.guard || u >= 1.72) burst(torso, u, 60, 1.9, 11, 162, silver); // 亮核之后迅速压向脚下。保留游戏视角中心的亮度余量。
    const pop = sm(0.3, 1.7, u) * cut(2.4, 6.8, u),
      sparks = pop * (cam.guard ? 0.33 : 1);
    if (u < 7) {
      const hitAt = lift(a, 1.47),
        impact = boom * (cam.guard ? 0.12 : 1),
        r = 0.36 + 1.78 * ease(u / 3.9);
      if (!cam.guard || u > 1.7) {
        halo(hitAt, 3.1, plum, impact * 0.65, false, 1.9);
        halo(hitAt, 3.54, lilac, impact * 0.96, false, 0.044);
        halo(hitAt, 2.87, milk, impact * 0.66, false, 0.018);
        halo(lift(a, 1.28), 0.35, milk, 0.6 * sparks, false, 2.7);
      }
      if (u > 0.3) {
        const ground = lift(a, 0.058),
          intensity = sm(0.3, 0.94, u) * cut(1.6, 4, u) * (cam.guard ? 0.62 : 1);
        halo(ground, 2.96, plum, sparks * 0.62, true);
        for (let i = 0; i < 60; i++) {
          let d = (i / 60) * TAU,
            x = add(ground, rad(d, r)),
            y = add(ground, rad(d + 0.108, r));
          ray(x, y, 0.062, mix(lilac, milk, 0.72), intensity * (0.66 + 0.25 * Math.sin(5 * d)), true);
          if (i % 3 === 0)
            line(
              add(ground, rad(d, r * 0.82)),
              add(ground, rad(d, r * 1.08)),
              0.047,
              lilac,
              0.55 * intensity,
              true
            );
        }
      }
    }
    if (u <= 0.65) return A;
    // 矩形光雾的下沿锁在阵纹，横向流动和上升分开计算。正顶视角以地表晕光为主。
    function curtain(c, side, w, height, color, power, kind = 5, drift = 0) {
      if (power < 0.002 || height <= 0) return;
      const dx = mul(side, w),
        top = add(lift(c, height), mul(side, drift));
      quad(sub(c, dx), sub(top, dx), add(top, dx), add(c, dx), color, power, kind);
    }
    const sweepMist = (p, side, width, h, amount, phase, burst = false) => {
      if (amount < 0.004) return;
      const warmth = 0.75 * pop + 0.1 * (1 + Math.sin(phase));
      const color = mix([0.49, 0.34, 0.94], [1, 0.63, 0.32], warmth);
      const nudge = 0.06 * Math.sin(t * 0.19 + phase);
      curtain(p, side, width, h, color, amount * (q ? 0.67 : 0.83), burst ? 5 : 6, nudge);
      if (q) return;
      curtain(p, side, width * 0.45, h * 0.82, mix(silver, milk, warmth), amount * 0.5, 5, nudge * 0.38);
      halo(p, width * 1.32, color, amount * 0.58, true);
      halo(lift(p, 0.11 * h), width * 0.97, lilac, 0.18 * amount, false, h * 0.66);
    };

    // 地面留白，外方内链。亮段沿周长越过角点，消散只拆解已有轮廓。
    const square = 1.55,
      corner = (i) => P((i === 0 || i === 3 ? -1 : 1) * square, (i < 2 ? -1 : 1) * square, 0.042),
      rise = s.sealPower,
      fade = sm(0, 12, v),
      hold = Math.min(t, s.stop),
      theta = frac((hold - 34) / 104),
      al = (t) => cut(1 + 4 * t, 7 + 6 * t, v),
      appear = sm(0.68, 2.68, u);
    function sealLine(start, end, w, c, int) {
      ray(start, end, w, c, int, true);
    }
    for (let j = 0; j < 4; j++) {
      const base = corner(j),
        next = corner((j + 1) % 4),
        axis = unit(sub(next, base)),
        inward = unit(mul(add(next, base), -1)),
        color = pin > 0 && s.step.events.length % 4 === j ? gold : silver;
      const pos = (k, l) => add(base, add(mul(axis, k), mul(inward, l)));
      for (let i = 0; i < 40; i++) {
        let f = i / 40,
          d = frac(theta * 2 - (f + j) * 0.5),
          shade = al(rand(i * 27 + j)),
          power = shade * sm(f * 0.67, f * 0.67 + 0.33, appear),
          head = cut(0.0, 0.115, d),
          p = power * (0.67 + head * 0.42 + pop * 0.41);
        if (Math.abs(f - 0.5) < 0.039) continue;
        sealLine(
          pos(f * 3.1, 0),
          pos((f + 0.0255) * 3.1, 0),
          0.032 + head * 0.031 + pop * 0.019,
          mix(color, milk, pop),
          p
        );
        if (!q && i % 10 < 6 && i > 3 && i < 37)
          sealLine(pos(f * 3.1, 0.074), pos((f + 0.0255) * 3.1, 0.074), 0.013, lilac, p * 0.59);
        if (head > 0.4) halo(pos(f * 3.1, 0), 0.19, lilac, 0.21 * power, true);
      }
      const symbol = (path, w, c, p) => {
        for (let i = 1; i < path.length; i++) sealLine(pos(...path[i - 1]), pos(...path[i]), w, c, p);
      };
      let lit = rise * cut(4, 14, v) * (1 + 0.29 * sm(-0.1, 1.6, v) * cut(1.6, 4, v)),
        flame = lit * (0.61 + 0.14 * Math.sin(t * 0.233 + 1.57 * j) + 0.13 * pin);
      symbol(
        [
          [1.33, 0],
          [1.55, -0.128],
          [1.77, 0],
          [1.55, 0.128],
          [1.33, 0],
        ],
        0.025,
        color,
        lit * 0.95
      );
      symbol(
        [
          [1.55, -0.19],
          [1.55, 0.035],
          [1.43, 0.18],
          [1.55, 0.265],
          [1.67, 0.18],
          [1.61, 0.13],
        ],
        0.022,
        lilac,
        lit
      );
      for (const flip of [false, true]) {
        const cornerpath = [
          [-0.18, 0.03],
          [0.0, 0.21],
          [0.25, 0.21],
          [0.37, 0.095],
          [0.46, 0.095],
        ];
        symbol(flip ? cornerpath.map(([x, y]) => [y, x]) : cornerpath, 0.023, silver, lit * 0.8);
      }
      symbol(
        [
          [-0.18, 0],
          [0, -0.18],
          [0.18, 0],
          [0, 0.18],
          [-0.18, 0],
        ],
        0.026,
        ice,
        lit
      );
      const flameCenter = lift(base, 0.02);
      halo(flameCenter, 0.84, plum, 0.36 * flame, true);
      halo(lift(base, 0.21), 0.28, lilac, 0.33 * flame, false, 0.82);
      point(lift(base, 0.047), 0.12, milk, flame);
      for (let i = 0; i < (q ? 2 : 13); i++) {
        let seed = i + 97 * j,
          phase = frac(hold * (0.016 + 0.009 * rand(seed + 4)) + rand(seed)),
          h = (0.25 + 0.89 * rand(seed + 12)) * (0.48 + 0.56 * phase),
          width = 0.023 + rand(seed + 10) * 0.04,
          loc = add(flameCenter, rad(rand(seed + 1) * TAU, rand(seed + 24) * 0.166)),
          top = lift(loc, h * rise);
        line(loc, top, width, i % 2 ? lilac : silver, flame * Math.sin(phase * Math.PI) * 0.28);
        if (i % 2) point(lift(top, phase * 0.32), 0.032, ice, flame * cut(0.67, 1, phase));
      }
      // 两簇亮雾相隔半圈，按方框周长连续经过四角。亮头窄，尾迹长，起阵和解封各有一次短暂的色温变化。
      const sideHead = frac(theta * 2 - j * 0.5),
        nearEdge = unit(cross(cam.fw, Y));
      const cpower = flame * (0.79 + pop * 0.29),
        crest = 1.11 + 0.18 * Math.sin(hold * 0.19 + j * 2.7) + 0.48 * pop;
      sweepMist(base, nearEdge, 0.45, crest * 1.12, cpower, j, true);
      if (!q) sweepMist(base, axis, 0.25, crest * 0.89, 0.37 * cpower, j + 0.3, true);
      for (let k = 0; k < 13; k++) {
        const f = (k + 0.5) / 13,
          d = frac(sideHead - f * 0.5),
          leading = Math.exp(-Math.pow((((d + 0.5) % 1) - 0.5) / 0.048, 2)),
          tail = cut(0.03, 0.21, d),
          pass = Math.max(leading, tail * 0.84),
          ph = t * 0.21 + 4.7 * j + k * 0.57;
        const swell = 0.6 + 0.4 * Math.sin(ph),
          amount = lit * (0.057 + 0.57 * pass + 0.12 * pop) * (0.72 + 0.4 * swell);
        const p = pos(f * 3.1, 0.01),
          h = 0.28 + 0.25 * swell + pass * (0.41 + 0.22 * swell) + 0.46 * pop;
        if (!q || k % 2 === 0) sweepMist(p, axis, 0.35, h * 1.12, amount, ph);
      }
      if (!q) {
        for (let i = 0; i < 12; i++) {
          let f = frac(hold * 0.013 + (0.5 * i) / 12 + rand(j * 13 + i) * 0.36),
            k = frac(hold * 0.041 + rand(i + j * 53)),
            p = pos(f * 3.1, 0.054);
          let h = (0.23 + 0.71 * rand(721 + j * 23 + i)) * k,
            al = Math.sin(k * Math.PI) * lit;
          line(lift(p, h * 0.62), lift(p, h), 0.015, silver, 0.53 * al);
          point(lift(p, h), 0.029, milk, 0.72 * al);
        }
      }
      if (v >= 0) burst(lift(base, 0.1), v, 12, 0.61, 14, 295 * j, lilac);
    }
    // 每节由一圈削角长环形成，相邻链节交错。地链和抬起的活动链互不替换。
    function link(center, along, other, L, W, power, shade, id) {
      if (power < 0.006) return;
      let axis = mul(unit(along), L),
        across = mul(unit(other), W),
        corners = [
          [-0.58, -1],
          [0.58, -1],
          [1, -0.46],
          [1, 0.46],
          [0.58, 1],
          [-0.58, 1],
          [-1, 0.46],
          [-1, -0.46],
        ];
      // 拘束链由身侧先断，向四角回弹。地环错开四个断口，活动链沿末端破碎。
      const tether = id >= 540,
        ground = id < 300,
        index = tether ? (id - 540) % 21 : ground ? (id - 147) / 3 : id - 362;
      const delay = tether
        ? 0.1 + (9 - index) * 0.26
        : ground
          ? 1.4 + Math.abs((index % 8) - 4) * 0.45
          : 1.3 + (0.7 - (0.7 * index) / 35);
      const delta = v - delay,
        flight = at(delta, 0, 7.7 + rand(id + 42) * 2.2),
        popLink = sm(-0.67, 0.1, delta) * cut(0.12, 1.42, delta);
      if (v >= 0) {
        const out = unit(P(center[0], center[2])),
          tan = unit(cross(out, Y)),
          twist = rand(id * 19) * 2 - 1;
        const dir = add(
          mul(out, tether ? 0.41 + rand(id) * 0.24 : 0.18 + rand(id) * 0.33),
          mul(tan, twist * 0.38)
        );
        const offset = lift(
          mul(dir, ease(flight)),
          (0.13 + 0.46 * rand(id + 87)) * Math.sin(flight * Math.PI) + 0.1 * flight
        );
        center = add(center, offset);
        power *= cut(0.17, 1, flight) * (1 + 0.46 * popLink);
        if (power < 0.006) return;
        const ang = (0.54 + rand(id * 5) * 2.6) * flight * (twist < 0 ? -1 : 1),
          c = Math.cos(ang),
          sn = Math.sin(ang),
          normal = unit(cross(axis, across));
        const rot = (vec) =>
          add(add(mul(vec, c), mul(cross(normal, vec), sn)), mul(normal, (1 - c) * dot(vec, normal)));
        axis = mul(rot(axis), 1 - 0.34 * flight);
        across = mul(rot(across), 1 - 0.41 * flight);
        if (popLink > 0) {
          shade = mix(shade, milk, popLink);
          point(center, 0.109, silver, popLink * 0.88);
        }
        if (!q && (tether ? index === 8 : ground ? index % 8 === 4 : index % 9 === 0) && delta >= 0) {
          burst(sub(center, offset), delta, 13, tether ? 0.53 : 0.35, 5.4, id + 920, silver);
          halo(sub(center, offset), 0.42, milk, 0.48 * popLink);
        }
      }
      let pts = corners.map(([x, y]) => add(center, add(mul(axis, x), mul(across, y))));
      for (let i = 0; i < 8; i++) {
        if (
          delta > 0.24 &&
          ((i === 1 && index % 2 === 0) ||
            (i === 6 && index % 2 === 1) ||
            (flight > 0.43 && i === 4) ||
            (flight > 0.56 && i === 0))
        )
          continue;
        let x = pts[i],
          y = pts[(i + 1) % 8];
        line(x, y, 0.031, shade, power * (i === 0 || i === 4 ? 1 : 0.79));
        if (!q) line(x, y, 0.086, plum, power * 0.22);
      }
    }
    const ringN = 32;
    for (let j = 0; j < ringN; j++) {
      let f = j / ringN,
        ang = f * TAU,
        radial = rad(ang),
        tangent = rad(ang + Math.PI / 2),
        o = lift(mul(radial, 1.085), 0.085),
        dist = frac(2 * theta - 2 * f),
        light = cut(0.02, 0.32, dist);
      const power = sm(0.53 + (0.36 * (j % 8)) / 8, 1.92 + (0.52 * (j % 8)) / 8, u) * (1 + 0.5 * pop);
      // 内链上两道暖色流光与方框错相，从链节本身抬起，避开身体中央。
      const pulse = frac(2 * theta - 2 * f + 0.195),
        wind = Math.max(Math.exp(-Math.pow((((pulse + 0.5) % 1) - 0.5) / 0.068, 2)), cut(0.012, 0.29, pulse));
      const endLight = cut(0.15, 5.6, v),
        stretch = 0.85 + 0.16 * Math.sin(5 * ang - t * 0.23);
      if (!q && wind > 0.001) {
        const origin = lift(o, -0.029),
          cloud = mul(tangent, 1),
          p = wind * power * endLight;
        curtain(origin, cloud, 0.31, (0.54 + 0.26 * wind) * stretch, [1, 0.694, 0.47], p * 0.57, 6, 0.025);
        curtain(origin, cloud, 0.23, 0.57 * stretch, silver, p * 0.42, 5, 0.016);
        halo(lift(origin, 0.063), 0.42, [1, 0.72, 0.53], 0.23 * p, false, 0.32);
        line(lift(origin, 0.03), lift(origin, 0.32 * stretch), 0.036, milk, 0.4 * p);
      }
      link(
        o,
        tangent,
        add(radial, mul(Y, j % 2 ? 1.49 : 0.14)),
        0.143,
        0.064,
        power * (0.59 + 0.42 * light),
        mix(lilac, milk, 0.38 + light * 0.55),
        147 + j
      );
    }
    // 先从地链脱出，再越过腰背，尾节逐一熄灭。轻微的断扣火花跟随每次输入。
    const age = Math.min(u, s.stop - 34),
      sweep = frac((age - 2) / 75) * 75;
    const sweepPath = (f) => {
      const angle = f * TAU * 1.14 + 0.46;
      return lift(
        rad(angle, 1.085 - 0.26 * sm(0.06, 0.36, f) + 0.06 * Math.sin(f * 12)),
        0.092 + 1.38 * sm(0.02, 0.91, f) + 0.14 * Math.sin(f * 7.4)
      );
    };
    for (let j = 0; j < 36; j++) {
      let f = j / 35,
        front = sweep - 24 * f,
        vis = sm(-0.2, 1.45, front) * cut(10, 17, front);
      if (vis <= 0.001 || age < 2) continue;
      let o = sweepPath(f),
        d = unit(sub(sweepPath(f + 0.002), sweepPath(f - 0.002))),
        right = unit(cross(d, Y)),
        vertical = unit(cross(right, d));
      link(
        o,
        d,
        add(mul(vertical, j % 2 ? 0.43 : 0.97), mul(right, j % 2 ? 0.91 : -0.25)),
        0.138,
        0.066,
        vis * 0.96,
        j % 2 ? ice : silver,
        362 + j
      );
      if (front < 2.3) point(o, 0.116, milk, vis);
    }
    // 身侧两条弧链在稳态保持可见，给侧面和第一视角提供同一个锁定锚点。
    for (let j = 0; j < 4; j++) {
      const pos = (f) =>
        lift(
          mix(corner(j), P(j === 0 || j === 3 ? -0.54 : 0.54, j < 2 ? -0.18 : 0.18), f),
          0.04 + f * f * 0.7 + 0.42 * f + 0.035 * pin * Math.sin(f * 5)
        );
      for (let i = 0; i < 10; i++) {
        let f = (i + 0.5) / 10,
          o = pos(f),
          d = unit(sub(pos(f + 0.01), pos(f - 0.01))),
          crossY = unit(cross(d, Y)),
          riseSide = unit(cross(crossY, d)),
          vis = sm(1.5 + f * 2.6, 2.85 + f * 2.6, u);
        link(
          o,
          d,
          mix(crossY, riseSide, i % 2 ? 0.09 : 0.87),
          0.134,
          0.054,
          vis * (0.54 + 0.37 * pin + 0.18 * pop),
          pin > 0.1 ? mix(silver, gold, pin) : silver,
          540 + j * 21 + i
        );
      }
      if (pin > 0 && j % 2 === s.step.events.length % 2)
        burst(pos(0.93), t - s.step.last, 10, 0.34, 3.8, j * 300, gold);
    }
    if (!q)
      for (let j = 0; j < 61; j++) {
        const f = frac(hold * (0.008 + rand(j + 3) * 0.016) + rand(j + 1)),
          angle = j * 2.4 + f * 0.68,
          pt = lift(rad(angle, 0.89 + 0.87 * rand(j + 12)), 0.08 + f * 1.89 + fade * 0.63);
        point(
          pt,
          0.022 + 0.024 * rand(j + 24),
          j % 4 ? silver : gold,
          Math.sin(f * Math.PI) * rise * release * 0.85
        );
      }
    if (v >= 0) {
      burst(lift(a, 0.83), v, 22, 1.12, 12, 613, silver);
      halo(lift(a, 0.65), 1.36, lilac, 0.23 * cut(0, 8, v));
    }
    return A;
  }

  const ctx = screenOut.getContext('2d', { alpha: false });
  function overlay(s) {
    if (
      state.view !== 1 ||
      !state.hud ||
      (!s.held && !(s.step.value >= 0.999 && s.rel >= 0 && s.rel < 3)) ||
      state.blank
    )
      return;
    const g = ctx,
      p = s.step,
      alpha = sm(1, 4, s.age) * cut(0, 3, s.rel);
    g.save();
    g.scale(cv.width / 1280, cv.height / 720);
    g.translate(640, 638);
    g.globalAlpha = alpha;
    const bg = g.createLinearGradient(-264, 0, 264, 0);
    ['#0c0a1b00', '#100b23c8', '#100b23dc', '#100b23c8', '#0c0a1b00'].forEach((v, i) =>
      bg.addColorStop(i / 4, v)
    );
    g.fillStyle = bg;
    g.fillRect(-264, -37, 528, 90);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#f5efff';
    g.font = 'bold 17px Microsoft YaHei';
    g.fillText(s.held ? '交 替 按 键 挣 脱' : '挣 脱 成 功', 0, -13);
    for (const i of [-1, 1]) {
      const x = i * 168,
        k = i === -1 ? 'A' : 'D',
        ok = p.key !== k;
      g.save();
      g.translate(x, 14);
      g.fillStyle = ok ? '#cfbfff' : '#211633';
      g.strokeStyle = ok ? '#f5f1ff' : '#9f8db5';
      g.lineWidth = 1.7;
      g.shadowColor = '#b795ff';
      g.shadowBlur = ok ? 12 : 0;
      g.beginPath();
      g.roundRect(-20, -19, 40, 38, 5);
      g.fill();
      g.stroke();
      g.shadowBlur = 0;
      g.fillStyle = ok ? '#231839' : '#ab9abb';
      g.font = 'bold 22px Segoe UI';
      g.fillText(k, 0, -1);
      g.restore();
    }
    for (let i = 0; i < state.needed; i++) {
      const f = clamp(p.value * state.needed - i, 0, 1),
        w = 270 / state.needed;
      g.save();
      g.translate(-135 + i * w, 14);
      g.transform(1, 0, -0.26, 1, 0, 0);
      g.strokeStyle = '#bba0e5';
      g.lineWidth = 1.4;
      g.strokeRect(2, -6, w - 5, 12);
      g.shadowBlur = 9;
      g.shadowColor = '#b699ff';
      g.fillStyle = '#c1efff';
      g.fillRect(2, -6, (w - 5) * f, 12);
      g.restore();
    }
    g.restore();
  }
  function render() {
    const s = snap(),
      cam = camera(s),
      a = cam.show ? s.player : below;
    const b = {
      ...state,
      ...cam,
      ...s,
      size: [cv.width, cv.height],
      tex: 0,
      dep: 1,
      center: O,
      rad: 1,
      terrain: 0,
      lightFx: +(state.lighting && !state.quiet),
      target0: a,
      target1: below,
      target2: below,
      target3: below,
      obstacle: [1.38, 0, 2.05],
      skill: 1,
      water: 0,
      scaleBody: 1,
      stride: s.r === 1 && s.t > 22 && s.t < 35 ? 0.82 * Math.sin((s.t - 22) * 0.48) : 0,
    };
    let cache = [b.eye, b.fw, b.lens, b.day, b.wall, b.body, b.owner, b.showOwner, b.raise, b.stride, a].join(
      ':'
    );
    gl.viewport(0, 0, cv.width, cv.height);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    if (cache !== oldScene) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, bg);
      scene(b);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      oldScene = cache;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    copy(b);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    let A = compose(s, cam);
    if (A.length) {
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      chunk(b);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(A), gl.DYNAMIC_DRAW);
      gl.drawArrays(gl.TRIANGLES, 0, A.length / 10);
      gl.bindVertexArray(null);
      gl.disable(gl.BLEND);
    }
    s.triangles = A.length / 30;
    ctx.drawImage(cv, 0, 0);
    overlay(s);
    return s;
  }

  // 所有键盘事件仅作用于本地分镜。自动回放由源刻重建，可倒拖。
  const marks = () => {
    const f = snap();
    return [
      [12, '追踪'],
      [20, '锁定点'],
      [28, '收束'],
      [32, '峰值'],
      [33.45, '引线'],
      [34, '施法'],
      [35, '冲击'],
      [36.7, '成阵'],
      [39.5, '余弧'],
      [58, '抬链'],
      [f.stop, '解除'],
      [f.stop + 3, '断链'],
      [f.stop + 8, '消散'],
    ];
  };
  return {
    state,
    render,
    check: () => gl.getError(),
    endTick: () => snap().end,
    marks,
    info: () => ({ views, scenarios: routes }),
    reset: () => {
      keys.length = 0;
    },
    hit(k) {
      if (state.route !== 4 || !state.playing || !snap().held) return false;
      while (keys.length && keys.at(-1)[0] > state.tick) keys.pop();
      keys.push([state.tick, k]);
      return true;
    },
  };
}
