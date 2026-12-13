// 吸血 磁力：时间轴只用于复现画面，游戏接入时由调用方提供真实锚点和阶段。
import { add, sub, mul, dot, norm, cross, mix, clamp, sm, cut, hex, TAU, rand } from '../math.js';

export const views = ['全景', '近景', '俯视', '掠视', '第一人称', '回望'];
const initial = {
  skill: 1,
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
  long: 0,
};
export function create(size, settings) {
  const state = { ...initial, ...settings };

  const origin = [-3.5, 0, 3.5],
    owner = add(origin, [2.5, 0, -3.65]);
  const endTick = () => (state.route === 3 ? 55 : state.long ? 241 : 85);
  const moments = () => (state.route === 3 ? [11, 28, 30, 34, 45] : [11, 28, 30, 34, state.long ? 235 : 75]);
  // 短演示截取前三个检查窗口，第 71 刻开始演示自然退场；完整时长从第 231 刻退场。
  function snap() {
    const { skill, view, route, tick: t } = state,
      mag = !!skill,
      full = !!state.long,
      empty = route === 1,
      blocked = route === 2,
      breakOff = route === 3;
    const stop = breakOff ? 44 : full ? 231 : 71,
      ended = t >= stop,
      clock = Math.min(t, stop),
      e = Math.max(0, t - stop),
      age = Math.max(0, clock - 30),
      power = sm(0.2, 30, clock),
      impact = age % 20,
      warning = +(t < 30),
      alive = !ended && t >= 30;
    const fade = sm(0, 5, t) * (breakOff ? +!ended : cut(7.65, 10, e)),
      flash = mag || warning ? 0 : cut(0.12, 4, impact) * cut(0, 3, e),
      uptime = warning ? 0 : (0.49 + 0.51 * sm(0, 2.5, age)) * (mag ? cut(8, 10, e) : cut(5, 9.66, e)),
      contact = alive && !empty ? cut(0, 4, impact) : 0;
    const heal = alive && !empty && !blocked && !mag ? cut(2, 7, impact) : 0,
      link = alive && !empty ? (mag ? (blocked ? 0 : 1) : +(impact < 7)) : 0;
    // 最后一次已经发出的血滴走完，不用新命中来维持退场。
    const residual = ended && !breakOff && !empty && !mag && impact + e < 7,
      remaining = ended && !breakOff && !empty ? cut(1, 4, impact + e) : 0;
    // 演示中的受术者会抵抗牵引，移动只用于观察方向与端点，不推算实战位移。
    const drag = mag && !blocked && !empty ? 0.8 * sm(0, 14, age) : 0,
      target = add(origin, [-1.78 + drag, 0, 0.61 - 0.28 * drag]);
    const camera = (q, p, lens) => [add(origin, q), add(origin, p), lens];
    const cams = [
      camera([0.14, 3.08, 8.24], [0, 0.57, -0.32], 0.366),
      camera([2.55, 2.22, 5.25], [-0.26, 0.58, -0.23], 0.318),
      camera([0.01, 11.4, 0.59], [0, 0.05, -0.45], 0.406),
      camera([0.4, 0.84, 7.82], [0, 0.64, 0], 0.261),
      [add(target, [0, 1.62, 0]), add(origin, [0.92, 0.3, -1.58]), 0.743],
      camera([-6.5, 3.68, -5.91], [0, 0.69, -0.75], 0.364),
    ];
    if (state.large) {
      cams[0] = camera([0, 5.35, 12.8], [0, 0.27, -0.89], 0.31);
      cams[2] = camera([0.01, 13.45, 0.62], [0, 0.06, -1], 0.325);
    }
    const [eye, look, lens] = cams[view],
      fw = norm(sub(look, eye)),
      rt = norm(cross(fw, [0, 1, 0])),
      up = cross(rt, fw),
      front = +(view === 4),
      guard = state.protection * (front ? 1 : 0.22);
    let phase = ended
      ? breakOff
        ? '已中断'
        : e >= 10
          ? '已清空'
          : e < 2.5
            ? '外缘断开'
            : e < 7.7
              ? mag
                ? '盘流坠入'
                : '雾滴回收'
              : mag
                ? '坑口闭合'
                : '雾心隐退'
      : warning
        ? '预警 · ' + Math.ceil(30 - t) + ' 刻后生效'
        : empty
          ? '空场 · 持续生效'
          : mag
            ? blocked
              ? '牵引免疫'
              : '持续牵引'
            : link
              ? heal
                ? '吸取 · 回复'
                : '吸取 · 已满血'
              : '血雾 · 持续生效';
    const moduleName = mag ? '磁力' : '吸血';
    return {
      ...state,
      origin,
      owner,
      target,
      phase,
      clock,
      e,
      age,
      stop,
      ended,
      warning,
      impact,
      link,
      heal,
      contact,
      residual,
      remaining,
      uptime,
      power,
      fade,
      flash,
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
      radius: 3,
      scaleBody: 1,
      stride: 0,
      raise: 0,
      blur: 0,
      center: [0.5, 0.5],
      name: moduleName,
    };
  }
  // 由固定的源刻和种子重建存量；回拖、暂停或切机位时不新生粒子。
  function geometry(s) {
    const {
        tick,
        clock,
        e,
        fade,
        skill: mag,
        origin: g,
        owner,
        target,
        impact: startBeat,
        age,
        link,
        contact,
        heal,
        quiet,
        warning,
        large,
        uptime,
      } = s,
      arr = [];
    if (fade <= 0) return new Float32Array();
    const beat = startBeat + e;
    const line = (a, b, w, c, k, type = 0) => {
      if (k * fade > 0.002) arr.push(...a, ...b, ...c, k * fade, w, type);
    };
    const dot = (p, w, c, k) => {
      line(p, p, w * 3.42, c, k * 0.22, 3);
      line(p, p, w, c, k, 2);
    };
    const locus = (a, r, h, c) => [c[0] + r * Math.cos(a), c[1] + h, c[2] + r * Math.sin(a)];
    const ice = hex('e9d7ff'),
      pale = hex('ffbbc2'),
      flame = hex('fa123d'),
      coral = hex('ff4058'),
      uv = hex('9961ff'),
      soft = hex('de99ff');
    const pigment = mag ? uv : flame,
      white = mag ? ice : pale;
    const fluid = (fn, n, w, c, gain, kind = 0) => {
      let a = fn(0);
      for (let i = 1; i <= n; i++) {
        let u = i / n,
          b = fn(u);
        line(a, b, w, c, gain(u), kind);
        a = b;
      }
    };
    const clouds = large ? 3 : 1;
    for (let cloud = 0; cloud < clouds; cloud++) {
      const center = cloud === 0 ? g : add(g, [cloud === 1 ? -4 : 4, 0, -2]),
        seed = cloud * 1.73,
        k = large ? 0.65 : 1;
      if (!warning && (s.sparks || quiet)) {
        // 同一条相位曲线决定盘面和碎屑。惯性下落时向内加速，尾部比头部略暗。
        if (mag) {
          let total = quiet ? 9 : large ? 24 : 52;
          for (let j = 0; j < total; j++) {
            let ttl = 22 + 9 * rand(13 + j),
              offset = rand(41 + j) * ttl,
              turn = Math.floor((age - offset) / ttl),
              life = age - offset - turn * ttl + e;
            if (life >= ttl || tick - life < 30) continue;
            let n = j + turn * 517 + cloud * 419,
              arm = ((j % 3) * TAU) / 3,
              scatter = (rand(n + 380) - 0.5) * (0.16 + 0.95 * rand(n + 303));
            const pos = (b) => {
              const q = b / ttl,
                lag = life - b,
                dt = Math.max(0, e - lag),
                w = cut(1.45, 8.35, dt),
                R = 2.82 - 2.28 * (q * 0.66 + 0.34 * q * q),
                r = 0.59 * cut(7.55, 9.96, dt) + (R - 0.59) * w;
              let a =
                (age + e * 0.52) * 0.035 +
                seed +
                arm +
                2.2 * Math.log(3.1 / (R + 0.21)) +
                scatter -
                0.035 * lag +
                0.026 * dt * dt;
              const height =
                0.012 +
                sm(0.535, 1.41, r) *
                  (0.112 +
                    0.065 * Math.exp(-(((r - 1.64) / 0.84) ** 2)) +
                    0.031 *
                      Math.sin(
                        ((age + e * 0.52) * 0.035 + seed + 0.026 * dt * dt) * 2 +
                          Math.cos(a) * 3 +
                          Math.sin(a) * 1.2 +
                          (R * 2) / 3
                      ) +
                    Math.sin(Math.PI * q) * (0.19 * rand(n + 327) - 0.067));
              return locus(a, r, height + 0.012, center);
            };
            let u = life / ttl,
              p = pos(life),
              gain =
                cut(6.6, 8.27, e) * k * sm(0.0, 0.14, u) * cut(0.8, 0.98, u) * (0.37 + 0.52 * rand(n + 262)),
              color = j % 4 === 0 ? ice : soft;
            dot(p, 0.007 + 0.013 * rand(n + 238), color, gain);
            for (let part = 0; part < 4; part++) {
              let x = pos(Math.max(0, life - (part + 1) * 0.3)),
                y = pos(Math.max(0, life - part * 0.3));
              line(x, y, 0.018, uv, gain * (1 - part / 4) * 0.68);
              if (part === 0) line(x, y, 0.009, ice, gain, 1);
            }
          }
        } else {
          // 悬在红弧旁的小液滴向上剥离，雾前的短丝随脉动向内。
          for (let j = 0; j < (quiet ? 12 : large ? 32 : 60); j++) {
            let ttl = 11 + 9 * rand(42 + j),
              offset = rand(451 + j) * ttl,
              turn = Math.floor((age - offset) / ttl),
              life = age - offset - turn * ttl + e;
            if (life >= ttl || tick - life < 30) continue;
            let n = j + turn * 89 + cloud * 149,
              u = life / ttl,
              a = TAU * rand(50 + n),
              h = 0.15 + 0.68 * rand(n + 249),
              base = 1.37 + 1.53 * rand(n + 134);
            const pos = (q) => {
              let shrink = cut(0.4, 9.55, Math.max(0, e - (u - q) * ttl));
              return locus(
                a + 0.17 * q,
                (base - (0.22 + rand(n + 61) * 0.62) * q) * shrink,
                (0.055 + h * q + 0.046 * Math.sin(q * 3)) * shrink,
                center
              );
            };
            let gain = k * sm(0, 0.27, u) * cut(0.43, 0.99, u) * (0.32 + 0.57 * rand(n + 81));
            dot(pos(u), 0.01 + 0.01 * rand(n + 1114), j % 4 === 1 ? pale : coral, gain);
            if (j % 5 === 2) line(pos(Math.max(0, u - 0.25)), pos(u), 0.019, flame, 0.75 * gain, 1);
          }
        }
      }
      // 预警期间，磁力的碎丝沿边缘俯冲；血雾只冒极低的短红弧。
      if ((s.sparks || quiet) && !s.ended) {
        for (let j = 0; j < (mag ? 12 : 8); j++) {
          const ph = (j * 0.618 + tick / (mag ? 16 : 21) + seed) % 1,
            theta = (TAU * (j + seed * 0.3)) / (mag ? 12 : 8) + tick * 0.029;
          let gain = k * Math.sin(ph * Math.PI) ** 2 * (warning ? 0.73 : 0.41) * (0.38 + 0.62 * s.power);
          const pos = (u) =>
            locus(
              theta + (mag ? 0.21 : 0.42) * u,
              2.96 - (mag ? 0.26 : 0.08) * u,
              (mag ? 0.52 : 0.16) * (1 - ph) * Math.sin(u * Math.PI) + 0.045,
              center
            );
          fluid(pos, 7, mag ? 0.025 : 0.029, pigment, (u) => gain * Math.sin(u * Math.PI) * 0.75);
          dot(pos(0.57), 0.014, white, gain);
        }
      }
      // 把原先边缘的碎弧依次拉入中心。各段有不同脱落时刻，既有存量不按帧重生。
      if (e > 0 && (s.sparks || quiet)) {
        const count = quiet ? 17 : large ? 44 : 81;
        for (let i = 0; i < count; i++) {
          const j = i + cloud * 101,
            delay = 0.12 + rand(j + 323) * 2.5,
            life = 4.2 + rand(164 + j) * 1.53,
            u = (e - delay) / life;
          if (u <= 0 || u >= 1) continue;
          const theta = (TAU * (i + 0.57 * rand(j + 91))) / count + seed + 0.025 * s.stop,
            r0 = 2.78 + 0.21 * rand(j + 60),
            tip = mag ? 0.49 : 0.016;
          const pos = (f) => {
            let q = Math.max(0, u - f),
              r = tip + (r0 - tip) * (1 - q ** 1.38),
              a =
                theta +
                (mag
                  ? 2.2 * Math.log((r0 + 0.21) / (r + 0.21)) + 0.31 * q
                  : 0.11 * Math.sin(3 * theta) * q + 0.2 * q);
            return locus(
              a,
              r,
              0.023 + Math.sin(q * Math.PI) * (0.08 + 0.37 * rand(j + 48)) * (mag ? sm(0.51, 1.3, r) : 1),
              center
            );
          };
          const gain = k * (0.31 + 0.78 * rand(j + 552)) * sm(0, 0.13, u) * cut(0.82, 1, u);
          let head = pos(0);
          dot(head, 0.009 + 0.014 * rand(j + 220), i % 3 ? pigment : white, gain);
          for (let j = 0; j < 6; j++) {
            line(pos((j + 1) * 0.014), pos(j * 0.014), 0.014, pigment, gain * (1 - j / 6));
          }
          line(pos(0.021), head, 0.012, white, gain * 0.93, 1);
        }
      }
    }
    // 只有服务端对应的实际结果才演示亮线。满血允许回流，免牵引时无紫色系带。
    if (link || s.residual) {
      const a = add(target, [0, 1.014, 0]),
        b = mag ? add(g, [0, 0.028, 0]) : add(owner, [0, 1.14, 0]);
      const flow = (u, j) => {
        let p = mix(a, b, u),
          sweep = Math.sin(Math.PI * u),
          angle = mag ? 4.8 * u - clock * 0.41 + j * 2.094 : 2.89 * u + j * 1.63 + clock * 0.114;
        if (mag)
          return add(p, [
            0.074 * sweep * Math.cos(angle),
            (0.127 * Math.sin(angle) + 0.106) * sweep,
            (-0.35 + 0.093 * Math.sin(angle)) * sweep,
          ]);
        return add(p, [
          0.17 * Math.sin(angle) * sweep,
          (0.22 + 0.221 * Math.cos(angle)) * sweep,
          (-0.42 + 0.24 * Math.sin(angle)) * sweep,
        ]);
      };
      for (let j = 0; j < (quiet ? 1 : mag ? 3 : 4); j++) {
        const head = mag ? (age * 0.115 + 0.333 * j) % 1 : clamp((beat + 0.64 - 0.39 * j) / 5.26, 0, 1),
          tail = mag ? 0 : clamp((beat - 1.85 - 0.44 * j) / 5.11, 0, 1),
          live = mag ? 0.64 : sm(0, 1.45, beat + 0.49) * cut(5.42, 7, beat);
        const alpha = (u) =>
          live *
          Math.sin(Math.PI * u) ** 0.43 *
          (mag ? 0.35 + 0.48 * Math.exp(-(((u - head) / 0.162) ** 2)) : 0.74);
        const pos = (u) => flow(mag ? u : tail + (head - tail) * u, j);
        if (!mag && head - tail < 0.001) continue;
        fluid(pos, 20, mag ? 0.029 : 0.042, pigment, (u) => alpha(u) * 0.84);
        fluid(pos, 20, mag ? 0.068 : 0.112, pigment, (u) => alpha(u) * 0.32, 3);
        let p = flow(head, j);
        dot(p, mag ? 0.024 : 0.047, white, 0.91 * live);
        line(flow(Math.max(0.0, head - 0.17), j), p, mag ? 0.017 : 0.034, white, live, 1);
        if (s.sparks && !quiet) {
          for (let i = 0; i < 13; i++) {
            let u = mag ? (head + rand(i + 431 * j)) % 1 : tail + (head - tail) * rand(i + 430 * j),
              pt = flow(u, j);
            let scatter = mag ? 0.076 : 0.17;
            let q = add(
              pt,
              mul([rand(i + 7 * j) - 0.5, rand(i + 32 * j) - 0.5, rand(i + j * 4 + 22) - 0.5], scatter)
            );
            dot(q, 0.009 + 0.012 * rand(i + 41 * j), i % 2 ? pigment : white, live * 0.79);
          }
        }
      }
    }
    if (!mag && (contact || s.remaining) && s.sparks && !quiet && !s.front) {
      for (let i = 0; i < 28; i++) {
        let theta = i * 2.4,
          base = add(target, [0, 0.56 + rand(i + 14) * 0.62, 0]),
          velocity = [0.14 * Math.cos(theta), 0.11 * (rand(i + 398) - 0.21), 0.14 * Math.sin(theta)];
        let p = add(base, mul(velocity, beat + 0.91));
        line(add(p, mul(velocity, -0.83)), p, 0.022, pigment, Math.max(s.remaining, contact), 1);
        dot(p, 0.016, i % 3 ? pigment : white, Math.max(s.remaining, contact) * 0.78);
      }
    }
    // 回复只出现在施法者，回流本身并不代表确实回血。
    const remHeal = heal || (s.residual && s.route !== 2 ? cut(2, 7, beat) : 0);
    if (remHeal) {
      for (let i = 0; i < 22; i++) {
        let a = i * 2.4 + beat * 0.19,
          r = (0.72 + 0.53 * rand(i + 179)) * cut(1.0, 7, beat);
        const p = locus(a, r, 0.105 + 0.105 * beat, owner);
        let u = locus(a - 0.39, r + 0.05, 0.082 + 0.085 * beat, owner);
        line(u, p, 0.042, coral, remHeal * 0.88, 1);
        dot(p, 0.023, pale, remHeal * 0.82);
      }
    }
    return new Float32Array(arr);
  }

  return { state, snap, geometry, moments, endTick };
}
