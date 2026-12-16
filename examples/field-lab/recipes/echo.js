// 使用同一源刻求分镜和画面；机位只改变观察点。
import { add, sub, mul, dot, norm, cross, mix, clamp, sm, cut, hex, TAU, rand } from '../math.js';
import { loadShaders } from '../renderer.js';
import { openStage } from './stage.js';
export async function open(cv) {
  const sh = await loadShaders({
    screen: 'screen.vert',
    space: 'trail.vert',
    world: 'lift-scene.frag',
    air: 'resonance-trail.frag',
    copy: 'convergence-light.frag',
  });
  function echoStage(cv) {
    const stage = openStage(cv, sh);
    const Y = [0, 1, 0];
    const FAR = [0, -20, 0];
    const ECHO = [
      [-2.95, 0, 1.1],
      [2.65, 0, 1.7],
    ];
    const safeNormalize = (v) => (Math.hypot(...v) < 1e-7 ? Y : norm(v));
    const at = (v, x, y, z) => [v[0] + x, v[1] + y, v[2] + z];
    const angleAt = (v, r, angle, height = 0) => at(v, r * Math.cos(angle), height, r * Math.sin(angle));
    const tickIn = (time, start, end) => time >= start && time < end;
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
      const [x, , z] = shot.people[0];
      const wide = 12.3;
      entry = [
        [[8.6, wide * 0.8, wide], [0, 0.25, 0.25], 0.52],
        [[6.7, 3.4, wide * 0.8], [0, 1.05, 0], 0.54],
        [[x, 1.68, z], [0.04, 1.17, 0], 0.54],
        [[0.02, wide + 2, 2.25], [0, 0, 2], 0.47],
        [[2.68, 2.17, 0.39], [0, 1.23, -5], 0.351],
        [[0, 1.57, 2.5], [0, 1.1, -5], 0.34],
      ][state.view];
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
      if (state.skill === 1) {
        if (shot.listeners) {
          // 监听提示附于人和施法者。只有登记落点使用高亮边界。
          for (const foot of shot.people) {
            for (let i = 0; i < 3; i++) circle(foot, 0.5, 0.066, deep, 0.46, 0.09, (i * TAU) / 3 + 0.2, 0.71);
          }
          if (state.old) {
            for (let i = 0; i < 4; i++)
              circle(shot.owner, 1.27, 0.1, deep, 0.55, 0.07, (i * TAU) / 4 + state.tick * 0.019, 0.65);
          }
        }
        if (!state.old && state.tick < shot.abort)
          resonate(shot, cam, { line, spot, circle, quad, lite, hot, color, deep, lighting: state.lighting });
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
    }
    function sample(input, draw = true) {
      Object.assign(state, input, { skill: 1 });
      const next = echo(state.tick, state.route, state.preset);
      next.tick = state.tick;
      const cam = cameraFor(next),
        people = state.view === 2 ? next.people.slice(1) : next.people;
      const args = {
        ...state,
        ...cam,
        wall: state.wall,
        owner: next.owner,
        showOwner: +state.body,
        size: [cv.width, cv.height],
        tex: 0,
        dep: 1,
        center: next.center,
        rad: 1,
        terrain: 0,
        obstacle: [0, 0, -2.1],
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
      const key = [state.view, state.day, state.body, state.wall, cam.eye, cam.fw, next.owner, people].join(
        ':'
      );
      const data = paint(next, cam);
      if (draw) stage.draw(args, key, data);
      return {
        ...next,
        open: next.listeners && state.tick >= next.wind,
        triangles: data.length / 30,
        finite: !state.audit || data.every(Number.isFinite),
      };
    }
    return { check: stage.check, sample };
  }
  // 预警只向内聚声。开放后立起两侧声弦；不使用监听对象数量推断窗口。
  function resonate(s, cam, { line, spot, circle, quad, lite, hot, color, deep, lighting }) {
    const p = s.owner,
      t = s.tick,
      a = t - s.wind,
      stop = t - s.close,
      live = stop < 0;
    if (stop >= 5) return;
    const u = sm(0, s.wind, t),
      coil = sm(0.56, 1, u),
      open = a >= 0 && live;
    const born = sm(0, 2.8, a),
      peak = sm(-0.18, 0.46, a) * cut(0.55, 5.1, a),
      fall = sm(0, 5, stop);
    const blue = hex('1496b7'),
      mint = hex('48f3dc'),
      white = hex('c7fff1');
    const breath = 0.5 + 0.5 * Math.sin(t * 0.235),
      glow = 0.65 + 0.14 * breath;
    const at = (x, y, z) => add(p, [x, y, z]);
    const silk = (v, w, r, c, z) => {
      line(v, w, r, c, z);
      if (!lite) line(v, w, r * 3.2, blue, z * 0.21);
    };
    const knot = (v, r, c, power) => {
      spot(v, r, r, c, power);
      if (!lite) spot(v, 3 * r, 3 * r, blue, power * 0.43);
    };
    if (live) {
      const radius = a < 0 ? 1.52 - 0.67 * u : 0.85 - 0.11 * born;
      for (let k = 0; k < 4; k++) {
        const th = (k * TAU) / 4 + 0.23 + 0.51 * u;
        circle(p, radius, 0.073, mint, open ? 0.52 : 0.29 + 0.39 * u, 0.062, th, 0.48 + 0.64 * u);
        if (!lite) circle(p, radius + 0.045, 0.16, blue, 0.21, 0.058, th, 0.48 + 0.64 * u);
      }
      if (!lite && lighting) spot(at(0, 0.031, 0), 1.82, 1.82, blue, 0.13 + 0.12 * u + 0.36 * peak, true);
    }
    // 两侧由低位的短弧向肩部翻起，永久留空头与胸口轮廓。关窗立即撤掉常态弦。
    if (live)
      for (const sign of [-1, 1]) {
        const y0 = 0.21 + 0.43 * u + 0.53 * born,
          span = 0.31 + 0.22 * coil + 0.16 * born;
        const x0 = 1.35 - 0.59 * u + 0.09 * born + 0.14 * peak;
        for (let j = 0; j < (lite ? 2 : 3); j++) {
          const tall = span * (1 - j * 0.216),
            bright = (0.18 + 0.45 * u + 0.4 * born + 0.42 * peak) * [1, 0.66, 0.37][j];
          const pt = (f) =>
            at(
              sign * (x0 + j * 0.175 + 0.203 * (1 - f * f) + 0.02 * Math.sin(3.9 * f - 0.18 * t + j)),
              y0 + tall * f,
              0.06 + 0.15 * (1 - f * f) + f * 0.155
            );
          for (let i = 0; i < 13; i++) {
            const f = i / 6.5 - 1,
              shine = 0.52 + 0.47 * Math.exp(-Math.pow((f + 1 - 2 * ((t * 0.047 + j * 0.15) % 1)) * 3.9, 2));
            silk(
              pt(f),
              pt(f + 2 / 13),
              (0.058 - 0.009 * j) * (0.82 - 0.33 * f * f),
              j ? mint : mix(mint, white, shine),
              bright * shine
            );
          }
          if (!j) knot(pt(1), 0.127, hot, bright);
        }
        if (!lite) spot(at(sign * (x0 + 0.23), y0, 0.04), 0.62, 0.92, blue, 0.1 + 0.17 * coil + 0.39 * peak);
      }
    if (open) {
      // 胸口悬一组脉动声柱；由亮芯向两端错落变短，避开眼睛。
      const v = at(0, 1.16, 0.362),
        intensity = glow + peak * 0.77;
      knot(v, 0.33, blue, 0.32 + 0.3 * peak);
      for (let j = -3; j <= 3; j++) {
        const h = (0.245 - 0.048 * Math.abs(j)) * (0.85 + 0.17 * Math.cos(t * 0.36 - j * 1.4) + 0.31 * peak);
        silk(add(v, [j * 0.066, -h, 0]), add(v, [j * 0.066, h, 0]), 0.036, j ? mint : white, intensity);
      }
    }
    if (lite) return;
    // 短束只在窗口翻转时出现，闭合残屑就地落下，不向落点发射。
    for (let i = 0; i < 34; i++) {
      const theta = i * 2.39996,
        h = rand(214 + i),
        j = (t * 0.048 + rand(i + 49)) % 1;
      let r, alpha, y, dy;
      if (!live) {
        r = 0.77 + 0.45 * h + 0.25 * fall;
        y = 0.5 + 1.15 * rand(i + 103) - 0.57 * fall;
        dy = -0.12;
        alpha = 0.64 * (1 - fall);
      } else if (a < 0) {
        r = 1.67 - 0.76 * j - 0.28 * u;
        alpha = Math.sin(j * Math.PI) * (0.14 + 0.72 * coil);
        y = 0.02 + (0.18 + 0.89 * coil) * j * j;
        dy = 0.024 + 0.114 * coil;
      } else {
        const g = sm(0, 5.5, a);
        r = 0.78 + 0.59 * h * g;
        y = 0.16 + g * (0.72 + 1.44 * h);
        dy = 0.13 + 0.38 * h;
        alpha = peak * 0.68;
      }
      if (alpha < 0.01) continue;
      const v = at(Math.cos(theta) * r, y, Math.sin(theta) * r);
      line(v, add(v, [0.008, dy, 0]), 0.032, mint, alpha);
      knot(v, 0.063, white, alpha);
    }
  }
  return echoStage(cv);
}
