// 静界 六曜 断锋：时间轴只用于复现画面，游戏接入时由调用方提供真实锚点和阶段。
import { add, sub, norm, cross, mix, clamp, sm, cut, hex, TAU, rand } from '../math.js';
// 使用世界半径的千分之一作为纹样坐标，红：界线，绿：徽记，蓝：低亮连接纹。
export function engraving(style) {
  const map = document.createElement('canvas'),
    N = 2048;
  map.width = map.height = N;
  const g = map.getContext('2d', { alpha: false });
  g.fillStyle = '#000';
  g.fillRect(0, 0, N, N);
  g.translate(1024, 1024);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.globalCompositeOperation = 'lighter';
  const R = '#f00000',
    G = '#00f000',
    B = '#0000e8',
    dim = '#00008c',
    sub = '#920000';
  function line(c, w, ...p) {
    g.beginPath();
    g.moveTo(p[0], p[1]);
    for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
    if (w) {
      g.strokeStyle = c;
      g.lineWidth = w;
      g.stroke();
    } else {
      g.fillStyle = c;
      g.fill();
    }
  }
  function arc(x, y, r, w, c, a = 0, b = TAU) {
    g.beginPath();
    g.arc(x, y, r, a, b);
    if (w) {
      g.lineWidth = w;
      g.strokeStyle = c;
      g.stroke();
    } else {
      g.fillStyle = c;
      g.fill();
    }
  }
  function loop(n, fn, offset = 0) {
    for (let i = 0; i < n; i++) {
      g.save();
      g.rotate((TAU * i) / n + offset);
      fn(i);
      g.restore();
    }
  }
  function kite(x, y, w, h, c, k = 0) {
    line(c, k, x, y - h, x + w, y, x, y + h, x - w, y, x, y - h);
  }
  function twins(fn) {
    g.save();
    fn();
    g.scale(-1, 1);
    fn();
    g.restore();
  }
  // 独立笔画组成的符号带，不使用外部文字或游戏纹理。
  function glyph(i, y, scale = 1) {
    g.save();
    g.translate(0, -y);
    g.scale(scale, scale);
    let m = i % 9;
    if (m === 0) {
      line(B, 4, -9, 10, -1, -10, 9, 10);
      line(B, 3, 0, 5, 0, 12);
    }
    if (m === 1) {
      line(B, 4, -7, -10, -7, 7, 7, 0, 7, 10);
      line(B, 3, -1, -7, 6, -10);
    }
    if (m === 2) {
      kite(0, -2, 8, 9, B, 3.8);
      line(B, 3.2, 0, 6, 0, 13);
    }
    if (m === 3) {
      line(B, 4, -9, 2, 0, -9, 9, 2);
      line(B, 4, -5, 6, 0, 11, 5, 6);
    }
    if (m === 4) {
      line(B, 4, -7, -11, 7, 0, -7, 11);
      line(B, 3, -9, 0, -5, 0);
    }
    if (m === 5) {
      line(B, 4, -9, -8, 0, -1, 9, -8);
      line(B, 4, 0, -1, 0, 11);
      line(B, 3, -6, 6, 6, 6);
    }
    if (m === 6) {
      line(B, 4, -8, 8, 0, -10, 8, 8, -8, 8);
      arc(0, 0, 1.5, 0, B);
    }
    if (m === 7) {
      line(B, 4, -8, -10, -8, 2, 7, -6, 7, 9);
      line(B, 3, -7, 10, -1, 6);
    }
    if (m === 8) {
      line(B, 4, 0, -12, 0, 12);
      line(B, 3, -7, -4, 7, -4);
      line(B, 3, -6, 3, 6, 3);
    }
    g.restore();
  }
  if (style === 0) {
    arc(0, 0, 996, 7, R);
    arc(0, 0, 971, 3.3, sub);
    loop(8, (i) => {
      let major = i % 2 === 0;
      arc(0, 0, 953, major ? 6 : 4, B, -0.315, -0.082);
      arc(0, 0, 953, major ? 6 : 4, B, 0.082, 0.315);
      kite(0, -943, major ? 27 : 17, major ? 40 : 26, R, 5);
      kite(0, -943, major ? 12 : 7, major ? 21 : 12, G);
      if (major) {
        twins(() => {
          line(B, 5, 7, -886, 51, -936, 92, -940);
          line(G, 4, 37, -894, 52, -911);
        });
        kite(0, -859, 5, 10, G);
      }
    });
    loop(96, (i) => {
      if (i % 12) line(i % 3 ? dim : B, i % 3 ? 3 : 5, 0, -985, 0, i % 3 ? -979 : -963);
    });
    loop(4, () => {
      arc(0, 0, 112, 4, sub, -0.39, 0.39);
      kite(0, -111, 6, 15, G);
    });
  }
  if (style === 1) {
    arc(0, 0, 996, 7, R);
    arc(0, 0, 978, 2.6, B);
    arc(0, 0, 928, 4.8, R);
    arc(0, 0, 916, 2.4, dim);
    loop(144, (i) => {
      if (i % 12 === 0) {
        kite(0, -953, 10, 19, G, 3.9);
        kite(0, -953, 3, 6, G);
      } else if (i % 12 === 6) arc(0, -953, 3.4, 0, G);
      else glyph((i * 17 + Math.floor(i / 12)) % 9, 953, 1.17);
    });
    // 六枚棱星，主印固定，桥线在各印边缘分流。
    loop(6, (i) => {
      g.save();
      g.translate(0, -743);
      arc(0, 0, 145, 5, R);
      arc(0, 0, 131, 2.7, B);
      arc(0, 0, 108, 2.6, dim);
      loop(4, (j) => {
        arc(0, 0, 121, 5, sub, 0.21, 1.36);
        kite(0, -122, 4, 8, G);
      });
      // 中央是细长晶核，外侧双翼呈收拢的冠形。
      kite(0, -14, 24, 80, G, 6.4);
      kite(0, -20, 10, 41, G);
      twins(() => {
        line(G, 6, 13, 46, 51, 8, 69, -29, 34, -13);
        line(B, 4, 27, 53, 55, 25);
      });
      kite(0, 86, 6, 10, G);
      g.restore();
      twins(() => {
        line(B, 4, 37, -885, 55, -913);
        line(B, 3.8, 106, -644, 209, -461, 391, -318);
        line(dim, 2.7, 88, -627, 200, -445, 370, -308);
        line(B, 4.6, 18, -599, 18, -523, 109, -378, 224, -276);
        line(B, 3, 29, -595, 29, -528, 119, -385, 193, -324);
      });
      kite(0, -547, 9, 17, G, 3.5);
      kite(0, -451, 23, 49, B, 4);
      kite(0, -451, 9, 24, G);
      arc(0, 0, 758, 4.5, R, -0.312, 0.312);
      arc(0, 0, 740, 2.6, dim, -0.314, 0.314);
      arc(0, 0, 627, 3, dim, -0.22, 0.22);
      for (let j = -3; j <= 3; j++) {
        g.save();
        g.rotate(Math.PI / 6 + j * 0.078);
        glyph(3 * i + j + 5, 681, 1.7);
        g.restore();
      }
      g.save();
      g.rotate(Math.PI / 6);
      kite(0, -849, 23, 46, B, 4);
      kite(0, -849, 9, 26, G);
      line(B, 4, 0, -803, 0, -764);
      twins(() => {
        line(B, 3.4, 22, -851, 70, -797, 174, -769);
        line(dim, 3, 66, -880, 208, -798);
      });
      kite(0, -502, 41, 93, R, 4.8);
      kite(0, -502, 19, 54, B, 3.5);
      kite(0, -502, 7, 27, G);
      twins(() => {
        line(B, 4.4, 0, -409, 99, -318, 124, -249);
        line(dim, 3, 4, -431, 119, -334, 151, -250);
      });
      g.restore();
    });
    arc(0, 0, 349, 2.4, dim);
    arc(0, 0, 265, 5.2, R);
    arc(0, 0, 249, 2.7, B);
    arc(0, 0, 210, 5.4, R);
    arc(0, 0, 200, 2.4, sub);
    loop(12, (i) => {
      kite(0, -229, 6, 12, i % 2 ? B : G);
      arc(0, 0, 229, 3, dim, 0.052, 0.212);
      arc(0, 0, 229, 3, dim, 0.31, 0.47);
    });
  }
  if (style === 2) {
    arc(0, 0, 996, 7, R);
    arc(0, 0, 972, 3.4, sub);
    loop(4, () => {
      twins(() => {
        arc(0, 0, 938, 12, R, 0.14, 0.68);
        arc(0, 0, 907, 4, B, 0.19, 0.64);
        arc(0, 0, 890, 3, dim, 0.24, 0.57);
        line(R, 7, 8, -758, 149, -959, 218, -943);
        line(B, 5, 6, -705, 158, -889, 198, -879);
        line(B, 5, 18, -635, 128, -760, 304, -717, 342, -672);
        line(R, 6, 12, -454, 97, -569, 97, -642);
        line(B, 4, 35, -383, 168, -543, 168, -650, 201, -684);
        line(B, 5, 70, -289, 143, -359, 189, -359, 265, -274);
        line(dim, 3, 185, -250, 243, -312, 243, -424);
        line(B, 5, 227, -851, 314, -837, 483, -667);
        line(B, 4, 327, -574, 418, -650, 483, -667);
      });
      kite(0, -902, 57, 71, R, 6);
      kite(0, -902, 31, 45, G);
      kite(0, -560, 17, 55, G);
      g.save();
      g.rotate(Math.PI / 4);
      kite(0, -920, 46, 51, B, 5);
      kite(0, -920, 16, 27, G);
      line(B, 4, 0, -868, 0, -655);
      kite(0, -620, 23, 51, R, 4);
      kite(0, -620, 7, 22, G);
      g.restore();
      arc(0, 0, 294, 5, R, -0.43, 0.43);
      arc(0, 0, 269, 2.5, dim, -0.32, 0.32);
    });
    loop(96, (i) => {
      if (i % 12 > 1 && i % 12 < 11) line(i % 3 ? B : G, i % 3 ? 4 : 6, 0, -964, 0, i % 3 ? -950 : -939);
    });
  }
  return map;
}

export const views = ['侧视', '顶视', '低角度', '第一人称', '光雾特写', '斜俯视'];
const initial = {
  style: 1,
  view: 0,
  tick: 32,
  playing: true,
  day: 0,
  wall: 0,
  body: 0,
  water: 0,
  lighting: 1,
  spin: 1,
  mist: 1,
  quiet: 0,
  palette: 0,
  cycle: 0,
  abort: 0,
};
export function create(size, settings) {
  const state = { ...initial, ...settings };
  const origin = [-3.5, 0, 1],
    endTick = () => (state.cycle ? 384 : 102),
    colors = ['53ddfb', '799dff', 'ffa345'];
  function snap() {
    const { style, view, day, quiet, cycle, abort } = state,
      t = state.tick,
      cancel = abort && t >= 48;
    const cams = [
      [[0, 5.68, 10.95], [0, 0, 0.99], 0.272],
      [[0, 11, 0.001], [0, 0, 0], 0.416],
      [[0.1, 1.16, 8.46], [0, 0.01, 1.48], 0.299],
      [[0.73, 1.62, 3.05], [0, 0.06, 0.45], 0.694],
      [[0.3, 1.63, 5.66], [0.68, 0.25, 3.31], 0.262],
      [[5.75, 6.5, 6.2], [0, 0.06, 0.4], 0.454],
    ];
    const [e, l, lens] = cams[view],
      eye = add(origin, e),
      fw = norm(sub(l, e)),
      rt = norm(cross(fw, [0, 1, 0])),
      up = cross(rt, fw);
    const locking = cycle ? 0 : sm(59, 76, t),
      decay = cycle ? 0 : clamp((t - 80) / 18, 0, 1),
      burst = cycle ? 0 : sm(75.42, 76.52, t) * cut(76.52, 81, t);
    const fade = cancel ? 0 : cut(0.94, 1, decay) * sm(0, 2, t),
      flow = state.spin * ((t + (cycle ? 32 : 0)) / 12 + locking * 0.18);
    const tone = hex(state.palette ? colors[state.palette - 1] : colors[style]);
    const phase = cancel
      ? '中断清场'
      : cycle
        ? '持续流光'
        : t < 15
          ? '纹路展开'
          : t < 59
            ? '持续流光'
            : t < 76
              ? '聚能锁定'
              : t < 80
                ? '瞬间释放'
                : t < 98
                  ? '能量消散'
                  : '场地清空';
    return {
      ...state,
      tick: cycle ? 32 : t,
      locking,
      decay,
      burst,
      fade,
      flow,
      tone,
      eye,
      lens,
      rt,
      fw,
      up,
      origin,
      phase,
      size: size,
      guard: view === 3 ? 0.95 : view === 4 ? 0.55 : 0.14,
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
    };
  }
  // 按徽记、字带和晶核的实际坐标放置光帘，冻结帧或更换机位时不重排。
  function geometry(s) {
    const t = s.cycle ? state.tick + 32 : s.tick;
    const { style, flow, fade, decay, locking, burst, eye, tone, radius: R } = s,
      arr = [];
    if (!s.mist || s.quiet || !fade) return new Float32Array(arr);
    let tint = mix(tone, [1, 1, 1], 0.24),
      weight = fade * (1 + 0.27 * locking + 0.49 * burst) * sm(0.03, 0.3, Math.hypot(s.fw[0], s.fw[2]));
    const point = (a, r, h) => add(origin, [Math.cos(a) * r * R, h, Math.sin(a) * r * R]);
    function beam(p, h, w, a, k) {
      if (a < 0.001) return;
      arr.push(...p, ...add(p, [0, h, 0]), ...tint, a, w, k);
    }
    const group = (a, r, width, height, amount, count, id) => {
      const l = 0.5 + 0.5 * Math.cos(a + flow * 0.2 - 0.28),
        z =
          sm(6, 16, t - 2 * rand(id)) *
          (0.72 + 0.44 * l * l * l) *
          weight *
          cut(0.05 + rand(id) * 0.25, 0.87, decay);
      if (z <= 0) return;
      const wave = 0.7 + 0.3 * Math.sin(t * 0.152 + id * 0.737);
      beam(point(a, r, 0.032), height * (1.27 + 0.3 * wave), width * 1.65, 0.095 * z * amount, 1);
      beam(point(a, r, 0.031), height * 0.74, width, 0.115 * z * amount, 1);
      for (let j = 0; j < count; j++) {
        let k = id * 137 + j * 17,
          span = 10 + rand(k) * 18,
          age = t / span + rand(k + 1),
          u = age % 1,
          seed = Math.floor(age) * 3967 + k;
        let c = rand(seed + 2) * 2 - 1,
          angle = a + (width * c) / (R * r),
          rr = r + (rand(seed + 3) - 0.5) * 0.035;
        let h =
          height * (0.48 + 0.62 * rand(seed + 4)) * (1 - 0.4 * c * c) * (0.75 + 0.34 * u + 0.21 * locking);
        let alpha = z * amount * (0.075 + 0.19 * rand(seed + 5)) * Math.pow(Math.sin(Math.PI * u), 1.28);
        beam(point(angle, rr, 0.043), h, 0.009 + 0.031 * rand(seed + 6), alpha, 0);
        if (j % 4 === 0)
          beam(point(angle, rr, 0.048 + u * h * 0.84), 0.002, 0.012 + 0.023 * rand(seed + 8), alpha * 2.8, 2);
      }
    };
    if (style === 1) {
      for (let j = 0; j < 6; j++) {
        let a = -Math.PI / 2 + (j * TAU) / 6;
        group(a, 0.744, 0.292, 0.78, 1.2, 31, 21 + j);
        for (let k = -3; k <= 3; k++)
          group(a + Math.PI / 6 + k * 0.078, 0.681, 0.091, 0.6, 0.96, 9, 47 + j * 7 + k);
        group(a + Math.PI / 6, 0.502, 0.106, 0.414, 0.74, 10, 127 + j);
      }
    } else if (style === 2) {
      for (let j = 0; j < 4; j++) {
        let a = (j * TAU) / 4;
        group(a, 0.904, 0.184, 0.5, 1, 18, 131 + j);
        group(a, 0.55, 0.103, 0.65, 0.98, 14, 97 + j);
        group(a + Math.PI / 4, 0.621, 0.096, 0.36, 0.82, 8, 101 + j);
      }
    } else for (let j = 0; j < 8; j++) group((j * TAU) / 8, 0.945, 0.104, 0.31, 0.68, 9, 165 + j);
    for (let j = 0; j < (style === 1 ? 81 : 36); j++) {
      const a = (TAU * (j + rand(j))) / (style === 1 ? 81 : 36),
        u = (rand(318 + j) + t / (17 + 12 * rand(j))) % 1;
      const scale =
        weight *
        cut(0.0, 0.67, decay) *
        sm(3, 14, t) *
        Math.sin(u * Math.PI) *
        (0.12 + 0.7 * Math.pow(Math.max(0, Math.cos(a + 0.2 * flow - 0.3)), 6) + 0.3 * locking);
      beam(
        point(a, 0.94 + rand(j + 108) * 0.05, 0.044 + 0.36 * u),
        0.008,
        0.017 + 0.024 * rand(365 + j),
        scale,
        2
      );
    }
    // 释放后由各徽记抛出的余辉沿短弧飘散；余辉终止于边界内。
    if (!s.cycle && t >= 76 && t < 93) {
      let count = style === 1 ? 6 : 4,
        rr = style === 1 ? 0.744 : style === 2 ? 0.55 : 0.913;
      for (let j = 0; j < count * (style === 1 ? 15 : 10); j++) {
        let theta = (j * TAU) / count,
          seed = 6391 + j * 23,
          age = (t - 76 - 2.32 * rand(seed)) / (6 + 8.3 * rand(seed + 1));
        if (age < 0 || age > 1) continue;
        let u = 1 - (1 - age) ** 2,
          v = theta + (rand(seed + 2) - 0.5) * 0.46 * u,
          h = 0.052 + (rand(seed + 3) * 0.96 + 0.24) * (2 * age - age * age);
        let rrNow = rr + u * (rand(seed + 4) - 0.68) * 0.215;
        let pos = point(v, rrNow, h),
          p = point(v - 0.014 * (rand(seed + 2) - 0.5), rrNow, h - 0.038 * (1 - age));
        arr.push(
          ...p,
          ...pos,
          ...tint,
          fade * sm(0, 0.14, age) * cut(0.15, 1, age) * 0.9,
          0.023 + 0.048 * rand(seed + 5),
          2
        );
      }
    }
    return new Float32Array(arr);
  }

  const moments = () => [8, 40, 71.4, 76.7, 87.2];
  return { state, snap, geometry, moments, endTick };
}
