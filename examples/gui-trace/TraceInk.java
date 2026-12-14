package example.umbralib.trace;

import com.mojang.blaze3d.vertex.VertexConsumer;
import com.ssakuracotero.umbralib.api.math.VisualMath;
import example.umbralib.trace.TracePath.Point;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraft.client.renderer.RenderType;
import org.joml.Matrix4f;

/** 一帧内连续提交到原版 GUI 批次。所有尺寸都用笔画的设计单位表示。 */
public final class TraceInk {
    private static final float[] COS = new float[17];
    private static final float[] SIN = new float[17];
    static {
        for (int i = 0; i <= 16; i++) {
            COS[i] = (float) Math.cos(i * Math.PI / 8);
            SIN[i] = (float) Math.sin(i * Math.PI / 8);
        }
    }

    private final Matrix4f pose;
    private final VertexConsumer vertices;
    private final float pixel;

    /** 在当前 GUI 坐标的矩形里居中，按短边缩放。调用者持有裁剪、背景和提交时机。 */
    public TraceInk(GuiGraphics gui, float x, float y, float width, float height,
                    float designDiameter, float fraction, float guiScale) {
        float scale = Math.min(width, height) * fraction / designDiameter;
        if (!Float.isFinite(scale) || scale <= 0 || !Float.isFinite(guiScale) || guiScale <= 0) {
            throw new IllegalArgumentException("绘制比例必须为有限正数");
        }
        pixel = 1 / (scale * guiScale);
        pose = new Matrix4f(gui.pose().last().pose()).translate(x + width / 2, y + height / 2, 0).scale(scale);
        vertices = gui.bufferSource().getBuffer(RenderType.guiOverlay());
    }

    /** 辉光用两层渐变带近似，线芯保留至少一个物理像素。收笔后保留底线。 */
    public void trace(TracePath path, float progress, float width, int rgb, float opacity) {
        if (progress <= 0 || opacity <= 0) return;
        float core = Math.max(pixel, width);
        opacity *= Math.min(1, progress * path.length() / core);
        line(path, 0, progress, core * 6, rgb, opacity * 0.12f);
        line(path, 0, progress, core * 2.4f, rgb, opacity * 0.32f);
        line(path, 0, progress, core * 0.5f + pixel * 0.45f, rgb, opacity);
        if (progress >= 1) return;
        float power = (float) Math.pow(Math.sin(progress * Math.PI), 0.38) * opacity;
        int hot = VisualMath.mixRgb(rgb, 0xffffff, 0.8f);
        line(path, progress - 15 / path.length(), progress, core, hot, power);
        Point tip = path.at(progress);
        light(tip.x(), tip.y(), core * 5, rgb, power * 0.65f);
        light(tip.x(), tip.y(), core * 1.65f, hot, power);
    }

    public void line(TracePath path, float from, float to, float radius, int rgb, float opacity) {
        if (opacity <= 0 || radius <= 0 || Math.min(1, to) <= Math.max(0, from)) return;
        path.slice(from, to, (a, b) -> {
            band(a, b, -radius, 0, rgb, 0, opacity);
            band(a, b, 0, radius, rgb, opacity, 0);
        });
        Point head = path.at(from);
        Point tail = path.at(to);
        if (head.equals(tail)) return;
        // 只补朝外的半圆，整圆会重复叠亮线身。闭合笔画直接拼接。
        fan(head.x(), head.y(), radius * head.nx(), radius * head.ny(), 8, rgb, opacity);
        fan(tail.x(), tail.y(), -radius * tail.nx(), -radius * tail.ny(), 8, rgb, opacity);
    }

    private void band(Point a, Point b, float inner, float outer, int rgb, float inside, float outside) {
        vertex(a.x() + inner * a.nx(), a.y() + inner * a.ny(), rgb, inside);
        vertex(a.x() + outer * a.nx(), a.y() + outer * a.ny(), rgb, outside);
        vertex(b.x() + outer * b.nx(), b.y() + outer * b.ny(), rgb, outside);
        vertex(b.x() + inner * b.nx(), b.y() + inner * b.ny(), rgb, inside);
    }

    /** 用退化四边形提交放射状渐变，共用 guiOverlay 的顶点格式和混合方式。 */
    public void light(float x, float y, float radius, int rgb, float opacity) {
        if (opacity <= 0 || radius <= 0) return;
        fan(x, y, radius, 0, 16, rgb, opacity);
    }

    private void fan(float x, float y, float dx, float dy, int steps, int rgb, float opacity) {
        float lastX = x + dx;
        float lastY = y + dy;
        for (int i = 1; i <= steps; i++) {
            float nextX = x + dx * COS[i] - dy * SIN[i];
            float nextY = y + dx * SIN[i] + dy * COS[i];
            vertex(x, y, rgb, opacity);
            vertex(nextX, nextY, rgb, 0);
            vertex(lastX, lastY, rgb, 0);
            vertex(x, y, rgb, opacity);
            lastX = nextX;
            lastY = nextY;
        }
    }

    private void vertex(float x, float y, int rgb, float alpha) {
        vertices.vertex(pose, x, y, 0).color(rgb >> 16 & 255, rgb >> 8 & 255, rgb & 255,
                Math.round(255 * Math.min(1, Math.max(0, alpha)))).endVertex();
    }
}
