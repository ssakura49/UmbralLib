// 使用同一源刻求分镜和画面；机位只改变观察点。
import { add, sub, mul, norm, cross, mix, clamp, sm, cut, hex, rand } from '../math.js';
import { loadShaders, program, buffer } from '../renderer.js';

export async function open(cv) {
  const sh = await loadShaders({
    screen: 'screen.vert',
    space: 'trail.vert',
    world: 'duel-scene.frag',
    air: 'burst-trail.frag',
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

  // 固定结算样本，按源刻重建。没有真实网络包，也不在客户端预测一次命中。
  const O = [0, 0, 0],
    UP = [0, 1, 0],
    FAR = [0, -20, 0];
  const lift = (p, y) => add(p, [0, y, 0]),
    polar = (p, r, a, h = 0) => add(p, [r * Math.cos(a), h, r * Math.sin(a)]);
  const views = ['正面斜视', '低位侧视', '近身玩家视点', '俯视', '局部细节', '远距观察', '绕行观察'];
  const scenarios = ['标准演示', '前景石柱', '第 9 刻清场', '第 9 刻才进入视野'];
  const SKILLS = [
    [
      '吸血',
      'TL 12  /  LIFESTEAL',
      '左侧青衣实际回血后，绯色血珠由右向左汇入胸口。远处只在两端亮起，不画跨场连线。',
      ['两次有效回复', '满血 · 无回复', '治疗取消', '远距命中', '只有青衣可见', '快速连续回复'],
    ],
    [
      '荆棘',
      'TL 12  /  THORNS',
      '右侧甲士挨打，紫刺从接触面弹开。左侧攻击者同步出现小刺，不表现飞行时间或击退。',
      ['正常反伤', '同一攻击者 · 第 4 / 5 刻', '反伤未生效', '远距反伤', '只有青衣可见'],
    ],
    [
      '腐蚀',
      'TL 16  /  CORROSION',
      '新增削甲时，黄绿裂口剥落碎片。三层后等量续时只冒酸泡，不再碎甲。',
      ['叠三层后等量续时', '卓越护盾拦截', '满层等量续时', '隔层完全抵消 · 假设', '第三层后获得护盾'],
    ],
    [
      '熔火',
      'TL 14  /  EMBER',
      '追加火伤生效时，甲面喷出一簇橙色熔星。只出现瞬间火舌，不暗示持续点燃。',
      ['两次火伤', '抗火 · 零火伤', '追加段被取消', '快速连续火伤', '远距命中'],
    ],
    [
      '再生',
      'TL 06  /  REGENERATION',
      '每次实际恢复后，薄荷色芽叶沿躯干两侧上行，浮出短促的十字微光。',
      ['每 20 刻回复', '满血 · 不触发', '低恢复名单', '首轮回满', '治疗取消'],
    ],
    [
      '叠加',
      '同场观察  /  MIX',
      '左侧吸血、熔火、腐蚀，右侧荆棘。多项同时结算时保留每项特征，降低总亮度。',
      ['双方同一击 · 两轮', '再生与吸血同刻', '只触发火伤与反伤', '全部未生效', '多段连击'],
    ],
  ].map(([name, id, fact, options]) => ({ name, id, fact, options, views, scenarios }));
  const spans = [12, 8, 12, 10, 14],
    names = ['吸血', '荆棘', '腐蚀', '熔火', '再生'];
  function sceneAt(k, t, r, p) {
    const solo = k === 4,
      far = ((k === 0 || k === 1) && p === 3) || (k === 3 && p === 4),
      hideRight = (k === 0 || k === 1) && p === 4;
    const width = far ? 3.21 : 0.95,
      owner = solo ? O : [-width, 0, 0],
      other = [width, 0, 0],
      yaw = solo ? 0.27 : 1.08;
    const cancel = (r === 2 && t >= 9) || (r === 3 && t < 9),
      from = r === 3 ? 9 : 0;
    const wall = r === 1,
      focus = solo ? O : k === 0 ? owner : other,
      obstacle = [focus[0] * 0.58, 0, 1.72];
    let ledger = [],
      life = 42,
      marks = [[5, '生效前']],
      note = '',
      times = [6, 26],
      last = -100;
    const push = (type, at, scale = 1, stack = 0, renew = false) =>
      ledger.push({ type, at, scale, stack, renew, age: t - at, span: renew ? 6 : spans[type] });
    if (k === 0 || k === 3) {
      const quick = p === (k === 0 ? 5 : 3);
      if (quick) times = [6, 8, 10, 12, 14, 26];
      if (p !== 1 && p !== 2) for (const at of times) push(k, at);
      note =
        p === 1 || p === 2
          ? '实际变化为零，不播特效。'
          : quick
            ? '两刻一段；只合并同类画面，不影响逐次结算。'
            : far
              ? '示例间距 6.42 格，只保留局部信号。'
              : '第 6、26 刻各有一次结算。';
    } else if (k === 1) {
      times = p === 1 ? [6, 10, 11, 26] : times;
      for (const at of times)
        if (at >= last + 5) {
          last = at;
          if (p !== 2) push(1, at);
        }
      note =
        p === 1
          ? '第 6 刻触发，第 10 刻仍在冷却，第 11 刻可再次触发。'
          : p === 2
            ? '反伤没有落地，不播紫刺。'
            : '按攻击者计冷却，双端同刻反馈。';
    } else if (k === 2) {
      times = [6, 18, 30, 42];
      life = 56;
      let n = p === 2 ? 3 : 0;
      for (const at of times) {
        if (p === 1 || p === 3 || (p === 4 && at >= 36)) continue;
        const old = n;
        n = Math.min(3, n + 1);
        push(2, at, 1, n, old === n);
      }
      if (p === 4) ledger = ledger.map((e) => ({ ...e, span: Math.min(e.span, 36 - e.at) }));
      note = [
        '每层 10%，示例四击：10% → 20% → 30% → 30%。',
        '正卓越盾阻止腐蚀。',
        '起始已满三层，后续只替换最早到期层。',
        '演示有效削甲为零时的空分支。',
        '第 36 刻获得护盾，清掉旧层和余效。',
      ][p];
    } else if (k === 4) {
      if (p !== 1 && p !== 4) for (const at of p === 3 ? [6] : times) push(4, at, p === 2 ? 0.57 : 1);
      note = [
        '第 6、26 刻均实际回血。',
        '生命已满，不触发。',
        '按 0.25% 的示例回复，仅留一组小叶。',
        '第一轮回满后，下一轮无效果。',
        '调用治疗但回复为零。',
      ][p];
    } else {
      if (p === 4) times = [6, 8, 10, 12, 14, 26];
      for (const at of times) {
        if (p === 3) continue;
        if (p === 1) {
          push(0, at);
          push(4, at);
          continue;
        }
        if (p !== 2) push(0, at);
        push(3, at);
        if (p !== 2) {
          const n = times.indexOf(at) + 1;
          push(2, at, 1, Math.min(n, 3), n > 3);
        }
        if (at >= last + 5) {
          push(1, at);
          last = at;
        }
      }
      note = '只回放列明的结算信号。追加段不会再触发一轮吸血或反伤。';
    }
    // 近距多击只在相隔四刻后再开同类主脉冲；不把残影当作新的技能触发。
    const play = [],
      recent = [-99, -99, -99, -99, -99];
    for (const e of ledger) {
      if (e.at < from || e.at > t || cancel) continue;
      if (e.at - recent[e.type] < 4) continue;
      recent[e.type] = e.at;
      if (e.age < e.span) play.push({ ...e, seed: 13 * e.at + 97 * e.type });
    }
    const events = play.map((e) => ({
      ...e,
      scale: (e.scale * (k === 5 ? 0.68 : 1)) / Math.sqrt(play.filter((a) => a.type === e.type).length),
    }));
    const phase = cancel
      ? t < from
        ? '尚未进入视野'
        : '已清场'
      : events.length
        ? [
            ...new Set(
              events
                .filter((e, i) => !events.slice(i + 1).some((b) => b.type === e.type))
                .map((e) => (e.renew ? '等量续时' : e.type === 2 ? '腐蚀 · ' + e.stack + ' 层' : names[e.type]))
            ),
          ].join(' / ')
        : t < 6
          ? '等待结算'
          : !ledger.length
            ? '无有效变化'
            : t >= times.at(-1)
              ? '已消散'
              : '两次结算之间';
    if (k === 2) marks.push([8, '首击'], [20, '第二击'], [32, '第三击'], [44, '第四击']);
    else if (k === 1 && p === 1) marks.push([7, '触发'], [10, '冷却中'], [11, '可反伤'], [13, '第二轮']);
    else marks.push([6, '结算'], [8, '起势'], [k === 1 ? 10 : 11, '细节'], [15, '余光'], [29, '第二轮']);
    marks.push([life, '结束']);
    return {
      k,
      t,
      life,
      owner,
      other,
      focus,
      yaw,
      hidden: false,
      people: solo || hideRight ? [] : [other],
      marks,
      phase,
      readout: note,
      wall,
      obstacle,
      fall: 0,
      cancel,
      center: O,
      events,
      far,
      hideRight,
      solo,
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
  const [
    wine,
    rose,
    pearl,
    thorn,
    thornEdge,
    thornDark,
    acid,
    lemon,
    oxide,
    fire,
    amber,
    brass,
    jade,
    leaf,
    dew,
  ] = [
    'bd002d',
    'ff174f',
    'ff96a9',
    'a348f8',
    'f3b7ff',
    '340d58',
    '93df13',
    'e8ff6c',
    '35451b',
    'fd3813',
    'ff9412',
    'ffe9a1',
    '0eb873',
    '71ffa8',
    'edffcf',
  ].map(hex);
  function cameraFor(s) {
    const wide = s.far,
      aim = [0, 1.02, 0],
      focus = lift(s.focus, 1.15);
    const opts = [
      [[0.12, 1.76, wide ? 7.98 : 3.94], aim, wide ? 0.35 : 0.341],
      [[wide ? 5.1 : 2.29, 0.98, wide ? 6.9 : 3.69], aim, wide ? 0.38 : 0.364],
      [[0, 1.62, wide ? 4.7 : 1.94], aim, 0.673],
      [[0, wide ? 9.2 : 5.3, 1.54], aim, wide ? 0.325 : 0.357],
      [add(focus, [s.k === 0 ? 0.41 : -0.41, 0.18, 2.41]), focus, 0.385],
      [[-2.9, 3.9, 12.5], aim, 0.369],
      [polar(O, wide ? 9 : 5.1, 1.7 - s.t * 0.085, 2.31), aim, 0.36],
    ];
    const [eye, to, lens] = opts[state.view],
      fw = norm(sub(to, eye)),
      rt = norm(cross(fw, UP));
    return { eye, fw, rt, up: cross(rt, fw), lens, guard: +(state.view === 2) };
  }
  function anchors(s) {
    return [add(s.owner, s.solo ? [0, 1.11, 0.25] : [0.26, 1.09, 0.165]), add(s.other, [-0.19, 1.078, 0.243])];
  }
  function localLight(s) {
    const [a, b] = anchors(s);
    let gain = 0,
      glowAt = a,
      glowColor = rose,
      veins = 0,
      reach = 1.25;
    // 同一击只预算一个反射光，避免四重受光叠白。次要端只留几何。
    for (const e of s.events) {
      let { type: i, age: u, scale: m } = e;
      const v =
        m *
        [0.73, 0.57, 0.48, 1.24, 0.52][i] *
        (e.renew ? 0.18 : 1) *
        (i === 0
          ? sm(3, 7, u) * cut(7, 12, u)
          : i === 4
            ? sm(0, 4, u) * cut(4, 14, u)
            : cut(0.55, i === 1 ? 5 : 7, u));
      if (v > gain) {
        gain = v;
        glowColor = [rose, thorn, acid, amber, jade][i];
        glowAt = i === 0 || i === 4 || s.hideRight ? a : b;
        veins = 0;
      }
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
    const [a, b] = anchors(shot);
    // 收束的血珠只表示这次已经回复。远距、隐去对手时改为近身汇入。
    function siphon({ age: u, scale: m, seed: n }) {
      const local = shot.far || shot.hideRight,
        c = add(a, [0.025, 0, 0.075]);
      const hot = sm(3.5, 7, u) * cut(7, 12, u) * m;
      if (!shot.hideRight) {
        dotGlow(b, 0.36, rose, 0.58 * m * cut(0, 4, u));
        for (let j = 0; j < (lite ? 3 : 7); j++) {
          const d = j * 2.4,
            z = n + j,
            pos = add(b, [-0.028 * u, 0.064 * u * Math.sin(d), 0.05 + 0.023 * u]);
          fleck(pos, [-0.09, 0.08 * Math.sin(d), 0.031], 0.021, rose, pearl, m * cut(0.1, 4, u));
        }
      }
      for (let j = 0; j < (lite ? 2 : 3); j++) {
        const start = local ? add(c, [0.52 - 0.12 * j, [-0.26, 0.45, 0.08][j], 0.04 + 0.1 * j]) : b;
        const f = (x) => {
          const w = Math.sin(Math.PI * x),
            z = j * 0.14 + 0.05;
          return add(mix(start, c, x), [
            0.043 * w * Math.sin(4 * x + j),
            w * ([-0.39, 0.34, -0.11][j] + 0.041 * Math.sin(6 * x + j + n)),
            w * (0.27 + z) + 0.046 * Math.sin(6 * x) * w,
          ]);
        };
        let t0 = clamp((u - j * 0.77) / 6.55, 0, 1),
          head = 1 - (1 - t0) ** 1.38,
          lo = sm(2.7 + j * 0.77, 8.0 + j * 0.77, u) * 0.99;
        const v = m * (j === 0 ? 1 : 0.81) * cut(6.35 + j * 0.77, 8.1 + j * 0.77, u);
        if (t0 <= 0 || v < 0.01) continue;
        const tail = Math.min(head, Math.max(lo, head - 0.56));
        for (let i = 0; i < 14; i++) {
          const t = i / 14,
            q = (i + 1) / 14,
            A = f(tail + (head - tail) * t),
            B = f(tail + (head - tail) * q);
          silk(A, B, 0.042 * t, 0.042 * q, wine, rose, t * v * 1.12, q * v * 1.12, true);
          if (!lite) silk(A, B, 0.013 * t, 0.013 * q, rose, pearl, t * t * v * 0.83, q * q * v * 0.83);
        }
        const tip = f(head);
        dotGlow(tip, 0.143, rose, v);
        dotGlow(tip, 0.05, pearl, v);
        if (!lite)
          for (let i = 0; i < 6; i++) {
            let z = n + 17 * i + j * 137,
              h = Math.max(0, head - rand(z) * 0.62);
            if (h < lo) continue;
            let q = add(f(h), [0, (rand(z + 1) - 0.5) * 0.18, 0.05 * (rand(z + 3) - 0.4)]);
            dotGlow(q, 0.019 + 0.027 * rand(z + 2), pearl, v * 0.91);
          }
      }
      dotGlow(c, 0.45, rose, 0.79 * hot);
      dotGlow(c, 0.119, pearl, hot);
      for (let j = 0; j < (lite ? 4 : 9); j++) {
        let d = j * 2.4 + n,
          rad = 0.037 + 0.39 * cut(3, 9, u),
          p = add(c, [rad * Math.cos(d), rad * Math.sin(d), 0.086]);
        fleck(p, [0.067 * -Math.cos(d), 0.067 * -Math.sin(d), 0], 0.016, rose, pearl, hot);
      }
    }
    // 荆棘在甲面弹出成对折棱。反伤端更小，两个位置从第一刻就同时亮起。
    function briar({ age: u, scale: m, seed: n }) {
      const multi = shot.k === 5;
      for (let side of [0, 1]) {
        if (side && shot.hideRight) continue;
        const root = side ? lift(b, multi ? 0.31 : 0.08) : lift(a, multi ? 0.39 : 0.08),
          d = side ? -1 : 1;
        const power = m * (side ? 0.92 : 0.74),
          bright = power * cut(0.5, 5, u);
        dotGlow(root, 0.47, thorn, 0.67 * bright);
        dotGlow(root, 0.119, thornEdge, 0.73 * bright);
        for (let j = 0; j < (side ? (lite ? 4 : 7) : lite ? 3 : 5); j++) {
          const z = n + j * 19 + 21 * side,
            angle = [1.19, -1.04, 0.23, 1.94, -1.82, -0.48, 0.77][j] + 0.22 * (rand(z) - 0.5),
            l = (side ? 0.62 : 0.39) * (j < 3 ? 1 : 0.69) * (0.87 + 0.21 * rand(z + 1)) * (multi ? 0.79 : 1);
          const dir = norm([d * Math.cos(angle), Math.sin(angle), 0.38 + 0.42 * rand(z + 2)]),
            tangent = norm([-d * Math.sin(angle), Math.cos(angle), 0]);
          const life = u - 0.86 * rand(z + 4),
            v = power * cut(1.7, 6.95, life),
            front = 0.07 + 0.91 * sm(-0.1, 1.9, life) + 0.22 * sm(1.9, 7, life),
            base = 0.025 + 0.95 * sm(1.35, 6.75, life);
          if (life < 0 || v < 0.005) continue;
          const F = (q) => add(add(root, mul(dir, q * l)), mul(tangent, (j % 2 ? 1 : -1) * q * q * 0.091)),
            foot = F(base),
            tip = F(front),
            mid = F(base + (front - base) * 0.28),
            h = mul(tangent, (side ? 0.055 : 0.038) * sm(0, 0.7, life) * cut(2, 6, life)),
            L = add(mid, h),
            R = sub(mid, h);
          tri(foot, L, tip, thornDark, 0.87 * v, smoke);
          tri(foot, R, tip, thorn, 0.56 * v);
          tri(foot, L, tip, thorn, 0.21 * v);
          silk(foot, tip, 0.043, 0.003, thorn, thornEdge, 0.99 * v, 0.77 * v, !lite);
          silk(L, tip, 0.018, 0.004, thorn, thornEdge, 0.98 * v, 0.66 * v, true);
          silk(foot, L, 0.008, 0.017, thorn, thornEdge, 0.35 * v, 0.98 * v);
          silk(R, tip, 0.018, 0.003, thorn, orchid, 0.89 * v, 0.54 * v);
          if (!lite) {
            dotGlow(tip, 0.073, thornEdge, v * 0.54);
            let start = F(0.3 * front + 0.7 * base);
            silk(
              start,
              add(start, add(mul(dir, l * 0.12), mul(tangent, -0.081))),
              0.026,
              0.002,
              thorn,
              thornEdge,
              0.9 * v,
              0.36 * v,
              true
            );
            fleck(F(front + 0.16), mul(dir, 0.069), 0.018, thorn, thornEdge, v * sm(1, 3, u));
          }
        }
      }
    }
    // 腐蚀只在削甲确实加深时碎裂。等量替换仅保留短促的酸泡。
    function erode({ age: u, scale: m, seed: n, stack, renew }) {
      const p = add(b, [0.056, shot.k === 5 ? -0.19 : 0, 0.051]),
        gain = m * (0.57 + 0.06 * stack),
        fx = gain * cut(2, 10, u);
      if (!renew) {
        dotGlow(p, 0.51, acid, fx * 0.58);
        dotGlow(p, 0.21, lemon, fx * 0.37);
        const slits = [
          [
            [0.148, 0.256],
            [-0.08, 0.076],
            [0.017, 0.015],
            [-0.136, -0.26],
          ],
          [
            [0.009, 0.141],
            [0.167, 0.08],
            [0.18, 0.024],
            [0.304, -0.049],
          ],
          [
            [-0.05, -0.097],
            [0.065, -0.162],
            [0.057, -0.273],
          ],
        ];
        for (let j = 0; j < stack; j++) {
          const line = slits[j].map(([x, y]) => add(p, [x, y, 0.036 + x * 0.71]));
          edges(line, acid, lemon, 0.031, fx);
          if (!lite) edges(line, oxide, acid, 0.095, fx * 0.18);
        }
        for (let j = 0; j < (lite ? 3 : 5 + stack); j++) {
          const z = n + j * 41,
            q = clamp((u - 1.54 * rand(z)) / 10.1, 0, 1),
            v = gain * sm(0, 0.13, q) * cut(0.33, 1, q);
          if (v < 0.01) continue;
          const dir = rand(z + 4) * 2 - 1,
            pt = add(p, [
              dir * (0.09 + 0.48 * q),
              0.26 * (rand(z + 2) - 0.5) + (0.18 + rand(z + 9) * 1.09) * q - 1.52 * q * q,
              0.11 + 0.38 * q,
            ]);
          const w = (0.029 + 0.044 * rand(z + 7)) * (1 - q * 0.45),
            x = mul([Math.cos(q * 5 + j), Math.sin(q * 5 + j), 0.24], w),
            y = mul([-Math.sin(q * 5 + j), Math.cos(q * 5 + j), 0.5], w * 1.27);
          const A = sub(pt, x),
            B = add(pt, y),
            C = add(pt, x),
            D = sub(sub(pt, y), mul(x, 0.52));
          quad(A, B, C, D, oxide, 0.92 * v, 9, smoke);
          tri(A, B, C, acid, 0.49 * v);
          edges([A, B, C, D], acid, lemon, 0.022, v);
          if (!lite) {
            dotGlow(pt, 0.167, acid, 0.21 * v);
            fleck(pt, [0, 0.07, 0.007], 0.014, acid, lemon, v * 0.58);
          }
        }
      }
      const fade = m * cut(1, renew ? 6 : 11, u) * (renew ? 1.05 : 1);
      for (let j = 0; j < (lite ? 3 : renew ? 6 : 13); j++) {
        const z = n + 73 * j,
          d = rand(z + 1) * 6.28,
          r = (renew ? 0.167 : 0.19) + 0.012 * u;
        const q = add(p, [
          Math.cos(d) * r,
          0.089 * Math.sin(d) + u * (0.016 + rand(z + 2) * 0.039),
          0.11 + r * Math.sin(d),
        ]);
        const w = (renew ? 0.033 : 0.018) + 0.022 * rand(z + 3);
        dotGlow(q, w * 3.5, acid, 0.42 * fade);
        dotGlow(q, w, lemon, fade * 1.09);
        if (!lite && j % 3 === 0) wisp(q, [0.025, 0.12, 0.039], 0.062, acid, 0.28 * fade, z, oxide);
      }
    }
    // 熔星有独立抛物线和空中熄灭点，后段不向命中点拉回。
    function molten({ age: u, scale: m, seed: n }) {
      const p = add(b, [-0.094, shot.k === 5 ? 0.04 : 0, 0.06]),
        flash = m * cut(0.3, 3.65, u),
        f = m * cut(1.1, 5.7, u);
      dotGlow(p, 0.64, fire, 0.88 * flash);
      dotGlow(p, 0.305, amber, flash);
      dotGlow(p, 0.129, brass, flash);
      for (let j = 0; j < (lite ? 2 : 5); j++) {
        let z = n + j * 17,
          d = rand(z + 4),
          root = add(p, [0.11 * (d - 0.5) - u * 0.021, 0.027 * u, (rand(z) - 0.36) * 0.18]);
        wisp(
          root,
          [-0.16 - 0.31 * d, 0.061 + 0.48 * rand(z + 2), 0.185],
          0.12 + 0.09 * rand(z + 3),
          j % 2 ? fire : amber,
          0.61 * f,
          z,
          coal
        );
      }
      for (let j = 0; j < (lite ? 8 : 25); j++) {
        const z = n + j * 53,
          d = rand(z + 1) * 3.5 - 1.27,
          dx = -Math.cos(d) * (0.41 + 0.46 * rand(z + 3)),
          dy = Math.sin(d) * 0.59 + 0.34,
          len = 4.7 + rand(z + 6) * 5.22,
          v = clamp((u - 0.77 * rand(z)) / len, 0, 1),
          g = m * cut(0.31, 1, v) * sm(-1.025, -0.93, dy * v - 0.74 * v * v);
        const F = (x) =>
          add(p, [
            dx * (x * 1.37 - x * x * 0.37),
            Math.max(-1.025, dy * x - 0.74 * x * x),
            (0.17 + rand(z + 5) * 0.57) * x,
          ]);
        if (v <= 0 || v >= 1) continue;
        const tip = F(v),
          foot = F(Math.max(0, v - 0.22 * (1 - v)));
        const w = 0.017 + 0.025 * rand(z + 7);
        silk(foot, tip, w * 0.06, w, fire, amber, 0.04, g, true);
        dotGlow(tip, 3.71 * w, fire, 0.5 * g);
        dotGlow(tip, 1.44 * w, j % 3 ? brass : amber, g * 1.23);
      }
    }
    // 再生以嫩叶和小十字上行；没有脚下常驻层。低恢复样本减少数量而非缩放实际治疗量。
    function sprout({ age: u, scale: m, seed: n }) {
      const strength = m * cut(5, 14, u),
        weak = m < 0.6;
      dotGlow(a, 0.6, jade, 0.29 * strength * sm(0, 3, u));
      for (let side of [-1, 1]) {
        if (weak && side === 1) continue;
        const base = add(owner, [0, shot.k === 5 ? 0.99 : 0.63, 0]);
        const f = (x) => {
          const d = side * (0.6 + 0.18 * Math.sin(4 * x)) - 0.17 - 0.75 * x;
          return add(base, [
            Math.sin(d) * (0.4 + 0.33 * x) + 0.19 * side,
            1.02 * x,
            0.39 + 0.13 * Math.cos(d) - 0.28 * x,
          ]);
        };
        let v = clamp((u - (side + 1) * 0.862) / 11, 0, 1),
          lo = Math.max(0, v - 0.51),
          z = n + side,
          tip = f(v),
          amp = strength * sm(0, 0.23, v);
        if (v > 0) {
          filament((q) => f(lo + (v - lo) * q), 12, 0.019, jade, leaf, amp * 0.78);
          dotGlow(tip, 0.19, jade, amp * 0.46);
        }
        for (let j = 0; j < (lite ? 1 : 3); j++) {
          const q = clamp((u - (side + 1) * 0.63 - j * 1.41) / 9.5, 0, 1),
            g = m * sm(0, 0.24, q) * cut(0.31, 1, q);
          if (g < 0.005) continue;
          const pt = add(f(q), [side * (j * 0.089 - 0.069), -0.135 * j, 0.062 * j]),
            vec = norm([side * (j % 2 ? -0.74 : 0.66), 0.87, 0.12]),
            crossVec = norm(cross(vec, sub(camera.eye, pt)));
          const len = (0.148 - 0.022 * j) * (0.71 + 0.32 * Math.sin(Math.PI * q)),
            w = 0.35 * len,
            T = add(pt, mul(vec, len)),
            B = sub(pt, mul(vec, len));
          // 弯曲叶脉、非对称叶缘，让嫩叶区别于荆棘的直折刃。
          const rib = (r) => add(mix(B, T, r), mul(crossVec, side * w * 0.57 * Math.sin(Math.PI * r)));
          const rim = (r, d) =>
            add(rib(r), mul(crossVec, d * w * Math.pow(Math.sin(Math.PI * r), 0.81) * (1.39 - r * 0.69)));
          for (let i = 0; i < 6; i++) {
            const k = i / 6,
              h = (i + 1) / 6;
            for (let sign of [-1, 1]) {
              const x = rim(k, sign),
                y = rim(h, sign);
              quad(rib(k), x, y, rib(h), sign === side ? leaf : jade, (sign === side ? 0.44 : 0.79) * g, 9);
              silk(x, y, 0.008, 0.008, jade, leaf, 0.68 * g, 0.71 * g, false);
            }
            silk(rib(k), rib(h), 0.014 * (1 - k), 0.014 * (1 - h), jade, dew, 0.79 * g, 0.75 * g, !lite);
          }
          dotGlow(pt, 0.14, jade, 0.25 * g);
        }
      }
      for (let j = 0; j < (lite || weak ? 1 : 4); j++) {
        const x = clamp((u - j * 1.71) / 8.34, 0, 1),
          amp = m * sm(0, 0.2, x) * cut(0.44, 1, x),
          q = add(owner, [
            [0.205, -0.34, 0.52, -0.109][j],
            0.87 + x * 0.69 + 0.13 * j,
            0.39 + 0.11 * Math.sin(n + j + x),
          ]);
        const w = (j === 0 ? 0.082 : 0.048) * (0.7 + 0.3 * Math.sin(x * 3.14));
        if (amp < 0.009) continue;
        dotGlow(q, 0.19, jade, 0.56 * amp);
        for (let i = 0; i < 2; i++) {
          const d = mul(i ? camera.rt : camera.up, w),
            h = mul(i ? camera.up : camera.rt, w * 0.27);
          quad(
            sub(sub(q, d), h),
            add(sub(q, d), h),
            add(add(q, d), h),
            sub(add(q, d), h),
            i ? leaf : dew,
            amp * 0.96,
            9
          );
        }
      }
      if (!lite)
        for (let j = 0; j < 12; j++) {
          const z = n + j * 37,
            x = clamp((u - 3 * rand(z)) / 10, 0, 1),
            q = polar(owner, 0.48 + 0.14 * x, rand(z + 16) * 3.14, 0.63 + x * (0.5 + 0.86 * rand(z + 3)));
          fleck(q, [0.004, 0.066, 0.009], 0.014, jade, leaf, Math.sin(x * Math.PI) * m);
        }
    }
    for (const e of shot.events) [siphon, briar, erode, molten, sprout][e.type](e);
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
      vanish: 0,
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
