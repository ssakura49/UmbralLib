// 几何使用世界坐标。散列只取决于编号和种子，回拖与机位切换不会重排微粒。
export const add = (a, b) => a.map((x, i) => x + b[i]),
  sub = (a, b) => a.map((x, i) => x - b[i]),
  mul = (a, s) => a.map((x) => x * s),
  dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0),
  norm = (a) => mul(a, 1 / Math.hypot(...a)),
  cross = ([x, y, z], [a, b, c]) => [y * c - z * b, z * a - x * c, x * b - y * a],
  mix = (a, b, u) => add(a, mul(sub(b, a), u)),
  clamp = (x, a, b) => Math.min(b, Math.max(a, x)),
  sm = (a, b, x) => {
    let u = clamp((x - a) / (b - a), 0, 1);
    return u * u * (3 - 2 * u);
  },
  cut = (a, b, x) => 1 - sm(a, b, x),
  hex = (s) => s.match(/../g).map((k) => parseInt(k, 16) / 255);
export const TAU = 2 * Math.PI,
  rand = (n) => {
    let v = Math.imul(n + 68123, 0x85ebca6b) >>> 0;
    v = Math.imul(v ^ (v >>> 16), 0x7feb352d);
    v = Math.imul(v ^ (v >>> 15), 0x846ca68b);
    return ((v ^ (v >>> 16)) >>> 0) / 4294967296;
  };
