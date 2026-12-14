// 猎杀射线 裁决射线：时间轴只用于复现画面，游戏接入时由调用方提供真实锚点和阶段。
import { add, sub, mul, norm, cross, mix, clamp, sm, cut, hex, TAU, rand } from '../math.js';

export const views = ['侧视', '背视', '正面受击', '近距擦过', '角色受击', '高位背视', '撞点近景'];
const initial = {
  skill: 0,
  view: 0,
  day: 0,
  wall: 0,
  mode: 2,
  protection: 1,
  lighting: 1,
  tick: 0,
  playing: false,
};
export function create(size, settings) {
  const state = { ...initial, ...settings };
  const profiles = [
    {
      name: '猎杀射线',
      wind: 25,
      life: 6,
      hue: hex('ffe05a'),
      core: hex('fffce1'),
      outer: hex('ffac28'),
      story: '先追踪，最后 10 刻锁定',
      color: '#ffdf78',
    },
    {
      name: '裁决射线',
      wind: 22,
      life: 8,
      hue: hex('ffaa32'),
      core: hex('fff6de'),
      outer: hex('ff541b'),
      story: '起手定向，双股光带向前收束',
      color: '#ffa36d',
    },
  ];
  const poses = [
    [[2.74, 4.05, 10.9], [0.92, 1.74, 0.06], 0.361],
    [[-9.75, 3.72, 2.28], [-2.64, 1.93, 0.3], 0.468],
    [[3.15, 1.66, 0.18], [-5.98, 2.05, -0.01], 0.57],
    [[3.15, 1.66, 1.32], [-4.9, 1.95, 0.2], 0.565],
    [[0.93, 2.27, 4.98], [3.29, 1.32, 0], 0.338],
    [[-10.6, 6.35, 0.82], [-1.68, 2.34, 0], 0.48],
    [[0.88, 2.93, 2.58], [6.27, 1.62, 0.03], 0.425],
  ];

  const start = [-5.99, 2, 0],
    end = [6.59, 1.54, 0];
  function snap() {
    const { skill: v, view: cam, tick: t, mode } = state,
      P = profiles[v],
      age = t - P.wind;
    const drift = v ? 0 : cut(1, 15, t) * (-1.59 + 0.34 * Math.sin(0.37 * t));
    const goal = add(end, [0, -drift * 0.26, drift]);
    const charge = sm(-P.wind, -P.wind + 3, age) * (0.33 + 0.67 * sm(v ? -13 : -10, -0.55, age));
    const [eye, look, lens] = poses[cam],
      fw = norm(sub(look, eye)),
      rt = norm(cross(fw, [0, 1, 0])),
      up = cross(rt, fw);
    const impact = age >= 0 && age < 1,
      done = age >= P.life + 2;
    let phase =
      age < 0
        ? v
          ? age < -10
            ? '定向瞄准'
            : '压缩蓄能'
          : age < -10
            ? '追踪瞄准'
            : '锁定方向'
        : impact
          ? '贯通 · 单次结算'
          : age < 3.4
            ? '能量回落'
            : age < P.life
              ? '束身消散'
              : done
                ? '就绪'
                : '撞点余光';
    const body = Number(cam === 4),
      victim = Number(cam === 2 || cam === 4),
      near = cam === 3 && mode === 2,
      hit = cam === 2 && mode > 0;
    const blur =
      (hit || near) && age >= 0
        ? (hit ? 0.055 : 0.013) * (v ? 1.07 : 0.9) * cut(0.12, hit ? 2.6 : 1.6, age)
        : 0;
    return {
      ...state,
      ...P,
      age,
      drift,
      goal,
      charge,
      eye,
      fw,
      rt,
      up,
      lens,
      phase,
      impact,
      blur,
      body,
      victim,
      guard: state.protection * (cam === 2 ? 1 : cam === 3 ? 0.75 : 0),
      front: cam === 2 ? 1 : 0,
      verdict: v,
      origin: start,
      size: size,
      center: [0.5, 0.5],
    };
  }
  // 同一组种子决定光丝及碎光。逐帧回看、变速和换机位都不会重排粒子。

  // 以撞点为原点独立计算头尾距离。头部仍向外走，消散时只允许尾端追赶。
  function wallRay(i, t) {
    const k = 0.63 + rand(i + 2009) * 0.92,
      age = t + 0.085;
    const glide = 0.55 * (0.08 + (k * age) / (1 + 0.44 * age));
    const reach = (0.52 + 1.46 * rand(i + 405)) * sm(-0.08, 0.69, t);
    const tip = glide + reach,
      tail = glide + reach * sm(0.69, 3.04 + 0.31 * rand(i + 3012), t);
    return {
      tail,
      tip,
      width: (0.042 + 0.065 * rand(i + 335)) * (1 - 0.68 * sm(0.75, 3.2, t)),
      alpha: 1.22 * cut(0.53, 2.96 + 0.27 * rand(i + 380), t),
    };
  }
  function geometry(s) {
    const { verdict: v, origin: o, goal: g, charge: q, age: t, core, hue, outer, front } = s;
    const axis = norm(sub(g, o)),
      U = norm(cross([0, 0, 1], axis)),
      V = cross(axis, U);
    const point = (k, r = 0, ang = 0) =>
      add(mix(o, g, k), add(mul(U, r * Math.cos(ang)), mul(V, r * Math.sin(ang))));
    const list = [];
    function stroke(a, b, w, c, alpha, kind = 0) {
      if (alpha > 0.002) list.push(...a, ...b, ...c, alpha, w, kind);
    }
    function shard(p, d, l, w, c, a) {
      const tip = add(p, mul(d, l));
      stroke(p, tip, w * 3.1, c, a * 0.18, 1);
      stroke(p, tip, w, c, a, 1);
    }
    function fleck(p, w, c, a) {
      stroke(p, p, w * 2.3, c, a * 0.18);
      stroke(p, p, w, c, a, 2);
    }
    function band(p, q, w, c, a) {
      stroke(p, q, w, c, a, 4);
    }
    function spark(p, dir, len, w, c, a) {
      stroke(p, add(p, mul(dir, len)), w * 2.6, c, a * 0.16);
      stroke(p, add(p, mul(dir, len)), w, c, a);
    }
    if (t < 0) {
      // 预警线始终细；只在起点聚能，尾段不偷跑命中闪光。
      for (let i = 0; i < (v ? 32 : 14); i++) {
        let f = (((t / (v ? 8 : 6) + rand(i) * 2) % 1) + 1) % 1,
          theta = TAU * rand(109 + i) + f * (v ? 2.85 : 0.55),
          r = (1 - f) * (0.3 + 0.53 * rand(i + 330)) * (0.48 + 0.58 * q),
          k = 0.003 + (1 - f) * (0.045 + rand(i + 490) * 0.028);
        let a = point(k, r, theta),
          b = point(k * 0.8, r * 0.75, theta + (v ? 0.16 : 0.04));
        spark(
          a,
          norm(sub(b, a)),
          Math.min(0.18, Math.hypot(...sub(a, b))),
          0.016 + 0.021 * rand(i + 71),
          i % 3 ? hue : core,
          Math.sin(f * Math.PI) * q * 1.12
        );
      }
      if (v) {
        for (let j = 0; j < 3; j++)
          for (let i = 0; i < 23; i++) {
            let curl = (k) =>
              point(
                0.012 + 0.017 * k,
                (0.12 + 0.65 * k) * (0.53 + 0.5 * q) * (1 - 0.46 * sm(-2, 0, t)),
                t * 0.27 + (j * TAU) / 3 + 2.91 * k
              );
            stroke(
              curl(i / 23),
              curl((i + 1.28) / 23),
              0.035,
              outer,
              0.81 * Math.sin((Math.PI * i) / 23) * q
            );
          }
      }
    } else {
      // 猎杀：紧贴主轴的几束长细丝先掠过，再抽成极细的尾针。
      if (!v) {
        for (let i = 0; i < 11; i++) {
          const h = clamp(t * (0.22 + 0.06 * rand(i + 53)) + 0.94 * rand(i + 4) - 0.42, 0, 1),
            k = Math.min(0.998, h + 0.16 + 0.22 * rand(i + 65)),
            a = TAU * rand(i + 14) + t * 0.34,
            r = 0.073 + 0.159 * rand(i + 93);
          if (k > h)
            shard(
              point(h, r * Math.sin(Math.PI * h), a),
              norm(
                sub(point(k, r * Math.sin(Math.PI * k), a + 0.17), point(h, r * Math.sin(Math.PI * h), a))
              ),
              (k - h) * 12.58,
              0.012 + 0.019 * rand(i + 72),
              i % 3 ? hue : core,
              (0.66 + 0.55 * rand(i)) * cut(0.62, 3.8, t)
            );
        }
      } else if (t < 8) {
        // 两条错相主带、同一带边的细丝和薄辉分开走。后段越拧越开，退场沿束轴推进。
        const roll = sm(0.05, 3.75, t),
          edge = 0.201 * t - 0.337;
        for (let j = 0; j < 2; j++) {
          const pos = (f, side = 0) => {
            let a =
              TAU * (1.89 * f + 0.49 * f * f) -
              t * 1.31 +
              j * 2.23 +
              0.49 * Math.sin(13 * f - t * 1.4 + j * 1.67) +
              0.195 * Math.sin(28 * f - 2.33 * t + j * 2.09);
            const fold = 0.25 * Math.sin(36 * f - t * 3.2 + j) + 0.118 * Math.cos(73 * f - 5 * t),
              taper = 0.23 + 0.77 * Math.pow(Math.max(0, Math.sin(Math.PI * f)), 0.47);
            let radius =
              (0.095 + (0.235 + 0.53 * f) * roll) *
              (0.7 + 0.38 * f) *
              (0.89 + 0.2 * Math.sin(f * 11 - 1.1 * t + j * 1.25) + fold * 0.54) *
              taper *
              (j ? 0.86 : 1.12);
            radius *= 0.35 + 0.65 * sm(0.03, 0.68, f);
            radius *= 1 + side * (0.13 + 0.095 * Math.sin(f * 41 - t * 3.6));
            a += side * (0.16 + 0.34 * Math.cos(25 * f - t * 1.98 + j) + fold * 0.44);
            return point(f, radius, a);
          };
          const steps = 178;
          for (let k = 0; k < steps; k++) {
            const u = k / steps,
              f = (k + 1.56) / steps;
            if (u < edge - 0.35) continue;
            let crest = 0.5 + 0.5 * Math.sin(28 * u - t * 2.44 + j * 2.2 + 0.39 * Math.cos(u * 62 - 4 * t));
            const melt = sm(edge - 0.32, edge + 0.065, u) * cut(4.3 + u * 1.74, 5.75 + u * 2.25, t);
            const gain =
              (0.22 + 0.67 * sm(0.24, 2.35, t)) *
              (0.68 + 0.37 * crest) *
              melt *
              (j ? 0.85 : 1) *
              (s.view === 1 ? 0.78 : 1);
            if (gain < 0.006) continue;
            const w =
              (0.042 + 0.12 * crest) * (0.69 + 0.41 * u) * (0.73 + 0.27 * Math.sin(45 * u - 3.4 * t + j));
            const a = pos(u),
              b = pos(f);
            // 橙红薄纱在亮边之间扭转，间隙透出背景而非双条实心管。
            const sheer = 0.12 * (0.5 + 0.5 * Math.sin(24 * u - 2.91 * t + j)) * gain;
            if (sheer > 0.006) band(pos(u, 0.52), pos(f, 0.52), 0.19 + 0.14 * crest, outer, sheer);
            band(a, b, w * 3.4 + 0.043, outer, gain * 0.115);
            band(a, b, w * 1.43, outer, gain * 0.48);
            band(a, b, w * 0.47 + 0.007, hue, gain * 0.61);
            for (const edgeSide of [-1, 1]) {
              let p = pos(u, edgeSide),
                q = pos(f, edgeSide);
              band(p, q, w * 1.04, outer, gain * 0.14);
              band(
                p,
                q,
                0.013 + 0.017 * crest,
                edgeSide < 0 ? hue : core,
                gain * (edgeSide < 0 ? 0.42 : 0.26) * (0.59 + 0.41 * Math.cos(u * 39 - t * 2.67 + j))
              );
            }
          }
        }
        // 发射口的弯月状气浪沿法面张开，随源头先衰减，不画瞄准法阵。
        for (let i = 0; i < 104; i++) {
          let arc = (x) =>
            point(
              0.024 + 0.012 * t + 0.009 * Math.cos(x * 3 + t),
              (0.18 + 0.67 * sm(0, 3.9, t)) * (1 + 0.021 * Math.sin(x * 5 - t)),
              x
            );
          let a = (i * TAU) / 104,
            l = (0.5 + 0.5 * Math.cos(2 * a - t * 1.86)) * sm(0, 0.72, t) * cut(0.9, 4.4, t);
          band(arc(a), arc(a + 0.092), 0.171, outer, 0.18 * l);
          band(arc(a), arc(a + 0.092), 0.033, hue, 0.43 * l);
        }
      }
      // 光带解体成成簇细粒。脱落先后与螺旋收尾共用推进方向。
      for (let i = 0; i < (v ? 1730 : 152); i++) {
        let u = rand(i + 381) * 0.967 + 0.015,
          l = t - (v ? 1.33 : 1.26) - u * (v ? 4.42 : 1.32) - rand(i + 200) * 1.13;
        if (l <= 0) continue;
        const a = rand(i + 119) * TAU,
          r = (0.037 + rand(i + 190) * 0.186) * l + 0.045,
          cell = 0.68 + 0.32 * Math.cos(u * 39.4 + 1.2);
        let p = point(Math.min(0.993, u + 0.011 * l), r * cell, a);
        p[1] -= 0.009 * l * l;
        let amp = sm(0, 0.35, l) * cut(0.52, v ? 3.8 : 2.6, l) * (0.35 + 0.79 * rand(i + 301)) * cell;
        fleck(p, 0.007 + 0.017 * rand(i + 101), i % 3 ? hue : core, amp);
      }
      // 实墙只向入射半空间溅射；先出尖长亮片，随后崩出热屑，粉尘最后退。
      const normal = [-1, 0, 0];
      for (let i = 0; i < (v ? 21 : 16); i++) {
        const a = (TAU * (i + rand(960 + i) * 0.92)) / (v ? 21 : 16),
          vec = norm([-0.16 - 1.78 * rand(i + 1033), Math.cos(a), Math.sin(a)]);
        const { tail, tip, width, alpha } = wallRay(i, t);
        const p = add(add(g, mul(normal, 0.05)), mul(vec, tail));
        if (p[1] + vec[1] * (tip - tail) > 0.015) shard(p, vec, tip - tail, width, i % 3 ? hue : core, alpha);
      }
      for (let i = 0; i < (v ? 190 : 148); i++) {
        let life = t - rand(i + 432) * (v ? 1.26 : 0.83);
        if (life < 0) continue;
        const a = TAU * rand(i + 210),
          ca = Math.cos(a),
          sa = Math.sin(a),
          dx = -(0.15 + 1.6 * rand(i + 708));
        let vec = norm([dx, ca, sa]);
        let speed = 0.16 + 0.84 * rand(i + 914),
          r = 0.035 + (speed * life) / (1 + 0.12 * life);
        // 短屑保留弹道下坠；长度衰减同样从内侧开始。
        const span = 0.12 + 0.59 * rand(i + 142),
          strokeLen = span * (0.04 + 0.96 * cut(0.06, 2.7, life));
        let f = add(g, mul(vec, r + (i % 3 ? span - strokeLen : 0)));
        f[1] -= 0.018 * life * life;
        vec[1] -= 0.036 * life;
        let dt = cut(1.2, (v ? 8 : 6) * (0.64 + 0.42 * rand(i + 400)), life) * (0.55 + 0.69 * rand(i + 641));
        if (f[1] + Math.min(0, vec[1] * strokeLen) > 0.025) {
          if (i % 3)
            shard(
              f,
              vec,
              strokeLen,
              0.016 + 0.044 * rand(i + 333),
              i % 4 === 0 ? core : i % 2 ? hue : outer,
              dt
            );
          else fleck(f, 0.012 + 0.025 * rand(i + 401), i % 2 ? core : hue, dt);
        }
      }
      for (let i = 0; i < 27; i++) {
        const a = i * 2.41,
          life = t - rand(i + 800) * 1.17;
        if (life <= 0) continue;
        const p = add(g, [
          -0.22 - 0.22 * life * rand(i + 133),
          Math.cos(a) * (0.23 + 0.12 * life) + life * 0.045,
          Math.sin(a) * (0.25 + 0.22 * life),
        ]);
        stroke(
          p,
          p,
          0.32 + 0.186 * life,
          [0.94, 0.72, 0.5],
          (0.042 + 0.038 * rand(216 + i)) * sm(0.03, 1.81, life) * cut(2, v ? 9.5 : 7.85, t),
          3
        );
      }
      // 角色命中在同一束轴上的头盔前缘触发。相机正面也观察这一团碎光，擦过不补命中。
      if (s.victim) {
        const contact = point((2.877 - o[0]) / (g[0] - o[0]));
        for (let i = 0; i < (v ? 82 : 57); i++) {
          const age = t + 0.09 - rand(i + 531) * 0.53;
          if (age <= 0) continue;
          const theta = i * 2.4 + rand(139 + i) * 1.55,
            dir = norm([-0.12 - 0.96 * rand(735 + i), Math.sin(theta), Math.cos(theta)]);
          let speed = 0.119 + rand(i + 366) * 0.68,
            d = 0.068 + (age * speed) / (1 + 0.28 * age),
            p = add(contact, mul(dir, d));
          p[1] -= 0.023 * age * age;
          const amp = (0.81 + 0.52 * rand(i + 264)) * cut(0.57, 2.3 + rand(i + 456) * (v ? 3 : 2), age);
          let w = (0.014 + 0.031 * rand(i + 391)) * (front ? 0.52 : 1),
            c = i % 4 ? (i % 2 ? hue : outer) : core;
          if (i % 3 === 1) fleck(p, w, c, amp);
          else shard(p, dir, (0.045 + 0.43 * rand(i + 901)) * cut(0.22, 3.1, age), w, c, amp);
        }
      }
      for (let i = 0; i < (v ? 19 : 10); i++) {
        const a = i * 2.4,
          life = t / (v ? 4 : 2.7),
          k = 0.08 + 0.14 * life;
        const p = point(0.006, k, a),
          q = point(0.01 + 0.057 * life, k + 0.33 * life, a + 0.22);
        stroke(p, q, 0.046, hue, 0.6 * cut(0.06, 0.9, life));
      }
      for (let i = 0; i < (v ? 86 : 26); i++) {
        const a = TAU * rand(3081 + i),
          life = t - rand(3009 + i) * 0.55;
        if (life <= 0) continue;
        const r = ((0.15 + 0.89 * rand(i + 2041)) * life) / (1 + 0.51 * life),
          p = point(0.014 + 0.047 * life * rand(i + 5001), r, a);
        fleck(
          p,
          0.012 + 0.022 * rand(i + 2917),
          i % 3 ? hue : core,
          sm(0, 0.32, life) * cut(0.54, 2.23 + rand(i + 3743) * 1.57, life)
        );
      }
    }
    return new Float32Array(list);
  }

  const endTick = () => profiles[state.skill].wind + 15;
  const moments = () => {
    const p = profiles[state.skill];
    return [7, p.wind - 1.5, p.wind, p.wind + 2.65, p.wind + p.life - 1.65];
  };
  return { state, snap, geometry, moments, endTick, wallRay };
}
