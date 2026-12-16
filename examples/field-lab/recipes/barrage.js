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

  const UP = [0, 1, 0];
  const FAR = [0, -20, 0];
  const ORIGIN = [0, 0, 0];
  const OBSTACLE = [3.1, 0, 0];
  const HALF_GAP = Math.PI / 6;
  const WAVE_SPEED = 0.6;
  const WAVE_INTERVAL = 15;
  const WAVE_COUNT = 4;
  const FADE = 10;
  const SKILLS = [
    {
      id: 'A11',
      name: '龙巢脉冲',
      options: ['默认半径 18 格', '半径 12 格'],
      views: ['高斜侧', '贴地侧视', '玩家视角', '正俯视'],
      scenarios: ['四波与旋转缺口', '石柱挡波', '生效后中断'],
      fact: '四道橙金波带逐道外推。每道波保留自己的 60° 缺口。',
    },
    {
      id: 'A12',
      name: '凋亡潮汐',
      options: ['默认半径 18 格', '半径 12 格'],
      views: ['高斜侧', '贴地侧视', '起跳玩家视角', '正俯视'],
      scenarios: ['站立与跳越', '临界高度对照', '石柱挡波', '生效后中断'],
      fact: '暗绿低浪沿 1.2 格带外推。浅绿浪峰最高 0.8 格。',
    },
    {
      id: 'A13',
      name: '凋亡齐射',
      options: ['默认 20 刻 · 2.5 格', '28 刻 · 3.25 格'],
      views: ['高斜侧', '贴地侧视', '离圈玩家视角', '正俯视'],
      scenarios: ['三处同步 · 目标离开', '重叠与高台', '施法中断'],
      fact: '起手锁定三处落点。三个倒计时同时结束，相交区域按一次伤害读数。',
    },
  ];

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
      .filter((w) => radius >= w.inner - 1e-8 && radius <= w.outer + 1e-8 && (!dragon || !inGap(theta, w.gap)))
      .map((w) => w.index + 1);
  }

  function waveShot(tick, route, preset, dragon) {
    const start = dragon ? 35 : 30;
    const limit = preset ? 12 : 18;
    const end = start + 3 * WAVE_INTERVAL + Math.ceil(limit / WAVE_SPEED) + 3;
    const stopped = route === (dragon ? 2 : 3) && tick >= start + 24;
    const wall = route === (dragon ? 1 : 2);
    const warning = !stopped && tick < start;
    const active = !stopped && interval(tick, start, end);
    const release = !stopped && interval(tick, end, end + FADE);
    const bands = active || release ? wavesAt(tick, limit, dragon, end, release) : [];
    const fade = release ? cut(end, end + FADE, tick) : 1;
    const crossing = start + 14;
    const jumping = Math.max(
      0,
      ...[0, 1, 2, 3].map((i) => {
        const elapsed = tick - crossing - i * WAVE_INTERVAL;
        return 1.24 * Math.max(0, 1 - (elapsed / 3.8) ** 2);
      })
    );
    let people;
    if (wall)
      people = [
        [7.7, 0, 0],
        [1.84, 0, 7.41],
      ];
    else if (dragon) people = [polar(ORIGIN, 7.8, 0.16), polar(ORIGIN, 8.3, 0.85)];
    else if (route === 1) people = [-0.24, 0, 0.24].map((a, i) => polar(ORIGIN, 7.8, a, [0.79, 0.8, 0.81][i]));
    else people = [polar(ORIGIN, 7.8, -0.1), polar(ORIGIN, 7.8, 0.19, jumping)];
    const stand = dragon || wall || route === 1 ? people[0] : people[1];
    return {
      tick,
      dragon,
      center: ORIGIN,
      owner: ORIGIN,
      people,
      stand,
      wall,
      obstacle: OBSTACLE,
      warning,
      active,
      stopped,
      release,
      start,
      end,
      limit,
      bands,
      fade,
      coverage: people.map((p) => waveCoverage(p, bands, dragon, wall, active)),
      life: end + FADE + 4,
      phase: stopped
        ? '中断 · 清场'
        : warning
          ? '前摇'
          : active
            ? '扩散波带'
            : release
              ? '伤害停止 · 余波'
              : '清场',
      marks: [
        [start - 4, '前摇'],
        [start, '第一波'],
        [crossing, dragon ? '首波缺口' : '站立与跳过'],
        [start + 18, '两波并存'],
        [start + 30, '第三波'],
        [start + 45, '第四波'],
        [end, '停止结算'],
        [end + FADE, '清场'],
      ],
    };
  }

  const BARRAGE_POINTS = [
    [0, 0, 0],
    [3.5, 0, 0],
    [-3.5, 0, 0],
  ];
  const PLATFORM = [-3.5, 0, 0];
  function barrageShot(tick, route, preset) {
    const fire = preset ? 28 : 20;
    const radius = preset ? 3.25 : 2.5;
    const stopped = route === 2 && tick >= fire - 4;
    const warning = !stopped && tick < fire;
    const active = !stopped && interval(tick, fire, fire + 1);
    const effect = !stopped && interval(tick, fire, fire + 9);
    const progress = clamp(tick / fire, 0, 1);
    const points = BARRAGE_POINTS;
    const people =
      route === 1
        ? [
            [1.75, 0, 0],
            [3.6, 0, 0.45],
            [-3.5, 2.77, 0],
          ]
        : [[0, 0, 4.65 * sm(2, fire - 2, tick)]];
    // 高台位于冻结后的第三落点上方，用来对照脚点的三维距离。
    const candidates = people.map(
      (p) => points.filter((q) => Math.hypot(...sub(p, q)) <= radius + 1e-8).length
    );
    const coverage = candidates.map((n) => (active && n > 0 ? 1 : 0));
    return {
      tick,
      center: ORIGIN,
      owner: [0, 0, -7.5],
      people,
      stand: people[0],
      wall: false,
      platform: route === 1 ? PLATFORM : null,
      obstacle: OBSTACLE,
      points,
      candidates,
      coverage,
      radius,
      fire,
      active,
      warning,
      stopped,
      effect,
      progress,
      closing: warning ? (1 - progress) * radius * 0.82 : 0,
      life: fire + 13,
      phase: stopped
        ? '中断 · 清场'
        : warning
          ? '三处落点倒计时'
          : active
            ? '三处同刻爆发'
            : effect
              ? '短烟消散'
              : '清场',
      marks: [
        [0, '锁定'],
        [fire - 2, '临爆'],
        [fire, '同刻结算'],
        [fire + 1.65, '三处爆闪'],
        [fire + 4, '余烟'],
        [fire + 9, '清场'],
      ],
    };
  }

  const story = [(t, r, p) => waveShot(t, r, p, true), (t, r, p) => waveShot(t, r, p, false), barrageShot];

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
      const start = dragon ? gap + HALF_GAP : 0;
      const span = dragon ? TAU - 2 * HALF_GAP : TAU;
      const stop = start + span;
      const opacity = strength * shot.fade * sm(0, 0.9, outer);
      const width = outer - inner;
      // 面、边和浮尘共用波宽。龙巢所有层共用同一段扇区。
      strip(ORIGIN, outer, inner, start, stop, 0.025, dark, opacity * (dragon ? 0.36 : 0.29), null, true);
      strip(ORIGIN, outer, Math.max(inner, outer - 0.17), start, stop, 0.045, hot, opacity * 0.64, null, true);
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

    function drawBarrage() {
      if (!shot.warning && !shot.effect) return;
      const elapsed = shot.tick - shot.fire;
      for (const [index, point] of shot.points.entries()) {
        const upper = shot.platform && point[0] === shot.platform[0] ? 2.77 : 0;
        const ground = shot.radius;
        if (shot.warning) {
          const power = sm(0, 3, shot.tick) * (0.52 + 0.27 * sm(0.64, 1, shot.progress));
          strip(point, ground, ground - 0.093, 0, TAU, 0.046, tint, power);
          strip(point, shot.closing, Math.max(0, shot.closing - 0.13), 0, TAU, 0.06, hot, power);
          if (!lite) {
            strip(
              point,
              ground - 0.19,
              ground - 0.39,
              0,
              TAU,
              0.05,
              dark,
              power * 0.74,
              (theta) => 0.18 + 0.82 * Math.max(0, Math.cos(theta * 12)) ** 5
            );
            disk(add(point, [0, 0.1, 0]), 0.26, 0.15, hot, power * 0.83);
          }
          // 同时展示高台与地面脚点切片，方便看出立体范围差异。
          const platformReach = Math.sqrt(Math.max(0, ground ** 2 - upper ** 2));
          if (upper && platformReach > 0) {
            strip(
              add(point, [0, upper, 0]),
              Math.min(1.05, platformReach),
              Math.max(0, Math.min(1.05, platformReach) - 0.064),
              0,
              TAU,
              0.047,
              tint,
              power * 0.66
            );
          }
          continue;
        }
        const blast = sm(-0.15, 0.23, elapsed) * cut(0.95, 4.85, elapsed);
        const ring = ground * (0.15 + 0.85 * sm(0, 3.25, elapsed));
        strip(point, ground, ground - 0.095, 0, TAU, 0.044, tint, 0.35 * cut(0.6, 6, elapsed));
        strip(point, ring, Math.max(0, ring - 0.16), 0, TAU, 0.078, hot, 0.92 * blast);
        disk(add(point, [0, 0.4, 0]), 0.97 * (1 + 0.35 * sm(0, 2.1, elapsed)), 0.62, hot, 0.83 * blast);
        if (lite) continue;
        for (let k = 0; k < 15; k++) {
          const seed = (index + 2) * 723 + k * 57;
          const a = k * 2.399963;
          const u = sm(-0.14, 4.65 + 1.86 * rand(seed + 2), elapsed);
          const r = ground * (0.14 + (0.34 + 0.41 * rand(seed + 1)) * u);
          const height = 0.14 + (0.32 + 0.52 * rand(seed + 4)) * Math.sin(u * Math.PI * 0.86);
          const p = polar(point, r, a, height);
          if (k < 10)
            segment(
              p,
              polar(point, Math.min(ground, r + 0.26), a, height + 0.15 + 0.23 * rand(seed + 8)),
              0.026 + 0.036 * rand(seed),
              hot,
              0.97 * blast
            );
          const haze = 0.28 * sm(-0.12, 1.25, elapsed) * cut(2.8 + rand(seed), 8.75, elapsed);
          disk(p, 0.69 + 0.45 * u, 0.39 + 0.2 * u, mist, haze, smoke);
        }
      }
    }

    if (!state.blank) {
      if (state.skill === 2) drawBarrage();
      else if (shot.warning) drawWarning();
      else for (const band of shot.bands) drawWave(band);
    }
    return { additive, smoke, highest };
  }

  function render() {
    const shot = story[state.skill](state.tick, state.route, state.preset);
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
    const geometry = build(shot, camera);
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
    return {
      ...shot,
      highest: geometry.highest,
      triangles: (geometry.additive.length + geometry.smoke.length) / 30,
    };
  }

  const shotNow = () => story[state.skill](state.tick, state.route, state.preset);
  return {
    state,
    render,
    check: () => gl.getError(),
    endTick: () => shotNow().life,
    marks: () => shotNow().marks,
    info: () => SKILLS[state.skill],
  };
}
