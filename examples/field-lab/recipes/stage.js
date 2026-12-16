import { program, buffer } from '../renderer.js';
export function openStage(cv, sh) {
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
  return {
    draw(args, key, points) {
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
      if (!points.length) return;
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      chunk(args);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.DYNAMIC_DRAW);
      gl.drawArrays(gl.TRIANGLES, 0, points.length / 10);
      gl.bindVertexArray(null);
      gl.disable(gl.BLEND);
    },
    check: () => gl.getError(),
  };
}
