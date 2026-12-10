package example.umbralib.effects;

import org.joml.Matrix4f;
import org.joml.Vector4f;

public final class ProjectedBoundsChecks {
    public static void main(String[] args) {
        Matrix4f clip = new Matrix4f().perspective((float) (Math.PI / 2), 1, .1f, 100);
        expect("四个投影边界来自近侧面", ProjectedBounds.of(clip, -1, -2, -6, 1, 2, -4),
                -.25f, -.5f, .25f, .5f);
        expect("左右两侧超出画面时裁边", ProjectedBounds.of(clip, -5, -2, -6, 5, 2, -4),
                -1, -.5f, 1, .5f);
        expect("跨过近平面时覆盖整个画面", ProjectedBounds.of(clip, -.4f, -.2f, -.5f, .4f, .2f, -.05f),
                -1, -1, 1, 1);
        if (ProjectedBounds.of(clip, -.2f, -.2f, -.08f, .2f, .2f, .4f) != null) {
            throw new AssertionError("全部在近平面前的包围盒无需提交");
        }
        if (ProjectedBounds.of(clip, 6, -1, -5, 8, 1, -4) != null) {
            throw new AssertionError("完全在画面外的包围盒无需提交");
        }
        System.out.println("ProjectedBoundsChecks: 5/5");
    }

    private static void expect(String label, Vector4f bounds, float x1, float y1, float x2, float y2) {
        if (bounds == null || Math.abs(bounds.x - x1) > 1e-5f || Math.abs(bounds.y - y1) > 1e-5f
                || Math.abs(bounds.z - x2) > 1e-5f || Math.abs(bounds.w - y2) > 1e-5f) {
            throw new AssertionError(label + "，实际 " + bounds);
        }
    }
}
