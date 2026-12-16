// 使用同一源刻求分镜和画面；机位只改变观察点。
import { add, sub, mul, norm, cross, mix, clamp, sm, cut, hex, TAU, rand } from '../math.js';
import { loadShaders } from '../renderer.js';
import { openStage } from './stage.js';
export async function open(cv) {
  const sh = await loadShaders({
    screen: 'screen.vert',
    space: 'trail.vert',
    world: 'storm-scene.frag',
    air: 'storm-trail.frag',
    copy: 'convergence-light.frag',
  });
  function chainStage(cv) {
    const stage = openStage(cv, sh);
    const state = {
      skill: 0,
      view: 0,
      tick: 0,
      playing: true,
      rate: 12,
      day: 0,
      wall: 0,
      body: 1,
      quiet: 0,
      lighting: 1,
      mono: 0,
      route: 0,
      preset: 0,
      abort: 0,
      pausedFx: 0,
    };
    const O = [0, 0, 0],
      Y = [0, 1, 0],
      below = [0, -20, 0],
      P = (x, z, y = 0) => [x, y, z],
      lift = (a, h) => add(a, [0, h, 0]),
      len = (a) => Math.hypot(...a),
      unit = (a) => (len(a) < 1e-6 ? Y : norm(a)),
      rad = (a, r = 1) => P(Math.cos(a) * r, Math.sin(a) * r),
      frac = (x) => x - Math.floor(x);
    // 只在预警窗口绘制倒计时环，外圈有独立的范围职责。
    function closingRadius(size, now, open, hit) {
      return hit > open && now >= open && now < hit ? size * ((hit - now) / (hit - open)) : 0;
    }
    function snap() {
      const t = state.tick,
        r = state.route,
        p = state.preset,
        wind = [20, 8, 40, 0][p],
        end = wind + 26,
        off = t >= end,
        k = 4;
      let aura = 0,
        ringR = 0,
        phase = '',
        links = [];
      let owner = P(wind ? -1.3 + 1.3 * sm(0, wind, t) : 0, -1);
      let release = wind + (r === 3 ? 8 : 20),
        pts = [P(-6.55, 2.3), P(6.5, 0.6), P(1.9, -5.25)];
      let people = pts.map((v, j) => {
        let endAt = r === 1 && j === 0 ? wind + 8 : release;
        let q = j === 2 || r === 2 ? 0 : clamp((Math.min(t, endAt) - wind) * 0.018, 0, 0.5);
        return mix(v, owner, q);
      });
      if (!off) {
        aura = t < wind ? 10 : 0;
        ringR = closingRadius(9, t, 0, wind);
        if (r !== 2 && t >= wind && t < release)
          for (let j = 0; j < 2; j++) {
            if (j === 0 && r === 1 && t >= wind + 8) continue;
            links.push({
              j,
              from: lift(people[j], 1),
              to: lift(owner, 1),
              age: t - wind,
              duration: release - wind,
            });
          }
      }
      phase =
        t < wind
          ? '还剩 ' + (wind - t).toFixed(1) + ' 刻  /  内圈 ' + ringR.toFixed(2) + ' 格'
          : t < wind + 1
            ? '一次范围结算 · 筛选牵引对象'
            : links.length
              ? '持续向内牵引 · ' + links.length + ' 条有效锁链'
              : r === 2
                ? '无可牵引目标'
                : '牵引结束 · 撤链';
      // 急转时保持连线两端随实体运动。锁链长度取当刻的空间距离。
      if (r === 4) {
        const a = Math.max(0, t - wind),
          x = 2.2 * sm(2, 7, a) - 3.1 * sm(7, 13, a) + 2.4 * sm(13, 19, a);
        owner = add(owner, [x, 0, 1.8 * sm(3, 13, a)]);
        people[0] = add(people[0], [0, 0, -4.9 * sm(5, 12, a)]);
        for (const l of links) {
          l.from = lift(people[l.j], 1);
          l.to = lift(owner, 1);
        }
      }
      return { t, r, p, k, aura, phase, wind, people, links, ringR, owner, off, end };
    }
    function camera(s) {
      const { k, owner, people } = s,
        v = state.view,
        near = k === 1 ? owner : people[0],
        r = [8.5, 6.6, 7.7, 10.9, 13.3][k];
      let eye = P(0.24, r * 1.26, r * 0.68),
        look = P(0, 0.04, 0.62),
        lens = 0.48;
      if (k === 1) {
        eye = P(0, 8.3, 4.6);
        look = P(0, 0, 0.86);
        lens = 0.44;
      }
      if (k === 0) {
        eye = P(1.08, 12.4, 6.8);
        look = P(0, 0.14, 1.32);
        lens = 0.52;
      }
      if (v === 1) {
        eye = P(0, 0.002, r * 2.1);
        look = P(0, k === 3 || k === 4 ? -1 : 0);
        lens = 0.53;
      }
      if (v === 2) {
        eye = P(2.05, r * 1.19, 2.35);
        look = P(0, 0, 1.03);
        lens = 0.47;
      }
      if (v === 3) {
        eye = lift(near, 1.62);
        look = lift(k === 1 ? P(0.5, -5) : owner, 0.35);
        if (k === 0 || k === 2) look = add(eye, P(0.3, -3, -1.49));
        lens = 0.72;
      }
      if (v === 4) {
        eye = add(near, P(1.35, 4.9, 2.38));
        look = lift(near, 0.98);
        lens = 0.49;
      }
      if (v === 5) {
        eye = add(owner, P(0.12, 5.9, 1.82));
        look = lift(owner, 1.08);
        lens = 0.345;
      }
      if (v === 6) {
        eye = P(0, 7.65, 1.32);
        look = P(0, -1, 1);
        lens = 0.41;
      }
      if (v === 0 && k === 4) look = P(0, 1.56, 0.38);
      if (v === 0 && k === 3) look = P(0, 0.84, 0.53);
      let fw = unit(sub(look, eye)),
        rt = unit(cross(fw, Y)),
        up = cross(rt, fw);
      return { eye, fw, rt, up, lens, guard: +(v === 3) };
    }
    function compose(s, cam) {
      let { k, t, r, p, off, owner, aim, links, tail, fields, mark, people, aura, first, step } = s,
        q = !!state.quiet,
        fp = state.view === 3,
        A = [];
      if (off) return A;
      let c = hex(state.mono ? 'ffe698' : ['57c7ff', '57c7ff', 'ffd45c', 'ffc44d', 'b76cff'][k]),
        hot = mix(c, [1, 1, 1], 0.72),
        edge = state.mono ? c : hex(['2369ef', '307fff', 'ff8523', 'ffa239', '6939eb'][k]);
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
      function line(a, b, w, color = c, al = 1, flat = false, type = 0) {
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
      function ring(a, r, w, col, al, start = 0, span = TAU) {
        if (r <= 0 || al <= 0) return;
        w = Math.min(r * 0.7, Math.max(w, len(sub(a, cam.eye)) * 0.0066));
        let count = Math.max(3, Math.ceil(span * Math.max(10, r * 4.6))),
          arr = [];
        for (let j = 0; j <= count; j++) arr.push(add(lift(a, 0.033), rad(start + (span * j) / count, r)));
        stroke(arr, w, col, al, true);
      }
      function spark(a, side, n, id, age, life, power = 1) {
        if (q) return;
        for (let j = 0; j < n; j++) {
          let m = id + j * 201,
            u = age / life / (0.58 + 0.42 * rand(m)),
            al = cut(0.28, 1, u);
          if (u < 0 || al < 0.01) continue;
          let v = add(rad(rand(m + 4) * TAU, 0.32 + 0.68 * rand(m + 13)), mul(Y, 0.28 + rand(m + 2) * 1.28));
          let pt = add(a, mul(v, side * (1 - (1 - u) ** 2)));
          pt[1] -= side * 0.48 * u * u;
          line(pt, add(pt, mul(v, 0.06 * side + 0.044)), 0.039, hot, power * al);
          halo(pt, 0.11, c, 0.62 * al);
        }
      }
      // 锁链以目标为脉冲起点，平面方向交替；近端收拢，不另画攻击回执。
      if (k === 4) {
        let w = s.wind;
        // 预警环只存在于 [0,w)。生效帧只留中心柔光，不能把半径突然扩回去。
        if (aura > 0) {
          ring(owner, aura, 0.137, c, 1.17);
          let base = lift(owner, 0.034);
          for (let i = 0; i < 12; i++) {
            let ang = (i * TAU) / 12;
            ring(owner, s.ringR, 0.086, hot, 0.98, ang + 0.044, 0.433);
            for (let j of [-1, 1])
              line(add(base, rad(ang, 9.52)), add(base, rad(ang + j * 0.029, 9.95)), 0.094, c, 1, true);
          }
        }
        if (t >= w && t < w + 4) halo(lift(owner, 0.032), 6, c, 0.35 * cut(0, 4, t - w), true);
        if (!state.old) {
          drawTension(s, cam, { stroke, halo, line, ring, spark, c, edge, hot, q, fp });
          return A;
        }
        if (r !== 2) {
          for (let j = 0; j < 2; j++) {
            let ended = r === 3 || (j === 0 && r === 1) ? w + 8 : w + 20,
              age = t - ended;
            if (age >= 0 && age < 4) {
              spark(lift(people[j], 1), 0.35, 8, j * 447, age, 4, 0.63);
              halo(lift(people[j], 1), 0.82, c, 0.38 * cut(0, 4, age));
            }
          }
        }
        for (let { from: a, to: b, j, age: h } of links) {
          let axis = unit(sub(b, a)),
            normal = unit(cross(axis, Y)),
            N = Math.max(2, Math.round(len(sub(b, a)) / 0.474)),
            beat = frac(h / 8 + j * 0.13),
            l = 1;
          if (q) line(a, b, 0.072, c, 0.78);
          else
            for (let i = 0; i < N; i++) {
              let u = (i + 0.5) / N,
                ctr = mix(a, b, u),
                e = i % 2 ? 0.34 : 1.18,
                tilt = add(mul(normal, Math.cos(e)), mul(Y, Math.sin(e))),
                pts = [];
              let shine = cut(0.02, 0.21, Math.abs(beat - u));
              for (let m = 0; m <= 12; m++) {
                let theta = (TAU * m) / 12;
                pts.push(
                  add(
                    ctr,
                    add(
                      mul(axis, (Math.cos(theta) * len(sub(b, a)) * 0.63) / N),
                      mul(tilt, 0.143 * Math.sin(theta))
                    )
                  )
                );
              }
              stroke(pts, 0.063, mix(c, hot, shine), 0.86 + 0.57 * shine);
              if (shine > 0.01) halo(ctr, 0.46, c, shine * 0.44);
            }
          for (let x of [-1, 1]) {
            let pt = mix(a, b, beat);
            line(pt, add(add(pt, mul(axis, -0.28)), mul(Y, 0.16 * x)), 0.079, hot, 0.94);
          }
          halo(a, 0.96, edge, 0.41);
          halo(b, 1.35, c, 0.28);
          if (!q)
            for (let i = 0; i < 3; i++) ring(people[j], 0.58, 0.071, c, 0.85, (i * TAU) / 3 - t * 0.11, 1.39);
        }
      }
      return A;
    }
    function sample(input, draw = true) {
      Object.assign(state, input, { skill: 4 });
      let s = snap(),
        cam = camera(s),
        a = s.people.slice(),
        hide = state.view === 3;
      if (hide) a[0] = below;
      let b = {
        ...state,
        ...cam,
        size: [cv.width, cv.height],
        tex: 0,
        dep: 1,
        center: O,
        rad: 1,
        terrain: 0,
        owner: s.owner,
        target0: a[0] || below,
        target1: a[1] || below,
        target2: a[2] || below,
        target3: a[3] || below,
        showOwner: +(state.body && !(hide && s.k === 1)),
        obstacle: [0, 0, 2.55],
        skill: s.k === 4 ? 1 : 0,
        raise: 0,
        water: 0,
        scaleBody: 1,
        stride: 0,
      };
      const key = [
        b.eye,
        b.fw,
        b.lens,
        b.day,
        b.wall,
        b.obstacle,
        b.skill,
        b.body,
        b.owner,
        b.showOwner,
        a,
      ].join(':');
      const A = compose(s, cam);
      if (draw) stage.draw(b, key, A);
      return { ...s, triangles: A.length / 30, finite: !state.audit || A.every(Number.isFinite) };
    }
    // 张力只影响中段，u=0、1 永远对应同刻两端，断开后不再提交整条链。
    function drawTension(s, cam, { stroke, halo, line, ring, spark, c, edge, hot, q, fp }) {
      const { owner, t, wind: w, links, r, people } = s,
        age = t - w;
      const silver = hex('f5ebff'),
        lilac = hex('d0a5ff');
      function clasp(center, forward, normal, size, alpha, gap = 0, phase = 0) {
        // 近眼链扣在透视下相互叠压，按各扣到相机的距离单独限亮。
        if (fp) alpha *= 0.29 + 0.36 * sm(1, 5, len(sub(center, cam.eye)));
        const pts = [];
        for (let n = 0; n <= 14; n++) {
          const a = phase + gap + ((TAU - gap * 2) * n) / 14;
          const x = Math.cos(a),
            y = Math.sin(a);
          pts.push(
            add(
              center,
              add(
                mul(forward, Math.sign(x) * Math.abs(x) ** 0.76 * size),
                mul(normal, Math.sign(y) * Math.abs(y) ** 0.76 * size * 0.52)
              )
            )
          );
        }
        const width = Math.min(0.1, size * 0.24);
        if (!q && !fp) stroke(pts, width * 2.85, edge, alpha * 0.27);
        stroke(pts, width, c, alpha * 0.83);
        stroke(pts, width * 0.45, silver, alpha * 0.64);
      }
      if (age < 0) {
        const charge = sm(0, w, t),
          rise = sm(0.06, 0.88, charge),
          grip = sm(0.7, 1, charge);
        for (const h of [-1, 1]) {
          const base = add(owner, [h * (0.73 + 0.135 * rise), 0.38 + 0.81 * rise, 0.17]);
          const v = unit([h * (0.3 + 0.76 * grip), 1 - 0.66 * grip, 0.03]);
          for (let i = 0; i < (q ? 1 : 2); i++) {
            const center = add(base, mul(v, 0.43 * i));
            const normal = unit(cross(v, [0, 0, 1]));
            const roll = (i ? 0.97 : 0.27) + 0.29 * Math.sin(0.23 * t + i);
            clasp(
              center,
              v,
              add(mul(normal, Math.cos(roll)), [0, 0, Math.sin(roll)]),
              0.31,
              0.32 + 0.76 * rise,
              0.33 * (1 - grip)
            );
            halo(center, 0.6, c, 0.14 + 0.21 * rise);
          }
          if (!q)
            for (let k = 0; k < 9; k++) {
              const z = frac(t / 11 + rand(k + 32)),
                p = add(base, [h * (rand(k + 8) - 0.5) * 0.46, -0.86 * (1 - z), 0.4 * (rand(k + 62) - 0.5)]);
              line(p, lift(p, 0.08), 0.034, lilac, 0.78 * Math.sin(z * Math.PI) * rise);
            }
        }
      }
      s.sags = [];
      s.fragments = [];
      for (const { j, from: a, to: b, age: h } of links) {
        const d = len(sub(b, a));
        if (d < 0.08) continue;
        const axis = unit(sub(b, a)),
          side = unit(cross(axis, Math.abs(axis[1]) > 0.99 ? [0, 0, 1] : Y));
        const sag = Math.min(0.78, d * 0.109) * cut(0, 1.92, h),
          taut = sm(0.46, 1.87, h) * cut(1.9, 4.3, h);
        // 链节数量在接上时固定；缩短时改变节距，急转时不重排奇偶朝向。
        const count = j === 0 ? 15 : 14,
          beat = frac(h / 8 + j * 0.13);
        const path = (u) => lift(mix(a, b, u), -sag * 4 * u * (1 - u) + 0.044 * taut * Math.sin(u * Math.PI));
        s.sags.push({ j, sag, from: path(0), to: path(1) });
        if (q) {
          stroke(
            Array.from({ length: 10 }, (_, i) => path(i / 9)),
            0.082,
            lilac,
            1
          );
        } else
          for (let i = 0; i < count; i++) {
            const u = (i + 0.5) / count,
              ctr = path(u),
              dir = unit(sub(path(u + 0.006), path(u - 0.006))),
              up = unit(cross(side, dir));
            const tilt = (i % 2 ? 0.32 : 1.39) + 0.185 * Math.sin(t * 0.366 - i * 0.49) + 0.44 * taut;
            const face = add(mul(side, Math.cos(tilt)), mul(up, Math.sin(tilt)));
            const accent = cut(0.018, 0.22, Math.abs(beat - u));
            clasp(ctr, dir, face, (0.65 * d) / count, 0.9 + 0.61 * accent + 0.31 * taut);
            halo(ctr, 0.39, c, (fp ? 0.29 : 1) * (0.35 * accent + 0.13 * taut));
          }
        const middle = path(beat);
        for (let y of [-1, 1]) line(middle, lift(add(middle, mul(axis, -0.235)), y * 0.12), 0.067, hot, 0.84);
        for (const u of [0.07, 0.92]) {
          const pivot = path(u);
          halo(pivot, 0.84, c, (fp ? 0.36 : 1) * (0.33 + 0.44 * taut));
          if (!q) spark(pivot, 0.36, 9, j * 128 + 15, h, 3.65, fp ? 0.48 : 0.84);
        }
        for (let i = 0; i < 3; i++) ring(people[j], 0.58, 0.071, c, 0.85, (i * TAU) / 3 - t * 0.11, 1.39);
      }
      // 断端固定在原先的世界位置。出界、遮挡和自然结束使用相同的碎扣，不向别的目标续接。
      if (r === 2 || q) return;
      for (let j = 0; j < 2; j++) {
        const end = r === 3 || (r === 1 && j === 0) ? 8 : 20,
          dt = age - end;
        if (dt < 0 || dt >= 4.5) continue;
        const fade = cut(0.13, 4.5, dt),
          sides = [lift(people[j], 1), lift(owner, 1)];
        for (let side = 0; side < 2; side++) {
          const dir = unit(sub(sides[1 - side], sides[side])),
            normal = unit(cross(dir, Y));
          const base = add(sides[side], mul(dir, 0.79));
          s.fragments.push([j, side]);
          halo(base, 0.85, c, 0.63 * fade);
          spark(base, 0.65, 13, 317 + side * 751 + j * 17, dt, 4.4, 1);
          for (let sign of [-1, 1]) {
            const p = add(lift(base, 0.145 * dt - 0.055 * dt * dt), mul(normal, sign * (0.05 + 0.105 * dt)));
            const az = sign * (0.61 + dt * 0.69);
            clasp(
              p,
              dir,
              add(mul(normal, Math.sin(az)), mul(Y, Math.cos(az))),
              0.26 * fade,
              fade,
              1.34 + dt * 0.22,
              sign * 1.5
            );
          }
        }
      }
    }

    return { sample, check: stage.check };
  }
  return chainStage(cv);
}
