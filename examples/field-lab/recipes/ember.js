// 使用同一源刻求分镜和画面；机位只改变观察点。
import { add, sub, mul, norm, cross, mix, clamp, sm, cut, hex, TAU, rand } from '../math.js';
import { loadShaders, program, buffer } from '../renderer.js';

export async function open(cv) {
  const sh = await loadShaders({
    screen: 'screen.vert',
    space: 'trail.vert',
    world: 'ember-scene.frag',
    air: 'ember-trail.frag',
    copy: 'ember-light.frag',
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

  // 只有裂界环击有前摇。两种抗性的前 8 刻是无特效的观察时间。
  const UP = [0, 1, 0],
    FAR = [0, -20, 0],
    O = [0, 0, 0];
  const polar = (p, r, a, h = 0) => add(p, [r * Math.cos(a), h, r * Math.sin(a)]),
    lift = (p, y) => add(p, [0, y, 0]);
  const views = ['战场斜视', '低位侧视', '玩家视点', '正上方', '近景细节', '远距观察'];
  const SKILLS = [
    {
      name: '裂界环击',
      id: 'B14  /  BOSS',
      fact: '起手定圈，满圈同时命中。金色碎光只交代击退方向。',
      views,
      scenarios: ['原地施法', '施法者被击退', '前景石柱', '中途撤销'],
      options: ['20 刻 · 7 格', '12 刻 · 4 格', '32 刻 · 10 格'],
    },
    {
      name: '龙心灼燃',
      id: 'B18  /  传奇抗性',
      fact: '生命跨线的瞬间，胸腔沿两翼根部燃亮。之后只保留护光。',
      views,
      scenarios: ['掠空 · 躯干平移', '停驻 · 近地', '前景石柱', '提前移除'],
      options: ['越过 60%', '同击跨过两条线', '分两次跨线'],
    },
    {
      name: '涅槃余烬',
      id: 'B20  /  传奇抗性',
      fact: '致死时触发一次。碎焰飞散后聚回胸前，地面残印独立熄灭。',
      views,
      scenarios: ['近处攻击者', '触发后移动', '前景石柱', '提前移除'],
      options: ['首次触发', '远处攻击者', '已消耗 · 再受击'],
    },
  ];
  const base = (t, r, owner, stand, phase, life, marks, props) => ({
    t,
    owner,
    stand,
    center: O,
    people: [stand],
    wall: r === 2,
    obstacle: [0, 0, 2.35],
    phase,
    life,
    marks,
    ...props,
  });
  function cleave(t, r, p) {
    const [wind, R] = [
        [20, 7],
        [12, 4],
        [32, 10],
      ][p],
      h = t - wind,
      cancel = r === 3 && t >= wind * 0.65,
      progress = clamp(t / wind, 0, 1);
    const owner = r === 1 ? [-2.75 * sm(0.25, 0.66, progress), 0, -1.33 * sm(0.25, 0.66, progress)] : O;
    const stand = polar(
      O,
      R * 0.74 + (cancel ? 0 : 1.85 * sm(0, 5, h)),
      0.88,
      cancel ? 0 : 0.38 * Math.sin(Math.PI * clamp(h / 6, 0, 1))
    );
    const marks = [
      [0, '定位'],
      [wind * 0.58, '蓄势'],
      [wind - 1, '合环'],
      [wind, '判定'],
      [wind + 1.6, '外扫'],
      [wind + 5, '退尘'],
      [wind + 8, '清场'],
    ];
    return base(
      t,
      r,
      owner,
      stand,
      cancel
        ? '中断 · 无冲击'
        : h < 0
          ? '预警 · 起手定点'
          : h < 1
            ? '全圈同时生效'
            : h < 4
              ? '碎光外扫'
              : h < 8
                ? '余尘熄灭'
                : '已消散',
      wind + 10,
      marks,
      {
        R,
        progress,
        wind,
        hit: cancel ? null : wind,
        cancel,
        people: [stand, polar(O, R + 1.4, 2.92)],
        readout:
          '半径 ' +
          R +
          ' 格　·　第 ' +
          wind +
          ' 刻结算一次。' +
          (r === 1
            ? '看施法者离开后原圈是否仍在原处。'
            : r === 3
              ? '撤销后不再补播爆破。'
              : '圈外参照物保持原位。'),
      }
    );
  }
  function heart(t, r, p) {
    const events = p === 2 ? [8, 38] : [8],
      cancel = r === 3 && t >= 14,
      hit = events.filter((x) => t >= x).at(-1) ?? null,
      age = hit === null ? -1 : t - hit;
    const core =
      r === 0
        ? [1.58 - 3.16 * sm(0, 39, t), 4.25 + 0.34 * Math.sin(t * 0.139), -0.35 + 0.5 * sm(0, 37, t)]
        : [0, r === 1 ? 2.42 : 3.45, 0];
    const expiry = events.at(-1) + 120,
      active = hit !== null && t < expiry && !cancel,
      marks = [
        [7, '未触发'],
        [8.4, '点燃'],
        [11, '翻卷'],
        [15, '收束'],
        [22, '护光'],
      ];
    if (p === 2) marks.push([38.5, '第二次']);
    marks.push([expiry, '结束']);
    const phase = cancel
      ? '已移除'
      : age < 0
        ? '观察 · 未触发'
        : !active
          ? '防护结束'
          : age < 1.5
            ? '跨线 · 龙心点燃'
            : age < 5
              ? '沿躯干翻卷'
              : age < 10
                ? '火缕散去'
                : '持续防护';
    return base(t, r, core, [3.1, 0, 6.2], phase, expiry + 3, marks, {
      center: core,
      core,
      R: 1.68,
      hit,
      cancel,
      active,
      events,
      expiry,
      obstacle: [-1.99, 0, 4.6],
      readout:
        SKILLS[1].options[p] +
        '　·　' +
        (p === 1 ? '同一击只亮一次。' : p === 2 ? '第 8、38 刻各触发一次。' : '第 8 刻触发。') +
        '减伤持续到第 ' +
        expiry +
        ' 刻，微光跟随躯干。',
    });
  }
  function ember(t, r, p) {
    const cancel = r === 3 && t >= 14,
      spent = p === 2,
      hit = spent ? null : 8,
      h = t - 8,
      triggered = !spent && h >= 0,
      active = triggered && h < 60 && !cancel;
    const owner = r === 1 ? [1.93 * sm(1, 15, h), 0, -0.45 * sm(1, 15, h)] : O,
      dist = p === 1 ? 7.35 : 3.46,
      pushed = triggered && dist <= 6;
    const stand = polar(O, dist + (pushed ? 1.65 * sm(0, 5, h) : 0), 2.49);
    const phase = cancel
      ? '已移除'
      : spent
        ? '已经消耗 · 不再触发'
        : h < 0
          ? '观察 · 未触发'
          : h < 2
            ? '抗死 · 碎焰迸开'
            : h < 8
              ? '金羽回聚'
              : h < 12
                ? '余焰入心'
                : h < 20
                  ? '残印逐簇熄灭'
                  : active
                    ? '暂时减伤'
                    : '已消耗 · 微烬';
    return base(
      t,
      r,
      owner,
      stand,
      phase,
      73,
      [
        [7, '触发前'],
        [8, '抗死'],
        [10.6, '展焰'],
        [14, '回聚'],
        [18, '入心'],
        [25, '退烬'],
        [30, '减伤'],
        [69, '消耗'],
      ],
      {
        R: 2.4,
        center: O,
        hit,
        spent,
        cancel,
        active,
        pushed,
        triggered,
        obstacle: [0.48, 0, 2.42],
        readout: spent
          ? '从已用过的状态开始，后续受击不重放。'
          : (p === 1 ? '攻击者在 6 格外，不触发推开。' : '只推开近处攻击者。') +
            ' 地印留在触发点，减伤至第 68 刻。',
      }
    );
  }
  const story = [cleave, heart, ember];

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

  const amb = hex('ff9c25'),
    sun = hex('ffdb75'),
    pale = hex('fff4ba'),
    red = hex('ff3411'),
    coal = hex('450f0a'),
    ruby = hex('ff540f'),
    iris = hex('a348ff'),
    lilac = hex('dd98ff'),
    white = hex('fff0ff'),
    plum = hex('5400b0');
  function cameraFor(s) {
    const k = state.skill,
      dragon = k === 1,
      focus = dragon ? [0, s.wall ? 3.45 : state.route === 1 ? 2.42 : 4.15, 0] : [0, k === 2 ? 1.17 : 0.45, 0],
      L = k === 0 ? Math.max(8, s.R * 2.22) : dragon ? 14.5 : 8.15;
    const hero = lift(s.stand, 1.62),
      point = dragon ? focus : [0, 1.05, 0];
    const setups = [
      [
        [L * (dragon ? -0.6 : 0.195), L * (k === 0 ? 0.7 : k === 1 ? 0.69 : 0.41), L * 0.85],
        focus,
        k === 0 ? 0.51 : dragon ? 0.427 : 0.422,
      ],
      [[dragon ? -0.8 : 0.25, k === 0 ? 1.8 : dragon ? 3.22 : 1.43, L * 0.84], point, dragon ? 0.396 : 0.428],
      [hero, k === 0 ? [0, 0.77, 0] : dragon ? point : [0, 1.46, 0], k === 2 ? 0.73 : 0.63],
      [[0, dragon ? 19.6 : k === 2 ? 7.5 : s.R * 2.26, 0], O, 0.515],
      [
        add(point, dragon ? [-4.4, -1.6, 7.4] : [1.1, 0.52, k === 0 ? 6.1 : 5.24]),
        k === 2 ? lift(point, 0.32) : point,
        dragon ? 0.47 : k === 2 ? 0.442 : 0.389,
      ],
      [[-0.23 * L, 1.06 * L, 1.83 * L], focus, 0.48],
    ];
    const [eye, aim, lens] = setups[state.view],
      fw = norm(sub(aim, eye)),
      rt = state.view === 3 ? [1, 0, 0] : norm(cross(fw, UP));
    return { eye, fw, rt, up: cross(rt, fw), lens, guard: +(state.view === 2) };
  }
  function localLight(s) {
    const h = s.hit === null ? -100 : s.t - s.hit,
      k = state.skill,
      hot = (a, b) => (h < 0 ? 0 : cut(a, b, h)),
      fire = k === 2;
    let glowAt = fire ? lift(s.owner, 1.04) : k === 0 ? lift(s.center, 0.86) : s.center;
    const gain =
      k === 0
        ? h < 0
          ? s.progress ** 2 * 0.36
          : 1.85 * hot(0.15, 4.4)
        : fire
          ? hot(1, 7) * 1.38 + 0.53 * hot(7, 12) * sm(3, 8, h) + 0.095 * s.active
          : s.active
            ? 0.52 + 2.45 * hot(0.85, 8.5)
            : 0;
    const veins =
      k === 0
        ? 0
        : fire
          ? 0.48 * hot(1, 4) +
            0.52 * sm(3, 8, h) * hot(8, 12) +
            (s.active ? 0.114 : s.spent || s.triggered ? 0.013 : 0)
          : s.active
            ? 0.144 + 0.6 * hot(1.5, 9)
            : 0;
    return {
      glowAt,
      glowColor: [hex('ff9324'), hex('a24dff'), hex('ff4e15')][k],
      gain,
      veins,
      reach: k === 1 ? 8.9 : k === 0 ? s.R : 4.15,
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
    const result = () => ({ additive, smoke, diagnostics, highest });
    if (shot.cancel || state.blank) return result();
    // 相机绕行时保持火焰根部和上升方向。俯视的火舌缩短，残光另铺在根部。
    function tongue(a, b, w, ink, alpha, seed) {
      if (alpha <= 0.005 || w < 0.002) return;
      const v = cross(sub(b, a), sub(camera.eye, a)),
        axis = mul(Math.hypot(...v) < 0.0001 ? camera.rt : norm(v), w);
      quad(sub(a, axis), sub(b, axis), add(b, axis), add(a, axis), ink, alpha, 13 + (seed % 157));
    }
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
    // 裂界：外缘从起手起固定；结算时每一段同时亮，后续只余顺势冲出的碎片。
    function ring() {
      const u = shot.progress,
        v = cut(0, 4, h),
        fade = cut(0, 8, h),
        pre = h < 0;
      if (!fade) return;
      const k = pre ? 0.65 + 0.32 * u : 1.14 * v,
        lin = R * (0.38 + 0.62 * (1 - (1 - u) ** 1.32));
      diagnostics.outer = R;
      diagnostics.contact = pre ? null : hit;
      diagnostics.guide = pre ? lin : null;
      arc(O, R, 0, TAU, 0.032, 0.082, amb, k);
      arc(O, R, 0, TAU, 0.036, 0.026, pale, k * 0.87, false);
      if (pre) {
        arc(O, lin, 0, TAU, 0.043, 0.051, sun, 0.48 + 0.36 * u);
        if (!lite) arc(O, lin - 0.102, 0, TAU, 0.04, 0.022, amb, 0.56 * u);
      }
      // 从细到粗的断锋，只占据边缘。各处留出石地。
      for (let j = 0; j < 12; j++) {
        const a = (j * TAU) / 12,
          b = TAU / 12,
          f = a + Math.PI / 12;
        arc(O, R - 0.16, a + 0.047, a + b - 0.047, 0.045, 0.039, amb, k * 0.81);
        const pt = (r, x) => polar(O, r, a + x, 0.042),
          q = 0.059 + 0.016 * (j % 2),
          p = pt(R - 0.525, 0);
        for (const sign of [-1, 1]) {
          const b = pt(R - 0.18, sign * q),
            c = pt(R - 0.07, 0),
            l = pt(R - 0.26, 0);
          silk(p, b, 0.034, 0.06, amb, sun, 0.66 * k, 0.9 * k, true);
          silk(b, c, 0.042, 0.021, amb, pale, 0.68 * k, 0.31 * k);
          quad(p, b, l, l, amb, 0.19 * k, 9);
        }
        dotGlow(pt(R - 0.23, 0), 0.36, amb, k * 0.64, 0.36, true);
        if (!lite) {
          const w = a + u * 1.7;
          if (pre) {
            for (let l = 0; l < 4; l++) {
              const r = lin - 0.055 * l;
              arc(O, r, w, w + 0.105 + l * 0.026, 0.046, 0.021, sun, (0.94 - 0.2 * l) * u, false);
            }
          }
          const open = sm(0.35, 1, u) * v;
          wake(O, R - 0.066, f, 0.027, 0.25 + 0.31 * open, amb, 0.4 * open, 0.295);
        }
      }
      if (pre) {
        for (let j = 0; j < (lite ? 16 : 90); j++) {
          let a = j * 2.399 + t * 0.026 + rand(6 + j) * 0.4,
            b = (u * 1.95 + rand(j + 412)) % 1;
          let p = polar(O, lin * (0.96 + 0.03 * rand(26 + j)), a, 0.067 + b * b * 0.76);
          fleck(p, [0.01, b * 0.078, 0.015], 0.023, amb, sun, Math.sin(b * Math.PI) * (0.41 + 0.54 * u));
        }
        return;
      }
      const flash = cut(0.08, 2.15, h),
        fan = cut(0.23, 4.2, h),
        out = 1 - (1 - clamp(h / 4, 0, 1)) ** 2;
      if (!lite) {
        dotGlow(lift(O, 0.048), R, amb, 0.49 * flash, R, true);
        dotGlow(lift(O, 0.053), R * 0.57, sun, 0.29 * flash, R * 0.57, true);
        streak(lift(O, 0.41), R * 0.88, amb, 0.72 * flash);
      }
      // 碎金由不同半径同时起步，避免形成飞行的圆墙。
      for (let j = 0; j < (lite ? 32 : 142); j++) {
        const id = 741 + j * 59,
          a = j * 2.39996 + 0.083 * rand(id),
          e = rand(id + 13),
          tall = rand(id + 22),
          r0 = 0.076 + 0.54 * e;
        const end = 0.74 + 0.246 * rand(id + 31),
          l = R * (r0 + (end - r0) * out),
          tip = R * (end - (1 - out) * 0.13 * e),
          z = 0.045 + 0.048 * rand(id + 155);
        const c = polar(O, l, a, z),
          d = polar(O, tip, a + 0.015 * e, z + 0.02);
        silk(
          c,
          d,
          0.003,
          (0.045 + 0.112 * tall) * (1 - out * 0.5),
          amb,
          j % 4 ? amb : pale,
          0.03 * fan,
          (0.27 + 0.68 * tall) * fan,
          !lite
        );
        if (!lite && j % 2 === 0) {
          const top = polar(O, tip + 0.025, a, z + (0.35 + 0.77 * tall) * (0.91 + out * 0.44));
          tongue(polar(O, tip - 0.52, a, z - 0.03), top, 0.22 + 0.43 * e, amb, fan * 0.89, id);
          dotGlow(d, 0.25 + 0.38 * tall, amb, fan * 0.44, 0.28, true);
        }
      }
      for (let j = 0; j < (lite ? 40 : 260); j++) {
        const n = 518 + j * 61,
          a = j * 2.399 + rand(n) * 0.3,
          life = 3 + 5 * rand(n + 4),
          q = h / life;
        if (q >= 1) continue;
        const width = 0.012 + 0.042 * rand(n + 3),
          rx = 0.04 + 0.66 * rand(n + 8),
          height = 0.25 + 1.47 * rand(n + 9) ** 2;
        const at = (x) =>
          polar(O, R * (rx + (0.98 - rx) * (1 - (1 - x) ** 2)), a, 0.076 + height * Math.sin(x * Math.PI));
        const head = at(q),
          back = at(Math.max(0, q - 0.042));
        if (j % 5 === 0 && !lite)
          shard(
            head,
            norm([Math.cos(a), 0.73, Math.sin(a)]),
            [-Math.sin(a), 0, Math.cos(a)],
            width * 1.4,
            width * 2.3,
            cut(0.2, 1, q),
            amb,
            sun,
            n + q * 6
          );
        else fleck(back, sub(head, back), width, amb, j % 3 ? sun : pale, cut(0.31, 0.99, q));
      }
    }
    // 龙心：亮心落在躯干侧面，气焰只从胸背与翼根上翻，地面不追加威胁圈。
    function ignition() {
      if (!shot.active || h < 0) return;
      const arcAge = cut(0.35, 7.8, h),
        fade = cut(2.8, 10, h),
        flash = cut(0.22, 2.65, h),
        open = sm(-0.28, 2.4, h);
      diagnostics.anchor = center;
      diagnostics.flare = fade;
      diagnostics.protected = true;
      for (const d of [-1, 1]) {
        const heart = add(center, [-0.36, 0.068, d * 0.864]);
        // 相交的四瓣心鳞；尖端朝向胸腔，余光留在鳞片接缝处。
        const face = (x, y, z = 0) => add(heart, [x, y, z * d]);
        const a = 0.43 + 0.4 * arcAge;
        for (let l = 0; l < 3; l++) {
          const q = l * 0.245,
            brightness = (0.95 - 0.19 * l) * a;
          for (const sign of [-1, 1]) {
            let p = face(0, -0.56 + q * 0.28, 0.024),
              k = face(sign * (0.43 + q), 0.02 + q * 0.19, 0.041),
              b = face(sign * (0.21 + q), 0.41 + 0.39 * q, 0.055);
            silk(p, k, 0.015, 0.068, iris, lilac, brightness * 0.48, brightness, true);
            silk(k, b, 0.058, 0.006, iris, white, brightness, 0.4 * brightness, true);
          }
        }
        dotGlow(heart, 0.89, iris, 0.22 + 0.24 * arcAge);
        streak(heart, 1.84 + 1.59 * open, lilac, flash * 0.53);
        shard(face(0, 0.037, 0.062), UP, [1, 0, 0], 0.14, 0.365, 0.54 + 0.44 * arcAge, iris, white, 1.4);
        if (!fade) continue;
        // 两侧肋线先外翻再离散。发光纹路允许从上方看到，翼展不作为半径。
        for (let j = 0; j < (lite ? 3 : 8); j++) {
          const sign = j % 2 ? 1 : -1,
            n = 112 + 63 * j,
            az = rand(n) * 0.39 + 1.7,
            run = 1.02 + rand(n + 27) * 1.37;
          const at = (u) => {
            const f = u * (0.36 + 0.64 * open);
            return face(
              sign * f * run - 0.22 + f * f * 0.41,
              -0.19 +
                0.27 * rand(n + 7) +
                f * f * az +
                0.25 * sm(1, 8, h) +
                Math.sin(f * 5 + 0.5 * h + n) * f * 0.17,
              0.055 + f * 0.42 + 0.52 * Math.sin(f * 3 + rand(n) * 0.3)
            );
          };
          filament(
            at,
            16,
            0.029 + 0.026 * rand(n + 17),
            iris,
            j % 3 ? lilac : white,
            fade * (0.19 + 0.41 * rand(n + 64))
          );
        }
        for (let j = 0; j < (lite ? 7 : 23); j++) {
          const n = 301 + j * 19,
            dx = rand(n) * 2 - 1,
            life = 5.1 + 4.9 * rand(n + 78),
            u = clamp(h / life, 0, 1);
          const b = face(
            dx * 1.22,
            -0.24 * Math.sin(n) + 0.55 * rand(n + 1) + 0.82 * u * u,
            0.042 + 0.21 * rand(n + 22)
          );
          const top = add(b, [
            -0.28 + 1.08 * dx * open,
            (0.92 + 2.17 * rand(n + 4)) * (0.63 + 0.37 * open),
            d * (0.49 + 0.74 * rand(n + 24)),
          ]);
          const q = cut(0.26, 0.99, u);
          if (!lite) {
            dotGlow(b, 0.89, plum, 0.175 * q, 1.1, false, 1, smoke);
            dotGlow(b, 0.97, iris, 0.068 * q);
          }
          tongue(b, top, 0.26 + 0.33 * rand(n + 8), j % 4 === 2 ? plum : iris, 0.51 * q, n);
        }
      }
      if (!fade) return;
      for (let j = 0; j < (lite ? 24 : 160); j++) {
        const n = 827 + j * 719,
          d = j % 2 ? 1 : -1,
          u = h / (5 + 5 * rand(n + 7));
        if (u >= 1) continue;
        const at = (x) =>
          add(center, [
            (rand(n) - 0.5) * (0.8 + 4.93 * x) + 0.75 * x * x,
            -0.24 + rand(n + 3) * 0.9 + (1.07 + 2.26 * rand(n + 5)) * x,
            d * (0.88 + (0.49 + 1.54 * rand(n + 22)) * Math.sin(x * 2.1)),
          ]);
        const p = at(u),
          a = cut(0.29, 1, u);
        if (j % 6 === 0)
          shard(
            p,
            norm([rand(n) - 0.4, 1, d * 0.3]),
            camera.rt,
            0.033,
            0.082 + 0.091 * rand(n + 9),
            a,
            iris,
            lilac,
            n + u * 6
          );
        else fleck(p, sub(at(u + 0.049), p), 0.009 + 0.044 * rand(n + 1), iris, j % 3 ? lilac : white, a);
      }
    }
    // 涅槃：身体是回聚目标，脚下残印固定在触发位置。
    function rebirth() {
      if (!shot.triggered && !shot.spent) return;
      const c = lift(owner, 1.17),
        chest = add(c, [0, 0, 0.317]),
        active = shot.active;
      diagnostics.anchor = c;
      diagnostics.spent = true;
      // 持续减伤和已用过是两个读数：两条细羽收拢之后，只留一粒微烬。
      for (const d of [-1, 1]) {
        let fn = (u) =>
          add(chest, [d * (0.055 + 0.52 * u), -0.14 + 0.12 * u + 0.37 * u * u, 0.1 * Math.sin(u * 3) + 0.14]);
        if (active) filament(fn, 9, 0.037, ruby, sun, 0.47);
      }
      dotGlow(chest, 0.29, ruby, active ? 0.42 : 0.22);
      shard(
        add(chest, [0, 0, 0.03]),
        UP,
        [1, 0, 0],
        0.051,
        active ? 0.141 : 0.095,
        active ? 0.68 : 0.49,
        ruby,
        sun,
        0.54
      );
      if (!active)
        for (const d of [-1, 1]) {
          const tip = add(chest, [0.24 * d, 0.036, 0.09]);
          silk(add(chest, [0, -0.19, 0.087]), tip, 0.024, 0.039, ruby, amb, 0.4, 0.51, true);
          dotGlow(tip, 0.094, ruby, 0.53);
        }
      if (shot.spent || h >= 20) return;
      const flash = cut(0.09, 2.57, h),
        rise = sm(0, 2.4, h),
        fly = cut(6, 12, h),
        fold = sm(2.7, 10, h),
        coalAge = cut(7.5, 20, h);
      diagnostics.ground = O;
      diagnostics.fold = fold;
      diagnostics.plume = fly;
      if (!lite) dotGlow(lift(O, 0.048), 1.95, ruby, 0.22 * coalAge, 1.33, true);
      for (let i = 0; i < (lite ? 10 : 33); i++) {
        const n = i * 75 + 32,
          a = 2.4 * i,
          life = 9.6 + 10.4 * rand(n + 22),
          e = cut(life * 0.33, life, h);
        const b = polar(O, 0.41 + 1.41 * rand(n), a, 0.023);
        if (e <= 0.003) continue;
        const y = 0.13 + (0.4 + 0.54 * rand(n + 5)) * (0.34 + 0.66 * e);
        dotGlow(b, 0.25 + 0.36 * rand(n + 31), ruby, e * 0.52, 0.27, true);
        tongue(b, add(b, [-0.23 * b[0], y, -0.19 * b[2]]), 0.085 + 0.25 * rand(n + 2), ruby, e * 0.78, n);
        if (!lite)
          fleck(
            lift(b, 0.025 + rand(n + 66) * 0.59 * (h / life)),
            [0.013, 0.084, 0],
            0.028,
            ruby,
            sun,
            e * 0.78
          );
      }
      if (!fly) return;
      // 两列弯曲的火羽沿同一条脊线脱开，再从翼尖向胸前依次收束。
      for (const d of [-1, 1]) {
        for (let j = 0; j < 7; j++) {
          const n = j / 6,
            tau = sm(2.55 + 0.27 * j, 8.3 + 0.42 * j, h),
            w = (0.31 + 0.69 * rise) * (1 - 0.93 * tau),
            amp = fly * cut(0.73, 1, tau);
          const path = (u) => {
            const x =
                0.04 +
                0.38 * u +
                w * (0.58 + u * (1.31 - 0.05 * n + 0.29 * Math.sin(n * 3.1)) + 0.21 * Math.sin(u * Math.PI)),
              y =
                -0.58 +
                0.6 * tau +
                0.22 * n +
                (0.09 + 1.64 * n) * u * u * w +
                0.54 * u * w -
                0.13 * Math.sin(u * 4.3 + n * 3.1) +
                0.78 * tau * u;
            return add(c, [d * x, y, -0.05 + tau * 0.52 - 0.43 * u * w + 0.15 * Math.sin(u * 3 + n * 2)]);
          };
          filament(path, 15, (0.054 + 0.025 * n) * (0.45 + 0.55 * w), ruby, j % 2 ? amb : sun, amp * 0.75);
          if (!lite)
            for (let i = 1; i < 7; i++) {
              const m = i / 7,
                b = path(m),
                W = (0.16 + 0.13 * w) * (1 - 0.46 * m);
              tongue(
                add(b, [0, -0.17, 0]),
                add(path(m + 0.136), [d * 0.13, 0.21 + W, 0]),
                W,
                ruby,
                amp * 0.67,
                177 + j * 7 + i
              );
            }
          dotGlow(path(0.5), 0.64, ruby, 0.15 * amp, 0.38);
          const q = path(0.89);
          shard(q, norm(sub(path(1), path(0.81))), camera.up, 0.047, 0.117 * w, amp, ruby, sun, j);
        }
      }
      for (let i = 0; i < (lite ? 20 : 148); i++) {
        const n = i * 63 + 499,
          a = 2.39996 * i,
          span = 0.78 + 1.55 * rand(n + 3),
          u = h / (8 + rand(n) * 4);
        if (u >= 1) continue;
        const at = (v) => {
          const back = sm(0.24, 0.96, v),
            q = span * (0.26 + 0.74 * sm(-0.08, 0.233, v)) * (1 - 0.93 * back),
            p = polar(
              mix(O, owner, back),
              q,
              a + v * 1.24,
              0.45 + 0.53 * rand(n + 33) + Math.sin(v * 2.87) * (0.39 + 1.67 * rand(n + 21))
            );
          return mix(p, chest, sm(0.62, 1, v));
        };
        const b = at(u),
          l = at(Math.max(0, u - 0.047));
        fleck(l, sub(b, l), 0.009 + 0.034 * rand(n + 72), ruby, i % 3 ? sun : amb, cut(0.74, 1, u));
      }
      if (!lite) {
        const light = flash + 0.86 * sm(3.3, 7.54, h) * cut(7.54, 11.8, h);
        dotGlow(chest, 0.82, red, 0.48 * light, 1.36);
        streak(chest, 1.34 + 0.77 * rise, sun, light * 0.71);
      }
    }
    [ring, ignition, rebirth][state.skill]();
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
      skill: [0, 2, 0.21][state.skill],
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
