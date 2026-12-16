// 使用同一源刻求分镜和画面；机位只改变观察点。
import { add, sub, mul, norm, cross, mix, clamp, sm, cut, hex, TAU, rand } from '../math.js';
import { loadShaders, program, buffer } from '../renderer.js';

export async function open(cv) {
  const sh = await loadShaders({
    screen: 'screen.vert',
    space: 'trail.vert',
    world: 'lift-scene.frag',
    air: 'gravity-trail.frag',
    copy: 'convergence-light.frag',
  });

  const state = {
    skill: 0,
    view: 0,
    tick: 0,
    playing: true,
    rate: 12,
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

  // 独立分镜只读源刻，预览倍速不参与事件时钟。分段回放、重播使用同一组样本。
  const modes = ['引力脉冲', '逆重力场', '龙威坠界', '重力锁链对照', '三项同场'],
    codes = ['B03', 'A07', 'A08', 'B02 · 已通过', '03 · 合场'];
  const VIEWS = ['战场斜视', '正顶', '低侧仰视', '目标第一人称', '跟随近景', '侧面定机位'];
  const routes = [
    [
      '横移施法者',
      '出圈与迟入',
      '全抗 · 有牵引信号',
      '目标全退 · 空放',
      '只伤不拉 · 首领',
      '无有效伤害',
      '同一水平坐标',
    ],
    ['场心上浮', '迟入与离场', '头顶受阻', '主目标失效', '多人依次入场'],
    ['高空压制', '中途入列与退出', '恰好 4 格', '略高于 4 格', '下方无支撑', '低空鞘翅', '已有更快下落'],
    ['双人牵引', '视线中断一路', '只伤不拉'],
    ['同刻生效', '同刻起手'],
  ];
  const presets = [
    ['默认 · 20 + 10 刻', '前摇 10 刻', '前摇 40 刻', '牵引 0 刻', '与锁链同半径 · 10 格'],
    ['默认 · 30 + 40 刻', '仅持续 10 刻', '抬升速度 0', '长预警 · 60 刻'],
    ['默认 · 35 + 160 刻', '持续 1 刻', '每刻结算 · 21 刻', '短预警 · 20 刻'],
    ['默认 · 20 + 20 刻'],
    ['三种方向'],
  ];
  const O = [0, 0, 0],
    Y = [0, 1, 0],
    below = [0, -20, 0],
    P = (x, z, y = 0) => [x, y, z],
    lift = (a, h) => add(a, [0, h, 0]),
    len = (a) => Math.hypot(...a),
    unit = (a) => (len(a) < 1e-6 ? Y : norm(a)),
    rad = (a, r = 1) => P(Math.cos(a) * r, Math.sin(a) * r),
    frac = (x) => x - Math.floor(x);
  // 只在预警窗口绘制倒计时环，外圈有独立的范围职责。
  function closingRadius(size, now, open, hit) {
    return hit > open && now >= open && now < hit ? size * ((hit - now) / (hit - open)) : 0;
  }

  const sat = (x) => clamp(x, 0, 1),
    trans = (a, b, t) => sat((t - a) / (b - a)),
    ease = (a, b, t) => sm(a, b, t),
    same = (a, b) => Math.abs(a - b) < 1e-6;
  function schedule(k = state.skill, p = state.preset, r = state.route) {
    let w = [p === 1 ? 10 : p === 2 ? 40 : 20, p === 3 ? 60 : 30, p === 3 ? 20 : 35, 20, 35][k],
      d = [p === 3 ? 0 : 10, p === 1 ? 10 : 40, p === 1 ? 1 : p === 2 ? 21 : 160, 20, 160][k],
      step = k === 2 && p === 2 ? 1 : 20,
      limit = w + d,
      events =
        k === 2
          ? Array.from({ length: Math.ceil(d / step) }, (_, i) => w + i * step)
          : k === 1
            ? [w, limit - 10, limit]
            : k === 4
              ? r
                ? [20, 30, 35, 60, 70]
                : [35, 65, 75]
              : [w];
    return {
      w,
      wind: w,
      d,
      step,
      limit,
      events,
      end: k === 4 ? 201 : k === 0 ? Math.max(limit, w + 5) + 6 : limit + 6,
      stop: [w + 3, w + Math.min(14, d - 2), w + Math.min(23, d - 1), w + 7, 39][k],
      R: [p === 4 ? 10 : 8, 12, 48, 10, 0][k],
    };
  }
  function marksFor() {
    let { w, d, limit: e, events, end } = schedule(),
      k = state.skill;
    return [
      ...new Set([
        0,
        w / 2,
        w - 1,
        w,
        w + 1,
        ...[
          [w + 3, w + 5],
          [e - 11, e - 10, e - 5, e + 3],
          [w + 3, w + 5, w + 19, ...events.slice(0, 9)],
          [w + 8],
          [19, 20, 29, 30, 34, 35, 37, 40, 45, 55, 65, 74, 75],
        ][k],
        e - 1,
        e,
        end - 1,
        end,
      ]),
    ]
      .filter((t) => t >= 0 && t <= end)
      .sort((a, b) => a - b);
  }
  // 控制与被控制分开：光丝只代表持续牵引信号，不推断客户端实际移动距离。
  function inward(t, p, r, tether = false) {
    let { w, d, limit, R, end, stop } = schedule(tether ? 3 : 0, p),
      age = t - w,
      owner = P(-1.3 + 1.3 * sm(0, w, t), -1),
      pts = [P(-6.55, 2.3), P(6.5, 0.6), P(1.9, -5.25)],
      linked = [],
      targets = [],
      people = [],
      wind = t >= 0 && age < 0;
    if (!tether) {
      let move = sm(w * 0.34, w, t);
      if (r === 1) {
        pts[0] = mix(pts[0], P(-9.5, 3), move);
        pts[1] = mix(P(10, 1), P(5, 0.6), move);
      }
      if (r === 3) pts = pts.map((pt) => mix(pt, mul(pt, 2.85), move));
      if (r === 6) pts = [P(0, -1, 2.4), P(10, 2), P(9, -6)];
    }
    for (let j = 0; j < 3; j++) {
      let x = pts[j],
        inside = age >= 0 && len(sub(x, owner)) <= R,
        valid = inside && (tether || r !== 5);
      if (inside) targets.push(j);
      let pull =
        valid && j < 2 && !(tether ? r === 2 : r === 4) && len(P(x[0] - owner[0], x[2] - owner[2])) > 0.00317;
      let until = tether && r === 1 && !j ? w + 8 : limit,
        dist =
          pull && !(r === 2 && !tether)
            ? clamp((Math.min(t, until) - w) * (tether ? 0.018 : 0.03), 0, 0.46)
            : 0;
      let q = mix(x, owner, dist);
      q[1] = x[1];
      people.push(q);
      if (pull && age >= 0 && t < until)
        linked.push({ j, from: lift(q, 1), to: lift(owner, 1), age, duration: until - w });
    }
    return {
      k: tether ? 3 : 0,
      t,
      p,
      r,
      owner,
      people,
      targets,
      links: linked,
      wind: w,
      age,
      d,
      R,
      end,
      stop,
      aura: wind ? R : 0,
      ringR: closingRadius(R * (tether ? 0.9 : 0.92), t, 0, w),
      impact: age >= 0 && age < 1,
      off: t < 0 || t >= end,
      phase: wind
        ? '前摇 · 内圈剩余 ' + closingRadius(R * (tether ? 0.9 : 0.92), t, 0, w).toFixed(2) + ' 格'
        : age < 1
          ? '范围结算一次 · ' + targets.length + ' 个受击候选'
          : linked.length
            ? (tether ? '持续牵引' : '水平牵引') +
              ' · ' +
              linked.length +
              ' 路' +
              (!tether && r === 2 ? ' / 全抗无位移' : '')
            : age < 4
              ? '脉冲消散'
              : '牵引已结束',
    };
  }
  function lifted(t, p, r) {
    let { w, d, limit, R, end, stop } = schedule(1, p),
      age = t - w,
      active = age >= 0 && t < limit,
      closing = active && t >= limit - 10,
      after = t - limit,
      center = P(0, 1),
      people = [],
      speed = p === 2 ? 0 : 0.22;
    function bodyAt(x, z, delay, block) {
      let h = block ? 0 : Math.min(5.86, clamp(Math.min(t, limit) - w - delay, 0, d) * speed * 0.83);
      return add(center, P(x, z, Math.max(0, h - 0.047 * Math.max(0, after) ** 2)));
    }
    let main = bodyAt(1.75 * sm(0, w, t), 0.75 * sm(4, w, t), 0, r === 2);
    people.push(main);
    if (r === 1) {
      let leaving = 14 * sm(w + 7, w + 22, t);
      main[0] += leaving;
      if (leaving > 10.1) main[1] = Math.max(0, main[1] - (leaving - 10.1) * 1.08);
      people.push(bodyAt(-14 + 10 * sm(w + 3, w + 14, t), -1, 7, false));
    }
    if (r === 4) people.push(bodyAt(-5, 1, 0, false), bodyAt(13.6 - 8 * sm(w + 3, w + 15, t), -3, 8, false));
    let locked =
      t >= 0 &&
      t < limit &&
      !(r === 3 && age >= 6) &&
      Math.hypot(main[0] - center[0], main[2] - center[2]) <= R &&
      main[1] <= 6;
    return {
      k: 1,
      t,
      p,
      r,
      R,
      end,
      stop,
      owner: below,
      center,
      people,
      wind: w,
      age,
      d,
      active,
      closing,
      after,
      locked,
      speed,
      off: t < 0 || t >= end,
      phase:
        age < 0
          ? '预警 · 场心已固定'
          : closing
            ? '仍在抬升 · 重力恢复前 ' + Math.ceil(limit - t) + ' 刻'
            : active
              ? '逆重力生效' + (r === 2 ? ' · 主目标受阻' : speed ? ' · 竖向上浮' : ' · 零抬升速度')
              : after < 6
                ? '重力恢复 · 光屑落下'
                : '场地已清',
    };
  }

  // 场景给出每人的支撑样本；不以冠环代表确实造成位移或扣血。
  function airborne(h, elytra = false) {
    return elytra || h < 0 || h > 4;
  }
  function falling(t, p, r) {
    let { w, d, step, limit, R, end, stop } = schedule(2, p),
      age = t - w,
      after = t - limit,
      active = age >= 0 && after < 0,
      check = active && age % step < 1,
      flash = active ? Math.max(0, 1 - (age % step) / 5) : 0,
      owner = P(-4, -2),
      ids = [],
      push = [],
      people = [],
      fixtures = [];
    function target(x, z, h, support = h, elytra = false, vel = 0) {
      let j = people.length,
        pt = P(x, z, h);
      people.push(pt);
      fixtures.push({ support, elytra, vel });
      if (!airborne(support, elytra) || len(sub(pt, owner)) > R || t < 0 || t >= end) return;
      ids.push(j);
      if (active && support >= 0 && vel > -0.08) push.push(j);
    }
    let y = 6.45 - 0.9 * sm(w, w + 25, t) + 0.36 * Math.sin(t * 0.085),
      x = 1.45 * Math.sin((t - 20) * 0.039);
    if (r === 1) {
      target(-3.35, 0.25, 6 - 3 * sm(w + 25, w + 45, t));
      target(3.65, -1, 2.4 + 3.9 * sm(w + 3, w + 20, t));
    } else if (r === 2 || r === 3) target(0, 0, r === 2 ? 4 : 4.01);
    else if (r === 4) target(0, 0, 6, -1);
    else if (r === 5) target(x, 0, 2, 2, true);
    else if (r === 6) {
      let v = clamp(age, 0, 26);
      target(0, 0, 9 - v * 0.28, 9 - v * 0.28, false, -0.28);
    } else target(x, 0.2, y);
    let ghosts = after >= 0 && t < end ? falling(limit - 0.001, p, r) : null;
    if (ghosts) ids.length = 0;
    return {
      k: 2,
      t,
      p,
      r,
      owner,
      people,
      ghosts: ghosts ? ghosts.ids.map((j) => [j, ghosts.people[j]]) : [],
      wind: w,
      age,
      R,
      d,
      end,
      stop,
      after,
      step,
      active,
      flash,
      check,
      fixtures,
      ids,
      push,
      targets: after < 0 ? ids : [],
      ringR: closingRadius(1.83, t, 0, w),
      off: t < 0 || t >= end,
      phase:
        after >= 0
          ? '压制结束 · 冠环退场'
          : !ids.length
            ? '无合格空中目标'
            : age < 0
              ? '高空预警 · ' + ids.length + ' 个目标'
              : (check ? '第 ' + (Math.floor(age / step) + 1) + ' 次伤害检查' : '高空压制中') +
                ' · ' +
                ids.length +
                ' 个目标' +
                (r === 4 ? '，无支撑不压速' : ''),
    };
  }
  function snap() {
    let { tick: t, skill: k, route: r, preset: p, abort } = state,
      s;
    if (k === 4) {
      let { stop, end } = schedule(),
        waves = [inward(t - (r ? 0 : 15), 0, 0), lifted(t - (r ? 0 : 5), 0, 0), falling(t, 0, 0)];
      let [a, b, c] = waves;
      c.people[0][0] += 5.4;
      b.people[0][0] -= 5.4;
      b.center[0] -= 5.4;
      a.people[2] = below;
      s = {
        k,
        t,
        waves,
        owner: a.owner,
        people: [a.people[0], a.people[1], b.people[0], c.people[0]],
        stop,
        end,
        off: t >= end,
        phase: (r ? '同时起手' : 't35 同时生效') + ' · 左侧上浮 / 中部向心 / 右侧下行',
      };
    } else
      s =
        k === 0
          ? inward(t, p, r)
          : k === 1
            ? lifted(t, p, r)
            : k === 2
              ? falling(t, p, r)
              : inward(t, p, r, true);
    s.cancel = !!abort && t >= s.stop;
    if (s.cancel || s.off)
      Object.assign(s, {
        off: true,
        waves: [],
        ghosts: [],
        active: false,
        ids: [],
        push: [],
        targets: [],
        check: false,
        links: [],
        aura: 0,
        ringR: 0,
        locked: false,
        impact: false,
        closing: false,
        phase: s.cancel ? '已中断 · 即时清场' : '片段结束',
      });
    return s;
  }
  function camera(s) {
    let { k, owner, people } = s,
      v = state.view,
      near = people[0],
      eye = P(0.35, 15.4, 11.4),
      look = P(0, 0.54, 0.36),
      lens = 0.54;
    if (k === 1) {
      eye = P(1.75, 23.2, 13.1);
      look = P(0, 3.4, 1.15);
      lens = 0.495;
    }
    if (k === 2) {
      eye = P(3.75, 9.3, 9.66);
      look = lift(near, 2);
      lens = 0.396;
      if (s.r === 1) {
        eye = P(1, 14.1, 10.8);
        look = P(0, 0, 6.92);
        lens = 0.442;
      }
    }
    if (k === 4) {
      eye = P(-0.45, 25.7, 14.8);
      look = P(-2.65, 2.7, 2.66);
      lens = 0.489;
    }
    if (v === 1) {
      let h = [22, 28, 18, 22, 36][k];
      eye = P(0, k === 1 ? 1.002 : -0.998, h);
      look = P(0, k === 1 ? 1 : -1);
      lens = 0.515;
    }
    if (v === 2) {
      eye = P(3, 14.5, 1.15);
      look = P(0, 1, 2.8);
      lens = 0.42;
      if (k === 2) {
        eye = add(near, P(0.85, 6.26, -4.75));
        look = lift(near, 2.67);
        lens = 0.39;
      }
    }
    if (v === 3) {
      eye = lift(near, 1.62);
      look =
        k === 1 ? add(eye, P(-0.58, -3, -1.48)) : k === 2 ? add(eye, P(0.14, -3, 1.23)) : lift(owner, 0.17);
      lens = 0.77;
    }
    if (v === 4) {
      eye = add(near, P(1.95, 6.7, 2.47));
      look = lift(near, k === 2 ? 2.26 : 1);
      lens = 0.48;
    }
    if (v === 5) {
      eye = P(0.24, 19.8, 3.54);
      look = P(0, 0, 4.63);
      lens = 0.361;
    }
    let fw = unit(sub(look, eye)),
      rt = unit(cross(fw, Y)),
      up = cross(rt, fw);
    return { eye, fw, rt, up, lens, guard: +(v === 3) };
  }

  function compose(s, cam) {
    if (s.off) return [];
    if (s.waves) return s.waves.flatMap((f) => compose(f, cam));
    let { k, t, r, p, owner, people, age, d, wind: w, after, links, aura, R } = s,
      q = !!state.quiet,
      fp = state.view === 3,
      A = [];
    let c = hex(state.mono ? 'bd91ff' : ['a56be8', 'b88cff', '7952da', 'b76cff'][k]),
      hot = mix(c, [1, 1, 1], 0.78),
      ice = mix(c, [0.64, 0.91, 1], 0.7),
      edge = state.mono ? c : hex(['6238dc', '9164ef', '5736cd', '6939eb'][k]);
    function quad(a, b, d, e, color, alpha, type = 0) {
      if (alpha <= 0.001) return;
      for (let [x, u, v] of [
        [a, -1, -1],
        [b, -1, 1],
        [d, 1, 1],
        [a, -1, -1],
        [d, 1, 1],
        [e, 1, -1],
      ])
        A.push(...x, ...color, alpha, u, v, type);
    }
    function line(a, b, w, color = c, al = 1, flat = false, type = 0) {
      let diff = sub(b, a),
        side = mul(unit(cross(diff, flat ? Y : sub(cam.eye, mix(a, b, 0.5)))), w);
      quad(sub(a, side), add(a, side), add(b, side), sub(b, side), color, al, type);
    }
    function stroke(pts, w, color, al, flat = false, type = 0) {
      for (let j = 1; j < pts.length; j++) {
        let a = pts[j - 1],
          b = pts[j];
        line(mix(a, b, -0.026), mix(a, b, 1.026), w, color, al, flat, type);
      }
    }
    function halo(a, r, col, al, flat = false, y = r, star = false) {
      if ((q && !star) || (flat && !state.lighting)) return;
      let u = mul(flat ? P(1, 0) : cam.rt, r),
        v = mul(flat ? P(0, 1) : cam.up, y);
      quad(
        sub(sub(a, u), v),
        add(sub(a, u), v),
        add(add(a, u), v),
        sub(add(a, u), v),
        col,
        al,
        flat ? 3 : star ? 4 : 1
      );
    }
    function ring(a, r, w, col, al, start = 0, span = TAU) {
      if (r <= 0 || al <= 0) return;
      w = Math.min(r * 0.7, Math.max(w, len(sub(a, cam.eye)) * 0.0066));
      let count = Math.max(3, Math.ceil(span * Math.max(10, r * 4.6))),
        arr = [];
      for (let j = 0; j <= count; j++) arr.push(add(lift(a, 0.033), rad(start + (span * j) / count, r)));
      stroke(arr, w, col, al, true);
    }
    function spark(a, side, n, id, age, life, power = 1) {
      if (q) return;
      for (let j = 0; j < n; j++) {
        let m = id + j * 201,
          u = age / life / (0.58 + 0.42 * rand(m)),
          al = cut(0.28, 1, u);
        if (u < 0 || al < 0.01) continue;
        let v = add(rad(rand(m + 4) * TAU, 0.32 + 0.68 * rand(m + 13)), mul(Y, 0.28 + rand(m + 2) * 1.28));
        let pt = add(a, mul(v, side * (1 - (1 - u) ** 2)));
        pt[1] -= side * 0.48 * u * u;
        line(pt, add(pt, mul(v, 0.06 * side + 0.044)), 0.039, hot, power * al);
        halo(pt, 0.11, c, 0.62 * al);
      }
    }

    function at(o, a, r, h = 0) {
      return lift(add(o, rad(a, r)), h);
    }
    function bar(a, b, width, tint, alpha, flat = false) {
      if (!q) line(a, b, width * 3.3, c, 0.22 * alpha, flat);
      line(a, b, width, tint, alpha, flat);
    }
    function facet(o, a, rx, ry, col, al, flat = true) {
      let along = rad(a, rx),
        side = flat ? rad(a + Math.PI / 2, ry) : mul(Y, ry);
      quad(add(o, along), add(o, side), sub(o, along), sub(o, side), col, al, 2);
    }
    function ridge(o, theta, r, span, depth, lw, tint, amp) {
      let tip = at(o, theta, r - depth);
      for (let sign of [-1, 1]) bar(at(o, theta + sign * span, r), tip, lw, tint, amp, true);
    }
    function star(o, scale, al, col = hot) {
      halo(o, scale * 2.7, c, 0.39 * al);
      halo(o, scale * 0.7, col, 1.84 * al, false, scale * 1.69, true);
      halo(o, scale * 1.26, col, 0.82 * al, false, scale * 0.37, true);
    }
    function rim(o, rad0, width, alpha, col = c) {
      ring(o, rad0, width, col, alpha);
      if (!q) ring(o, rad0 - 0.08, width * 2.8, edge, alpha * 0.2);
    }
    function lineDot(a, b, v, size, al) {
      let x = mix(a, b, v);
      halo(x, size * 2, c, al * 0.5);
      halo(x, size, hot, al * 1.35, false, size, true);
    }

    // 引力脉冲：四向楔标和计时圈同时截止。向内掠过的尘光不在原位循环。
    if (k === 0) {
      let ground = lift(owner, 0.048);
      if (aura) {
        let v = 1 - s.ringR / (0.92 * R),
          a = 0.62 + 0.38 * sm(0, 4, t);
        rim(owner, R, 0.095, a);
        halo(ground, R * 1.14, edge, 0.053, true);
        for (let j = 0; j < 4; j++) {
          let u = (j * TAU) / 4;
          ring(owner, R - 0.31, 0.075, ice, 0.88 * a, u - 0.19, 0.38);
          ridge(ground, u, R - 0.23, 0.078, 0.86, 0.123, hot, 0.93 * a);
          ridge(ground, u, R - 0.63, 0.052, 0.56, 0.066, c, 0.77 * a);
          for (let h of [-1, 1]) {
            let d = u + h * 0.235;
            bar(at(ground, d, R - 0.38), at(ground, d, R - 0.05), 0.085, c, 1.15 * a, true);
          }
          ring(owner, s.ringR, 0.097, hot, a, u + 0.046, TAU / 4 - 0.092);
          if (!q && s.ringR > 0.4) {
            let b = s.ringR;
            halo(at(ground, u, b), 0.57, c, 0.29, true);
            facet(at(ground, u, b), u, 0.198, 0.097, hot, a);
          }
        }
        if (!q)
          for (let i = 0; i < 24; i++) {
            let theta = i * 2.39996,
              f = frac(t * 0.055 + rand(87 + i)),
              x = at(ground, theta, (0.96 - f * 0.135) * R, 0.06 + 0.24 * Math.sin(f * 3.14));
            line(x, add(x, rad(theta, 0.23)), 0.056, ice, 0.86 * Math.sin(Math.PI * f));
          }
      }
      if (age >= 0 && age < 4.6) {
        let q0 = sat(age / 3.75),
          alpha = cut(2.35, 4.6, age);
        halo(ground, 3.34, c, (0.19 + 0.45 * sm(0.35, 2.8, age)) * alpha, true);
        halo(lift(ground, 0.64), 2.2, c, 0.21 * alpha, false, 1.28);
        for (let j = 0; j < (q ? 14 : 46); j++) {
          let id = j * 203 + 17,
            u = (TAU * (j + 0.58 * rand(id))) / (q ? 14 : 46),
            d0 = rand(id + 1) * 0.78,
            l = sat((age + 0.3 - d0) / (3.75 - d0)),
            v = sm(0, 1, l),
            a = (0.77 + 0.23 * rand(id + 18)) * R,
            height = 0.06 + rand(id + 6) * 0.64;
          let x = at(ground, u, a * (1 - v) + 0.1, height * (1 - v * 0.9)),
            y = at(
              ground,
              u,
              Math.min(R - 0.04, a * (1 - v) + 0.19 + (0.42 + 1.38 * Math.sin(l * Math.PI)) * cut(0.66, 1, l)),
              height * 0.77
            );
          let al = alpha * (0.36 + 0.64 * Math.sin(l * Math.PI));
          if (age < d0 * 0.42 || l >= 1) continue;
          if (!q) {
            line(x, y, 0.84, edge, al * 0.65, false, 6);
            halo(x, 0.69, c, al * 0.28, false, 0.34);
          }
          let half = mix(x, y, 0.38);
          line(half, y, 0.065, edge, al * 0.55);
          bar(x, half, 0.069, j % 3 ? c : hot, al * 0.84);
          lineDot(x, y, 0.015, 0.165, al * 1.15);
        }
        if (!q && age >= 1.4) spark(ground, 0.96, 14, 318, age - 1.4, 3, 0.78);
      }
      for (let { from: a, to: b, j, age: h, duration: ttl } of links) {
        let v = sub(b, a),
          side = unit(cross(v, Y)),
          al = cut(ttl - 1.6, ttl, h),
          n = q ? 2 : 3;
        for (let i = 0; i < n; i++) {
          let f = frac(h * 0.15 + i / n + j * 0.117),
            l = sat(f * 1.15),
            amp = al * (0.48 + 0.5 * Math.sin(l * Math.PI)),
            start = Math.max(0, l - 0.21);
          let offset = mul(side, (i - 1) * 0.164);
          let u = add(add(mix(a, b, l), offset), mul(Y, 0.085 * Math.sin(l * 5 + i))),
            back = add(mix(a, b, start), offset);
          if (l < 0.02 || l >= 1) continue;
          bar(back, u, 0.078, i === 1 ? hot : c, amp);
          lineDot(back, u, 0.9, 0.185, amp);
        }
      }
    }

    // 逆重力场：六处短翼借用六曜节奏，不绘满内网。所有漂浮细节共用 24 个固定采样位。
    if (k === 1) {
      let o = s.center,
        foot = lift(o, 0.042),
        warm = age < 0,
        closing = s.closing,
        soft = s.speed > 0 ? 1 : 0,
        hold = after >= 0,
        a = warm ? 0.52 + 0.36 * sm(0, w, t) : 1;
      let beat = closing ? 0.5 + 0.5 * Math.cos(((t - (w + d - 10)) * TAU) / 4) : 0,
        shine = closing ? 0.63 + beat * 0.37 : 0,
        white = mix(c, [1, 0.985, 1], shine),
        peel = hold ? cut(0, 6, after) : 1;
      if (!hold) {
        rim(o, R, 0.146, a, closing ? mix(c, hot, 0.39 + 0.53 * beat) : c);
        let pulse = 0.5 + 0.5 * Math.sin(t * 0.29);
        for (let j = 0; j < 6; j++) {
          let phi = (j * TAU) / 6 + 0.13,
            br = at(foot, phi, R - 0.74);
          let color = closing ? white : ice;
          ring(o, R - 0.37, 0.11, color, a * (0.55 + 0.22 * pulse + shine * 0.7), phi - 0.295, 0.59);
          for (let h of [-1, 1]) {
            let tip = at(foot, phi, R - 1.36),
              turn = at(foot, phi + h * 0.084, R - 0.6),
              outer = at(foot, phi + h * 0.238, R - 0.6);
            bar(tip, turn, 0.12, color, a * (0.78 + 0.5 * shine), true);
            bar(turn, outer, 0.075, white, a * 0.78, true);
            if (!q) {
              let angle = phi + h * 0.34;
              bar(at(foot, angle, R - 0.57), at(foot, angle, R - 0.03), 0.087, color, a * 0.88, true);
              halo(br, 1.75, c, (0.13 + shine * 0.29) * a, true);
            }
          }
          facet(br, phi, 0.42, 0.245, closing ? white : hot, 1.32 * a);
          halo(br, 0.84, white, shine * 0.67);
          if (!warm) {
            let h = 0.56 + 0.24 * pulse + shine * 0.51;
            for (let x of [-1, 1])
              bar(at(br, phi + x * 1.57, 0.32, 0.2), lift(br, h), 0.082, color, 0.67 + shine * 0.46);
          }
          if (!q) {
            let u = phi + 0.4 + frac(t * 0.013) * TAU;
            ring(o, R - 0.17, 0.067, hot, 0.68 * a, u, 0.108);
          }
        }
        if (s.locked) {
          let m = people[0];
          for (let j = 0; j < 4; j++) {
            let phi = (j * TAU) / 4 + t * 0.011;
            ring(m, 0.86, 0.077, hot, a * 0.96, phi + 0.19, 1.17);
            facet(at(m, phi, 0.765, 0.036), phi, 0.161, 0.104, white, a);
          }
          halo(lift(m, 0.06), 1.43, c, 0.29, true);
        }
        if (!q) {
          halo(foot, R * 1.18, edge, (warm ? 0.058 : 0.136) + 0.09 * shine, true);
          // 六段彼此分离的贴地雾光，向上翻，内圈保持通透。
          for (let m = 0; m < 6; m++) {
            let u = (TAU * m) / 6 + 0.13,
              h = frac(t * 0.057 + m * 0.415),
              pos = at(foot, u, R - 0.92, 0.25 + (warm ? 0.24 : 0.82) * h);
            let amp = (warm ? 0.092 : 0.215) * Math.sin(h * Math.PI);
            halo(pos, 1.6, white, amp, false, 0.37 + h * 0.4);
            if (!warm) {
              for (let s of [-1, 1]) {
                let a = at(foot, u + s * 0.082, R - 1.1, 0.11);
                line(a, add(lift(a, 0.46 + h), rad(u, -0.32)), 0.68, white, amp * 1.4, false, 6);
              }
            }
          }
        }
      }
      let tm = Math.min(w + d, t),
        count = q ? 9 : 24;
      for (let i = 0; i < count; i++) {
        let seed = 666 + i * 313,
          u = i * 2.39996323,
          dist = (0.196 + 0.72 * Math.sqrt(rand(seed))) * R,
          period = 22 + rand(seed + 1) * 14,
          f = frac((Math.max(0, tm - w) + period * rand(seed + 8)) / period),
          height = warm
            ? 0.1 + 0.27 * (0.5 + 0.5 * Math.sin(t * 0.19 + i))
            : 0.32 + soft * 5.08 * f * sm(-2, 10, tm - w),
          amp =
            peel *
            (warm
              ? 0.47 + 0.23 * Math.sin(t * 0.16 + i)
              : (0.67 + 0.39 * shine) * (0.15 + 0.85 * Math.sin(f * Math.PI) ** 0.72));
        let pt = at(foot, u + 0.019 * Math.sin(tm * 0.13 + i), dist, height - Math.max(0, after) ** 2 * 0.045);
        if (pt[1] < 0.06) continue;
        let tint = i % 3 ? white : ice,
          scale = (0.125 + 0.14 * rand(seed + 2)) * (warm ? 0.67 : 1),
          glow = amp * (warm ? 0.69 : 1.16);
        if (i % 3 === 0 && !q) {
          let axis = rad(i + tm * 0.093, scale * 1.21),
            across = mul(
              unit(add(Y, rad(i + tm * 0.061 + Math.PI / 2, Math.cos(tm * 0.14 + i) * 1.6))),
              scale * 1.28
            );
          quad(sub(pt, axis), add(pt, across), add(pt, axis), sub(pt, across), tint, glow * 0.93, 2);
          line(add(pt, across), add(pt, axis), 0.041, hot, glow);
          halo(pt, 0.43, tint, 0.42 * glow);
        } else star(pt, scale, glow, tint);
        if (!warm && !hold && soft) {
          let tail = Math.min(height - 0.1, (0.58 + rand(seed + 35) * 1.12) * (closing ? 0.49 : 1));
          bar(lift(pt, -tail), pt, 0.045, tint, glow * 0.82);
          if (!q) {
            line(lift(pt, -tail), pt, 0.48, c, 0.33 * glow, false, 6);
            if (i % 3 === 0) halo(lift(pt, -0.38), 0.65, c, 0.34 * glow, false, 1.44);
          }
        }
      }
    }

    // 龙威坠界：外冠标身份，细断环只在预警期计时。分束光帘沿真实竖轴向下冲刷，中轴始终留空。
    if (k === 2) {
      let warm = age < 0,
        gone = after >= 0,
        flash = s.flash,
        remain = gone ? cut(0, 6, after) : 1;
      for (let [j, foot] of gone ? s.ghosts : s.ids.map((i) => [i, people[i]])) {
        let top = lift(foot, 4.4),
          lip = lift(top, -0.48),
          opacity = (0.63 + 0.37 * sm(0, 6, t)) * remain,
          rad0 = 2.04 - 0.09 * flash;
        let e = Math.min(t, w + d),
          rot = 0.69 + 0.215 * Math.sin(e * 0.052 + j * 0.65);
        let sheen = mix(c, hot, 0.23 + flash * 0.59);
        rim(top, rad0, 0.08, opacity * (1.02 + 0.31 * flash), sheen);
        if (!warm && !gone) ring(lip, 1.59, 0.054, hot, 0.7 + 0.35 * flash);
        for (let z = 0; z < 8; z++) {
          let u = rot + (z * TAU) / 8;
          let node = at(top, u, rad0 - 0.145);
          facet(node, u, 0.165, 0.104, hot, opacity);
          ring(top, rad0 - 0.151, 0.052, ice, opacity * 0.86, u + 0.056, 0.67);
          if (warm && s.ringR > 0) ring(lip, s.ringR, 0.068, hot, opacity, u + 0.07, 0.628);
          if (z % 2 === 0) {
            let tip = at(lip, u, 1.59, 0.04);
            for (let h of [-1, 1])
              bar(at(top, u + h * 0.146, rad0), tip, 0.059, sheen, opacity * (0.77 + flash * 0.57));
            star(tip, 0.141, opacity * 0.7);
          }
        }
        if (gone || warm) continue;
        for (let i = 0; i < 4; i++) {
          let u = rot + (i * TAU) / 4,
            width = (0.335 + 0.06 * Math.sin(age * 0.28 + i)) * (fp ? 0.81 : 1),
            strength = (0.83 + 0.36 * flash) * (fp ? 0.61 : 1),
            high = at(lip, u, 1.59),
            flow = frac(age * 0.1 + i * 0.263);
          let path = (v, x) =>
            at(
              lip,
              u + 0.08 * v + 0.025 * Math.sin(v * 4 + age * 0.18 + i) + x * width * (1 - 0.89 * v),
              1.59 - 0.21 * v,
              -v * (3.9 + 0.12 * Math.sin(i * 6 + age * 0.13))
            );
          let tail = sm(-1.55, 3.55, age);
          let whole = Math.max(0.035, tail);
          if (!q) {
            quad(
              path(0, -1),
              path(0, 1),
              path(whole, 1),
              path(whole, -1),
              mix(c, ice, 0.2 + i * 0.025),
              0.72 * strength,
              5
            );
            line(path(0.01, 0), path(whole, 0), 0.68, edge, strength * 0.34, false, 6);
            halo(high, 0.83, c, 0.28 * strength);
          }
          for (let n = 0; n < (q ? 1 : 4); n++) {
            let side = [0, -0.78, 0.78, -0.43][n],
              f = frac(flow + 0.25 * n),
              a = Math.max(0, f - 0.27),
              b = Math.min(f, whole);
            if (a >= b) continue;
            let amp = (0.52 + 0.52 * Math.sin(Math.PI * f)) * strength * cut(0.79, 1, f) * sm(0, 0.22, f);
            let h = path(b, side),
              from = path(a, side);
            bar(from, h, n === 0 ? 0.053 : 0.032, n % 2 ? ice : hot, amp);
            if (n === 0) star(h, 0.155, amp * 0.79);
          }
          if (q) bar(high, path(whole, 0), 0.085, ice, strength * 0.83);
          if (!q && tail > 0.65)
            for (let n = 0; n < 5; n++) {
              let f = frac(age * 0.078 + rand(235 + i * 873 + n * 31)),
                pt = at(foot, u + (rand(176 + i * 210 + n) - 0.5) * 0.46, 1.41 + 0.42 * f, 1.35 - f * 1.82);
              let a = cut(0.45, 1, f) * sm(0, 0.3, f) * strength;
              line(pt, lift(pt, 0.124), 0.032, ice, 0.9 * a);
              star(pt, 0.085, a);
            }
        }
      }
    }

    if (k === 3) {
      let w = s.wind;
      // 预警环只存在于 [0,w)。生效帧只留中心柔光，不能把半径突然扩回去。
      if (aura > 0) {
        ring(owner, aura, 0.137, c, 1.17);
        let base = lift(owner, 0.034);
        for (let i = 0; i < 12; i++) {
          let ang = (i * TAU) / 12;
          ring(owner, s.ringR, 0.086, hot, 0.98, ang + 0.044, 0.433);
          for (let j of [-1, 1])
            line(add(base, rad(ang, 9.52)), add(base, rad(ang + j * 0.029, 9.95)), 0.094, c, 1, true);
        }
      }
      if (t >= w && t < w + 4) halo(lift(owner, 0.032), 6, c, 0.35 * cut(0, 4, t - w), true);
      if (r !== 2) {
        for (let j = 0; j < 2; j++) {
          let ended = r === 3 || (j === 0 && r === 1) ? w + 8 : w + 20,
            age = t - ended;
          if (age >= 0 && age < 4) {
            spark(lift(people[j], 1), 0.35, 8, j * 447, age, 4, 0.63);
            halo(lift(people[j], 1), 0.82, c, 0.38 * cut(0, 4, age));
          }
        }
      }
      for (let { from: a, to: b, j, age: h } of links) {
        let axis = unit(sub(b, a)),
          normal = unit(cross(axis, Y)),
          N = Math.max(2, Math.round(len(sub(b, a)) / 0.474)),
          beat = frac(h / 8 + j * 0.13),
          l = 1;
        if (q) line(a, b, 0.072, c, 0.78);
        else
          for (let i = 0; i < N; i++) {
            let u = (i + 0.5) / N,
              ctr = mix(a, b, u),
              e = i % 2 ? 0.34 : 1.18,
              tilt = add(mul(normal, Math.cos(e)), mul(Y, Math.sin(e))),
              pts = [];
            let shine = cut(0.02, 0.21, Math.abs(beat - u));
            for (let m = 0; m <= 12; m++) {
              let theta = (TAU * m) / 12;
              pts.push(
                add(
                  ctr,
                  add(
                    mul(axis, (Math.cos(theta) * len(sub(b, a)) * 0.63) / N),
                    mul(tilt, 0.143 * Math.sin(theta))
                  )
                )
              );
            }
            stroke(pts, 0.063, mix(c, hot, shine), 0.86 + 0.57 * shine);
            if (shine > 0.01) halo(ctr, 0.46, c, shine * 0.44);
          }
        for (let x of [-1, 1]) {
          let pt = mix(a, b, beat);
          line(pt, add(add(pt, mul(axis, -0.28)), mul(Y, 0.16 * x)), 0.079, hot, 0.94);
        }
        halo(a, 0.96, edge, 0.41);
        halo(b, 1.35, c, 0.28);
        if (!q)
          for (let i = 0; i < 3; i++) ring(people[j], 0.58, 0.071, c, 0.85, (i * TAU) / 3 - t * 0.11, 1.39);
      }
    }

    return A;
  }
  function render() {
    let s = snap(),
      cam = camera(s),
      a = s.people.slice(),
      hide = state.view === 3;
    if (hide) a[0] = below;
    let b = {
      ...state,
      ...cam,
      size: [cv.width, cv.height],
      tex: 0,
      dep: 1,
      center: O,
      rad: 1,
      terrain: 0,
      owner: s.owner,
      target0: a[0] || below,
      target1: a[1] || below,
      target2: a[2] || below,
      target3: a[3] || below,
      showOwner: +(state.body && s.k !== 1 && s.k !== 2),
      obstacle: state.wallAt ?? (s.k === 2 ? [0.5, 4.1, 3.86] : [-0.31, 0, 3.86]),
      skill: 1,
      roof: +(s.k === 1 && s.r === 2),
      roofAt: P(1.75, 1.75),
      raise: 0,
      water: 0,
      scaleBody: 1,
      stride: 0,
    };
    let cache = [
      b.eye,
      b.fw,
      b.lens,
      b.day,
      b.wall,
      b.obstacle,
      b.skill,
      b.roof,
      b.body,
      b.owner,
      b.showOwner,
      a,
    ].join(':');
    gl.viewport(0, 0, cv.width, cv.height);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    if (cache !== oldScene) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, bg);
      scene(b);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      oldScene = cache;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    copy(b);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    let A = compose(s, cam);
    if (A.length) {
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      chunk(b);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(A), gl.DYNAMIC_DRAW);
      gl.drawArrays(gl.TRIANGLES, 0, A.length / 10);
      gl.bindVertexArray(null);
      gl.disable(gl.BLEND);
    }
    s.triangles = A.length / 30;
    return s;
  }

  const current = () => state.skill;
  return {
    state,
    render,
    check: () => gl.getError(),
    endTick: () => schedule().end,
    marks: () => marksFor().map((t) => [t, 't ' + t]),
    info: () => ({ views: VIEWS, scenarios: routes[current()], options: presets[current()] }),
  };
}
