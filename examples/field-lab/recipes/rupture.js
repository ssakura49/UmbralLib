// 震荡：时间轴只用于复现画面，游戏接入时由调用方提供真实锚点和阶段。
import { add, sub, mul, dot, norm, cross, mix, clamp, sm, cut, hex, TAU, rand } from '../math.js';

export const views = ['侧全景', '侧近景', '俯视', '掠视', '第一人称', '迎面', '退场特写'];
const initial = {
  skill: 0,
  view: 0,
  day: 0,
  wall: 0,
  protection: 1,
  lighting: 1,
  sparks: 1,
  runes: 1,
  tick: 0,
  playing: false,
  route: 0,
  quiet: 0,
  water: 0,
  large: 0,
};
export function create(size, settings) {
  const state = { ...initial, ...settings };

  const origin = [-3.5, 0, -3.65];
  const endTick = () => (state.route === 3 ? 50 : 80);
  const moments = () =>
    state.route === 3 ? [10, 20, 28.4, 37.4, 41] : [10, 22, 28.4, 41.3, 56.8, 66.4, 71.6];
  // 第 20 刻接管预警；整数判伤含爆发后的第 12 刻，以后只抚平余痕，不再判伤。
  function nodes(t) {
    return Array.from({ length: 8 }, (_, i) => {
      let blast = 28 + 4 * i,
        a = t - blast,
        point = add(origin, [0, 0, (i + 1) * 1.75]);
      return {
        i,
        point,
        blast,
        a,
        start: blast - 8,
        wind: clamp((a + 8) / 8, 0, 1),
        live: a >= 0 && a < 13,
        healing: a >= 13 && a < 21.65,
        phase: t < 20 ? 'path' : a < 0 ? 'warning' : a < 2 ? 'impact' : a < 13 ? 'active' : 'spent',
      };
    });
  }
  function snap() {
    const { view, route, tick: t } = state,
      empty = route === 1,
      moving = route === 2,
      broken = route === 3 && t >= 40;
    const owner = add(origin, [moving ? -3.05 * sm(20, 39, t) : 0, 0, moving ? 0.86 * sm(22, 39, t) : 0]);
    const shift = state.large && !empty ? 4.46 * sm(26, 49, t) - 2.23 : 0;
    const target = add(origin, [shift, 0, 8.75]),
      points = nodes(t),
      front = +(view === 4),
      guard = state.protection * (front ? 1 : 0.22),
      fade = broken ? 0 : sm(0, 5, t) * cut(72, 78, t);
    const camera = (q, p, lens) => [add(origin, q), add(origin, p), lens];
    const cams = [
      camera([-9.15, 5.37, 14.18], [0, 0.62, 8.41], 0.434),
      camera([-5.86, 2.39, 10.62], [0, 0.8, 7.66], 0.395),
      camera([-0.06, 24, 7.4], [0, 0, 7.4], 0.197),
      camera([-4.18, 0.91, 15.65], [0, 0.69, 9.27], 0.4),
      [add(target, [0, 1.62, 0]), add(origin, [0, 0.51, 4.59]), 0.69],
      camera([0.32, 3.16, 18.8], [0, 0.16, 10.7], 0.435),
      camera([-3.75, 4.98, 13.58], [0, 0.05, 12.97], 0.303),
    ];

    const [eye, look, lens] = cams[view],
      fw = norm(sub(look, eye)),
      rt = norm(cross(fw, [0, 1, 0])),
      up = cross(rt, fw);
    if (broken)
      for (let p of points) {
        p.live = false;
        p.healing = false;
        p.phase = 'cancelled';
        p.wind = 0;
      }
    const active = broken ? [] : points.filter((c) => c.live).map((c) => c.i + 1),
      hits =
        empty || broken
          ? []
          : points.filter((c) => c.live && Math.hypot(...sub(c.point, target)) <= 1.3).map((c) => c.i + 1);
    let phase = broken
      ? '已中断'
      : t < 20
        ? '锁定路径 · ' + Math.ceil(20 - t) + ' 刻'
        : t < 28
          ? '首点蓄力 · ' + Math.ceil(28 - t) + ' 刻'
          : t < 57
            ? '爆破推进 · ' + Math.min(8, 1 + Math.floor((t - 28) / 4)) + ' / 8'
            : t < 69
              ? '余震仍在生效'
              : t < 78
                ? '裂纹抚平 · 已无伤害'
                : '已清空';
    return {
      ...state,
      origin,
      owner,
      target,
      points,
      phase,
      active,
      hits,
      fade,
      front,
      guard,
      eye,
      fw,
      rt,
      up,
      lens,
      size: size,
      body: +(!empty && !front),
      showOwner: 1,
      radius: 1.3,
      scaleBody: 1,
      stride: state.large ? Math.sin(0.99 * t) * sm(26, 31, t) * cut(45, 49, t) : 0,
      raise: sm(2, 18, t) * cut(18, 20, t) - 1.19 * sm(18, 20, t) * cut(20, 24, t),
      blur: 0,
      center: [0.5, 0.5],
      name: '震荡',
    };
  }
  function geometry(s) {
    const { tick: t, fade, owner, quiet, points } = s,
      arr = [];
    if (fade <= 0) return new Float32Array();
    const line = (a, b, w, c, k, type = 0) => {
      if (k * fade > 0.002) arr.push(...a, ...b, ...c, k * fade, w, type);
    };
    const dot = (p, w, c, k) => {
      line(p, p, w * 3.42, c, k * 0.22, 3);
      line(p, p, w, c, k, 2);
    };
    const ring = (c, a, r, y) => add(c, [Math.cos(a) * r, y, Math.sin(a) * r]);
    const ivory = hex('fff6c1'),
      gold = hex('ffbd43'),
      orange = hex('ff6218'),
      fire = hex('ff9626');
    // 施法者聚力下砸。地面亮纹自始至终以锁点为原点。
    if (t < 25) {
      const k = sm(0, 18, t) * cut(19.8, 24.5, t);
      for (let sign of [-1, 1]) {
        let fist = add(owner, [sign * 0.476, 1.15 + s.raise * 0.535, 0.57 + 0.091 * s.raise]);
        dot(fist, 0.164, gold, k * 1.21);
        if (!quiet && s.sparks)
          for (let j = 0; j < 23; j++) {
            let u = (rand(j + 31) + t * 0.083) % 1,
              theta = rand(j + 29) * TAU + sign * t * 0.193;
            const pos = (v) =>
              ring(fist, theta + v, 0.121 + 0.42 * (1 - v), (0.67 - 0.83 * rand(j + 24)) * (1 - v));
            line(pos(u - 0.15), pos(u), 0.018, j % 2 ? gold : orange, k * Math.sin(u * Math.PI), 1);
          }
        if (t > 17)
          line(
            add(origin, [sign * 0.48, 1.59, 0.51]),
            add(origin, [sign * 0.38, 0.02, 0.57]),
            0.13,
            orange,
            sm(17.7, 19.3, t) * cut(19.5, 21.5, t),
            1
          );
      }
    }
    for (let { i, point: c, a } of points) {
      const seed = i * 517;
      if (a < 0 && a >= -8) {
        const k = sm(-8, 0, a);
        for (let j = 0; j < (quiet ? 6 : 16); j++) {
          let theta = TAU * (j / 16) + 0.27 * rand(seed + j),
            r = 1.24 - 0.88 * k,
            h = 0.04 + 0.29 * k * rand(seed + j + 41);
          line(ring(c, theta, r + 0.23, h), ring(c, theta, r, 0.055), 0.021, gold, k * 0.86, 1);
        }
      }
      if (a < 0 || a >= 21) continue;
      const peak = cut(0, 2.7, a);
      // 近地横向爆光，接不等长的斜向断片。束尾离开地面后继续向上，避免回缩。
      dot(add(c, [0, 0.21, 0]), 0.28, ivory, peak * 1.74);
      for (let j = 0; j < (quiet ? 6 : 19) && a < 6.6; j++) {
        let n = j + seed,
          k0 = rand(n + 19) * 0.59,
          life = 2.33 + rand(n + 306) * 3.03,
          u = (a - k0) / life;
        if (u < 0 || u >= 1) continue;
        let angle = j * 2.4 + rand(n + 232),
          extent = 0.41 + rand(n + 15) * 1.39,
          h = 0.56 + rand(n + 172) ** 1.59 * 2.25;
        let pos = (v) =>
          add(ring(c, angle, 0.036 + extent * (0.08 + 0.67 * v), 0.05 + h * (1 - (1 - v) ** 2.6)), [
            0,
            0,
            0.43 * v,
          ]);
        let k = sm(0, 0.11, u) * cut(0.35, 1, u),
          f = pos(u),
          tail = pos(u ** 3.3),
          w = 0.025 + 0.096 * rand(n + 75);
        line(tail, f, w * 2.4, orange, 0.38 * k, 0);
        line(tail, f, w, gold, k * 1.23, 5);
        line(tail, f, 0.017, ivory, k * 0.87, 1);
        dot(f, 0.015, ivory, 0.75 * k);
      }
      if (quiet || !s.sparks) continue;
      // 起爆后向外翻起的短浪，扇段在扩散中解体，不再回缩。
      if (a < 4.56) {
        for (let j = 0; j < 14; j++) {
          let n = j + seed,
            theta = (j * TAU) / 14,
            r = 0.17 + (1.03 + 0.13 * rand(n + 631)) * (1 - Math.exp(-a * 0.91)),
            k = sm(0, 0.46, a) * cut(0.88, 4.56, a) * (0.5 + 0.59 * rand(n + 223));
          for (let m = 0; m < 5; m++) {
            let phi = theta + 0.057 * m,
              ht = 0.068 + 0.11 * rand(n + 4) * a;
            line(
              ring(c, phi, r, ht),
              ring(c, phi + 0.057, r + 0.02, ht + 0.026),
              0.042 + 0.048 * a,
              fire,
              k * 0.32
            );
            line(ring(c, phi, r, ht), ring(c, phi + 0.057, r + 0.02, ht + 0.026), 0.016, gold, k * 0.56);
          }
        }
      }
      // 碎石用斜面块，受光逐渐转暗。石屑轨迹按局部弹道计算，不跟着施法者移动。
      for (let j = 0; j < 13; j++) {
        const n = seed + j,
          u = (a - 0.061 * j) / (6.4 + rand(n + 81) * 5.75);
        if (u < 0 || u >= 1) continue;
        let r = 0.24 + rand(n + 23) * 1.19,
          theta = TAU * rand(n + 401),
          h = 0.26 + 1.61 * rand(n + 171) ** 2,
          turn = 0.54 * a + theta;
        let p = add(ring(c, theta, 0.27 * r + r * u, 0.087 + 4 * h * u * (1 - u)), [0, 0, 0.25 * u]);
        let size = (0.033 + 0.083 * rand(n + 125)) * cut(0.77, 1, u),
          v = mul([Math.cos(turn), Math.sin(turn), Math.sin(theta)], size * 0.65);
        line(
          sub(p, v),
          add(p, v),
          size,
          mix(hex('534b47'), hex('faac53'), 0.46 * cut(0.0, 6, a)),
          sm(0, 0.09, u),
          6
        );
      }
      for (let j = 0; j < 64; j++) {
        const n = seed + j,
          l = 4.3 + 6.89 * rand(n + 511),
          u = (a - rand(n + 393) * 1.53) / l;
        if (u < 0 || u >= 1) continue;
        const theta = j * 2.4 + i * 0.7,
          r = 0.51 + rand(n + 21) * 1.51,
          h = 0.31 + rand(n + 508) ** 2 * 1.92,
          k = sm(0, 0.1, u) * cut(0.36, 0.99, u);
        const pos = (v) =>
          add(ring(c, theta, r * (0.17 + 0.92 * v), 0.037 + h * (3.21 * v - 2.91 * v * v)), [0, 0, v * 0.31]);
        line(
          pos(Math.max(0, u - 0.094)),
          pos(u),
          0.012 + 0.014 * rand(410 + n),
          j % 4 ? gold : ivory,
          0.93 * k,
          1
        );
        dot(pos(u), 0.009 + 0.009 * rand(303 + n), j % 3 ? orange : gold, 0.91 * k);
      }
      for (let j = 0; j < 29; j++) {
        const n = j + seed,
          u = (a - 1.39 * rand(n + 931)) / (9 + 11.6 * rand(n + 341));
        if (u < 0 || u >= 1) continue;
        const theta = j * 2.4,
          r = (0.42 + rand(n + 392) * 1.03) * sm(0, 0.79, u),
          h = 0.062 + 0.68 * rand(n + 173) * u;
        const p = ring(c, theta, r, h),
          k = Math.sin(Math.PI * u) * cut(0.22, 1, u);
        line(p, p, 0.18 + 0.36 * u, mix(hex('87786a'), fire, cut(1, 4.79, a)), 0.235 * k, 3);
        if (j % 3 === 0) dot(p, 0.016, orange, 0.57 * k * cut(5, 12, a));
      }
    }
    return new Float32Array(arr);
  }

  return { state, snap, geometry, moments, endTick, nodes };
}
