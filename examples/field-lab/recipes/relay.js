// 使用同一源刻求分镜和画面；机位只改变观察点。
import { add, sub, mul, norm, cross, mix, sm, cut, hex, TAU, rand } from '../math.js';
import { loadShaders, program, buffer } from '../renderer.js';

export async function open(cv) {
  const sh = await loadShaders({
    screen: 'screen.vert',
    space: 'trail.vert',
    world: 'storm-scene.frag',
    air: 'storm-trail.frag',
    copy: 'convergence-light.frag',
  });
  function arcScene(cv) {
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
    function schedule() {
      let { skill: k, preset: p } = state,
        step = [2, 5, 1][p],
        first = p === 2 ? 0 : 15,
        events = [
          p === 2 ? [80] : [80, 100, 120],
          [0, 40],
          Array.from({ length: 4 }, (_, i) => first + i * step),
          [7, 18, 28],
          [20, 40],
        ][k];
      let end = [events.at(-1) + 8, 46, first + 3 * step + 12, 42, 46][k];
      return { end, events, stop: [84, 18, first + step + 1, 10, 27][k], first, step };
    }
    function snap() {
      let { skill: k, tick: t, route: r, preset: p, abort } = state,
        { end, events, stop, first, step } = schedule(),
        cancel = !!abort && t >= stop,
        off = cancel || t >= end;
      let owner = O,
        people = [],
        fields = [],
        links = [],
        tail = [],
        phase = '',
        aim = false,
        mode = '',
        mark = [],
        aura = 0;
      if (k === 2) {
        owner = P(-6, -1.4);
        people = [P(-2.9 - 0.95 * cut(0, 15, t), 1.95), P(-0.55, -1.53), P(2.2, 1.61), P(5.26, -1.37)];
        if (r === 3) people.length = 1;
        if (r === 5)
          people = [P(-2.9 - 0.95 * cut(0, 15, t), 1.95), P(-1.56, 1.55), P(0.14, 1.94), P(1.77, 1.52)];
        let lost = r === 1 && t >= Math.min(8, Math.max(0, first - 1)),
          blocked = r === 4 && t >= first;
        aim = !off && !lost && t < first;
        if (!lost && !blocked && !off)
          for (let j = 0; j < people.length; j++) {
            let age = t - events[j];
            if (age < 0 || age >= 10) continue;
            let from = lift(j ? people[j - 1] : owner, 1),
              to = lift(people[j], 1);
            links.push({ j, from, to, age, duration: 10, blocked: r === 2 && j === 1 });
            if (age < 9) mark.push({ age, q: people[j] });
          }
        phase = lost
          ? '首锁失效 · 本轮取消'
          : blocked
            ? '首跳无视线 · 无接续'
            : aim
              ? '只锁第一人 · 尚未跳转'
              : links.some((x) => x.age < 6)
                ? '第 ' +
                  (links.at(-1).j + 1) +
                  ' 跳 · ' +
                  (links.at(-1).blocked ? '已选中，伤害受阻' : '仅显示已选链路')
                : '链路熄灭';
      }
      if (off) {
        phase = cancel ? '已中断 · 即时清场' : '片段结束';
        mode = 'off';
      }
      return {
        k,
        t,
        r,
        p,
        owner,
        people,
        fields,
        links,
        tail,
        phase,
        mode,
        cancel,
        off,
        mark,
        aura,
        aim,
        end,
        first,
        step,
      };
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
        w = Math.max(w, len(sub(a, cam.eye)) * 0.0066);
        let count = Math.max(3, Math.ceil(span * Math.max(10, r * 4.6))),
          arr = [];
        for (let j = 0; j <= count; j++) arr.push(add(lift(a, 0.033), rad(start + (span * j) / count, r)));
        stroke(arr, w, col, al, true);
      }
      function crack(a, b, w, col, al, seed, jitter = 0.075, n = 8, branches = 0, flat = false) {
        let axis = sub(b, a),
          side = unit(cross(axis, Math.abs(unit(axis)[1]) > 0.92 ? P(0.7, 0.9) : Y)),
          axis2 = flat ? O : unit(cross(side, axis)),
          arr = [a];
        for (let j = 1; j < n; j++) {
          let id = seed + j * 47,
            amp = jitter * (0.45 + 0.55 * Math.sin((Math.PI * j) / n));
          arr.push(
            add(
              mix(a, b, j / n),
              add(mul(side, (rand(id) - 0.5) * 2 * amp), mul(axis2, (rand(id + 13) - 0.5) * 1.6 * amp))
            )
          );
        }
        arr.push(b);
        if (!q) stroke(arr, w * 2.65, edge, al * 0.38, flat);
        stroke(arr, w, col, al, flat);
        if (!q && w > 0.064) stroke(arr, w * 0.36, hot, al * 0.84, flat);
        if (!q)
          for (let j = 0; j < branches; j++) {
            let id = seed + j * 107 + 35,
              v = 2 + Math.floor(rand(id) * (n - 3)),
              d = add(
                arr[v],
                add(
                  mul(axis, 0.13 + rand(id + 2) * 0.2),
                  mul(side, (j % 2 ? 1 : -1) * jitter * (1.6 + rand(id + 4)))
                )
              );
            crack(arr[v], d, w * 0.43, c, al * 0.77, id + 2, jitter * 0.35, 4, 0, flat);
          }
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
      // 惩戒按已发生的跳次显示全段，不让亮头伪装成第二次判定。
      if (k === 2) {
        if (aim) {
          let a = people[0],
            u = t / first;
          for (let i = 0; i < 4; i++) {
            let ang = (i * TAU) / 4,
              ctr = add(lift(a, 0.041), rad(ang, 1.16 - 0.49 * u));
            ring(a, 0.62, 0.079, c, 1.17, ang + 0.14, 1.29);
            for (let x of [-1, 1]) line(ctr, add(ctr, rad(ang + 0.61 * x, 0.29)), 0.078, c, 1.34, true);
            if (!q) line(ctr, lift(ctr, 0.14 + u * 0.45), 0.055, hot, 0.84);
          }
          halo(lift(a, 0.027), 1.67, c, 0.28 + 0.14 * u, true);
        }
        for (let { age, q: a } of mark) {
          let fade = cut(0.23, state.old ? 5 : Math.min(3.6, step + 0.53), age);
          ring(a, 0.62, 0.115, c, fade);
          halo(lift(a, 0.04), 1.46, c, 0.51 * fade, true);
          if (!q)
            for (let j = 0; j < 4; j++)
              ring(a, 0.67 + 0.21 * sm(0, 4, age), 0.068, hot, fade, (j * TAU) / 4 + 0.5, 0.62);
        }
        if (state.old) {
          for (let { from: a, to: b, j, age: h } of links) {
            let fade = 0.87 * cut(0.23, Math.min(step + 0.75, 3.5), h) + 0.2 * cut(0.68, 6, h),
              seed = 123 + j * 397;
            if (fade <= 0) continue;
            crack(a, b, 0.123, c, 1.08 * fade, seed, 0.31, 13, 3);
            if (!q) crack(a, b, 0.061, edge, 0.87 * fade, seed + 207, 0.43, 17, 2);
            let x = Math.min(1, h / Math.min(1.65, step));
            halo(mix(a, b, x), 0.71, hot, fade * 0.48);
            halo(b, 0.96, edge, 0.42 * fade);
            spark(b, 0.75, 11, seed, h, 3.65);
          }
        } else {
          // 选中瞬间已经整段接通。枝杈从同一折点生长，先淡出，不能在下一跳前返亮。
          s.pulses = [];
          for (const { j, from: a, to: b, age: h } of links) {
            const id = 397 * j + 126,
              dist = len(sub(b, a)),
              reach = Math.min(1, dist / 4),
              life = Math.min(3.7, step * 1.15 + 0.64);
            const main = cut(0.12, life, h),
              branch = q ? 0 : cut(0.04, Math.min(0.76 * step, 1.42), h);
            if (main <= 0 || dist < 0.01) continue;
            const axis = unit(sub(b, a)),
              n = unit(cross(axis, Y)),
              up = unit(cross(n, axis)),
              N = Math.max(5, Math.round(dist * 2.65));
            const spine = [a];
            for (let i = 1; i < N; i++) {
              const u = i / N,
                z = id + i * 173,
                amp = (0.085 + 0.14 * reach) * (0.54 + 0.46 * Math.sin(u * Math.PI));
              spine.push(
                add(
                  mix(a, b, u),
                  add(
                    mul(n, amp * (rand(z) - 0.5) * 2.05),
                    mul(up, amp * (Math.sin(i * 2.03 + 0.39 * h + j) * 0.69 + rand(z + 7) - 0.5))
                  )
                )
              );
            }
            spine.push(b);
            s.pulses.push({ j, main, branch, start: spine[0], end: spine[N] });
            const w = (0.061 + 0.048 * reach) * (fp ? 0.68 : 1);
            if (!q) stroke(spine, w * 2.5, edge, main * 0.39);
            stroke(spine, w, c, main * 1.18);
            stroke(spine, w * 0.45, hot, main * 0.99);
            if (branch > 0.001)
              for (let m = 0; m < (dist < 2 ? 1 : 3); m++) {
                const i = 1 + Math.floor((N - 2) * (0.18 + 0.31 * m)),
                  p = spine[i],
                  flip = m % 2 ? 1 : -1;
                const stepAt = (x, y, z) =>
                  add(p, add(mul(axis, x * reach), add(mul(n, y * reach * flip), mul(up, z * reach))));
                const bent = stepAt(0.22, 0.31, 0.19 * flip),
                  knuckle = stepAt(0.4, 0.28, 0.31 * flip);
                const end = stepAt(0.56 + rand(id + m) * 0.23, 0.62, 0.64 * flip);
                stroke([p, bent, knuckle, end], w * 0.5, c, branch * 0.9);
                if (m === 1 && dist > 3)
                  stroke(
                    [bent, stepAt(0.12, 0.46, 0.23), stepAt(0.16, 0.76, 0.26)],
                    w * 0.32,
                    edge,
                    branch * 0.78
                  );
              }
            halo(b, 0.82, c, 0.57 * main);
            halo(b, 0.23, hot, 0.94 * main, false, 0.23, true);
            if (!q) spark(b, 0.43, 6, id, h, Math.min(life, 2.35), 0.68);
          }
        }
      }

      return A;
    }
    function render(draw = true) {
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
        obstacle: [-0.31, 0, 3.86],
        skill: s.k === 4 ? 1 : 0,
        raise: 0,
        water: 0,
        scaleBody: 1,
        stride: 0,
      };
      let cache = [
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
      let A = compose(s, cam);
      s.finite = !state.audit || A.every(Number.isFinite);
      s.triangles = A.length / 30;
      if (!draw) return s;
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
      return s;
    }

    function sample(input, draw = true) {
      Object.assign(state, input, { skill: 2 });
      return render(draw);
    }
    return { sample, check: () => gl.getError() };
  }
  return arcScene(cv);
}
