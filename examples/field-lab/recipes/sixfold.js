// 使用同一源刻求分镜和画面；机位只改变观察点。
import { add, sub, mul, dot, norm, cross, mix, clamp, sm, cut, hex, rand } from '../math.js';
import { loadShaders, program, buffer } from '../renderer.js';
import { createTracer, progress } from './stroke-clock.js';

export async function open(cv) {
  const sh = await loadShaders({
    quad: 'sixfold-quad.vert',
    common: 'sixfold-common.glsl',
    world: 'sixfold-world.frag',
    seal: 'sixfold-seal.frag',
    roots: 'sixfold-roots.frag',
    plume: 'sixfold-plume.frag',
    strokeVS: 'sixfold-strokeVS.vert',
    strokeFS: 'sixfold-strokeFS.frag',
  });
  const shaders = sh;
  const gl = cv.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true });
  function compile(fragment, vertex = 'quad') {
    return program(
      gl,
      fragment,
      shaders[vertex],
      '#version 300 es\n' + shaders.common + '\n' + shaders[fragment]
    );
  }

  // 六曜｜六枚弧尾主符和十二枚小符，均沿用已选 B 稿。
  const glyphs = [
    ['M-43 -47Q-23 -9 0 -7Q35 -3 45 -46M0 -76Q-14 9 -4 54', 'M-42 5Q-8 45 37 9', 'M3 88L-11 46L2 49Z', 31, -64],
    [
      'M-33 56Q-17 -2 30 -69Q-31 -53 -44 -6',
      'M-39 25Q27 39 42 -25M-4 29Q4 58 33 70',
      'M-44 84L-35 43L-23 46Z',
      -20,
      -70,
    ],
    [
      'M42 -40Q2 -78 -37 -23Q-50 18 5 17Q55 13 42 -40ZM-15 -57Q-18 31 5 55',
      'M-34 49Q-13 25 42 39',
      'M21 85L-5 50L9 49Z',
      10,
      -77,
    ],
    ['M-41 -55Q-29 1 43 9Q10 22 -11 57', 'M42 -56Q26 -12 -39 5Q-32 38 25 63', 'M-25 85L-14 47L-2 53Z', 0, -65],
    [
      'M20 -69Q-51 -40 -32 13Q-20 40 35 15Q-7 37 -4 55',
      'M32 -34Q42 1 9 -3L-12 -14',
      'M2 86L-11 51L3 49Z',
      -34,
      54,
    ],
    [
      'M0 71Q-8 17 -44 -28Q-9 -21 0 -71Q10 -20 44 -28Q10 18 0 71',
      'M-48 18Q-8 42 48 18',
      'M0 87L-9 48L9 48Z',
      0,
      -2,
    ],
  ];
  const cursive = [
    'M-9 -9Q-4 3 9 -4M-1 -13Q-3 2 3 12',
    'M-7 10Q-2 -3 7 -12Q-8 -10 -9 -4M-7 3Q4 7 9 1',
    'M0 -13Q-12 -2 -4 3Q3 7 8 -4M1 -9L4 12',
    'M-9 -9Q9 1 -3 12M8 -9Q5 -5 -7 3',
    'M3 -12Q-11 -8 -7 3Q-4 7 7 2L0 12',
    'M-8 -4Q-3 -2 0 -11Q2 -3 9 -4Q1 3 1 12',
    'M-7 -11Q-1 -6 -6 9Q4 7 8 0M-5 -3L5 -8',
    'M-8 4Q-5 -6 3 -9Q11 -6 5 0L0 4L5 11',
    'M-8 -10Q0 1 6 -8M-7 0Q-1 9 9 -1M0 -5L1 12',
    'M-5 11L3 -11M-9 -6Q-4 -11 7 -6M-6 4L8 -1',
    'M-7 -9Q-3 -5 -7 7L7 -4L5 10',
    'M6 -10Q0 -7 -6 3M-8 -7Q-1 2 8 5M0 4L-1 11',
  ];

  const DEG = Math.PI / 180,
    P = (r, a) => [r * Math.sin(a * DEG), -r * Math.cos(a * DEG)],
    xy = (r, a) => P(r, a).join(' '),
    M = (a = 0, y = 0, z = 1) => new DOMMatrix().rotate(a).translate(0, -y).scale(z);
  const arcD = (r, a, b) =>
    'M' +
    xy(r, a) +
    'A' +
    r +
    ' ' +
    r +
    ' 0 ' +
    (Math.abs(a - b) > 180 ? 1 : 0) +
    ' ' +
    (b > a ? 1 : 0) +
    ' ' +
    xy(r, b);
  const trace = createTracer();
  const circleD = (r) =>
    'M0 -' + r + 'A' + r + ' ' + r + ' 0 0 1 0 ' + r + 'A' + r + ' ' + r + ' 0 0 1 0 -' + r + 'Z';
  function makeBook(v) {
    const pens = [],
      motes = [],
      tracks = [];
    let group = 0,
      stepId = 0;
    function section(g, step) {
      group = g;
      stepId = step;
    }
    function stroke(name, start, span, parts) {
      const lane = trace({ id: tracks.length, group, step: stepId, name, start, span }, parts);
      tracks.push(lane);
      for (const p of lane.parts) {
        p.rune = name.startsWith('主符') ? 2 : name.startsWith('符句') ? 1 : 0;
        const id = pens.length;
        pens.push(p);
        const count = p.L > 96 ? Math.ceil(p.L / 80) : 0;
        for (let n = 0; n < count; n++) {
          const h = 1001 * id + 49 * n,
            u = (n + 0.18 + 0.64 * rand(h + 1)) / count;
          motes.push({ base: p.at(u), born: p.when(u), h });
        }
      }
    }
    function pen(mat, d, w, k, start, span, ink = 1, fill = false, name = '短线') {
      const parts = d
        .split(/(?=M)/)
        .filter(Boolean)
        .map((part) => [mat, part, w, k, ink, fill]);
      stroke(name, start, span, parts);
    }
    function path(a, d, w, k, start, span, ink = 1, name) {
      pen(M(a), d, w, k, start, span, ink, false, name);
    }
    function text(a, r, count, step, scale, seed, t0, dur, gain, level = 2) {
      for (let j = 0; j < count; j++) {
        const i = j - (count - 1) / 2,
          b = a + i * step + (j >= count / 2 ? 0.48 : -0.48),
          idx = (seed + 5 * j + 3 * Math.floor(j / 3) + Math.floor(seed / 3) * 2) % 12;
        const t = t0 + (dur * j) / count;
        pen(M(b, r, scale), cursive[idx], 3.55, level, t, dur / count, gain, false, '符句' + r);
      }
    }
    // 全阵先定圆。每一圈从十二点钟方向落笔；副线在主线身后跟进。
    function ring(r, w, k, start, duration, ink = 1) {
      path(0, circleD(r), w, k, start, duration, ink, '整圆' + r);
    }
    function necklace(name, angle, d, w, k, t, span, ink = 1, skip = 0) {
      stroke(
        name,
        t,
        span,
        Array.from({ length: 6 }, (_, i) => [M(angle + i * 60), d, w, k, ink, false, i === 5 ? 0 : skip])
      );
    }
    function openRing(r, half, w, k, t, span, ink) {
      necklace('留白圆' + r, 30, arcD(r, -half, half), w, k, t, span, ink, r * (60 - 2 * half) * DEG);
    }
    ring(180, 5.8, 2, 0.28, 4.85, 0.9);
    ring(164, 3.8, 1, 1.13, 4.82, 0.91);
    if (v !== 2) ring(452, 4.85, 1, 1.62, 6.24, 0.91);
    else {
      const arcs = [],
        t2 = Math.acos(362 / 452) / DEG - 30,
        t1 = 60 - Math.acos(344 / 452) / DEG,
        gap = 452 * (30 - t1 - t2) * DEG;
      for (let i = 0; i < 6; i++)
        arcs.push(
          [M(i * 60), arcD(452, -t1, t1), 5, 1, 0.92, false, gap],
          [M(i * 60 + 30), arcD(452, -t2, t2), 4.8, 1, 0.89, false, gap]
        );
      stroke('留白圆452', 1.62, 6.24, arcs);
    }
    ring(724, 4.55, 1, 2.72, 7.25, 0.88);
    ring(996, 6.65, 1, 3.86, 8.27);
    ring(938, 4, 0, 4.99, 8.01, 0.88);
    // 内层：完整星纹、衬线、短句。叠星的长三角跨越两环，仍归为一整笔。
    section(1, 0);
    // A、C：每个三角轮廓绕一周，三个交织留白仍计入距离，空走时不产生亮梢和碎光。
    function star(R, w, gap, t0, duration) {
      for (let group = 0; group < 2; group++)
        for (let j = 0; j < 2; j++) {
          const r = R - j * gap,
            m = -0.5 * R - 12,
            h = -0.5 * (R - gap) + 12,
            parts = [];
          const p = (y) => [(y + r) / Math.sqrt(3), y].join(' ');
          for (let i = 0; i < 3; i++) {
            const mat = M(group * 60 + i * 120),
              width = j ? w * 0.76 : w,
              ink = j ? 0.91 : 1,
              k = j ? 0 : 1;
            parts.push(
              [mat, 'M0 -' + r + 'L' + p(m), width, k, ink, false, ((h - m) * 2) / Math.sqrt(3)],
              [mat, 'M' + p(h) + 'L' + p(r / 2), width, k, ink]
            );
          }
          stroke('三角轮廓' + group + '-' + j, t0 + group * 0.95 + j * 0.68, duration, parts);
        }
    }
    if (v === 0) star(452, 5.45, 30, 14, 4.76);
    else if (v === 1) {
      necklace('外折星', 30, 'M' + xy(452, -30) + 'L0 -253L' + xy(452, 30), 5.9, 1, 14, 5.15);
      necklace('内折星', 30, 'M' + xy(402, -30) + 'L0 -227L' + xy(402, 30), 4.2, 0, 15.24, 5.06);
    } else {
      necklace(
        '中心小星',
        30,
        'M' + xy(180, -30) + 'Q-36 -247 0 -344Q36 -247 ' + xy(180, 30),
        4.2,
        1,
        14,
        3.92,
        0.92
      );
      necklace('内衬星', 0, 'M' + xy(344, -30) + 'L0 -238L' + xy(344, 30), 3.8, 0, 14.85, 4.1, 0.93);
    }
    section(1, 1);
    if (v === 2) star(724, 5.65, 36, 19.16, 5.43);
    else
      for (let i = 0; i < 6; i++) {
        const b = 30 + i * 60,
          t = 20.55 + 0.52 * i;
        if (!v) text(b, 397, 3, 7.86, 1.14, i * 5 + 3, t, 1.18, 0.69, 1);
        else text(b, 386, 3, 7.95, 1.38, 7 * i + 3, t, 1.18, 0.75, 1);
      }

    // 二环：先画折肩或弧瓣的连续轮廓，再沿径向接弦，最后才书写弧内短句。
    section(2, 0);
    if (v === 0) {
      necklace(
        '外折肩',
        30,
        'M' + xy(724, -30) + 'L-191 -533L0 -487L191 -533L' + xy(724, 30),
        5.3,
        1,
        26.5,
        6.39
      );
      necklace(
        '内折肩',
        30,
        'M' + xy(674, -30) + 'L-180 -513L0 -469L180 -513L' + xy(674, 30),
        3.8,
        0,
        27.42,
        6.12
      );
    } else if (v === 1) {
      necklace('外弧瓣', 30, 'M' + xy(724, -30) + 'C-225 -394 225 -394 ' + xy(724, 30), 5.6, 1, 26.5, 6.39);
      necklace('内弧瓣', 30, 'M' + xy(724, -30) + 'C-194 -434 194 -434 ' + xy(724, 30), 3.98, 0, 27.42, 6.12);
    } else openRing(664, 19.02, 4.27, 1, 26.5, 6.47, 0.86);
    section(2, 1);
    for (let i = 0; i < 6; i++) {
      const a = i * 60,
        b = a + 30,
        t = 33.62 + 0.318 * i;
      if (v === 0) {
        path(a, 'M0 -452V-724', 4.65, 1, t, 0.76, 0.92, '径轴' + i);
        path(
          a,
          'M' + xy(452, -10) + 'Q-50 -516 0 -674Q50 -516 ' + xy(452, 10),
          3.62,
          0,
          t + 0.29,
          1.12,
          0.89,
          '托线' + i
        );
        path(b, 'M-242 -561.9Q-109 -692 0 -724Q109 -692 242 -561.9', 3.6, 0, t + 0.78, 1.03, 0.89, '肩弧' + i);
      } else if (v === 1) {
        path(a, 'M' + xy(452, -14) + 'Q0 -498 0 -724Q0 -498 ' + xy(452, 14), 4.3, 1, t, 1.13, 0.85, '托线' + i);
        path(a, 'M0 -452V-724', 3.65, 0, t + 0.45, 0.64, 0.8, '径轴' + i);
        path(
          b,
          'M' + xy(724, -18) + 'Q-110 -631 0 -653Q110 -631 ' + xy(724, 18),
          3.72,
          0,
          t + 0.78,
          1.03,
          0.93,
          '肩弧' + i
        );
      } else {
        const t2 = Math.acos(362 / 452) / DEG - 30;
        path(b, 'M' + xy(452, -t2) + 'L' + xy(724, -21.05), 4.36, 0, t, 1.03, 0.94, '左弦' + i);
        path(b, 'M' + xy(452, t2) + 'L' + xy(724, 21.05), 4.36, 0, t + 0.61, 1.03, 0.94, '右弦' + i);
      }
    }
    section(2, 2);
    for (let i = 0; i < 6; i++) {
      const b = i * 60 + 30,
        t = 37.1 + i * 0.27;
      if (v === 0) text(b, 591, 7, 5.12, 1.42, 3 * i + 1, t, 1.45, 0.69);
      else if (v === 1) text(b, 573, i % 2 ? 7 : 5, 4.91, 1.54, 5 * i + 3, t, 1.45, 0.82);
      else {
        text(b, 595, 7, 4.11, 1.45, i * 11 + 3, t, 1.45, 0.89);
        text(b, 506, 3, 6.5, 1.14, i * 7, t, 0.8, 0.73, 1);
      }
    }

    // 三环：弧带越过印座时抬笔空行。弧带和所有座圈完成后，再补拱、界线和文字。
    section(3, 0);
    openRing(830, 22.87535, 3.75, 0, 40.14, 6.43, 0.97);
    for (let i = 0; i < 6; i++) {
      const seat = M(i * 60, 827).rotate(180),
        t = 40.28 + i * 0.69;
      pen(seat, circleD(103), 5, 1, t, 2.24, 0.91, false, '印外圈' + i);
      pen(seat, circleD(88), 3.55, 0, t + 0.58, 2.14, 0.9, false, '印内圈' + i);
    }
    section(3, 1);
    for (let i = 0; i < 6; i++) {
      const b = i * 60 + 30;
      path(
        b,
        'M-156 -924.94Q-43 -910 0 -830Q43 -910 156 -924.94',
        3.7,
        0,
        46.72 + i * 0.35,
        1.24,
        0.89,
        '连拱' + i
      );
      for (let j = 0; j < 4; j++)
        path(
          b + [-16.5, -15, 15, 16.5][j],
          'M0 -830V-938',
          3.75,
          1,
          48.04 + i * 0.35 + [0, 0.16, 0.42, 0.58][j],
          0.51,
          0.69,
          '界线' + i + '-' + j
        );
    }
    section(3, 2);
    for (let i = 0; i < 6; i++) {
      const a = i * 60,
        b = a + 30,
        rune = M(a, 827, 0.833),
        [s, c, n, x, y] = glyphs[i],
        stamp = 51.03 + i * 0.52;
      pen(rune, s, 10.65, 2, stamp, 1.18, 1, false, '主符' + i);
      pen(rune, c, 8.64, 2, stamp + 1.18, 0.71, 1, false, '主符辅线' + i);
      pen(rune, n, 1, 2, stamp + 1.89, 0.21, 1, true, '主符收锋' + i);
      pen(
        rune,
        'M' + x + ' ' + (y - 11) + 'l7 11 -7 11 -7 -11Z',
        1,
        2,
        stamp + 2.1,
        0.23,
        1,
        true,
        '主符落点' + i
      );
      text(b, 777, i % 2 === 0 ? 9 : 7, 4.44, 1.59, i * 11 + 1, stamp + 0.26, 2.12, 0.81);
    }
    // 外缘：先依次划出十二段的分隔线，句内始终沿顺时针逐字书写。
    section(4, 0);
    for (let j = 0; j < 12; j++)
      path(30 * j + 15, 'M-5 -953V-980M5 -953V-980', 3.42, 0, 56.11 + j * 0.092, 0.42, 0.93, '分隔' + j);
    section(4, 1);
    for (let j = 0; j < 12; j++)
      text(30 * j, 966, 11, 2.4, 1.17, 11 * Math.floor(j / 2) + 3 * (j % 2), 57.65 + j * 0.15, 1.1, 0.84, 0);
    return { pens, motes, tracks };
  }
  const books = [],
    paper = document.createElement('canvas');
  paper.width = paper.height = 2048;
  const inkCtx = paper.getContext('2d', { alpha: false, willReadFrequently: true }),
    inkTex = gl.createTexture(),
    runeTex = gl.createTexture();
  const runeCanvas = document.createElement('canvas');
  runeCanvas.width = runeCanvas.height = 2048;
  const runeCtx = runeCanvas.getContext('2d', { alpha: false, willReadFrequently: true });
  let wet = '';
  function write(s) {
    let t = s.tick,
      key = s.style + ':' + Math.min(60.4, t);
    if (key === wet) return;
    // 同源的两份底纹：整阵供地面与流光使用，符文单独提供常驻雾；颜色通道保留原来的退场次序。
    for (const [ctx, unit, tex] of [
      [inkCtx, 3, inkTex],
      [runeCtx, 4, runeTex],
    ]) {
      ctx.resetTransform();
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, 2048, 2048);
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.globalCompositeOperation = 'lighter';
      for (const p of s.book.pens) {
        if (t <= p.begin || (unit === 4 && !p.rune)) continue;
        const { mat: m, k, q, ink, w } = p,
          part = t < p.end,
          u = part ? progress(p, t) : 1;
        ctx.setTransform(m.a, m.b, m.c, m.d, 1024 + m.e, 1024 + m.f);
        ctx.strokeStyle = ctx.fillStyle = ['#f00', '#0f0', '#00f'][k];
        ctx.lineWidth = w;
        ctx.globalAlpha = ink * (p.fill ? u : Math.min(1, (u * p.L) / w));
        if (p.fill) ctx.fill(q.p);
        else {
          ctx.setLineDash(part ? [u * q.length, q.length + 4] : []);
          ctx.stroke(q.p);
        }
      }
      ctx.globalAlpha = 1;
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, ctx.canvas);
      gl.generateMipmap(gl.TEXTURE_2D);
      for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
        gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    }
    wet = key;
  }
  const state = {
    style: 0,
    view: 0,
    tick: 0,
    playing: true,
    day: 0,
    wall: 0,
    body: 0,
    water: 0,
    speed: 1,
    lighting: 1,
    spin: 1,
    mist: 1,
    steady: 1,
    quiet: 0,
    palette: 0,
    cycle: 0,
    abort: 0,
  };
  const origin = [-3.5, 0, 1],
    endTick = () => (state.cycle ? 384 : state.abort ? 113 : 146),
    colors = ['71cdff', '53e4ef', '829aff', 'ffba5b'],
    names = ['折弦', '弧瓣', '叠星'];
  function snap() {
    const { style, view, day, quiet, cycle, abort } = state,
      t = state.tick;
    const cams = [
      [[0.07, 6.43, 10.68], [0, 0.06, 0.99], 0.242],
      [[0, 11, 0.001], [0, 0, 0], 0.414],
      [[0.1, 1.45, 8.62], [0, 0.29, 1.42], 0.311],
      [[0.73, 1.62, 3.05], [0, 0.06, 0.45], 0.694],
      [[0.24, 1.45, 5.92], [0.23, 0.22, 3.12], 0.25],
      [[4.81, 9.1, 6.37], [0.37, 0.02, 0.43], 0.329],
    ];
    const [e, l, lens] = cams[view],
      eye = add(origin, e),
      fw = norm(sub(l, e)),
      rt = norm(cross(fw, [0, 1, 0])),
      up = cross(rt, fw);
    const tick = cycle ? t + 74 : t,
      decay = cycle ? -1 : t - (abort ? 80 : 113),
      burst = sm(60.4, 61.65, tick) * cut(61.65, 66.9, tick),
      flow = (state.spin * (tick - 32)) / 12;
    const phase =
      decay >= 29
        ? '余辉散尽'
        : decay >= 0
          ? '分层熄灭'
          : tick < 14
            ? '同心主环'
            : tick < 26.5
              ? '内层星纹'
              : tick < 40.14
                ? '中层连弦'
                : tick < 56.11
                  ? '外层六印'
                  : tick < 60.4
                    ? '沿边缀文'
                    : tick < 66.9
                      ? '合阵一闪'
                      : '流光运转';
    const book = (books[style] ??= makeBook(style));
    return {
      ...state,
      tick,
      book,
      decay,
      burst,
      flow,
      tone: hex(colors[state.palette]),
      eye,
      lens,
      rt,
      fw,
      up,
      origin,
      phase,
      size: [cv.width, cv.height],
      guard: view === 3 ? 0.94 : view === 4 ? 0.51 : 0.08,
      target: origin,
      scaleBody: 1,
      owner: origin,
      stride: 0,
      showOwner: 0,
      raise: 0,
      skill: 0,
      radius: 4,
      tex: 0,
      dep: 1,
      ink: 3,
      runeMap: 4,
    };
  }
  // 这里只保留书写时的笔尖和碎光，常驻雾在三维空间中按底纹取样。
  function veils(s) {
    const { book, tick: t, decay: d, tone } = s,
      arr = [],
      white = [0.98, 1, 1],
      pale = mix(tone, white, 0.42),
      blue = mul(tone, 1);
    blue[0] *= 0.57;
    blue[1] *= 0.8;
    const world = (u, h) => [origin[0] + 0.004 * u[0], h, origin[2] + 0.004 * u[1]];
    const push = (p, q, w, c, a, k) => {
      if (a > 0.001) arr.push(...p, ...q, ...c, a, w, k);
    };
    const dot = (p, w, c, a, k = 2) => push(p, p, w, c, a, k);
    if (d > 29) return arr;
    if (t < 60.4)
      for (const q of book.pens) {
        if (t < q.begin || t >= q.end || q.L < 45 || q.fill) continue;
        let u = progress(q, t),
          energy =
            Math.sin(Math.PI * clamp((t - q.lane.begin) / q.lane.span, 0, 1)) ** 0.38 *
            Math.min(1, (u * q.L) / q.w),
          wide = q.w * (q.L > 190 ? 0.038 : 0.024),
          tip = world(q.at(u), 0.047),
          back = world(q.at(Math.max(0, u - 38 / q.L)), 0.045);
        push(back, tip, 0.022, pale, 0.79 * energy, 1);
        dot(tip, wide * 2.41, blue, 0.57 * energy);
        dot(tip, wide * 0.54, white, energy * 0.95);
        if (q.L > 350) dot(tip, wide * 1.36, pale, energy * 0.61, 3);
      }
    if (s.quiet) return arr;
    if (t < 68)
      for (let j of book.motes) {
        let seed = j.h,
          age = (t - j.born) / (3.3 + rand(seed + 3) * 4.24);
        if (age <= 0 || age >= 1) continue;
        let p = world(j.base, 0.05 + age * (0.12 + rand(seed + 1) * 0.43));
        p[0] += age * (rand(seed + 2) - 0.5) * 0.17;
        p[2] += 0.094 * age * (rand(seed + 4) - 0.5);
        dot(p, 0.013 + rand(seed + 5) * 0.04, pale, 0.91 * sm(0, 0.078, age) * cut(0.08, 1, age));
      }
    return arr;
  }

  if (!gl) throw Error('此页需要启用 WebGL 2。');
  gl.disable(gl.DITHER);
  const stage = compile('world'),
    field = compile('seal'),
    veil = compile('strokeFS', 'strokeVS');
  const roots = compile('roots'),
    plume = compile('plume'),
    rootTarget = gl.createFramebuffer(),
    rootTex = gl.createTexture();
  gl.activeTexture(gl.TEXTURE5);
  gl.bindTexture(gl.TEXTURE_2D, rootTex);
  gl.texStorage2D(gl.TEXTURE_2D, 12, gl.RGBA8, 2048, 2048);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, rootTarget);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, rootTex, 0);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw Error('无法生成光雾源');
  function emit(s) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, rootTarget);
    gl.viewport(0, 0, 2048, 2048);
    gl.disable(gl.BLEND);
    roots({ ...s, steady: s.steady * sm(20, 24, s.tick) });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, cv.width, cv.height);
    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D, rootTex);
    gl.generateMipmap(gl.TEXTURE_2D);
  }
  const bg = buffer(gl, 2, 0),
    vao = gl.createVertexArray(),
    data = gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, data);
  let offset = 0;
  [3, 3, 4, 2].forEach((n, i) => {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, n, gl.FLOAT, false, 48, offset);
    gl.vertexAttribDivisor(i, 1);
    offset += n * 4;
  });
  gl.bindVertexArray(null);
  let cache = '';
  function render() {
    let s = snap(),
      key = [s.view, s.day, s.wall, s.water, s.body].join(':');
    gl.viewport(0, 0, cv.width, cv.height);
    gl.disable(gl.BLEND);
    if (key !== cache) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, bg);
      stage(s);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      cache = key;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    write(s);
    field(s);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (s.mist && !s.quiet && s.tick >= 20 && s.decay < 29 && (s.steady || s.spin)) {
      emit(s);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      plume({ ...s, source: 5 });
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.disable(gl.BLEND);
    }
    const arr = veils(s);
    if (arr.length) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, data);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.DYNAMIC_DRAW);
      veil(s);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, arr.length / 12);
      gl.bindVertexArray(null);
      gl.disable(gl.BLEND);
    }
    return s;
  }

  return {
    state,
    render,
    check: () => gl.getError(),
    endTick,
    info: () => ({ views: ['全景', '顶视', '低角度', '第一人称', '光雾特写', '斜俯视'] }),
    marks: () =>
      state.cycle
        ? [
            [0, '稳定'],
            [96, '流光'],
            [192, '雾根'],
            [288, '余辉'],
          ]
        : [
            [13.45, '主环'],
            [26.36, '星纹'],
            [40, '连弦'],
            [56.05, '六印'],
            [60.4, '收笔'],
            [61.65, '合阵'],
            [state.abort ? 95 : 86, state.abort ? '中断' : '常驻'],
            [128, '退场'],
          ],
    inkSheets: () => [paper, runeCanvas],
    roots: () => {
      const s = snap();
      write(s);
      emit(s);
      return rootTarget;
    },
    progress,
  };
}
