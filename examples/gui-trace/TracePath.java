package example.umbralib.trace;

import java.awt.Shape;
import java.awt.geom.PathIterator;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/** 一条连续笔画。构造时展平贝塞尔和椭圆，绘制、截取和随笔发光共用弧长表。 */
public final class TracePath {
    public record Point(float x, float y, float nx, float ny) {
        private Point interpolate(Point other, float t) {
            return new Point(x + (other.x - x) * t, y + (other.y - y) * t,
                    nx + (other.nx - nx) * t, ny + (other.ny - ny) * t);
        }
    }

    @FunctionalInterface
    public interface Segment {
        void draw(Point start, Point end);
    }

    private final Point[] points;
    private final float[] distances;

    /** flatness 是设计坐标中的展平误差。每次提笔都应新建一笔。 */
    public TracePath(Shape shape, double flatness) {
        if (!Double.isFinite(flatness) || flatness <= 0) throw new IllegalArgumentException("展平误差必须为正");
        List<Point> nodes = new ArrayList<>();
        float[] xy = new float[2];
        for (PathIterator it = shape.getPathIterator(null, flatness); !it.isDone(); it.next()) {
            int kind = it.currentSegment(xy);
            if (kind == PathIterator.SEG_MOVETO && !nodes.isEmpty()) {
                throw new IllegalArgumentException("一笔只能有一个起点");
            }
            Point next = kind == PathIterator.SEG_CLOSE ? nodes.get(0) : new Point(xy[0], xy[1], 0, 0);
            if (!Float.isFinite(next.x) || !Float.isFinite(next.y)) throw new IllegalArgumentException("无效坐标");
            if (nodes.isEmpty() || distance(nodes.get(nodes.size() - 1), next) > 0) nodes.add(next);
        }
        int last = nodes.size() - 1;
        if (last < 1) throw new IllegalArgumentException("路径长度必须为正");
        points = new Point[nodes.size()];
        distances = new float[nodes.size()];
        boolean closed = nodes.get(0).equals(nodes.get(last));
        Point beforeStart = nodes.get(closed ? last - 1 : 0);
        Point afterEnd = nodes.get(closed ? 1 : last);
        for (int i = 0; i <= last; i++) {
            Point p = nodes.get(i);
            Point previous = i > 0 ? nodes.get(i - 1) : beforeStart;
            Point next = i < last ? nodes.get(i + 1) : afterEnd;
            if (i > 0) {
                distances[i] = distances[i - 1] + distance(previous, p);
                if (!Float.isFinite(distances[i]) || distances[i] <= distances[i - 1]) {
                    throw new IllegalArgumentException("路径长度超出浮点精度，请缩小坐标范围");
                }
            }
            points[i] = join(previous, p, next);
        }
    }

    private static float distance(Point a, Point b) {
        return (float) Math.hypot(b.x - a.x, b.y - a.y);
    }

    // 相邻条带共用斜接边，限制尖角的外伸，避免转弯处重复叠亮。
    private static Point join(Point a, Point b, Point c) {
        float left = distance(a, b);
        float right = distance(b, c);
        float dx = left == 0 ? 0 : (b.x - a.x) / left;
        float dy = left == 0 ? 0 : (b.y - a.y) / left;
        float ux = right == 0 ? 0 : (c.x - b.x) / right;
        float uy = right == 0 ? 0 : (c.y - b.y) / right;
        float dot = dx * ux + dy * uy;
        if (dot < -0.9999f) return new Point(b.x, b.y, -uy, ux);
        float scale = 1 / Math.max(1 + dot, 0.5f * (float) Math.hypot(dx + ux, dy + uy));
        return new Point(b.x, b.y, -(dy + uy) * scale, (dx + ux) * scale);
    }

    public float length() {
        return distances[distances.length - 1];
    }

    /** 等弧长进度，区间外钳到端点。 */
    public Point at(float fraction) {
        if (!Float.isFinite(fraction)) throw new IllegalArgumentException("进度必须有限");
        float d = Math.min(1, Math.max(0, fraction)) * length();
        int index = Arrays.binarySearch(distances, d);
        if (index >= 0) return points[index];
        int right = -index - 1;
        float t = (d - distances[right - 1]) / (distances[right] - distances[right - 1]);
        return points[right - 1].interpolate(points[right], t);
    }

    /** 只提交两个截点之间的线段，可用来做固定长度的亮梢、回扫和交叠留白。 */
    public void slice(float from, float to, Segment segment) {
        float start = Math.max(0, from);
        float end = Math.min(1, to);
        if (end <= start) return;
        Point previous = at(start);
        int index = Arrays.binarySearch(distances, start * length());
        int next = index < 0 ? -index - 1 : index + 1;
        while (next < points.length && distances[next] < end * length()) {
            segment.draw(previous, points[next]);
            previous = points[next++];
        }
        segment.draw(previous, at(end));
    }
}
