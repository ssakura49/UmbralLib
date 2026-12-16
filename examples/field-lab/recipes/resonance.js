// 使用同一源刻求分镜和画面；机位只改变观察点。
import { add, sub, mul, dot, norm, cross, mix, clamp, sm, cut, hex, TAU, rand } from '../math.js';
import { loadShaders, program, buffer } from '../renderer.js';

export async function open(cv) {
  const sh = await loadShaders({
    screen: 'screen.vert',
    space: 'trail.vert',
    world: 'lift-scene.frag',
    air: 'resonance-trail.frag',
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

  const Y = [0, 1, 0];
  const FAR = [0, -20, 0];
  const SONIC_START = [-11, 2.22, 0];
  const PILLAR = [4.6, 0, 0];
  const PILLAR_FACE = PILLAR[0] - 0.49;
  const SKILLS = [
    {
      id: 'A09',
      name: '幽匿声爆',
      scenarios: ['开阔射程', '石柱截断', '前摇中出现石柱', '提前中断'],
      options: ['25 刻前摇', '40 刻前摇'],
      views: ['战场斜视', '近侧', '目标第一人称', '施法者背面', '墙背'],
    },
    {
      id: 'A10',
      name: '回响判罪',
      scenarios: ['双落点错时', '双圈重叠', '窗口末发', '登记后中断'],
      options: ['10 刻落点倒计时', '16 刻落点倒计时'],
      views: ['战场斜视', '低侧', '走出落点 · 第一人称', '俯视'],
    },
    {
      id: 'B04',
      name: '深暗共鸣',
      scenarios: ['四层触发', '旧层过期', '未达标中断', '达标后中断'],
      options: ['默认 4 层', '试用 3 层'],
      views: ['战场斜视', '低侧', '圈外 · 第一人称', '俯视'],
    },
    {
      id: 'B05',
      name: '镇域怒吼',
      scenarios: ['移动施法', '掩体内外', '抬高站位', '提前中断'],
      options: ['18 刻前摇', '30 刻前摇'],
      views: ['战场斜视', '低侧', '圈内 · 第一人称', '俯视'],
    },
  ];
  const ECHO = [
    [-2.95, 0, 1.1],
    [2.65, 0, 1.7],
  ];
  const safeNormalize = (v) => (Math.hypot(...v) < 1e-7 ? Y : norm(v));
  const at = (v, x, y, z) => [v[0] + x, v[1] + y, v[2] + z];
  const angleAt = (v, r, angle, height = 0) => at(v, r * Math.cos(angle), height, r * Math.sin(angle));
  const tickIn = (time, start, end) => time >= start && time < end;

  function sonic(t, route, preset) {
    const fire = preset ? 40 : 25;
    const abort = route === 3 ? fire - 3 : Infinity;
    const wall = route === 1 || (route === 2 && t >= fire - 7);
    const endpoint = wall ? PILLAR_FACE : SONIC_START[0] + 24;
    const age = t - fire;
    const live = t < abort;
    const warning = live && t < fire;
    const effect = live && tickIn(t, fire, fire + 8);
    const travel = 1.9;
    const fraction = 1 - (1 - clamp(age / travel, 0, 1)) ** 1.38;
    const head = SONIC_START[0] + 0.44 + fraction * (endpoint - SONIC_START[0] - 0.79);
    return {
      fire,
      wall,
      endpoint,
      age,
      warning,
      effect,
      head,
      travel,
      hit: live && t >= fire && t < fire + 1,
      life: fire + 10,
      phase: !live ? '中断' : warning ? '锁定方向' : effect ? '冲击与余波' : '清场',
      center: [0, 0, 0],
      owner: [-11, 0, 0],
      people: [[wall ? 2.8 : 9.9, 0, 0]],
      marks: [
        [fire - 1, '瞄准'],
        [fire, '发出'],
        [fire + 0.8, '主环'],
        [fire + 2, '撞点或末端'],
        [fire + 5, '余波'],
        [fire + 8, '清场'],
      ],
    };
  }
  function echo(t, route, preset) {
    const wind = 35,
      close = 185,
      delay = preset ? 16 : 10,
      end = close + delay,
      abort = route === 3 ? 62 : Infinity;
    const owners = [[-2.95, 0, 1.1], route === 1 ? [0.54, 0, 1.65] : ECHO[1]];
    // 重复命中、窗口末刻、窗口关闭后的输入都保留在同一分镜供对账。
    const attacks =
      route === 2
        ? [
            [184, 0],
            [185, 1],
          ]
        : [
            [55, 0],
            [59, 0],
            [61, 1],
            [72, 0],
            [86, 0],
          ];
    const last = [-Infinity, -Infinity],
      accepted = [];
    for (const [time, target] of attacks) {
      if (time >= wind && time < close && time < abort && time >= last[target] + Math.max(30, delay)) {
        last[target] = time;
        accepted.push({ start: time, due: time + delay, center: owners[target], target });
      }
    }
    const pending = t < abort && t < end ? accepted.filter((e) => tickIn(t, e.start, e.due)) : [];
    const bursts = t < abort && t < end ? accepted.filter((e) => tickIn(t, e.due, e.due + 8)) : [];
    const listeners = t < abort && t < close;
    const base = route === 2 ? 184 : 55;
    const advance = (t) => (route === 2 ? sm(185, 195, t) : sm(57, 66, t));
    const people = [
      at(owners[0], -2.7 * advance(t), 0, 1.0 * advance(t)),
      at(owners[1], 1.45 * sm(63, 72, t), 0, 0),
    ];
    return {
      wind,
      close,
      end,
      delay,
      abort,
      pending,
      bursts,
      accepted,
      listeners,
      wall: false,
      owner: [0, 0, -5],
      people,
      life: end + 5,
      phase:
        t >= abort
          ? '中断'
          : t < wind
            ? '预警'
            : pending.length
              ? '落点倒计时'
              : bursts.length
                ? '落点爆发'
                : listeners
                  ? '接收打击'
                  : '清场',
      center: [0, 0, 1],
      marks: [
        [wind - 1, '起手'],
        [base, '登记'],
        [base + 7, '倒计时'],
        [base + delay, '第一处爆发'],
        [route === 2 ? end : 61 + delay, route === 2 ? '会话结束' : '第二处爆发'],
        [end, '清场'],
      ],
    };
  }
  function resonance(t, route, preset) {
    const need = preset ? 3 : 4;
    const samples = route === 1 ? [4, 17, 122, 135, 149, 164] : [4, 17, 30, 43];
    const abort = route === 2 ? 33 : route === 3 ? 50 : Infinity;
    let last = -Infinity,
      trigger = Infinity,
      charges = [];
    const litAt = [];
    for (const now of samples) {
      if (now > t || now >= abort || now - last < 10 || trigger < Infinity) continue;
      charges = charges.filter((h) => now - h < 100);
      charges.push(now);
      last = now;
      if (charges.length >= need) {
        trigger = now;
        charges = [];
      } else litAt.push(now);
    }
    charges = t < abort ? charges.filter((h) => t - h < 100) : [];
    const age = t - trigger;
    const pulse = t < abort && age >= 0 && age < 14;
    const slow = t < abort && age >= 0 && age < 40;
    const guard = t < abort && age >= 0 && age < 60;
    const t0 = route === 1 ? samples[need + 1] : samples[need - 1];
    return {
      need,
      charges,
      litAt,
      trigger,
      age,
      pulse,
      slow,
      guard,
      wall: false,
      owner: [0, 0, 0],
      people: [
        [4, 0, 3],
        [-3, 0, 4.1],
      ],
      center: [0, 0, 0],
      life: t0 + 65,
      phase:
        t >= abort
          ? '中断'
          : pulse
            ? '触发短波'
            : guard
              ? slow
                ? '减速与减伤'
                : '仅减伤'
              : charges.length
                ? '蓄层 ' + charges.length + '/' + need
                : '待累计',
      marks: [
        [4, '一层'],
        [17, '两层'],
        [t0 - 1, '触发前'],
        [t0, '触发'],
        [t0 + 3, '短波扩张'],
        [t0 + 40, '减速结束'],
        [t0 + 60, '减伤结束'],
      ],
    };
  }
  function roar(t, route, preset) {
    const fire = preset ? 30 : 18;
    const abort = route === 3 ? fire - 3 : Infinity,
      live = t < abort;
    const age = t - fire;
    const position = (time) => [
      -2.1 + 2.1 * sm(0, fire, time) + 1.55 * sm(fire + 2, fire + 22, time),
      route === 2 ? 1.25 : 0,
      0,
    ];
    const owner = position(t);
    // 地面波在结算时冻结，减伤环继续随实体移动。
    const center = position(fire);
    center[1] = 0;
    const warning = live && t < fire;
    const edge = live && age >= 0 && age < 8;
    const guard = live && age >= 0 && age < 60;
    return {
      fire,
      age,
      warning,
      edge,
      guard,
      range: 8,
      closing: warning ? 7.05 * Math.max(0, 1 - t / fire) : 0,
      wall: route === 1,
      owner,
      center: warning ? [owner[0], 0, owner[2]] : center,
      people: [
        [4.7 + 0.9 * sm(fire, fire + 5, t) * (route === 1 ? 0 : 1), 0, 1.4],
        [-4.9 - 0.8 * sm(fire, fire + 5, t), 0, 3],
      ],
      life: fire + 65,
      phase: !live ? '中断' : warning ? '预警收圈' : edge ? '一次外推' : guard ? '减伤持续' : '清场',
      marks: [
        [0, '起手'],
        [fire - 1, '临界'],
        [fire, '外推'],
        [fire + 3, '空气波'],
        [fire + 8, '只留减伤'],
        [fire + 60, '清场'],
      ],
    };
  }
  const story = [sonic, echo, resonance, roar];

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
    mono: 0,
    blank: 0,
  };
  const palette = [
    ['36b5c9', 'b1fff5', '207888'],
    ['3d9cae', 'b2f2e2', '2f6f7e'],
    ['2d98a5', 'a6f4e7', '28667b'],
    ['ce9850', 'ffddaa', '855731'],
  ];

  function cameraFor(shot) {
    const targetView = 2;
    let entry;
    if (state.skill === 0) {
      const stableEnd = state.route === 1 || state.route === 2 ? PILLAR_FACE : 13;
      entry = [
        [[0.2, 6.3, 15], [0.5, 1.65, 0], 0.52],
        [[0.3, 3.3, 9.6], [0.5, 2.15, 0], 0.51],
        [[Math.min(stableEnd - 0.91, 9.9), 2.22, 0], [-10, 2.19, 0], 0.54],
        [[-14.3, 3.1, 2.6], [1, 2.14, 0], 0.5],
        [[5.47, 2.22, 0], [-10, 2.18, 0], 0.52],
      ][state.view];
    } else {
      const [x, , z] = shot.people[0];
      const wide = state.skill === 1 ? 12.3 : state.mono ? 18.8 : state.skill === 2 ? 15.9 : 18.8;
      entry = [
        [[8.6, wide * 0.8, wide], [0, 0.25, 0.25], 0.52],
        [[6.7, 3.4, wide * 0.8], [0, 1.05, 0], 0.54],
        [[x, 1.68, z], [0.04, 1.17, 0], 0.54],
        [[0.02, wide + 2, 2.25], [0, 0, 2], 0.47],
      ][state.view];
    }
    const [eye, look, lens] = entry;
    const fw = safeNormalize(sub(look, eye)),
      rt = safeNormalize(cross(fw, Y));
    return { eye, fw, rt, up: cross(rt, fw), lens, guard: +(state.view === targetView) };
  }

  function paint(shot, cam) {
    if (state.blank) return [];
    const out = [],
      lite = state.quiet;
    const [color, hot, deep] = (state.mono ? palette[0] : palette[state.skill]).map(hex);
    function quad(a, b, c, d, col, alpha, kind = 0) {
      if (alpha <= 0.001) return;
      for (const [v, x, y] of [
        [a, -1, -1],
        [b, -1, 1],
        [c, 1, 1],
        [a, -1, -1],
        [c, 1, 1],
        [d, 1, -1],
      ]) {
        out.push(...v, ...col, alpha, x, y, kind);
      }
    }
    function line(a, b, w, col, alpha, flat = false) {
      const axis = sub(b, a);
      let side = safeNormalize(cross(axis, flat ? Y : sub(cam.eye, mix(a, b, 0.5))));
      if (Math.abs(dot(safeNormalize(axis), side)) > 0.95) side = cam.rt;
      side = mul(side, w);
      quad(sub(a, side), add(a, side), add(b, side), sub(b, side), col, alpha);
    }
    function spot(center, w, h, col, alpha, flat = false) {
      const u = mul(flat ? [1, 0, 0] : cam.rt, w),
        v = mul(flat ? [0, 0, 1] : cam.up, h);
      quad(
        sub(sub(center, u), v),
        add(sub(center, v), u),
        add(add(center, u), v),
        add(sub(center, u), v),
        col,
        alpha,
        flat ? 3 : 1
      );
    }
    function circle(o, r, w, col, alpha, h = 0.06, begin = 0, span = TAU) {
      if (r < 0.035 || alpha < 0.001) return;
      const n = Math.max(7, Math.ceil(span * (lite ? 9 : 16)));
      for (let i = 0; i < n; i++) {
        const u = begin + (span * i) / n,
          v = begin + (span * (i + 1)) / n;
        const outer = r,
          inner = Math.max(0, r - w);
        quad(
          angleAt(o, outer, u, h),
          angleAt(o, outer, v, h),
          angleAt(o, inner, v, h),
          angleAt(o, inner, u, h),
          col,
          alpha,
          8
        );
      }
    }
    function slash(o, r, theta, w, h, col, alpha) {
      line(angleAt(o, r - w, theta, h), angleAt(o, r, theta, h), 0.035, col, alpha, true);
    }
    function radialDust(center, age, life, radius, count, low) {
      if (lite || age < 0 || age >= life) return;
      for (let i = 0; i < count; i++) {
        const seed = 32 + i * 143,
          theta = i * 2.399963;
        const u = clamp((age - 0.55 * rand(seed)) / (life * (0.79 + 0.21 * rand(seed + 4))), 0, 1);
        const travel = 1 - (1 - u) ** 2.35;
        const r = radius * (0.28 + (0.5 + 0.19 * rand(seed + 7)) * travel);
        const y = 0.09 + Math.sin(Math.PI * u) * low * (0.21 + 0.78 * rand(seed + 11));
        const from = angleAt(center, r, theta, y);
        const to = angleAt(center, Math.min(radius, r + 0.1 + 0.31 * rand(seed + 5)), theta, y * 0.66);
        const alpha = cut(0.24, 1, u) * sm(-0.12, 0.22, age);
        line(from, to, 0.03 + 0.036 * rand(seed + 14), hot, 0.43 * alpha);
        spot(from, 0.2, 0.12, color, 0.19 * alpha);
      }
    }
    function axialRing(x, r, width, power, clip, seed, broken = false, sweep = 0.16) {
      const n = lite ? 42 : 90;
      for (let i = 0; i < n; i++) {
        const a = (TAU * i) / n,
          b = (TAU * (i + 1)) / n,
          phase = (a + b) * 0.5;
        const gaps = broken ? 0.28 + 0.72 * Math.abs(Math.sin(phase * 1.5 + seed)) ** 0.8 : 1;
        const point = (theta, inner) => {
          const bend = r * (0.093 * Math.sin(theta * 3 + seed) + 0.034 * Math.sin(theta * 7 - seed));
          const edge = r + bend - inner;
          return [
            Math.min(clip - 0.07, x + sweep * Math.cos(theta + seed) + 0.09 * Math.cos(theta * 3)),
            2.22 + edge * Math.cos(theta),
            edge * Math.sin(theta),
          ];
        };
        const aa = point(a, 0),
          bb = point(b, 0),
          cc = point(b, width),
          dd = point(a, width);
        const alpha = power * gaps * (0.65 + 0.35 * Math.sin(phase + 0.47) ** 2);
        quad(aa, bb, cc, dd, color, alpha * 0.82, 8);
        const rim = Math.min(0.042, width * 0.38);
        quad(aa, bb, point(b, rim), point(a, rim), hot, alpha * 0.82, 8);
      }
    }
    function flank(center, tilt, r, w, col, alpha) {
      const n = lite ? 28 : 50,
        h = 0.96;
      const coords = (theta, rad) =>
        at(center, Math.cos(theta) * rad, h + Math.sin(theta) * rad * tilt, Math.sin(theta) * rad);
      for (let i = 0; i < n; i++) {
        const a = (TAU * i) / n,
          b = (TAU * (i + 1)) / n;
        quad(coords(a, r), coords(b, r), coords(b, r - w), coords(a, r - w), col, alpha, 8);
      }
    }

    if (state.skill === 0) {
      const { fire, age, endpoint, head, effect, wall, travel } = shot;
      if (shot.warning) {
        const power = 0.37 + 0.27 * sm(0, fire, shot.tick);
        const from = at(SONIC_START, 0.26, 0, 0),
          end = [endpoint - 0.08, 2.22, 0];
        line(from, end, 0.024, color, power);
        line(from, end, 0.008, hot, power * 0.56);
        if (wall) line([endpoint - 0.08, 2.12, 0], [endpoint - 0.08, 2.32, 0], 0.018, hot, 0.56);
      }
      if (!effect) return out;
      // 主波头是一记短促的压力环。游戏结算刻沿全线同步，环的行程只用于表现方向。
      const near = cam.guard ? 0.76 : 1;
      const mainFade = cut(1.32, 3.3, age) * near;
      const progress = clamp(age / travel, 0, 1);
      axialRing(
        head,
        0.38 + 0.65 * sm(0, 1.12, age),
        0.19 + 0.19 * progress,
        1.37 * mainFade,
        endpoint,
        0.65,
        false,
        0.41
      );
      if (!lite && age < 3.3) {
        axialRing(
          Math.max(SONIC_START[0] + 0.22, head - 0.32),
          0.5 + 0.6 * progress,
          0.23,
          0.53 * mainFade,
          endpoint,
          0.9,
          true,
          0.54
        );
        axialRing(
          Math.max(SONIC_START[0] + 0.31, head - 1.05 - 0.41 * progress),
          0.48 + 0.32 * progress,
          0.1,
          0.54 * mainFade,
          endpoint,
          1.69,
          true,
          0.32
        );
        const start = age < 0.8 ? SONIC_START[0] + 0.55 : Math.max(SONIC_START[0] + 0.55, head - 4.2);
        for (let i = 0; i < 10; i++) {
          const theta = i * 2.399963,
            r = 0.34 + 0.43 * progress + 0.15 * rand(i + 56);
          const x = start + (head - 0.28 - start) * rand(i + 25);
          const a = [x, 2.22 + r * Math.cos(theta), r * Math.sin(theta)];
          const b = at(a, 0.25 + 0.32 * rand(i + 36), -0.045 * Math.cos(theta), -0.045 * Math.sin(theta));
          line(a, b, 0.023, hot, mainFade * 0.3);
        }
      }
      // 只有结算刻的一次撞点确认。后续薄环在入射面前摊开，余光也留在墙前。
      if (wall) {
        const flash = cut(0, 0.9, age);
        if (!lite) {
          const x = endpoint - 0.084;
          quad(
            [x, 1.87, -0.38],
            [x, 2.57, -0.38],
            [x, 2.57, 0.38],
            [x, 1.87, 0.38],
            hot,
            0.94 * near * flash,
            1
          );
        }
        const spread = sm(0.16, 4.6, age);
        axialRing(
          endpoint - 0.35 - 0.24 * spread,
          0.25 + 0.79 * spread,
          0.1 + 0.07 * (1 - spread),
          1.08 * near * cut(0.85, 6.7, age),
          endpoint,
          2.09,
          true
        );
        if (!lite) {
          for (let i = 0; i < 15; i++) {
            const u = clamp(age / (4.1 + 2 * rand(502 + i)), 0, 1),
              theta = i * 2.399963;
            const r = 0.14 + (0.37 + 0.52 * rand(i + 541)) * (1 - (1 - u) ** 2);
            const a = [endpoint - 0.15 - 0.55 * u, 2.22 + r * Math.cos(theta), r * Math.sin(theta)];
            line(
              a,
              at(a, -0.082, 0.13 * Math.cos(theta), 0.13 * Math.sin(theta)),
              0.024,
              hot,
              0.64 * cut(0.34, 1, u) * near
            );
          }
        }
      } else if (age >= 1.35) {
        const t = age - 1.35;
        axialRing(
          endpoint - 0.38 - 0.14 * sm(0, 3.6, t),
          0.54 + 0.43 * sm(0, 4.7, t),
          0.09,
          0.62 * near * cut(0.3, 6.65, t),
          endpoint,
          2.77,
          true
        );
      }
      return out;
    }

    if (state.skill === 1) {
      if (shot.listeners) {
        // 监听提示附于人和施法者。只有登记落点使用高亮边界。
        for (const foot of shot.people) {
          for (let i = 0; i < 3; i++) circle(foot, 0.5, 0.066, deep, 0.46, 0.09, (i * TAU) / 3 + 0.2, 0.71);
        }
        for (let i = 0; i < 4; i++)
          circle(shot.owner, 1.27, 0.1, deep, 0.55, 0.07, (i * TAU) / 4 + state.tick * 0.019, 0.65);
      }
      for (const item of shot.pending) {
        const progress = clamp((state.tick - item.start) / shot.delay, 0, 1);
        const center = item.center;
        circle(center, 2.5, 0.105, hot, 0.89, 0.07);
        for (let i = 0; i < 6; i++) slash(center, 2.45, (i * TAU) / 6, 0.34, 0.077, color, 0.79);
        circle(center, 2.25 * (1 - progress), 0.14, hot, 0.84, 0.08);
        if (!lite) {
          for (let i = 0; i < 12; i++) {
            const theta = (i * TAU) / 12 + progress * 0.68,
              radius = 0.18 + 2.06 * (1 - progress);
            const foot = angleAt(center, radius, theta, 0.12 + 0.11 * Math.sin(i * 1.4 + progress * 4));
            line(foot, angleAt(center, Math.max(0.06, radius - 0.25), theta, 0.12), 0.036, color, 0.56);
          }
        }
      }
      for (const item of shot.bursts) {
        const age = state.tick - item.due,
          spread = sm(0, 3.5, age),
          fade = cut(0.5, 8, age);
        const radius = 0.37 + 2.13 * spread;
        circle(item.center, 2.5, 0.12, color, 0.62 * cut(0.95, 5.1, age), 0.068);
        circle(
          item.center,
          radius,
          0.28 - 0.15 * spread,
          hot,
          1.11 * fade,
          0.1 + 0.29 * Math.sin(Math.PI * spread)
        );
        for (let i = 0; i < 5; i++)
          circle(
            item.center,
            radius * 0.71,
            0.2,
            color,
            0.51 * fade,
            0.15 + 0.74 * spread,
            (i * TAU) / 5,
            0.64
          );
        if (!lite) spot(at(item.center, 0, 0.45 + 0.37 * spread, 0), 1.25, 0.83, deep, 0.39 * fade);
        radialDust(item.center, age, 7, 2.5, 20, 0.52);
      }
      return out;
    }

    if (state.skill === 2) {
      const { owner, charges, need, age, pulse, slow, guard } = shot;
      if (charges.length) {
        for (let i = 0; i < need; i++) {
          const a = (i * TAU) / need - 0.27;
          const fresh = i < charges.length ? cut(0, 6, state.tick - charges[i]) : 0;
          circle(
            owner,
            1.11,
            0.13,
            i < charges.length ? hot : deep,
            i < charges.length ? 0.63 + 0.29 * fresh : 0.27,
            0.09,
            a,
            0.54
          );
          if (i < charges.length) slash(owner, 1.1, a + 0.27, 0.18, 0.1, color, 0.83);
        }
      }
      if (pulse) {
        const expand = sm(0, 5, age),
          opacity = cut(1, 14, age);
        const r = 0.7 + 5.3 * expand;
        for (let i = 0; i < 8; i++) {
          const angle = (i * TAU) / 8 + 0.13;
          circle(owner, r, 0.23, hot, opacity * 1.05, 0.12 + 0.17 * expand, angle, 0.64);
          if (!lite)
            circle(owner, Math.max(0.44, r - 0.38), 0.3, color, opacity * 0.63, 0.115, angle + 0.05, 0.53);
        }
        radialDust(owner, age, 9, 6, 28, 0.33);
      }
      if (slow) {
        const fade = cut(34, 40, age);
        for (let i = 0; i < 8; i++)
          circle(owner, 6, 0.09, color, 0.31 * fade, 0.065, (i * TAU) / 8 + 0.12, 0.43);
      }
      if (guard) {
        flank(owner, 0.18, 1.15, 0.114, color, 0.56 * cut(54, 60, age));
        if (!lite) flank(owner, -0.14, 1.24, 0.043, hot, 0.29 * cut(54, 60, age));
      }
      return out;
    }

    if (shot.warning) {
      circle(shot.center, 8, 0.15, color, 0.87, 0.064);
      for (let i = 0; i < 4; i++) {
        slash(shot.center, 7.98, (i * TAU) / 4, 0.44, 0.075, hot, 0.87);
        if (shot.closing > 0.06)
          circle(shot.center, shot.closing, 0.22, hot, 0.91, 0.072, (i * TAU) / 4 + 0.17, 1.1);
      }
    }
    if (shot.edge) {
      const { center, age } = shot,
        broad = sm(0, 4.4, age),
        fade = cut(1.42, 8, age);
      const r = 1.1 + 6.9 * broad;
      circle(center, r, 0.72 - 0.18 * broad, color, fade * 0.81, 0.08);
      circle(center, r, 0.2, hot, fade * 1.06, 0.115 + 0.18 * Math.sin(Math.PI * broad));
      if (!lite) {
        for (let i = 0; i < 8; i++)
          circle(
            center,
            Math.max(0.35, r - 0.22),
            0.32,
            deep,
            fade * 0.72,
            0.17 + 0.48 * broad,
            (i * TAU) / 8 + 0.19,
            0.51
          );
      }
      radialDust(center, age, 8, 8, 40, 0.49);
    }
    if (shot.guard) {
      flank(shot.owner, 0.27, 1.37, 0.135, color, 0.81 * cut(53, 60, shot.age));
      if (!lite) flank(shot.owner, -0.23, 1.42, 0.06, hot, 0.28 * cut(53, 60, shot.age));
    }
    return out;
  }

  function render() {
    const next = story[state.skill](state.tick, state.route, state.preset);
    next.tick = state.tick;
    const cam = cameraFor(next),
      people = state.view === 2 ? next.people.slice(1) : next.people;
    const args = {
      ...state,
      ...cam,
      wall: +next.wall,
      owner: next.owner,
      showOwner: +state.body,
      size: [cv.width, cv.height],
      tex: 0,
      dep: 1,
      center: next.center,
      rad: 1,
      terrain: 0,
      obstacle: state.skill === 3 ? [2.55, 0, 0.77] : PILLAR,
      target0: people[0] || FAR,
      target1: people[1] || FAR,
      target2: FAR,
      target3: FAR,
      skill: 1,
      roof: 0,
      roofAt: FAR,
      raise: 0,
      water: 0,
      scaleBody: 1,
      stride: 0,
    };
    const key = [state.skill, state.day, state.body, next.wall, cam.eye, cam.fw, next.owner, people].join(':');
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
    const data = paint(next, cam);
    if (data.length) {
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      chunk(args);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.DYNAMIC_DRAW);
      gl.drawArrays(gl.TRIANGLES, 0, data.length / 10);
      gl.bindVertexArray(null);
      gl.disable(gl.BLEND);
    }
    let xMax = null;
    for (let i = 0; i < data.length; i += 10) xMax = xMax === null ? data[i] : Math.max(xMax, data[i]);
    return { ...next, triangles: data.length / 30, xMax };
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
