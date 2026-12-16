// 使用同一源刻求分镜和画面；机位只改变观察点。
import { add, sub, mul, norm, cross, mix, clamp, sm, cut, hex, TAU, rand } from '../math.js';
import { loadShaders, program, buffer } from '../renderer.js';

export async function open(cv) {
  const sh = await loadShaders({
    screen: 'screen.vert',
    space: 'trail.vert',
    world: 'dragon-scene.frag',
    air: 'dragon-trail.frag',
    copy: 'dragon-light.frag',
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

  // 时钟只使用源刻。可重复求任意帧，不靠上一次播放留下的粒子或目标名单。
  const O = [0, 0, 0],
    UP = [0, 1, 0],
    FAR = [0, -100, 0],
    lift = (p, y) => add(p, [0, y, 0]),
    polar = (p, r, a, y = 0) => add(p, [Math.cos(a) * r, y, Math.sin(a) * r]);
  const views = [
    '斜上方 · 施法全程',
    '近景 · 目标 5 格',
    '第一人称 · 主目标',
    '正上方 · 完整边界',
    '龙首 · 施法动作',
    '远景 · 距中心 20 格',
    '墙前 · 遮挡',
    '侧面 · 高低差',
  ];
  const scenarios = ['原位施放', '移动转身 · 同轨迹', '石柱遮挡', '最后一刻出界', '近邻与台阶', '预备中断'];
  const SKILLS = [
    {
      name: '巨龙威仪',
      id: 'B10  /  传奇动作',
      views,
      scenarios: [...scenarios, '远离与提前解除', '失去通视', '同源刷新'],
      options: ['通常目标', '同源免疫', '创造或旁观', '去除目标侧光效'],
      fact: '地圈随龙移动，标示 24 格水平范围。第 35 刻按空间距离和通视重判。暗角只给实际中招的本人。',
    },
    {
      name: '翼压风暴',
      id: 'B15  /  BOSS 常规',
      views,
      scenarios: [...scenarios, '侧边界内外', '高差临界'],
      options: ['通常目标', '受击未成功', '创造或旁观', '仅看边界与风向'],
      fact: '起手龙头投影锁定 120° 扇区，半径 12 格。第 18 刻全扇同判，高差和通视另计，向外的风流是余波。',
    },
  ];
  const launch = [0, 3.86, -3.8],
    root = [0, 0, -3.8],
    forward = [0, 0, 1];
  function move(t, route) {
    const a = route === 1 ? sm(1, 19, t) : 0,
      b = route === 1 ? sm(19, 35, t) : 0;
    const yaw = -1.24 * a + 1.54 * b;
    return { yaw, owner: [-4.2 * a + 1.1 * b, 3.3 + 0.48 * a - 0.39 * b, -6.9 + 2.65 * a + 1.2 * b] };
  }
  // 石柱主体用于本地通视对照，真实游戏的碰撞判定仍由服务端负责。
  function occluded(a, b, c) {
    let lo = 0,
      hi = 1;
    for (let i = 0; i < 3; i++) {
      const s = c[i] + (i === 1 ? 0 : -0.49),
        e = c[i] + (i === 1 ? 5.85 : 0.49),
        d = b[i] - a[i];
      if (Math.abs(d) < 1e-8) {
        if (a[i] < s || a[i] > e) return false;
        continue;
      }
      lo = Math.max(lo, Math.min((s - a[i]) / d, (e - a[i]) / d));
      hi = Math.min(hi, Math.max((s - a[i]) / d, (e - a[i]) / d));
    }
    return lo < hi;
  }
  function inFan(p) {
    const [x, y, z] = sub(lift(p, 0.92), launch),
      r = Math.hypot(x, z);
    return r > 1e-6 && r * r <= 144 + 1e-8 && Math.abs(y) <= 12 && z + 1e-8 >= r * 0.5;
  }
  function place(k, t, route) {
    let a = [0, 0, 4.45],
      group = [a];
    if (route === 3)
      group = [[0, 0, (k ? 8.2 : 17.02) + clamp(t - (k ? 17 : 34), -7, 5) * 0.29 + (k ? -0.11 : -0.17)]];
    if (route === 4) group = [a, [1.57, 0, 4.12], [-4.32, 2.77, 2.33], [4.82, 0, 3.75]];
    if (route === 2) group = [a, [3.4, 0, 3.1]];
    if (!k && route === 6) group = [[0, 0, 4.45 + Math.min(20, Math.max(0, t - 42) * 0.38)]];
    if (!k && route === 7) group = [[2.6 * cut(41, 50, t), 0, 4.45]];
    if (k && route === 6)
      group = [
        a,
        polar(root, 10, Math.PI / 6 + 0.047),
        polar(root, 10, Math.PI / 6 - 0.066),
        polar(root, 12.44, Math.PI * 0.62),
      ];
    if (k && route === 7) group = [a, [-2.1, 14.89, 3.2], [2.1, 15.04, 3.2]];
    return group;
  }
  function timeline(k, t, route = 0, preset = 0) {
    const hit = k ? 18 : 35,
      h = t - hit,
      life = k ? 32 : route === 8 ? 226 : 162,
      cancel = route === 5 && t >= hit - 4;
    const { owner, yaw } = move(t, route),
      feet = lift(owner, -1.3),
      center = k ? root : [owner[0], 0, owner[2]],
      sky = feet[1] + 4.6 + 6;
    const focus = sm(hit - 11, hit - 0.7, t) * cut(hit - 0.7, hit + 2.6, t),
      snap = sm(hit - 0.8, hit + 1.7, t) * cut(hit + 1.7, hit + 8, t);
    const nod = cancel ? 0 : 0.68 * focus - 0.62 * snap,
      wing = 0.18 * Math.sin(t * 0.26) + (cancel ? 0 : (k ? 1.48 : 0.61) * focus - (k ? 2.8 : 0.86) * snap);
    const head = add(owner, [3.1 * Math.sin(yaw), 0.56 + nod, 3.1 * Math.cos(yaw)]);
    const wall = route === 2 || (!k && route === 7),
      obstacle = [0, 0, 1.25],
      platform = route === 4 ? [-4.32, 0, 2.33] : null;
    const test = (time, p) => {
      const fly = move(time, route).owner;
      return (
        preset !== 2 &&
        (k ? inFan(p) : Math.hypot(...sub(lift(fly, -1.3), p)) <= 24) &&
        !(wall && occluded(k ? launch : lift(fly, 1), lift(p, k ? 0.92 : 1.62), obstacle))
      );
    };
    const sample = Math.min(hit - 5, 5 * Math.floor(t / 5)),
      list = place(k, sample, route),
      targets = place(k, hit, route);
    const actors = place(k, t, route).map((p, i) => {
      const warn = !cancel && !k && h < 0 && test(sample, list[i]),
        applied = !cancel && h >= 0 && preset !== 1 && test(hit, targets[i]);
      let end = route === 8 && t >= 100 ? 220 : 155;
      if (!k && applied && (route === 6 || route === 7)) {
        let last = hit,
          far = -1;
        for (let j = hit; j <= Math.min(Math.floor(t), 155); j++) {
          const at = place(0, j, route)[i];
          if (!wall || !occluded(lift(owner, 1), lift(at, 1.62), obstacle)) last = j;
          if (Math.hypot(...sub(feet, at)) > 28) {
            if (far < 0) far = j;
          } else far = -1;
          if (j - last >= 20 || (far >= 0 && j - far >= 20)) {
            end = j;
            break;
          }
        }
      }
      const fear = !k && applied && t < end,
        slow = fear && Math.hypot(...sub(feet, p)) <= 20;
      if (k && applied) {
        const v = sm(0, 7, h);
        p = add(p, mul(norm([p[0], 0, p[2] - root[2]]), v * 1.34));
        p = lift(p, 0.49 * Math.sin(v * Math.PI));
      }
      return { p, warn, applied, fear, slow, end, anchor: targets[i] };
    });
    const me = actors[0],
      people = actors.map((a) => a.p),
      stand = people[0],
      vignette =
        me.fear && preset !== 3
          ? 0.53 * clamp(Math.min(h / 6, ((route === 8 && t >= 100 ? 220 : 155) - t) / 10), 0, 1)
          : 0;
    const phase = cancel
      ? '已中断 · 无结算'
      : k
        ? t < 12
          ? '起手 · 锁定扇面'
          : h < 0
            ? '收风 · 固定扇根'
            : h < 1
              ? '全扇同时生效'
              : h < 8
                ? '余风 · 无二次判定'
                : '已清场'
        : t < 27
          ? '龙首聚光 · 随动预警'
          : h < 0
            ? '目标上提 · 尚未判定'
            : h < 1
              ? '龙吼 · 重新判定'
              : h < 9
                ? '压落 · 低雾散开'
                : !me.fear
                  ? '主目标无畏怖'
                  : me.slow
                    ? '畏怖 · 肩颈与脚踝'
                    : '仅畏怖 · 脚痕退去';
    const labels = actors.map((a) =>
      h < 0
        ? a.warn
          ? '预警'
          : '—'
        : k
          ? a.applied
            ? '击退'
            : '未击退'
          : a.fear
            ? a.slow
              ? '畏怖与减速'
              : '仅畏怖'
            : '无'
    );
    const readout =
      (cancel ? '预警已撤。' : '目标依次为：' + labels.join(' / ') + '。') +
      (k ? ' 扇根固定在起手位置。' : ' 距主目标 ' + Math.hypot(...sub(stand, feet)).toFixed(1) + ' 格。') +
      ' 本地受控分镜。';
    const marks = k
      ? [
          [0, '锁定'],
          [12, '收风'],
          [17.6, '判定前'],
          [18, '全扇'],
          [20.8, '风流'],
          [24, '散尘'],
          [26, '清场'],
        ]
      : [
          [1, '预备'],
          [26, '聚首'],
          [30.5, '上提'],
          [34.6, '收细'],
          [35, '出手'],
          [36.55, '压落'],
          [39, '散雾'],
          [51, '留痕'],
          ...(route === 6
            ? [
                [69, '越过 20 格'],
                [109, '远离解除'],
              ]
            : route === 7
              ? [[68, '失去通视']]
              : route === 8
                ? [[100, '续期']]
                : []),
          [life - 7, '到期'],
        ];
    return {
      k,
      t,
      route,
      preset,
      owner,
      feet,
      head,
      nod,
      wing,
      yaw,
      center,
      hit,
      h,
      life,
      peak: k ? 31 : route === 6 ? 116 : route === 7 ? 77 : route === 8 ? 124 : 56,
      sky,
      wall,
      platform,
      obstacle,
      people,
      actors,
      stand,
      vignette,
      cancel,
      phase,
      readout,
      marks,
      focus,
      snap,
    };
  }
  const story = [0, 1].map((k) => (t, r, p) => timeline(k, t, r, p));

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
    detail: 1,
  };

  const pale = hex('fff7ff'),
    moon = hex('dfccff'),
    skyBlue = hex('92dbff'),
    purple = hex('8f5cff'),
    iris = hex('b76cff'),
    violet = hex('a588ff'),
    rose = hex('f69dff'),
    ink = hex('190e34');
  function cameraFor(s) {
    const { k, stand, head, route } = s,
      eyeLine = lift(stand, 1.62),
      near = lift(stand, 1.26),
      high = k && route === 7;
    const shots = [
      k ? [[9.1, 9.9, 14.9], [0, 1.6, 0.43], 0.46] : [[12.7, 5.15, 10.4], [-0.7, 3.43, -1], 0.413],
      [add(near, [3.55, 1.02, Math.sqrt(25 - 3.55 ** 2 - 1.02 ** 2)]), lift(near, 0.71), 0.526],
      [eyeLine, [0, k ? 2.37 : 3.16, -5.45], 0.69],
      [[0, k ? 19.5 : 58, k ? 0.7 : -5.8], [0, 0, k ? 0.7 : -5.8], k ? 0.48 : 0.487],
      [add(head, [5.9, 1.23, 4.26]), lift(head, 0.18), 0.356],
      [
        k ? [0, 8.4, -3.8 + Math.sqrt(400 - 8.4 ** 2)] : [0, 10, -6.9 + Math.sqrt(400 - 10 ** 2)],
        [0, k ? 1.86 : 4.4, k ? -3.8 : -6.9],
        k ? 0.45 : 0.51,
      ],
      [[0, 2.38, -1.6], [0, 1.32, 4.45], 0.51],
      [
        high ? [21.2, 9, 12.45] : [25.2, 7.17, 1.1],
        [0, high ? 7.9 : k ? 1.98 : 5.75, -0.3],
        high ? 0.423 : 0.365,
      ],
    ];
    const [eye, aim, lens] = shots[state.view],
      fw = norm(sub(aim, eye)),
      rt = state.view === 3 ? [1, 0, 0] : norm(cross(fw, UP));
    return { eye, fw, rt, up: cross(rt, fw), lens, guard: +(state.view === 2) };
  }
  function localLight(s) {
    const pre = s.h < 0 ? 0.25 + 0.32 * sm(4, 24, s.t) + 1.33 * s.focus : 1.37 * cut(0.22, 5, s.h),
      hot = s.h >= 0 ? cut(0.49, 4.6, s.h) : 0;
    return {
      glowAt: s.k ? lift(root, 0.86) : s.head,
      glowColor: s.k ? iris : purple,
      gain: s.k ? 0.34 * s.focus + 1.7 * hot : pre,
      veins: state.quiet || s.k ? 0 : pre * 0.209,
      reach: 6,
    };
  }
  function build(shot, camera) {
    const additive = [],
      smoke = [],
      diagnostics = {},
      lite = !!state.quiet || shot.preset === 3;
    let highest = 0;
    const { owner, head, center, sky, hit, t, k, h, focus, snap } = shot;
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
    const result = () => ({ additive, smoke, diagnostics, highest });
    if (shot.cancel || state.blank) return result();

    // 可变截面风纹：骨线、纱雾和两侧尖端共用同一条空间轨迹。
    function trail(fn, n, w, c, b, a, soft = 0) {
      if (a < 0.004) return;
      let p = fn(0),
        f = 0;
      for (let i = 1; i <= n; i++) {
        const u = i / n,
          q = fn(u),
          g = Math.pow(Math.max(0, Math.sin(u * Math.PI)), 0.72),
          x = (0.09 + 0.91 * f) * w,
          y = (0.09 + 0.91 * g) * w;
        silk(p, q, x, y, c, b, a * f, a * g, !lite);
        if (soft && !lite) {
          const v = cross(sub(q, p), sub(camera.eye, mix(p, q, 0.5)));
          if (Math.hypot(...v) > 1e-7) {
            const side = norm(v),
              L = mul(side, x * soft),
              H = mul(side, y * soft);
            quad(sub(p, L), add(p, L), add(q, H), sub(q, H), c, a * f * 0.245, 11, additive, a * g * 0.245);
          }
        }
        p = q;
        f = g;
      }
    }
    function mote(p, len, r, a, c) {
      if (a < 0.01) return;
      silk(p, add(p, len), r, 0.003, c, pale, a, 0.05 * a, !lite);
      if (!lite) dotGlow(p, r * 4.6, c, 0.4 * a);
    }
    function mist(p, size, height, c, a, dark = false) {
      if (!lite) dotGlow(p, size, c, a, height, false, 8, dark ? smoke : additive);
    }
    const range = k ? 12 : 24,
      stage = sm(0, 3, t),
      finish = k ? cut(1, 6.8, h) : cut(0.24, 5.75, h),
      charge = sm(0, hit, t),
      flare = sm(-0.75, 0.15, h) * cut(0.28, 3.22, h);
    function presence() {
      // 高空收拢只用于蓄势，地面外沿的半径始终为 24。
      const fade = finish * (0.56 + 0.44 * stage),
        accent = 0.52 + 0.24 * charge + 0.24 * focus;
      if (fade > 0) {
        diagnostics.ground = [...center, 24];
        arc(center, 24, 0, TAU, 0.066, 0.17, moon, fade * accent);
        if (!lite) arc(center, 23.8, 0, TAU, 0.046, 0.54, purple, 0.27 * fade);
        for (let i = 0; i < 32; i++) {
          const a = (i * TAU) / 32;
          const r = 23.48 - 0.78 * (i % 4 === 0);
          trail(
            (u) => polar(center, r + (23.98 - r) * Math.abs(2 * u - 1), a + 0.022 * (2 * u - 1), 0.078),
            4,
            0.083,
            violet,
            moon,
            fade * 0.84
          );
          if (i % 2 === 0 && !lite) arc(center, 23.4, a + 0.045, a + 0.345, 0.07, 0.064, violet, fade * 0.58);
        }
        // 两层高空断风环相向运动，不做第二个地面法阵。出手后断面压低并快速消光。
        const drop = sm(-0.1, 4.8, h),
          birth = cut(0, 5, t);
        for (let j = 0; j < 2; j++) {
          const radius = (j ? 19.2 : 22.56) - 5.76 * charge - 1.02 * drop,
            base = sky + j * 1.1 - (sky - 1.7) * drop;
          const amp = fade * (0.46 + 0.28 * birth + 0.22 * focus + 0.31 * flare) * (j ? 0.62 : 1);
          for (let i = 0; i < 10; i++) {
            const a = (i * TAU) / 10 + (j ? -1 : 1) * (0.016 * t + 0.25 * charge) + j * 0.24;
            const path = (u, d = 0) =>
              polar(
                center,
                radius + Math.sin(u * 3.14159) * 0.31 - 0.56 * u - 0.6 * d,
                a + u * 0.59,
                base + 0.56 * u + 0.38 * Math.sin(6 * u + i * 1.4) + d * 0.26
              );
            trail((u) => path(u), 18, 0.168, violet, j ? iris : moon, amp, 4.4);
            if (!lite) {
              trail((u) => path(u, 0.98), 17, 0.051, purple, skyBlue, amp * 0.95);
              trail((u) => path(0.07 + 0.46 * u, -1.1), 12, 0.085, iris, rose, amp * 0.64);
            }
            if (!lite && j === 0)
              for (let m = 0; m < 7; m++) {
                const b = (i * 7 + m) * 87,
                  u = (rand(b) + 0.055 * t) % 1,
                  from = path(rand(b + 2)),
                  v = u * (0.3 + focus * 0.57 + drop * 0.76);
                mote(
                  lift(from, -v * 1.64),
                  [0.06, 0.17 + drop * 0.93, 0.06],
                  0.024 + 0.045 * rand(b + 4),
                  amp * Math.sin(u * Math.PI),
                  moon
                );
              }
          }
        }
      }
      // 咆哮前向龙角收光，出手只闪一次；不把持续状态挂在龙身上。
      const pulse = 0.62 * cut(0.28, 5, t) + 0.41 + 0.65 * focus + 0.52 * flare;
      const side = [Math.cos(shot.yaw), 0, -Math.sin(shot.yaw)],
        fwd = [Math.sin(shot.yaw), 0, Math.cos(shot.yaw)];
      const crown = (x, y, z) => add(head, add(mul(side, x), add(mul(fwd, z), [0, y, 0])));
      if (finish > 0) {
        for (const d of [-1, 1]) {
          const eye = crown(0.63 * d, 0.06, 0.31),
            end = crown(0.63 * d, 1.03, -0.82);
          dotGlow(eye, 0.78, purple, pulse * 0.63 * finish);
          streak(eye, 0.52 + 1.07 * focus, moon, pulse * 0.72 * finish);
          for (let i = 0; i < (lite ? 1 : 4); i++) {
            const a = i * 1.53 + t * 0.165,
              extent = (1.2 + 0.47 * i) * (1 - 0.55 * focus);
            trail(
              (u) =>
                crown(
                  d * (0.62 + extent * u + 0.37 * Math.sin(5 * u + a) * u),
                  0.09 + 1.42 * u + u * 0.65 * Math.cos(a + 5 * u) - snap * u * 2,
                  0.31 - u * (2.6 - 0.72 * focus) + 0.3 * Math.sin(a + 6 * u) * u
                ),
              17,
              0.065 + 0.012 * i,
              iris,
              i % 2 ? rose : moon,
              finish * pulse * 0.64,
              4.4
            );
          }
          if (!lite) {
            mist(end, 1.44, 0.95, purple, finish * pulse * 0.32);
            for (let m = 0; m < 22; m++) {
              const n = m * 379 + 4,
                v = (rand(n) + t * 0.096) % 1,
                a = 4 * v + rand(n + 3) * TAU;
              const at = (x) =>
                crown(
                  d * (0.65 + (1 - x) * (1.01 + Math.sin(a) * 0.81)),
                  0.17 + (1 - x) * (1.26 + 0.91 * Math.cos(a)),
                  0.47 - (1 - x) * 3.32
                );
              mote(
                at(v),
                sub(at(v - 0.07), at(v)),
                0.023 + 0.019 * rand(n + 5),
                finish * pulse * Math.sin(v * Math.PI) * 0.84,
                iris
              );
            }
          }
        }
        const maw = crown(0, -0.24, 1.4);
        streak(maw, 3.3, moon, flare);
        dotGlow(maw, 2.26, iris, 0.82 * flare);
      }
      if (shot.preset !== 3) shot.actors.forEach(markTarget);
    }

    function markTarget(a, id) {
      const p = a.p,
        own = state.view === 2 && id === 0,
        eye = own ? 0.19 : 1;
      if (a.warn) {
        const liftAge = sm(-8, -3.5, h),
          pull = liftAge * cut(-3.7, 0, h);
        for (const d of [-1, 1]) {
          const phi = (d * Math.PI) / 2 + 0.31 * charge;
          trail(
            (u) =>
              polar(
                p,
                0.64 + 0.23 * Math.abs(u - 0.5) - 0.11 * liftAge,
                phi + (u - 0.5) * 1.72,
                0.053 + 0.05 * Math.sin(u * Math.PI)
              ),
            12,
            0.068,
            iris,
            moon,
            0.64 + 0.28 * liftAge,
            3.6
          );
          for (let m = 0; m < (lite ? 1 : 3); m++) {
            const theta = phi + m * 1.4,
              l = clamp((h + 8 - m * 0.38) / 7, 0, 1),
              y = 0.04 + 2.85 * sm(-0.07, 0.86, l);
            const at = (u) =>
              polar(p, (0.59 + 0.22 * (m % 2)) * (1 - 0.62 * u * l), theta + 0.45 * u, 0.04 + u * y);
            trail(
              at,
              11,
              (0.048 + 0.022 * m) * (1 - l * 0.65),
              purple,
              m === 0 ? pale : violet,
              eye * pull * (m === 0 ? 1 : 0.65),
              5
            );
            if (!lite) {
              const q = at(0.78);
              mist(q, 0.35, y * 0.62, iris, 0.22 * pull * eye);
            }
          }
        }
        if (!lite)
          for (let i = 0; i < 23; i++) {
            const u = (rand(i * 29) + t * 0.143) % 1,
              b = polar(p, 0.52 + rand(i + 74) * 0.31, i * 2.4 + 0.26 * u, 0.1 + u * (0.62 + 2.33 * liftAge));
            mote(
              b,
              [0.015, -0.042 - 0.19 * liftAge, 0.006],
              0.017 + rand(i) * 0.016,
              0.77 * eye * Math.sin(u * Math.PI) * (0.4 + pull),
              violet
            );
          }
        dotGlow(lift(p, 0.06), 1.48, iris, 0.23 + 0.35 * pull, 1.48, true);
      }
      if (!a.fear) return;
      const at = a.anchor,
        f = 1 - sm(0.56, 5.85, h),
        floor = sm(0.28, 1.9, h) * cut(2.45, 8, h),
        g = eye * (shot.actors.length > 2 ? 0.74 : 1);
      if (h < 9) {
        // 先由肩后接光，再有上宽下聚的斜面扫至地面。亮边比低雾稍晚消失。
        const back = add(lift(at, 1.14), mul(camera.fw, 0.49));
        dotGlow(back, 1.92, purple, 0.68 * f * g, 2.27);
        streak(back, 1.86, pale, 0.8 * f * g);
        for (let i = 0; i < (lite ? 5 : 13); i++) {
          const b = i * 77 + id * 593,
            d = rand(b) * TAU,
            speed = 1.8 + 1.32 * rand(b + 2),
            u = clamp((h + 0.14) / speed, 0, 1),
            lo = 1 - u,
            hi = 1 - sm(-0.18, 5.1, h),
            len = 3.06 + rand(b + 6) * 1.35;
          const atV = (x) =>
            polar(
              at,
              0.25 + 0.38 * rand(b + 3) + x * (0.36 + 1.47 * rand(b + 4)),
              d + 0.36 * x,
              0.051 + x * len
            );
          const q = (v) => atV(lo + (hi - lo) * v);
          trail(
            q,
            11,
            0.047 + 0.076 * rand(b + 45),
            iris,
            i % 4 === 0 ? pale : i % 2 ? rose : violet,
            g * f * (0.58 + 0.33 * rand(b + 21)),
            4.3
          );
          if (!lite) mist(q(0.37), 0.68, 0.91, purple, 0.16 * f * g);
        }
        const foot = lift(at, 0.065);
        dotGlow(foot, 2.26, iris, 0.56 * floor, 2.26, true);
        for (let j = 0; j < (lite ? 6 : 34); j++) {
          const b = j * 178 + 7,
            d = j * 2.4,
            q = sm(0.37, 6.92 + rand(b) * 1.56, h),
            r = 0.47 + q * (0.89 + rand(b + 3) * 1.29),
            v = polar(foot, r, d, 0.045 + 0.17 * Math.sin(q * 3.1));
          if (!lite) {
            mist(v, 0.71, 0.177 + 0.33 * rand(b + 83), ink, floor * 0.62, true);
            mist(v, 0.59, 0.194, iris, 0.17 * floor * g);
          }
          if (j % 2 === 0)
            trail(
              (u) => polar(foot, r + 0.36 * u, d + u * 0.24, 0.068 + 0.2 * u),
              5,
              0.04,
              iris,
              moon,
              floor * 0.81
            );
          mote(v, [-0.17 * Math.cos(d), 0.023, -0.17 * Math.sin(d)], 0.032, cut(1, 7, h) * floor * 0.54, moon);
        }
        if (!lite)
          for (let i = 0; i < 50; i++) {
            const v = (h - 0.42 * rand(i * 45)) / (4.1 + rand(i) * 4.9);
            if (v < 0 || v >= 1) continue;
            const q = (u) =>
              polar(
                at,
                0.26 + (0.31 + rand(i * 8) * 1.18) * u,
                i * 2.4 + 0.23 * u,
                0.14 + (0.62 + rand(i * 44) * 2.2) * Math.sin(u * Math.PI)
              );
            mote(
              q(v),
              sub(q(v - 0.057), q(v)),
              0.011 + 0.036 * rand(i * 42),
              g * cut(0.65, 1, v),
              i % 2 ? moon : rose
            );
          }
      }
      if (own || !state.detail) return;
      const wind = sm(1, 5, h) * cut(a.end - 10, a.end, t);
      for (const d of [-1, 1]) {
        const phi = (d * Math.PI) / 2 + 0.076 * t;
        const q = (v) =>
          polar(p, 0.4 + 0.47 * v, phi + 2.71 * v, 1.36 + 0.142 * Math.sin(v * 6 + t * 0.13) + 0.44 * v);
        if (!lite) for (let i = 0; i < 7; i++) mist(q(i / 7), 0.34, 0.19, ink, 0.51 * wind, true);
        trail(q, 16, 0.035, iris, violet, wind * 0.79, 4.6);
        if (a.slow)
          trail(
            (v) => polar(p, 0.48 + 0.13 * v, phi * 0.48 + d * 1.57 + 2.32 * v, 0.067 + 0.086 * v),
            12,
            0.038,
            purple,
            iris,
            0.83 * wind,
            2.5
          );
      }
    }

    function gale() {
      if (h >= 8) return;
      const start = Math.PI / 6,
        span = TAU / 3,
        fade = cut(0.6, 5, h),
        peak = h >= 0 ? cut(0.42, 2.44, h) : 0,
        flow = sm(-7, 0, h) * cut(0.06, 2.4, h),
        full = shot.preset !== 3;
      const fan = (u, r, y = 0.056) => polar(center, r, start + span * u, y);
      // 只读起手投影。所有距离同时提亮，不把向外扫过的尾迹画成第二圈判定。
      diagnostics.fan = [center, fan(0, 12), fan(0.5, 12), fan(1, 12)];
      if (fade > 0) {
        for (let i = 0; i < 64; i++) {
          const a = i / 64,
            b = (i + 1) / 64;
          quad(
            fan(a, 0),
            fan(b, 0),
            fan(b, 12),
            fan(a, 12),
            purple,
            (0.086 + 0.17 * peak) * fade,
            9,
            additive,
            (0.14 + 0.28 * peak) * fade
          );
          if (!lite)
            quad(
              fan(a, 10.96),
              fan(b, 10.96),
              fan(b, 12),
              fan(a, 12),
              iris,
              0,
              9,
              additive,
              (0.22 + 0.09 * charge) * fade
            );
        }
        arc(center, 12, start, start + span, 0.071, 0.116, moon, fade * (0.87 + 0.3 * peak));
        for (const a of [0, 1]) {
          silk(fan(a, 0), fan(a, 12), 0.085, 0.122, iris, moon, fade, fade, !lite);
          if (!lite)
            trail((u) => fan(a === 0 ? 0.014 : 0.986, 2 + u * 9.45, 0.084), 8, 0.04, purple, rose, 0.78 * fade);
        }
        for (let j = 0; j < 17; j++) {
          const u = j / 16,
            wide = j % 4 === 0;
          if (!lite || wide)
            segment(
              fan(u, wide ? 11.32 : 11.68, 0.083),
              fan(u, 11.98, 0.08),
              wide ? 0.063 : 0.046,
              moon,
              0.85 * fade
            );
          if (wide && j !== 0 && j !== 16) {
            for (let i of [-1, 1])
              trail((v) => fan(u + i * 0.023 * v, 11.34 - 0.42 * v, 0.072), 4, 0.059, iris, moon, 0.97 * fade);
          }
        }
        for (let i = 0; i < 5; i++) {
          const a = (i + 0.5) / 5;
          trail(
            (u) => fan(a + 0.03 * Math.sin(u * 4), 0.5 + 11.29 * u, 0.07),
            12,
            0.057,
            iris,
            moon,
            (0.16 + 0.23 * charge + peak * 0.6) * fade
          );
        }
      }
      if (!full) return;
      if (h < 0) {
        // 风丝从扇内向根部拉紧，扇缘不回缩。
        for (let i = 0; i < (lite ? 7 : 25); i++) {
          const n = i * 79 + 1,
            a = (i + 0.5) / (lite ? 7 : 25),
            phase = (rand(n) + t * 0.038) % 1;
          const r = 1.46 + 9.46 * (1 - phase) * (1 - 0.951 * flow),
            w = Math.min(11.84 - r, 1.66 + 2 * rand(n + 8));
          const p = (v) =>
            fan(
              clamp(a + 0.045 * Math.sin(v * 3.4 + i) * (0.36 + 0.64 * flow), 0.01, 0.99),
              r + w * v,
              0.1 + 0.46 * (1 - v) * flow + 0.14 * Math.sin(v * 3.14) + 0.25 * rand(n + 19)
            );
          trail(
            p,
            10,
            0.043 + flow * 0.04,
            iris,
            i % 2 ? moon : skyBlue,
            (0.26 + 0.63 * flow) * Math.sin(phase * Math.PI),
            4
          );
        }
        for (let i = 0; i < 3; i++) {
          const rad = (1 - flow) * (0.8 + 1.15 * i) + 0.5 + 0.17 * i;
          trail(
            (v) => fan(v, rad, 0.13 + 0.14 * i + 0.66 * flow * Math.sin(v * 3.14)),
            18,
            0.089,
            iris,
            moon,
            0.43 + 0.47 * flow,
            3.7
          );
        }
        dotGlow(lift(center, 0.42), 1.96, iris, 0.16 + 0.71 * flow, 0.97);
        return;
      }
      // 掠地观察时几十束风丝投到同一条水平带，单独降低这些余波的叠加强度。扇缘和同刻判定保持原亮度。
      const windGain = camera.guard ? 0.37 : 0.34 + 0.66 * sm(2.65, 6.2, camera.eye[1]);
      const life = cut(1.3, 8, h) * windGain,
        age = h / 8;
      for (let i = 0; i < (lite ? 7 : 23); i++) {
        const n = i * 417 + 9,
          ori = (i + 0.48) / (lite ? 7 : 23),
          shift = rand(n) * 0.32,
          front = clamp(0.59 + shift + 0.85 * age, 0, 1),
          back = clamp(0.025 + shift * 0.42 + age * 0.89, 0, 0.995),
          H = 0.33 + 1.28 * rand(n + 2);
        const path = (u, bias = 0) => {
          const v = back + (front - back) * u;
          return fan(
            clamp(
              ori + (0.013 + rand(n + 9) * 0.049) * Math.sin(5 * v + 0.65 * i - 3 * age) + bias,
              0.006,
              0.994
            ),
            v * 11.93,
            0.12 + H * (0.36 + 0.68 * u) * (0.33 + 0.78 * Math.sin(Math.PI * v)) + 0.52 * age
          );
        };
        trail(
          path,
          16,
          0.061 + 0.106 * rand(n + 13),
          iris,
          i % 3 ? moon : skyBlue,
          life * (0.73 + 0.19 * peak),
          4.4
        );
        if (!lite && !camera.guard) trail((u) => lift(path(u, 0.012), 0.11), 15, 0.04, iris, rose, 0.65 * life);
      }
      for (let i = 0; i < (lite ? 14 : 94); i++) {
        const n = 43 * i + 79,
          u = rand(n),
          r = Math.min(11.93, rand(n + 13) * 8.72 + 0.41 + age * (3.7 + rand(n + 14) * 7.4)),
          v = fan(u, r, 0.14 + 0.46 * age);
        const f = life * cut(11.45, 12, r);
        if (!lite) {
          mist(v, 1.16, 0.43 + age * 0.57, iris, 0.26 * f);
          mist(v, 0.86, 0.47, ink, 0.4 * f, true);
        }
        mote(v, sub(fan(u, r - 0.47, 0.1 + 0.42 * age), v), 0.028 + 0.021 * rand(n + 6), f, moon);
      }
    }
    if (k) gale();
    else presence();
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
      wing: shot.wing,
      nod: shot.nod,
      vignette: state.view === 2 && !state.blank ? shot.vignette : 0,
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
      skill: 2,
      roof: +(shot.k && shot.route === 7),
      roofAt: shot.platform || FAR,
      raise: +!!shot.platform,
      water: 0,
      scaleBody: 1,
      stride: 0,
    };
    const key = [
      state.skill,
      shot.route,
      shot.yaw,
      shot.wing,
      shot.nod,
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
      landing:
        !shot.k &&
        shot.preset !== 3 &&
        !state.quiet &&
        !state.blank &&
        state.lighting &&
        !shot.wall &&
        !camera.guard &&
        shot.actors.every((a) => a.applied)
          ? sm(0.3, 1.58, shot.h) * cut(2, 6, shot.h)
          : 0,
      veins: state.blank || shot.cancel ? 0 : lit.veins,
      gain: state.blank || state.quiet || shot.preset === 3 || !state.lighting || shot.cancel ? 0 : lit.gain,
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
