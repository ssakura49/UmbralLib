// 烈焰 剧毒：时间轴只用于复现画面，游戏接入时由调用方提供真实锚点和阶段。
import { add, sub, norm, cross, mix, clamp, sm, cut, hex, TAU, rand } from '../math.js';

export const views = ['全景', '近景', '俯视', '掠视', '第一人称', '跟拍'];
const initial = {
  skill: 1,
  view: 5,
  day: 0,
  wall: 0,
  protection: 1,
  lighting: 1,
  sparks: 1,
  runes: 1,
  tick: 0,
  playing: false,
  route: 1,
  quiet: 0,
  water: 0,
  large: 0,
};
export function create(size, settings) {
  const state = { ...initial, ...settings };

  const origin = [-3.25, 0, 3.75];
  const endTick = () => (state.skill ? 100 : 64);
  const routeNames = [
    ['完整施放', '预警取消', '半途打断'],
    ['移动折返', '站定观察', '瞬移断雾'],
  ];
  const moments = () =>
    state.skill
      ? [4, 20, 42, 60, 93]
      : state.route === 1
        ? [1, 7, 12, 16, 22]
        : state.route === 2
          ? [12, 20, 28, 34, 40]
          : [14, 20, 35, 48, 53.5];
  const where = (t, route) => {
    let a = clamp(t, 0, 90);
    let dx =
      route === 1
        ? 0
        : route === 2
          ? a < 42
            ? -2.85
            : 3.65
          : -1.96 + 4.05 * sm(9, 40, a) - 3.62 * sm(45, 81, a);
    return add(origin, [dx, 0, route === 0 ? 0.42 * Math.sin(0.09 * a) : 0]);
  };
  function snap() {
    const { tick: t, skill, view, route } = state,
      toxin = skill === 1,
      stop = toxin ? 90 : [51, 13, 34][route],
      e = Math.max(t - stop, 0),
      clock = Math.min(stop, t),
      ended = t >= stop,
      fade = cut(0, 10, e),
      warning = !toxin && (t < 20 || stop < 20),
      power = sm(0, 19.75, clock);
    const radius = toxin ? 3 : warning ? 0.8 : Math.min(10, (clock - 20) / 3),
      target = toxin ? where(clock, route) : origin;
    const age = toxin ? clock : clock - 20,
      flash = toxin ? 0 : warning ? 0 : cut(0.15, 4.75, age),
      stride =
        toxin && route === 0
          ? Math.sin(clock * 0.48) *
            clamp((where(clock + 0.1, route)[0] - where(clock - 0.1, route)[0]) * 34, -1, 1)
          : 0;
    const raise = toxin ? 0 : power * cut(0.25, 4.5, age) * fade;
    const scaleBody = state.large ? 1.8 : 1,
      nozzle = toxin ? (state.large ? 0.16 : 0.1) : +clamp(0.58 * 1.95 * scaleBody, 0.22, 1.7).toFixed(2);
    const cam = (a, b, l = 1) => [add(origin, a), add(origin, b), l];
    const cams = toxin
      ? [
          cam(
            [3.75, 3.54, 9.67],
            [route === 2 ? 0.51 : 0, state.large ? 1.25 : 0.72, 0],
            route === 2 ? 0.39 : 0.327
          ),
          [
            add(target, [1.49, state.large ? 2.36 : 1.9, 4.26]),
            add(target, [0, state.large ? 1.73 : 1, 0]),
            state.large ? 0.47 : 0.365,
          ],
          cam([0.02, 10, 2.03], [route === 2 ? 0.48 : 0, 0.18, 0], 0.392),
          cam([-1.9, 0.46, 7.85], [0, 0.6, 0], 0.249),
          cam([0.12, 1.62, 2.22], [0, 0.84, -0.75], 0.727),
          [add(target, [-3.84, 2.95, 6.43]), add(target, [0, 0.68, 0]), 0.405],
        ]
      : [
          cam([2.29, 7.65, 20.35], [0, 0.26, 1.25], 0.393),
          cam([2.71, 2.65, 7.59], [0, 1.1, 0], 0.364),
          cam([0, 25.6, 1.42], [0, 0, 0], 0.465),
          cam([-2.5, 0.89, 12.48], [0, 1.16, 0], 0.326),
          cam([0.15, 1.62, 5.75], [0, 1.03, 0], 0.692),
          cam([3.52, 2.17, 4.83 + radius], [0.8, 1.14, radius - 0.44], 0.415),
        ];
    const [eye, look, lens] = cams[view],
      fw = norm(sub(look, eye)),
      rt = norm(cross(fw, [0, 1, 0])),
      up = cross(rt, fw),
      front = +(view === 4),
      guard = state.protection * (front ? 1 : 0.26);
    let phase = ended
      ? e >= 10
        ? '结束'
        : route && !toxin
          ? '中断 · 消散'
          : toxin
            ? '停止喷发'
            : '火墙散场'
      : toxin
        ? '剧毒 · 脚底外喷'
        : warning
          ? '聚热预警'
          : age < 3
            ? '起爆'
            : '火墙外扩';
    const previous = toxin ? where(Math.max(route === 2 && clock >= 42 ? 42 : 0, clock - 5), route) : origin;
    return {
      ...state,
      scaleBody,
      nozzle,
      target,
      age,
      stop,
      clock,
      ended,
      fade,
      power,
      radius,
      stride,
      raise,
      e,
      flash,
      warning: +warning,
      front,
      guard,
      phase,
      name: skill ? '剧毒' : '烈焰',
      eye,
      fw,
      rt,
      up,
      lens,
      size: size,
      body: 1,
      center: [0.5, 0.5],
      blur: 0,
      drift: sub(target, previous),
      born: toxin ? Math.min(t, route === 2 && t >= 42 ? t - 42 : t) : t,
    };
  }
  function geometry(s) {
    const { skill, age, tick: t, clock, fade, warning, quiet, route, stop, target: g, flash, e, front } = s,
      items = [];
    if (!fade || (!s.sparks && !quiet)) return new Float32Array(0);
    const ember = hex('ff6222'),
      gold = hex('ffb92a'),
      sun = hex('ffe298'),
      acid = hex('eaf9ac'),
      spore = hex('c7db5a'),
      moss = hex('94a82e');
    const line = (a, b, w, c, k, type = 0) => {
      if (k * fade > 0.002) items.push(...a, ...b, ...c, k * fade, w, type);
    };
    const point = (p, h, r, a) => add(p, [r * Math.cos(a), h, r * Math.sin(a)]);
    const mote = (p, w, c, k) => {
      line(p, p, 3.17 * w, c, k * 0.22, 3);
      line(p, p, w, c, k, 2);
    };
    const phase = (t, offset, span) => t - Math.floor((t - offset) / span) * span - offset;
    if (skill === 0) {
      if (warning) {
        // 预警时向施法者聚热；被取消的预警仅熄灭，不进入外扩分支。
        for (let j = 0; j < (quiet ? 10 : 45); j++) {
          let ttl = 8 + rand(j + 453) * 6,
            life = phase(clock, ttl * rand(j + 660), ttl) + e;
          if (life >= ttl || life > t) continue;
          let a = j * 2.4 + 0.51 * rand(j + 631),
            k = Math.sin((life / ttl) * Math.PI) * (0.37 + 0.57 * s.power) * cut(0.3, 4, e),
            p = (l) => point(g, 0.062 + (0.67 + 0.71 * rand(j + 321)) * l * l, 1.76 - 1.47 * l, a + 0.39 * l);
          let head = p(life / ttl);
          line(p(Math.max(0, (life - 0.91) / ttl)), head, 0.022, gold, k * 0.82, 1);
          mote(head, 0.022, sun, k);
        }
      } else {
        // 窄驱动层：火线在球面根部跳动，不改变服务端的半径。
        const count = quiet ? 45 : 215;
        for (let j = 0; j < count; j++) {
          let a = ((j + 0.43 * rand(641 + j)) * TAU) / count,
            ttl = 4.3 + 6.1 * rand(j + 912),
            life = phase(age, ttl * rand(j + 651), ttl) + e;
          if (life >= ttl || life > age + e) continue;
          const f = life / ttl,
            birth = age + e - life,
            k = Math.sin(f * Math.PI) ** 0.57 * sm(0, 0.86, birth) * (0.36 + 0.82 * rand(1022 + j));
          // 锁定出生时刻的火线。收尾时半径已经冻结，余烬仍沿原方向飘走。
          const drift = 0.047 + 0.165 * rand(j + 660),
            rad = clamp(birth / 3, 0, 10) + life * drift,
            speed = 0.063 + 0.385 * rand(j + 167);
          const pos = (u) =>
            point(
              g,
              0.094 + speed * u - 0.005 * u * u,
              Math.max(0.02, rad - drift * (life - u)),
              a + 0.013 * u
            );
          const q = pos(life);
          if (q[1] < 0.06) continue;
          const col = f < 0.34 ? sun : f < 0.63 ? gold : ember,
            w = 0.012 + 0.019 * rand(78 + j);
          line(pos(Math.max(0, life - 0.67)), q, w, col, k, 1);
          mote(q, w * 0.77, col, k * 0.95);
        }
        // 细小余烬离开波前后保留横向动量；停发后只推进已出生的颗粒。
        if (!quiet)
          for (let j = 0; j < 244; j++) {
            const ttl = 6.7 + rand(j + 416) * 6.1,
              l = phase(age, ttl * rand(632 + j), ttl) + e,
              spawn = age + e - l;
            if (l >= ttl || spawn < 0) continue;
            let a = j * 2.39996 + rand(j + 28) * 0.31,
              up = 0.046 + 0.23 * rand(j + 366),
              out = 0.192 + 0.199 * rand(j + 942);
            const pos = (u) =>
              point(
                g,
                0.11 + up * u - 0.009 * u * u,
                Math.max(0.04, Math.min(10, spawn / 3) + (u * out) / (1 + 0.023 * u)),
                a + 0.005 * u
              );
            const h = pos(l);
            if (h[1] < 0.012) continue;
            const k = Math.sin((Math.PI * l) / ttl) ** 0.62 * (0.44 + 0.6 * rand(j + 341));
            const w = 0.008 + 0.013 * rand(j + 714),
              c = l / ttl < 0.42 ? sun : gold;
            line(pos(Math.max(0, l - 0.27)), h, w, c, k, 1);
            mote(h, w * 0.93, c, k);
          }
        // 起爆时从腰侧迸出短弧，尾端追上尖端。
        if (age < 6.8 && !quiet)
          for (let j = 0; j < 113; j++) {
            const l = age + e - 0.69 * rand(j + 330);
            if (l <= e) continue;
            let a = j * 2.4,
              b = rand(j + 331),
              pos = (u) =>
                point(
                  g,
                  0.58 + 0.49 * rand(164 + j) + (0.17 + 0.25 * b) * u - 0.057 * u * u,
                  0.21 + (u * (0.14 + 0.62 * rand(j + 165))) / (1 + 0.17 * u),
                  a
                );
            let p = pos(l);
            if (p[1] < 0.02) continue;
            let k = sm(0, 0.32, l) * cut(1, 5.7, l);
            line(pos(Math.max(0, l - 0.93 * cut(0.4, 4, l))), p, 0.032, j % 2 ? sun : gold, k, 1);
            mote(p, 0.022, ember, k);
          }
      }
    } else {
      // 孢尘从脚边随气流沿地面展开，只在铺开后稍微上浮。瞬移后不再绘制转场前的旧批次。
      const start = route === 2 && t >= 42 ? 42 : 0;
      for (let j = 0; j < (quiet ? 24 : 99); j++) {
        const ttl = 11.6 + 7.8 * rand(237 + j),
          l = phase(clock, rand(640 + j) * ttl, ttl) + e,
          spawn = t - l;
        if (spawn < start || l > ttl) continue;
        const base = where(spawn, route),
          a = j * 2.4 + 0.58 * rand(711 + j) + 0.087 * spawn,
          span = 0.61 + 1.86 * rand(117 + j),
          k = l / ttl;
        let originA = mix(g, base, 0.74 * sm(0, 0.86, k));
        const pos = (x) =>
          point(
            originA,
            s.nozzle +
              (0.045 + 0.178 * rand(642 + j)) * Math.sin(x * 2.87) +
              0.077 * x * Math.sin(x * 5.5 + rand(j + 631) * 4),
            0.22 + (2 - x) * x * span,
            a + 0.19 * x
          );
        let p = pos(k),
          q = pos(Math.max(0, k - 0.075));
        const vis = (u) => cut(2.52, 2.95, Math.hypot(u[0] - g[0], u[2] - g[2]));
        let gain = sm(0, 0.13, k) * cut(0.53, 1, k) * vis(p) * vis(q) * (0.55 + 0.45 * rand(j + 352));
        if (quiet || j % 9 === 1)
          line(q, p, 0.008 + 0.009 * rand(310 + j), spore, gain * (quiet ? 0.79 : 0.57), 1);
        mote(
          p,
          0.007 + 0.011 * rand(j + 233),
          j % 3 ? acid : spore,
          gain * (0.77 + 0.15 * k) * (0.56 + 0.76 * cut(0.22, 0.78, k))
        );
      }
      // 只强化脚边到外圈的流向，柔软的短雾脊不跨越毒区，不生成伪命中反馈。
      for (let i = 0; i < (quiet ? 6 : 9); i++) {
        let life = phase(clock, i * 2.87, 14) + e;
        if (life >= 14 || t - life < start) continue;
        const b = where(t - life, route),
          seed = i * 2.4 + Math.floor((clock - i * 2.87) / 14) * 1.71,
          peak = 0.65 + 0.31 * rand(741 + i);
        let gain = sm(0, 2.4, life) * cut(5, 13.4, life) * 0.63,
          a = seed + 0.11 * Math.sin(0.23 * clock + seed);
        const pos = (u) => {
          const r = 0.21 + u * 2.19 * peak;
          return point(
            mix(g, b, 0.53 * u),
            s.nozzle + 0.08 * u + 0.053 * u * Math.sin(seed + u * 5 + t * 0.09),
            r,
            a + u * 0.24
          );
        };
        for (let j = 0; j < 10; j++) {
          const u0 = clamp((life - 5.7 + j * 0.57) / 10, 0, 1),
            u1 = clamp((life - 5.7 + (j + 1.31) * 0.57) / 10, 0, 1);
          if (u0 === u1) continue;
          const x = pos(u0),
            y = pos(u1),
            k = Math.sin(j * 0.314) * gain * cut(2.49, 2.89, Math.hypot(y[0] - g[0], y[2] - g[2]));
          const puff = 0.68 + 0.32 * Math.sin(6.8 * u1 + seed + life * 0.45),
            w = (0.095 + 0.235 * u1) * puff;
          line(x, y, w, moss, k * (quiet ? 0.22 : 0.045), 3);
          line(x, y, w * 0.51, acid, k * (quiet ? 0.135 : 0.028) * puff, 3);
        }
      }
    }
    return new Float32Array(items);
  }

  return { state, snap, geometry, moments, endTick, routeNames };
}
