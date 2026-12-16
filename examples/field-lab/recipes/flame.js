// 使用同一源刻求分镜和画面；机位只改变观察点。
import { add, sub, mul, norm, cross, clamp, sm, cut, hex, TAU, rand } from '../math.js';
import { loadShaders, program, buffer } from '../renderer.js';

export async function open(cv) {
  const sh = await loadShaders({
    quad: 'sixfold-quad.vert',
    common: 'flame-common.glsl',
    world: 'flame-world.frag',
    beam: 'flame-beam.frag',
    strokeVS: 'sixfold-strokeVS.vert',
    strokeFS: 'flame-strokeFS.frag',
    post: 'flame-post.frag',
  });
  const shaders = sh;
  function flameStage(cv) {
    const state = {
      legacy: 0,
      skill: 0,
      view: 0,
      day: 0,
      wall: 0,
      protection: 1,
      lighting: 1,
      sparks: 1,
      runes: 1,
      tick: 0,
      speed: 1,
      playing: true,
      route: 0,
      quiet: 0,
      water: 0,
      large: 0,
    };
    const origin = [-3.25, 0, 3.75];
    function snap() {
      const { tick: t, view, route } = state,
        stop = [51, 13, 34][route],
        e = Math.max(0, t - stop),
        clock = Math.min(stop, t),
        ended = t >= stop,
        fade = cut(0, 10, e),
        warning = t < 20 || stop < 20,
        power = sm(0, 19.75, clock);
      const radius = warning ? 0.8 : Math.min(10, (clock - 20) / 3),
        age = clock - 20,
        flash = warning ? 0 : cut(0.15, 4.75, age);
      const raise = power * cut(0.25, 4.5, age) * fade,
        scaleBody = state.large ? 1.8 : 1;
      const rise = sm(3, 18.85, clock),
        settle = warning && ended ? 0 : sm(18.6, 21.18, clock);
      const charge = state.old ? 0 : sm(1, 13, clock) * cut(20.08, 21.62, clock) * cut(0, 3.25, e);
      const cam = (a, b, l = 1) => [add(origin, a), add(origin, b), l];
      const cams = [
        cam([2.29, 7.65, 20.35], [0, 0.26, 1.25], 0.393),
        cam([2.71, 2.65, 7.59], [0, 1.1, 0], 0.364),
        cam([0, 25.6, 1.42], [0, 0, 0], 0.465),
        cam([-2.5, 0.89, 12.48], [0, 1.16, 0], 0.326),
        cam([0.15, 1.62, 5.75], [0, 1.03, 0], 0.692),
        cam([3.52, 2.17, 4.83 + radius], [0.8, 1.14, radius - 0.44], 0.415),
        cam([0.09, 1.48, 5.32], [0, 1.05, 0], 0.314),
        cam([-0.59, 1.57, 6.5], [0, 0.95, 0], 0.36),
      ];
      const [eye, look, lens] = cams[view],
        fw = norm(sub(look, eye)),
        rt = norm(cross(fw, [0, 1, 0])),
        up = cross(rt, fw),
        front = +(view === 4),
        guard = state.protection * (front ? 1 : 0.26);
      const phase = ended
        ? e >= 10
          ? '清场'
          : stop === 13
            ? '取消 · 熄灭'
            : '火墙退场'
        : t < 20
          ? '蓄势聚热'
          : age < 3
            ? '火墙起爆'
            : '火墙外扩';
      return {
        ...state,
        phase,
        scaleBody,
        figure: scaleBody,
        charge,
        rise,
        settle,
        age,
        stop,
        clock,
        ended,
        fade,
        power,
        radius,
        stride: 0,
        raise,
        e,
        flash,
        warning: +warning,
        front,
        guard,
        target: origin,
        eye,
        fw,
        rt,
        up,
        lens,
        size: [cv.width, cv.height],
        center: [0.5, 0.5],
        blur: 0,
        drift: [0, 0, 0],
        born: t,
        nozzle: 1,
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
      }
      // 以身体为局部空间，从脚边将两股火丝提至肩线，按末段时钟回压。取消时不触发回压。
      if (s.charge > 0) {
        const { rise: u, settle: f, charge: k, figure: scale } = s,
          force = 1 - f;
        for (const side of [-1, 1]) {
          // 简化档没有体积热雾。保留肩外两缕有根的尖焰，前方矮墙只遮住火根。
          if (quiet) {
            const stem = (v) =>
              add(g, [
                scale * side * (0.81 + 0.061 * Math.sin(6 * v - 0.37 * clock) + 0.062 * v) * (1 - 0.2 * f),
                scale * (0.1 + (0.45 + 1.66 * u) * v * force),
                0.1 * scale,
              ]);
            for (let m = 0; m < 7; m++) {
              const v = m / 7,
                a = stem(v),
                b = stem((m + 1) / 7),
                heat = k * (0.78 + 0.2 * Math.sin(clock * 0.64 - v * 7)) * (1 - 0.45 * v);
              line(a, b, scale * (0.17 - 0.092 * v), ember, heat * 0.95, 4);
              line(a, b, scale * (0.069 - 0.039 * v), gold, heat * 1.44);
            }
            mote(stem(0.75), 0.071 * scale, sun, k * 0.92);
          }
          for (let j = 0; j < (quiet ? 2 : 6); j++) {
            const id = 37 + j * 423 + side * 113,
              b = rand(id),
              p = phase(clock, 5 * b, 5.9 + 1.7 * b) / (5.9 + 1.7 * b);
            const strokeAt = (v) => {
              const h = 0.064 + (0.28 + 1.62 * u) * (0.84 + 0.32 * b) * v * force;
              const turn = v * 3.68 - clock * 0.235 + j * 0.93 + side * 0.06;
              const w = 0.63 + 0.23 * (1 - v) + 0.145 * Math.sin(turn) + 0.055 * Math.cos(v * 9 + turn);
              const z = 0.1 + 0.25 * Math.cos(turn * 0.93);
              return add(g, [side * w * scale * (1 - f * 0.23), h * scale, z * scale]);
            };
            const n = quiet ? 5 : 9;
            for (let i = 0; i < n; i++) {
              const v = (i + 0.45) / n,
                head = 0.29 + 0.71 * p,
                trail = 1 - sm(0.1, 0.36, Math.abs(v - head)),
                heat = Math.sin(v * Math.PI) * k * (0.35 + 0.65 * trail);
              const a = strokeAt(i / n),
                b = strokeAt((i + 1.07) / n);
              if (!quiet) line(a, b, (0.087 + 0.082 * (1 - v)) * scale, ember, heat * 0.61, 4);
              line(
                a,
                b,
                (0.017 + 0.025 * (1 - v)) * scale,
                trail > 0.64 ? sun : gold,
                heat * (quiet ? 1.18 : 0.76)
              );
            }
            const tip = strokeAt(p);
            mote(tip, 0.027 * scale, sun, k * Math.sin(Math.PI * p));
          }
          if (!quiet)
            for (let i = 0; i < 26; i++) {
              const id = i * 517 + 56 * side,
                z = phase(clock, rand(id) * 9, 8) / 8;
              const pt = (a) =>
                add(
                  g,
                  mul(
                    [
                      side * (0.7 + 0.34 * rand(id + 2) + 0.15 * Math.sin(6 * a + id)),
                      (0.53 + 1.83 * u) * a * force,
                      0.2 + 0.81 * (rand(id + 15) - 0.5),
                    ],
                    scale
                  )
                );
              const amp = Math.sin(z * Math.PI) * k;
              line(pt(Math.max(0, z - 0.091)), pt(z), 0.016 * scale, gold, amp, 1);
              mote(pt(z), 0.011 * scale, sun, amp * 0.72);
            }
        }
      }

      return new Float32Array(items);
    }
    const gl = cv.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true });
    function compile(fragment, vertex = 'quad') {
      return program(
        gl,
        fragment,
        shaders[vertex],
        '#version 300 es\n' + shaders.common + '\n' + shaders[fragment]
      );
    }

    if (!gl) throw Error('此预览需要 WebGL 2，请使用启用了硬件加速的浏览器。');
    const stage = compile('world'),
      ray = compile('beam'),
      strokes = compile('strokeFS', 'strokeVS'),
      finish = compile('post');
    const bg = buffer(gl, 2, 0),
      fx = buffer(gl, 1, 2),
      vao = gl.createVertexArray(),
      data = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, data);
    let stride = 0;
    [3, 3, 4, 2].forEach((n, i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, n, gl.FLOAT, false, 48, stride);
      gl.vertexAttribDivisor(i, 1);
      stride += n * 4;
    });
    gl.bindVertexArray(null);
    // 噪声只提供插值用随机数，无外部资源或图形蒙版。
    const lut = gl.createTexture(),
      table = new Uint8Array(256 * 256 * 2);
    for (let y = 0; y < 256; y++)
      for (let x = 0; x < 256; x++) {
        let k = x + 256 * y;
        table[k * 2] = rand(1000 + k) * 256;
        table[k * 2 + 1] = rand(1000 + ((x + 37) & 255) + 256 * ((y + 17) & 255)) * 256;
      }
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, lut);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, 256, 256, 0, gl.RG, gl.UNSIGNED_BYTE, table);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    let cache = '';
    function render() {
      let s = snap(),
        key = [
          s.view,
          s.day,
          s.wall,
          s.lowWall,
          s.body,
          s.water,
          s.scaleBody,
          s.skill,
          s.stride,
          s.raise,
          ...s.eye,
          ...s.target,
          ...s.fw,
        ].join(':');
      s.tex = 0;
      s.dep = 1;
      s.src = 2;
      s.grain = 3;
      gl.viewport(0, 0, cv.width, cv.height);
      gl.disable(gl.BLEND);
      if (key !== cache) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, bg);
        stage(s);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        cache = key;
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, fx);
      ray(s);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      const arr = geometry(s);
      if (arr.length) {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);
        gl.bindVertexArray(vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, data);
        gl.bufferData(gl.ARRAY_BUFFER, arr, gl.DYNAMIC_DRAW);
        strokes(s);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, arr.length / 12);
        gl.bindVertexArray(null);
        gl.disable(gl.BLEND);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      finish(s);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      s.triangles = arr.length / 6;
      s.finite = !s.audit || arr.every(Number.isFinite);
      return s;
    }
    function sample(input, draw = true) {
      Object.assign(state, input, { skill: 0, lowWall: +(input.view === 7) });
      if (draw) return render();
      const s = snap(),
        a = geometry(s);
      return { ...s, finite: a.every(Number.isFinite), triangles: a.length / 6 };
    }
    return { check: () => gl.getError(), sample };
  }
  return flameStage(cv);
}
