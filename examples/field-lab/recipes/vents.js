// 使用同一源刻求分镜和画面；机位只改变观察点。
import { add, sub, mul, norm, cross, mix, clamp, sm, cut, hex, TAU, rand } from '../math.js';
import { loadShaders, program, texture, buffer } from '../renderer.js';

export async function open(cv) {
  const sh = await loadShaders({
    screen: 'screen.vert',
    space: 'trail.vert',
    world: 'cracks-scene.frag',
    floor: 'vents.frag',
    air: 'fracture-trail.frag',
    copy: 'convergence-light.frag',
  });
  function ventsScene(cv) {
    const modes = ['震地断层', '崩裂场', '坍缩印记', '巢穴裂变', '上破与内陷', '四项同场'],
      clocks = ['跟随目标', '定点减速', '向心折陷', '四口接力', '释放对齐', '合场压力'];
    const state = {
      skill: 3,
      view: 0,
      tick: 0,
      playing: true,
      rate: 20,
      day: 0,
      wall: 0,
      body: 1,
      quiet: 0,
      lighting: 1,
      mono: 0,
      route: 0,
      preset: 0,
      abort: 0,
      pausedFx: 0,
    };
    const presets = [
      ['默认 · 前摇 34', '短前摇 · 20', '长前摇 · 60'],
      ['默认 · 160 / 20', '持续 1 · 间隔 20', '持续 41 · 间隔 20', '持续 41 · 间隔 1'],
      ['默认 · 前摇 25', '零前摇'],
      ['默认 · 3.2 格', '极小 · 0.25 格', '重合 · 8 格'],
      ['两者同刻释放'],
      ['四项同时起手'],
    ];
    const routes = [
      ['移动后停步', '静止', '追踪暂失', '锁定后离场'],
      ['场内站立', '空场', '两场交叠', '横穿'],
      ['起手固定', '目标移出', '下探 12 格', '下探落空'],
      ['中心站位', '首口站位', '免疫示意', '空场'],
      ['同色对照', '原色对照'],
      ['同步起手', '错时释放'],
    ];
    const offsets = [
        [6, 0],
        [0, 6],
        [-6, 0],
        [0, -6],
      ],
      marks = [34, 30, 25, 35];
    function spacing() {
      return [12, 12, 12, 15, 5][state.preset] ?? 12;
    }
    function schedule(k = state.skill, p = state.preset) {
      let w = [[34, 20, 60][p] ?? 34, 30, p === 1 ? 0 : 25, 35, 34, 35][k],
        d = k === 1 ? [160, 1, 41, 41][p] : 0,
        i = k === 1 && p === 3 ? 1 : 20;
      let end = [w + 12, w + d + 10, w + 12, 43 + 3 * spacing(), 46, 200][k];
      return {
        w,
        d,
        i,
        end,
        stop: [w + 1, w + Math.ceil(d / 2), w + 1, 48, 35, 48][k],
        r: [4.5, 5, 4, [3.2, 0.25, 8, 3.2, 3.2][p], 4.5, 0][k],
      };
    }
    function marksFor() {
      const { w, d, end } = schedule();
      return [
        [0, 9, 10, w - 1, w, w + 2, w + 6, w + 12],
        [0, 29, 30, 36, 49, 50, w + d - 20, w + d - 1, w + d, w + d + 5, end],
        [0, w - 5, w - 1, w, w + 2, w + 8, end],
        [0, 30, 34, 35, 42, 46, 47, 54, 58, 59, 66, 70, 71, 78, 79],
        [0, 10, 29, 33, 34, 36, 40, 46],
        [0, 25, 30, 34, 35, 47, 59, 71, 79, 190, 200],
      ][state.skill]
        .filter((t) => t >= 0 && t <= end)
        .sort((a, b) => a - b)
        .filter((t, i, a) => !i || a[i - 1] !== t);
    }
    function player(k, t, route) {
      if (k === 0) {
        let s = Math.min(16, t);
        return [
          route === 1 ? 0 : (s - 9) * 0.255 + (route === 3 ? sm(10, 27, t) * 4.7 : 0),
          0,
          route === 1 ? 0 : 0.46 * Math.sin(s * 0.3) - 0.19,
        ];
      }
      if (k === 1) return [route === 3 ? -6 + 12 * sm(20, 110, t) : 0, 0, 0];
      if (k === 2)
        return [
          route === 1 ? 5.5 * sm(2, 22, t) : 0,
          route === 3 ? 1.4 : route === 2 ? 12 * (1 - sm(0, 21, t)) : 0,
          0,
        ];
      if (route === 4) return [6 - Math.min(5, Math.max(0, t - 11) * 0.2), 0, 0];
      return [route === 1 || route === 2 ? 6 : 0, 0, 0];
    }
    // 取最后一次有效的服务端位置，锁定与是否发生位移无关。
    function track(t, route) {
      let j = Math.min(9, Math.floor(t));
      if (route === 2 && j >= 4 && j <= 7) return player(0, 3, route);
      let prev = route === 2 && j === 8 ? 3 : Math.max(0, j - 1);
      return mix(player(0, prev, route), player(0, j, route), clamp(t - j, 0, 1));
    }
    function point(k, t, route, p, dx = 0, dz = 0, vent = -1) {
      const { w, d, i, r } = schedule(k, p);
      let o = [dx, 0, dz],
        hit = w + (vent >= 0 ? spacing() * vent : 0),
        age = t - hit;
      if (k === 0) o = add(o, track(t, route));
      if (k === 2 && route === 3) o[1] = 1.4;
      if (vent >= 0) {
        o[0] += offsets[vent][0];
        o[2] += offsets[vent][1];
      }
      const pulse = k === 1 && age >= 0 && age < d,
        rem = pulse ? age % i : age;
      const next = vent >= 0 && t >= 0 && t < hit && (vent === 0 || t >= hit - spacing()),
        released = t >= hit,
        check = k === 1 ? pulse && rem < 1 : age >= 0 && age < 1;
      const spent = t < 0 || age >= (k === 1 ? d + 10 : k === 3 ? 8 : 12),
        live = k === 1 ? pulse : check;
      const danger = t >= 0 && (k === 1 ? age < d : age < 0),
        freeze = k === 0 && t >= 10;
      const fade = spent
        ? 1
        : sm(...(k === 1 ? [d, d + 10] : k === 3 ? [3, 8] : k === 0 ? [5.7, 12] : [2.6, 10.3]), age);
      const flash =
        k === 1
          ? pulse
            ? i < 6
              ? 0.54
              : cut(0.1, 5.9, rem)
            : 0
          : released
            ? cut(0.16, k === 3 ? 2.85 : 2.35, age)
            : 0;
      return {
        k,
        t,
        route,
        p,
        o,
        r,
        vent,
        hit,
        w,
        d,
        i,
        age,
        spent,
        live,
        next,
        released,
        check,
        danger,
        freeze,
        fade,
        flash,
        pulse,
        rem,
        ground: o[1] === 0,
        short: k === 1 && i < 6,
        progress: w === 0 ? 1 : clamp(t / w, 0, 1),
      };
    }
    // 水平截面只用于实装前核对高差规则。地形扫描和仇恨、免疫、真实命中均交给游戏。
    function section(f, height) {
      return f.k === 3
        ? Math.abs(height) <= 4
          ? f.r
          : null
        : Math.abs(height) > f.r
          ? null
          : Math.sqrt(f.r * f.r - height * height);
    }
    function snap() {
      let { skill: k, tick: t, route, preset: p, abort } = state;
      let { end, stop, w, d, i } = schedule(),
        cancel = abort && t >= stop;
      let fields = [];
      const queue = (k, t, route, p, x = 0, z = 0) => {
        for (let j = 0; j < (k === 3 ? 4 : 1); j++) fields.push(point(k, t, route, p, x, z, k === 3 ? j : -1));
      };
      if (k === 4) {
        queue(0, t, 1, 0, -5, 0);
        queue(2, t - 9, 0, 0, 5, 0);
      } else if (k === 5) {
        queue(0, t, 1, 0, -4.5, 2);
        queue(1, t, 0, 0, 2, 0);
        queue(2, route ? t - 10 : t, 0, 0, -1, -3);
        queue(3, t, 0, 0);
      } else {
        queue(k, t, route, p);
        if (k === 1 && route === 2) queue(1, t + 9, 0, p, -3.6, 1);
      }
      if (cancel || t >= end)
        fields.forEach((f) => {
          Object.assign(f, {
            spent: true,
            live: false,
            next: false,
            check: false,
            danger: false,
            flash: 0,
            pulse: false,
            fade: 1,
          });
        });
      let f = fields[0],
        v = fields.find((q) => q.next),
        target = player(k, t, route),
        body =
          state.body && state.view < 3 && k < 4 && !((k === 1 && route === 1) || (k === 3 && route === 3))
            ? 1
            : 0;
      let phase = cancel
        ? '中断 · 已清场'
        : t >= end
          ? '地面复原'
          : k === 0
            ? t < 10
              ? '追踪 · 随目标移动'
              : t < w
                ? '锁定 · 范围固定'
                : t < w + 1
                  ? '上破 · 单次结算'
                  : t < w + 6
                    ? '碎岩外翻'
                    : '岩缝合拢'
            : k === 1
              ? t < w
                ? '预警 · 位置固定'
                : t >= w + d
                  ? '停场 · 地面复原'
                  : f.check
                    ? '场地震颤 · 第 ' + (1 + Math.floor(f.age / i)) + ' 次检查'
                    : (Math.floor(f.age / i) + 1) * i >= d
                      ? '末击已过 · 仍有减速'
                      : '间歇 · 持续减速'
              : k === 2
                ? t < w
                  ? '向心锁紧 · 外沿固定'
                  : t < w + 1
                    ? '坍缩 · 单次结算'
                    : t < w + 5
                      ? '碎片内落'
                      : '地面复平'
                : k === 3
                  ? (fields.some((x) => x.check)
                      ? '第 ' + (fields.find((x) => x.check).vent + 1) + ' 口引爆  /  '
                      : '') +
                    (v ? '下一口  ' + ['东 · +X', '南 · +Z', '西 · −X', '北 · −Z'][v.vent] : '四口已爆 · 余烟')
                  : k === 4
                    ? '震地 t' + t.toFixed(1) + '  /  坍缩 t' + Math.max(0, t - 9).toFixed(1)
                    : '同场 · ' + fields.filter((f) => f.danger).length + ' 处预警或持续';
      const coverage = fields
        .filter((f) => f.check && route !== 3 && Math.hypot(f.o[0] - target[0], f.o[2] - target[2]) <= f.r)
        .map((f) => f.vent);
      return {
        fields,
        phase,
        body,
        target,
        t,
        skill: k,
        end,
        cancel,
        coverage,
        spacing: spacing(),
        next: v?.vent ?? -1,
      };
    }

    // 刻纹、主裂和支裂分通道烘焙；控制点也用于摆放石片和灰尘。
    function mask(k) {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 1024;
      const g = cv.getContext('2d', { alpha: false });
      g.fillStyle = '#000';
      g.fillRect(0, 0, 1024, 1024);
      g.translate(512, 512);
      g.scale(0.5, 0.5);
      g.globalCompositeOperation = 'lighter';
      g.lineJoin = 'bevel';
      g.lineCap = 'round';
      const seeds = [],
        R = '#ff0000',
        G = '#00ff00',
        B = '#0000ff';
      const path = (c, w, list) => {
        g.beginPath();
        for (let [x, y] of list) g.lineTo(x, y);
        if (w) {
          g.lineWidth = w;
          g.strokeStyle = c;
          g.stroke();
        } else {
          g.fillStyle = c;
          g.fill();
        }
      };
      function arc(r, a, b, w) {
        g.beginPath();
        g.arc(0, 0, r, a, b);
        g.strokeStyle = B;
        g.lineWidth = w;
        g.stroke();
      }
      function spike(x, y, a, b, w = 0) {
        path(B, w, [
          [x - a, y],
          [x, y - b],
          [x + a, y],
          [x, y + b],
          [x - a, y],
        ]);
      }
      for (let n = 0; n < (k === 1 ? 8 : 4); n++) {
        g.save();
        g.rotate((n * TAU) / (k === 1 ? 8 : 4));
        if (k === 1) {
          arc(957, -1.89, -1.69, 5);
          arc(957, -1.45, -1.25, 5);
          spike(0, -946, 26, 45, 6);
          spike(0, -946, 10, 22);
          for (let a of [-1, 1])
            path(B, 4, [
              [a * 32, -969],
              [a * 60, -948],
              [a * 130, -936],
            ]);
        }
        if (k === 0) {
          arc(962, -2.13, -1.77, 9);
          arc(962, -1.37, -1.01, 9);
          spike(0, -950, 22, 40);
          for (let a of [-1, 1])
            path(B, 8, [
              [a * 18, -915],
              [a * 80, -966],
              [a * 133, -956],
            ]);
        }
        if (k === 2) {
          for (let a of [-1, 1]) {
            g.save();
            g.scale(a, 1);
            arc(938, -1.43, -0.89, 11);
            arc(903, -1.38, -0.95, 4);
            path(B, 8, [
              [8, -758],
              [149, -959],
              [218, -943],
            ]);
            path(B, 4, [
              [6, -705],
              [158, -889],
              [198, -879],
            ]);
            path(B, 5, [
              [18, -635],
              [128, -760],
              [304, -717],
              [342, -672],
            ]);
            path(B, 5, [
              [227, -851],
              [314, -837],
              [483, -667],
            ]);
            g.restore();
          }
          spike(0, -902, 55, 71, 7);
          spike(0, -902, 28, 44);
          g.save();
          g.rotate(Math.PI / 4);
          spike(0, -920, 42, 50, 5);
          spike(0, -920, 13, 22);
          path(B, 5, [
            [0, -865],
            [0, -722],
          ]);
          g.restore();
          for (let j = -8; j <= 8; j++) {
            if (Math.abs(j) < 3) continue;
            g.save();
            g.rotate((j * TAU) / 80);
            path(B, 5, [
              [0, -978],
              [0, j % 3 ? -957 : -948],
            ]);
            g.restore();
          }
        }
        if (k === 3) {
          arc(934, -2.15, -1.82, 6);
          arc(934, -1.32, -0.99, 6);
          for (let a of [-1, 1])
            path(B, 10, [
              [a * 129, -966],
              [a * 79, -968],
              [0, -853],
            ]);
          spike(0, -946, 18, 36);
        }
        g.restore();
      }
      let N = [8, 10, 8, 7][k];
      let ray = (a, r) => [Math.cos(a) * r, Math.sin(a) * r];
      for (let n = 0; n < N; n++) {
        let seed = 900 * k + n * 113,
          a = (TAU * (n + 0.31 + rand(seed) * 0.52)) / N,
          dist = 695 + rand(seed + 2) * 260;
        let prev = ray(a, 28 + rand(seed + 4) * 53);
        let width = (k === 1 ? 14 : k === 2 ? 17 : 21) * (1.25 - 0.38 * rand(seed + 3));
        for (let j = 1; j <= 11; j++) {
          let u = j / 11,
            id = seed + 7 * j;
          let theta = a + (rand(id) - 0.5) * (0.33 - 0.08 * u) + 0.075 * Math.sin(1.2 * j + seed);
          let b = ray(theta, dist * u + rand(id + 1) * 32);
          let head = sub(b, prev),
            normal = norm([-head[1], head[0]]);
          let w = width * (1 - 0.77 * u) * (0.61 + rand(id + 2) * 0.8);
          path(R, Math.max(3, w), [prev, b]);
          if (j % 3 === 1)
            seeds.push({ x: b[0] / 1000, z: b[1] / 1000, angle: Math.atan2(normal[1], normal[0]), seed: id });
          if (j === 3 || j === 6 || j === 9 || (k === 1 && j % 2 === 0)) {
            let tail = prev,
              side = rand(id + 3) > 0.5 ? 1 : -1;
            let dir = theta + side * (0.65 + rand(id + 4) * 0.73);
            for (let m = 0; m < 4; m++) {
              let to = add(
                tail,
                ray(
                  dir + (rand(id + 26 + m) - 0.5) * 1.08,
                  (35 + rand(id + 19 + m) * 58) * (k === 1 ? 1.34 : 0.96)
                )
              );
              if (Math.hypot(...to) > 0.95e3) break;
              path(G, (k === 1 ? 10.5 : 9.7) * (1 - m * 0.23), [tail, to]);
              if (m === 1) path(G, 3, [to, add(to, ray(theta - side * 0.52, 58))]);
              tail = to;
            }
          }
          prev = b;
        }
      }
      return { cv, seeds };
    }
    const VIEWS = ['斜俯', '正顶', '掠视', '第一人称 · 中心', '第一人称 · 界内', '第一人称 · 界外'];
    function camera(s) {
      let k = state.skill,
        wide = k === 3 || k === 5 || k === 4,
        top = state.view === 1,
        low = state.view === 2,
        fp = state.view >= 3;
      const r = k === 3 ? 6 + schedule().r : k === 4 ? 10 : k === 5 ? 10 : 5.65;
      let p = wide ? [0, 12.35, 14.6] : [1.21, 6.67, 8.62],
        look = wide ? [0, 0, 1.6] : [0, 0, 0.88],
        lens = wide ? 0.55 : 0.48;
      if (k === 4) {
        p = [0, 6.45, 11.1];
        look = [0, 0, 0.5];
        lens = 0.443;
      }
      if (top) {
        p = [0, r * 2.17, 0.001];
        look = [0, 0, 0];
        lens = 0.515;
      }
      if (low) {
        p = wide ? [0, 2.58, 14.72] : [0.65, 1.92, 8.28];
        look = [0, 0.37, 0];
        lens = wide ? 0.43 : 0.405;
      }
      if (fp) {
        let m = s.fields[0],
          h = state.view === 3 ? 0 : state.view === 4 ? m.r - 0.34 : m.r + 1;
        const x = k === 3 ? 6 : k === 4 ? -5 : 0;
        p = [x, 1.61, Math.max(0, h)];
        look = [x, -0.43, p[2] - 3];
        lens = 0.7;
      }
      let fw = norm(sub(look, p)),
        rt = norm(cross(fw, [0, 1, 0])),
        up = cross(rt, fw);
      return { eye: p, fw, rt, up, lens, guard: fp ? 1 : 0 };
    }

    // 破片为可侧视的多面岩，厚度、外倾和落地灰尘在同一局部时钟内求解。
    function debris(f, cam, solid, fumes, glints, tint) {
      if (f.spent || state.quiet || !f.ground) return;
      let { k, r, age: h, o, t, rem, flash, fade, vent } = f;
      let R = Math.min(1, r / 3.2),
        active = k === 1 ? f.pulse : h >= 0,
        u = k === 1 ? rem : h,
        seq = 1038 + Math.max(0, vent) * 270;
      const along = (a, d, y) => add(o, [d * Math.cos(a), y, d * Math.sin(a)]);
      function face(p, q, s, c, opacity = 1) {
        for (const v of [p, q, s]) solid.push(...v, ...c, opacity, 0, 0, 0);
      }
      function shard(center, theta, radius, width, height, tilt, hot, id, opacity = 1) {
        let ax = [Math.cos(theta), 0, Math.sin(theta)],
          az = [-ax[2], 0, ax[0]],
          cap = [],
          foot = [],
          gray = 0.17 + rand(id + 4) * 0.13;
        let top = add(mul([0.75, 0.78, 0.89], gray), mul(tint, 0.2 * hot)),
          edge = mul(tint, 0.86 * hot),
          black = [0.083, 0.064, 0.065];
        const at = (x, y, z) => add(center, add(mul(ax, x), [az[0] * z, y + tilt * x, az[2] * z]));
        for (let j = 0; j < 5; j++) {
          let a = (TAU * j) / 5;
          let x = radius * (Math.cos(a) + 0.36 * (rand(id + j) - 0.5)),
            z = width * (Math.sin(a) + 0.36 * (rand(id + 56 + j) - 0.5));
          cap.push(at(x, height * (0.88 + 0.24 * rand(id + j)), z));
          foot.push(at(x * 0.88, -0.12 * height, z * 0.89));
        }
        let mid = at(0, height * 1.04, 0);
        for (let j = 0; j < 5; j++) {
          let n = (j + 1) % 5;
          let c = mul(top, 0.77 + 0.37 * rand(id + 200 + j));
          face(cap[j], cap[n], mid, c, opacity);
          let q = add(black, mul(edge, 0.28 + 0.75 * rand(id + 65 + j)));
          face(cap[j], cap[n], foot[n], q, opacity);
          face(cap[j], foot[n], foot[j], mul(q, 0.8), opacity);
          face(foot[j], foot[n], center, black, opacity);
        }
      }
      function sprite(dst, p, sx, sy, rgb, alpha, kind, id, slant = 0) {
        if (alpha < 0.006 || sy < 0.001 || sx < 0.001) return;
        let Y = cam.up,
          X = cam.rt;
        for (let [x, y] of [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, -1],
          [1, 1],
          [-1, 1],
        ]) {
          let v = add(p, add(mul(X, sx * x + y * slant), mul(Y, sy * y)));
          dst.push(...v, ...rgb, alpha, x, y, kind + rand(id) * 0.7);
        }
      }
      // 两粒掠地光头和地面引信相位一致，无第二道爆圈。
      if (f.next && !state.old) {
        const phi = Math.PI * clamp(-h / spacing(), 0, 1);
        for (const side of [-1, 1])
          for (let i = 0; i < 6; i++) {
            const a = side * (phi + 0.04 * i);
            if (Math.abs(a) > Math.PI) continue;
            const p = along(a, r * 0.805, 0.08 + 0.072 * Math.sin((i / 6) * Math.PI));
            const size = R * (0.145 - 0.018 * i);
            sprite(
              glints,
              p,
              size,
              size * (1.12 - 0.09 * i),
              [1, 0.74, 0.29],
              1.31 * (1 - i / 6),
              2,
              seq + 45 + i
            );
          }
      }
      let sites = masks[k].seeds;
      for (let j = 0; j < sites.length; j++) {
        let { x, z, angle: a, seed: id } = sites[j];
        let loc = add(o, [x * r, 0, z * r]),
          amount = 0.55 + 0.52 * rand(id + 41);
        if (k === 0 && h >= -0.45 && h < 6.3 && Math.hypot(x, z) > 0.225) {
          let amp = sm(-0.45, 1.04, h) * cut(1.22, 6.3, h);
          let lev = (0.44 + 0.56 * rand(id + 700)) * amp;
          let X = Math.cos(a),
            Z = Math.sin(a);
          for (let sign of [-1, 1]) {
            let w = (0.14 + amount * 0.125) * Math.sqrt(amp);
            shard(
              add(loc, [X * sign * (w + 0.02), 0.01, Z * sign * (w + 0.02)]),
              a,
              w,
              0.47 * amount * Math.sqrt(amp),
              lev * 0.72,
              -sign * 0.98 * lev,
              flash + 0.74 * amp,
              id + sign
            );
          }
        }
        if (k === 2 && h >= 0 && h < 8) {
          let frac = cut(0.62, 7.7, h),
            mv = 0.82 * sm(0, 5, h),
            l = Math.atan2(z, x);
          let distance = r * Math.hypot(x, z) * (1 - mv);
          let loc2 = along(l, distance, 0.013);
          shard(
            loc2,
            l,
            0.33 * amount * frac,
            0.29 * amount * frac,
            0.26 * amount * frac,
            0.92 * frac,
            flash + 0.13 * frac,
            id,
            frac
          );
        }
        if (k === 1 && f.pulse && j % 2 === 0) {
          let delay = 0.31 + Math.hypot(x, z) * 3.8;
          let amp = f.short
            ? 0.4 + 0.16 * Math.sin(id + t)
            : sm(delay - 0.3, delay + 0.22, rem) * cut(delay + 0.26, delay + 2.5, rem);
          if (amp > 0.02)
            shard(
              loc,
              a,
              0.16 * amount,
              0.22 * amount,
              0.16 * amp,
              0.28 * amp,
              0.64 * amp,
              id,
              Math.min(1, amp * 3)
            );
        }
        if (
          (k === 1 && f.pulse) ||
          (k === 3 && f.next) ||
          (k === 0 && h < 0 && h > -6) ||
          (k === 2 && h < 0 && h > -5)
        ) {
          let speed = k === 1 ? 0.029 : 0.078;
          let v = (rand(id + 8) + t * speed) % 1;
          let alpha = sm(0.01, 0.23, v) * cut(0.52, 1, v);
          let pos = k === 2 ? mix(loc, o, sm(-5, 0, h) * 0.59) : loc;
          pos = add(pos, [
            0.07 * Math.cos(id + t * 0.19),
            0.04 + v * (k === 1 ? 1.76 : 0.52),
            0.074 * Math.sin(id + t * 0.16),
          ]);
          sprite(glints, pos, 0.019, 0.037, tint, 0.74 * alpha, 2, id);
        }
        if (k === 2 && h >= -5 && h < 1) {
          let v = sm(-5, 1, h);
          let loc3 = mix(loc, o, v * 0.8);
          loc3[1] = 0.08 + Math.sin(v * Math.PI) * 0.15;
          shard(loc3, a, 0.062, 0.045, 0.057, 0.36, 1 - v * 0.45, id, sm(-5, -3.5, h));
        }
      }
      if (u < 0 || u > (k === 3 ? 8 : k === 2 ? 11 : 12)) return;
      let len = k === 1 ? 6 : k === 3 ? 8 : 10;
      for (let j = 0; j < (k === 1 ? 19 : 40); j++) {
        let id = seq + 71 * j,
          angle = TAU * (rand(id) + j * 0.381966),
          dir = [Math.cos(angle), 0, Math.sin(angle)];
        let delay = (k === 1 ? 3.6 : 0.68) * rand(id + 3),
          v = (u - delay) / (len * (0.62 + 0.35 * rand(id + 7)));
        if (v < 0 || v > 1) continue;
        let rev = 1 - (1 - v) ** 2;
        let start = k === 1 ? 0.16 + 0.73 * rand(id + 2) : k === 2 ? 0.73 : 0.18 + rand(id + 4) * 0.36;
        let stop = k === 2 ? 0.14 : k === 1 ? start + 0.043 : 0.7 + 0.31 * rand(id + 6);
        let rad = (start + (stop - start) * rev) * r;
        let h0 = (k === 1 ? 0.15 : k === 3 ? 0.48 : k === 2 ? 0.18 : 0.25) * R;
        let c = along(angle, rad, h0 * (0.51 + v));
        let size =
          R * (k === 1 ? 0.16 : k === 3 ? 0.98 : 0.59) * (0.45 + 0.67 * rand(id + 29)) * (0.57 + 0.9 * rev);
        let op = (k === 1 ? 0.24 : k === 3 ? 0.98 : 0.5) * sm(0, 0.12, v) * cut(0.21, 1, v) * (1 - fade);
        let smoke = mix([0.29, 0.267, 0.246], [0.75, 0.52, 0.33], (0.26 + 0.55 * flash) * rand(id + 55));
        sprite(fumes, c, size, 0.63 * size, smoke, op, 1, id);
      }
      if (k === 1) return;
      for (let j = 0; j < (k === 3 ? 32 : 46); j++) {
        let id = seq + j * 59,
          a = TAU * (j * 0.618 + rand(id) * 0.19),
          v = (u - 0.58 * rand(id + 32)) / (2.7 + 3.37 * rand(id));
        if (v < 0 || v >= 1) continue;
        let w = 4 * v * (1 - v),
          scale = R * (0.021 + 0.091 * rand(id + 17)) * cut(0.62, 1, v),
          s = 1 - (1 - v) ** 2,
          dist =
            k === 2
              ? (0.79 - 0.72 * s) * r
              : (0.064 + 0.35 * rand(id + 1) + s * (0.15 + 0.42 * rand(id + 2))) * r;
        let height =
          R *
          (k === 0
            ? 0.34 + 1.13 * rand(id + 5)
            : k === 2
              ? 0.14 + 0.36 * rand(id + 5)
              : 0.24 + 0.82 * rand(id + 5));
        let c = along(a, dist, 0.026 + height * w);
        if (j % 2 === 0)
          shard(
            c,
            a + v * 6,
            scale * 1.58,
            scale * 0.94,
            scale * 1.4,
            0.65 * Math.sin(v * 11 + a),
            1.22 * cut(0.01, 1, v),
            id
          );
        else
          sprite(
            glints,
            c,
            0.022 * R,
            0.067 * R,
            mix(tint, [1, 0.95, 0.71], 0.5),
            cut(0.37, 0.99, v) * 1.68,
            2,
            id,
            Math.cos(a) * 0.044
          );
      }
      if (k === 3 && h >= 0 && h < 2.8) {
        for (let j = 0; j < 12; j++) {
          let a = (j * TAU) / 12,
            sz = (0.45 + 0.65 * rand(seq + j)) * R,
            dist = (0.08 + 0.36 * sm(0, 1.25, h)) * r;
          let c = along(a, dist, 0.17 + sz * 0.11);
          sprite(glints, c, sz * 1.12, sz * 0.64, [1, 0.67, 0.23], 0.52 * cut(0.18, 2.7, h), 3, j);
        }
      }
    }

    const gl = cv.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true });
    if (!gl) throw Error('需要启用 WebGL 2');
    const scene = program(gl, '石庭', sh.screen, sh.world),
      land = program(gl, '岩缝', sh.space, sh.floor),
      chunk = program(gl, '碎岩', sh.space, sh.air),
      copy = program(gl, '底图', sh.screen, sh.copy);
    const bg = buffer(gl, 2, 0),
      masks = [0, 1, 2, 3].map((k) => {
        let M = mask(k);
        texture(gl, 2 + k, gl.LINEAR_MIPMAP_LINEAR);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, M.cv);
        gl.generateMipmap(gl.TEXTURE_2D);
        return M;
      });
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
    function render(draw = true) {
      let s = snap(),
        cam = camera(s);
      if (!draw) return s;
      let b = {
        ...state,
        ...s,
        ...cam,
        size: [cv.width, cv.height],
        dep: 1,
        tex: 0,
        scaleBody: 1,
        showOwner: 0,
        owner: [0, 0, 0],
        obstacle: [-0.69, 0, state.skill >= 3 ? 5.94 : 3.26],
        water: 0,
        raise: 0,
        stride: 0,
        rad: 1,
        center: [0, 0, 0],
        terrain: 0,
      };
      let cache = [b.eye, b.fw, b.lens, b.day, b.wall, b.obstacle, b.body, b.body ? b.target : '-'].join(':');
      gl.viewport(0, 0, cv.width, cv.height);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.depthMask(true);
      if (oldScene !== cache) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, bg);
        scene(b);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        oldScene = cache;
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      copy(b);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      let solid = [],
        fumes = [],
        glints = [];
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      for (let f of s.fields) {
        if (f.spent) continue;
        let tint = hex(
          state.mono || (state.skill === 4 && !state.route)
            ? 'e5a451'
            : ['d29a45', '976749', 'ff7439', 'e78132'][f.k]
        );
        let skin = {
          ...b,
          ...f,
          pattern: 2 + f.k,
          center: f.o,
          rad: f.r,
          terrain: 1,
          tint,
          monochrome: +(state.mono || (state.skill === 4 && !state.route)),
          shortI: +f.short,
        };
        land(skin);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
        debris(f, cam, solid, fumes, glints, tint);
      }
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      chunk(b);
      function draw(a) {
        if (!a.length) return;
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(a), gl.DYNAMIC_DRAW);
        gl.drawArrays(gl.TRIANGLES, 0, a.length / 10);
      }
      draw(solid);
      gl.depthMask(false);
      draw(fumes);
      gl.blendFunc(gl.ONE, gl.ONE);
      draw(glints);
      gl.bindVertexArray(null);
      gl.disable(gl.BLEND);
      gl.disable(gl.DEPTH_TEST);
      gl.depthMask(true);
      s.finite = !state.audit || [solid, fumes, glints].every((a) => a.every(Number.isFinite));
      s.triangles = (solid.length + fumes.length + glints.length) / 30;
      return s;
    }

    function sample(input, draw = true) {
      Object.assign(state, input, { skill: 3 });
      return render(draw);
    }
    return { sample, check: () => gl.getError() };
  }
  return ventsScene(cv);
}
