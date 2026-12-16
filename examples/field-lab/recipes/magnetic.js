// 使用同一源刻求分镜和画面；机位只改变观察点。
import { add, sub, mul, dot, norm, cross, mix, sm, cut, hex, TAU, rand } from '../math.js';
import { loadShaders, program, buffer } from '../renderer.js';

export async function open(screenOut) {
  const sh = await loadShaders({
    screen: 'screen.vert',
    space: 'trail.vert',
    world: 'caster-scene.frag',
    copy: 'magnetic-light.frag',
    air: 'magnetic-trail.frag',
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

  // 源刻只驱动独立视觉分镜；投射物、碰撞与移动均为示例输入。
  const R = 4.5,
    END = 260,
    origin = [1.45, 3.55, 13.78],
    sight = [-2.22, 0.55, 0],
    axis = unit(sub(sight, origin)),
    boss = P(0, -7.8);
  const state = {
    tick: 0,
    view: 0,
    route: 0,
    rate: 12,
    playing: true,
    loop: 1,
    day: 0,
    quiet: 0,
    wall: 0,
    body: 1,
    lighting: 1,
    blank: 0,
    skin: 1,
    threads: 1,
    shots: 1,
    lines: 1,
    hud: 1,
    legacy: 0,
    still: 0,
  };
  function foot(t, mode) {
    if (mode === 1) return O;
    return P(
      -1.85 * sm(81, 99, t) +
        4.02 * sm(98, 117, t) -
        3.62 * sm(136, 153, t) +
        2.42 * sm(178, 195, t) -
        0.97 * sm(203, 224, t),
      0.85 * sm(84, 100, t) - 1.66 * sm(106, 131, t) + 0.81 * sm(149, 172, t)
    );
  }
  const core = (t, m) => lift(foot(t, m), 1.04);
  // 计算弹段相对于移动球的首次入点，先求相交比例，再插值到世界坐标。
  function entry(a, b, c, d) {
    const u = sub(a, c),
      v = sub(sub(b, d), u),
      h = dot(u, u) - R * R,
      k = dot(u, v),
      j = dot(v, v);
    if (h <= 0) return 0;
    if (j < 1e-12 || k >= 0 || k * k < j * h) return null;
    let f = (-k - Math.sqrt(k * k - j * h)) / j;
    return f <= 1 ? f : null;
  }
  function instant(mode) {
    const t = 68,
      C = core(t, mode),
      far = add(origin, mul(axis, 25)),
      k = entry(origin, far, C, C),
      touch = mix(origin, far, k);
    return {
      kind: 'instant',
      start: t,
      cap: t,
      hit: t,
      touch,
      impact: add(C, mul(unit(sub(touch, C)), 0.26)),
      path: [],
    };
  }
  function trace(start, base, dir, speed, mode, self = false) {
    let p = base,
      v = unit(dir),
      a = start,
      cap = null,
      touch = null,
      points = [{ p, a }];
    for (let n = 0; n < 640; n++) {
      const b = a + 0.05,
        old = core(a, mode),
        C = core(b, mode);
      let next = add(p, mul(v, speed * 0.05));
      if (cap === null) {
        let k = self ? (b >= start + 3.25 - 1e-6 ? 1 : null) : entry(p, next, old, C);
        if (k !== null) {
          cap = a + (b - a) * k;
          touch = mix(p, next, k);
          if (k > 1e-5 && k < 0.99999) points.push({ p: touch, a: cap });
          v = unit(sub(mix(old, C, k), touch));
          next = add(touch, mul(v, speed * (b - cap)));
        }
      } else {
        v = unit(sub(old, p));
        next = add(p, mul(v, speed * (b - a)));
      }
      points.push({ p: next, a: b });
      a = b;
      p = next;
      if (cap !== null && len(sub(C, p)) <= 0.27)
        return { kind: self ? 'return' : 'arrow', start, cap, touch, hit: a, impact: p, path: points };
    }
    throw Error('分镜未命中：' + start);
  }
  function scenario(mode) {
    let m = lift(foot(141, mode), 1.45);
    return [
      instant(mode),
      trace(90.5, [-11, 4.62, 2.1], [1, 0, -0.02], 0.805, mode),
      trace(141, add(m, [0.32, 0, -0.24]), [0.23, 0.083, -1], 0.91, mode, true),
      trace(178.5, [9.83, 2.15, 4.2], [-10, 0, -0.28], 0.77, mode),
      trace(211, [-7, 3.98, -6], [6.5, -0.56, 8.4], 1.02, mode),
    ];
  }
  const library = [scenario(0), scenario(1)];
  function at(e, t) {
    const arr = e.path;
    if (t >= e.hit) return e.impact;
    if (t <= e.start) return arr[0].p;
    let i = 1;
    while (i < arr.length - 1 && arr[i].a < t) i++;
    const a = arr[i - 1],
      b = arr[i];
    return mix(a.p, b.p, (t - a.a) / (b.a - a.a));
  }
  function snap() {
    const t = state.tick,
      m = state.route === 1 ? 1 : 0,
      stop = state.route === 2 ? 103 : 240,
      rel = t - stop,
      off = state.blank ? 0 : 1;
    const target = foot(t, m),
      center = core(t, m),
      inside = t >= 40 && t < stop,
      fade = cut(0, 15, rel),
      raise = sm(0, 30, t) * cut(40, 51, t),
      power = sm(0, 19, t) * (0.46 + 0.53 * sm(15, 39, t)) * cut(40, 47, t) * off;
    const warn = sm(5, 36, t) * cut(40, 42, t) * off,
      active = sm(40, 42, t) * fade * off,
      show = state.shots && off && t < stop ? library[m].filter((e) => t >= e.start && t < e.hit + 9) : [];
    const e = show[0],
      hit = e ? +(t >= e.hit) * cut(0.1, 5, t - e.hit) : 0,
      catchGlow = e && t >= e.cap ? cut(0, 4.5, t - e.cap) : 0;
    let phase =
      t < 40
        ? '蓄势 · 尚未吸引'
        : rel >= 0
          ? rel >= 15
            ? '已消散'
            : state.route === 2
              ? '中断 · 收束'
              : '结束 · 收束'
          : t < 46
            ? '磁场展开'
            : '持续吸引';
    if (e)
      phase =
        e.kind === 'instant'
          ? '偏瞄 · 瞬时命中'
          : e.kind === 'return'
            ? t < e.cap
              ? '自射 · 离身'
              : t < e.hit
                ? '原箭折返'
                : '折返命中'
            : t < e.cap
              ? '外部射入'
              : t < e.hit
                ? '入场改向 · 持续追踪'
                : '追踪命中';
    return {
      t,
      m,
      stop,
      rel,
      inside,
      fade,
      player: target,
      center,
      owner: boss,
      showOwner: +(state.body && !(state.route === 2 && rel >= 0)),
      raise,
      power,
      warn,
      active,
      radius: R * (1 - 0.68 * sm(1, 16, rel)),
      field: (0.21 * warn + active) * (1 + 0.44 * sm(39, 40, t) * cut(40, 47, t)),
      hit,
      catchGlow,
      touch: e ? e.touch : below,
      impact: e ? e.impact : below,
      event: e?.kind || '',
      phase,
      clear: rel >= 15,
      end: stop + 20,
    };
  }
  function camera(s) {
    let eye = [7.85, 4.35, 10.1],
      look = [0, 1.9, -0.6],
      lens = 0.377,
      show = true,
      guard = 0;
    switch (state.view) {
      case 1:
        eye = origin;
        look = sight;
        lens = 0.438;
        break;
      case 2:
        eye = add(s.player, [0, 1.62, 0]);
        look = add(eye, [0, 0.035, -1]);
        lens = 0.69;
        show = false;
        guard = 1;
        break;
      case 3:
        eye = [0.01, 15, 0.31];
        look = [0, 0, 0];
        lens = 0.39;
        break;
      case 4:
        eye = add(s.player, [5.15, 2.75, 5.58]);
        look = lift(s.player, 1.28);
        lens = 0.38;
        break;
      case 5:
        eye = [10.6, 3.2, 2.7];
        look = [0, 1.63, -1.23];
        lens = 0.444;
        break;
      case 6:
        eye = add(s.player, [1.75, 2.03, 3.44]);
        look = lift(s.player, 1.38);
        lens = 0.56;
        guard = 0.64;
        break;
      case 7:
        eye = add(s.player, [Math.sin(s.t * 0.017) * 11, 4.28, Math.cos(s.t * 0.017) * 11]);
        look = lift(s.player, 1.83);
        lens = 0.38;
        break;
    }
    const fw = unit(sub(look, eye)),
      rt = unit(cross(fw, Y)),
      up = cross(rt, fw);
    return { eye, fw, rt, up, lens, show, guard };
  }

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

  // 场面、内流、弹体反馈各自采样。轨迹只留已经过的世界点。
  const jade = hex('14d680'),
    mint = hex('58ffbe'),
    lime = hex('b1ff64'),
    white = hex('dafff6'),
    mist = hex('21b890'),
    yellow = hex('ffeaa0'),
    ember = hex('ff8832');
  function compose(s, cam) {
    const { t, player, owner, center: C, radius: r, active, rel, warn, power, raise } = s,
      A = [],
      q = !!state.quiet;
    if (state.blank) return A;
    function quad(a, b, c, d, k, al, kind = 0) {
      if (al < 0.002) return;
      for (let [p, u, v] of [
        [a, -1, -1],
        [b, -1, 1],
        [c, 1, 1],
        [a, -1, -1],
        [c, 1, 1],
        [d, 1, -1],
      ])
        A.push(...p, ...k, al, u, v, kind);
    }
    function line(a, b, w, col, al, kind = 0) {
      if (al < 0.002 || w < 1e-5) return;
      let side = mul(unit(cross(sub(b, a), sub(cam.eye, mix(a, b, 0.5)))), w);
      quad(sub(a, side), add(a, side), add(b, side), sub(b, side), col, al, kind);
    }
    function halo(a, r, col, al, h = r, kind = 1) {
      if (al < 0.002 || r < 1e-5) return;
      let u = mul(cam.rt, r),
        v = mul(cam.up, h);
      quad(sub(sub(a, u), v), add(sub(a, u), v), add(add(a, u), v), sub(add(a, u), v), col, al, kind);
    }
    function spark(a, w, c, f) {
      if (!q) halo(a, w * 3.8, c, f * 0.3);
      halo(a, w, c, f, w, 4);
    }
    // 相邻采样点共享边顶点，细线与外晕同步变细，保持斜视连续。
    function trail(fn, n, w, k, al, shape, glow = 0, gc = jade) {
      if (al < 0.003) return;
      let pts = [],
        sides = [],
        vars = [];
      for (let i = 0; i <= n; i++) {
        let u = i / n;
        pts.push(fn(u));
        vars.push(shape(u));
      }
      for (let i = 0; i <= n; i++) {
        let v = sub(pts[Math.min(n, i + 1)], pts[Math.max(0, i - 1)]);
        sides.push(mul(unit(cross(v, sub(cam.eye, pts[i]))), w * vars[i][0]));
      }
      for (let j = 0; j < (q || !glow ? 1 : 2); j++) {
        let k0 = j ? gc : k,
          a = al * (j ? glow : 1),
          lo,
          hi;
        for (let i = 0; i <= n; i++) {
          let side = j ? mul(sides[i], 4.8) : sides[i],
            l = sub(pts[i], side),
            h = add(pts[i], side);
          if (i > 0) quad(lo, hi, h, l, k0, a * (vars[i - 1][1] + vars[i][1]) * 0.5, j ? 5 : 0);
          lo = l;
          hi = h;
        }
      }
    }
    function flash(pos, f, size, c) {
      if (f < 0.003) return;
      halo(pos, 1.12 * size, c, 0.44 * f);
      halo(pos, 0.44 * size, c, 0.74 * f);
      halo(pos, 0.19 * size, white, 1.24 * f);
      halo(pos, 0.92 * size, c, 0.78 * f, 0.052 * size);
      halo(pos, 0.077 * size, white, 0.9 * f, 0.58 * size, 4);
    }
    function spray(a, age, k, count, radius, c, life = 6) {
      if (age < 0 || age > life) return;
      for (let j = 0; j < (q ? 5 : count); j++) {
        let l = k + j * 31,
          f = age / (life * (0.5 + rand(l + 1) * 0.5));
        if (f >= 1) continue;
        const v = unit(lift(rad(TAU * rand(l)), rand(l + 2) * 2.18 - 0.81)),
          d = radius * (0.33 + 0.81 * rand(l + 4)),
          b = lift(add(a, mul(v, (0.05 + 1 - (1 - f) ** 2) * d)), -0.27 * f * f);
        const a1 = cut(0.21, 1, f);
        line(b, sub(b, mul(v, 0.018 + 0.21 * d * a1)), 0.016 + 0.02 * a1, c, a1, 0);
        spark(b, 0.036, c, 0.82 * a1);
      }
    }
    // 预警。先从施法者掌心和目标身周读出蓄势，球上只出现稀疏弧段。
    if (power > 0.001) {
      for (let side of [-1, 1]) {
        const h = add(owner, [0.705 * side, 1.66 + 0.792 * raise, 0.87 + 0.13 * raise]);
        flash(h, power, 0.35 + power * 0.38, mint);
        for (let i = 0; i < 7; i++) {
          let ph = frac(t * 0.057 + rand(220 + i)),
            theta = i * 2.4 + t * 0.095,
            pt = (u) => add(h, lift(rad(theta + u * 1.9, u * 0.56), (rand(i + 1) - 0.42) * u * 1.1));
          trail(
            (u) => pt(0.035 + (1 - ph + 0.17 * u) * 0.75),
            5,
            0.02,
            mint,
            power * Math.sin(ph * Math.PI),
            (u) => [1 - u * 0.8, 1 - u],
            0.2
          );
        }
      }
      if (warn > 0.01)
        for (let i = 0; i < (q ? 4 : 14); i++) {
          let a = TAU * rand(300 + i) + t * 0.049,
            r0 = 1.12 + 0.75 * rand(901 + i) - 0.46 * warn,
            life = frac(rand(i + 84) + t * 0.038);
          let pt = (u) => lift(add(player, rad(a + 0.59 * u, r0 * (1 - 0.3 * u))), 0.1 + 2.32 * u);
          trail(
            (u) => pt(life + 0.21 * (u - 1)),
            6,
            0.024,
            mint,
            warn * Math.sin(life * Math.PI),
            (u) => [0.31 + 0.69 * u, u],
            0.14
          );
          spark(pt(life), 0.038, mint, warn * 0.75);
        }
    }
    if (state.lines && (warn > 0 || active > 0)) {
      // 三组倾角不同的磁弧。绕世界竖轴旋转；每条独立起笔和收梢。
      for (let i = 0; i < (q ? 9 : 18); i++) {
        // 每一条轨道有独立的连续角度。寿命仅控制显隐，首尾重新出现时不跳角。
        if (!state.legacy) {
          const seed = 1417 + 67 * i,
            bright = rand(seed + 3),
            delay = rand(seed + 8) * 4.2;
          const cycle = frac(rand(seed) + t * (0.006 + 0.004 * rand(seed + 1))),
            wave = sm(0, 0.14, cycle) * cut(0.74, 1, cycle),
            fold = sm(delay, delay + 9.5, rel);
          const gain = (active + 0.35 * warn * sm(16 + delay, 39, t)) * wave * (1 - fold);
          if (gain < 0.002) continue;
          const speed = [0.048, 0.057, 0.067][i % 3] + 0.004 * rand(seed + 4),
            angle = i * 2.39996 + speed * t;
          const span = (0.94 + 1.32 * rand(seed + 2)) * (1 - 0.83 * fold);
          const base = -0.125 + (1.14 * ((i * 7) % 18)) / 18,
            tilt = 0.105 + 0.23 * rand(seed + 5);
          // 磁弧沿弯曲的纬带滑行。轨道的起伏不跟着亮梢刚性转动。
          const arc = (f, delta = 0) => {
            const angleAt = angle + (f - 1) * span + 0.6 * fold;
            const lat =
              base +
              tilt * Math.sin(angleAt * 2 + i * 3.77) +
              0.068 * Math.cos(3 * angleAt - seed + t * 0.012) +
              delta;
            return add(
              C,
              mul(lift(rad(angleAt, Math.cos(lat)), Math.sin(lat)), (r - 0.018) * (1 - 0.12 * fold * (1 - f)))
            );
          };
          const near = dot(unit(sub(arc(0.62), C)), unit(sub(cam.eye, C))),
            vis = 0.47 + 0.53 * sm(-0.7, 0.45, near);
          const alpha = gain * vis * (0.4 + 0.49 * bright),
            tone = i % 4 === 0 ? lime : i % 3 ? mint : white;
          // 弧身有较长的细尾。游光单独沿已经可见的弧段加速向前，首尾淡出。
          const sweep = frac(rand(seed + 11) + t * (0.017 + 0.007 * rand(seed + 12)));
          const shape = (u) => [
            0.16 + 0.84 * sm(0, 0.44, u) + 0.19 * sm(0.66, 0.94, u) - 0.61 * sm(0.93, 1, u),
            0.055 + 0.57 * sm(0.01, 0.68, u) + 0.55 * sm(0.68, 0.985, u),
          ];
          trail(
            (u) => arc(u),
            q ? 22 : 44,
            0.024 + bright * 0.014,
            tone,
            alpha,
            shape,
            0.126,
            i % 4 ? jade : lime
          );
          if (!q && i % 3 !== 1)
            trail(
              (u) => arc(0.14 + 0.82 * u, 0.01 + 0.02 * (1 - u)),
              29,
              0.015,
              mint,
              0.4 * alpha,
              (u) => [0.24 + Math.sin(Math.PI * u), Math.sin(Math.PI * u)],
              0.066
            );
          const front = 0.015 + 0.985 * sweep,
            tail = Math.max(0, front - 0.31),
            strength = alpha * sm(0.01, 0.19, sweep) * cut(0.84, 1, sweep);
          trail(
            (u) => arc(tail + (front - tail) * u),
            12,
            0.029,
            white,
            0.83 * strength,
            (u) => [0.12 + 0.93 * u, u * u],
            0.26,
            mint
          );
          spark(arc(front), 0.068, white, strength * 0.94);
          spark(arc(1), 0.048 + bright * 0.02, tone, alpha * 0.96);
          if (!q) {
            let u = frac(sweep + 0.48);
            spark(arc(u, 0.021), 0.039, mint, alpha * Math.sin(Math.PI * u));
          }
          continue;
        }
        const seed = 1417 + 67 * i,
          cycle = frac(rand(seed) + t * (0.006 + 0.004 * rand(seed + 1))),
          wave = sm(0, 0.14, cycle) * cut(0.74, 1, cycle),
          height = -0.15 + (1.11 * ((i * 7) % 18)) / 18,
          sweep = (0.77 + 1.5 * rand(seed + 2)) * (0.27 + 0.73 * wave),
          incline = 0.13 + 0.32 * rand(seed + 5),
          ang = i * 2.39996 + t * (0.0143 + 0.011 * rand(seed + 4)) + 0.83 * cycle,
          delay = rand(seed + 8) * 4.2,
          fold = sm(delay, delay + 9.5, rel),
          gain = (active + 0.35 * warn * sm(16 + delay, 39, t)) * wave * (1 - fold),
          bright = rand(seed + 3);
        if (gain < 0.002) continue;
        const arc = (f, dy = 0) => {
          let d = (f - 1) * sweep * (1 - 0.83 * fold),
            az = ang + d + 0.6 * fold,
            lat =
              height + incline * Math.sin(d * 1.62 + i * 3.77) + 0.09 * Math.cos(2 * d + t * 0.025 + seed) + dy;
          return add(
            C,
            mul(lift(rad(az, Math.cos(lat)), Math.sin(lat)), (r - 0.018) * (1 - 0.12 * fold * (1 - f)))
          );
        };
        let mid = arc(0.58),
          near = dot(unit(sub(mid, C)), unit(sub(cam.eye, C))),
          vis = 0.47 + 0.53 * sm(-0.7, 0.45, near),
          alpha = gain * vis * (0.35 + 0.53 * bright),
          tone = i % 4 === 0 ? lime : i % 3 ? mint : white;
        const shape = (u) => [
          0.17 + Math.sin(u * Math.PI) ** 0.52,
          0.18 + sm(0, 0.55, u) * 0.65 + 0.58 * sm(0.74, 1, u),
        ];
        trail(
          (u) => arc(u),
          q ? 20 : 38,
          0.021 + bright * 0.016,
          tone,
          alpha,
          shape,
          0.135,
          i % 4 ? jade : lime
        );
        if (!q && i % 3 !== 1)
          trail(
            (u) => arc(u * 0.72 + 0.16, 0.012 + 0.019 * (1 - u)),
            24,
            0.016,
            mint,
            0.43 * alpha,
            (u) => [0.3 + Math.sin(Math.PI * u), Math.sin(Math.PI * u)],
            0.07
          );
        spark(arc(0.987), 0.048 + 0.016 * bright, tone, alpha * 0.95);
        if (!q)
          for (let j = 0; j < 3; j++) {
            let g = frac(t * 0.018 + rand(seed + j + 22));
            spark(
              arc(g, 0.008 + rand(seed + j) * 0.018),
              0.026 + rand(seed + 5) * 0.022,
              tone,
              alpha * Math.sin(Math.PI * g)
            );
          }
      }
    }
    // 非弹道短弧：从周围随机高度向躯干汇入，错相出发，抵达前收光。
    if (state.threads && t >= 40 && rel < 0)
      for (let i = 0; i < (q ? 6 : 15); i++) {
        const offset = rand(791 + i) * 9,
          period = 7.3 + 3.6 * rand(172 + i),
          a = (t - 40 + offset) / period,
          f = frac(a),
          id = i * 931 + Math.floor(a) * 177 + 31;
        let theta = TAU * rand(id),
          h = 0.16 + 3.83 * rand(id + 1),
          D = (0.63 + 0.35 * rand(id + 2)) * Math.sqrt(R * R - (h - 1.04) ** 2),
          sw = (rand(id + 3) - 0.5) * 1.49;
        const p = (g) => {
          let k = 1 - g;
          return add(
            C,
            lift(
              rad(theta + sw * g + 0.08 * Math.sin(g * 3.4), 0.18 + k * D),
              k * (h - 1.04) + 0.31 * Math.sin(g * Math.PI) * (rand(id + 4) - 0.42)
            )
          );
        };
        let lambda = 0.18 + 0.24 * rand(id + 6),
          head = Math.min(1, f * 1.34),
          tail = Math.max(0, f * 1.34 - lambda),
          opacity = active * sm(0, 0.12, f) * cut(0.68, 0.97, f) * (0.62 + 0.32 * rand(id + 7));
        if (tail >= head) continue;
        trail(
          (u) => p(tail + u * (head - tail)),
          10,
          0.021 + rand(id + 8) * 0.019,
          i % 3 ? white : mint,
          opacity,
          (u) => [0.11 + 0.89 * u ** 0.6, 0.08 + 0.92 * u ** 0.8],
          0.155,
          mint
        );
        spark(p(head), 0.047, mint, opacity * 0.75);
      }
    // 只有真正入场、折返和碰撞，才使用白金色强反馈。
    if (s.event) {
      const e = library[s.m].find((o) => t >= o.start && t < o.hit + 9),
        k = t - e.cap,
        l = t - e.hit;
      if (e.kind !== 'instant') {
        let end = Math.min(t, e.hit),
          start = Math.max(e.start, t - 4.9),
          f = cut(0, 4.9, l);
        if (end > start) {
          for (let seg = 0; seg < 2; seg++) {
            const a = seg ? Math.max(start, e.cap) : start,
              b = seg ? end : Math.min(end, e.cap);
            if (a >= b) continue;
            trail(
              (u) => at(e, a + u * (b - a)),
              18,
              seg ? 0.067 : 0.047,
              seg ? white : yellow,
              1.22 * f,
              (u) => {
                let p = 1 - (t - (a + u * (b - a))) / 4.9;
                return [0.17 + 0.83 * p, 0.04 + 0.96 * p];
              },
              0.26,
              seg ? mint : ember
            );
          }
        }
        if (t < e.hit) {
          const b = at(e, t),
            v = unit(sub(at(e, Math.min(t + 0.003, e.hit)), b)),
            edge = unit(cross(v, cam.fw)),
            a = sub(b, mul(v, 0.48));
          line(a, b, 0.015, yellow, 1.4, 2);
          for (let side of [-1, 1])
            line(a, add(sub(a, mul(v, 0.11)), mul(edge, side * 0.065)), 0.034, white, 0.9, 2);
          flash(b, 1, 0.39, k < 0 ? yellow : mint);
          halo(b, 0.104, yellow, 1.7, 0.104, 4);
        }
      }
      if (k >= 0) {
        flash(e.touch, s.catchGlow, e.kind === 'instant' ? 0.4 : 0.73, mint);
        spray(e.touch, k, 192, 13, 0.61, mint, 4.8);
        if (k < 4.6) {
          const n = unit(sub(e.touch, core(e.cap, s.m))),
            u = unit(cross(n, Y)),
            v = unit(cross(n, u)),
            rr = 0.09 + 0.59 * (1 - (1 - k / 4.6) ** 2);
          trail(
            (a) => add(e.touch, add(mul(u, Math.cos(a * TAU) * rr), mul(v, Math.sin(a * TAU) * rr))),
            32,
            0.031,
            white,
            0.83 * s.catchGlow,
            (a) => [1, 0.71 + 0.29 * Math.cos(5 * a * TAU)],
            0.13
          );
        }
      }
      if (l >= 0) {
        flash(e.impact, s.hit, 0.88, yellow);
        spray(e.impact, l, 746, 24, 0.99, yellow, 7);
      }
    }
    if (rel >= 0 && rel < 15 && !q && state.lines)
      for (let j = 0; j < 57; j++) {
        let seed = 680 + j,
          f = (rel - rand(seed) * 5.8) / 8.8;
        if (f < 0 || f > 1) continue;
        let th = rand(seed + 151) * TAU + 0.72 * f,
          h = rand(seed + 22) * 1.39 - 0.19,
          rr = (1 - 0.55 * f * f) * 4.32;
        const p = add(C, mul(lift(rad(th, Math.cos(h)), Math.sin(h)), rr));
        spark(p, 0.056, mint, 0.89 * Math.sin(f * Math.PI));
      }
    return A;
  }
  const ctx = screenOut.getContext('2d', { alpha: false });
  function render() {
    let s = snap(),
      cam = camera(s),
      a = cam.show ? s.player : below;
    const b = {
      ...state,
      ...cam,
      ...s,
      chargeAmt: s.active,
      size: [cv.width, cv.height],
      tex: 0,
      dep: 1,
      rad: 1,
      terrain: 0,
      lightFx: +(state.lighting && !state.quiet && !state.blank),
      target0: a,
      target1: below,
      target2: below,
      target3: below,
      obstacle: [1.9, 0, 5.73],
      skill: 1,
      water: 0,
      scaleBody: 1,
      stride: Math.sin(s.t * 0.62) * Math.min(1, len(sub(foot(s.t + 0.5, s.m), foot(s.t - 0.5, s.m))) * 5.8),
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
    s.finite = !state.audit || A.every(Number.isFinite);
    ctx.drawImage(cv, 0, 0);
    if (state.hud && (state.view === 1 || state.view === 2)) {
      ctx.save();
      ctx.translate(cv.width / 2, cv.height / 2);
      ctx.scale(cv.width / 1280, cv.height / 720);
      const hit = state.view === 1 && s.event === 'instant' && s.hit > 0;
      ctx.shadowBlur = 2;
      ctx.shadowColor = '#000';
      ctx.fillStyle = '#fffeec';
      ctx.fillRect(-1, -1, 2, 2);
      for (let i = 0; i < 4; i++) {
        ctx.rotate(Math.PI * 0.5);
        ctx.fillRect(-1, 4, 2, 7);
        if (hit) {
          ctx.save();
          ctx.rotate(0.785398);
          ctx.fillStyle = '#ff6949';
          ctx.fillRect(-1.5, 10, 3, 8);
          ctx.restore();
        }
      }
      ctx.restore();
    }
    return s;
  }

  const views = [
    '场外斜视',
    '场外偏瞄',
    '受术者第一人称',
    '正上方',
    '近景跟拍',
    '场外侧视',
    '球内肩后',
    '环绕观察',
  ];
  return {
    state,
    render,
    check: () => gl.getError(),
    endTick: () => snap().end,
    marks: () => [
      [12, '施法'],
      [35, '成场'],
      [45, '独立旋线'],
      [68, '瞬时命中'],
      [89, '横移追踪'],
      ...(state.route === 2
        ? [[103, '中断']]
        : [
            [137, '自射折返'],
            [181, '擦边改向'],
            [240, '退场'],
          ]),
    ],
    info: () => ({ views, scenarios: ['移动目标', '静止对照', '飞行中断'] }),
  };
}
