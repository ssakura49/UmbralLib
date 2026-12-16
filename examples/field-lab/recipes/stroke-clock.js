import { clamp } from '../math.js';
// 一条笔程只使用一个时钟。路径等弧长推进，短距离缓入缓出，长圆中段匀速。
const ramp = 0.14;
function travel(t) {
  const u = clamp(t, 0, 1),
    d = Math.min(u, 1 - u);
  const s = (d < ramp ? (d * d) / (2 * ramp) : d - ramp / 2) / (1 - ramp);
  return u < 0.5 ? s : 1 - s;
}
function timeOf(s) {
  let d = Math.min(s, 1 - s) * (1 - ramp),
    t = d < ramp * 0.5 ? Math.sqrt(2 * ramp * d) : d + ramp * 0.5;
  return s < 0.5 ? t : 1 - t;
}

export const progress = (p, t) =>
  clamp((travel((t - p.lane.begin) / p.lane.span) * p.lane.length - p.offset) / p.L, 0, 1);

// 每幅图独享路径缓存。每段参数为变换、单起点 SVG 路径、宽度、通道、强度、填充、段后空行距离。
// 变换只使用平移、旋转与等比缩放；skip 已按画布单位计量。
export function createTracer() {
  const pointCache = new Map();
  function sampleD(d) {
    if (pointCache.has(d)) return pointCache.get(d);
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', d);
    const length = p.getTotalLength(),
      count = Math.max(2, Math.ceil(length / 3.25)),
      pts = [];
    for (let i = 0; i <= count; i++) {
      const q = p.getPointAtLength((length * i) / count);
      pts.push([q.x, q.y]);
    }
    const item = { p: new Path2D(d), length, pts };
    pointCache.set(d, item);
    return item;
  }
  // 异形留白也占行程：笔穿过断口时暂不出墨，另一端不另起笔。
  return function trace({ id, group, step, name, start, span }, parts) {
    if (!(span > 0) || !parts.length) throw Error('笔程应包含路径和正时长：' + name);
    let length = 0;
    const lane = {
      id,
      group,
      step,
      name,
      begin: start,
      span,
      end: start + span,
      parts: [],
    };

    for (const [mat, d, w, k, ink = 1, fill = false, skip = 0] of parts) {
      if (!d.startsWith('M') || d.indexOf('M', 1) >= 0) throw Error('连续路径有多个起点：' + name);
      const q = sampleD(d),
        L = q.length * Math.hypot(mat.a, mat.b),
        at = (u) => {
          let x = clamp(u, 0, 1) * (q.pts.length - 1),
            i = Math.min(q.pts.length - 2, Math.floor(x)),
            [a, b] = q.pts[i],
            [e, f] = q.pts[i + 1];
          let X = a + (e - a) * (x - i),
            Y = b + (f - b) * (x - i);
          return [mat.a * X + mat.c * Y + mat.e, mat.b * X + mat.d * Y + mat.f];
        };
      if (!(L > 0) || !(skip >= 0)) throw Error('笔程长度或留白无效：' + name);
      const p = { mat, d, w, k, ink, fill, q, at, L, offset: length, lane };
      lane.parts.push(p);
      length += L + skip;
    }
    lane.length = length;
    for (const p of lane.parts) {
      const when = (u) => start + span * timeOf(clamp((p.offset + u * p.L) / length, 0, 1));
      p.when = when;
      p.begin = when(0);
      p.end = when(1);
    }
    return lane;
  };
}
