package example.umbralib.panel;

import com.mojang.blaze3d.vertex.VertexConsumer;
import com.ssakuracotero.umbralib.api.client.geometry.EnergyGeometry;
import org.joml.Matrix4f;

/** 对所有面使用同一色阶。合成方式由调用方选择。 */
public final class PalettePanelRenderer {
    private static final ContinuousPalette.Rgb BASE = new ContinuousPalette.Rgb(.78f, .56f, .36f);
    private static final ContinuousPalette UNCHANGED = new ContinuousPalette(BASE, BASE, BASE, BASE);

    private PalettePanelRenderer() { }

    public static void draw(VertexConsumer vertices, Matrix4f pose, ContinuousPalette palette,
                            float rise, float thickness, float protection) {
        CurvedPanelMesh.emit(3, 2.125f, rise, thickness, 24, quad -> {
            vertex(vertices, pose, palette, protection, quad.a());
            vertex(vertices, pose, palette, protection, quad.b());
            vertex(vertices, pose, palette, protection, quad.c());
            vertex(vertices, pose, palette, protection, quad.d());
        });
    }

    static void drawFragmentGeometry(VertexConsumer vertices, Matrix4f pose, float rise, float thickness) {
        // 顶点 RGB 为原绘制色，Alpha 为覆盖率，UV.x 单独传递能量。
        draw(vertices, pose, UNCHANGED, rise, thickness, 0);
    }

    private static void vertex(VertexConsumer vertices, Matrix4f pose, ContinuousPalette palette, float protection,
                               CurvedPanelMesh.Point point) {
        float energy = (point.x() + 3) / 6;
        var sample = palette.sample(BASE, energy, .9f, protection);
        var color = sample.color();
        EnergyGeometry.vertex(vertices, pose, point.x(), point.y(), point.z(), energy, 0,
                color.r(), color.g(), color.b(), sample.alpha());
    }
}
