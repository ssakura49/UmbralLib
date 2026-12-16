// 使用同一源刻求分镜和画面；机位只改变观察点。
import { add, sub, mul, norm, cross, mix, clamp, sm, cut, hex, TAU, rand } from '../math.js';
import { loadShaders, program, buffer } from '../renderer.js';

export async function open(cv) {
  const sh = await loadShaders({
    screen: 'screen.vert',
    space: 'trail.vert',
    world: 'undead-scene.frag',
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

  // 独立预演：角色位置取源刻，死亡点与爆发时刻不跟随当前帧或尸体移动。
  const O = [0, 0, 0],
    UP = [0, 1, 0],
    FAR = [0, -20, 0];
  const lift = (p, y) => add(p, [0, y, 0]),
    polar = (p, r, a, h = 0) => add(p, [r * Math.cos(a), h, r * Math.sin(a)]);
  const views = ['正面斜视', '低位侧视', '玩家视点', '正上方', '近景细节', '远距观察', '绕行观察'];
  const scenarios = ['标准演示', '前景石柱', '中途清场', '中途进入视野'];
  const radii = [3.75, 3.5, 4, 3];
  const SKILLS = [
    ['尸爆全程', '四笔错时描出判定圆。死亡后 20 刻闪爆一次，余烬和边线同时淡出。'],
    ['踩线核验', '标记取脚下中心。判定瞬间，实心金点表示命中，空心绿点表示未命中。仅供核验。'],
    ['走位闪避', '左侧向外撤，右侧向内走。只取爆发那一刻的位置；判定后再过线不补伤。'],
    ['连锁尸爆', '右侧在首轮爆发时死亡，第二道圆从自己的死亡点重新起笔，独立计时。'],
  ].map(([name, fact]) => ({
    name,
    fact,
    id: 'TL 18  /  DEATH BURST',
    views,
    scenarios,
    options: radii.map((r, i) => r + ' 格' + (!i ? ' · 推荐' : '')),
  }));
  const delay = 20,
    tail = 16;
  // 候选判定：XZ 脚下中心落在闭圆内，Y 沿用原纵向相交范围。地面线沿同一 radius 绘制。
  function makeBurst(base, start, radius, height = 1.95) {
    return { base, start, radius, at: start + delay, low: base[1] - 3, high: base[1] + height + 3 };
  }
  function hits(x, pos, height = 1.8) {
    const dx = pos[0] - x.base[0],
      dz = pos[2] - x.base[2];
    return pos[1] + height > x.low && pos[1] < x.high && dx * dx + dz * dz <= x.radius * x.radius + 1e-9;
  }
  function probes(k, x, t) {
    const r = x.radius;
    if (k === 1)
      return [
        [-r - 0.2, 0, 0],
        [0, 0, -r],
        [r - 0.2, 0, 0],
        [3.13, 0, 3.13],
      ];
    if (k === 2) {
      const v = sm(14, 34, t),
        back = sm(32, 44, t);
      return [
        [-r + 1.94 - 2.61 * v + 1.7 * back, 0, -0.23],
        [r + 1.15 - 1.97 * v + 1.95 * back, 0, 0.32],
      ];
    }
    if (k === 3) return [[1.37, 0, -0.25]];
    return [];
  }
  function sceneAt(k, t, r, p) {
    const chain = k === 3,
      radius = radii[p],
      owner = chain ? [-1.38, 0, 0.25] : O;
    const a = makeBurst(owner, 10, radius),
      target = probes(k, a, a.at),
      verdict = target.map((v) => hits(a, v));
    const list = [a];
    if (chain && verdict[0]) list.push(makeBurst(target[0], a.at, radius));
    const cancel = (r === 2 && t >= 24) || (r === 3 && t < 22),
      from = r === 3 ? 22 : 0;
    const life = list.at(-1).at + 19,
      fall = sm(10, 16, t),
      hidden = cancel || t >= 17;
    const explosions = cancel
      ? []
      : list
          .filter((x) => t >= x.start && t < x.at + tail && x.at >= from)
          .map((x) => ({ ...x, delay, age: t - x.at, elapsed: t - x.start }));
    const points = cancel ? [] : probes(k, a, t),
      result = t < a.at || cancel ? [] : verdict;
    const people = k === 2 || (chain && t < a.at) ? points : [];
    const cur = explosions.at(-1),
      flash = explosions.find((x) => x.age >= 0 && x.age < 1),
      next = cur?.at - t;
    const phase = cancel
      ? t < 22
        ? '尚未进入视野'
        : '已中断'
      : t < 10
        ? '死亡前'
        : flash
          ? '闪爆 · 单次判定'
          : !cur
            ? '已消散'
            : cur.age >= 0
              ? '余光 · 无后续伤害'
              : (cur.elapsed < 6.5 ? '勾线' : '收束') + ' · 剩 ' + Math.ceil(next) + ' 刻';
    const status =
      k === 1
        ? '左侧圈外 0.2 格，上方压线，右侧圈内 0.2 格，右下为旧方框角部。'
        : k === 2
          ? t < a.at
            ? '观察两个脚下标记。'
            : '判定时左侧已出圈，右侧在圈内。'
          : chain
            ? '第 30、50 刻各爆发一次。'
            : '起笔至闭圆 6.5 刻。闪光后保留边线，仅有一次伤害。';
    const readout =
      '半径 ' +
      radius +
      ' 格。' +
      status +
      ((k === 1 || k === 2) && result.length
        ? ' 命中 ' + result.filter(Boolean).length + ' / ' + result.length + '。'
        : '');
    const marks = [
      [9, '死亡前'],
      [10, '死亡'],
      [12.5, '起笔'],
      [16.5, '合圆'],
      [29.5, '临界'],
      [30, '闪爆'],
      [34, '余波'],
      [40, '散尽前'],
      ...(chain ? [[50, '二次爆发']] : []),
      [life - 1, '清场'],
    ];
    return {
      k,
      t,
      life,
      owner,
      yaw: 0,
      hidden,
      people,
      marks,
      phase,
      readout,
      wall: r === 1,
      obstacle: [0.52, 0, 2.4],
      fall,
      cancel,
      explosions,
      points,
      result,
      radius,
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
    ringOnly: 0,
  };

  const [soul, haze, cyan, white, ink] = ['128bce', '086d9a', '45f2dd', 'cefffb', '042039'].map(hex);
  const rotateY = (v, a) => [
    v[0] * Math.cos(a) + v[2] * Math.sin(a),
    v[1],
    v[2] * Math.cos(a) - v[0] * Math.sin(a),
  ];
  const space = (s) => (x, y, z) => add(s.owner, rotateY([x, y, z], s.yaw));
  function cameraFor(s) {
    const chain = s.k === 3,
      focus = [0, 0.56, 0],
      close = [0, 0.8, 0],
      top = s.k === 1 || chain ? 13.25 : 11.75;
    const options = [
      [[1.65, 5.15, chain ? 12 : 10.1], focus, 0.383],
      [[5.27, 1.31, 6.85], focus, 0.48],
      [[0.05, 1.62, 4.23], focus, 0.74],
      [[0, top, 0.001], O, 0.392],
      [[0.29, 0.98, 4.3], close, 0.398],
      [[-3.84, 4.8, 15.2], focus, 0.384],
      [polar(O, 10, 1.5 - s.t * 0.063, 4.35), focus, 0.382],
    ];
    const [eye, aim, lens] = options[state.view],
      fw = norm(sub(aim, eye)),
      rt = norm(cross(fw, UP));
    return { eye, fw, rt, up: cross(rt, fw), lens, guard: +(state.view === 2) };
  }
  function localLight(s) {
    const x = s.explosions.find((e) => e.age < 6) ?? s.explosions.at(-1);
    return {
      glowAt: x ? lift(x.base, 0.85) : O,
      gain: !x ? 0 : x.age < 0 ? 0.34 + 0.61 * sm(-12, 0, x.age) : 3.6 * cut(0.0, 7, x.age),
      glowColor: cyan,
      veins: x && !s.hidden ? 0.48 * cut(1, 6, x.elapsed) : 0,
      reach: 4.2,
    };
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
    // 圆弧以真实弧长裁切，共用径向接缝。恢复关键帧时不累计旋转或粒子状态。
    function stroke(center, r, a, b, w, col, alpha, endAlpha = alpha) {
      const len = Math.abs(b - a);
      if (len < 0.00001 || Math.max(alpha, endAlpha) < 0.002) return;
      const count = Math.max(1, Math.ceil(len / (lite ? 0.064 : 0.032)));
      let u = polar(center, r - w, a),
        v = polar(center, r + w, a),
        opacity = alpha;
      for (let j = 1; j <= count; j++) {
        const ang = a + ((b - a) * j) / count,
          p = polar(center, r - w, ang),
          q = polar(center, r + w, ang),
          e = alpha + ((endAlpha - alpha) * j) / count;
        quad(u, v, q, p, col, opacity, w > 0.078 ? 8.25 : 2, additive, e);
        u = p;
        v = q;
        opacity = e;
      }
    }
    function traceCircle(x) {
      const { base, radius: R, age, elapsed: dt } = x,
        center = lift(base, 0.035),
        fade = cut(0.74, 13.8, age),
        burst = age < 0 ? 0 : cut(0.32, 3.5, age),
        charge = sm(11, 20, dt),
        seal = sm(5.6, 6.6, dt) * cut(6.6, 9.6, dt);
      const A = (0.68 + 0.16 * charge + 0.18 * seal + 0.41 * burst) * fade,
        w = 0.047 + 0.008 * charge + 0.043 * burst;
      const diag = { radius: R, start: x.start, age, fade, burst, arc: 0, heads: 0, tipSparks: 0 };
      (diagnostics.ink ??= []).push(diag);
      // SR 描光：对侧两笔先动，反向两笔晚半刻。大致在预警的前三分之一合圆。
      for (let j = 0; j < 4; j++) {
        const sign = j % 2 ? -1 : 1,
          start = j % 2 ? 0.55 : 0,
          span = 5.95,
          origin = (j >> 1) * Math.PI + 0.25 * Math.PI;
        const u = clamp((dt - start) / span, 0, 1),
          p = 0.5 - 0.5 * Math.cos(Math.PI * u),
          angle = origin + (sign * p * TAU) / 4;
        const strength = Math.sin(Math.PI * p) ** 0.38;
        diag.arc += p / 4;
        if (p > 0) {
          const alpha = A * Math.min(1, (p * R * 1.57) / w);
          if (!lite) stroke(center, R, origin, angle, w * 6, soul, 0.17 * alpha);
          stroke(center, R, origin, angle, w * 2.4, cyan, 0.37 * alpha);
          stroke(center, R, origin, angle, w * 0.63, mix(cyan, white, 0.24 + 0.68 * burst), alpha);
          if (p < 1) {
            const tip = polar(center, R, angle),
              back = angle - sign * Math.min(0.84 / R, (p * TAU) / 4);
            stroke(center, R, back, angle, w * 1.31, white, 0.026 * strength, strength * 1.5);
            dotGlow(tip, 0.45, cyan, 0.9 * strength, 0.45, true);
            dotGlow(tip, 0.107, white, 1.35 * strength, 0.107, true);
            dotGlow(lift(tip, 0.05), 0.066, white, 0.89 * strength, 0.24);
            diag.heads++;
          }
        }
        const pin = polar(center, R, origin);
        if (j % 2 === 0 && dt < 3.5) dotGlow(pin, 0.45, cyan, 0.83 * cut(0, 3.5, dt), 0.45, true);
        if (j % 2 === 0 && seal > 0) {
          const m = polar(center, R, origin + Math.PI * 0.5);
          dotGlow(m, 0.59, cyan, 0.94 * seal, 0.59, true);
          dotGlow(lift(m, 0.073), 0.1, white, seal, 0.27);
        }
        if (!lite && dt < 13) {
          for (let i = 0; i < 17; i++) {
            const n = 81 * i + 57 * j + 4,
              f = (i + 0.15 + 0.7 * rand(n)) / 17,
              when = start + (span * Math.acos(1 - 2 * f)) / Math.PI;
            const q = (dt - when) / (3.8 + rand(n + 2) * 2.65);
            if (q < 0 || q >= 1) continue;
            const a = origin + (sign * f * TAU) / 4,
              pos = polar(
                center,
                R - 0.12 * q * rand(n + 5),
                a + 0.048 * sign * q,
                0.012 + q * (0.18 + 0.37 * rand(n + 4))
              );
            fleck(
              pos,
              [0, 0.036 + 0.055 * rand(n + 8), 0],
              0.015 + 0.017 * rand(n + 3),
              soul,
              white,
              cut(0.09, 1, q) * 0.92
            );
            diag.tipSparks++;
          }
        }
      }
      // 短内弧顺次描入，起爆时线身原地增亮、失去完整度，绝不扩大二次判定。
      for (let j = 0; j < 8; j++) {
        const d = (j * TAU) / 8,
          q = sm(4.7 + (j % 2), 9.9 + (j % 2), dt),
          a = A * (0.68 + 0.2 * charge) * cut(0.3, 9, age);
        for (let sign of [-1, 1]) {
          const start = d + sign * 0.042,
            end = start + sign * q * (0.125 + 0.118 * charge);
          stroke(center, R - 0.124, start, end, 0.023, cyan, 0.91 * q * a, 0.07 * a);
        }
        if (q > 0.01) {
          const tip = polar(center, R - 0.205, d),
            b = polar(center, R - 0.051, d),
            m1 = polar(center, R - 0.109, d - 0.016),
            m2 = polar(center, R - 0.109, d + 0.016);
          quad(b, m1, tip, m2, white, q * a, 9);
          dotGlow(b, 0.21, soul, 0.58 * q * a, 0.21, true);
        }
        if (!lite && dt > 9 && age < 0) {
          const h = (dt - 9) / 11,
            angle = d + 0.02 + (0.37 - 0.02) * h;
          stroke(center, R, d + 0.01, angle, 0.043, white, 0.02, 0.77 * Math.sin(h * Math.PI));
        }
      }
      if (age >= 0) {
        for (let i = 0; i < (lite ? 12 : 40); i++) {
          const n = i * 193 + 22,
            d = (i * TAU) / (lite ? 12 : 40),
            q = age / (7 + rand(n + 4) * 7.5),
            a = cut(0.01, 1, q);
          if (q >= 1) continue;
          const pos = polar(center, R + 0.17 * q * Math.sin(n), d, q * (0.22 + rand(n + 1) * 0.59));
          dotGlow(pos, 0.47, cyan, 0.59 * burst, 0.54, true);
          fleck(
            pos,
            [0.013, 0.062 + 0.092 * rand(n + 11), 0.008],
            0.015 + 0.026 * rand(n + 7),
            soul,
            white,
            a * 0.91
          );
          if (i % 2 === 0 && !lite) {
            const rad = R - 0.086 * rand(n + 13);
            stroke(center, rad, d, d + 0.07 + rand(n + 15) * 0.1, 0.043, white, 0.47 * a, 0.07 * a);
          }
        }
      }
    }
    function deathBurst(x) {
      const { base, age, delay, radius } = x,
        c = lift(base, 0.9),
        u = clamp(x.elapsed / delay, 0, 1);
      traceCircle(x);
      if (state.ringOnly) return;
      if (age < 0) {
        const A = 0.49 + 0.51 * u,
          hot = sm(0.5, 1, u);
        const ground = lift(base, 0.027);
        if (!lite)
          for (let i = 0; i < 4; i++)
            split(ground, i * 1.57 + 0.36, 0.79 + 0.83 * u, 0.036, cyan, cyan, 0.54 * A, 461 + i);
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
      dotGlow(lift(base, 0.04), radius * 0.94, soul, 0.75 * lobe, radius * 0.94, true);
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
          rad = 1.14 + wave * Math.max(0.4, radius - 1.76);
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
    // 以下标记仅供判定核验，常规机位没有调试点。
    function probeMarks() {
      if (shot.k !== 1 && shot.k !== 2) return;
      for (const [i, point] of shot.points.entries()) {
        const b = lift(point, 0.071),
          decision = shot.result[i],
          hit = decision === true;
        const col = decision === undefined ? hex('f8f5dd') : hit ? hex('ff922a') : hex('54ff93');
        dotGlow(b, 0.42, ink, 1, 0.42, true, 1, smoke);
        stroke(b, 0.163, 0, TAU, 0.032, col, 1.43);
        if (hit) {
          dotGlow(b, 0.217, col, 1.95, 0.217, true);
          dotGlow(b, 0.57, col, 0.59, 0.57, true);
        } else if (decision === undefined) dotGlow(b, 0.062, white, 1, 0.062, true);
        if (shot.k === 2 && t >= 30 && t < 34) dotGlow(lift(b, 1), 0.51, col, 0.76 * cut(0, 4, t - 30), 1.41);
      }
    }
    shot.explosions.forEach(deathBurst);
    probeMarks();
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
      vanish: sm(14, 17, shot.t),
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
      veins: state.blank || state.ringOnly || shot.cancel ? 0 : lit.veins,
      gain: state.blank || state.ringOnly || state.quiet || !state.lighting || shot.cancel ? 0 : lit.gain,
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
