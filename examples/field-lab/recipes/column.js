// 翠玉之光：时间轴只用于复现画面，游戏接入时由调用方提供真实锚点和阶段。
import { add, sub, mul, norm, cross, clamp, sm, cut, hex, TAU, rand } from '../math.js';

export const views = ['全景', '近景', '俯视', '光源', '第一人称', '仰视'];
const initial = {
  skill: 0,
  view: 0,
  day: 0,
  wall: 0,
  protection: 1,
  lighting: 1,
  sparks: 1,
  runes: 1,
  tick: 185,
  playing: false,
};
export function create(size, settings) {
  const state = { ...initial, ...settings };

  // 单目标、平地。固定路线，先等首击，冲出光柱再停下，最后折返。每个目标只跟一柱。
  const motion = [
    [0, -2.95],
    [38, -2.95],
    [58, 2.95],
    [83, 2.95],
    [104, -3.15],
    [123, -3.15],
    [140, 1.95],
    [157, 1.95],
    [169, -1.65],
    [201, -1.65],
  ];
  function pos(t) {
    for (let i = 1; i < motion.length; i++) {
      let [p, x] = motion[i - 1],
        [q, y] = motion[i];
      if (t <= q) return x + ((y - x) * (t - p)) / (q - p);
    }
    return -1.65;
  }
  const timeline = [0, 1].map((skill) => {
    let a = [],
      x = skill ? 0 : pos(0),
      hits = 0,
      last = -100;
    for (let t = 0; t <= 201; t++) {
      let target = skill ? 0 : pos(Math.min(189, t)),
        speed = (4.317 * 0.9) / 20;
      if (t < 190) x += clamp(target - x, -speed, speed);
      const inside = Math.abs(x - target) < 0.4 + 0.3,
        check = t >= 30 && t < 190 && t % 10 === 0;
      if (check && inside) {
        last = t;
        hits++;
      }
      a.push({ x, target, check, inside, hits, last, mult: hits ? Math.min(12, 2 ** (hits - 1)) : 0 });
    }
    return a;
  });
  function snap() {
    let { tick: t, skill, view } = state;
    const list = timeline[skill],
      f = Math.floor(t),
      k = t - f,
      u = list[f],
      v = list[f + 1];
    const x = u.x + (v.x - u.x) * k,
      px = u.target + (v.target - u.target) * k;
    const foot = [x, 0, 0],
      target = [px, 0, 0],
      delta = px - x,
      age = t - 30,
      live = t >= 30 && t < 190,
      contact = t - u.last,
      hit = live && contact < 5;
    const pulse = hit ? cut(0.35, 5, contact) : 0,
      power = u.mult / 12,
      fade = clamp(t / 6, 0, 1) * clamp((200 - t) / 10, 0, 1),
      charge = sm(0, 30, t),
      impact = pulse * (0.52 + 0.48 * power);
    const focus = x * 0.53 + px * 0.47;
    const cams = [
      [[2.15, 5.1, 15.8], [0, 5.98, 0], 0.474],
      [[focus - 3.55, 2.51, 5.74], [focus, 1.54, 0], 0.343],
      [[focus - 0.18, 6.45, 3.4], [focus, 0.09, 0], 0.36],
      [[x - 2.48, 11.26, 4.6], [x, 11.7, 0], 0.365],
      [[px, 1.62, 0.02], [px - 0.17, 1.08, -2.65], 0.701],
      [[focus - 1.3, 1.07, 4.6], [focus, 5.14, 0], 0.817],
    ];
    const [eye, look, lens] = cams[view],
      fw = norm(sub(look, eye)),
      rt = norm(cross(fw, [0, 1, 0])),
      up = cross(rt, fw);
    const phase =
      t < 30
        ? t < 23
          ? '锁定预警'
          : '即将生效'
        : t >= 190
          ? t >= 200
            ? '结束'
            : t < 191.8
              ? '光核破碎'
              : t < 197
                ? '束身解体'
                : '残光落定'
          : hit
            ? '命中 · ' + u.mult + '×'
            : u.inside
              ? '接触 · 等待判定'
              : '已脱离 · 继续追踪';
    return {
      ...state,
      ...u,
      foot,
      target,
      delta,
      age,
      live,
      contact,
      pulse,
      power,
      impact,
      fade,
      charge,
      phase,
      eye,
      fw,
      rt,
      up,
      lens,
      body: +(view !== 4),
      front: +(view === 4),
      size: size,
      guard: state.protection * (view === 4 ? 1 : 0.15),
      center: [0.5, 0.5],
      blur: 0,
      wind: 30,
      name: '翠玉之光',
    };
  }
  function geometry(s) {
    const { foot: g, age, fade, impact, tick: t, contact, pulse, power, target } = s;
    const list = [],
      mint = hex('69ffd2'),
      leaf = hex('9dff5b'),
      light = hex('efffdb'),
      deep = hex('17ed86');
    if (!s.sparks || fade <= 0 || s.front > 0.5) return new Float32Array(0);
    function line(a, b, w, c, k, mode = 0) {
      if (k * fade > 0.001) list.push(...a, ...b, ...c, k * fade, w, mode);
    }
    function pos(h, r, angle, p = g) {
      return add(p, [r * Math.cos(angle), h, r * Math.sin(angle)]);
    }
    function fleck(p, w, c, a) {
      line(p, p, w * 3.35, c, a * 0.17, 3);
      line(p, p, w, c, a, 2);
    }
    const live = age >= 0,
      E = live ? 1 + 0.21 * impact : 0.18 + 0.21 * s.charge,
      mod = (x) => x - Math.floor(x);
    // 冻结最后一批发射样本，碎片用同一初始位置和速度计算，不在退场时循环重生。
    const e = Math.max(0, t - 190),
      source = Math.min(t, 190),
      top = cut(0.0, 1.34, e);
    if (e > 0) {
      // 光球裂片：沿球面法向飞散，片面各自翻滚。重力只改变高度，半径单调增加。
      for (let i = 0; i < 26; i++) {
        const age = e - 0.16 - 0.51 * rand(i + 5240);
        if (age <= 0) continue;
        const k = sm(0, 0.38, age) * cut(1.12 + rand(i + 7921) * 1.5, 4.1 + rand(i + 2344) * 3.7, age);
        if (k < 0.002) continue;
        const a = i * 2.4 + rand(i + 1732),
          v = rand(i + 1502) * 1.84 - 0.92,
          z = Math.sqrt(1 - v * v),
          d = 0.158 + ((0.25 + 0.49 * rand(i + 3147)) * age) / (1 + 0.21 * age);
        const c = pos(12 + d * v - 0.042 * age * age, d * z, a),
          spin = i + age * (rand(i + 532) * 1.42 - 0.67),
          l = 0.064 + 0.123 * rand(i + 4835),
          w = l * (0.18 + 0.41 * Math.abs(Math.sin(i * 0.67 + age * 0.85)));
        const axis = mul(
          [Math.cos(spin) * Math.cos(a), Math.sin(spin), Math.cos(spin) * Math.sin(a)],
          l * 0.65
        );
        const hue = i % 4 === 0 ? light : i % 4 === 1 ? leaf : mint;
        line(c, c, l * 2.3, deep, 0.22 * k, 3);
        line(sub(c, axis), add(c, axis), w, hue, k * (0.9 + 0.25 * Math.cos(spin)), 5);
      }
      // 核外迸出的短芒：前端持续外移，后端追上，避免消散时把尖端拉回光源。
      for (let i = 0; i < 39; i++) {
        const a = i * 2.4 + 0.3 * rand(i + 4243),
          age = e - 0.25 - 0.46 * rand(i + 2349);
        if (age <= 0) continue;
        const b = rand(4351 + i) * 1.76 - 0.88,
          h = Math.sqrt(1 - b * b),
          f = (u) => 0.13 + (u * (0.52 + rand(7117 + i) * 0.78)) / (1 + 0.32 * u);
        const p = (u) => pos(12 + f(u) * b - 0.034 * u * u, f(u) * h, a),
          tail = Math.max(0, age - 0.67 * cut(0.71, 3.4, age));
        const gain = sm(0, 0.39, age) * cut(0.6, 2.8 + rand(i + 2236) * 2.1, age);
        line(p(tail), p(age), 0.023, i % 2 ? mint : leaf, gain * 0.69, 1);
        fleck(p(age), 0.012 + rand(2733 + i) * 0.014, light, gain * 0.84);
      }
      // 束身沿轴解体。每段只释放一次，短尾从后追近亮头，落地不再触发冲击。
      for (let i = 0; i < 196; i++) {
        let y = (11.92 * (i + rand(i + 3401))) / 196,
          age = e - (0.84 + (12 - y) * 0.434) + 0.49 * (rand(i + 6504) - 0.5);
        if (age <= 0) continue;
        let a = i * 2.4 + rand(i + 1432),
          v = 0.076 + 0.31 * rand(2983 + i),
          dy = 0.106 + 0.355 * rand(5271 + i),
          f = (u) => u / (1 + 0.22 * u);
        const p = (u) => pos(Math.max(0.028, y - dy * f(u) - 0.026 * u * u), 0.034 + v * f(u), a + 0.14 * u),
          q = p(age),
          gain = sm(0, 0.28, age) * cut(0.55, 2.23 + 2.27 * rand(1301 + i), age) * sm(0.01, 0.26, q[1]);
        const partial = Math.max(0, age - (0.31 + 0.74 * rand(7128 + i)) * cut(0.6, 3.35, age));
        line(p(partial), q, 0.013 + 0.023 * rand(4606 + i), i % 2 ? mint : leaf, gain * 0.89, 1);
        if (i % 3) fleck(q, 0.013 + 0.022 * rand(2441 + i), i % 4 ? mint : light, gain * 0.86);
      }
    }
    // 松散的翠绿色薄片向下收尖。错开相位，避免束身变成等距螺旋。
    for (let i = 0; i < 55; i++) {
      const v = 0.011 + 0.019 * rand(821 + i),
        f = mod(rand(i + 233) + source * v) + e * v,
        h = 11.96 - f * 11.91;
      let a = rand(119 + i) * TAU + t * 0.033 + i * 2.4,
        r = (0.13 + 0.27 * rand(i + 581)) * (live ? 1 : 0.67),
        len = 0.16 + 0.98 * rand(934 + i);
      if (f >= 1) continue;
      const k =
          cut(0.84 + (12 - h) * 0.434, 2.52 + (12 - h) * 0.434, e) *
          E *
          (0.39 + 0.74 * rand(i + 2461)) *
          sm(0, 0.055, f) *
          cut(0.94, 1, f),
        w = 0.009 + 0.034 * rand(i + 188);
      const head = pos(h, r * (0.68 + 0.13 * Math.sin(a + h)), a),
        tail = pos(Math.min(11.99, h + len), r * 1.16, a + 0.42);
      if (i % 3 === 0) {
        line(tail, head, w * 2.6, deep, k * 0.17, 1);
        line(tail, head, w, i % 2 ? mint : leaf, k * 0.71, 1);
      } else if (i % 3 === 1) {
        fleck(pos(h, r * 1.64, a), 0.015 + 0.026 * rand(i + 460), i % 2 ? mint : light, k);
      } else {
        line(tail, head, w * 0.56, mint, k * 0.39);
        fleck(head, w * 0.72, light, k * 0.86);
      }
    }
    // 上端接近球形的流体外沿，三段亮弧内聚，向下导入主束。
    for (let i = 0; i < 3; i++) {
      let arc = (u) => {
        let a = (i * TAU) / 3 + t * 0.113 + u * 2.34,
          r = (live ? 0.42 : 0.27) * (0.87 + 0.08 * Math.sin(t * 0.4 + 4 * u)) * (1 - sm(0.49, 1, u));
        return pos(12.28 - 1.02 * u * u, r, a);
      };
      for (let k = 0; k < 28; k++) {
        const u = k / 28,
          a = arc(u),
          b = arc(u + 0.054),
          gain = top * Math.sin(u * Math.PI) * (0.58 + 0.31 * Math.cos(8 * u - t * 0.65)) * E;
        line(a, b, 0.049, leaf, gain * 0.38);
        line(a, b, 0.014, mint, gain * 0.82);
      }
    }
    for (let i = 0; i < 32; i++) {
      let f = mod(rand(593 + i) + source * 0.034) + e * 0.034,
        a = i * 2.4 + t * 0.047;
      if (f >= 1) continue;
      fleck(
        pos(12.04 + 0.46 * Math.sin(a * 2) * (1 - f), 0.89 * (1 - f) + 0.11, a),
        0.012 + 0.026 * f,
        mint,
        top * E * Math.sin(f * Math.PI) * 0.75
      );
    }
    // 撞地火花与受击碎光分离。落地粒子保留各自的出生点，光柱移走也不整团平移。
    if (live)
      for (let i = 0; i < 57; i++) {
        let span = 4.1 + rand(i + 789) * 4.6,
          l = mod(rand(1304 + i) + age / span) * span;
        if (l > age || t - l >= 190) continue;
        let from = [timeline[s.skill][Math.min(189, Math.floor(t - l))].x, 0.045, 0],
          a = i * 2.4 + rand(i + 675),
          r = 0.048 + 0.113 * l * (0.34 + rand(i + 261)),
          h = (0.09 + 0.19 * rand(i + 175)) * l * (1 - l / span);
        let q = pos(h, r, a, from),
          alpha = cut(0.12, 0.99, l / span) * (0.44 + 0.67 * rand(i + 536));
        fleck(q, 0.013 + 0.024 * rand(i + 12), i % 2 ? leaf : mint, alpha);
        if (i % 3 === 0 && l < 3) line(pos(h * 0.67, r * 0.61, a, from), q, 0.023, light, alpha * 0.73, 1);
      }
    if (contact < 5 && s.live) {
      for (let i = 0; i < 42; i++) {
        let l = contact + 0.14 - rand(317 + i) * 0.7;
        if (l < 0) continue;
        let q = l / (1 + l * 0.22),
          a = i * 2.4 + rand(371 + i),
          r = 0.14 + q * (0.17 + 0.36 * rand(115 + i)),
          h = 1.59 + (0.69 * rand(372 + i) - 0.39) * q - 0.054 * l * l;
        const at = [timeline[s.skill][s.last].target, 0, 0],
          head = pos(h, r, a, at),
          tail = pos(h + 0.063 * l, r * 0.68, a, at),
          k = (0.67 + 0.44 * power) * cut(0.43, 4.8, l) * (s.front ? 0.23 : 1);
        if (i % 3) line(tail, head, 0.016 + 0.026 * rand(633 + i), i % 2 ? mint : leaf, k, 1);
        else fleck(head, 0.03, light, k);
      }
    }
    return new Float32Array(list);
  }

  const endTick = () => 200;
  const moments = () => [19, 30, state.skill ? 50 : 60, state.skill ? 70 : 71, 191.85];
  return { state, snap, geometry, moments, endTick };
}
