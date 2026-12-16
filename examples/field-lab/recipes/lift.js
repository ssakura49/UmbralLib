// 使用同一源刻求分镜和画面；机位只改变观察点。
import { add, sub, mul, norm, cross, mix, clamp, sm, cut, hex, TAU, rand } from '../math.js';
import { loadShaders, program, buffer } from '../renderer.js';

export async function open(cv) {
  const sh = await loadShaders({
    screen: 'screen.vert',
    space: 'trail.vert',
    world: 'lift-scene.frag',
    air: 'gravity-trail.frag',
    copy: 'convergence-light.frag',
  });
  function liftScene(cv) {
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
    // 只在预警窗口绘制倒计时环，外圈有独立的范围职责。
    function closingRadius(size, now, open, hit) {
      return hit > open && now >= open && now < hit ? size * ((hit - now) / (hit - open)) : 0;
    }

    const sat = (x) => clamp(x, 0, 1),
      trans = (a, b, t) => sat((t - a) / (b - a)),
      ease = (a, b, t) => sm(a, b, t),
      same = (a, b) => Math.abs(a - b) < 1e-6;
    function schedule(k = state.skill, p = state.preset, r = state.route) {
      let w = [p === 1 ? 10 : p === 2 ? 40 : 20, p === 3 ? 60 : 30, p === 3 ? 20 : 35, 20, 35][k],
        d = [p === 3 ? 0 : 10, p === 1 ? 10 : 40, p === 1 ? 1 : p === 2 ? 21 : 160, 20, 160][k],
        step = k === 2 && p === 2 ? 1 : 20,
        limit = w + d,
        events =
          k === 2
            ? Array.from({ length: Math.ceil(d / step) }, (_, i) => w + i * step)
            : k === 1
              ? [w, limit - 10, limit]
              : k === 4
                ? r
                  ? [20, 30, 35, 60, 70]
                  : [35, 65, 75]
                : [w];
      return {
        w,
        wind: w,
        d,
        step,
        limit,
        events,
        end: k === 4 ? 201 : k === 0 ? Math.max(limit, w + 5) + 6 : limit + 6,
        stop: [w + 3, w + Math.min(14, d - 2), w + Math.min(23, d - 1), w + 7, 39][k],
        R: [p === 4 ? 10 : 8, 12, 48, 10, 0][k],
      };
    }
    function lifted(t, p, r) {
      let { w, d, limit, R, end, stop } = schedule(1, p),
        age = t - w,
        active = age >= 0 && t < limit,
        closing = active && t >= limit - 10,
        after = t - limit,
        center = P(0, 1),
        people = [],
        speed = p === 2 ? 0 : 0.22;
      function bodyAt(x, z, delay, block) {
        let h = block ? 0 : Math.min(5.86, clamp(Math.min(t, limit) - w - delay, 0, d) * speed * 0.83);
        return add(center, P(x, z, Math.max(0, h - 0.047 * Math.max(0, after) ** 2)));
      }
      let main = bodyAt(1.75 * sm(0, w, t), 0.75 * sm(4, w, t), 0, r === 2);
      people.push(main);
      if (r === 1) {
        let leaving = 14 * sm(w + 7, w + 22, t);
        main[0] += leaving;
        if (leaving > 10.1) main[1] = Math.max(0, main[1] - (leaving - 10.1) * 1.08);
        people.push(bodyAt(-14 + 10 * sm(w + 3, w + 14, t), -1, 7, false));
      }
      if (r === 4) people.push(bodyAt(-5, 1, 0, false), bodyAt(13.6 - 8 * sm(w + 3, w + 15, t), -3, 8, false));
      let locked =
        t >= 0 &&
        t < limit &&
        !(r === 3 && age >= 6) &&
        Math.hypot(main[0] - center[0], main[2] - center[2]) <= R &&
        main[1] <= 6;
      return {
        k: 1,
        t,
        p,
        r,
        R,
        end,
        stop,
        owner: below,
        center,
        people,
        wind: w,
        age,
        d,
        active,
        closing,
        after,
        locked,
        speed,
        off: t < 0 || t >= end,
        phase:
          age < 0
            ? '预警 · 场心已固定'
            : closing
              ? '仍在抬升 · 重力恢复前 ' + Math.ceil(limit - t) + ' 刻'
              : active
                ? '逆重力生效' + (r === 2 ? ' · 主目标受阻' : speed ? ' · 竖向上浮' : ' · 零抬升速度')
                : after < 6
                  ? '重力恢复 · 光屑落下'
                  : '场地已清',
      };
    }
    function snap() {
      let s = lifted(state.tick, state.preset, state.route),
        t = s.t,
        abort = state.abort;
      s.cancel = !!abort && t >= s.stop;
      if (s.cancel || s.off)
        Object.assign(s, {
          off: true,
          waves: [],
          ghosts: [],
          active: false,
          ids: [],
          push: [],
          targets: [],
          check: false,
          links: [],
          aura: 0,
          ringR: 0,
          locked: false,
          impact: false,
          closing: false,
          phase: s.cancel ? '已中断 · 即时清场' : '片段结束',
        });
      return s;
    }
    function camera(s) {
      let { k, owner, people } = s,
        v = state.view,
        near = people[0],
        eye = P(0.35, 15.4, 11.4),
        look = P(0, 0.54, 0.36),
        lens = 0.54;
      if (k === 1) {
        eye = P(1.75, 23.2, 13.1);
        look = P(0, 3.4, 1.15);
        lens = 0.495;
      }
      if (k === 2) {
        eye = P(3.75, 9.3, 9.66);
        look = lift(near, 2);
        lens = 0.396;
        if (s.r === 1) {
          eye = P(1, 14.1, 10.8);
          look = P(0, 0, 6.92);
          lens = 0.442;
        }
      }
      if (k === 4) {
        eye = P(-0.45, 25.7, 14.8);
        look = P(-2.65, 2.7, 2.66);
        lens = 0.489;
      }
      if (v === 1) {
        let h = [22, 28, 18, 22, 36][k];
        eye = P(0, k === 1 ? 1.002 : -0.998, h);
        look = P(0, k === 1 ? 1 : -1);
        lens = 0.515;
      }
      if (v === 2) {
        eye = P(3, 14.5, 1.15);
        look = P(0, 1, 2.8);
        lens = 0.42;
        if (k === 2) {
          eye = add(near, P(0.85, 6.26, -4.75));
          look = lift(near, 2.67);
          lens = 0.39;
        }
      }
      if (v === 3) {
        eye = lift(near, 1.62);
        look =
          k === 1 ? add(eye, P(-0.58, -3, -1.48)) : k === 2 ? add(eye, P(0.14, -3, 1.23)) : lift(owner, 0.17);
        lens = 0.77;
      }
      if (v === 4) {
        eye = add(near, P(1.95, 6.7, 2.47));
        look = lift(near, k === 2 ? 2.26 : 1);
        lens = 0.48;
      }
      if (v === 5) {
        eye = P(0.24, 19.8, 3.54);
        look = P(0, 0, 4.63);
        lens = 0.361;
      }
      let fw = unit(sub(look, eye)),
        rt = unit(cross(fw, Y)),
        up = cross(rt, fw);
      return { eye, fw, rt, up, lens, guard: +(v === 3) };
    }
    function compose(s, cam) {
      if (s.off) return [];
      if (s.waves) return s.waves.flatMap((f) => compose(f, cam));
      let { k, t, r, p, owner, people, age, d, wind: w, after, links, aura, R } = s,
        q = !!state.quiet,
        fp = state.view === 3,
        A = [];
      let c = hex(state.mono ? 'bd91ff' : ['a56be8', 'b88cff', '7952da', 'b76cff'][k]),
        hot = mix(c, [1, 1, 1], 0.78),
        ice = mix(c, [0.64, 0.91, 1], 0.7),
        edge = state.mono ? c : hex(['6238dc', '9164ef', '5736cd', '6939eb'][k]);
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

      function at(o, a, r, h = 0) {
        return lift(add(o, rad(a, r)), h);
      }
      function bar(a, b, width, tint, alpha, flat = false) {
        if (!q) line(a, b, width * 3.3, c, 0.22 * alpha, flat);
        line(a, b, width, tint, alpha, flat);
      }
      function facet(o, a, rx, ry, col, al, flat = true) {
        let along = rad(a, rx),
          side = flat ? rad(a + Math.PI / 2, ry) : mul(Y, ry);
        quad(add(o, along), add(o, side), sub(o, along), sub(o, side), col, al, 2);
      }
      function ridge(o, theta, r, span, depth, lw, tint, amp) {
        let tip = at(o, theta, r - depth);
        for (let sign of [-1, 1]) bar(at(o, theta + sign * span, r), tip, lw, tint, amp, true);
      }
      function star(o, scale, al, col = hot) {
        halo(o, scale * 2.7, c, 0.39 * al);
        halo(o, scale * 0.7, col, 1.84 * al, false, scale * 1.69, true);
        halo(o, scale * 1.26, col, 0.82 * al, false, scale * 0.37, true);
      }
      function rim(o, rad0, width, alpha, col = c) {
        ring(o, rad0, width, col, alpha);
        if (!q) ring(o, rad0 - 0.08, width * 2.8, edge, alpha * 0.2);
      }
      function lineDot(a, b, v, size, al) {
        let x = mix(a, b, v);
        halo(x, size * 2, c, al * 0.5);
        halo(x, size, hot, al * 1.35, false, size, true);
      }
      // 逆重力场：六处短翼借用六曜节奏，不绘满内网。所有漂浮细节共用 24 个固定采样位。
      if (k === 1) {
        let o = s.center,
          foot = lift(o, 0.042),
          warm = age < 0,
          closing = s.closing,
          soft = s.speed > 0 ? 1 : 0,
          hold = after >= 0,
          a = warm ? 0.52 + 0.36 * sm(0, w, t) : 1;
        let beat = closing ? 0.5 + 0.5 * Math.cos(((t - (w + d - 10)) * TAU) / 4) : 0,
          shine = closing ? 0.63 + beat * 0.37 : 0,
          white = mix(c, [1, 0.985, 1], shine),
          peel = hold ? cut(0, 6, after) : 1;
        if (!hold) {
          rim(o, R, 0.146, a, closing ? mix(c, hot, 0.39 + 0.53 * beat) : c);
          let pulse = 0.5 + 0.5 * Math.sin(t * 0.29);
          for (let j = 0; j < 6; j++) {
            let phi = (j * TAU) / 6 + 0.13,
              br = at(foot, phi, R - 0.74);
            let color = closing ? white : ice;
            ring(o, R - 0.37, 0.11, color, a * (0.55 + 0.22 * pulse + shine * 0.7), phi - 0.295, 0.59);
            if (state.old) {
              for (let h of [-1, 1]) {
                let tip = at(foot, phi, R - 1.36),
                  turn = at(foot, phi + h * 0.084, R - 0.6),
                  outer = at(foot, phi + h * 0.238, R - 0.6);
                bar(tip, turn, 0.12, color, a * (0.78 + 0.5 * shine), true);
                bar(turn, outer, 0.075, white, a * 0.78, true);
                if (!q) {
                  let angle = phi + h * 0.34;
                  bar(at(foot, angle, R - 0.57), at(foot, angle, R - 0.03), 0.087, color, a * 0.88, true);
                  halo(br, 1.75, c, (0.13 + shine * 0.29) * a, true);
                }
              }
              facet(br, phi, 0.42, 0.245, closing ? white : hot, 1.32 * a);
              halo(br, 0.84, white, shine * 0.67);
              if (!warm) {
                let h = 0.56 + 0.24 * pulse + shine * 0.51;
                for (let x of [-1, 1])
                  bar(at(br, phi + x * 1.57, 0.32, 0.2), lift(br, h), 0.082, color, 0.67 + shine * 0.46);
              }
            } else {
              // 预警贴地展开，首判才将折翼向上翻。末十刻只收窄、变白，不提前向下指。
              const liftAt = warm ? 0 : 0.24 + 0.76 * sm(0, 2.1, age),
                endAt = closing ? sm(d - 10, d, age) : 0;
              const crown = liftAt * (1.64 + 0.18 * pulse + 0.22 * endAt),
                width = 0.117 - 0.038 * endAt;
              const head = at(foot, phi, R - 1.68 + 0.8 * liftAt, crown),
                glass = mix(ice, hot, 0.25 + 0.7 * endAt);
              s.wings ??= [];
              s.wings.push({ j, height: crown, up: !warm });
              for (const sign of [-1, 1]) {
                const root = at(foot, phi + sign * 0.24, R - 0.46),
                  heel = at(foot, phi + sign * width, R - 0.57, 0.11 * liftAt);
                bar(root, heel, 0.064, color, 0.67 * a, true);
                const elbow = at(foot, phi + sign * width * 0.65, R - 0.61, crown * 0.52);
                bar(heel, elbow, 0.093, color, 0.9 * a, warm);
                bar(elbow, head, 0.1, glass, 1.05 * a, warm);
                if (!q) {
                  let back = at(foot, phi + sign * 0.16, R - 0.28, 0.048);
                  bar(root, back, 0.043, color, 0.6 * a, true);
                  halo(heel, 0.72, white, 0.25 * a);
                }
                if (!warm) {
                  const t0 = lift(head, -0.47 * liftAt);
                  bar(at(foot, phi + sign * 0.043, R - 0.66, 0.26 * crown), t0, 0.06, ice, 0.85, false);
                }
              }
              if (!warm) {
                const h = frac(age / 8 + j * 0.18);
                let p = lift(br, 0.14 + h * crown);
                bar(lift(p, -0.23), p, 0.072, hot, 0.7 * Math.sin(Math.PI * h));
                if (!q) halo(head, 0.78, c, 0.46);
              }
              facet(br, phi, 0.33, 0.235, hot, a);
              if (!q) halo(br, 1.28, c, 0.19 * a, true);
            }
            if (!q) {
              let u = phi + 0.4 + frac(t * 0.013) * TAU;
              ring(o, R - 0.17, 0.067, hot, 0.68 * a, u, 0.108);
            }
          }
          if (s.locked) {
            let m = people[0];
            for (let j = 0; j < 4; j++) {
              let phi = (j * TAU) / 4 + t * 0.011;
              ring(m, 0.86, 0.077, hot, a * 0.96, phi + 0.19, 1.17);
              facet(at(m, phi, 0.765, 0.036), phi, 0.161, 0.104, white, a);
            }
            halo(lift(m, 0.06), 1.43, c, 0.29, true);
          }
          if (!q) {
            halo(foot, R * 1.18, edge, (warm ? 0.058 : 0.136) + 0.09 * shine, true);
            // 六段彼此分离的贴地雾光，向上翻，内圈保持通透。
            for (let m = 0; m < 6; m++) {
              let u = (TAU * m) / 6 + 0.13,
                h = frac(t * 0.057 + m * 0.415),
                pos = at(foot, u, R - 0.92, 0.25 + (warm ? 0.24 : 0.82) * h);
              let amp = (warm ? 0.092 : 0.215) * Math.sin(h * Math.PI);
              halo(pos, 1.6, white, amp, false, 0.37 + h * 0.4);
              if (!warm) {
                for (let s of [-1, 1]) {
                  let a = at(foot, u + s * 0.082, R - 1.1, 0.11);
                  line(a, add(lift(a, 0.46 + h), rad(u, -0.32)), 0.68, white, amp * 1.4, false, 6);
                }
              }
            }
          }
        }
        let tm = Math.min(w + d, t),
          count = q ? 9 : 24;
        for (let i = 0; i < count; i++) {
          let seed = 666 + i * 313,
            u = i * 2.39996323,
            dist = (0.196 + 0.72 * Math.sqrt(rand(seed))) * R,
            period = 22 + rand(seed + 1) * 14,
            f = frac((Math.max(0, tm - w) + period * rand(seed + 8)) / period),
            height = warm
              ? 0.1 + 0.27 * (0.5 + 0.5 * Math.sin(t * 0.19 + i))
              : 0.32 + soft * 5.08 * f * sm(-2, 10, tm - w),
            amp =
              peel *
              (warm
                ? 0.47 + 0.23 * Math.sin(t * 0.16 + i)
                : (0.67 + 0.39 * shine) * (0.15 + 0.85 * Math.sin(f * Math.PI) ** 0.72));
          let pt = at(
            foot,
            u + 0.019 * Math.sin(tm * 0.13 + i),
            dist,
            height - Math.max(0, after) ** 2 * 0.045
          );
          if (pt[1] < 0.06) continue;
          let tint = i % 3 ? white : ice,
            scale = (0.125 + 0.14 * rand(seed + 2)) * (warm ? 0.67 : 1),
            glow = amp * (warm ? 0.69 : 1.16);
          if (i % 3 === 0 && !q) {
            let axis = rad(i + tm * 0.093, scale * 1.21),
              across = mul(
                unit(add(Y, rad(i + tm * 0.061 + Math.PI / 2, Math.cos(tm * 0.14 + i) * 1.6))),
                scale * 1.28
              );
            quad(sub(pt, axis), add(pt, across), add(pt, axis), sub(pt, across), tint, glow * 0.93, 2);
            line(add(pt, across), add(pt, axis), 0.041, hot, glow);
            halo(pt, 0.43, tint, 0.42 * glow);
          } else star(pt, scale, glow, tint);
          if (!warm && !hold && soft) {
            let tail = Math.min(height - 0.1, (0.58 + rand(seed + 35) * 1.12) * (closing ? 0.49 : 1));
            bar(lift(pt, -tail), pt, 0.045, tint, glow * 0.82);
            if (!q) {
              line(lift(pt, -tail), pt, 0.48, c, 0.33 * glow, false, 6);
              if (i % 3 === 0) halo(lift(pt, -0.38), 0.65, c, 0.34 * glow, false, 1.44);
            }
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
        showOwner: +(state.body && s.k !== 1 && s.k !== 2),
        obstacle: state.wallAt ?? (s.k === 2 ? [0.5, 4.1, 3.86] : [-0.31, 0, 3.86]),
        skill: 1,
        roof: +(s.k === 1 && s.r === 2),
        roofAt: P(1.75, 1.75),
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
        b.roof,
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
      Object.assign(state, input, { skill: 1 });
      return render(draw);
    }
    return { sample, check: () => gl.getError() };
  }
  return liftScene(cv);
}
