import { rand } from './math.js';

// 示例自有 WebGL 上下文；引擎内由调用方传入同帧场景和矩阵，不复用这里的绘制阶段。
async function source(file) {
  const reply = await fetch(new URL('./shaders/' + file, import.meta.url));
  if (!reply.ok) throw Error(file + ' : ' + reply.status);
  return reply.text();
}
// 世界分镜共用相机、石庭和角色。仅加载当前配方声明的片元；同一场景只请求一次公用段。
export async function loadShaders(files) {
  const loaded = new Map();
  function read(file) {
    if (!loaded.has(file)) loaded.set(file, source(file));
    return loaded.get(file);
  }
  return Object.fromEntries(
    await Promise.all(
      Object.entries(files).map(async ([key, file]) => {
        let text = await read(file);
        const includes = [...text.matchAll(/^#include "([a-z-]+\.glsl)"$/gm)];
        const parts = await Promise.all(includes.map((m) => read(m[1])));
        includes.forEach((m, i) => {
          text = text.replace(m[0], () => parts[i]);
        });
        return [key, text];
      })
    )
  );
}
export function program(gl, label, vertex, fragment) {
  const p = gl.createProgram();
  for (const [kind, src] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ]) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
      throw Error(label + ': ' + gl.getShaderInfoLog(shader));
    gl.attachShader(p, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(label + ': ' + gl.getProgramInfoLog(p));
  const fields = Array.from({ length: gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) }, (_, i) => {
    const { name, type } = gl.getActiveUniform(p, i);
    return { name, type, loc: gl.getUniformLocation(p, name) };
  });
  return (frame) => {
    gl.useProgram(p);
    for (const { name, type, loc } of fields) {
      const value = frame[name];
      if (value === undefined) throw Error(label + ' 缺少参数 ' + name);
      switch (type) {
        case gl.SAMPLER_2D:
          gl.uniform1i(loc, value);
          break;
        case gl.FLOAT_VEC2:
          gl.uniform2fv(loc, value);
          break;
        case gl.FLOAT_VEC3:
          gl.uniform3fv(loc, value);
          break;
        case gl.FLOAT:
          gl.uniform1f(loc, value);
          break;
        default:
          throw Error('未知参数类型 ' + name);
      }
    }
  };
}
export function texture(gl, unit, filter, wrap = gl.CLAMP_TO_EDGE) {
  gl.activeTexture(gl.TEXTURE0 + unit);
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  for (const axis of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, axis, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter === gl.NEAREST ? filter : gl.LINEAR);
  return tex;
}
export function buffer(gl, count, unit) {
  const f = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, f);
  const outputs = [];
  for (let i = 0; i < count; i++) {
    const tex = texture(gl, unit + i, unit === 2 ? gl.LINEAR : gl.NEAREST);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA8,
      gl.canvas.width,
      gl.canvas.height,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      null
    );
    outputs.push(gl.COLOR_ATTACHMENT0 + i);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, tex, 0);
  }
  gl.drawBuffers(outputs);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
    throw Error('无法建立颜色与距离缓冲');
  return f;
}
function noise(gl) {
  const table = new Uint8Array(256 * 256 * 2);
  for (let y = 0; y < 256; y++)
    for (let x = 0; x < 256; x++) {
      const k = x + 256 * y;
      table[k * 2] = rand(1000 + k) * 256;
      table[k * 2 + 1] = rand(1000 + ((x + 37) & 255) + 256 * ((y + 17) & 255)) * 256;
    }
  texture(gl, 3, gl.LINEAR, gl.REPEAT);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, 256, 256, 0, gl.RG, gl.UNSIGNED_BYTE, table);
}

// 切换阵式时复用一份遮罩。只上传静态刻纹，扫光、显隐与离地的光丝独立求值。
function inkMap(gl, engraving) {
  const tex = texture(gl, 3, gl.LINEAR_MIPMAP_LINEAR);
  let stamp = -1;
  return (style) => {
    if (stamp === style) return;
    const image = engraving(style);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.generateMipmap(gl.TEXTURE_2D);
    stamp = style;
  };
}
const pillars = {
  rays: [-1.5, 0, 1.68],
  column: [0, 0, 1.68],
  emission: [-3.84, 0, 5.17],
  vortex: [-3.5, 0, 7.05],
  rupture: [-5, 0, 5.75],
  sigils: [-3.8, 0, 3.75],
};
export async function renderer(canvas, key, engraving) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true });
  if (!gl) throw Error('请启用 WebGL 2。');
  const stroke = key === 'column' || key === 'emission' ? 'embers' : key;
  const [quad, lines, common, scene, material, ribbon, blur] = await Promise.all(
    [
      'screen.vert',
      'ribbon.vert',
      'common.glsl',
      'courtyard.frag',
      key + '.frag',
      stroke + '-ribbon.frag',
      'peripheral.frag',
    ].map(source)
  );
  const prefix = '#version 300 es\n#define ' + key.toUpperCase() + ' 1\n' + common + '\n';
  const world = program(gl, '场景', quad, prefix + scene),
    field = program(gl, key, quad, prefix + material),
    accents = program(gl, '光丝', lines, prefix + ribbon);
  const finish = key === 'rays' ? program(gl, '视野边缘', quad, prefix + blur) : null;
  const bg = buffer(gl, 2, 0),
    fx = finish ? buffer(gl, 1, 2) : null,
    vao = gl.createVertexArray(),
    data = gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, data);
  // 每个实例为两个世界端点、颜色与覆盖、半宽和样式，共 12 个浮点数。
  let stride = 0;
  [3, 3, 4, 2].forEach((n, i) => {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, n, gl.FLOAT, false, 48, stride);
    gl.vertexAttribDivisor(i, 1);
    stride += n * 4;
  });
  gl.bindVertexArray(null);
  const changeInk = engraving ? inkMap(gl, engraving) : null;
  if (['emission', 'vortex', 'rupture'].includes(key)) noise(gl);
  let lastScene = '';
  return (frame, geometry) => {
    const s = { tex: 0, dep: 1, src: 2, grain: 3, obstacle: pillars[key], target: [3.15, 0, 0], ...frame };
    const cache = [
      s.day,
      s.wall,
      s.water,
      s.scaleBody,
      s.skill,
      s.stride,
      s.raise,
      s.body,
      s.showOwner,
      s.lens,
      s.owner,
      s.eye,
      s.target,
      s.fw,
      s.up,
    ].join(':');
    changeInk?.(s.style);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.disable(gl.BLEND);
    if (cache !== lastScene) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, bg);
      world(s);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      lastScene = cache;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, fx);
    field(s);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    const arr = geometry(s);
    if (arr.length) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, key === 'rupture' ? gl.ONE_MINUS_SRC_ALPHA : gl.ONE);
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, data);
      gl.bufferData(gl.ARRAY_BUFFER, arr, gl.DYNAMIC_DRAW);
      accents(s);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, arr.length / 12);
      gl.bindVertexArray(null);
      gl.disable(gl.BLEND);
    }
    if (finish) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      finish(s);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    return s;
  };
}
