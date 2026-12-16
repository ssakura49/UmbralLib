// 使用同一源刻求分镜和画面；机位只改变观察点。
import { add, sub, mul, norm, cross, mix, clamp, sm, cut, hex, TAU, rand } from '../math.js';
import { loadShaders, program, buffer } from '../renderer.js';

export async function open(cv) {
  const sh = await loadShaders({
    screen: 'screen.vert',
    space: 'trail.vert',
    world: 'undead-scene.frag',
    air: 'summon-trail.frag',
    copy: 'burst-light.frag',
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

  // 只回放示例信号；预演稿的死亡延迟不改变游戏内的死亡事件。
  const O = [0, 0, 0],
    UP = [0, 1, 0],
    FAR = [0, -20, 0];
  const lift = (p, y) => add(p, [0, y, 0]),
    polar = (p, r, a, h = 0) => add(p, [r * Math.cos(a), h, r * Math.sin(a)]);
  const views = ['正面斜视', '低位侧视', '玩家视点', '俯视落点', '近景细节', '远距观察', '绕行观察'];
  const scenarios = ['标准演示', '前景石柱', '中途清场', '中途进入视野'];
  const SKILLS = [
    [
      '尸爆',
      'TL 18  /  DEATH BURST',
      '死亡点吸回碎魂，四角标出碰撞箱的水平投影。青白炸开的一刻结算，余烬无伤害。',
      ['延时 20 刻 · 推荐试稿', '死亡当刻 · 现行时序', '延时 16 刻 · 短档', '延时 20 刻 · 连锁示意'],
    ],
    [
      '亡灵增援',
      'TL 16  /  REINFORCEMENT',
      '援军实际入场时，紫雾从落点的裂隙向上爬。短暂的魂火标记召唤者。',
      ['一次成功', '两次受击 · 两只同场', '受阻后改点', '生成失败', '生成后立即移动'],
    ],
    [
      '相位',
      'TL 20  /  PHASE',
      '旧轮廓向内折叠。隐身期间没有跟随痕迹，恢复可见时镜片才在新位置向外翻。',
      ['移动后显形 · 30 刻', '提前解除 · 14 刻', '其他隐身继续生效', '仍处于狂怒', '原地显形'],
    ],
    [
      '狂怒',
      'TL 08  /  FRENZY',
      '低于 40% 时肩背腾起红焰，维持阶段只留细流。恢复至 40% 就熄火。',
      ['40% → 35% → 40%', '持续低血 · 多轮检查', '反复跨线 · 强光限频', '恰好 40%', '移动与转向'],
    ],
  ].map(([name, id, fact, options]) => ({ name, id, fact, options, views, scenarios }));
  function sceneAt(k, t, r, p) {
    const cutAt = [21, 15, 21, 24][k],
      entry = [21, 14, 24, 23][k],
      from = r === 3 ? entry : 0;
    const cancel = (r === 2 && t >= cutAt) || t < from;
    let owner = O,
      yaw = 0,
      hidden = false,
      people = [],
      marks = [],
      phase = '',
      readout = '',
      life = 0,
      fall = 0,
      wall = r === 1,
      obstacle = [0.45, 0, 1.9];
    let explosions = [],
      helpers = [],
      focus = O,
      fold = null,
      fury = null;
    if (k === 0) {
      const delay = [20, 0, 16, 20][p],
        at = 10 + delay,
        dual = p === 3;
      const a = dual ? [-1.22, 0, 0.4] : O,
        b = [1.42, 0, -0.32];
      owner = a;
      fall = sm(10, 16, t);
      hidden = t >= 17;
      life = (dual ? at + delay : at) + 19;
      if (dual && t < at) people.push(b);
      explosions = [
        { base: a, start: 10, at },
        { base: b, start: at, at: at + delay },
      ]
        .slice(0, dual ? 2 : 1)
        .map((x) => ({ ...x, age: t - x.at, elapsed: t - x.start, delay, extent: 3.3 }))
        .filter((x) => x.age < 16 && x.elapsed >= 0 && (x.age < 0 || x.at >= from));
      phase =
        t < 10
          ? '死亡前'
          : explosions.some((x) => x.age >= 0 && x.age < 2)
            ? '尸爆 · 单次判定'
            : explosions.some((x) => x.age < 0)
              ? '碎魂内收 · 剩 ' + Math.ceil(explosions.find((x) => x.age < 0).at - t) + ' 刻'
              : explosions.length
                ? '残光 · 无后续判伤'
                : '已消散';
      readout =
        (delay ? '候选时序：死亡后 ' + delay + ' 刻爆发。' : '当前时序：死亡当刻爆发，不提供假预警。') +
        '以宽 0.6 格为例，向外扩 3 格，水平投影为 6.6 × 6.6 格。' +
        (dual ? '第二只在首次爆发时死亡。' : '');
      marks = [
        [7, '死亡前'],
        [10, delay ? '死亡' : '死亡即判定'],
        ...(delay
          ? [
              [at - 6, '内收'],
              [at - 0.5, '临界'],
            ]
          : []),
        ...(delay ? [[at, '判定']] : []),
        [at + 4, '碎魂'],
        ...(dual ? [[at + delay, '第二次']] : []),
        [life - 1, '清场'],
      ];
    } else if (k === 1) {
      life = p === 1 ? 49 : 35;
      if (p === 2) {
        wall = true;
        obstacle = [2.5, 0, 0.5];
      }
      const points =
        p === 3
          ? []
          : p === 1
            ? [
                [8, [2.5, 0, 0.5]],
                [23, [-2.5, 0, -0.5]],
              ]
            : [[8, p === 2 ? [-2.5, 0, 0.5] : [2.5, 0, 0.5]]];
      helpers = points
        .filter(([u]) => u <= t)
        .map(([u, point], i) => ({
          point,
          age: t - u,
          seen: u >= from,
          pos: add(point, p === 4 ? [-0.079 * (t - u), 0, 0.054 * (t - u)] : O),
        }));
      people = helpers.map((h) => h.pos);
      focus = points.at(-1)?.[1] || O;
      let age = helpers.at(-1)?.age;
      phase =
        t < 8
          ? '受击前'
          : p === 3
            ? '未入场 · 无提示'
            : age < 3
              ? '入场成功 · 破土'
              : age < 11
                ? '魂雾上升'
                : age < 20
                  ? '碎焰散去'
                  : '援军在场';
      readout = [
        '第 8 刻入场。雾散后保留援军。',
        '第 8、23 刻各成功一次，最多两只。',
        '右侧候选被石柱挡住，只在左侧最终位置生效。',
        '没有成功事件，召唤者和候选点都不亮。',
        '地裂留在落点，援军无需等待动画结束。',
      ][p];
      marks = [
        [6, '受击前'],
        [8, p === 3 ? '失败' : '生成'],
        [11, '破土'],
        [15, '升雾'],
        [21, '消散'],
        ...(p === 1
          ? [
              [23, '再增援'],
              [30, '两只'],
            ]
          : []),
        [life - 1, '结束'],
      ];
    } else if (k === 2) {
      const until = p === 1 ? 24 : p === 2 ? Infinity : 40,
        start = p === 4 ? O : [-1.23, 0, 0.15],
        end = p === 4 ? O : [1.22, 0, -0.26];
      life = p === 1 ? 39 : 55;
      owner = mix(start, end, sm(10, Math.min(40, until), t));
      hidden = t >= 10 && t < until;
      const into = t >= 10 && t < 15 && from <= 10,
        back = t >= until && t < until + 8 && from <= until;
      if (into || back) fold = { base: into ? start : end, enter: into, age: into ? t - 10 : t - until };
      if (p === 3 && !hidden)
        fury = { rise: 0, exit: null, strength: t < 10 ? 1 : sm(until, until + 4, t), hot: 0 };
      phase =
        t < 10
          ? '进入前'
          : into
            ? '折入 · 原位残像'
            : hidden
              ? t >= 40
                ? '其他隐身仍在'
                : '隐身 · 无跟随特效'
              : back
                ? '恢复可见 · 镜片展开'
                : '已显形';
      readout =
        (p === 1
          ? '第 24 刻提前显形。'
          : p === 2
            ? '第 40 刻相位结束，其他隐身仍有效，不播放显形。'
            : '第 10 刻隐身，第 40 刻恢复可见。') +
        (p === 3 ? '狂怒恢复弱焰，不重播进入效果。' : '仅旧点保留 5 刻折光。');
      marks = [
        [7, '进入前'],
        [10, '折入'],
        [12, '内坍'],
        [19, '隐身中'],
        ...(p === 2
          ? [[41, '仍隐身']]
          : [
              [until, '显形'],
              [until + 2, '展开'],
            ]),
        [life - 1, '结束'],
      ];
    } else {
      life = p === 2 ? 78 : 65;
      const checks =
        p === 3
          ? [[0, 40]]
          : p === 2
            ? [
                [0, 40],
                [10, 36],
                [20, 40],
                [30, 39],
                [40, 41],
                [50, 37],
                [60, 40],
              ]
            : p === 1
              ? [
                  [0, 40],
                  [10, 35],
                ]
              : [
                  [0, 40],
                  [10, 35],
                  [50, 40],
                ];
      const ix = checks.findLastIndex(([u]) => t >= u),
        [at, hp] = checks[ix],
        active = hp < 40,
        exit = !active && ix > 0 ? t - at : null;
      if (active || (exit !== null && exit < 4)) {
        const rise = active ? t - at : t - checks[ix - 1][0]; // 同一实体两次强亮至少隔 30 刻；间隔内正常恢复弱焰，不延后真实加成。
        const accent = checks
          .slice(0, ix + 1)
          .reduce(
            (last, [u, percent], i) =>
              percent < 40 && (!i || checks[i - 1][1] >= 40) && u - last >= 30 ? u : last,
            -Infinity
          );
        const hot = active && at >= from && accent === at ? cut(0.5, 6, rise) : 0;
        fury = { rise, exit, hot, strength: active ? 0.55 + 0.45 * sm(0, 2, rise) : cut(0, 4, exit) };
      }
      if (p === 4) {
        yaw = 1.35 * Math.sin(t * 0.102);
        owner = [0.85 * Math.sin(0.092 * t), 0, 0.48 * Math.cos(0.092 * t)];
      }
      phase =
        hp +
        '% · ' +
        (active ? (fury.hot > 0 ? '进入狂怒' : '狂怒持续') : fury ? '攻击加成已解除 · 余焰' : '无狂怒');
      readout =
        '每 10 刻检查一次。' +
        [
          '第 10 刻触发，第 50 刻恢复。',
          '保持 35%，不重复爆亮。',
          '第 30 刻再次进入只恢复弱焰，第 50 刻才重新点亮。',
          '未低于 40%，无任何反馈。',
          '肩火跟随身体朝向，第 50 刻开始熄灭。',
        ][p];
      marks = [
        [5, '40%'],
        [10, '首次检查'],
        [13, '肩背'],
        [25, '中段'],
        [30, '复查'],
        [50, '复查'],
        [life - 1, '结束'],
      ];
    }
    if (cancel) {
      phase = t < from ? '未进视野' : '中断 · 已清场';
      explosions = [];
      people = [];
      helpers = [];
      fold = fury = null;
      hidden = true;
    }
    return {
      k,
      t,
      life,
      peak: life,
      owner,
      yaw,
      hidden,
      people,
      marks,
      phase,
      readout,
      wall,
      obstacle,
      fall,
      cancel,
      explosions,
      helpers,
      fold,
      fury,
      focus,
      center: O,
    };
  }
  const story = SKILLS.map(
    (_, k) =>
      (t, r = 0, p = 0) =>
        sceneAt(k, t, r, p)
  );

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
    gild: 0,
  };

  const [
    soul,
    haze,
    cyan,
    white,
    ink,
    amethyst,
    orchid,
    lilac,
    plum,
    frost,
    iris,
    sky,
    ruby,
    ember,
    flame,
    coal,
  ] = [
    '128bce',
    '086d9a',
    '45f2dd',
    'cefffb',
    '042039',
    '8551cf',
    'd07aff',
    'f1d6ff',
    '230e37',
    'a4eeff',
    '6f56fc',
    '5aa4ff',
    'e02438',
    'ff492f',
    'ffb259',
    '400b13',
  ].map(hex);
  const rotateY = (v, a) => [
    v[0] * Math.cos(a) + v[2] * Math.sin(a),
    v[1],
    v[2] * Math.cos(a) - v[0] * Math.sin(a),
  ];
  const space = (s) => (x, y, z) => add(s.owner, rotateY([x, y, z], s.yaw));
  function cameraFor(s) {
    const wide = s.k === 0,
      group = s.k === 1,
      moving = s.k === 2,
      chain = wide && state.preset === 3;
    const focus = [0, wide ? 0.56 : 1.05, 0],
      close = group ? lift(s.focus, 1) : moving ? focus : wide ? [0, 0.89, 0] : [0, 1.29, 0];
    const options = [
      [
        wide
          ? [1.65, 5.15, chain ? 12 : 10.1]
          : group
            ? [1.02, 2.66, 6.82]
            : moving
              ? [0.63, 1.94, 4.82]
              : [1.43, 1.97, 4.18],
        focus,
        wide ? 0.383 : group ? 0.356 : moving ? 0.345 : 0.346,
      ],
      [[5.27, 1.31, wide ? 6.85 : 3.41], focus, wide ? 0.48 : 0.375],
      [[0.05, 1.62, wide ? 3.96 : group ? 3.8 : 2.57], focus, wide ? 0.74 : 0.712],
      [[0.05, wide ? 11 : 7.35, 1.25], focus, wide ? 0.417 : 0.391],
      [
        add(close, [0.29, 0.16, wide ? 4.3 : moving ? 4.21 : 2.85]),
        close,
        wide ? 0.398 : moving ? 0.358 : 0.405,
      ],
      [[-3.84, 4.8, 15.2], focus, 0.384],
      [polar(O, wide ? 10 : 6.3, 1.5 - s.t * 0.063, wide ? 4.35 : 2.38), focus, 0.382],
    ];
    const [eye, aim, lens] = options[state.view],
      fw = norm(sub(aim, eye)),
      rt = norm(cross(fw, UP));
    return { eye, fw, rt, up: cross(rt, fw), lens, guard: +(state.view === 2) };
  }
  function localLight(s) {
    let glowColor = soul,
      gain = 0,
      reach = 3.4,
      veins = 0,
      glowAt = lift(s.owner, 1);
    if (s.explosions.length) {
      const x = s.explosions[0];
      glowAt = lift(x.base, 0.85);
      gain = x.age < 0 ? 0.34 + 0.61 * sm(-12, 0, x.age) : 3.6 * cut(0.0, 7, x.age);
      glowColor = cyan;
      reach = 4.2;
      veins = !s.hidden && x.delay > 0 ? 0.48 * cut(1, 6, x.elapsed) : 0;
    } else if (s.helpers.some((x) => x.seen)) {
      const x = s.helpers.at(-1);
      glowAt = lift(x.point, 0.23);
      gain = 1.13 * cut(2, 16, x.age);
      glowColor = orchid;
      reach = 1.7;
    } else if (s.fold) {
      glowAt = lift(s.fold.base, 1);
      gain = 0.78 * cut(0, s.fold.enter ? 5 : 8, s.fold.age);
      glowColor = sky;
    } else if (s.fury) {
      glowColor = ember;
      gain = 0.23 * s.fury.strength + 0.68 * s.fury.hot;
      veins = 0.065 * s.fury.strength + 0.31 * s.fury.hot;
      glowAt = space(s)(0, 1.25, 0.38);
      reach = 1.85;
    }
    return { glowAt, gain, glowColor, veins, reach };
  }
  function build(shot, camera) {
    const additive = [],
      smoke = [],
      diagnostics = {},
      lite = !!state.quiet;
    let highest = 0;
    const { owner, t, yaw } = shot,
      P = space(shot),
      D = (v) => rotateY(v, yaw);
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
    const result = () => ({ additive, smoke, diagnostics, highest });
    if (shot.cancel || state.blank) return result();
    function filament(fn, steps, width, tint, core, bright, tail = 0.03) {
      let prev = fn(0);
      for (let j = 1; j <= steps; j++) {
        const u = j / steps,
          old = (j - 1) / steps,
          to = fn(u),
          amp = (v) => 0.12 + 0.88 * Math.sin(v * Math.PI) ** 0.64;
        silk(
          prev,
          to,
          amp(old) * width,
          amp(u) * width,
          tint,
          core,
          bright * (tail + 0.97 * amp(old)),
          bright * (tail + 0.97 * amp(u)),
          !lite
        );
        prev = to;
      }
    }
    function fleck(pos, dir, w, col, hot, a) {
      if (a < 0.007) return;
      const to = add(pos, dir);
      silk(pos, to, w * 0.15, w, col, hot, a * 0.1, a, !lite);
      dotGlow(to, 3.45 * w, col, 0.31 * a);
      dotGlow(to, w * 1.35, hot, 0.84 * a);
    }
    const edges = (arr, c, l, w, a, glow = !lite) => {
      for (let j = 1; j < arr.length; j++) silk(arr[j - 1], arr[j], w, w, c, l, a, a, glow);
    };
    const tri = (a, b, c, col, opacity, layer = additive) => quad(a, b, c, c, col, opacity, 9, layer);

    // 一张局部流焰片只承担一股明暗，外层烟色由普通混合铺底，亮丝再单独叠加。
    function wisp(p, drift, w, col, a, seed, shade) {
      const axis = norm(drift),
        normal = cross(axis, sub(camera.eye, p));
      if (Math.hypot(...normal) < 0.01 || a < 0.002) return;
      const x = mul(norm(normal), w),
        tip = add(p, drift),
        mode = 11 + (seed % 17);
      const ribbon = (l, c, f, buf) => {
        const q = mul(x, l);
        quad(sub(p, q), sub(tip, q), add(tip, q), add(p, q), c, f, mode, buf);
      };
      if (shade) ribbon(1.31, shade, 0.84 * a, smoke);
      ribbon(1, col, a, additive);
    }
    function glitter(p, w, h, col, amp) {
      dotGlow(p, w, col, amp, h);
      dotGlow(p, w * 0.26, white, amp * 0.97, 0.018);
    }
    function split(base, dir, len, width, clr, core, a, n) {
      let p = base;
      const side = [-Math.sin(dir), 0, Math.cos(dir)];
      for (let i = 1; i <= 6; i++) {
        const u = i / 6,
          q = add(polar(base, len * u, dir), mul(side, (rand(n + 6 * i) - 0.5) * len * 0.25));
        silk(
          p,
          q,
          width * (1.2 - u),
          width * (1.03 - u),
          clr,
          core,
          a * (1.1 - u * 0.48),
          a * (1 - u * 0.64),
          true
        );
        if (i === 3 && !lite) {
          const d = dir + (n % 2 === 0 ? 0.8 : -0.8);
          silk(q, polar(q, len * 0.33, d), width * 0.49, 0.002, clr, core, a * 0.75, 0.02, true);
        }
        p = q;
      }
    }
    function deathBurst(x) {
      const { base, age, delay, extent } = x,
        c = lift(base, 0.9),
        u = clamp(x.elapsed / Math.max(1, delay), 0, 1);
      // 四条断续短边标示碰撞箱的水平投影。达到判定刻立即熄灭，碎魂向外走完，无回缩。
      if (age < 0) {
        const A = 0.49 + 0.51 * u,
          hot = sm(0.5, 1, u);
        const ground = lift(base, 0.027);
        for (let i = 0; i < 4; i++) {
          const pt = (x, z = 0) => add(ground, rotateY([x, 0, extent - z], Math.PI * 0.5 * i));
          for (let sign of [-1, 1]) {
            const start = sign * extent;
            silk(pt(start), pt(start * 0.13), 0.061, 0.024, soul, cyan, A, 0.17 * A, true);
            silk(
              pt(start, 0.092),
              pt(start - sign * (0.46 + 1.95 * u), 0.092),
              0.035,
              0.011,
              soul,
              white,
              A,
              A * 0.36,
              true
            );
            for (let j = 0; j < 5; j++) {
              const p = start - sign * (j * 0.52 + 0.23);
              silk(pt(p), pt(p, 0.07 + 0.1 * (j === 0)), 0.017, 0.009, soul, cyan, A * 0.79, 0.09, true);
            }
            const pulse = start * (1 - u);
            dotGlow(pt(pulse, 0.092), 0.34, cyan, 0.39 * A, 0.34, true);
          }
          dotGlow(pt(extent), 0.48, soul, 0.49 * A, 0.46, true);
          silk(pt(extent), lift(pt(extent), 0.16 + 0.15 * hot), 0.041, 0.003, cyan, white, A, 0.01, true);
          if (!lite) split(ground, i * 1.57 + 0.36, 0.79 + 0.83 * u, 0.036, cyan, cyan, 0.54 * A, 461 + i);
        }
        const N = lite ? 5 : 14;
        for (let i = 0; i < N; i++) {
          const n = i * 73 + 71,
            a = i * 2.399 + rand(n),
            q = (rand(n + 2) + x.elapsed * (0.043 + rand(n) * 0.037)) % 1;
          const path = (v) =>
            polar(
              c,
              (0.1 + Math.pow(1 - v, 1.75) * (1.36 + rand(n + 9) * 1.54)) * (1 - 0.68 * hot),
              a + 0.88 * v + 0.12 * Math.sin(v * 6 + i),
              (0.92 - v) * (rand(n + 6) * 2.7 - 0.83) + 0.17 * Math.sin(7 * v + i)
            );
          const fade = Math.sin(q * Math.PI) * A;
          filament((f) => path(q * (0.37 + 0.63 * f)), 8, 0.029 + 0.04 * rand(n + 3), soul, cyan, fade);
          const h = path(q);
          dotGlow(h, 0.21, soul, 0.64 * fade);
          shard(h, UP, camera.rt, 0.029, 0.063, fade, cyan, white, n + t * 0.42);
        }
        dotGlow(c, 1.33 - 0.29 * u, ink, 0.94, 0.97, false, 31, smoke);
        dotGlow(c, 1.32 - 0.49 * u, soul, 0.58 + 0.32 * hot);
        dotGlow(c, 0.46 - 0.21 * u, cyan, 0.83);
        dotGlow(c, 0.12 + 0.095 * hot, white, 1);
        for (let j = 0; j < (lite ? 3 : 6); j++) {
          const a = j * 2.399,
            m = rand(90 + j),
            rad = (0.32 + 0.29 * m) * (1 - 0.61 * hot),
            b = polar(c, rad, a, -0.45 * rad);
          wisp(b, [-0.82 * (b[0] - c[0]), 0.46 + 0.55 * m, -0.8 * (b[2] - c[2])], 0.27, soul, 0.34, j, ink);
        }
        glitter(c, 0.62 + 1.43 * hot, 0.045, cyan, 0.2 + 0.66 * hot);
        return;
      }
      const flash = cut(0.1, 4.2, age),
        lobe = cut(1.5, 10, age),
        fly = 1 - Math.exp(-0.31 * (age + 1)),
        wave = sm(-2, 6, age);
      dotGlow(c, 2.46, cyan, 0.72 * flash, 1.97);
      dotGlow(c, 1.34, white, 1.2 * flash);
      glitter(c, 4.74, 0.124, white, flash);
      dotGlow(lift(base, 0.04), 3.54, soul, 0.75 * lobe, 3.54, true);
      for (let i = 0; i < (lite ? 7 : 21); i++) {
        const n = 197 * i + 110,
          a = i * 2.4,
          s = rand(n + 2),
          r = (0.75 + 1.44 * s) * fly,
          dir = (rand(n + 8) - 0.17) * 1.85;
        const b = polar(c, r, a, Math.max(-0.83, dir * fly + age * 0.029 - 0.35));
        if (!lite) dotGlow(b, 0.94 + 0.72 * s, ink, 0.93 * lobe, 0.87 + 0.88 * s, false, 31 + i, smoke);
        dotGlow(b, 0.85 + 0.72 * s, i % 3 === 0 ? cyan : soul, 0.34 * lobe, 0.65 + s, false, 31 + i);
        if (i % 2 === 0)
          wisp(
            polar(base, r * 0.79, a, 0.065),
            [0.33 * Math.cos(a), 0.55 + 1.32 * s, 0.33 * Math.sin(a)],
            0.44,
            cyan,
            0.35 * lobe,
            n,
            ink
          );
        if (i % 3 === 0) split(lift(base, 0.039), a, 1.76 + 0.96 * s, 0.08, cyan, white, 0.85 * lobe, n);
      }
      for (let i = 0; i < (lite ? 21 : 78); i++) {
        const n = i * 107,
          a = 2.4 * i + 0.27 * rand(n),
          vel = 1.53 + 1.92 * rand(n + 6),
          lifetime = 6 + 9.5 * rand(n + 5),
          h = age / lifetime;
        if (h >= 1) continue;
        const fade = cut(0.16, 1, h),
          path = (v) =>
            polar(
              c,
              vel * (1 - Math.exp(-0.34 * v) + 0.018 * v),
              a,
              Math.max(
                -0.84,
                (rand(n + 1) * 2.55 - 0.72) * (1 - Math.exp(-v * 0.38)) + 0.042 * v - 0.006 * v * v
              )
            );
        const tip = path(age + 0.85),
          tail = path(Math.max(0.01, age - 1.43));
        fleck(tail, sub(tip, tail), 0.018 + 0.047 * rand(n + 13), soul, i % 3 ? cyan : white, fade);
        if (i % 4 === 0)
          shard(tip, norm(sub(tip, tail)), camera.up, 0.042, 0.12 * fade, fade, cyan, white, t * 0.53 + n);
      }
      for (let i = 0; i < 13; i++) {
        const a = (i * TAU) / 13,
          rad = 1.14 + wave * 1.97;
        filament(
          (v) => polar(base, rad + 0.05 * Math.sin(7 * v + i), a + 0.394 * v, 0.069 + 0.13 * rand(i)),
          5,
          0.046,
          soul,
          cyan,
          cut(0, 5.5, age) * 0.73
        );
      }
    }
    function necro(h, index) {
      if (!h.seen || h.age >= 20) return;
      const b = h.point,
        a = h.age,
        n0 = index * 391;
      const residual = cut(4, 19, a),
        lit = cut(2, 10, a),
        liftUp = sm(-2, 8, a),
        fade = cut(7, 20, a);
      const src = P(0, 1.16, 0.18);
      dotGlow(src, 0.65, amethyst, 0.41 * lit);
      dotGlow(lift(b, 0.04), 1.37, plum, 0.92 * residual, 1.37, true, 1, smoke);
      dotGlow(lift(b, 0.045), 1.24, amethyst, 0.71 * residual, 1.24, true);
      for (let j = 0; j < (lite ? 3 : 7); j++) {
        const n = 83 * j + 41 + n0,
          k = n * 1.15,
          drift = 0.08 * Math.sin(k + a * 0.53),
          f = Math.sin(Math.PI * clamp((a + 1 - rand(n) * 2) / 10, 0, 1));
        const pos = polar(src, 0.23 + 0.39 * rand(n + 2), k, 0.03 + rand(n + 1) * 0.29);
        wisp(
          pos,
          [0.21 * Math.cos(k), 0.64 + rand(n) * 0.47, 0.21 * Math.sin(k)],
          0.19,
          orchid,
          0.39 * f,
          j,
          plum
        );
        const spark = lift(pos, a * 0.097);
        fleck(spark, [drift, 0.11, 0], 0.02, amethyst, lilac, f);
        const angle = j * 2.4;
        split(
          lift(b, 0.027),
          angle,
          (0.69 + 0.61 * rand(n + 4)) * (0.37 + 0.63 * sm(-1, 4, a)),
          0.048,
          amethyst,
          orchid,
          residual * 0.87,
          n
        );
      }
      for (let j = 0; j < (lite ? 4 : 11); j++) {
        const n = 137 * j + 8 + n0,
          d = j * 2.4 + rand(n + 7) * 0.24,
          v = clamp((a - rand(n) * 3 + 0.9) / (13 + 5 * rand(n + 8)), 0, 1);
        const f = (0.42 + 0.58 * sm(0, 0.27, v)) * cut(0.44, 1, v),
          r = 0.44 + 0.36 * rand(n + 2);
        const h0 = 0.02 + 1.94 * sm(0.36, 1, v),
          length = (1.45 + 0.99 * rand(n + 3)) * liftUp * (1 - 0.58 * sm(0.52, 1, v));
        const path = (u) =>
          polar(
            b,
            r * (1 - 0.42 * u + 0.16 * Math.sin(u * 6 + v * 4 + j)),
            d + 0.97 * u + 0.11 * Math.sin(a * 0.37 + j),
            h0 + length * u
          );
        const p0 = path(0),
          p1 = path(1);
        wisp(
          p0,
          sub(p1, p0),
          0.43 + 0.17 * rand(n),
          j % 3 ? amethyst : orchid,
          (p0[2] > b[2] + 0.04 ? 0.29 : 0.53) * f,
          j,
          plum
        );
        if (j % 2 === 0) filament(path, 10, 0.023, amethyst, lilac, 0.47 * f);
        dotGlow(p0, 0.37, orchid, 0.29 * f);
      }
      for (let i = 0; i < (lite ? 9 : 36); i++) {
        const n = i * 37 + n0,
          u = clamp((a - rand(n) * 5) / (9 + rand(n + 1) * 6), 0, 1),
          d = i * 2.4 + u * 0.97;
        const pos = polar(b, 0.39 + 0.53 * rand(n + 3), d, u * (1.11 + 1.83 * rand(n + 8)) + 0.05);
        const f = Math.sin(u * Math.PI) * fade;
        fleck(
          pos,
          [0.04 * Math.sin(d), 0.09 + 0.15 * rand(n + 19), 0.022],
          0.015 + 0.015 * rand(n + 12),
          amethyst,
          lilac,
          f
        );
        if (i % 4 === 0) shard(pos, UP, camera.rt, 0.035, 0.064, f, amethyst, orchid, n + t * 0.45);
      }
    }
    function refract(f) {
      const { base, enter, age } = f,
        c = lift(base, 1.02),
        u = age / (enter ? 5 : 8),
        v = enter ? cut(0, 0.97, u) : 0.26 + 0.86 * (1 - Math.exp(-5 * u)),
        fade = cut(enter ? 0.37 : 0.17, 1, u),
        peak = enter ? Math.exp(-((u - 0.43) ** 2) * 33) : cut(0, 0.59, u);
      // 只取消失时的原坐标，不用隐身实体当前位置。显形是独立的一次采样。

      for (let side of [-1, 1]) {
        const cutIn = (height, x, z) => add(c, [side * x * v, (height - 1.02) * (0.41 + 0.59 * v), z * v]);
        if (enter) {
          // 不按行擦掉人物：分别折起头、手臂、胸腔和小腿的棱面。
          for (const [idx, [x0, x1, lo, hi, z]] of [
            [0, 0.25, 1.46, 1.95, 0.24],
            [0, 0.25, 0.72, 1.46, 0.14],
            [0.25, 0.49, 1.19, 1.45, 0.59],
            [0.012, 0.24, 0.025, 0.72, 0.15],
          ].entries()) {
            const seed = 113 * idx + side * 17,
              mid = 0.5 * (lo + hi),
              f = sm(0.04, 0.9, u),
              w = rand(seed + 2),
              dx = f * (w - 0.5) * 0.35;
            const pt = (x, y, q) =>
              cutIn(y + dx, Math.max(0, x + 0.16 * f * Math.sin(q + seed)), z + f * 0.17 * Math.cos(q + side));
            const L = pt(x0, lo, 0),
              B = pt(x1, lo, 2),
              T = pt(x1, hi, 4),
              R = pt(x0, hi, 6),
              M = pt(x0 + (x1 - x0) * (0.27 + 0.44 * w), mid + (hi - lo) * 0.22 * (w - 0.5), 8);
            const pts = [L, B, T, R, L];
            for (let j = 0; j < 4; j++) {
              const m = pts[j],
                b = pts[j + 1],
                a = fade * (0.35 + 0.65 * rand(seed + j));
              tri(m, b, M, ink, 0.86 * fade, smoke);
              tri(m, b, M, j % 2 ? sky : iris, a * 0.46);
              silk(m, b, 0.019, 0.011, iris, frost, a * 0.81, a * 0.42, true);
              silk(m, M, 0.009, 0.002, iris, frost, a * 0.73, 0.1);
            }
          }
        }
        for (let j = 0; j < (lite ? 3 : 8); j++) {
          const n = 97 * j + 7 * side + 31,
            a = j * 2.4,
            tilt = 0.2 + rand(n + 7) * 0.75,
            offset = 0.14 + rand(n + 21) * 0.76;
          const r = (0.38 + 0.38 * rand(n + 3)) * v + 0.08 * u;
          const p = add(c, [
            side * r,
            0.98 * (rand(n) * 2 - 1) * (0.51 + 0.61 * v) + 0.22 * u,
            0.43 * Math.sin(a) * v + 0.04,
          ]);
          const axis = norm([side * (enter ? -0.64 : 0.59) * tilt, Math.cos(a) * 0.7 + 1, 0.31 * Math.sin(a)]);
          const s = norm(cross(axis, camera.fw)),
            size = fade * (0.51 + 0.64 * rand(n + 8));
          shard(
            p,
            axis,
            s,
            (0.041 + 0.043 * offset) * size,
            (0.096 + 0.116 * rand(n + 2)) * size,
            fade,
            iris,
            j % 3 ? frost : sky,
            n + age * 0.84
          );
          if (j % 2 === 1 && !lite) {
            const b = add(c, mul(sub(p, c), enter ? 0.24 : 0.67));
            silk(b, p, 0.003, 0.026, iris, sky, 0.006, 0.58 * fade, true);
          }
          if (!lite) {
            let x = add(c, [side * (r + 0.17 * offset), 0.95 * Math.sin(a) + 0.22 * u, 0.23]);
            fleck(x, [side * (enter ? -0.13 : 0.14), 0.052 * Math.sin(a), 0], 0.016, iris, frost, fade * 0.9);
          }
        }
      }
      dotGlow(c, 0.91 * fade + 0.22, iris, 0.42 * fade, 1.48 * fade);
      dotGlow(c, 0.31, sky, 0.47 * peak, 1.43);
      glitter(c, 1.66, 0.042, frost, peak * 0.81);
      dotGlow(c, 0.056, frost, peak * 0.8, 1.4);
    }
    function rage(f) {
      const { strength, hot, rise, exit } = f,
        back = exit === null ? 0 : exit * 0.092;
      // 背侧火舌占主面积；前侧只在真正跨线时给出一次短促的红光。
      for (let d of [-1, 1]) {
        const root = P(d * 0.326, 1.13, -0.098);
        dotGlow(root, 0.56, ruby, (0.26 + 0.21 * hot) * strength, 0.64);
        for (let j = 0; j < (lite ? 2 : 5); j++) {
          const n = 246 * j + 57 * d + 30,
            v = (t * (0.068 + 0.029 * rand(n + 13)) + rand(n)) % 1;
          const pulse = Math.sin(Math.PI * v) ** 0.82,
            sway = 0.08 * Math.sin(0.29 * t + n);
          const low = P(d * (0.26 + j * 0.056), 0.97 + 0.16 * rand(n) + 0.18 * v + back, -0.19 + 0.053 * j);
          const length = (0.38 + rand(n + 3) * 0.38 + 0.33 * hot) * (0.49 + 0.66 * pulse);
          const drift = D([d * (0.08 + 0.14 * rand(n + 4) + sway), length, -0.08 - 0.06 * rand(n)]);
          wisp(
            low,
            drift,
            0.213 + 0.068 * rand(n + 6),
            j % 2 ? ruby : ember,
            (0.19 + 0.26 * pulse + 0.19 * hot) * strength,
            j + 5 * d + 8,
            coal
          );
          if (j === 2 || j === 0) {
            const path = (u) =>
              add(
                low,
                add(mul(drift, u), D([0.045 * Math.sin(6.5 * u + n - t * 0.42), 0, 0.03 * Math.cos(4 * u + n)]))
              );
            filament(path, 7, 0.015 + 0.01 * hot, ruby, ember, 0.69 * pulse * strength);
          }
        }
        for (let j = 0; j < (lite ? 3 : 10); j++) {
          const n = j * 61 + d * 19,
            u = (rand(n) + t * (0.049 + 0.044 * rand(n + 4))) % 1;
          const a = Math.sin(Math.PI * u) * strength;
          const q = P(
            d * (0.35 + 0.32 * u * rand(n + 2) + 0.09 * Math.sin(t * 0.28 + n)),
            0.96 + u * (0.55 + 0.48 * rand(n + 21)) + 0.09 * rand(n + 1) + back,
            0.11 + 0.18 * Math.cos(n)
          );
          fleck(
            q,
            D([d * 0.024, 0.053 + 0.064 * rand(n + 34), 0]),
            0.012 + 0.009 * rand(n),
            ruby,
            j % 3 ? ember : flame,
            0.79 * a
          );
        }
        if (hot > 0) {
          const b = P(d * 0.14, 1.06, 0.19);
          wisp(b, D([d * 0.31, 0.69, -0.05]), 0.22, ember, 0.49 * hot, 4, coal);
          for (let i = 0; i < 6; i++) {
            const n = i * 12 + d,
              path = (u) =>
                P(
                  d * (0.12 + 0.68 * u),
                  1.11 + (0.94 * rand(n) - 0.32) * u + 0.34 * u * u,
                  0.16 + 0.26 * u * rand(n + 8)
                );
            const q = (0.16 + 0.84 * sm(-1, 5, rise)) * (0.74 + 0.26 * rand(n + 4));
            fleck(path(0.68 * q), sub(path(q), path(0.68 * q)), 0.03, ruby, flame, hot * 0.83);
          }
        }
      }
      dotGlow(P(0, 1.18, 0.21), 0.68, ruby, 0.47 * hot + 0.091 * strength);
    }
    shot.explosions.forEach(deathBurst);
    shot.helpers.forEach(necro);
    if (shot.fold) refract(shot.fold);
    if (shot.fury) rage(shot.fury);
    return result();
  }

  function render() {
    const shot = story[state.skill](state.tick, state.route, state.preset);
    const camera = cameraFor(shot);
    const people = shot.people;
    const args = {
      ...state,
      ...camera,
      wall: +shot.wall,
      fall: shot.fall,
      vanish: shot.k === 0 ? sm(14, 17, shot.t) : 0,
      owner: shot.owner,
      yaw: shot.yaw,
      showOwner: +(state.body && !shot.hidden),
      gild: +(state.gild && !shot.hidden),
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
      target3: people[3] || FAR,
      skill: 0.5,
      roof: 0,
      roofAt: shot.platform || FAR,
      raise: +!!shot.platform,
      water: 0,
      scaleBody: 1,
      stride: 0,
    };
    const key = [
      state.skill,
      shot.yaw,
      shot.fall,
      args.vanish,
      shot.hidden,
      shot.obstacle,
      state.day,
      state.body,
      shot.wall,
      camera.eye,
      camera.fw,
      shot.owner,
      camera.lens,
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
      veins: state.blank || shot.cancel ? 0 : lit.veins,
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
      finite: geometry.additive.every(Number.isFinite) && geometry.smoke.every(Number.isFinite),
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
