// 使用同一源刻求分镜和画面；机位只改变观察点。
import { add, sub, mul, dot, norm, cross, mix, clamp, sm, cut, hex, TAU, rand } from '../math.js';
import { loadShaders, program, buffer } from '../renderer.js';

export async function open(cv) {
  const sh = await loadShaders({
    screen: 'screen.vert',
    space: 'trail.vert',
    world: 'arena-scene.frag',
    air: 'convergence-trail.frag',
    copy: 'convergence-light.frag',
  });
  function clockScene(cv) {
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
    const UP = [0, 1, 0],
      FAR = [0, -20, 0],
      ORIGIN = [0, 0, 0];
    const HALF_SECTOR = Math.PI / 4;
    const polar = (center, radius, angle, height = 0) => [
      center[0] + radius * Math.cos(angle),
      center[1] + height,
      center[2] + radius * Math.sin(angle),
    ];
    const deltaAngle = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
    const between = (t, a, b) => a <= t && t < b;
    // 沿用二稿曲线，把光膜抵达真实外缘的时刻校准到第 4 刻，预警和起爆钟不变。
    const PUSH_TICKS = 4;
    const PUSH_RATE = (5.5 * (1 - (1 - 0.945 / 1.025) ** (1 / 1.16))) / PUSH_TICKS;
    const TAIL_END = 8.5 / PUSH_RATE;
    const waveTime = (t) => (t < 0 ? t : t * PUSH_RATE);

    function wheelCue(age, warning, step) {
      if (age < 0 || age >= warning + 4 * step) return { phase: 'idle', sector: -1, power: 0 };
      const active = Math.floor(age) - warning;
      const sector = Math.floor(active / step);
      const since = active < 0 ? -1 : active % step;
      if (sector >= 0 && sector < 4 && since < 4) {
        return { phase: 'burst', sector, power: 1 - since * 0.14, hit: since === 0 };
      }
      const next = active < 0 ? 0 : sector + 1;
      if (next >= 4) return { phase: 'idle', sector: -1, power: 0 };
      const remaining = warning + step * next - Math.floor(age);
      return {
        phase: 'warning',
        sector: next,
        remaining,
        power: remaining <= 5 ? (remaining % 2 ? 0.84 : 0.48) : 0.32,
      };
    }

    function wheelField(tick, center, base, params, offset, cancelled) {
      const { warning, step, outer } = params;
      const age = tick - offset;
      if (age < 0 || age >= cancelled) return null;
      const cue = wheelCue(age, warning, step);
      // 原三稿仍提供扇面、预闪和残丝；接触时刻另以连续前沿为准。
      const previous = Math.min(3, Math.floor((age - warning) / step));
      const lag = age - warning - previous * step;
      const tail = previous >= 0 && lag >= 4 && lag < TAIL_END;
      if (cue.phase === 'idle' && !tail) return null;
      const sector = cue.phase === 'idle' ? previous : cue.sector;
      const direction = base + (sector * Math.PI) / 2;
      // 下一片先给出边线，待旧波的亮头离开，才让新底纹升到预警亮度。
      const chargeIn = cue.phase === 'warning' && previous >= 0 ? sm(4, 6.55, lag) : 1;
      const remnant =
        tail && cue.phase !== 'idle'
          ? {
              center,
              age,
              outer,
              base,
              sector: previous,
              direction: base + (previous * Math.PI) / 2,
              burstAge: lag,
              phase: 'tail',
              power: 0,
              residual: true,
            }
          : null;
      return {
        center,
        age,
        outer,
        base,
        ...cue,
        sector,
        direction,
        chargeIn,
        burstAge: age - warning - sector * step,
        phase: cue.phase === 'idle' ? 'tail' : cue.phase,
        remnant,
        contains: (radius, angle, y = 0) =>
          !!cue.hit &&
          radius <= outer &&
          Math.abs(y) <= 8 &&
          Math.abs(deltaAngle(angle, direction)) <= HALF_SECTOR + 1e-8,
      };
    }

    function fieldShot(tick, route, preset, wheel) {
      const params = wheel
        ? preset
          ? { warning: 24, step: 20, outer: 14 }
          : { warning: 30, step: 15, outer: 20 }
        : preset
          ? { warning: 24, duration: 96, interval: 8, outer: 14, from: 8, to: 4 }
          : { warning: 30, duration: 120, interval: 10, outer: 20, from: 10, to: 3 };
      const base = 0.18;
      const offset = wheel ? 8 : 13;
      const cancelled =
        route === 3 ? (wheel ? params.warning + params.step + 3 : params.warning + 15) : Infinity;
      const specs =
        route === 2
          ? [
              [[-5, 0, -3], 0],
              [[6, 0, 4], offset],
            ]
          : [[ORIGIN, 0]];
      const fields = specs
        .map(([center, delay], i) =>
          wheel
            ? wheelField(tick, center, base + i * 0.92, params, delay, cancelled)
            : ringField(tick, center, params, delay, cancelled)
        )
        .filter(Boolean);
      const stand = wheel ? polar(ORIGIN, 10.1, base, 0) : [13 - 9 * sm(24, 58, tick), 0, 1];
      const owner = wheel ? specs[0][0] : [-12, 0, -7];
      const people = [stand, wheel ? polar(ORIGIN, 10.8, base + Math.PI * 0.49) : [-4.3, 0, -3.2]];
      const end = wheel ? params.warning + 3 * params.step + TAIL_END : params.warning + params.duration + 10;
      const primary = fields[0];
      const wave = wheel && primary && (primary.remnant || (primary.burstAge >= 0 && primary));
      const distance = wave && Math.min(1, sweepAt(wave.burstAge)) * wave.outer;
      const band = wave
        ? ` ｜ 第 ${wave.sector + 1} 区${wave.burstAge >= PUSH_TICKS ? '外缘消散' : `波前 ${distance.toFixed(1)} 格`}`
        : '';
      const readout = primary
        ? wheel
          ? `第 ${primary.sector + 1} 区 · ${primary.hit ? '现行整区判伤' : primary.burstAge >= 0 ? '起爆后' : `距引爆 ${primary.remaining} 刻`}${band}`
          : `安全半径 ${primary.safe.toFixed(2)} 格 · 外缘 ${primary.outer} 格 · ${primary.check ? '本刻判伤' : primary.ending ? '场地余光' : '等待判伤刻'}`
        : '场地提示已清除';
      const marks = wheel
        ? [
            [0, '首区'],
            [params.warning - 5, '首区预闪'],
            [params.warning + 2, '推击波前'],
            [params.warning + PUSH_TICKS, '抵达外缘'],
            [params.warning + 5.4, '外缘裂丝'],
            ...[0, 1, 2, 3].map((i) => [params.warning + i * params.step, `引爆 ${i + 1}`]),
            [end, '清场'],
          ]
        : [
            [4, '三笔起势'],
            [params.warning * 0.4, '描环'],
            [params.warning - 5, '预备'],
            [params.warning, '首判合环'],
            [params.warning + 5 * params.interval, '内缘收缩'],
            [params.warning + params.duration - params.interval, '末判'],
            [end - 10, '停判'],
            [end - 5, '收笔'],
            [end, '清场'],
          ];
      if (isFinite(cancelled)) marks.push([cancelled, '中断']);
      if (route === 2) marks.push([end + offset, '第二场清场']);
      marks.sort((a, b) => a[0] - b[0]);
      return {
        tick,
        center: ORIGIN,
        owner,
        people,
        stand,
        wall: route === 1,
        obstacle: wheel ? [4, 0, 1.15] : [8.6, 0, 1.5],
        fields,
        readout,
        marks,
        phase: primary
          ? wheel
            ? primary.burstAge >= 0
              ? primary.hit
                ? '根部起爆'
                : primary.burstAge >= PUSH_TICKS
                  ? '外缘消散'
                  : '扇面外推'
              : primary.remnant
                ? '余波散开 · 下一区预警'
                : '扇区预警'
            : primary.warning
              ? primary.age < params.warning * 0.6
                ? '三笔描环'
                : '预备 · 外环未合'
              : primary.ending
                ? '停判 · 收笔'
                : primary.age < params.warning + 3
                  ? '首判 · 双环闭合'
                  : '安全圈收束'
          : '清场',
        life: Math.ceil(end + (route === 2 ? offset : 0) + 3),
      };
    }

    // 在同一函数上求波前和接触时刻。每刻只覆盖前刻未到、本刻刚扫过的区域，尾丝不再记账。
    function contact(r, outer) {
      if (r < 0 || r > outer) return Infinity;
      if (r <= sweepAt(0) * outer) return 0;
      return (
        (PUSH_TICKS * (1 - (1 - (r / outer - 0.055) / 1.025) ** (1 / 1.16))) /
        (1 - (1 - 0.945 / 1.025) ** (1 / 1.16))
      );
    }
    function wheelNow(t, r, p) {
      const s = fieldShot(t, r, p, true),
        base = 0.18,
        outer = p ? 14 : 20,
        step = p ? 20 : 15,
        first = p ? 24 : 30;
      const groups =
        r === 2
          ? [
              [[-5, 0, -3], 0],
              [[6, 0, 4], 8],
            ]
          : [[ORIGIN, 0]];
      if (r === 4) {
        s.people = [0.15, 0.52, 0.94].map((f, i) => polar(ORIGIN, f * outer, base + [-0.28, 0.19, -0.05][i]));
        s.stand = s.people[1];
      }
      s.events = [];
      s.contacts = [];
      s.fronts = [];
      groups.forEach(([origin, lag], g) => {
        const stop = r === 3 ? first + step + 3 : Infinity;
        if (t >= stop) return;
        for (let i = 0; i < 4; i++) {
          const born = first + lag + step * i,
            dt = t - born,
            direction = base + g * 0.92 + (i * Math.PI) / 2;
          if (dt >= 0 && dt <= 4) s.fronts.push({ g, i, dt, radius: Math.min(1, sweepAt(dt)) * outer });
          s.people.forEach((target, j) => {
            const [x, y, z] = sub(target, origin),
              rad = Math.hypot(x, z);
            if (
              Math.abs(y) > 8 ||
              rad > outer ||
              Math.abs(deltaAngle(Math.atan2(z, x), direction)) > HALF_SECTOR + 1e-8
            )
              return;
            const arrival = state.old ? 0 : contact(rad, outer),
              due = born + Math.ceil(arrival - 1e-8);
            if (due >= stop) return;
            const evt = { g, i, j, born, rad, arrival: born + arrival, due, dt: dt - arrival };
            s.events.push(evt);
            if (evt.dt >= 0 && evt.dt < 2.45) s.contacts.push(evt);
          });
        }
      });
      s.passed = s.events.filter((e) => t >= e.due).map((e) => [e.g, e.i, e.j]);
      s.phase =
        s.fronts.length && t < first + 3 * step + 4.01
          ? '第 ' + (s.fronts[0].i + 1) + ' 区 · 波前 ' + s.fronts[0].radius.toFixed(1) + ' 格'
          : s.phase;
      if (r === 3 && t >= first + step + 3) s.phase = '中断 · 清场';
      return s;
    }
    const state = {
      skill: 0,
      route: 0,
      preset: 0,
      view: 0,
      tick: 0,
      playing: true,
      rate: 12,
      day: 0,
      quiet: 0,
      body: 1,
      blank: 0,
    };

    const colors = {
      gold: hex('f9ae56'),
      bright: hex('ffe2a1'),
      bronze: hex('9f634b'),
      copper: hex('df783c'),
      cyan: hex('79f1ed'),
      shell: hex('20768c'),
      silver: hex('fff2ce'),
      slate: hex('6b879f'),
    };

    function cameraFor(shot) {
      const aim = state.skill === 2;
      const firstGoal = aim ? [-7.8, 1.65, 0] : state.skill === 0 ? [18, -0.8, 1.5] : [-1, 0.2, -1.6];
      const settings = aim
        ? [
            [[3.5, 6, 14.5], [0, 0.6, 0], 0.48],
            [[-1.6, 2.45, 10.1], [1, 0.68, 0], 0.49],
            [add(shot.stand, [0, 1.62, 0]), firstGoal, 0.59],
            [[0, 15, 0], ORIGIN, 0.52],
            [[5, 11, 25], ORIGIN, 0.48],
          ]
        : [
            [[17, 34, 20], [0, -0.2, 0], 0.58],
            [[17, 3.2, 12], [0, 0.15, -3], 0.5],
            [add(shot.stand, [0, 1.62, 0]), firstGoal, 0.6],
            [[0, 46, 0], ORIGIN, 0.51],
            [[27, 38, 42], ORIGIN, 0.52],
            [[-12, 10, -2.18], [7, 0.42, 1.27], 0.51],
            [[3.5, 6.6, 20], [8, 0.65, 1], 0.48],
          ];
      const [eye, goal, lens] = settings[state.view];
      const fw = norm(sub(goal, eye));
      const rt = state.view === 3 ? [1, 0, 0] : norm(cross(fw, UP));
      return { eye, fw, rt, up: cross(rt, fw), lens, guard: +(state.view === 2) };
    }

    function build(shot, camera) {
      const additive = [],
        smoke = [];
      const { gold, bright, bronze, copper, cyan, shell, silver, slate } = colors;
      const lite = !!state.quiet;
      const diagnostics = { horizon: [], wheel: [], aim: null };
      let highest = 0;
      function quad(a, b, c, d, col, opacity, mode = 9, target = additive, farOpacity = opacity) {
        if (Math.max(opacity, farOpacity) <= 0.002) return;
        highest = Math.max(highest, a[1], b[1], c[1], d[1]);
        for (const [pos, u, v, strength] of [
          [a, -1, -1, opacity],
          [b, -1, 1, opacity],
          [c, 1, 1, farOpacity],
          [a, -1, -1, opacity],
          [c, 1, 1, farOpacity],
          [d, 1, -1, farOpacity],
        ]) {
          target.push(...pos, ...col, strength, u, v, mode);
        }
      }
      function segment(a, b, width, col, alpha) {
        const crossView = cross(sub(b, a), sub(camera.eye, mix(a, b, 0.5)));
        const side = mul(Math.hypot(...crossView) > 1e-6 ? norm(crossView) : camera.rt, width);
        quad(sub(a, side), add(a, side), add(b, side), sub(b, side), col, alpha, 0);
      }
      function strip(center, outer, inner, from, to, y, col, opacity, shade = null, liner = false) {
        if (outer <= inner || opacity <= 0.002) return;
        const count = Math.max(2, Math.ceil((to - from) * Math.max(outer, 2) * (lite ? 0.76 : 1.48)));
        for (let i = 0; i < count; i++) {
          const a = from + ((to - from) * i) / count,
            b = from + ((to - from) * (i + 1)) / count;
          quad(
            polar(center, outer, a, y),
            polar(center, outer, b, y),
            polar(center, inner, b, y),
            polar(center, inner, a, y),
            col,
            opacity * (shade ? shade((a + b) / 2) : 1),
            9,
            liner ? smoke : additive
          );
        }
      }
      function wedgeEdge(center, from, to, angle, width, y, col, alpha) {
        const lateral = [-Math.sin(angle) * width, 0, Math.cos(angle) * width];
        const a = polar(center, from, angle, y),
          b = polar(center, to, angle, y);
        quad(sub(a, lateral), add(a, lateral), add(b, lateral), sub(b, lateral), col, alpha);
      }
      function outline(center, radius, y, col, opacity, width = 0.12) {
        strip(center, radius, Math.max(0, radius - width), 0, TAU, y, col, opacity);
      }
      // 细丝的轮廓沿相邻采样连续收尖，光晕和实线共用同一组空间点。
      function silk(a, b, w0, w1, c0, c1, alpha, beta, halo = false) {
        if (Math.max(alpha, beta) < 0.004) return;
        const normal = cross(sub(b, a), sub(camera.eye, mix(a, b, 0.5)));
        if (Math.hypot(...normal) < 1e-7) return;
        const side = norm(normal);
        for (const [m, c, k] of halo
          ? [
              [4.5, c0, 0.19],
              [1, c1, 1],
            ]
          : [[1, c1, 1]]) {
          const s = mul(side, w0 * m),
            e = mul(side, w1 * m);
          quad(sub(a, s), add(a, s), add(b, e), sub(b, e), c, alpha * k, 0, additive, beta * k);
        }
      }
      function wheel(f, overlapped) {
        const { outer, center, direction, sector, burstAge, age } = f,
          t = waveTime(burstAge);
        const front = sweepAt(burstAge),
          cap = (overlapped ? 0.69 : 1) * (state.view === 2 ? 0.59 : 1) * sm(-1, 4, age);
        const active = t >= 0;
        diagnostics.wheel.push({
          sector,
          direction,
          outer,
          front: active ? Math.min(1, front) * outer : null,
          hit: !!f.hit,
          tail: f.phase === 'tail',
          age: burstAge,
          cap,
        });
        // 雾膜由根部逐层推开。不同角度的褶皱有轻微错时，施法者近处只留薄底光。
        const lilac = hex('af7aff'),
          sky = hex('96cffa'),
          pearl = hex('f1dbff'),
          rose = hex('ff8dc9');
        if (active && t < 5.9 && !lite) {
          const n = 60;
          function skin(i, b) {
            const a = i / n,
              phase = TAU * a;
            const ripple =
              0.54 * Math.sin(phase * 4.5 - t * 0.91) +
              0.33 * Math.sin(phase * 8 + t * 0.72) +
              0.13 * Math.sin(phase * 15.5 + t * 0.84);
            const p = front - 0.178 * b + 0.028 * ripple;
            const radius = outer * clamp(p, 0.012, 0.996);
            const intensity = sm(0.01, 0.18, p) * cut(0.965, 1.075, p) * sm(0, 0.06, a) * cut(0.94, 1, a);
            const angle = direction + (a - 0.5) * 1.54;
            const y =
              0.067 +
              Math.min(1, radius * 0.36) *
                (0.83 + 0.35 * ripple) *
                (0.3 + 1.26 * Math.sin(Math.PI * b) ** 2) *
                (1 - 0.73 * b);
            return { pos: polar(center, radius, angle, y), strength: intensity * (0.5 + 0.49 * ripple) };
          }
          for (let i = 0; i < n; i++)
            for (let k = 0; k < 6; k++) {
              const v = k / 6,
                a = skin(i, v),
                b = skin(i + 1, v),
                c = skin(i + 1, v + 1 / 6),
                d = skin(i, v + 1 / 6);
              const brightness = cap * 0.265 * cut(4.65, 5.9, t);
              quad(
                a.pos,
                b.pos,
                c.pos,
                d.pos,
                k === 0 ? sky : k < 3 ? pearl : lilac,
                a.strength * brightness * (1 - v),
                9,
                additive,
                c.strength * brightness * (1 - v - 1 / 6)
              );
            }
        }
        // 预警丝从根部沿同一对数扇面向外游动。爆发后亮头带动分叉，旧丝从内向外松开。
        const count = lite ? 7 : 24;
        for (let i = 0; i < count; i++) {
          const seed = 71 * (i + 1) + 23 * sector,
            strand = rand(seed + 6),
            root = (i + 0.54) / count;
          const sweep = sm(0, 1, t),
            reach = active ? front * (0.91 + 0.15 * strand) : 0.97;
          const end = Math.min(0.996, reach),
            begin = active ? clamp((t - 1.2) * 0.117 + 0.13 * rand(seed + 7) - 0.155, 0, 0.995) : 0.048;
          if (end <= begin) continue;
          let prior;
          const steps = lite ? 12 : 32;
          for (let j = 0; j <= steps; j++) {
            const v = j / steps,
              u = begin + (end - begin) * v,
              k = rand(seed + 9) * TAU;
            const wiggle =
              0.03 * Math.sin(10 * u + 0.072 * age + k) +
              0.018 * Math.sin(22 * u + 0.13 * age + seed) +
              0.045 * Math.sin(6 * u + k * 0.4 + seed);
            const frac = clamp(root + wiggle * (0.35 + 0.65 * Math.sin(root * Math.PI)), 0.011, 0.989);
            const angle = direction + (frac - 0.5) * 1.54;
            const r = outer * u;
            const y =
              0.084 +
              sm(0, 0.21, u) *
                (0.5 + 0.5 * Math.sin(10 * u + seed + 0.15 * age)) *
                (active ? (0.21 + 1.75 * strand) * (0.31 + 0.6 * sweep) * cut(5.35, 8.35, t) : 0.27 * strand);
            const p = polar(center, r, angle, y);
            const a = 0.5 + 0.5 * Math.sin(17 * u - age * 0.28 + seed);
            const taper = Math.sin(Math.PI * v) ** 0.62;
            const width =
              (active ? 0.053 : 0.031) * (0.52 + 0.52 * strand) * (0.45 + 0.71 * a) * (0.34 + 0.84 * taper);
            const pulse = active
              ? (0.31 + 0.74 * a ** 2 + 0.32 * Math.exp(-((u - front) ** 2) / 0.015)) * cut(4, 8.45, t)
              : (0.06 + 0.33 * a ** 3) * (0.64 + 0.88 * f.power);
            const opacity = cap * taper * pulse * (active ? 1 : f.chargeIn);
            if (prior)
              silk(
                prior.p,
                p,
                prior.width,
                width,
                lilac,
                i % 5 === 0 ? sky : i % 4 === 0 ? rose : pearl,
                prior.opacity,
                opacity,
                !lite
              );
            prior = { p, width, opacity };
          }
        }
        if (!state.old && active && burstAge <= 4) {
          // 主边严格跟随 sweepAt，流烟可在后面，不能把余丝当成新一波。
          const r = Math.min(outer, front * outer),
            start = direction - Math.PI / 4;
          const lo = Math.max(0.025, r - 0.16),
            hi = Math.min(outer, r + 0.036);
          strip(center, hi, lo, start, start + Math.PI / 2, 0.074, pearl, 0.76 * cap);
          for (let k = 0; k <= 16; k++) {
            const theta = start + (k * Math.PI) / 32,
              tip = polar(center, r, theta, 0.115);
            if (k % 4 === 0 || !lite)
              segment(polar(center, Math.max(0, r - 0.46), theta, 0.06), tip, 0.045, sky, 0.82 * cap);
          }
        }
        if (f.remnant) wheel(f.remnant, overlapped);
      }
      if (!state.blank) {
        shot.fields.forEach((item) => wheel(item, shot.fields.length > 1));
        // 同样的短促接触光用于两档，便于看出整片与随波的时间差；展示几何接触，不代替伤害回执。
        for (const { dt, j } of shot.contacts) {
          const p = shot.people[j],
            k = cut(0.27, 2.45, dt) * (state.view === 2 ? 0.48 : 1);
          if (!(state.view === 2 && p === shot.stand))
            for (const side of [-1, 1]) {
              const center = add(add(p, [0, 1.12, 0]), mul(camera.rt, side * (0.71 + dt * 0.09)));
              const a = mul(camera.rt, 0.21),
                b = [0, 0.51 * cut(0.9, 2.45, dt), 0];
              segment(sub(center, b), add(center, b), 0.082, bright, k * 1.23);
              segment(sub(center, a), add(center, a), 0.049, bright, k * 0.77);
            }
          for (let i = 0; i < (lite ? 6 : 12); i++) {
            const a = i * 2.39996,
              dist = 0.44 + 0.51 * sm(0, 1.8, dt),
              y = 0.42 + 0.79 * rand(721 + i) + 0.5 * dt;
            segment(
              polar(p, dist * 0.8, a, y - 0.23),
              polar(p, dist + 0.24, a, y + 0.18),
              0.073,
              hex('ffd9a0'),
              k * 1.1
            );
          }
        }
      }
      return { additive, smoke, highest, diagnostics };
    }
    // 用归一化半径约定向外推进的脉冲，4 刻触边，之后只剩残丝。
    function sweepAt(age) {
      const r = 0.055 + 1.025 * (1 - (1 - clamp(waveTime(age) / 5.5, 0, 1)) ** 1.16);
      return age >= PUSH_TICKS ? Math.max(1, r) : r;
    }
    function flowRadius(field) {
      if (field.warning || field.ending) return field.safe;
      return (
        field.from -
        ((field.from - field.to) * clamp(field.age - field.warningEnd, 0, field.duration - 1)) / field.duration
      );
    }
    // 顶视中 +Z 指向画面下方，负角为逆时针。半径减小使对数项与自转同向。
    const spinRate = -0.023;
    const swirlAngle = (age, r, outer) => age * spinRate + 2.1 * Math.log(r / outer);
    // 用弧长控制笔迹，不缩放范围本身；退场以停判时刻计时。
    function traceClock(f, age = f.age) {
      const prep = age / f.warningEnd,
        dt = age - f.warningEnd,
        exit = dt - f.duration;
      const drawSafe = sm(0, 0.405, prep),
        drawOuter = sm(0.065, 0.605, prep);
      const seal = sm(-Math.min(5, f.warningEnd * 0.3), 0, dt);
      const release = sm(0, 8.7, exit),
        drain = sm(0, 6, exit);
      return {
        drawSafe,
        drawOuter,
        seal,
        release,
        drain,
        exit,
        flow: sm(0.07, 0.62, prep) * (0.63 + 0.37 * sm(-2, 4, dt)) * (1 - drain),
        ready: sm(0, 1.7, age) * cut(7.5, 10, exit),
        locked: +(dt >= 0 && exit < 0),
      };
    }
    const fieldSource = `#version 300 es
precision highp float;
uniform vec3 eye, fw, rt, up, center;
uniform vec2 size;
uniform float lens, kind, age, outer, inner, angle, start, level, gain, ease, chargeIn, lite, front, guard;
uniform float wind, drawSafe, drawOuter, seal, releaseArc, drain, flow, locked;
uniform sampler2D dep;
out vec4 frag;
const float PI = 3.14159265;
float bell(float x){return exp(-x*x);}
float sat(float x){return clamp(x,0.,1.);}
float fall(float lo,float hi,float x){return 1.-smoothstep(lo,hi,x);}
float hash(vec2 p){vec3 a=fract(p.xyx*vec3(.1031,.103,.0973));a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
float noise(vec2 p){vec2 f=fract(p);f=f*f*(3.-2.*f);vec2 i=floor(p);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
mat2 rot(float t){float c=cos(t),s=sin(t);return mat2(c,s,-s,c);}
float dust(vec2 p){return .62*noise(p)+.27*noise(rot(.84)*p*2.1+5.4)+.11*noise(rot(-.48)*p*4.53-7.1);}
float stroke(float d,float w,float aa){return bell(d/max(w,aa)) * min(1.,w/max(aa,.0001));}
vec3 inward(vec2 p,float r,float aa){
  if (r<inner || r>outer) discard;
  float u=(r-inner)/max(.0001,outer-inner), x=r-inner, y=outer-r;
  vec2 unit=p/max(r,.001);
  float az=atan(unit.y,unit.x);
  vec2 ed=rot(-wind)*unit;
  float ta=ed.x*ed.x-ed.y*ed.y;
  float cyanPatch=.56+.44*pow(abs(ta),4.);
  vec3 ice=vec3(.21,.91,.93), honey=vec3(1.,.54,.158), gold=vec3(1.,.80,.47);
  // 三个起笔点各描 120°。以弧长控制亮梢，内外圈错时，预备期始终保留准确的细边。
  float arc=fract((-az-PI*.5)*3./(2.*PI)+1.);
  float safeArc=fract(arc+.5);
  float pen=1.-smoothstep(drawOuter-.007,drawOuter+.007,arc);
  float penIn=1.-smoothstep(drawSafe-.01,drawSafe+.01,safeArc);
  float tip=bell((arc-drawOuter+.012)/.032)*smoothstep(0.,.06,drawOuter)*fall(.94,1.,drawOuter);
  float tipIn=bell((safeArc-drawSafe+.02)/.058)*smoothstep(0.,.1,drawSafe)*fall(.93,1.,drawSafe);
  float dissolve=releaseArc*(1.12+.07*sin(57.*az+age*.28)+.045*sin(29.*az));
  float leave=smoothstep(dissolve-.016,dissolve+.016,arc);
  float leaveIn=smoothstep(dissolve-.025,dissolve+.025,safeArc);
  float endtip=bell((arc-dissolve)/.036)*smoothstep(0.,.07,releaseArc)*fall(.79,1.,releaseArc);
  float edgeLine=stroke(y-.072,.067,aa),fineEdge=stroke(x-.073,.074,aa);
  float softness=1.-.66*drain;
  // 预备时为单线和三组开口，待三道锁扣合拢才形成完整外轨。内层断弧与内向刻齿常驻到停判。
  float seam=min(arc,1.-arc);
  float catchUp=smoothstep(.038*(1.-seal)-.002,.038*(1.-seal)+.002,seam);
  float socket=abs(fract(arc*4.+.5)-.5)*outer*.5235988;
  float relief=clamp((outer-inner)/7.,.3,1.);
  float rise=y/relief;
  float key=stroke(rise-.46,.043,aa)*smoothstep(.40,.62,socket);
  float notch=stroke(rise+.98*socket-.94,.067,aa)*fall(.47,.53,socket);
  float tooth=stroke(rise+.76*socket-.69,.068,aa)*fall(.22,.29,socket);
  float guide=bell(y/.33)*.085;
  vec3 rim=ice*(fineEdge*(.21+.63*penIn)+bell(x/.30)*.18*penIn)*(.8+.2*cyanPatch)*leaveIn*softness;
  rim+=gold*edgeLine*(.16+.39*pen*catchUp+.24*locked)*leave*softness;
  rim+=honey*(guide*pen+.13*bell((rise-.24)/.43)*locked)*leave*softness;
  float lid=(smoothstep(.04,.97,seal)*.31+.69*locked)*fall(.0,.06,releaseArc);
  float corners=stroke(abs(rise-.46)+socket-.38,.06,aa)*fall(.43,.5,socket);
  float lockMarks=(locked>.5 ? notch*.85+tooth*.58 : corners*.50*pen*seal*fall(.0,.06,releaseArc));
  rim+=mix(honey,gold,.55)*(key*lid*.58+lockMarks)*leave*softness;
  if(lite<.5){
    rim+=vec3(1.,.92,.72)*(tip+.51*endtip)*(1.48*bell((y-.08)/.16)+.41*bell(y/.71));
    rim+=vec3(.78,1.,1.)*tipIn*(1.18*bell((x-.09)/.15)+.32*bell(x/.63));
  }
  if(flow<.001)return rim;
  // 同一极坐标流场中的三条主旋臂、断续细纹与贴地薄雾，避开角度接缝。
  float spiral=2.10*log(max(.05,r/outer)) + wind;
  vec2 arm=rot(-spiral)*unit;
  float advect=r+age*.133;
  float broad=dust(arm*2.65+advect*.21);
  float streams=noise(vec2(arm.x*4.3,arm.y*3.5)+advect*.65+1.28*broad);
  float tide=atan(arm.y,arm.x)*3.+(broad-.5)*2.5+.19*(streams-.5);
  float mainLobe=pow(max(0.,.5+.5*cos(tide)),3.4);
  float smoke=pow(max(0.,.5+.5*cos(tide+.85+streams*.8)),1.7);
  float seed=sin(tide*2.+1.2*broad+streams*.5);
  float hot=.33+.72*smoothstep(.23,.77,broad*.55+streams*.65);
  float fade=smoothstep(.035,.48,x)*smoothstep(.05,1.67,y);
  float depth=pow(1.-u,.64);
  vec3 col=honey*(.023+.045*smoke+.083*mainLobe)*fade*hot;
  if(lite>.5)return rim+flow*(col+honey*fade*.14*mainLobe*hot);
  float strand=dust(vec2(arm.x*6.,arm.y*6.)+advect*1.24+1.37*broad);
  float lace=tide+.72*(strand-.5)+.41*(streams-.5);
  float ridge=abs(sin(lace*.5))*2.;
  float thin=abs(sin(lace*2.+.94*sin(advect*.53)));
  float line=stroke(ridge,.068,aa*.46)+.4*stroke(ridge-.29,.039,aa*.39);
  float slips=stroke(seed+.46*(strand-.46),.095,aa*.9)*mainLobe;
  float thread=stroke(thin,.095,aa*.9)*(.18+mainLobe*.82);
  vec3 ember=mix(vec3(.85,.28,.09),vec3(1.,.77,.34),sat(depth*.71+strand*.62));
  col+=fade*hot*(ember*(.22*mainLobe*(.32+strand*1.1)+.115*smoke*strand+.14*thread+.09*slips)
          +gold*line*(.29+.39*depth)*smoothstep(.18,.71,streams*.45+strand*.65));
  col+=honey*bell((x-.55)/.55)*(.045+.15*cyanPatch*streams) * smoothstep(.1,.45,x);
  return rim+flow*col*fall(.86,1.1,drain+.34*u);
}
vec3 detonation(vec2 p,float r,float aa){
  if(r>outer)discard;
  vec2 q=rot(-angle)*p;
  float a=atan(q.y,q.x), side=(q.x-abs(q.y))*.70710678;
  float h=outer-r, u=r/outer;
  vec3 metal=vec3(.90,.57,.27), warm=vec3(1.,.78,.46), iris=vec3(.56,.32,.95), pearl=vec3(.90,.78,1.);
  float seam=abs(abs(q.x)-abs(q.y))*.70710678;
  float base=(stroke(h-.055,.063,aa)*.35+stroke(seam,.047,aa)*.32)*smoothstep(.25,1.,r);
  vec3 c=metal*base*ease;
  if(side<0.)return c;
  float f=clamp(a/(PI*.25),-1.,1.);
  float inwardMask=smoothstep(0.,.29,side)*smoothstep(.0,.47,h);
  float edge=stroke(side-.08,.068,aa)+stroke(h-.095,.076,aa);
  float charge=sat(1.+start/5.);
  float noiseR=dust(vec2(u*3.7-age*.038, f*3.1+2.7));
  float folds=sin(f*15.3+u*2.8+noiseR*2.4)+.35*sin(f*22.5-u*8.3+1.8*noiseR);
  float gauze=pow(.5+.5*cos(f*22.5+noiseR*4.3+u*3.6),2.);
  float fine=stroke(folds,.13,aa*.78);
  float flick=stroke(folds-.36,.065,aa*.54);
  float breathing=.70+.3*sin(age*.24-12.*u+f*4.7);
  if(start<0.){
    // 预闪落在向外游动的纹脉和边线，保留地砖和暗部。
    float glint=pow(.5+.5*cos(12.*u-age*.32+f*2.4),4.);
    float glow=(.56+level*.32)*(.55+.45*chargeIn);
    c+=warm*edge*glow*.81+iris*(bell(side/.42)+bell(h/.46))*.16;
    c+=chargeIn*inwardMask*(iris*(.055+.095*gauze+.08*noiseR)+warm*fine*.16*breathing)*(.68+.49*level);
    if(lite<.5)c+=chargeIn*inwardMask*(pearl*(.21+.18*charge)*fine*(.24+.76*glint)+iris*flick*.18+iris*.14*gauze*glint)*(.52+level*.51);
    return c;
  }
  // 短促根部、前推的折光膜和尾端分离的光脉；判定时钟独立。
  float wave=front+.13*max(0.,start-5.1)-u+.036*(noiseR-.5)+.024*folds;
  float approach=smoothstep(-.11,.055,wave);
  float tail=fall(.055,.75,wave)*approach;
  float pulse=bell(wave/.098);
  float narrow=bell(wave/.031);
  float burn=fall(0.,1.7,start)*bell(r/2.7);
  float ghost=fall(3.5,8.35,start)*approach;
  float release=fall(2.85,4.,start);
  vec3 flame=mix(iris,pearl,sat(.5*gauze+.23*folds+.61*pulse));
  float brightSide=bell(side/.35)+bell(h/.38);
  c+=warm*edge*(.47+.30*approach)*release + iris*brightSide*.17*release;
  c+=inwardMask*(vec3(1.,.58,.91)*burn*1.09 + iris*(.044+.076*gauze)*release + flame*tail*(.094+.21*gauze+.17*noiseR)
    +flame*pulse*(.19+.37*gauze)+pearl*narrow*(.044+.21*noiseR));
  if(lite<.5){
    float lace=sin(f*36.+3.2*noiseR+u*6.1-.12*age);
    float crack=stroke(lace,.093,aa*1.02);
    c+=inwardMask*(pearl*(.58*fine+.33*flick)*(.70*tail+.40*ghost+.45*pulse)
       +vec3(.44,.73,1.)*crack*tail*.33 + vec3(1.,.40,.64)*bell((wave+.025)/.086)*gauze*.16);
  }
  return c;
}
void main(){
  vec2 uv=(2.*gl_FragCoord.xy-size)/size.y;
  vec3 ray=normalize(fw+lens*(uv.x*rt+uv.y*up));
  if(ray.y>=-.001)discard;
  float d=(.039-eye.y)/ray.y;
  vec2 p=(eye+ray*d-center).xz;
  float r=length(p);
  float px=max(.01, .45*fwidth(r));
  vec4 z=texelFetch(dep,ivec2(gl_FragCoord.xy),0);
  if(r>outer||d>(z.r+z.g/255.)*160.+.009)discard;
  vec3 value=kind<.5?inward(p,r,px):detonation(p,r,px);
  float keep=guard>.5?.43+.36*smoothstep(.45,5.5,d):1.;
  vec3 rgb=value*gain*keep;
  frag=vec4(rgb/(1.+.39*rgb),0.);
}`;
    const fieldPass = program(gl, '流纹与扇面', sh.screen, fieldSource);
    function drawFields(shot, args) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      for (const f of shot.fields.flatMap((f) => (f.remnant ? [f, f.remnant] : [f]))) {
        const horizon = state.skill === 0;
        const clock = horizon ? traceClock(f) : null;
        const alpha = horizon ? clock.ready : sm(-1, 4, f.age) * cut(5.25, 8.5, waveTime(f.burstAge));
        const gain = alpha * (shot.fields.length > 1 ? 0.72 : 1) * (state.day ? 1.13 : 1);
        fieldPass({
          ...args,
          center: f.center,
          kind: state.skill,
          outer: f.outer,
          inner: horizon ? flowRadius(f) : 0,
          chargeIn: f.chargeIn ?? 1,
          angle: f.direction || 0,
          start: waveTime(f.burstAge ?? -1),
          level: f.power || 0,
          age: f.age,
          lite: +state.quiet,
          drawSafe: clock?.drawSafe ?? 0,
          drawOuter: clock?.drawOuter ?? 0,
          seal: clock?.seal ?? 0,
          locked: clock?.locked ?? 0,
          wind: f.age * spinRate,
          flow: clock?.flow ?? 0,
          drain: clock?.drain ?? 0,
          releaseArc: clock?.release ?? 0,
          ease: f.residual || (f.sector === 3 && f.burstAge >= 0) ? 0 : 1,
          gain,
          front: horizon ? 0 : sweepAt(f.burstAge),
        });
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      gl.disable(gl.BLEND);
    }
    function render(draw = true) {
      const shot = wheelNow(state.tick, state.route, state.preset);
      const camera = cameraFor(shot);
      const people = shot.people.filter((p) => state.view !== 2 || p !== shot.stand);
      const args = {
        ...state,
        ...camera,
        wall: +shot.wall,
        owner: shot.owner,
        showOwner: +state.body,
        size: [cv.width, cv.height],
        tex: 0,
        dep: 1,
        center: shot.center,
        rad: 1,
        terrain: 0,
        obstacle: shot.obstacle,
        target0: people[0] || FAR,
        target1: people[1] || FAR,
        target2: people[2] || FAR,
        target3: FAR,
        skill: 1,
        roof: 0,
        roofAt: shot.platform || FAR,
        raise: +!!shot.platform,
        water: 0,
        scaleBody: 1,
        stride: 0,
      };
      const key = [
        state.day,
        state.body,
        shot.wall,
        camera.eye,
        camera.fw,
        shot.owner,
        people,
        shot.platform,
      ].join(':');
      const geometry = build(shot, camera);
      const result = {
        ...shot,
        highest: geometry.highest,
        triangles: (geometry.additive.length + geometry.smoke.length) / 30,
        diagnostics: geometry.diagnostics,
        finite:
          !state.audit || (geometry.additive.every(Number.isFinite) && geometry.smoke.every(Number.isFinite)),
      };
      if (!draw) return result;
      gl.viewport(0, 0, cv.width, cv.height);
      gl.disable(gl.BLEND);
      gl.disable(gl.DEPTH_TEST);
      if (key !== oldScene) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, bg);
        scene(args);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        oldScene = key;
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      copy(args);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      // 场地先依照同帧深度着色，再在其上叠加有高度的薄膜和光丝。
      if (!state.blank && shot.fields?.length) drawFields(shot, args);
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.enable(gl.BLEND);
      chunk(args);
      for (const [vertices, dest] of [
        [geometry.smoke, gl.ONE_MINUS_SRC_ALPHA],
        [geometry.additive, gl.ONE],
      ]) {
        if (!vertices.length) continue;
        gl.blendFunc(gl.ONE, dest);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.DYNAMIC_DRAW);
        gl.drawArrays(gl.TRIANGLES, 0, vertices.length / 10);
      }
      gl.bindVertexArray(null);
      gl.disable(gl.BLEND);
      return result;
    }

    function sample(input, draw = true) {
      Object.assign(state, input, { skill: 1 });
      return render(draw);
    }
    return { sample, check: () => gl.getError() };
  }
  return clockScene(cv);
}
