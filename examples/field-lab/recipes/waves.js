// 使用同一源刻求分镜和画面；机位只改变观察点。
import { add, sub, mul, norm, cross, mix, clamp, sm, cut, hex, TAU, rand } from '../math.js';
import { loadShaders, program, buffer } from '../renderer.js';

export async function open(cv) {
  const sh = await loadShaders({
    screen: 'screen.vert',
    space: 'trail.vert',
    world: 'arena-scene.frag',
    air: 'convergence-trail.frag',
    copy: 'convergence-light.frag',
  });
  function waveScene(cv) {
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
      route: 0,
      preset: 0,
      view: 0,
      tick: 49,
      playing: true,
      rate: 12,
      day: 0,
      quiet: 0,
      body: 1,
      blank: 0,
    };

    const palettes = [
      ['b35624', 'fc984a', 'ffdf9a'],
      ['3e5b3e', '82a35a', 'd4eda2'],
      ['4b724c', '94c87d', 'e4ffbd'],
    ].map((c) => c.map(hex));
    const mist = hex('435c4b');
    const UP = [0, 1, 0];
    const FAR = [0, -20, 0];
    const ORIGIN = [0, 0, 0];
    const OBSTACLE = [3.1, 0, 0];
    const HALF_GAP = Math.PI / 6;
    const WAVE_SPEED = 0.6;
    const WAVE_INTERVAL = 15;
    const WAVE_COUNT = 4;
    const FADE = 10;
    const interval = (tick, start, end) => tick >= start && tick < end;
    const angleDelta = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
    const polar = (center, radius, angle, height = 0) => [
      center[0] + radius * Math.cos(angle),
      center[1] + height,
      center[2] + radius * Math.sin(angle),
    ];
    const foot = (point) => point[1];
    const inGap = (angle, center) => Math.abs(angleDelta(angle, center)) <= HALF_GAP + 1e-8;

    function openWavePath(x, z, wall) {
      if (!wall || x <= OBSTACLE[0] - 0.65) return true;
      // 近地切线使用试验柱底座。这里只复现本场景的遮挡，不代替 Forge 方块射线。
      const entry = (OBSTACLE[0] - 0.65) / x;
      return Math.abs(z * entry) >= 0.65;
    }

    function wavesAt(tick, limit, dragon, end, fading) {
      const start = dragon ? 35 : 30;
      const width = dragon ? 2.5 : 1.2;
      const phaseTick = fading ? end - 1 : tick;
      const newest = Math.min(3, Math.floor((phaseTick - start) / WAVE_INTERVAL));
      const bands = [];
      for (let index = 0; index < WAVE_COUNT; index++) {
        const born = start + index * WAVE_INTERVAL;
        const age = phaseTick - born;
        if (age < 0 || age >= limit / WAVE_SPEED + 3) continue;
        const outer = Math.min(limit, age * WAVE_SPEED);
        const gap = (index * Math.PI) / 2;
        const terminal = index === 3 ? 1 : 0.34 + 0.66 * cut(limit / WAVE_SPEED, limit / WAVE_SPEED + 3, age);
        const strength = (index === newest ? 0.67 + 0.33 * sm(0, 3, age) : 0.57) * terminal;
        bands.push({ index, born, age, outer, inner: Math.max(0, outer - width), gap, strength });
      }
      return bands;
    }

    function waveCoverage(point, bands, dragon, wall, active) {
      if (
        !active ||
        point[1] < (dragon ? -4 : -18) ||
        point[1] > (dragon ? 4 : 0.8) ||
        !openWavePath(point[0], point[2], wall)
      )
        return [];
      const radius = Math.hypot(point[0], point[2]);
      const theta = Math.atan2(point[2], point[0]);
      return bands
        .filter(
          (w) => radius >= w.inner - 1e-8 && radius <= w.outer + 1e-8 && (!dragon || !inGap(theta, w.gap))
        )
        .map((w) => w.index + 1);
    }
    // 回放先前逐刻核算的 0.2 格/刻步行轨迹，首六刻留作反应。不是自动寻路。
    const steps = [
        [18, 0],
        [17.8, 0],
        [17.6, 0],
        [17.4, 0],
        [17.2, 0],
        [17, 0],
        [16.8, 0],
        [16.6, 0],
        [16.4, 0],
        [16.2, 0],
        [16, 0],
        [15.8, 0],
        [15.6, 0],
        [15.4, 0],
        [15.2, 0],
        [15, 0],
        [14.8, 0],
        [14.6, 0],
        [14.4, 0],
        [14.2, 0],
        [14, 0],
        [13.8, 0],
        [13.6, 0],
        [13.4, 0],
        [13.2, 0],
        [13, 0],
        [12.8, 0],
        [12.6, 0],
        [12.4, 0],
        [12.2, 0],
        [12, 0],
        [11.8, 0],
        [11.6, 0],
        [11.4, 0],
        [11.2, 0],
        [11, 0],
        [10.8, 0],
        [10.6, 0],
        [10.4, 0],
        [10.2, 0],
        [10, 0],
        [9.8, 0],
        [9.6, 0],
        [9.4, 0],
        [9.2, 0],
        [9, 0],
        [8.8, 0],
        [8.6, 0],
        [8.4, 0],
        [8.2, 0],
        [8, 0],
        [7.8, 0],
        [7.6, 0],
        [7.4, 0],
        [7.2, 0],
        [7, 0],
        [6.8, 0],
        [6.6, 0],
        [6.4, 0],
        [6.2, 0],
        [6, 0],
        [6, 0],
        [6, 0],
        [6, 0],
        [6, 0],
        [6, 0],
        [6, 0],
        [6, 0],
        [6, 0],
        [6, 0],
        [6, 0],
        [6, 0],
        [6, 0],
        [6, 0],
        [6, 0],
        [6, 0],
        [6, 0],
        [6, 0],
        [6, 0],
        [6, 0],
        [6, 0],
        [6, 0],
        [6, 0],
        [6, 0],
        [6, 0],
        [6, 0],
        [6, 0],
        [6, 0],
        [6, 0],
        [6, 0],
        [6, 0],
        [6, 0],
        [6, 0],
        [6, 0],
        [6, 0.2],
        [6, 0.4],
        [6, 0.6],
        [6, 0.8],
        [6, 1],
        [6, 1.2],
        [6, 1.4],
        [6, 1.6],
        [6, 1.8],
        [6, 2],
        [6, 2.2],
        [6, 2.4],
        [5.9, 2.5],
        [5.8, 2.6],
        [5.7, 2.7],
        [5.6, 2.8],
        [5.5, 2.9],
        [5.4, 3],
        [5.3, 3.1],
        [5.2, 3.2],
        [5.1, 3.3],
        [5, 3.4],
        [4.9, 3.5],
        [4.8, 3.6],
        [4.7, 3.7],
        [4.6, 3.8],
        [4.5, 3.9],
        [4.4, 4],
        [4.3, 4.1],
        [4.2, 4.2],
        [4.2, 4.2],
        [4.2, 4.2],
        [4.2, 4.2],
        [4.2, 4.2],
        [4.2, 4.2],
        [4.2, 4.2],
        [4.2, 4.2],
        [4.2, 4.2],
        [4.2, 4.2],
        [4.2, 4.2],
        [4, 4.2],
        [3.8, 4.2],
        [3.6, 4.2],
        [3.4, 4.2],
        [3.2, 4.2],
        [3, 4.2],
        [2.8, 4.2],
        [2.6, 4.2],
        [2.4, 4.2],
        [2.2, 4.2],
        [2, 4.2],
        [1.8, 4.2],
        [1.7, 4.3],
        [1.6, 4.4],
        [1.5, 4.5],
        [1.4, 4.6],
        [1.3, 4.7],
        [1.2, 4.8],
        [1.1, 4.9],
        [1, 5],
        [0.9, 5.1],
        [0.8, 5.2],
        [0.7, 5.3],
        [0.6, 5.4],
        [0.5, 5.5],
        [0.4, 5.6],
        [0.3, 5.7],
        [0.2, 5.8],
        [0.1, 5.9],
        [0, 6],
        [0, 6],
        [0, 6],
        [0, 6],
        [0, 6],
        [0, 6],
        [0, 6],
        [0, 6],
        [0, 6],
        [0, 6],
        [0, 6],
        [-0.2, 6],
        [-0.4, 6],
        [-0.6, 6],
        [-0.8, 6],
        [-1, 6],
        [-1.2, 6],
        [-1.4, 6],
        [-1.6, 6],
        [-1.8, 6],
        [-2, 6],
        [-2.2, 6],
        [-2.4, 6],
        [-2.5, 5.9],
        [-2.6, 5.8],
        [-2.7, 5.7],
        [-2.8, 5.6],
        [-2.9, 5.5],
        [-3, 5.4],
        [-3.1, 5.3],
        [-3.2, 5.2],
        [-3.3, 5.1],
        [-3.4, 5],
        [-3.5, 4.9],
        [-3.6, 4.8],
        [-3.7, 4.7],
        [-3.8, 4.6],
        [-3.9, 4.5],
        [-4, 4.4],
        [-4.1, 4.3],
        [-4.2, 4.2],
        [-4.2, 4.2],
        [-4.2, 4.2],
        [-4.2, 4.2],
        [-4.2, 4.2],
        [-4.2, 4.2],
        [-4.2, 4.2],
        [-4.2, 4.2],
        [-4.2, 4.2],
        [-4.2, 4.2],
        [-4.2, 4.2],
        [-4.2, 4.2],
        [-4.2, 4.2],
        [-4.2, 4.2],
        [-4.2, 4.2],
        [-4.2, 4.2],
        [-4.2, 4.2],
        [-4.2, 4.2],
        [-4.2, 4.2],
        [-4.2, 4.2],
        [-4.2, 4.2],
        [-4.2, 4.2],
        [-4.2, 4.2],
        [-4.2, 4.2],
      ],
      jumpY = [
        0, 0.42, 0.7531999999999999, 1.0013359999999998, 1.1661092799999997, 1.2491870943999996,
        1.2522033525119995, 1.1767592854617595, 1.0244240997525242, 0.7967356177574737, 0.49520090540232414,
        0.12129688729427757, 0,
      ];
    function stepAlong(t, R) {
      const j = clamp(t - 6, 0, steps.length - 1),
        i = Math.floor(j),
        v = mix(steps[i], steps[Math.min(i + 1, steps.length - 1)], j - i);
      return [(v[0] * R) / 18, 0, (v[1] * R) / 18];
    }
    const aperture = (theta, axis) =>
      Math.abs(angleDelta(theta, axis)) <= Math.PI / 4 + 1e-8 ||
      Math.abs(angleDelta(theta, axis + Math.PI)) <= Math.PI / 4 + 1e-8;
    function waves(tick, route, preset, dragon) {
      const old = !!state.old,
        limit = preset === 1 ? 12 : 18,
        start = dragon && !old ? 65 : dragon ? 35 : 30;
      const step = old ? 15 : dragon ? (preset === 2 ? 36 : 40) : preset === 2 ? 24 : 22,
        speed = old ? 0.6 : dragon ? 0.4 : 2 / 3;
      const width = dragon ? 2.5 : 1.2,
        flight = Math.ceil(limit / speed),
        last = flight + (!old && !dragon ? 0 : 2),
        end = start + 3 * step + last + 1;
      const stopped = route === (dragon ? 2 : 3) && tick >= start + 24,
        wall = route === (dragon ? 1 : 2),
        warning = !stopped && tick < start,
        active = !stopped && interval(tick, start, end);
      const release = !stopped && interval(tick, end, end + 10),
        events = Array.from({ length: 4 }, (_, i) => start + i * step);
      const bands = [],
        upcoming = [],
        jumps = [],
        fade = old && release ? cut(end, end + FADE, tick) : 1;
      const footRadius = route === 4 ? (dragon ? 8 : limit) : route === 5 ? 0.55 : 7.8;
      const arrival = Math.ceil(footRadius / speed - 1e-8);
      for (const [index, born] of events.entries()) {
        const age = tick - born,
          gap = dragon ? index * (old ? Math.PI / 2 : Math.PI / 4) : 0;
        if (!dragon) jumps.push(born + arrival - 5);
        if (stopped) continue;
        if (!old && age < 0 && age >= -(dragon ? (index === 0 ? start : 23) : 12))
          upcoming.push({ index, until: -age, gap });
        if (old || age < 0 || age >= last + 1 + 7) continue;
        const outer = Math.min(limit, age * speed),
          residual = age >= last + 1,
          rest = Math.max(0, age - last - 1);
        const strength = residual ? 0.32 * cut(0, 7, rest) : 0.84 + 0.16 * sm(0, 3, age);
        bands.push({
          index,
          born,
          age,
          inner: Math.max(0, outer - width),
          outer,
          gap,
          residual,
          rest,
          strength,
        });
      }
      if (old && (active || release)) bands.push(...wavesAt(tick, limit, dragon, end, release));
      let y = 0;
      for (const time of jumps) {
        const u = clamp(tick - time, 0, 12),
          i = Math.floor(u);
        y = Math.max(y, jumpY[i] + (jumpY[Math.min(12, i + 1)] - jumpY[i]) * (u - i));
      }
      const walk = route === 0 || route === 2;
      const people = wall
        ? [
            [7.7, 0, 0],
            [1.84, 0, 7.41],
          ]
        : dragon
          ? [walk ? stepAlong(tick, limit) : polar(ORIGIN, 7.8, 0.16), polar(ORIGIN, 8.3, Math.PI * 0.625)]
          : route === 1
            ? [-0.24, 0, 0.24].map((a, i) => polar(ORIGIN, 7.8, a, [0.79, 0.8, 0.81][i]))
            : [polar(ORIGIN, footRadius, -0.1), polar(ORIGIN, footRadius, 0.19, y)];
      const stand = dragon || wall || route === 1 ? people[0] : people[1];
      const coverage = people.map((p) => {
        if (old) return waveCoverage(p, bands, dragon, wall, active);
        if (!active || p[1] > (dragon ? 4 : 0.8) || !openWavePath(p[0], p[2], wall)) return [];
        const dist = Math.hypot(p[0], p[2]);
        return bands
          .filter(
            (w) =>
              !w.residual &&
              dist + 1e-8 >= w.inner &&
              dist <= w.outer + 1e-8 &&
              (!dragon || !aperture(Math.atan2(p[2], p[0]), w.gap))
          )
          .map((w) => w.index + 1);
      });
      const alive = bands.filter((w) => !w.residual && active),
        phase = stopped
          ? '已中断'
          : warning
            ? '预警 · 距首波 ' + Math.ceil(start - tick) + ' 刻'
            : alive.length
              ? '第 ' + alive.map((x) => x.index + 1).join('、') + ' 波推进'
              : release
                ? '已停判 · 余浪消散'
                : '清场';
      return {
        tick,
        dragon,
        wall,
        obstacle: OBSTACLE,
        people,
        stand,
        center: ORIGIN,
        owner: ORIGIN,
        limit,
        start,
        step,
        flight,
        speed,
        events,
        jumps,
        upcoming,
        bands,
        coverage,
        warning,
        active,
        stopped,
        release,
        fade,
        end,
        life: end + 10,
        phase,
      };
    }
    function cameraFor(shot) {
      const entry =
        state.skill === 2
          ? [
              [[7, 8.5, 14], [0, 0.3, 0], 0.49],
              [[-5, 2.2, 13], [0, 0.42, 0], 0.48],
              [[shot.stand[0], shot.stand[1] + 1.64, shot.stand[2] + 2.15], [0, 0.4, -0.5], 0.62],
              [[0, 16, 0], ORIGIN, 0.47],
            ][state.view]
          : [
              [[13, 27, 24], [0, 0, 0], 0.55],
              [[15, 2.42, 12], [3, 0.43, 0], 0.52],
              [[shot.stand[0], shot.stand[1] + 1.64, shot.stand[2]], [0, 0.6, 0], 0.57],
              [[0, 41, 0], ORIGIN, 0.47],
              [add(shot.stand, [2.5, 3.15, 5.6]), add(shot.stand, [-0.6, 0.74, -1.05]), 0.457],
            ][state.view];
      const [eye, goal, lens] = entry;
      const fw = norm(sub(goal, eye));
      const rt = state.view === 3 ? [1, 0, 0] : norm(cross(fw, UP));
      return { eye, fw, rt, up: cross(rt, fw), lens, guard: +(state.view === 2) };
    }

    function build(shot, camera) {
      const additive = [],
        smoke = [];
      const [dark, tint, hot] = palettes[state.skill];
      const lite = !!state.quiet;
      let highest = 0;
      function quad(a, b, c, d, col, alpha, mode = 9, outerAlpha = alpha, target = additive) {
        if (Math.max(alpha, outerAlpha) < 0.002) return;
        highest = Math.max(highest, a[1], b[1], c[1], d[1]);
        for (const [pos, u, v, power] of [
          [a, -1, -1, alpha],
          [b, -1, 1, alpha],
          [c, 1, 1, outerAlpha],
          [a, -1, -1, alpha],
          [c, 1, 1, outerAlpha],
          [d, 1, -1, outerAlpha],
        ]) {
          target.push(...pos, ...col, power, u, v, mode);
        }
      }
      function segment(a, b, w, col, alpha) {
        const surface = cross(sub(b, a), sub(camera.eye, mix(a, b, 0.5)));
        const side = mul(Math.hypot(...surface) > 1e-6 ? norm(surface) : camera.rt, w);
        quad(sub(a, side), add(a, side), add(b, side), sub(b, side), col, alpha, 0);
      }
      function disk(center, width, height, col, alpha, target = additive) {
        const u = mul(camera.rt, width),
          v = mul(camera.up, height);
        const p0 = sub(sub(center, u), v),
          p1 = sub(add(center, u), v);
        quad(p0, p1, add(add(center, u), v), add(sub(center, u), v), col, alpha, 1, alpha, target);
      }
      function strip(center, outer, inner, from, to, y, col, alpha, shade, clip, mode = 9) {
        if (outer <= inner || alpha <= 0.002) return;
        const count = Math.max(12, Math.ceil((to - from) * Math.max(outer, 2) * (lite ? 1.25 : 2.5)));
        for (let i = 0; i < count; i++) {
          const a = from + ((to - from) * i) / count,
            b = from + ((to - from) * (i + 1)) / count;
          if (
            clip &&
            ![a, (a + b) / 2, b].every((angle) =>
              openWavePath(outer * Math.cos(angle), outer * Math.sin(angle), shot.wall)
            )
          )
            continue;
          const power = shade ? shade((a + b) / 2) * alpha : alpha;
          quad(
            polar(center, outer, a, y),
            polar(center, outer, b, y),
            polar(center, inner, b, y),
            polar(center, inner, a, y),
            col,
            power,
            mode
          );
        }
      }

      function drawWarning() {
        const radius = shot.dragon ? 5 : 3;
        const start = shot.dragon ? HALF_GAP : 0;
        const span = shot.dragon ? TAU - 2 * HALF_GAP : TAU;
        const amp = sm(0, 5, shot.tick) * (0.32 + 0.29 * sm(0, shot.start, shot.tick));
        strip(ORIGIN, radius, radius - 0.1, start, start + span, 0.045, tint, amp);
        if (!lite)
          strip(
            ORIGIN,
            radius - 0.21,
            radius - 0.37,
            start,
            start + span,
            0.052,
            dark,
            amp * 0.76,
            (theta) => 0.38 + 0.62 * Math.max(0, Math.cos(16 * theta)) ** 4
          );
        const close = Math.max(0, 1 - shot.tick / shot.start);
        strip(
          ORIGIN,
          radius * close,
          Math.max(0, radius * close - 0.13),
          start,
          start + span,
          0.049,
          hot,
          amp * 0.66
        );
        if (shot.dragon)
          for (const sign of [-1, 1]) {
            const a = sign * HALF_GAP;
            strip(
              ORIGIN,
              radius + 0.18,
              radius - 0.51,
              a + (sign < 0 ? -0.055 : 0),
              a + (sign > 0 ? 0.055 : 0),
              0.06,
              hot,
              amp
            );
          }
      }

      function drawWave(band) {
        const { inner, outer, gap, strength, index, age } = band;
        if (outer < 0.015) return;
        const dragon = shot.dragon;
        const start = dragon ? gap + (state.old ? HALF_GAP : Math.PI / 4) : 0;
        const span = dragon ? (state.old ? TAU - 2 * HALF_GAP : Math.PI / 2) : TAU;
        const stop = start + span;
        const opacity = strength * shot.fade * sm(0, 0.9, outer) * (state.old ? 1 : 1.1);
        const width = outer - inner;
        // 面、边和浮尘共用波宽。龙巢所有层共用同一段扇区。
        strip(ORIGIN, outer, inner, start, stop, 0.025, dark, opacity * (dragon ? 0.36 : 0.29), null, true);
        strip(
          ORIGIN,
          outer,
          Math.max(inner, outer - 0.17),
          start,
          stop,
          0.045,
          hot,
          opacity * 0.64,
          null,
          true
        );
        strip(
          ORIGIN,
          inner + Math.min(width, 0.065),
          inner,
          start,
          stop,
          0.042,
          tint,
          opacity * 0.23,
          null,
          true
        );
        if (!lite)
          strip(
            ORIGIN,
            outer - width * 0.1,
            inner + width * 0.18,
            start,
            stop,
            0.037,
            tint,
            opacity * 0.43,
            (a) => 0.2 + 0.8 * (0.5 + 0.5 * Math.sin(a * 31 + index * 3 - age * 0.42)) ** 2,
            true
          );

        const count = Math.max(18, Math.ceil((lite ? 1.4 : 2.55) * outer * span));
        const layers = lite ? 2 : 5;
        for (let k = 0; k < count; k++) {
          const a = start + (span * k) / count,
            b = start + (span * (k + 1)) / count;
          if (
            ![a, (a + b) / 2, b].every((angle) =>
              openWavePath(outer * Math.cos(angle), outer * Math.sin(angle), shot.wall)
            )
          )
            continue;
          if (dragon && !lite && rand(k + index * 427) < 0.12) continue;
          const crest = (angle) => 0.065 * (0.5 + 0.5 * Math.sin(angle * 17 - age * 0.7)) ** 2;
          function point(theta, height) {
            const top = dragon ? Math.min(0.64, outer * 0.3) : Math.min(0.8, 0.05 + outer * 0.46);
            const maximum =
              top *
              (dragon ? 0.51 + 0.49 * (0.5 + 0.5 * Math.sin(theta * 12 - age * 0.65)) : 0.92 + crest(theta));
            const r = Math.max(
              inner,
              outer - Math.min(width * 0.72, maximum * (dragon ? 1.4 : 0.64)) * height ** 1.65
            );
            return polar(ORIGIN, r, theta, 0.05 + (maximum - 0.05) * height);
          }
          const phase = (a + b) / 2;
          const folds = 0.58 + 0.42 * Math.sin(phase * (dragon ? 47 : 23) + index - age * 0.33) ** 2;
          for (let row = 0; row < layers; row++) {
            const low = row / layers,
              high = (row + 1) / layers;
            const alpha = (u) => (u === 1 ? 0 : (1 - 0.79 * u) * cut(0.57, 1, u));
            const brightness = opacity * folds * (dragon ? 0.41 : 0.63);
            quad(
              point(a, low),
              point(b, low),
              point(b, high),
              point(a, high),
              row === 0 ? tint : hot,
              brightness * alpha(low),
              9,
              brightness * alpha(high)
            );
          }
        }
        if (lite || width < 0.5) return;
        for (let k = 0; k < (dragon ? 32 : 21); k++) {
          const seed = index * 887 + k * 13 + 19;
          const u = (age * (0.11 + 0.05 * rand(seed + 2)) + rand(seed + 9)) % 1;
          const theta = start + 0.035 + (span - 0.07) * rand(seed);
          const r = inner + width * (0.12 + 0.8 * u);
          const next = Math.min(outer, r + 0.07 + 0.2 * rand(seed + 1));
          const y = 0.075 + (dragon ? 0.62 : 0.51) * Math.sin(Math.PI * u) * rand(seed + 3);
          if (!openWavePath(next * Math.cos(theta), next * Math.sin(theta), shot.wall)) continue;
          segment(
            polar(ORIGIN, r, theta, y),
            polar(ORIGIN, next, theta, y + 0.07),
            0.022,
            dragon ? hot : tint,
            opacity * 0.65 * Math.sin(Math.PI * u)
          );
        }
      }
      // 实线紧贴当前危险弧。下一波只给两组短刻线，留出可走区域。
      function cue() {
        for (const { index, until, gap } of shot.upcoming) {
          if (shot.dragon) {
            const first = index === 0,
              sweep = first ? shot.start : 23,
              progress = 1 - until / sweep,
              fade = sm(0, 0.14, progress),
              lift = sm(0.65, 1, progress);
            for (let j = 0; j < 2; j++) {
              const base = gap + Math.PI * j + Math.PI / 4,
                end = base + Math.PI / 2;
              const r = first ? 5 : 3.85,
                a0 = 0.77 + 0.22 * lift;
              if (first) {
                strip(ORIGIN, r, r - 0.13, base, end, 0.052, tint, fade * 0.93);
                const h = r * (1 - progress);
                strip(ORIGIN, h, Math.max(0, h - 0.13), base, end, 0.052, hot, fade * 0.86);
              }
              for (let i = 0; i < 7; i++) {
                const b = base + ((i + 0.5) * Math.PI) / 14;
                strip(ORIGIN, r - 0.1, r - 0.54 - lift * 0.29, b - 0.037, b + 0.037, 0.044, hot, fade * a0);
              }
              for (let sign of [1, -1]) {
                const theta = sign > 0 ? base : end;
                for (let [lo, hi] of [
                  [r - 0.54, r + 0.5],
                  [r + 1, r + 1.66],
                  [r + 2.3, r + 2.66],
                ]) {
                  const edge = theta + 0.022 * sign,
                    p = polar(ORIGIN, lo, edge, 0.078),
                    b = polar(ORIGIN, hi, edge, 0.095);
                  segment(p, b, 0.096, hot, fade * (first ? 1 : 0.9));
                }
                const peg = polar(ORIGIN, r + 0.31, theta + 0.036 * sign, 0.075);
                const prong = add(peg, [0, 0.35 + 0.75 * lift, 0]);
                segment(peg, prong, 0.084, hot, fade);
                if (!lite) disk(prong, 0.34, 0.54, tint, fade * 0.6);
              }
            }
          } else {
            // 每道波出发前十二刻，沿施法源收束，提前给近身玩家看到起跳节拍。
            const u = 1 - until / 12,
              k = sm(0, 0.22, u),
              r = 0.65 + 1.84 * (1 - u),
              h = 0.16 + 0.62 * sm(0.15, 0.95, u);
            for (let j = 0; j < 8; j++) {
              const angle = (j * TAU) / 8,
                point = polar(ORIGIN, r, angle, 0.045);
              strip(ORIGIN, r + 0.12, r - 0.035, angle - 0.194, angle + 0.194, 0.044, tint, k * 0.8);
              segment(point, add(point, [0, h, 0]), 0.069, hot, k * 0.97);
              if (!lite) disk(add(point, [0, h * 0.89, 0]), 0.32, 0.53, tint, k * 0.49);
            }
          }
        }
      }
      function fan(band) {
        if (band.residual) {
          // 退场没有亮边和立墙，仅存贴地碎雾；不把余浪画成第五次判定。
          for (let i = 0; i < (lite ? 24 : 64); i++) {
            const theta = ((i + 0.5) * TAU) / (lite ? 24 : 64);
            if (shot.dragon && aperture(theta, band.gap)) continue;
            const a = polar(
              ORIGIN,
              band.outer - 0.25 - rand(i * 23) * 0.77,
              theta,
              0.18 * cut(0, 7, band.rest)
            );
            if (!openWavePath(a[0], a[2], shot.wall)) continue;
            disk(a, 0.55, 0.19, tint, band.strength * (0.57 + 0.43 * rand(480 + i)));
          }
          return;
        }
        if (!shot.dragon) {
          drawWave(band);
          return;
        }
        for (const spin of [0, Math.PI]) {
          drawWave({ ...band, gap: band.gap + spin });
          if (band.outer < 0.32) continue;
          for (const edge of [Math.PI / 4, (3 * Math.PI) / 4]) {
            const a = band.gap + spin + edge,
              v = polar(ORIGIN, band.outer, a, 0.09);
            if (!openWavePath(v[0], v[2], shot.wall)) continue;
            segment(polar(ORIGIN, band.inner, a, 0.065), v, 0.076, hot, 0.86 * band.strength);
            segment(v, add(v, [0, 0.51, 0]), 0.073, hot, 0.93 * band.strength);
            if (!lite) disk(v, 0.55, 0.38, tint, 0.6 * band.strength);
          }
        }
      }
      if (!state.blank) {
        if (state.old) {
          if (shot.warning) drawWarning();
          else for (const b of shot.bands) drawWave(b);
        } else if (!shot.stopped) {
          if (!shot.dragon && shot.warning) drawWarning();
          cue();
          for (const b of shot.bands) fan(b);
        }
      }
      return { additive, smoke, highest };
    }
    function render(draw = true) {
      const shot = waves(state.tick, state.route, state.preset, state.skill === 0);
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
      Object.assign(state, input, { skill: input.skill - 2 });
      return render(draw);
    }
    return { sample, check: () => gl.getError() };
  }
  return waveScene(cv);
}
