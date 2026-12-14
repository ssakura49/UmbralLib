package example.umbralib.trace;

import java.awt.geom.Line2D;
import java.awt.geom.Path2D;
import java.util.ArrayList;
import java.util.List;

/** 用 JDK 17 独立运行。长度不等的两段可以区分按弧长取样和按顶点序号取样。 */
public final class TracePathChecks {
    public static void main(String[] args) {
        Path2D.Float shape = new Path2D.Float();
        shape.moveTo(0, 0);
        shape.lineTo(3, 0);
        shape.lineTo(3, 0);
        shape.lineTo(3, 7);
        TracePath path = new TracePath(shape, 0.1);
        check(path.length() == 10 && path.at(0.5f).y() == 2, "弧长中点");
        check(path.at(-1).x() == 0 && path.at(2).y() == 7, "首尾钳制");
        List<TracePath.Point> cuts = new ArrayList<>();
        path.slice(0.2f, 0.6f, (a, b) -> {
            cuts.add(a);
            cuts.add(b);
        });
        check(cuts.size() == 4 && cuts.get(0).x() == 2 && cuts.get(3).y() == 3, "跨段裁切");
        check(cuts.get(1).equals(cuts.get(2)), "折角接缝");
        path.slice(0.5f, 0.2f, (a, b) -> { throw new AssertionError("空区间"); });
        shape.closePath();
        TracePath loop = new TracePath(shape, 0.1);
        check(loop.at(0).equals(loop.at(1)), "闭合接缝");
        shape.moveTo(9, 9);
        shape.lineTo(10, 10);
        reject(shape);
        reject(new Line2D.Float(2, 3, 2, 3));
        reject(new Line2D.Float(1, 2, Float.NaN, 5));
        System.out.println("TracePath OK");
    }

    private static void reject(java.awt.Shape shape) {
        try {
            new TracePath(shape, 0.1);
        } catch (IllegalArgumentException expected) {
            return;
        }
        throw new AssertionError("接受了无效笔画");
    }

    private static void check(boolean result, String description) {
        if (!result) throw new AssertionError(description);
    }
}
