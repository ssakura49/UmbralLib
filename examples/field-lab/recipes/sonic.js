// 使用同一源刻求分镜和画面；机位只改变观察点。
import { add, sub, mul, dot, norm, cross, mix, clamp, sm, cut, hex, TAU } from '../math.js';
import { loadShaders, program, texture, buffer } from '../renderer.js';

export async function open(cv) {
  const sh = await loadShaders({
    screen: 'screen.vert',
    space: 'trail.vert',
    world: 'lift-scene.frag',
    air: 'convergence-trail.frag',
    copy: 'convergence-light.frag',
  });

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

  const Y = [0, 1, 0];
  const FAR = [0, -20, 0];
  const SONIC_START = [-11, 2.22, 0];
  const PILLAR = [4.6, 0, 0];
  const PILLAR_FACE = PILLAR[0] - 0.49;
  const SKILLS = [
    {
      id: 'A09',
      name: '幽匿声爆',
      scenarios: ['开阔射程', '石柱截断', '前摇中出现石柱', '提前中断'],
      views: ['战场斜视', '近侧', '目标第一人称', '施法者背面', '墙背'],
    },
  ];
  const safeNormalize = (v) => (Math.hypot(...v) < 1e-7 ? Y : norm(v));
  const at = (v, x, y, z) => [v[0] + x, v[1] + y, v[2] + z];
  const tickIn = (time, start, end) => time >= start && time < end;

  function sonic(t, route) {
    const fire = 25,
      age = t - fire,
      speed = 4,
      start = SONIC_START[0] + 0.52;
    const abort = route === 3 ? fire - 3 : Infinity;
    const wall = route === 1 || (route === 2 && t >= fire - 7);
    const endpoint = wall ? PILLAR_FACE : SONIC_START[0] + 24;
    const travel = (endpoint - 0.28 - start) / speed;
    const live = t < abort,
      warning = live && age < 0;
    const spacing = 2.85,
      first = 1.55,
      rings = [],
      births = [];
    for (let distance = first, index = 0; distance < travel * speed - 0.65; distance += spacing, index++) {
      const birth = (distance - first) / speed,
        x = start + distance;
      births.push({ index, birth, x });
      const elapsed = age - birth;
      if (!live || !tickIn(elapsed, 0, 5.5)) continue;
      const growth = 1 - (1 - elapsed / 5.5) ** 1.38;
      rings.push({
        index,
        birth,
        elapsed,
        x,
        radius: (index === 0 ? 0.6 : 0.45 + 0.085 * (index % 2)) + 1.16 * growth,
        width: 0.065 + (index === 0 ? 0.22 : 0.18) * cut(0, 5.0, elapsed),
      });
    }
    const impact = live && wall && tickIn(age, travel, travel + 3.8);
    const confirm = live && wall && tickIn(age, 0, 0.83);
    const effect = rings.length > 0 || impact || confirm;
    return {
      fire,
      wall,
      endpoint,
      age,
      warning,
      effect,
      travel,
      rings,
      births,
      impact,
      confirm,
      hit: live && tickIn(age, 0, 1),
      life: fire + 13,
      phase: !live
        ? '中断'
        : warning
          ? '锁定方向'
          : impact
            ? '撞墙余波'
            : effect
              ? age < travel
                ? '密集波环'
                : '冲击环淡出'
              : '清场',
      center: [0, 0, 0],
      owner: [-11, 0, 0],
      people: [[wall ? 2.8 : 9.9, 0, 0]],
      marks: [
        [24, '瞄准'],
        [25, '首环与结算'],
        [27, '沿途出环'],
        [wall ? 28.2 : 29.3, '多环并存'],
        [30, '前环淡出'],
        [34, '余波'],
        [37, '清场'],
      ],
    };
  }
  const story = [sonic];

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
    blank: 0,
  };
  const palette = ['299fae', 'c9fff6'];

  function cameraFor() {
    const stableEnd = state.route === 1 || state.route === 2 ? PILLAR_FACE : 13;
    const [eye, look, lens] = [
      [[0.2, 5.4, 15], [0.3, 1.9, 0], 0.49],
      [[0.3, 3.3, 9.6], [0.5, 2.15, 0], 0.51],
      [[Math.min(stableEnd - 0.91, 9.9), 2.22, 0], [-10, 2.19, 0], 0.54],
      [[-14.3, 3.1, 2.6], [1, 2.14, 0], 0.5],
      [[5.47, 2.22, 0], [-10, 2.18, 0], 0.52],
    ][state.view];
    const fw = safeNormalize(sub(look, eye)),
      rt = safeNormalize(cross(fw, Y));
    return { eye, fw, rt, up: cross(rt, fw), lens, guard: state.view === 2 };
  }

  function paint(shot, cam) {
    if (state.blank) return [];
    const out = [],
      lite = state.quiet;
    const [color, hot] = palette.map(hex);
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
    function line(a, b, w, col, alpha) {
      const axis = sub(b, a);
      let side = safeNormalize(cross(axis, sub(cam.eye, mix(a, b, 0.5))));
      if (Math.abs(dot(safeNormalize(axis), side)) > 0.95) side = cam.rt;
      side = mul(side, w);
      quad(sub(a, side), add(a, side), add(b, side), sub(b, side), col, alpha);
    }
    function axialRing(ring, clip, power) {
      const { x, radius, width, elapsed, index } = ring;
      const life = clamp(elapsed / 5.5, 0, 1);
      const seed = 0.78 + index * 1.83;
      const samples = lite ? 40 : 76;
      const soften = sm(0.38, 0.84, life);
      // 轮廓沿半径舒展。波面有轻微倾斜，让迎面看到错开的环缘，中轴始终留空。
      function point(theta, setback, radiusOffset) {
        const rim = radius + radiusOffset;
        const scallop = 0.026 * Math.sin(theta * 3 + seed) + 0.015 * Math.sin(theta * 5 - seed);
        const r = rim * (1 + scallop);
        const axial = Math.min(
          clip - 0.065,
          x + r * (0.14 * Math.sin(theta + seed) + 0.048 * Math.sin(theta * 3 - seed)) - setback
        );
        return [
          axial,
          2.22 + r * Math.cos(theta) + 0.022 * Math.sin(seed),
          r * Math.sin(theta) + 0.024 * Math.cos(seed),
        ];
      }
      function band(a, b, from, to, recess, col, opacity) {
        quad(
          point(a, recess, from),
          point(b, recess, from),
          point(b, recess + 0.022, to),
          point(a, recess + 0.022, to),
          col,
          opacity,
          9
        );
      }
      for (let i = 0; i < samples; i++) {
        const a = (TAU * i) / samples,
          b = (TAU * (i + 1)) / samples,
          theta = (a + b) * 0.5;
        const texture = 0.5 + 0.5 * Math.sin(theta * 2 - seed + elapsed * 0.18) ** 2;
        const gaps = 1 - 0.78 * soften * Math.max(0, Math.sin(theta * 3 + seed + 0.38)) ** 4;
        const opacity = power * texture * gaps;
        if (!lite) {
          band(a, b, 0.055, -width * 0.88, 0.04, color, opacity * 0.23);
          band(a, b, -width * 0.3, -width, 0.09, color, opacity * 0.22);
          band(
            a,
            b,
            width * 0.34,
            width * 0.17,
            0.14,
            color,
            opacity * (0.12 + 0.13 * Math.sin(theta * 2 + seed) ** 2)
          );
        }
        band(a, b, 0, -width * 0.48, 0, color, opacity * 0.66);
        const peak = 0.036 + 0.64 * cut(0.23, 0.76, life) * Math.max(0, Math.cos(theta * 2 + seed)) ** 2;
        band(a, b, -width * 0.04, -Math.min(0.043, width * 0.27), 0, hot, opacity * peak);
      }
    }
    const { age, endpoint, travel } = shot;
    if (shot.warning) {
      const power = 0.37 + 0.27 * sm(0, shot.fire, shot.tick);
      const from = at(SONIC_START, 0.26, 0, 0),
        end = [endpoint - 0.08, 2.22, 0];
      line(from, end, 0.024, color, power);
      line(from, end, 0.008, hot, power * 0.56);
      if (shot.wall) line([endpoint - 0.08, 2.12, 0], [endpoint - 0.08, 2.32, 0], 0.018, hot, 0.56);
    }
    if (!shot.effect) return out;
    const near = cam.guard ? 0.71 : 1;
    for (const ring of shot.rings) {
      // 迎面保留正在经过的波缘，穿过视点的旧环只留一层弱余纹，避免同轴过曝。
      const afterglow = cam.guard ? 1 - 0.4 * sm(1.05, 3.8, ring.elapsed) : 1;
      const alpha =
        near *
        afterglow *
        (ring.index === 0 ? 1.12 : 1) *
        sm(-0.18, 0.24, ring.elapsed) *
        cut(0.95, 5.5, ring.elapsed);
      axialRing(ring, endpoint, alpha);
    }
    if (shot.confirm) {
      // 墙面与服务端结算同刻留一个低亮小环，余波在前锋到达后展开。
      axialRing(
        { x: endpoint - 0.13, radius: 0.22 + 0.26 * sm(0, 0.8, age), width: 0.062, elapsed: age, index: 9 },
        endpoint,
        near * 0.62 * cut(0.15, 0.83, age)
      );
    }
    if (shot.impact) {
      const falloff = age - travel,
        spread = sm(0, 3.8, falloff);
      axialRing(
        {
          x: endpoint - 0.22 - 0.12 * spread,
          radius: 0.36 + 0.65 * spread,
          width: 0.135,
          elapsed: falloff,
          index: 11,
        },
        endpoint,
        near * 0.7 * cut(0.42, 3.8, falloff)
      );
    }
    return out;
  }

  function render() {
    const next = story[state.skill](state.tick, state.route, state.preset);
    next.tick = state.tick;
    const cam = cameraFor(),
      people = state.view === 2 ? next.people.slice(1) : next.people;
    const args = {
      ...state,
      ...cam,
      wall: +next.wall,
      owner: next.owner,
      showOwner: +state.body,
      size: [cv.width, cv.height],
      tex: 0,
      dep: 1,
      center: next.center,
      rad: 1,
      terrain: 0,
      obstacle: PILLAR,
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
    const key = [state.skill, state.day, state.body, next.wall, cam.eye, cam.fw, next.owner, people].join(':');
    gl.viewport(0, 0, cv.width, cv.height);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    if (key !== oldScene) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, bg);
      scene(args);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      oldScene = key;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    copy(args);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    const data = paint(next, cam);
    if (data.length) {
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      chunk(args);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.DYNAMIC_DRAW);
      gl.drawArrays(gl.TRIANGLES, 0, data.length / 10);
      gl.bindVertexArray(null);
      gl.disable(gl.BLEND);
    }
    let xMax = null;
    for (let i = 0; i < data.length; i += 10) xMax = xMax === null ? data[i] : Math.max(xMax, data[i]);
    return { ...next, triangles: data.length / 30, xMax };
  }

  const shotNow = () => story[state.skill](state.tick, state.route, state.preset);
  return {
    state,
    render,
    check: () => gl.getError(),
    endTick: () => shotNow().life,
    marks: () => shotNow().marks,
    info: () => SKILLS[state.skill],
  };
}
