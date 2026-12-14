package example.umbralib.panel;

import java.util.function.Consumer;

/** 沿局部 X 弯曲的封闭薄板。单位与调用方顶点一致。 */
public final class CurvedPanelMesh {
    public record Point(float x, float y, float z) { }
    public record Quad(Point a, Point b, Point c, Point d) { }

    private record Section(Point frontBottom, Point frontTop, Point backBottom, Point backTop) { }

    private CurvedPanelMesh() { }

    public static void emit(float halfWidth, float halfHeight, float rise, float thickness, int segments,
                            Consumer<Quad> output) {
        if (!Float.isFinite(halfWidth) || halfWidth <= 0 || !Float.isFinite(halfHeight) || halfHeight <= 0
                || !Float.isFinite(rise) || !Float.isFinite(thickness) || thickness <= 0
                || segments < 1 || segments > 128) {
            throw new IllegalArgumentException("曲面尺寸、厚度或分段数无效");
        }

        Section left = section(-1, halfWidth, halfHeight, rise, thickness);
        Section start = left;
        for (int i = 1; i <= segments; i++) {
            Section right = section(2f * i / segments - 1, halfWidth, halfHeight, rise, thickness);
            // 前后面法向相反，上下封边与相邻面共用顶点。
            output.accept(new Quad(left.frontBottom, right.frontBottom, right.frontTop, left.frontTop));
            output.accept(new Quad(left.backBottom, left.backTop, right.backTop, right.backBottom));
            output.accept(new Quad(left.frontTop, right.frontTop, right.backTop, left.backTop));
            output.accept(new Quad(right.frontBottom, left.frontBottom, left.backBottom, right.backBottom));
            left = right;
        }
        output.accept(new Quad(start.frontBottom, start.frontTop, start.backTop, start.backBottom));
        output.accept(new Quad(left.frontTop, left.frontBottom, left.backBottom, left.backTop));
    }

    private static Section section(float lateral, float halfWidth, float halfHeight, float rise, float thickness) {
        float x = lateral * halfWidth;
        float mid = rise * lateral * lateral;
        float front = mid + thickness / 2;
        float back = mid - thickness / 2;
        return new Section(new Point(x, -halfHeight, front), new Point(x, halfHeight, front),
                new Point(x, -halfHeight, back), new Point(x, halfHeight, back));
    }
}
