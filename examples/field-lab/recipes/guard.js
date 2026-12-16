// 使用同一源刻求分镜和画面；机位只改变观察点。
import { add, sub, mul, norm, cross, mix, clamp, sm, cut, hex, TAU, rand } from '../math.js';
import { loadShaders, program, buffer } from '../renderer.js';

export async function open(cv) {
  const sh = await loadShaders({
    screen: 'screen.vert',
    space: 'trail.vert',
    world: 'armor-scene.frag',
    air: 'guard-trail.frag',
    copy: 'guard-light.frag',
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

  // 分镜直接消费已结算的事件示例，时间用源刻表示；不在页面里复算伤害。
  const O = [0, 0, 0],
    UP = [0, 1, 0],
    FAR = [0, -20, 0];
  const lift = (p, y) => add(p, [0, y, 0]),
    polar = (p, r, a, h = 0) => add(p, [r * Math.cos(a), h, r * Math.sin(a)]);
  const views = ['正面斜视', '低位侧视', '玩家视点', '斜上俯瞰', '近景细节', '远距观察', '绕行观察'];
  const scenarios = ['定点 · 逐项观察', '移动与急转', '前景石柱', '中途清场', '中途进入视野', '实体消失'];
  const SKILLS = [
    [
      '凋零幕障',
      'B16  /  BOSS',
      '雾幕从肩侧垂下。近战使幕面折动，反施成功才在攻击者脚下留下短痕。',
      ['近战 · 反施成功', '近战 · 未施加凋零', '远程 · 不触发', '零前摇 · 持续 22 刻'],
    ],
    [
      '凋朽王冠',
      'B19  /  传奇抗性',
      '冠尖标记仍带凋零的不同攻击者。第三枚表示三人或更多。',
      ['增至四人 · 逐次净化', '同一人反复攻击', '免疫且无凋零', '已有凋零 · 直接计入'],
    ],
    [
      '应激甲壳',
      'B17  /  BOSS',
      '两侧甲片在生效时扣合。缝光随剩余时间变弱，挨打不会扣片或重新合甲。',
      ['16 刻起手 · 60 刻防护', '零前摇 · 24 刻防护', '慢起手 28 刻 · 36 刻防护', '生效后连续受击'],
    ],
    [
      '法术吞噬',
      'B13  /  BOSS',
      '收到减伤反馈，蓝色魔流才会折入胸前。连续命中时，前一股余光衔接下一股。',
      ['魔法 · 单次', '间接魔法 · 连击', '普通攻击 · 无反馈', '被更高减伤压过或取消'],
    ],
    [
      '幕障与王冠',
      'B16 + B19',
      '凋灵双防护：看肩侧反应与冠尖人数。两者由不同信号驱动。',
      [
        '四人先后近战',
        '同一人 · 已带凋零',
        '仅王冠 · 受控 6 格',
        '仅幕障 · 攻击者免疫凋零',
        '两项均未触发 · 受控 9 格',
      ],
    ],
    [
      '四项并存',
      'B16 + B19 + B17 + B13',
      '依次开启幕障、甲壳，叠加王冠与吞噬。近身仍需看清头部和护甲。',
      ['完整组合', '仅幕障与王冠', '仅甲壳与吞噬', '免疫凋零 · 无王冠'],
    ],
  ].map(([name, id, fact, options]) => ({ name, id, fact, options, views, scenarios }));
  const lastAt = (xs, t) => xs.filter((x) => x <= t).at(-1) ?? -999;
  const phaseGate = (t, start, wind, span) => {
    const at = start + wind,
      end = at + span;
    return {
      at,
      end,
      pre: t >= start && t < at,
      on: t >= at && t < end,
      prepare: wind ? sm(start, at, t) : +(t >= start),
      left: clamp((end - t) / span, 0, 1),
    };
  };
  function sceneAt(k, t, r, p) {
    const dual = k === 4,
      all = k === 5,
      pair = dual || (all && p !== 2),
      full = all && p !== 1,
      walking = r === 1,
      wall = r === 2;
    const hasMist = k === 0 || pair,
      hasCrown = k === 1 || pair,
      hasPlate = k === 2 || full,
      hasMouth = k === 3 || full;
    const actor = (u) =>
      walking ? [1.05 * Math.sin(u * 0.095 - 0.77), 0.085 * Math.sin(u * 0.25), 0.49 * Math.cos(u * 0.128)] : O;
    const owner = actor(t),
      yaw = walking
        ? -0.18 +
          0.26 * Math.sin(t * 0.12) +
          1.31 * (sm(18, 23, t) - sm(32, 39, t)) -
          0.86 * (sm(45, 49, t) - sm(58, 63, t))
        : 0;
    const outside = dual && p === 4,
      ranged = dual && p === 2,
      person = (i, u) => {
        const pos = [
          [-2, 0, 1.33],
          [2.53, 0, 0.24],
          [-2.11, 0, -1.53],
          [1.42, 0, -2.08],
        ][i];
        if (outside && i === 0) return [-8.64, 0, 2.52];
        if (ranged && i === 0) return [-5.91, 0, 1.035];
        return add(
          pos,
          walking
            ? [
                0.67 * Math.sin(0.095 * u - 0.77) - (i === 0 ? 0.99 * sm(18, 23, u) : 0),
                0,
                0.37 * Math.cos(0.128 * u),
              ]
            : O
        );
      };
    const stand = person(0, t),
      people = pair && p === 0 ? [stand, person(1, t), person(2, t), person(3, t)] : hasMist ? [stand] : [];
    const short = k === 0 && p === 3,
      veil = phaseGate(t, 0, short ? 0 : 12, short ? 22 : 80);
    const plate = phaseGate(
      t,
      all ? 13 : 0,
      k === 2 ? [16, 0, 28, 16][p] : 16,
      k === 2 ? [60, 24, 36, 60][p] : 60
    );
    // 进入视野仅还原已有状态。没有收到过的命中和开甲高光都不补播。
    const entry = [short ? 14 : 29, 33, plate.at + 10, 18, 41, 41][k],
      stop = [21, 34, 10, 11, 30, 45][k];
    const cancel = r === 3 && t >= stop,
      hidden = (r === 4 && t < entry) || (r === 5 && t >= stop),
      from = r === 4 ? entry : -1;
    const clear = cancel || hidden;
    const first = pair ? 18 : 8,
      solo = (k === 1 && p !== 0) || (dual && (p === 1 || p === 2)),
      none = (k === 1 && p === 2) || (pair && p === 3) || outside;
    const counts =
      !hasCrown || none
        ? []
        : solo
          ? [
              [first, 1],
              [first + 40, 0],
            ]
          : [
              [first, 1],
              [first + 10, 2],
              [first + 20, 3],
              [first + 26, 4],
              [first + 40, 2],
              [first + 50, 1],
              [first + 60, 0],
            ];
    const previous = counts.filter(([u]) => u <= t).at(-1),
      count = clear ? 0 : (previous?.[1] ?? 0),
      level = Math.min(count, 3);
    const changes = [0, 1, 2].map((i) => {
      const rise = counts.find(([u, v]) => v > i)?.[0] ?? 999;
      const fall = counts.find(([u, v]) => u > rise && v <= i)?.[0] ?? 999;
      return {
        rise,
        fall,
        show: i < level,
        age: rise < from ? 999 : t - rise,
        drop: fall < from ? -999 : t - fall,
      };
    });
    const contacts =
      !hasMist || ranged || outside || (k === 0 && p === 2)
        ? []
        : short
          ? [7]
          : pair && p === 0
            ? [18, 28, 38, 44]
            : dual && p === 1
              ? [18, 24, 31]
              : [18];
    const impact = lastAt(
      contacts.filter((x) => x >= from),
      t
    );
    const rebound = contacts
      .map((time, i) => ({ time, pos: person(i % 4, time), age: t - time }))
      .filter(
        (x) =>
          x.time >= from && x.age >= 0 && x.age < 8 && ((k === 0 && (p === 0 || short)) || (pair && p === 0))
      );
    const spells = hasMouth ? (all ? [39, 44, 49, 67] : p === 0 ? [8] : p === 1 ? [8, 12, 17, 22] : []) : [];
    const pulses = spells.filter((x) => x >= from && t >= x && t < x + 8).map((x) => t - x);
    const ordinaryHits =
      k === 2 && p === 3 ? [24, 30, 36] : k === 3 && p >= 2 ? [8] : k === 1 && p > 0 ? [8, 14, 23, 30] : [];
    const tapAge =
        t -
        lastAt(
          ordinaryHits.filter((x) => x >= from),
          t
        ),
      recoil = tapAge < 3 && !clear ? 0.085 * Math.sin((tapAge * Math.PI) / 3) : 0;
    const life = [veil.end + 8, 74, plate.end + 8, 36, 100, 100][k];
    const marks = [
      [
        [0, '起手'],
        [6, '垂落'],
        [12, '成幕'],
        [18, '近战'],
        [20.5, '反馈'],
        [27, '恢复'],
        [92, '撤幕'],
        [99, '清场'],
      ],
      [
        [6, '未计入'],
        [10, '一人'],
        [20, '二人'],
        [30, '三人'],
        [35, '四人'],
        [49, '净化'],
        [59, '一人'],
        [69, '归零'],
      ],
      [
        [0, plate.at ? '起手' : '扣合'],
        [plate.at * 0.54, '拢甲'],
        [plate.at, '扣合'],
        [plate.at + 6, '常态'],
        [plate.end - 1, '将到期'],
        [plate.end, '卸甲'],
        [plate.end + 7, '消散'],
      ],
      [
        [0, '常态'],
        [8, '触发'],
        [9.8, '展开'],
        [11.6, '内收'],
        [14, '入心'],
        [16, '回落'],
        [31, '复原'],
      ],
      [
        [6, '起手'],
        [12, '成幕'],
        [20, '近战'],
        [29, '双冠'],
        [40, '三冠'],
        [45, '第四人'],
        [59, '减员'],
        [80, '归零'],
        [97, '退幕'],
      ],
      [
        [5, '起手'],
        [12, '幕障'],
        [20, '反施'],
        [29, '扣甲'],
        [41.5, '四项'],
        [51, '连击'],
        [69, '减员'],
        [89, '卸甲'],
        [99, '复原'],
      ],
    ][k];
    const keys =
      r === 5
        ? [
            [0, '开始'],
            [stop - 1, '消失前'],
            [stop, '实体消失'],
            [stop + 5, '清场'],
          ]
        : r === 4
          ? [
              [entry - 1, '入场前'],
              [entry, '入场'],
              [entry + 6, '观察'],
              [life - 1, '结尾'],
            ]
          : r === 3
            ? [
                [0, '开始'],
                [stop - 1, '中断前'],
                [stop, '中断'],
                [stop + 6, '清场'],
              ]
            : k === 1 && p !== 0
              ? [
                  [6, '开始'],
                  [10, '初次'],
                  [21, '复查'],
                  [33, '再次'],
                  [49, '结束'],
                ]
              : k === 3 && p >= 2
                ? [
                    [0, '常态'],
                    [8, '受击'],
                    [13, '观察'],
                    [25, '常态'],
                  ]
                : pair && p !== 0
                  ? [
                      [0, '开始'],
                      [12, '幕障时点'],
                      [19, '近战时点'],
                      [30, '观察'],
                      [50, '持续'],
                      [99, '结束'],
                    ]
                  : short
                    ? [
                        [0, '成幕'],
                        [7, '近战'],
                        [10, '反馈'],
                        [22, '撤幕'],
                        [29, '清场'],
                      ]
                    : marks;

    const tags = [];
    if (hasMist) {
      if (veil.pre) tags.push('幕障起手');
      else if (veil.on) tags.push(t - impact < 8 ? (rebound.length ? '反施凋零' : '幕面受击') : '幕障');
      else if (t < veil.end + 6) tags.push('撤幕');
    }
    if (hasCrown) tags.push(level ? '王冠 ' + (level === 3 ? '3+' : level) : '无冠');
    if (hasPlate) {
      if (plate.pre) tags.push('甲片聚拢');
      else if (plate.on) tags.push(t < plate.at + 2 && plate.at >= from ? '合甲' : '甲壳');
      else if (t < plate.end + 6) tags.push('解甲');
    }
    if (hasMouth) tags.push(pulses.length ? '法术吞噬' : '蓝纹常驻');
    const phase = cancel
      ? '已中断 · 清场'
      : hidden
        ? r === 5
          ? '实体消失 · 已清场'
          : '尚未进入视野'
        : tags.join('  ·  ') || '已消散';
    const readout =
      SKILLS[k].options[p] +
      '。' +
      [
        short ? '直接生效，t22 解除。' : 't12 生效，t92 撤幕。地痕固定在中招当刻的位置。',
        '有效攻击者 ' + count + ' 名。最多三枚冠尖，重复攻击不会加层。',
        't' + plate.at + ' 合甲，t' + plate.end + ' 解除。' + (p === 3 ? 't24、30、36 受击，不重复开甲。' : ''),
        p === 1
          ? 't8、12、17、22 连续收到反馈。'
          : p === 0
            ? 't8 收到减伤反馈，8 刻后回到常态。'
            : 't8 有攻击，无吞噬反馈。',
        outside
          ? '9 格为受控输入，两种近战反馈均不触发。'
          : ranged
            ? '6 格为受控输入，未触发 4 格幕障反击。'
            : '近战反馈与凋零人数分别计。有效攻击者 ' + count + ' 名。',
        p === 1
          ? '只观察幕障与王冠，其他能力关闭。'
          : p === 2
            ? '只观察合甲与内吸，幕障与王冠关闭。'
            : '幕障 t12、甲壳 t29 生效；吞噬从 t39 开始。',
      ][k];
    return {
      k,
      t,
      life,
      marks: keys.filter(([u], i, x) => x.findIndex(([v]) => u === v) === i).sort((a, b) => a[0] - b[0]),
      peak: Math.min(life, [32, 74, p === 3 ? 40 : plate.at + 14, 36, 84, 100][k]),
      owner: add(owner, [0, 0, -recoil]),
      center: owner,
      yaw,
      stand,
      people,
      wall,
      obstacle: [0.61, 0, 2.54],
      phase,
      readout,
      cancel: clear,
      hidden,
      hasMist,
      hasCrown,
      hasPlate,
      hasMouth,
      veil,
      plate,
      impact,
      contacts,
      rebound: clear ? [] : rebound,
      pulses: clear ? [] : pulses,
      changes,
      count,
      level,
      from,
      recoil,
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
    loopShort: 1,
    rate: 12,
    day: 0,
    quiet: 0,
    body: 1,
    blank: 0,
    lighting: 1,
    gild: 0,
  };

  const [jade, lichen, lime, leaf, sage, teal, water, foam, gold9, ice, blue, azure, night, bronze] = [
    '33a76a',
    '1b5228',
    'bff55e',
    '7ccb6b',
    'cdffac',
    '14c798',
    '59ffcf',
    'c9fff0',
    'ffdc7c',
    'cbf7ff',
    '298fff',
    '79c8f4',
    '123369',
    'd98026',
  ].map(hex);
  const rotateY = (v, a) => [
    v[0] * Math.cos(a) + v[2] * Math.sin(a),
    v[1],
    v[2] * Math.cos(a) - v[0] * Math.sin(a),
  ];
  const space = (s) => (x, y, z) => add(s.owner, rotateY([x, y, z], s.yaw));
  function cameraFor(s) {
    const range = s.k === 4 && state.preset === 2,
      far = s.k === 4 && state.preset === 4,
      focus = [0, s.hasCrown ? 1.93 : 1.47, 0],
      close = s.k === 1 ? 3.01 : s.k === 3 ? 1.55 : 1.63;
    const tracking = lift(s.owner, close),
      hero = lift(s.people.length ? s.stand : [-0.64, 0, 3.12], 1.62);
    const options = [
      [
        far ? [0.6, 3.2, 10.2] : [1.53, 2.64, 6.35],
        far ? [-3.1, 1.31, 0] : focus,
        far ? 0.465 : range ? 0.54 : 0.351,
      ],
      [[5.45, 1.27, 3.57], focus, 0.376],
      [hero, add(s.owner, [0, s.hasCrown ? 1.94 : 1.56, 0]), s.hasCrown ? 0.84 : 0.66],
      [[2.25, 6.48, 3.66], focus, 0.416],
      [add(tracking, [0.62, 0.18, 3.7]), tracking, s.k === 1 ? 0.32 : 0.429],
      [[-3.84, 4.8, 15.2], focus, 0.384],
      [polar(O, 6.6, Math.PI * 0.5 - s.t * 0.101, 2.73), focus, 0.36],
    ];
    const [eye, aim, lens] = options[state.view],
      fw = norm(sub(aim, eye)),
      rt = norm(cross(fw, UP));
    return { eye, fw, rt, up: cross(rt, fw), lens, guard: +(state.view === 2) };
  }
  const flash9 = (age, until) => (age < 0 ? 0 : cut(0.3, until, age));
  function localLight(s) {
    const a = s.t - s.plate.at,
      flash = s.hasPlate && s.plate.at >= s.from ? flash9(a, 4.25) : 0;
    const wrap = s.hasMist && s.veil.on ? 0.19 + 0.47 * flash9(s.t - s.impact, 6) : 0;
    const intake = s.pulses.reduce(
      (v, a) => Math.max(v, 0.39 * cut(0.6, 4, a) + 0.83 * sm(1, 5, a) * cut(5, 8, a)),
      0
    );
    const armor = s.hasPlate && s.plate.on ? 0.095 + flash * 0.62 : 0,
      cap = s.level * 0.059;
    const gain = Math.max(wrap, intake, armor, cap),
      glowColor = gain === intake ? blue : gain === armor ? teal : leaf;
    return {
      glowAt: space(s)(0, cap > 0 && gain === cap ? 3.02 : 1.43, 0.65),
      gain,
      glowColor,
      veins: intake * 0.27 + flash * 0.29,
      reach: 3.76,
    };
  }
  function build(shot, camera) {
    const additive = [],
      smoke = [],
      diagnostics = {},
      lite = !!state.quiet;
    let highest = 0;
    const { owner, t, yaw, veil, plate, level, rebound } = shot,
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
    // 两幅有缺口的帷幕从肩后垂下。触发短折，没有任何沿地面扩大的危险圈。
    function mist() {
      if (!shot.hasMist) return;
      const q = veil.prepare,
        age = t - shot.impact,
        hit = flash9(age, 6),
        retire = sm(veil.end, veil.end + 6, t),
        on = veil.on;
      const fall = 0.08 + 0.92 * q,
        strength = (0.21 + 0.32 * q + 0.31 * on) * (1 - retire),
        fold = hit * Math.sin(0.4 + age * 0.8);
      diagnostics.mist = { on, fold: hit, marks: rebound.map((e) => e.pos) };
      if (strength > 0.001)
        for (const d of [-1, 1]) {
          const sheet = (v, u = 0) =>
            P(
              d *
                (0.57 +
                  0.41 * sm(0, 0.35, v) +
                  0.25 * v +
                  0.195 * u +
                  0.088 * Math.sin(7 * v - t * 0.185 + 0.78 * u + d) * v -
                  0.26 * fold * Math.sin(v * 3.14)),
              2.08 +
                0.085 * u -
                (1.91 - 0.29 * Math.sin(2.5 * u + 0.95)) * v * fall -
                0.39 * retire +
                0.082 * Math.sin(4 * u + t * 0.16) * v,
              -0.29 +
                0.68 * Math.cos(1.83 * u + 0.66) * Math.sin(v * 2.24) +
                0.33 * u +
                0.1 * Math.sin(v * 6 - t * 0.19) +
                0.15 * hit
            );
          for (let j = 0; j < (lite ? 2 : 7); j++) {
            const n = 89 * j + 477,
              u = (2 * j) / (lite ? 1 : 6) - 1,
              root = sheet(0, u),
              tail = sheet(1, u),
              wide = lite ? 0.32 : 0.42 + 0.125 * rand(n),
              v = D([wide * d, 0, wide * (0.44 + u * 0.8)]);
            const cloth = (color, a, layer) =>
              quad(
                sub(root, mul(v, 0.6)),
                sub(tail, v),
                add(tail, v),
                add(root, mul(v, 0.6)),
                color,
                a * strength,
                17 + j,
                layer
              );
            if (!lite) {
              cloth(hex('041a19'), 0.94, smoke);
              if (j % 2 === 0)
                dotGlow(sheet(0.62, u), 0.42, hex('07291b'), strength * 0.38, 0.83, false, 1, smoke);
            }
            cloth(j % 2 === 0 ? jade : leaf, lite ? 0.59 : 0.193 + 0.089 * hit, additive);
            const fn = (v) => sheet(v, u),
              alpha = (lite ? 0.9 : j % 2 === 0 ? 0.63 : 0.25) * strength;
            filament(fn, 19, 0.021 + 0.013 * rand(n + 9), jade, j % 2 ? leaf : sage, alpha);
            if (!lite)
              for (let z = 0; z < 4; z++) {
                const b = (t * (0.036 + 0.014 * rand(n + z)) + rand(n + z * 202)) % 1;
                const k = fn(b),
                  tip = fn(b + 0.046);
                fleck(
                  k,
                  sub(tip, k),
                  0.012 + 0.012 * rand(n + 7 * z),
                  leaf,
                  sage,
                  Math.sin(Math.PI * b) * strength * 0.77
                );
              }
          }
          const root = sheet(0.13, 0);
          dotGlow(root, 0.65, leaf, 0.31 * strength + 0.32 * hit);
          if (on) {
            const trace = (v) => sheet(0.06 + v * 0.7, 0.15 + 0.7 * Math.sin(v * 3.14));
            filament(trace, 15, 0.06, leaf, sage, 0.32 + 0.48 * hit);
          }
          if (!lite)
            for (let j = 0; j < 21; j++) {
              const seed = j * 311,
                w = rand(seed) * 2 - 1,
                v = (t * 0.029 + rand(seed + 1)) % 1;
              const a = add(sheet(v, w), D([d * 0.39 * v * rand(seed + 6), 0, 0.19 * rand(seed + 5)]));
              if (j % 3 === 0)
                shard(
                  a,
                  D([-0.24 * d, 1, 0]),
                  D([1, 0, 0.34 * d]),
                  0.021,
                  0.051 + 0.05 * rand(seed),
                  strength * Math.sin(Math.PI * v) * 0.86,
                  jade,
                  leaf,
                  t * 0.21 + j
                );
              else
                dotGlow(a, 0.13 + 0.34 * rand(seed + 3), jade, strength * 0.12 * Math.sin(v * Math.PI), 0.38);
            }
        }
      // 地面印记是反施成功的独立信号，世界位置不再读取攻击者当前位置。
      for (const e of rebound) {
        const h = e.age,
          a = cut(2, 8, h),
          step = sm(-0.43, 2.5, h);
        dotGlow(lift(e.pos, 0.048), 0.83, jade, 0.56 * a, 0.83, true);
        for (let i = 0; i < 9; i++) {
          const n = i * 77.6,
            angle = i * 2.4 + 0.11,
            w = 0.54 + 0.19 * rand(n),
            l = 0.45 + 0.48 * rand(n + 31);
          const path = (v) =>
            polar(
              e.pos,
              w - 0.17 * v + 0.03 * v * v,
              angle + v * 0.44,
              0.043 + v * l * (0.23 + 0.77 * step) + 0.09 * h * (1 - a)
            );
          filament(path, 7, 0.054, jade, i % 2 ? leaf : sage, a);
          const p = path(0.63);
          shard(
            p,
            norm(sub(path(1), path(0.4))),
            [Math.sin(angle), 0, -Math.cos(angle)],
            0.059,
            0.25 * step,
            a,
            jade,
            lime,
            n
          );
          if (!lite) fleck(path(1), [0.03, 0.14, 0], 0.03, leaf, sage, a);
        }
      }
    }
    // 最高三档。保留旧冠尖，每次只让新增的位置长出；减档只留灰烬。
    function crown() {
      if (!shot.hasCrown) return;
      // 冠纹采用竖直、面向观察者的显示面，三尖始终有各自的阅读位置，不随角色转身互相遮蔽。
      const angle = Math.atan2(camera.eye[0] - owner[0], camera.eye[2] - owner[2]);
      const axis = (v) => rotateY(v, angle),
        C = (x, y, z) => add(owner, axis([x, y, z]));
      diagnostics.points = level;
      const y = 3.03 + 0.028 * Math.sin(t * 0.18);
      if (level) {
        for (const d of [-1, 1]) {
          const base = (u) => C(d * u * 0.69, y - 0.106 + 0.147 * u * u, 0.21 - u * u * 0.28);
          filament(base, 13, 0.043, leaf, lime, 0.89);
          filament((u) => lift(base(u), 0.087), 13, 0.014, jade, sage, 0.64);
          shard(
            base(0.91),
            axis([d * 0.83, 1, -0.2]),
            axis([0.86, -d * 0.49, -0.24]),
            0.037,
            0.099,
            0.86,
            jade,
            lime,
            t * 0.19
          );
        }
      }
      for (const [i, e] of shot.changes.entries()) {
        const d = [0, -1, 1][i],
          x = d * 0.405,
          base = y + 0.012 * d * d;
        if (!e.show) {
          if (e.drop >= 0 && e.drop < 6 && !lite)
            for (let j = 0; j < 17; j++) {
              const n = j * 51 + i * 91,
                k = e.drop / 6,
                v = C(
                  x + 0.45 * (rand(n) - 0.5) * (1 + k),
                  base + rand(n + 7) * 0.6 - 0.39 * k * k,
                  0.1 + 0.3 * rand(n + 1)
                );
              fleck(v, axis([0.011, -0.08 * k, 0]), 0.022, lichen, lime, 0.8 * cut(0.06, 1, k));
            }
          continue;
        }
        const rise = sm(-0.52, 2.72, e.age),
          hit = flash9(e.age, 4.6),
          h = (i ? 0.535 : 0.781) * (0.31 + 0.69 * rise);
        const at = (u, v, z = 0) => C(x + u + 0.146 * d * v, base + v * h, 0.28 - 0.17 * d * d - 0.085 * v + z);
        const b = at(0, -0.1),
          l = at(-0.166, 0.42),
          r = at(0.166, 0.42),
          tip = at(0, 1),
          m = at(0, 0.42, 0.105),
          fade = 0.72 + 0.23 * rise;
        for (const [j, corner] of [l, r].entries()) {
          tri(b, corner, tip, hex('0f381f'), 0.77, smoke);
          tri(m, corner, tip, j ? lichen : leaf, 0.53 * fade);
          tri(m, corner, b, j ? leaf : lime, 0.26 * fade);
          edges([b, corner, tip], leaf, j ? sage : lime, 0.031, 0.82 * fade);
          edges(
            [at(0, 0.14, 0.095), at((j ? 1 : -1) * 0.061, 0.42, 0.12), at(0, 0.79, 0.056)],
            lime,
            sage,
            0.017,
            0.88
          );
        }
        dotGlow(m, 0.52, lime, 0.22 + 0.29 * hit);
        dotGlow(tip, 0.165, lime, 0.49 + hit * 0.3);
        if (!lite) {
          for (let j = 0; j < 17; j++) {
            const n = i * 71 + j * 151,
              u = (rand(n + 8) + t * 0.048) % 1;
            const a = at((rand(n) - 0.5) * (0.4 + 0.24 * hit), u, 0.056 + 0.08 * rand(n + 1));
            fleck(
              a,
              axis([0.021 * d, 0.024 + 0.09 * hit, 0]),
              0.009 + 0.016 * rand(n + 6),
              leaf,
              lime,
              (0.4 + 0.5 * hit) * Math.sin(u * Math.PI)
            );
          }
          for (const v of [-1, 1])
            filament(
              (u) =>
                at(
                  v * (0.08 + 0.156 * Math.sin(Math.PI * u)) + 0.016 * Math.sin(t * 0.21 + u * 6),
                  0.22 + u * 0.72,
                  0.002
                ),
              11,
              0.018,
              jade,
              lime,
              0.31 + 0.62 * hit
            );
        }
      }
    }
    // 每侧三片错层棱甲，金色内缘在合甲时走亮，余量只控制接缝强度。
    function carapace() {
      if (!shot.hasPlate || (!plate.pre && !plate.on && (t < plate.at || t >= plate.end + 6))) return;
      const q = plate.prepare,
        exit = sm(plate.end, plate.end + 6, t),
        glint = plate.at >= shot.from ? flash9(t - plate.at, 4.25) : 0;
      const alpha = (0.22 + 0.41 * q + 0.37 * plate.on) * (1 - exit),
        open = 1 - q + 0.7 * exit;
      diagnostics.armor = { on: plate.on, glint, left: plate.left };
      for (const d of [-1, 1])
        for (let j = 0; j < 3; j++) {
          const width = 1 - j * 0.076,
            base = 1.79 - j * 0.295;
          const f = (x, y, z) =>
            P(
              d * (0.105 + (0.375 + 0.18 * j) * open + x * width),
              base + y - 0.028 * j + 0.06 * open * (1 - j) - exit * 0.24,
              0.519 - 0.08 * j + z + 0.103 * open
            );
          const a = f(0.005, -0.13, 0.091),
            b = f(0.33, 0.067, 0.102),
            c = f(0.89, 0.232, -0.226),
            e = f(0.82, -0.04, -0.155),
            g = f(0.49, -0.178, 0.045),
            w = f(0.211, -0.31, 0.089),
            m = f(0.428, -0.056, 0.161),
            fins = [a, b, c, e, g, w, a];
          for (let i = 0; i < 6; i++) {
            tri(fins[i], fins[i + 1], m, hex('03272f'), alpha * 0.69, smoke);
            tri(
              fins[i],
              fins[i + 1],
              m,
              i % 2 ? teal : water,
              alpha * [0.29, 0.34, 0.09, 0.15, 0.075, 0.18][i]
            );
          }
          // 外翼沿两肋转入背后，正前仍露出晶核和金缝。
          const tail = f(0.774, 0.128, -0.7),
            heel = f(0.693, -0.057, -0.744),
            back = f(0.297, -0.143, -0.922),
            wing = f(0.35, 0.075, -0.944);
          for (const [a1, b1, b2, a2] of [
            [c, e, heel, tail],
            [tail, heel, back, wing],
          ]) {
            quad(a1, b1, b2, a2, hex('042933'), alpha * 0.58, 9, smoke);
            quad(a1, b1, b2, a2, teal, alpha * 0.14);
            edges([a1, a2], teal, water, 0.024, alpha * 0.74);
            edges([b1, b2], teal, water, 0.018, alpha * 0.53);
          }
          edges([back, wing], teal, plate.on ? gold9 : water, 0.022, alpha * 0.73);
          edges(fins, teal, water, 0.027, 0.78 * alpha);
          edges([a, m, c], teal, foam, 0.017, 0.5 * alpha);
          if (plate.on) {
            edges([w, a, b], bronze, gold9, 0.039, 0.27 + 0.35 * plate.left + glint * 0.65);
            shard(
              f(0.42, -0.045, 0.176),
              D([d * 0.41, 1, 0]),
              D([d, -0.41, 0]),
              0.039,
              0.086,
              0.81,
              teal,
              gold9,
              0
            );
          }
          if (!lite) {
            dotGlow(m, 0.47, teal, 0.105 * alpha + 0.37 * glint);
            dotGlow(a, 0.19, gold9, glint * 0.68);
            if (glint > 0 || exit > 0)
              for (let i = 0; i < 8; i++) {
                const n = 21 * j + i * 719,
                  u = exit || 1 - glint;
                fleck(
                  f(0.16 + 0.84 * rand(n) + 0.35 * u, (rand(n + 37) - 0.46) * u, 0.12),
                  D([0.108 * d, 0.06 * (rand(n + 823) - 0.5), 0.07]),
                  0.019,
                  teal,
                  gold9,
                  exit ? alpha : glint
                );
              }
          }
        }
    }
    // 魔力流不指向施法者。反馈重叠时保留上一股的尾部，限制胸前亮度。
    function mouth() {
      if (!shot.hasMouth) return;
      const taps = shot.pulses,
        mouth = P(0, 1.528, 0.66),
        intensity = taps.reduce((v, h) => Math.max(v, cut(4, 8, h)), 0);
      diagnostics.pulses = taps.length;
      diagnostics.chest = mouth;
      for (const d of [-1, 1]) {
        const p = (v) =>
          P(
            d * (0.199 + 0.093 * Math.sin(v * Math.PI)),
            1.728 - v * 0.412,
            0.656 - 0.032 * Math.sin(v * Math.PI)
          );
        edges([p(0), p(0.5), p(1)], blue, azure, 0.032, 0.68 + 0.22 * intensity);
        dotGlow(p(0.5), 0.186, blue, 0.31);
        shard(p(0.5), UP, D([1, 0, 0]), 0.043, 0.089, 0.89, blue, ice, d);
      }
      if (!taps.length) return;
      for (const [index, age] of taps.entries()) {
        const run = sm(0.54, 6.96, age),
          rise = sm(-0.32, 1.82, age);
        const fade =
          cut(3.92, 7.37, age) *
          (index === taps.length - 1 ? 1 : 0.29) *
          (0.92 - 0.6 * run) *
          (shot.hasPlate ? 0.78 : 1);
        for (let j = 0; j < 3; j++) {
          const az = (TAU * j) / 3 - 0.48 + 0.43 * rise;
          const path = (u, off = 0) => {
            const k = run + (1 - run) * u,
              angle = az + 2.67 * k + off + 0.083 * age;
            const r = (1.81 - 0.29 * j) * (0.43 + 0.57 * rise) * (1 - k) ** 1.16;
            return P(
              r * Math.cos(angle),
              1.532 + 0.63 * r * Math.sin(angle),
              0.485 + 0.21 * Math.sin(k * 3.14) + 0.31 * r * Math.cos(az + 1.4)
            );
          };
          const offset = sm(0, 4.7, age),
            len = 0.46 + 0.54 * offset;
          filament((u) => path(u * len), 23, 0.099, blue, azure, fade);
          if (!lite) {
            filament((u) => path(u * len, 0.079), 21, 0.026, blue, ice, 0.69 * fade);
            filament((u) => path(u * len, -0.17), 21, 0.031, blue, azure, 0.69 * fade);
            for (let i = 0; i < 10; i++) dotGlow(path(i * 0.085), 0.41, blue, 0.047 * fade);
          }
          const tip = path(0.75 * len);
          dotGlow(tip, 0.38, blue, 0.39 * fade);
          for (let i = 0; i < (lite ? 6 : 27); i++) {
            const n = 71 * j + i * 259,
              u = (rand(n) + age * 0.157) % 1,
              h = (rand(n + 4) - 0.5) * 0.52;
            const p = path(u, h);
            fleck(
              p,
              sub(path(Math.min(u + 0.065, 1), h), p),
              0.009 + 0.028 * rand(n + 23),
              blue,
              ice,
              Math.sin(Math.PI * u) * fade
            );
            if (i % 6 === 1) shard(p, D([0.5, 1, 0]), D([1, -0.5, 0]), 0.041, 0.092, fade, blue, ice, n + age);
          }
        }
      }
      const focus = Math.max(...taps.map((h) => sm(1, 4.6, h) * cut(5, 8, h)));
      dotGlow(mouth, 0.65, blue, 0.37 * focus);
      dotGlow(mouth, 0.211, ice, 0.59 * focus);
      dotGlow(mouth, 1.15, azure, 0.7 * focus, 0.049);
    }
    mist();
    crown();
    carapace();
    mouth();
    return result();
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
      shot.hidden,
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
