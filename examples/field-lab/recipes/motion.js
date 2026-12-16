// 使用同一源刻求分镜和画面；机位只改变观察点。
import { add, sub, mul, norm, cross, mix, clamp, sm, cut, hex, TAU, rand } from '../math.js';
import { loadShaders, program, buffer } from '../renderer.js';

export async function open(cv) {
  const sh = await loadShaders({
    screen: 'screen.vert',
    space: 'trail.vert',
    world: 'arena-scene.frag',
    air: 'convergence-trail.frag',
    copy: 'motion-light.frag',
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

  const UP = [0, 1, 0],
    FAR = [0, -20, 0],
    O = [0, 0, 0];
  const polar = (p, r, a, h = 0) => add(p, [r * Math.cos(a), h, r * Math.sin(a)]);
  const lift = (p, y) => add(p, [0, y, 0]);
  const views = ['战场斜视', '低位侧视', '玩家视点', '正上方', '近景细节', '远距观察'];
  const SKILLS = [
    {
      id: 'B08',
      name: '镜界折跃',
      fact: '碎镜标记跟随目标。折跃后才在实际落点展开范围，十字亮芒表示冲击。两地之间没有攻击路径。',
      scenarios: ['背后落地', '落点受阻 · 回原处', '侧方备选落点', '折跃当刻失锁', '落地后中断'],
      options: ['30 + 10 刻 · 5 格', '20 + 5 刻 · 4 格', '40 + 16 刻 · 7 格'],
    },
    {
      id: 'B11',
      name: '断步突进',
      fact: '前 8 刻可修正方向，线条由虚转实后不再追人。亮痕只留在已走过的路径上。',
      scenarios: ['横移后锁向', '石柱截停', '锁定后目标闪开', '提前中断', '追踪中途失效', '贴身 · 零长度'],
      options: ['16 刻 · 最远 12 格', '10 刻 · 最远 8 格', '28 刻 · 最远 14 格'],
    },
    {
      id: 'B09',
      name: '传奇反击',
      fact: '地圈始终留在起手位置。身体裂纹随施法者移动。触发时整圈同时起光，只结算一次。',
      scenarios: ['蓄力中击退', '原地蓄力', '石柱遮挡', '提前中断'],
      options: ['20 刻 · 8 格', '30 刻 · 5 格', '40 刻 · 10 格'],
    },
    {
      id: 'B12',
      name: '铁壁反击',
      fact: '每道甲片表示三分之一蓄势。只有有效受击才能推进，满蓄后从结算位置反击。到期只收甲。',
      scenarios: ['移动中蓄满', '差一次到期', '混入无效命中', '提前中断', '末刻才受击', '石柱遮挡'],
      options: ['3 次 · 60 刻 · 5 格', '5 次 · 48 刻 · 4 格', '1 次 · 40 刻 · 6 格'],
    },
  ];
  for (const s of SKILLS) s.views = views;
  const common = (t, owner, stand, center, phase, life, marks, extra) => ({
    t,
    owner,
    stand,
    center,
    phase,
    life,
    marks,
    people: [stand],
    obstacle: [0, 0, 3.5],
    wall: false,
    readout: '',
    ...extra,
  });
  // 分镜使用选定的落点样例，不在浏览器中代替服务端寻找可用方块。
  function mirror(t, r, p) {
    const [jump, wait, R] = [
        [30, 10, 5],
        [20, 5, 4],
        [40, 16, 7],
      ][p],
      hit = jump + wait,
      origin = [-5, 0, -1.05];
    const stand = [-0.9 + 1.6 * sm(0, jump, t), 0, 2.15 + 0.36 * sm(0, jump, t)],
      lock = [0.7, 0, 2.51];
    const dest =
      r === 1 ? origin : r === 2 ? add(lock, [0, 0, -4]) : add(lock, [Math.sqrt(18), 0, -Math.sqrt(18)]);
    const stop = r === 3 ? jump : r === 4 ? jump + Math.ceil(wait * 0.55) : null,
      cancel = stop !== null && t >= stop;
    const tracked = t < jump,
      owner = tracked || r === 3 ? origin : dest,
      center = tracked ? stand : dest;
    const marks = [
      [0, '点名'],
      [jump - 1, '临界'],
      [jump, '折跃'],
      [jump + wait * 0.5, '落点'],
      [hit, '冲击'],
      [hit + 5, '镜尘'],
    ];
    return common(
      t,
      owner,
      stand,
      center,
      cancel
        ? r === 3
          ? '目标失效 · 未折跃'
          : '中断 · 不冲击'
        : tracked
          ? '镜片点名'
          : t < hit
            ? r === 1
              ? '原地重组'
              : '落点重组'
            : t < hit + 2
              ? '落点冲击'
              : t < hit + 11
                ? '镜尘消散'
                : '已清场',
      hit + 12,
      marks,
      {
        jump,
        hit,
        wait,
        R,
        origin,
        dest,
        cancel,
        stop,
        tracked,
        arrive: 0.75 + (R - 0.75) * clamp((t - jump) / wait, 0, 1),
        readout: cancel
          ? '原有预警立即撤掉。'
          : tracked
            ? '跟随的是被点名者，镜片不指示最终落点。'
            : '实际冲击半径 ' +
              R +
              ' 格。' +
              (r === 1 ? '没有可用位置，只在原地重组。' : '第 ' + hit + ' 刻统一结算。'),
      }
    );
  }
  function lunge(t, r, p) {
    const [hit, range] = [
        [16, 12],
        [10, 8],
        [28, 14],
      ][p],
      start = [-5.65, 0, 0],
      stop = r === 3 ? Math.min(9, hit - 1) : null,
      cancel = stop !== null && t >= stop;
    const path = (u) =>
      r === 5
        ? [-4.93, 0, 0.1]
        : [
            start[0] + Math.min(11.25, range - 1.05) + 0.9 * sm(0, 7, u),
            0,
            r === 1 ? 0 : -2.75 + 3.2 * sm(0, 7, u) + (r === 2 ? 2.8 * sm(8, hit, u) : 0),
          ];
    // 只使用最后一次成功更新的整数刻。第 8 刻起没有新的修正。
    const sample = Math.min(Math.floor(t), r === 4 ? 3 : 7),
      stand = path(t),
      delta = sub(path(sample), start),
      dir = norm(delta),
      wall = r === 1;
    const distance = Math.min(range, Math.max(0, Math.hypot(...delta) - 1)),
      obstacle = [0.8, 0, 0],
      clip = obstacle[0] - 0.49 - start[0];
    const clipped = wall && distance >= clip,
      L = clipped ? clip - 0.35 : distance,
      end = add(start, mul(dir, L));
    const owner = t >= hit && !cancel ? end : start;
    return common(
      t,
      owner,
      stand,
      end,
      cancel
        ? '提前中断'
        : t < 8
          ? '修正方向'
          : t < hit
            ? '路径已锁定'
            : t < hit + 1
              ? clipped
                ? '柱前截停'
                : '突进'
              : t < hit + 8
                ? '残影退散'
                : '已清场',
      hit + 10,
      [
        [2, '跟瞄'],
        [8, '锁向'],
        [hit - 0.1, '出发前'],
        [hit, '突进'],
        [hit + 2, '残影'],
        [hit + 6, '余尘'],
      ],
      {
        hit,
        range,
        start,
        end,
        dir,
        L,
        wall,
        clipped,
        obstacle,
        stop,
        cancel,
        sample,
        readout: cancel
          ? '未突进，不产生残影。'
          : '当前路径 ' +
            L.toFixed(2) +
            ' 格。' +
            (clipped ? '截在墙面前 0.35 格。' : '末端短弧仅提示原锁定目标的额外检查。'),
      }
    );
  }
  function riposte(t, r, p) {
    const [hit, R] = [
        [20, 8],
        [30, 5],
        [40, 10],
      ][p],
      stop = r === 3 ? Math.floor(hit * 0.65) : null,
      cancel = stop !== null && t >= stop;
    const u = r === 0 ? sm(hit * 0.28, hit * 0.71, t) : 0,
      owner = [3.7 * u, 0.55 * Math.sin(Math.PI * u), -0.87 * u];
    return common(
      t,
      owner,
      [0.53 * R, 0, 0.64 * R],
      O,
      cancel
        ? '中断'
        : t < hit
          ? '裂纹蓄亮 · 地圈已固定'
          : t < hit + 1.5
            ? '原点反击'
            : t < hit + 10
              ? '断弧消散'
              : '已清场',
      hit + 12,
      [
        [0, '定点'],
        [hit * 0.48, '蓄力'],
        [hit - 1, '临界'],
        [hit, '反击'],
        [hit + 4, '余波'],
        [hit + 10, '清场'],
      ],
      {
        R,
        hit,
        stop,
        cancel,
        wall: r === 2,
        obstacle: [0, 0, 2.1],
        readout:
          '半径 ' +
          R +
          ' 格 · 第 ' +
          hit +
          ' 刻判定。' +
          (r === 0 ? '观察身体裂纹和地圈中心的分离。' : '观察地圈短弧合拢和散去。'),
      }
    );
  }
  function iron(t, r, p) {
    const [required, duration, R] = [
        [3, 60, 5],
        [5, 48, 4],
        [1, 40, 6],
      ][p],
      stop = r === 3 ? Math.floor(duration * 0.46) : null,
      cancel = stop !== null && t >= stop;
    // 计数样例来自事件列表。无攻击者、非敌对或已取消的命中不能凭时间补足。
    let times = [[9, 22, 38], [6, 13, 20, 27, 34], [17]][p].slice();
    if (r === 1) times.pop();
    if (r === 4) times[times.length - 1] = duration;
    const valid = times.filter((x) => x < duration && (stop === null || x < stop)),
      hit = valid.length === required ? valid.at(-1) : null;
    const landed = hit !== null && t >= hit,
      expire = hit === null && t >= duration,
      ended = landed || expire || cancel;
    const hits = valid.filter((x) => x <= t).length,
      flags = Math.floor((hits * 3) / required),
      last = valid[hits - 1] ?? -60;
    const actor = (u) => (r === 5 ? O : [-2.2 + 4 * sm(1, duration * 0.9, u), 0, 0.6 * Math.sin(0.1 * u)]),
      owner = actor(t),
      center = landed ? actor(hit) : owner;
    const bad = r === 2 ? [3, 11, 16].filter((x) => x < (hit ?? duration)) : [],
      ignored = bad.some((x) => t >= x && t < x + 2.5);
    const phase = cancel
      ? '中断'
      : expire
        ? t < duration + 7
          ? '时间到 · 收甲'
          : '已清场'
        : landed
          ? t < hit + 1.5
            ? '满蓄反击'
            : t < hit + 8
              ? '铁屑消散'
              : '已清场'
          : ignored
            ? '无效命中 · 不蓄势'
            : '守势 · 有效受击 ' + hits + ' / ' + required;
    const marks = [
      [0, '守势'],
      ...valid.map((x, i) => [x, i + 1 === required ? '反击' : '受击 ' + (i + 1)]),
      ...(stop !== null
        ? [[stop, '中断']]
        : hit === null
          ? [
              [duration, '到期'],
              [duration + 4, '熄灭'],
            ]
          : [[hit + 3, '碎甲']]),
    ];
    if (r === 2) marks.push([bad[0], '无效']);
    marks.sort((a, b) => a[0] - b[0]);
    return common(t, owner, [-2.32, 0, 3.68], center, phase, (stop ?? hit ?? duration) + 10, marks, {
      hit,
      R,
      stop,
      cancel,
      required,
      flags,
      duration,
      hits,
      landed,
      expire,
      ended,
      last,
      ignored,
      wall: r === 5,
      obstacle: [0, 0, 2.1],
      readout: cancel
        ? '中断后无反击。'
        : expire
          ? '期限已过，最后一刻不再接受命中。'
          : landed
            ? '反击半径 ' + R + ' 格，余波留在结算位置。'
            : '受击计数 ' +
              hits +
              ' / ' +
              required +
              '，甲片亮 ' +
              flags +
              ' / 3。' +
              (p === 1 ? '五次档按比例显示。' : '时间流逝不增加计数。'),
    });
  }
  const story = [mirror, lunge, riposte, iron];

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
    lighting: 1,
  };

  const ice = hex('89cfff'),
    violet = hex('917aff'),
    pearl = hex('e2f9ff'),
    gold = hex('ffba35'),
    sun = hex('ffec9b'),
    red = hex('ff4b31'),
    blush = hex('ffab74'),
    pale = hex('fff7d6'),
    teal = hex('93f4eb');
  function cameraFor(s) {
    const k = state.skill,
      focus = k === 0 ? [0, 0, -0.55] : k === 1 ? [-0.6, 0, 0] : O,
      dist = [Math.max(13.8, s.R * 2.34), 11.2, Math.max(11, s.R * 2.13), 11.45][k];
    const point = k === 0 ? [4.4, 0, -1.7] : k === 1 ? [1, 0, 0] : k === 2 ? [2.2, 0, -0.7] : [0.3, 0, 0];
    const watch = k === 0 ? [3.68, 0.44, -0.94] : k === 1 ? [-4.6, 0.75, 0] : [0, 0.64, 0];
    const hero = add(s.stand, [0, 1.62, 0]);
    const setups = [
      [[0.23 * dist, 0.64 * dist, 0.84 * dist], lift(focus, 0.55), 0.51],
      [[0.8, 2.3, dist * (k === 1 ? 0.98 : 0.83)], lift(focus, 0.78), 0.43],
      [hero, watch, 0.64],
      [
        [
          0,
          k === 0 ? Math.max(14, 2.04 * (s.R + 2.65)) : (k === 2 ? 2.48 : 2.25) * Math.max(5.6, s.R || 5.4),
          0,
        ],
        O,
        0.53,
      ],
      [add(point, [1.46, 2.25, k === 1 ? 7.65 : 5.65]), lift(point, 1.02), 0.408],
      [[0.4 * dist, 1.24 * dist, 1.8 * dist], focus, 0.52],
    ];
    const [eye, aim, lens] = setups[state.view],
      fw = norm(sub(aim, eye)),
      rt = state.view === 3 ? [1, 0, 0] : norm(cross(fw, UP));
    return { eye, fw, rt, up: cross(rt, fw), lens, guard: +(state.view === 2) };
  }
  function localLight(s) {
    const k = state.skill,
      h = s.hit === null ? -100 : s.t - s.hit,
      a = s.t - s.jump;
    let gain = h >= 0 ? 1.9 * cut(0.15, 4.2, h) : 0;
    if (k === 0 && a >= 0 && h < 0) gain = 0.36 + 0.85 * cut(0.1, 3, a);
    if (k === 2 && h < 0) gain = 0.4 * (s.t / s.hit) ** 2;
    if (k === 3 && h < 0 && !s.ended) gain = 0.1 * s.flags + 0.58 * cut(0, 2.6, s.t - s.last);
    return {
      glowAt: lift(s.center, 0.88),
      glowColor: [ice, gold, red, gold][k],
      gain,
      reach: k === 2 ? 6 : 3.8,
    };
  }
  function build(shot, camera) {
    const additive = [],
      smoke = [],
      diagnostics = {},
      lite = !!state.quiet;
    let highest = 0;
    const { owner, origin, center, hit, t, R, stand } = shot,
      h = hit === null ? -1 : t - hit;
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
    function dotGlow(p, r, col, a, v = r, flat = false, mode = 1, target = additive) {
      if (a < 0.003 || r < 0.0001) return;
      const x = flat ? [r, 0, 0] : mul(camera.rt, r),
        y = flat ? [0, 0, v] : mul(camera.up, v);
      quad(sub(sub(p, x), y), add(sub(p, x), y), add(add(p, x), y), sub(add(p, x), y), col, a, mode, target);
    }
    function streak(p, r, col, a) {
      dotGlow(p, r, col, a * 0.28);
      dotGlow(p, r * 0.98, col, a * 0.84, 0.05 * r);
      dotGlow(p, r * 0.125, pale, a * 0.96, 0.4 * r, false, 4);
    }
    function arc(p, r, from, to, y, width, col, a, glow = true) {
      if (a < 0.002 || r < 0.015 || to <= from) return;
      const n = Math.max(4, Math.ceil((to - from) * (lite ? 6 : 9) * Math.sqrt(r))),
        v = width;
      for (let j = 0; j < n; j++) {
        const x = from + ((to - from) * j) / n,
          z = from + ((to - from) * (j + 1)) / n;
        for (const [w, k] of glow && !lite
          ? [
              [v * 3.5, 0.24],
              [v, 1],
            ]
          : [[v, 1]])
          quad(
            polar(p, r + w, x, y),
            polar(p, r - w, x, y),
            polar(p, r - w, z, y),
            polar(p, r + w, z, y),
            col,
            k * a,
            0
          );
      }
    }
    function wake(p, r, phi, y, height, col, alpha, span = 0.5) {
      if (lite || height < 0.01 || alpha < 0.005) return;
      for (let j = 0; j < 16; j++) {
        const a = phi + span * (j / 16 - 0.5),
          b = a + span / 16,
          xa = Math.sin((Math.PI * j) / 16),
          xb = Math.sin((Math.PI * (j + 1)) / 16);
        quad(
          polar(p, r, a, y),
          polar(p, r, b, y),
          polar(p, r * 0.986, b, y + height * xb),
          polar(p, r * 0.986, a, y + height * xa),
          col,
          alpha * xa,
          9,
          additive,
          0
        );
      }
    }
    // 菱镜的两个三角面亮度相反，翻面时闪一次棱光。
    function shard(pos, axis, side, w, v, a, tint, glint, turn = 0) {
      const d = mul(axis, v),
        s = mul(side, w),
        T = add(pos, d),
        B = sub(pos, mul(d, 0.86)),
        L = sub(pos, s),
        J = add(pos, s);
      const gl = 0.5 + 0.5 * Math.sin(turn);
      quad(T, L, B, B, tint, (0.18 + 0.33 * gl) * a, 9);
      quad(T, J, B, B, glint, (0.17 + 0.49 * (1 - gl)) * a, 9);
      silk(T, L, 0.024, 0.012, tint, glint, a, 0.68 * a, !lite);
      silk(L, B, 0.012, 0.002, glint, glint, a, 0.26 * a);
      if (!lite) {
        silk(T, J, 0.019, 0.009, tint, glint, 0.6 * a, 0.34 * a);
        dotGlow(pos, w * 2.8, tint, a * 0.24, v * 1.4);
      }
    }
    function burst(p, span, age, life, col, hot, count, seed, bound = Infinity) {
      if (age < 0 || age >= life) return;
      for (let j = 0; j < (lite ? Math.ceil(count * 0.3) : count); j++) {
        const id = seed + j * 711,
          phi = rand(id) * TAU,
          duration = life * (0.52 + 0.48 * rand(id + 84)),
          u = clamp(age / duration, 0, 1),
          reach = span * (0.12 + 0.85 * rand(id + 2));
        const at = (v) => {
          const pt = polar(
            p,
            reach * (1 - (1 - v) ** 2),
            phi,
            0.09 + Math.sin(v * Math.PI) * (0.18 + rand(id + 3) * 1.02)
          );
          pt[0] = Math.min(pt[0], bound);
          return pt;
        };
        const q = at(u),
          alpha = cut(0.21, 0.98, u);
        if (alpha <= 0) continue;
        silk(at(Math.max(0, u - 0.097)), q, 0.002, 0.023, col, hot, 0.09 * alpha, 0.87 * alpha, !lite);
        dotGlow(q, 0.047 + rand(id + 5) * 0.078, hot, alpha * 0.86);
      }
    }
    function mirrors() {
      const { tracked, jump, dest, arrive } = shot,
        age = t - jump,
        flight = Math.hypot(...sub(origin, dest)) > 0.01;
      if (tracked) {
        const u = t / jump,
          spin = u * 2.9,
          open = sm(-0.65, 3, t);
        for (let j = 0; j < 4; j++) {
          const phi = spin + (j * TAU) / 4,
            r = 1.17 - 0.32 * u,
            pt = polar(stand, r, phi, 0.69 + 0.45 * u + 0.14 * Math.sin(phi * 2 + t * 0.24));
          arc(stand, 1.16, phi - 0.58, phi + 0.16, 0.052, 0.062, ice, 0.88 * open);
          if (!camera.guard)
            shard(
              pt,
              norm([0.18 * Math.cos(phi), 1, 0.18 * Math.sin(phi)]),
              [-Math.sin(phi), 0, Math.cos(phi)],
              0.157,
              0.29 + 0.09 * u,
              open,
              violet,
              pearl,
              phi + t * 0.2
            );
          if (!lite && !camera.guard) {
            const back = polar(stand, r, phi - 0.52, pt[1] - 0.11);
            silk(back, pt, 0.02, 0.065, violet, ice, 0, 0.57 * open, true);
          }
        }
        dotGlow(lift(stand, 0.04), 1.62, violet, 0.21 * open, 1.62, true, 3);
        if (camera.guard) {
          // 视野边缘只保留两道折光，不遮住准星。
          for (const k of [-1, 1]) {
            const base = add(camera.eye, add(mul(camera.fw, 0.86), mul(camera.rt, k * (0.81 - 0.14 * u))));
            const p = add(base, mul(camera.up, -0.19 + 0.08 * Math.sin(0.28 * t + k)));
            shard(
              p,
              norm(add(camera.up, mul(camera.rt, k * 0.22))),
              camera.rt,
              0.041,
              0.121,
              0.73 * open,
              ice,
              pearl,
              k + t * 0.2
            );
            const q = add(p, mul(camera.up, 0.17));
            silk(p, q, 0.012, 0.001, ice, pearl, 0.57 * open, 0.03, true);
          }
        }
        diagnostics.targetMarker = stand;
        return;
      }
      diagnostics.arrival = dest;
      diagnostics.originBurst = flight ? origin : null;
      // 原位散开与落点重组共用一组镜片节奏，但永远不连两地。
      for (let j = 0; j < (lite ? 7 : 17); j++) {
        const phi = TAU * rand(1211 + j * 58),
          start = 0.29 + 1.45 * rand(j * 51 + 2),
          size = 0.13 + 0.41 * rand(j * 66 + 8),
          u = sm(-1.24, 5.2 + rand(93 + j) * 2.15, age);
        if (flight && u < 1) {
          const angle = phi + u * 0.8,
            pt = polar(
              origin,
              0.54 + u * (1.17 + rand(773 + j) * 1.22),
              angle,
              start * (1 - 0.58 * u) + 0.51 * Math.sin(u * Math.PI)
            );
          shard(
            pt,
            norm([u * Math.cos(angle) * 1.7, 1, u * Math.sin(angle) * 1.7]),
            [-Math.sin(angle), 0, Math.cos(angle)],
            size * 0.49,
            size * 1.12,
            cut(0.28, 1, u),
            ice,
            pearl,
            age * 0.8 + j
          );
        }
        const a = phi + 0.43 * (1 - u) + age * 0.043,
          rad =
            0.92 +
            (1 - u) * 1.34 +
            (h >= 0 ? (R - 0.92) * sm(-0.94, 3.6, h) * (0.45 + 0.55 * rand(660 + j)) : 0);
        const pt = polar(
          dest,
          rad,
          a,
          0.25 +
            start * 0.83 +
            0.43 * (1 - u) +
            0.21 * Math.sin(a * 3 + t * 0.27) +
            (h >= 0 ? 0.61 * sm(0, 4, h) : 0)
        );
        shard(
          pt,
          norm([0.19 * Math.sin(a * 3) + Math.cos(a) * sm(-1, 3, h), 1, 0.14 + Math.sin(a) * sm(-1, 3, h)]),
          [-Math.sin(a), 0, Math.cos(a)],
          0.43 * size,
          1.14 * size,
          (0.65 + 0.38 * u) * cut(1, 7, h),
          violet,
          pearl,
          t * 0.36 + phi
        );
      }
      if (flight) {
        streak(lift(origin, 1.03), 2.57, ice, 1.34 * cut(0.24, 4.75, age));
        const a = cut(0.36, 5.5, age);
        for (const k of [-1, 1]) {
          const B = add(origin, [k * (0.16 + age * 0.14), 0, 0]);
          silk(lift(B, 0.09), lift(B, 2.55), 0.077, 0.014, violet, pearl, 1.22 * a, 0.33 * a, true);
          dotGlow(lift(B, 1.07), 0.59, ice, 0.76 * a, 1.72);
        }
        burst(origin, 1.77, age, 5.28, ice, pearl, 25, 71);
      }
      streak(
        lift(dest, 0.82),
        2.85,
        pearl,
        0.74 * cut(0, 3.1, age) + 0.93 * sm(-0.001, 0, h) * cut(0.14, 3.55, h)
      );
      const power = cut(0.09, 8, h);
      arc(dest, R, 0, TAU, 0.049, 0.065, ice, (h < 0 ? 0.57 : 1.39) * power);
      if (h < 0) {
        arc(dest, arrive, 0, TAU, 0.079, 0.095, pearl, 0.96);
        diagnostics.clockR = arrive;
      }
      dotGlow(lift(dest, 0.056), R * 0.89, violet, power * (h < 0 ? 0.34 : 0.67), R * 0.89, true, 3);
      for (let j = 0; j < 8; j++) {
        const phi = (j * TAU) / 8;
        const d = polar(dest, R - 0.24, phi, 0.07);
        shard(
          d,
          [Math.cos(phi), 0, Math.sin(phi)],
          [-Math.sin(phi), 0, Math.cos(phi)],
          0.104,
          0.215,
          power,
          ice,
          pearl,
          j + t * 0.14
        );
        wake(dest, R - 0.03, phi, 0.052, 0.9 * cut(0.1, 4.6, h), ice, h < 0 ? 0 : 0.68 * power, 0.53);
      }
      if (h >= 0) burst(dest, R, h, 8, ice, pearl, 71, 1237);
    }
    function sprint() {
      const { start, end, dir, L, clipped } = shot,
        ortho = [-dir[2], 0, dir[0]],
        point = (d, k = 0, y = 0.069) => lift(add(add(start, mul(dir, d)), mul(ortho, k)), y);
      diagnostics.path = [start, end];
      const lock = t >= 8,
        u = t / hit;
      if (h < 0) {
        const a = lock ? 1 : 0.76;
        if (L > 0.02) {
          const count = lock ? 1 : Math.max(1, Math.ceil(L / 0.52));
          for (let i = 0; i < count; i++)
            silk(
              point((i * L) / count),
              point(((i + (lock ? 1 : 0.62)) * L) / count),
              0.042,
              0.042,
              gold,
              lock ? sun : gold,
              a,
              a,
              !lite
            );
          for (const k of [-1, 1]) {
            for (let i = 0; i < 3; i++) {
              const f = L * (0.17 + 0.63 * u) + i * 0.49 - 0.55;
              if (f > 0.42 && f < L)
                silk(point(f - 0.4, k * 0.23), point(f), 0.024, 0.057, gold, pale, 0.28, a, true);
            }
            if (lock)
              for (let i = 0.25; i < L - 0.05; i += 1.22)
                silk(
                  point(i, k * 0.42),
                  point(Math.min(i + 0.33, L), k * 0.42),
                  0.03,
                  0.03,
                  gold,
                  gold,
                  0.55,
                  0.14
                );
          }
        }
        const phi = Math.atan2(dir[2], dir[0]);
        if (!clipped)
          for (let j = 0; j < 2; j++)
            arc(end, 1.5, phi + (j ? 1.01 : -1.38), phi + (j ? 1.38 : -1.01), 0.05, 0.069, gold, 0.64);
        for (const k of [-1, 1]) {
          const d = add(end, mul(ortho, k * (0.085 + 0.4 * clamp((hit - t) / (hit - 8), 0, 1))));
          silk(lift(d, 0.055), lift(d, 0.42 + 0.68 * u), 0.073, 0.012, gold, sun, 0.93, 0.14, true);
        }
        dotGlow(lift(end, 0.08), 0.61, gold, 0.37 + 0.41 * u);
        dotGlow(lift(start, 0.4), 0.68, gold, sm(0.6, 1, u) * 0.56);
        return;
      }
      // 本体当刻到达。沿线残像同时出现，旧的先灭，不演成另一道会延迟命中的波。
      const fade = cut(0.1, 5.8, h),
        cap = clipped ? end[0] + 0.31 : Infinity;
      if (L > 0.05 && fade > 0) {
        const n = lite ? 4 : 21;
        for (let i = 0; i < n; i++) {
          const s = rand(i * 16 + 2),
            z = (s - 0.5) * 0.85,
            y = i === 0 ? 0.102 : 0.15 + rand(118 + i) * 1.57,
            w = 0.026 + rand(117 + i) * 0.091;
          const back = L * clamp((i ? rand(722 + i) * 0.44 : 0) + 0.45 * sm(0, 4, h), 0, 1),
            front = L * (i ? 1 - 0.25 * rand(i * 97) : 1);
          if (front <= back) continue;
          silk(
            point(back, z, y),
            point(front, z, y + 0.11),
            w * 0.2,
            w,
            gold,
            i % 3 ? gold : pale,
            fade * (i ? 0.05 : 0.39),
            fade * (i ? 0.51 : 1.04),
            true
          );
        }
        if (!lite)
          for (let i = 1; i <= Math.min(5, Math.floor(L / 1.14)); i++) {
            const d = L - i * 1.14,
              opacity = 0.97 * cut(0, 5 - i * 0.54, h) * (1 - i * 0.092);
            if (opacity <= 0) continue;
            // 用短促的侧身轮廓和各自的拖光，避免几块方片排成栅栏。
            const shape = [
              [-0.25, 0.04],
              [-0.09, 0.54],
              [-0.19, 0.76],
              [-0.34, 1.34],
              [-0.27, 1.49],
              [-0.05, 1.51],
              [0, 1.95],
              [0.52, 1.95],
              [0.51, 1.47],
              [0.36, 1.39],
              [0.56, 1.23],
              [0.49, 0.98],
              [0.21, 0.98],
              [0.19, 0.73],
              [0.41, 0.1],
              [0.18, 0.12],
              [-0.03, 0.47],
            ];
            const pointOn = ([x, y]) => point(d + x, 0, y);
            const center = point(d, 0, 1.06);
            for (let m = 0; m < shape.length; m++) {
              const a = pointOn(shape[m]),
                b = pointOn(shape[(m + 1) % shape.length]);
              quad(a, b, center, center, gold, opacity * 0.4, 9, additive, opacity * 0.13);
              if (m > 2 && m < 13) silk(a, b, 0.012, 0.014, gold, sun, opacity * 0.72, opacity * 0.39, true);
              if (m % 3 === 0) silk(sub(a, mul(dir, 0.49)), a, 0.003, 0.062, gold, sun, 0, opacity * 0.68);
            }
          }
      }
      for (let j = 0; j < 13 && !lite; j++) {
        const phi = TAU * rand(j * 471),
          v = sm(0, 8, h),
          a = polar(end, 1.5 * v * rand(28 + j), phi, 0.14 + 0.37 * v + 0.14 * rand(j));
        a[0] = Math.min(a[0], cap - 0.3);
        dotGlow(a, 0.38 + 0.6 * v, hex('dbab76'), cut(0.2, 8, h) * 0.31, 0.21 + 0.48 * v, false, 1, smoke);
      }
      streak(lift(end, clipped ? 0.93 : 0.28), 1.46, gold, cut(0.05, 2.73, h));
      burst(end, clipped ? 1.76 : 2.48, h, 7.8, gold, sun, 36, 794, cap);
    }
    function revenge() {
      const charge = clamp(t / hit, 0, 1),
        power = cut(1.05, 9, h),
        fired = h >= 0,
        start = sm(-0.9, 2.9, t),
        fall = sm(0.72, 8.36, h);
      diagnostics.ringAt = center;
      diagnostics.crackAt = owner;
      diagnostics.radius = R;
      // 显示完整危险边界；六段有方向的火纹在边界内收束，不表示向外推移判定。
      arc(center, R, 0, TAU, 0.048, 0.116, red, (fired ? 1.85 : 0.57 + 0.45 * charge) * power);
      dotGlow(
        lift(center, 0.06),
        R * 0.56,
        red,
        (fired ? 0.86 : 0.12 + 0.18 * charge) * power,
        R * 0.56,
        true,
        3
      );
      const body = lift(owner, 1.13),
        fade = cut(0.04, 3.8, h),
        glow = 0.36 + 0.64 * charge;
      dotGlow(add(body, mul(camera.fw, -0.42)), 0.75, red, 0.58 * glow * fade, 0.92);
      for (let i = 0; i < 6; i++) {
        const bias = (i * TAU) / 6,
          base = bias + 0.28 * fall;
        const a = base + 0.025 + fall * 0.62,
          b = base + 0.08 + 0.96 * charge;
        const active = (0.42 + 0.52 * charge) * power * start;
        arc(center, R - 0.13, a, b, 0.077, 0.084, blush, active);
        const tip = polar(center, R - 0.13, b, 0.12);
        if (!fired) streak(tip, 0.42, blush, active * 0.92);
        const step = sm(0.58, 1, charge),
          height = fired ? 1.34 * cut(0.41, 6, h) : 0.12 + 0.44 * step;
        wake(center, R - 0.065, b - 0.24, 0.061, height, red, (fired ? 1.09 : 0.33) * active, 0.54);
        // 无论施法者被击退多远，原点裂缝和反击面都不跟随。
        let last = lift(center, 0.08);
        for (let j = 1; j <= 10; j++) {
          const k = rand(633 + i * 831 + j * 973),
            reach = fired ? 0.8 + 0.18 * rand(i + 13) : 0.057 + 0.16 * charge,
            dist = (R * reach * j) / 10;
          const next = polar(center, dist, bias + 0.3 * (k - 0.5) + 0.06 * Math.sin(i * 8 + j * 2.1), 0.064);
          const amp =
            (1.11 - j * 0.074) * (fired ? 1.51 : 0.4 + 0.48 * charge) * cut(0.12, 8 - j * 0.31, h) * start;
          silk(
            last,
            next,
            0.083 - 0.006 * j,
            0.061 - 0.0056 * j,
            red,
            fired ? blush : red,
            amp,
            amp * 0.85,
            true
          );
          if (!lite && j % 3 === 0)
            silk(
              next,
              polar(center, dist * 1.21, bias + (k - 0.4) * 0.71, 0.062),
              0.033,
              0.002,
              red,
              blush,
              amp * 0.83,
              0,
              true
            );
          last = next;
        }
        // 按模型局部坐标生长，移动以后不把旧位置当成裂纹根部。
        let prev = add(body, [0, 0, 0.344]);
        for (let j = 1; j <= 6; j++) {
          const phi = bias + 0.32 * (rand(i * 311 + j * 458) - 0.5),
            w = j / 6;
          const next = add(body, [
            Math.cos(phi) * w * 0.72,
            Math.sin(phi) * w * 0.87,
            0.35 + 0.12 * Math.sin(j * 0.5 + i),
          ]);
          const a = fade * glow * cut(charge + 0.02, charge + 0.37, w);
          silk(prev, next, 0.036, 0.017, red, blush, a * 1.43, a * 1.12, true);
          prev = next;
        }
      }
      if (!lite)
        for (let j = 0; j < 51; j++) {
          const id = 431 * j + 501,
            v = (t * 0.067 + rand(id)) % 1,
            phi = rand(id + 1) * TAU,
            d = R * (0.16 + 0.815 * rand(id + 71));
          const p = polar(center, d, phi, 0.1 + (0.36 + 0.73 * rand(id + 22)) * v);
          const g = power * charge * Math.sin(v * Math.PI);
          silk(p, lift(p, 0.06 + 0.19 * rand(id + 63)), 0.033, 0.003, red, blush, g, 0.03 * g, true);
        }
      if (fired) {
        streak(lift(center, 0.36), 4.2, blush, cut(0.44, 3.4, h));
        burst(center, R, h, 8.3, red, blush, 90, 970);
      }
    }
    function armor() {
      const { flags, landed, expire, last, duration } = shot,
        age = t - last,
        fade = expire ? cut(0, 6.8, t - duration) : landed ? cut(0.12, 3.23, h) : 1;
      const gather = expire ? sm(0, 6, t - duration) : 0,
        crush = landed ? sm(-0.6, 3.7, h) : 0;
      const base = landed ? center : owner,
        energy = cut(0, 3.2, age);
      diagnostics.plates = flags;
      diagnostics.plateCenter = base;
      diagnostics.counter = landed ? center : null;
      // 三块金属甲片代表代理现有的三档进度。金边和钢色内凹有意与冰盾区分。
      for (let j = 0; j < 3; j++) {
        const k = j - 1,
          charged = j < flags,
          rise = sm(-1.3, 4, t),
          kick = charged && j === flags - 1 ? energy : 0;
        const offset = k * (0.76 + 0.23 * crush + 0.095 * kick) * (1 - gather),
          y = (j === 1 ? 1.14 : 1.39) + 0.045 * Math.sin(t * 0.14 + k) - 0.29 * (1 - rise) - 0.33 * gather;
        const at = add(base, [offset, y, 0.68 - 0.37 * Math.abs(k) + 0.28 * crush]);
        const side = norm([1, k * 0.175, -k * 0.44]),
          axis = norm([-k * 0.25, 1, 0]);
        const metal = charged ? hex('d88429') : hex('50647c'),
          edge = charged ? sun : hex('96a7bf'),
          amp = fade * (0.42 + 0.58 * rise);
        const pos = (x, y) => add(at, add(mul(side, x * (1 - 0.66 * gather)), mul(axis, y)));
        if (amp > 0) {
          for (const sign of [-1, 1]) {
            const v = [pos(0, 0.23), pos(sign * 0.242, 0.377), pos(sign * 0.208, -0.129), pos(0, -0.364)];
            quad(...v, hex('252333'), amp * 0.86, 9, smoke);
            quad(...v, metal, amp * (charged ? 0.45 : 0.24) * (sign === 1 ? 0.7 : 1));
            for (let i = 0; i < 3; i++)
              silk(
                v[i],
                v[i + 1],
                0.034,
                0.022,
                gold,
                edge,
                amp * (charged ? 1.12 : 0.68),
                amp * (charged ? 0.97 : 0.5),
                charged && !lite
              );
            silk(pos(0, -0.097), pos(sign * 0.158, 0.062), 0.036, 0.018, gold, edge, amp, amp * 0.55, charged);
          }
          dotGlow(at, 0.41, gold, (charged ? 0.31 + 0.42 * kick : 0.08) * amp, 0.72);
          if (kick > 0) streak(at, 0.89, gold, kick * amp);
        }
      }
      if (!shot.ended) {
        if (energy > 0) burst(lift(base, 0.9), 1.15, age, 3.2, gold, sun, 16, 711 + flags);
        // 只提示正在守势，不在反击位置确定前画满范围地圈。
        for (let j = 0; j < 3; j++) {
          let a = (j * TAU) / 3 + 0.48;
          arc(base, 0.91, a, a + 1.24, 0.055, 0.064, j < flags ? gold : hex('889aae'), 0.72);
        }
      }
      if (landed) {
        const burn = cut(0.09, 7.5, h);
        arc(center, R, 0, TAU, 0.066, 0.095, gold, 1.24 * burn);
        for (let j = 0; j < 12; j++) {
          const a = (j * TAU) / 12 + 0.24,
            b = 0.18 + 0.68 * sm(-0.4, 3.67, h),
            pos = polar(center, R * b, a, 0.08);
          silk(polar(center, R * (b - 0.15), a, 0.07), pos, 0.005, 0.127, gold, pale, 0, burn, true);
          const q = polar(center, R - 0.17, a, 0.057);
          shard(
            q,
            [Math.cos(a), 0, Math.sin(a)],
            [-Math.sin(a), 0, Math.cos(a)],
            0.122,
            0.18,
            burn,
            gold,
            sun,
            j
          );
        }
        for (let i = 0; i < (lite ? 8 : 30); i++) {
          const id = i * 413,
            phi = rand(id + 56) * TAU,
            u = sm(-0.43, 4.3 + rand(id + 3) * 3.41, h),
            d = 0.71 + u * R * (0.26 + 0.47 * rand(id + 68));
          const at = polar(
              center,
              d,
              phi,
              0.88 * (1 - u) + 0.11 + 0.96 * Math.sin(Math.PI * u) * rand(id + 43)
            ),
            rotz = phi + u * 4,
            side = [-Math.sin(rotz), 0, Math.cos(rotz)];
          shard(
            at,
            norm([Math.cos(rotz), 0.45 - u, Math.sin(rotz)]),
            side,
            0.11 * (1 - u),
            0.21 * (1 - u),
            burn,
            gold,
            sun,
            rotz
          );
        }
        dotGlow(lift(center, 0.06), R, gold, 0.5 * burn, R, true, 3);
        streak(lift(center, 0.68), 2.86, sun, cut(0.23, 3.24, h));
        burst(center, R, h, 8.22, gold, sun, 63, 1771);
      }
    }

    if (!state.blank && !shot.cancel) {
      [mirrors, sprint, revenge, armor][state.skill]();
    }
    return { additive, smoke, highest, diagnostics };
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
      state.skill,
      shot.obstacle,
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
    const lit = localLight(shot);
    copy({
      ...args,
      ...lit,
      gain: state.blank || state.quiet || !state.lighting || shot.cancel ? 0 : lit.gain,
    });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // 受光读取本帧石庭深度，先合成暗面再叠发光轮廓。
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
      diagnostics: geometry.diagnostics,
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
