// 使用同一源刻求分镜和画面；机位只改变观察点。
import { add, sub, mul, dot, norm, cross, mix, clamp, sm, cut, hex, TAU, rand } from '../math.js';
import { loadShaders, program, buffer } from '../renderer.js';

export async function open(cv) {
  const sh = await loadShaders({
    screen: 'screen.vert',
    space: 'trail.vert',
    world: 'storm-scene.frag',
    air: 'storm-trail.frag',
    copy: 'storm-light.frag',
  });

  const state = {
    skill: 0,
    view: 0,
    tick: 70,
    playing: true,
    legacy: 0,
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

  // 以施法源刻推演分镜，随机样本只依赖事件与段号。场景切换和倒拖均不累积状态。
  const modes = ['电涌 · 三波', '电涌 · 冲刺', '连锁惩戒', '守护', '重力锁链'],
    codes = ['A05 · 01', 'A05 · 02', 'A06', 'B01', 'B02'];
  const VIEWS = ['战场斜视', '正顶', '低侧视', '第一人称', '近景跟拍', '全高远景', '面向落点'];
  const routes = [
    ['一人 · 两处补点', '追踪中失去目标', '三圈局部重叠'],
    ['折返与急转', '瞬移断尾', '停步再走'],
    ['完整四跳', '首锁失效', '第二跳受阻仍传导', '只有第一人', '首跳被墙拦截'],
    ['三人同时分伤', '同人再分伤', '中途转为敌对', '无有效分伤'],
    ['双人牵引', '一人视线中断', '仅造成伤害', '牵引提前结束'],
  ];
  const presets = [
    ['默认 · 三波落雷', '最短波距 10 刻', '单波 · 自绘雷柱'],
    ['三层碎电', '腰部单层对照'],
    ['默认 · 2 刻一跳', '慢间隔 · 5 刻一跳', '零前摇 · 1 刻一跳'],
    ['随机弧面 · 第一组', '随机弧面 · 第二组'],
    ['默认前摇 · 20 刻', '短前摇 · 8 刻', '长前摇 · 40 刻', '零前摇'],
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
  // 同一入射的三维弧面固定。同路未断时只刷新脉冲，断开后再取角度；在近垂直方向也保留稳定基向量。
  function transferCurve(a, b, j, born, preset) {
    const seed = 83455 + j * 1349 + born * 743 + preset * 6659,
      axis = unit(sub(b, a));
    const side = unit(cross(axis, Math.abs(axis[1]) > 0.98 ? [0, 0, 1] : Y)),
      up = unit(cross(side, axis));
    const tilt = (rand(seed) * 2 - 1) * 0.97,
      peak = Math.min(1.58, len(sub(b, a)) * (0.135 + 0.158 * rand(seed + 51)));
    return { tilt, peak, dir: add(mul(up, Math.cos(tilt)), mul(side, Math.sin(tilt))) };
  }
  function schedule() {
    let { skill: k, preset: p } = state,
      wind = [20, 8, 40, 0][p] ?? 20,
      step = [2, 5, 1][p] ?? 2,
      first = p === 2 ? 0 : 15,
      events = [
        p === 2 ? [80] : p === 1 ? [80, 90, 100] : [80, 100, 120],
        [0, 40],
        Array.from({ length: 4 }, (_, i) => first + i * step),
        [7, 18, 28],
        [wind, wind + 20],
      ][k];
    let end = [events.at(-1) + 10, 46, first + 3 * step + 12, 42, wind + 26][k];
    return { end, events, stop: [84, 18, first + step + 1, 10, wind + 7][k], first, step, wind };
  }
  function marksFor() {
    let { end, events, first: a, step, wind: w } = schedule();
    return [
      ...new Set(
        [
          [
            0,
            42,
            59,
            60,
            ...events.flatMap((e) => [e - 1, e - 0.4, e, e + 0.25, e + 0.9, e + 3, e + 5, e + 8]),
          ],
          [0, 6, 9, 13, 17, 18, 19, 21, 30, 39, 40, 45],
          [0, 8, a - 1, ...events, a + 3 * step + 4],
          [0, 6, 7, 9, 11, 14, 18, 22, 28, 31, 35, 40],
          [0, w / 2, w - 1, w, w + 1, w + 7, w + 8, w + 19, w + 20, w + 24],
        ][state.skill].concat([end], state.abort ? [schedule().stop] : [])
      ),
    ]
      .filter((x) => x >= 0 && x <= end)
      .sort((a, b) => a - b);
  }
  function move(t) {
    return P(
      -2.05 + 3.75 * sm(0, 58, t) + 1.6 * sm(62, 75, t),
      0.45 + 1.25 * Math.sin(t * 0.074) - 2.9 * sm(60, 77, t)
    );
  }
  function trace(t, route) {
    const pts = [
      [0, -5, 1],
      [7, -0.2, 1],
      [12, -2.6, -1.6],
      [17, 1.3, -1.6],
      [21, 1.3, 1.75],
      [27, 4.9, 1.75],
      [32, 2.3, -1.24],
      [36, 4.9, -1.24],
      [40, 2.1, 1.75],
    ];
    t = Math.min(40, route === 2 && t >= 12 ? Math.max(12, t - 7) : t);
    let j = pts.findIndex((a) => a[0] > t);
    if (j < 0) j = pts.length - 1;
    let [s, x, z] = pts[j - 1],
      [e, u, v] = pts[j];
    let pos = mix(P(x, z), P(u, v), (t - s) / (e - s));
    if (route === 1 && t >= 18) pos[0] -= 4.6;
    return pos;
  }
  function trailAt(t, r) {
    let seg = [],
      prev = null,
      dir = null;
    for (let n = 0; n <= Math.floor(t); n++) {
      seg = seg.filter((v) => v.exp > n);
      if (n >= 40) continue;
      let at = lift(trace(n, r), 0.86),
        a = prev;
      prev = at;
      if (!a) continue;
      let d = sub(at, a),
        l = len(d);
      if (l > 3) {
        seg = [];
        dir = null;
        continue;
      }
      if (l < 0.035) continue;
      if (dir && dot(d, dir) <= 0) for (let v of seg) v.exp = Math.min(v.exp, n + 2);
      dir = d;
      let count = l > 0.52 ? 2 : 1;
      for (let i = 0; i < count; i++) {
        let start = mix(a, at, (i + 0.12) / count),
          end = mix(a, at, (i + 0.9) / count),
          mid = mix(start, end, 0.5);
        seg = seg.filter((v) => v.born === n || len(sub(v.mid, mid)) >= 0.24);
        if (seg.length >= 10) seg.shift();
        seg.push({ start, end, mid, born: n, exp: n + 5, id: 2 * n + i });
      }
    }
    return seg;
  }

  function scarAlpha(age, portion, salt) {
    let end = 8 - 2.25 * portion - 0.52 * salt;
    return age >= 0 ? 0.63 * cut(0.24, 3.68, age) + 0.37 * cut(1.43, end, age) : 0;
  }

  function snap() {
    let { skill: k, tick: t, route: r, preset: p, abort } = state,
      { end, events, stop, first, step, wind } = schedule(),
      cancel = !!abort && t >= stop,
      off = cancel || t >= end;
    let owner = O,
      people = [],
      fields = [],
      scars = [],
      ringR = 0,
      links = [],
      tail = [],
      phase = '',
      aim = false,
      mode = '',
      mark = [],
      aura = 0;
    if (k === 0) {
      people = [move(t)];
      owner = P(-4, -4.9);
      let fixed = r === 1 ? 29 : 59,
        anchor = move(Math.min(fixed, Math.floor(t))),
        pts = r === 2 ? [anchor, P(0.1, -1.4), P(3, 1.2)] : [anchor, P(-5.16, -2.59), P(5.66, 2.62)];
      let i = events.findIndex((v) => v > t),
        last = events.filter((v) => v <= t).at(-1),
        age = t - (last ?? -100),
        final = i === -1;
      let hit = age < (final ? 6 : 3);
      mode = t < 60 ? 'trace' : hit ? 'hit' : final ? 'off' : 'fixed';
      let progress =
        mode === 'trace'
          ? t / 60
          : mode === 'fixed'
            ? 1 - (events[i] - t) / (events[i] - (i === 0 ? 60 : events[i - 1] + 3))
            : 1;
      if (!off && mode === 'fixed') ringR = closingRadius(2.64, t, i === 0 ? 60 : events[i - 1] + 3, events[i]);
      if (!off && last !== undefined && age < 8)
        scars = pts.map((q, j) => ({ q, age, seed: j * 8563 + 10 + last * 97 }));
      if (!off && mode !== 'off')
        fields = pts.map((q, j) => ({
          q,
          j,
          mode,
          age,
          last,
          progress,
          attached: !j && mode === 'trace' && t < fixed + 1,
        }));
      phase =
        mode === 'trace'
          ? fields[0]?.attached
            ? '追踪放电 · 两处补点不附着'
            : '追踪已失效 · 留在末次位置'
          : mode === 'fixed'
            ? '位置固定 · 第 ' + (i + 1) + ' 波蓄势'
            : mode === 'hit'
              ? '第 ' + (final ? events.length : i) + ' 波 · 同波去重'
              : scars.length
                ? '落雷结束 · 残光消散'
                : '三处复原';
    } else if (k === 1) {
      owner = trace(t, r);
      if (!off) tail = trailAt(t, r);
      phase =
        t >= 40
          ? '冲刺结束 · 碎电退场'
          : r === 1 && t >= 18 && t < 19
            ? '瞬移 · 清空旧段'
            : r === 2 && t >= 12 && t < 19
              ? '停步 · 不生成新段'
              : '4 倍移速示意 · ' + tail.length + ' 段采样';
    } else if (k === 2) {
      owner = P(-6, -1.4);
      people = [P(-2.9 - 0.95 * cut(0, 15, t), 1.95), P(-0.55, -1.53), P(2.2, 1.61), P(5.26, -1.37)];
      if (r === 3) people.length = 1;
      let lost = r === 1 && t >= Math.min(8, Math.max(0, first - 1)),
        blocked = r === 4 && t >= first;
      aim = !off && !lost && t < first;
      if (!lost && !blocked && !off)
        for (let j = 0; j < people.length; j++) {
          let age = t - events[j];
          if (age < 0 || age >= 10) continue;
          let from = lift(j ? people[j - 1] : owner, 1),
            to = lift(people[j], 1);
          links.push({ j, from, to, age, duration: 10, blocked: r === 2 && j === 1 });
          if (age < 9) mark.push({ age, q: people[j] });
        }
      phase = lost
        ? '首锁失效 · 本轮取消'
        : blocked
          ? '首跳无视线 · 无接续'
          : aim
            ? '只锁第一人 · 尚未跳转'
            : links.some((x) => x.age < 6)
              ? '第 ' +
                (links.at(-1).j + 1) +
                ' 跳 · ' +
                (links.at(-1).blocked ? '已选中，伤害受阻' : '仅显示已选链路')
              : '链路熄灭';
    } else if (k === 3) {
      owner = P(0, -1.45);
      people = [P(-4.7, 0.15), P(0.82, 3.3), P(4.9, -0.12)];
      aura = !off && t < 40 ? 8 : 0;
      let seq =
        r === 3
          ? []
          : r === 1
            ? [
                [7, 0],
                [10, 0],
                [13, 0],
                [18, 2],
                [28, 1],
              ]
            : [
                [7, 0],
                [7, 1],
                [7, 2],
                [18, 0],
                [18, 2],
                [28, 1],
              ];
      let latest = new Map();
      for (let [event, j] of seq) {
        if (t < event || off || (r === 2 && j === 1 && t >= 10)) continue;
        let prev = latest.get(j);
        latest.set(j, { event, born: prev && event < prev.event + 7 ? prev.born : event });
      }
      for (let [j, { event, born }] of latest)
        if (t < event + 7)
          links.push({
            j,
            curve: transferCurve(people[j], owner, j, born, p),
            from: lift(people[j], 1.04),
            to: lift(owner, 1.04),
            age: t - event,
            duration: 7,
          });
      phase = !aura
        ? '守护解除'
        : links.length
          ? '正在分伤 · ' + links.length + ' 路回流'
          : '守护范围 · 尚无转移';
    } else {
      owner = P(wind ? -1.3 + 1.3 * sm(0, wind, t) : 0, -1);
      let release = wind + (r === 3 ? 8 : 20),
        pts = [P(-6.55, 2.3), P(6.5, 0.6), P(1.9, -5.25)];
      people = pts.map((v, j) => {
        let endAt = r === 1 && j === 0 ? wind + 8 : release;
        let q = j === 2 || r === 2 ? 0 : clamp((Math.min(t, endAt) - wind) * 0.018, 0, 0.5);
        return mix(v, owner, q);
      });
      if (!off) {
        aura = t < wind ? 10 : 0;
        ringR = closingRadius(9, t, 0, wind);
        if (r !== 2 && t >= wind && t < release)
          for (let j = 0; j < 2; j++) {
            if (j === 0 && r === 1 && t >= wind + 8) continue;
            links.push({
              j,
              from: lift(people[j], 1),
              to: lift(owner, 1),
              age: t - wind,
              duration: release - wind,
            });
          }
      }
      phase =
        t < wind
          ? '还剩 ' + (wind - t).toFixed(1) + ' 刻  /  内圈 ' + ringR.toFixed(2) + ' 格'
          : t < wind + 1
            ? '一次范围结算 · 筛选牵引对象'
            : links.length
              ? '持续向内牵引 · ' + links.length + ' 条有效锁链'
              : r === 2
                ? '无可牵引目标'
                : '牵引结束 · 撤链';
    }
    if (off) {
      phase = cancel ? '已中断 · 即时清场' : '片段结束';
      mode = 'off';
    }
    return {
      k,
      t,
      r,
      p,
      owner,
      people,
      fields,
      scars,
      ringR,
      wind,
      links,
      tail,
      phase,
      mode,
      cancel,
      off,
      mark,
      aura,
      aim,
      end,
      first,
      step,
    };
  }

  function camera(s) {
    const { k, owner, people } = s,
      v = state.view,
      near = k === 1 ? owner : people[0],
      r = [8.5, 6.6, 7.7, 10.9, 13.3][k];
    let eye = P(0.24, r * 1.26, r * 0.68),
      look = P(0, 0.04, 0.62),
      lens = 0.48;
    if (k === 1) {
      eye = P(0, 8.3, 4.6);
      look = P(0, 0, 0.86);
      lens = 0.44;
    }
    if (k === 0) {
      eye = P(1.08, 12.4, 6.8);
      look = P(0, 0.14, 1.32);
      lens = 0.52;
    }
    if (v === 1) {
      eye = P(0, 0.002, r * 2.1);
      look = P(0, k === 3 || k === 4 ? -1 : 0);
      lens = 0.53;
    }
    if (v === 2) {
      eye = P(2.05, r * 1.19, 2.35);
      look = P(0, 0, 1.03);
      lens = 0.47;
    }
    if (v === 3) {
      eye = lift(near, 1.62);
      look = lift(k === 1 ? P(0.5, -5) : owner, 0.35);
      if (k === 0 || k === 2) look = add(eye, P(0.3, -3, -1.49));
      lens = 0.72;
    }
    if (v === 4) {
      eye = add(near, P(1.35, 4.9, 2.38));
      look = lift(near, 0.98);
      lens = 0.49;
    }
    if (v === 6) {
      eye = lift(near, 1.62);
      look = lift(move(s.r === 1 ? 29 : 59), 1.15);
      lens = 0.76;
    }
    if (v === 5) {
      eye = P(1.1, 17.7, 7.8);
      look = P(0, 0.4, 5.15);
      lens = 0.455;
    }
    if (v === 0 && k === 4) look = P(0, 1.56, 0.38);
    if (v === 0 && k === 3) look = P(0, 0.84, 0.53);
    let fw = unit(sub(look, eye)),
      rt = unit(cross(fw, Y)),
      up = cross(rt, fw);
    return { eye, fw, rt, up, lens, guard: +(v === 3 || v === 6) };
  }
  // 每个锁定点每一波只生成一棵放电树。先确定大尺度曲折，细节依附在原有折段上。
  const channels = new Map();
  function dischargeTree(seed) {
    if (channels.has(seed)) return channels.get(seed);
    const n = (tag) => rand(seed * 1789 + tag),
      corner = (s, k) => rand(s + k) * 2 - 1;
    function section(a, b, s, level, wiggle, pts) {
      if (!level) {
        pts.push(b);
        return;
      }
      const r = 0.362 + 0.276 * rand(s),
        v = sub(b, a),
        L = len(v),
        axis = unit(v),
        right = unit(cross(axis, Math.abs(axis[1]) > 0.89 ? P(0.5, 0.8) : Y)),
        up = unit(cross(axis, right));
      const bend = add(mul(right, corner(s, 27)), mul(up, corner(s, 35)));
      const q = add(mix(a, b, r), mul(bend, L * wiggle));
      // 中间节点的下降幅度有限制，避免侧支倒卷回主干上方。
      q[1] = clamp(q[1], b[1] + 0.11 * (a[1] - b[1]), a[1] - 0.11 * (a[1] - b[1]));
      section(a, q, s * 2 + 131, level - 1, wiggle * 0.86, pts);
      section(q, b, s * 2 + 207, level - 1, wiggle * 0.86, pts);
    }
    const base = P(0, 0, 0.045),
      top = add(lift(O, 12.8), rad(TAU * n(1), 1.14 + 1.56 * n(4)));
    const spine = [top],
      knots = [top];
    // 每个主折点的间隔和偏角独立，靠地的最后一折收束到真实落点。
    const bearing = TAU * n(810),
      lean = rad(bearing);
    for (let i = 0; i < 7; i++) {
      const h = [10.9, 9.12, 7.1, 5.24, 3.57, 2.05, 0.83][i] + (n(98 + i) - 0.5) * (i < 5 ? 1.13 : 0.59);
      const envelope = Math.min(1, h * 0.66),
        R = rad(bearing + 2.2 * i + 1.9 * n(819 + i), (0.23 + n(329 + i) * 0.49) * envelope);
      const mid = add(add(mix(base, top, h / 12.8), R), mul(lean, Math.sin(h * 0.78) * 0.39 * envelope));
      mid[1] = h;
      knots.push(mid);
    }
    knots.push(base);
    for (let i = 1; i < knots.length; i++)
      section(knots[i - 1], knots[i], seed * 23 + 499 * i, 3, 0.235, spine);
    const tree = [{ pts: spine, tier: 0, start: 0, strength: 1 }];
    function split(index, heading, drop, reach, i) {
      const anchor = spine[index],
        pts = [anchor],
        to = lift(add(anchor, rad(heading, reach)), -Math.min(drop, anchor[1] - 0.39));
      const elbow = lift(
        add(mix(anchor, to, 0.42), rad(heading + 1.57, (n(i + 610) - 0.5) * reach * 0.44)),
        drop * 0.12 * (n(i + 96) - 0.5)
      );
      section(anchor, elbow, seed * 893 + i * 233, 3, 0.191, pts);
      section(elbow, to, seed * 749 + i * 1367, 3, 0.2, pts);
      tree.push({ pts, tier: 1, start: index / 64, strength: 0.54 + 0.41 * n(i + 36) });
      for (let j = 0; j < (i % 3 === 0 ? 2 : 1); j++) {
        const id = 570 + i * 413 + j * 113,
          hook = pts[3 + Math.floor(n(id) * 7)],
          tip = lift(
            add(
              hook,
              rad(heading + (j ? 1 : -1) * (0.57 + 0.78 * n(id + 23)), reach * (0.23 + 0.38 * n(id + 284)))
            ),
            -Math.min(hook[1] - 0.25, drop * (0.12 + 0.32 * n(id + 81)))
          );
        const sprig = [hook];
        section(hook, tip, seed * 791 + id, 3, 0.18, sprig);
        tree.push({ pts: sprig, tier: 2, start: index / 64, strength: 0.47 + 0.24 * n(id + 41) });
      }
    }
    for (let i = 0; i < 7; i++) {
      const index = 6 + i * 8 + Math.floor(n(600 + i) * 5),
        alt = spine[index][1],
        reach = Math.min(1.98, alt * 0.81) * (0.46 + 0.71 * n(135 + i)),
        drop = Math.min(alt * 0.82, 0.59 + reach * (0.48 + 0.96 * n(99 + i)));
      split(index, bearing + 2.42 * i + (n(201 + i) - 0.5) * 1.36, drop, reach, i);
      if (i % 2 === 1)
        split(
          index - 2,
          bearing + 2.42 * i + 3.1 + (n(201 + i) - 0.5) * 1.36,
          drop * 0.61,
          reach * 0.69,
          i + 41
        );
    }
    channels.set(seed, tree);
    return tree;
  }

  function compose(s, cam) {
    let { k, t, r, p, off, owner, aim, links, tail, fields, mark, people, aura, first, step } = s,
      q = !!state.quiet,
      fp = state.view === 3 || state.view === 6,
      A = [];
    if (off) return A;
    let c = hex(state.mono ? 'ffe698' : ['57c7ff', '57c7ff', 'ffd45c', 'ffc44d', 'b76cff'][k]),
      hot = mix(c, [1, 1, 1], 0.72),
      edge = state.mono ? c : hex(['2369ef', '307fff', 'ff8523', 'ffa239', '6939eb'][k]);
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
    function crack(a, b, w, col, al, seed, jitter = 0.075, n = 8, branches = 0, flat = false) {
      let axis = sub(b, a),
        side = unit(cross(axis, Math.abs(unit(axis)[1]) > 0.92 ? P(0.7, 0.9) : Y)),
        axis2 = flat ? O : unit(cross(side, axis)),
        arr = [a];
      for (let j = 1; j < n; j++) {
        let id = seed + j * 47,
          amp = jitter * (0.45 + 0.55 * Math.sin((Math.PI * j) / n));
        arr.push(
          add(
            mix(a, b, j / n),
            add(mul(side, (rand(id) - 0.5) * 2 * amp), mul(axis2, (rand(id + 13) - 0.5) * 1.6 * amp))
          )
        );
      }
      arr.push(b);
      if (!q) stroke(arr, w * 2.65, edge, al * 0.38, flat);
      stroke(arr, w, col, al, flat);
      if (!q && w > 0.064) stroke(arr, w * 0.36, hot, al * 0.84, flat);
      if (!q)
        for (let j = 0; j < branches; j++) {
          let id = seed + j * 107 + 35,
            v = 2 + Math.floor(rand(id) * (n - 3)),
            d = add(
              arr[v],
              add(
                mul(axis, 0.13 + rand(id + 2) * 0.2),
                mul(side, (j % 2 ? 1 : -1) * jitter * (1.6 + rand(id + 4)))
              )
            );
          crack(arr[v], d, w * 0.43, c, al * 0.77, id + 2, jitter * 0.35, 4, 0, flat);
        }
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

    // 每个节点两侧沿相邻段的角平分线拼接，细亮芯和外晕共用接缝，避免锐角黑楔。
    function boltStrip(points, widths, alphas, color) {
      let prev = null,
        normal = null;
      const perp = (a, b) => unit(cross(sub(b, a), sub(cam.eye, mix(a, b, 0.5))));
      for (let i = 0; i < points.length; i++) {
        const a = points[i],
          next = i < points.length - 1 ? perp(a, points[i + 1]) : normal;
        let dir = normal ? unit(add(normal, next)) : next,
          w = widths[i] / Math.max(0.68, dot(dir, next)),
          side = mul(dir, w);
        let pair = [sub(a, side), add(a, side)],
          alpha = alphas[i];
        if (prev && Math.max(alpha, alphas[i - 1]) > 0.002) {
          for (const [v, e] of [
            [0, 0],
            [0, 1],
            [1, 1],
            [0, 0],
            [1, 1],
            [1, 0],
          ])
            A.push(...(v ? pair : prev)[e], ...color, v ? alpha : alphas[i - 1], v * 2 - 1, e * 2 - 1, 0);
        }
        prev = pair;
        normal = next;
      }
    }
    function lightning(origin, seed, h) {
      if (h < -0.92 || h > 2.92) return;
      const tree = dischargeTree(seed),
        pre = h < 0,
        front = sm(-0.92, 0, h),
        strike = pre ? 0 : cut(0.08, 0.76, h),
        after = pre ? 0 : cut(0.24, 2.88, h);
      const echo = sm(0.54, 0.86, h) * cut(0.86, 1.46, h),
        face = fp ? 0.44 : 1;
      for (const { pts, tier, strength } of tree) {
        if ((q && (tier > 1 || (pre && tier))) || (tier && h > 1.41)) continue;
        const world = [],
          width = [],
          power = [],
          flash = [],
          intensity = face * strength;
        for (let j = 0; j < pts.length; j++) {
          const p = pts[j],
            r = j / (pts.length - 1),
            f = 1 - p[1] / 12.8,
            d = len(sub(add(p, origin), cam.eye));
          const ret = pre ? 0 : cut(0.0, 0.39, Math.abs(h - 0.175 * (1 - f)));
          const fil = pre
            ? sm(f, f + 0.065, 0.971 * front) * (0.31 + 0.56 * cut(0.0, 0.17, Math.abs(front - f)))
            : 0;
          const branchDelay = 0.16 * (strength - 0.5) + 0.042 * Math.sin(seed + pts[0][1] * 18.9);
          const flow =
            tier === 0
              ? 0.46 * strike + 0.57 * ret + 0.48 * after + 0.53 * echo
              : (0.78 * strike + 0.43 * ret + 0.33 * after) * cut(0.29, 1.54 - 0.29 * tier, h - branchDelay);
          const branch = tier ? Math.pow(1 - r, 0.68) : 1,
            glow = intensity * (pre ? fil : flow) * (tier ? 0.41 + 0.59 * branch : 1);
          const detail = 0.94 + 0.11 * Math.sin(45.7 * f + seed) + 0.09 * Math.sin(61 * f + seed * 7),
            thick = tier === 0 ? 0.094 + 0.023 * f : tier === 1 ? 0.069 : 0.042;
          const size = thick * detail * (pre ? 0.39 : 1 + 0.29 * strike + 0.18 * ret) * (0.24 + 0.76 * branch);
          const w = Math.max(0.00235 * d, size),
            clip = fp ? sm(0.15, 1.48, d) : 1;
          world.push(add(origin, p));
          width.push(w);
          power.push(glow * clip * Math.min(1, size / w));
          flash.push((ret + 0.64 * strike + 0.36 * echo) * intensity * clip * branch);
        }
        // 只让窄芯跟随折线。外晕按等弧长采样软光，不在锐角处折叠宽条带。
        if (!q && tier === 0) {
          let carry = 0;
          for (let i = 1; i < world.length; i++) {
            const a = world[i - 1],
              b = world[i],
              distance = len(sub(b, a));
            const spacing = 0.098;
            for (; carry < distance; carry += spacing) {
              const u = carry / distance,
                loc = mix(a, b, u),
                energy = (1 - u) * power[i - 1] + u * power[i];
              if (energy < 0.003) continue;
              halo(loc, 0.75, edge, energy * 0.031);
              halo(loc, 0.251, c, energy * 0.088);
            }
            carry -= distance;
          }
        }
        if (!q && tier === 1)
          boltStrip(
            world,
            width.map((w) => w * 1.58),
            power.map((v) => v * 0.29),
            edge
          );
        boltStrip(
          world,
          width,
          power.map((v) => v * (tier === 2 ? 1.09 : 1.23)),
          tier === 0 ? hot : c
        );
        if (tier === 0 && !pre)
          boltStrip(
            world,
            width.map((w) => w * 0.46),
            flash,
            mix(hot, [1, 1, 1], 0.84)
          );
      }
      if (pre) return;
      const ground = lift(origin, 0.05),
        flash = face * (0.68 * strike + 0.36 * after + 0.19 * echo),
        core = face * cut(0.34, 2.7, h);
      halo(ground, 3.8, c, 0.31 * flash, true);
      halo(lift(origin, 0.16), 1.36, c, 0.58 * flash, false, 1.03);
      halo(lift(origin, 0.15), 0.68, hot, 0.96 * core, false, 0.53);
      halo(lift(origin, 0.08), 1.76, hot, 0.69 * flash, false, 0.091);
      if (!q) {
        // 落地只喷出一次短促电火，随后沿已锁定的雷痕暗下去。
        for (let i = 0; i < 19; i++) {
          const id = seed + 661 * i,
            ang = TAU * rand(id),
            v = clamp(h / (1.21 + 1.59 * rand(id + 129)), 0, 1),
            length = 0.21 + 0.86 * rand(id + 71);
          const part = (k) =>
            lift(
              add(ground, rad(ang, k * length)),
              Math.max(0.003, k * (0.2 + 1.15 * rand(id + 62)) - 0.6 * k * k)
            );
          const end = 0.045 + 0.95 * (1 - (1 - v) ** 2),
            pt = part(end);
          line(part(Math.max(0, end - 0.31 * (1 - v))), pt, 0.028, hot, cut(0.12, 0.94, v) * face);
          halo(pt, 0.084, c, 0.54 * cut(0.24, 1, v) * face, false, 0.08, true);
        }
      }
    }

    // 追踪阶段只让带目标的点产生肩腰电弧；空槽始终停在地面。
    for (let f of fields) {
      let { q: a, j, mode, progress: u, age: h, attached } = f,
        ground = lift(a, 0.043),
        id = j * 8563 + 10;
      if (mode === 'trace') {
        if (attached && fp) {
          let age = t % 4,
            side = Math.floor(t / 4) % 2 ? 1 : -1,
            start = add(cam.eye, add(mul(cam.fw, 0.46), add(mul(cam.rt, 0.46 * side), mul(cam.up, -0.18))));
          for (let i = 0; i < 4; i++) {
            let z = add(
              start,
              add(
                mul(cam.rt, side * (0.08 * rand(i + 1) - 0.025 * age)),
                mul(cam.up, 0.086 * rand(i + 4) + 0.028 * age)
              )
            );
            line(z, add(z, mul(cam.up, 0.023)), 0.009, hot, 2.7 * cut(1, 4, age));
            halo(z, 0.056, c, 0.9 * cut(1, 4, age));
          }
          continue;
        }
        let n = attached ? (u >= 0.7 ? 4 : u >= 0.35 ? 3 : 2) : 1;
        for (let i = 0; i < n; i++) {
          let x = t + 2.5 * (i % 2) + 1.25 * Math.floor(i / 2),
            pulse = Math.floor(x / 5),
            age = x % 5,
            seed = id + pulse * 533 + i * 313,
            side = i % 2 ? 1 : -1;
          if (age >= 2.5 && attached) continue;
          let root = attached
              ? add(people[0], P(side * 0.34, 0.16, (i < 2 ? 1 : 0.36) + rand(seed) * 0.53))
              : lift(a, 0.09),
            end = add(
              root,
              P(
                side * (attached ? 0.71 : 0.47),
                rand(seed + 3) * 0.39,
                (attached ? 0.75 : 0.49) * (rand(seed + 6) + 0.05)
              )
            );
          let al = attached ? cut(1.3, 2.5, age) : 0.38 + 0.42 * cut(0.3, 4, age);
          crack(root, end, attached ? 0.069 : 0.041, c, al * 1.3, seed, 0.142, 7, attached ? 2 : 1);
          halo(root, 0.52, c, 0.36 * al);
          spark(root, 0.34, 4, seed, age, 2.5);
        }
        if (!attached)
          for (let i = 0; i < 3; i++) ring(a, 0.35, 0.056, c, 0.58, t * 0.066 + (i * TAU) / 3, 1.19);
        continue;
      }
      if (mode === 'fixed') {
        ring(a, 3, 0.126, c, 1.06);
        ring(a, 2.94, 0.245, edge, 0.33);
        let shrink = s.ringR;
        for (let i = 0; i < 4; i++) {
          let ang = (i * TAU) / 4;
          ring(a, shrink, 0.103, state.mono ? c : hex('fff2ac'), 0.97, ang + 0.055, 1.46);
          line(add(ground, rad(ang, 2.73)), add(ground, rad(ang, 3)), 0.064, hot, 1.1, true);
        }
        halo(ground, 3.1, c, 0.1 + 0.15 * u, true);
        if (!q && shrink > 0.15)
          for (let i = 0; i < 12; i++) {
            let ang = (i * TAU) / 12 - 0.64 * u,
              pt = add(ground, rad(ang, shrink)),
              v = frac(rand(id + i) + t / 10);
            line(lift(pt, v * 0.54), lift(pt, v * 0.54 + 0.069), 0.034, hot, Math.sin(Math.PI * v) * 0.91);
          }
        if (!state.legacy) {
          const next = schedule().events.find((v) => v > t);
          if (next !== undefined && next - t < 0.92) lightning(a, id + next * 97, t - next);
        }
      } else if (mode === 'hit') {
        let seed = id + f.last * 97,
          alpha = cut(0.36, 2.64, h),
          rem = cut(0.45, f.last === schedule().events.at(-1) ? 6 : 3, h);
        ring(a, 3, 0.134, hot, rem);
        if (state.legacy) {
          halo(ground, 4.3, c, 0.72 * alpha, true);
          halo(lift(a, 0.42), 1.93, c, 0.52 * alpha);
          halo(lift(a, 0.24), 1.06, hot, alpha);
          if (alpha > 0.01) {
            for (let i = 0; i < (q ? 1 : 3); i++)
              crack(
                ground,
                add(lift(a, 11), rad(i * 2.1, i * 0.69)),
                i ? 0.065 : 0.198,
                i ? c : hot,
                (i ? 0.85 : 1.38) * alpha,
                seed + i * 121,
                i ? 0.49 : 0.32,
                22,
                i ? 3 : 5
              );
          }
          spark(ground, 1.6, 22, seed, h, 4.7);
        } else lightning(a, seed, h);
      }
    }
    // 雷痕使用本波落雷快照。各段只退亮度，不沿半径收回；末梢和旁支先退。
    for (let { q: at, age: h, seed } of s.scars) {
      let origin = lift(at, 0.041),
        heat = cut(0.26, 3.6, h),
        tint = mix(c, hot, heat * 0.78);
      halo(origin, 1.98, c, 0.23 * cut(0.4, 7.7, h), true);
      for (let j = 0; j < (q ? 5 : 10); j++) {
        let id = seed + j * 199,
          theta = (TAU * j) / (q ? 5 : 10) + rand(id + 1) * 0.32,
          reach = 1.7 + 1.12 * rand(id + 6),
          prev = origin;
        for (let m = 1; m <= 10; m++) {
          let f = m / 10,
            pt = add(origin, rad(theta + (rand(id + 32 * m) - 0.5) * 0.31, f * reach));
          let fade = scarAlpha(h, f, rand(id + 33 * m)),
            w = 0.034 + 0.054 * (1 - f);
          if (fade > 0.002) {
            line(prev, pt, w, tint, fade * (0.84 + 0.36 * heat), true);
            if (!q) {
              line(prev, pt, w * 2.28, edge, 0.38 * fade, true);
              if (m === 4 || m === 7) {
                let end = add(pt, rad(theta + (m === 4 ? 1 : -1) * 0.67, 0.34 + 0.38 * rand(id + m)));
                crack(pt, end, 0.043, c, fade * cut(0.85, 4.05, h), id + 55 * m, 0.107, 5, 0, true);
              }
              if (m === 6 || m === 9) {
                let v = (h - 0.92 - rand(id + m) * 0.9) / 4.83;
                if (v > 0 && v < 1) {
                  let e = lift(pt, 0.08 + v * 0.42);
                  halo(e, 0.134, c, Math.sin(Math.PI * v) * 0.67);
                  line(e, lift(e, 0.065), 0.024, hot, Math.sin(Math.PI * v) * 0.9);
                }
              }
            }
          }
          prev = pt;
        }
      }
    }
    if (k === 1) {
      for (let seg of tail) {
        let l = cut(0, seg.exp - seg.born, t - seg.born),
          id = seg.id * 881;
        for (let j = 0; j < (p || q ? 1 : 3); j++) {
          let offset = P((rand(id + j) - 0.5) * 0.18, (rand(id + j + 7) - 0.5) * 0.21, [0, 0.52, -0.44][j]);
          let a = add(seg.start, offset),
            b = add(seg.end, offset);
          crack(a, b, j ? 0.054 : 0.089, j ? c : hot, l * (j ? 0.92 : 1.14), id + j, 0.066, 4, 0);
          if (!j) {
            halo(a, 0.49, c, l * 0.38);
            halo(lift(a, -0.793), 0.84, edge, l * 0.32, true);
            spark(b, 0.35, 2, id, t - seg.born, 4);
          }
        }
      }
      if (t < 40 && !fp) {
        for (let i = 0; i < 3; i++) {
          let a = add(owner, rad(i * 2.09 + t * 0.37, 0.53));
          crack(lift(a, 0.24), lift(a, 1.48), 0.058, c, 0.94, i + Math.floor(t) * 89, 0.19, 8, 1);
        }
        halo(lift(owner, 0.05), 1.48, c, 0.45, true);
      }
    }

    // 惩戒按已发生的跳次显示全段，不让亮头伪装成第二次判定。
    if (k === 2) {
      if (aim) {
        let a = people[0],
          u = t / first;
        for (let i = 0; i < 4; i++) {
          let ang = (i * TAU) / 4,
            ctr = add(lift(a, 0.041), rad(ang, 1.16 - 0.49 * u));
          ring(a, 0.62, 0.079, c, 1.17, ang + 0.14, 1.29);
          for (let x of [-1, 1]) line(ctr, add(ctr, rad(ang + 0.61 * x, 0.29)), 0.078, c, 1.34, true);
          if (!q) line(ctr, lift(ctr, 0.14 + u * 0.45), 0.055, hot, 0.84);
        }
        halo(lift(a, 0.027), 1.67, c, 0.28 + 0.14 * u, true);
      }
      for (let { age, q: a } of mark) {
        let fade = cut(0.23, 5, age);
        ring(a, 0.62, 0.115, c, fade);
        halo(lift(a, 0.04), 1.46, c, 0.51 * fade, true);
        if (!q)
          for (let j = 0; j < 4; j++)
            ring(a, 0.67 + 0.21 * sm(0, 4, age), 0.068, hot, fade, (j * TAU) / 4 + 0.5, 0.62);
      }
      for (let { from: a, to: b, j, age: h } of links) {
        let fade = 0.87 * cut(0.23, Math.min(step + 0.75, 3.5), h) + 0.2 * cut(0.68, 6, h),
          seed = 123 + j * 397;
        if (fade <= 0) continue;
        crack(a, b, 0.123, c, 1.08 * fade, seed, 0.31, 13, 3);
        if (!q) crack(a, b, 0.061, edge, 0.87 * fade, seed + 207, 0.43, 17, 2);
        let x = Math.min(1, h / Math.min(1.65, step));
        halo(mix(a, b, x), 0.71, hot, fade * 0.48);
        halo(b, 0.96, edge, 0.42 * fade);
        spark(b, 0.75, 11, seed, h, 3.65);
      }
    }
    // 守护每个对象独立入射，圆滑双金线，不用攻击闪与脚下准星。
    if (k === 3) {
      if (aura) {
        ring(owner, 8, 0.098, c, 0.75 * cut(38, 40, t));
        for (let j = 0; j < 8; j++)
          ring(owner, 7.87, 0.085, c, 0.8 * cut(38, 40, t), (j * TAU) / 8 + t * 0.007, 0.19);
      }
      for (let { from: a, to: b, j, age: h, curve } of links) {
        let u = h / 7,
          l = cut(0.68, 1, u),
          along = (x, z = 0) => add(mix(a, b, x), mul(curve.dir, Math.sin(Math.PI * x) * (curve.peak + z)));
        for (let n = 0; n < (q ? 1 : 2); n++) {
          let linePts = Array.from({ length: 25 }, (_, i) => along(i / 24, n * 0.121));
          stroke(linePts, n ? 0.039 : 0.073, n ? hot : c, l * (n ? 0.61 : 0.72));
        }
        for (let i = 0; i < (q ? 1 : 3); i++) {
          let start = clamp(u * 1.23 - i * 0.162, 0, 1);
          if (start <= 0 || start >= 1) continue;
          let pt = along(start, 0.044);
          halo(pt, 0.58, c, 0.64 * l);
          halo(pt, 0.192, hot, 1.62 * l, false, 0.27, true);
          let back = along(Math.max(0, start - 0.13));
          line(back, pt, 0.097, hot, l * 0.79);
        }
        halo(a, 0.64, c, 0.5 * cut(0, 4, h));
        halo(b, 1.46, c, l * sm(2.7, 6, h) * 0.28);
      }
    }
    // 锁链以目标为脉冲起点，平面方向交替；近端收拢，不另画攻击回执。
    if (k === 4) {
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
      hide = state.view === 3 || state.view === 6;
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
      showOwner: +(state.body && !(hide && s.k === 1)),
      obstacle: [-0.31, 0, 3.86],
      skill: s.k === 4 ? 1 : 0,
      raise: 0,
      water: 0,
      scaleBody: 1,
      stride: 0,
    };
    let age = s.scars[0]?.age ?? -1;
    b.flash =
      age >= 0 && !b.legacy && !b.quiet && b.lighting
        ? (0.86 * cut(0.02, 1.04, age) +
            0.32 * cut(0.45, 2.62, age) +
            0.18 * sm(0.55, 0.85, age) * cut(0.88, 1.6, age)) *
          (b.guard ? 0.52 : 1)
        : 0;
    b.tone = b.mono ? hex('ffce69') : hex('5aafff');
    for (let i = 0; i < 3; i++) b['ground' + i] = s.scars[i]?.q || below;
    let cache = [b.eye, b.fw, b.lens, b.day, b.wall, b.obstacle, b.skill, b.body, b.owner, b.showOwner, a].join(
      ':'
    );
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
