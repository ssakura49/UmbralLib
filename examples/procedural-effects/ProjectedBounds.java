package example.umbralib.effects;

import org.joml.Matrix4f;
import org.joml.Vector4f;

public final class ProjectedBounds {
    private ProjectedBounds() { }

    /** 将相机相对包围盒保守地投到裁剪空间，返回 minX、minY、maxX、maxY。 */
    public static Vector4f of(Matrix4f clip, float minX, float minY, float minZ,
                              float maxX, float maxY, float maxZ) {
        int inFront = 0;
        float left = Float.POSITIVE_INFINITY;
        float bottom = Float.POSITIVE_INFINITY;
        float right = Float.NEGATIVE_INFINITY;
        float top = Float.NEGATIVE_INFINITY;
        Vector4f corner = new Vector4f();
        for (int i = 0; i < 8; i++) {
            corner.set((i & 1) == 0 ? minX : maxX, (i & 2) == 0 ? minY : maxY,
                    (i & 4) == 0 ? minZ : maxZ, 1).mul(clip);
            if (corner.w <= 0 || corner.z < -corner.w) continue;
            inFront++;
            float x = corner.x / corner.w;
            float y = corner.y / corner.w;
            left = Math.min(left, x);
            bottom = Math.min(bottom, y);
            right = Math.max(right, x);
            top = Math.max(top, y);
        }
        if (inFront == 0) return null;
        // 近平面会在盒棱中间产生新顶点，直接提供保守全屏覆盖。
        if (inFront != 8) return new Vector4f(-1, -1, 1, 1);
        left = Math.max(-1, left);
        bottom = Math.max(-1, bottom);
        right = Math.min(1, right);
        top = Math.min(1, top);
        return left < right && bottom < top ? new Vector4f(left, bottom, right, top) : null;
    }
}
