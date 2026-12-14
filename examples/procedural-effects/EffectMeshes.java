package example.umbralib;

import com.mojang.blaze3d.vertex.PoseStack;
import com.mojang.blaze3d.vertex.VertexConsumer;
import com.mojang.math.Axis;
import com.ssakuracotero.umbralib.api.client.geometry.CrescentGeometry;
import com.ssakuracotero.umbralib.api.client.geometry.EnergyGeometry;
import net.minecraft.world.phys.Vec3;
import org.joml.Matrix4f;
import org.joml.Quaternionf;

final class EffectMeshes {
    private EffectMeshes() { }

    static void shape(VertexConsumer vertices, Matrix4f pose, Vec3 camera, AnalyticEffectMaterial.Shape shape) {
        Vec3 center = shape.center().subtract(camera);
        int rgb = shape.rgb();
        float r = AnalyticEffectMaterial.channel(rgb, 16);
        float g = AnalyticEffectMaterial.channel(rgb, 8);
        float b = AnalyticEffectMaterial.channel(rgb, 0);
        if (shape.kind() == AnalyticEffectMaterial.Kind.CYLINDER) {
            Vec3 beamAxis = shape.basis().axis();
            PoseStack cylinder = new PoseStack();
            cylinder.last().pose().set(pose).translate((float) center.x, (float) center.y, (float) center.z);
            cylinder.mulPose(new Quaternionf().rotationTo(0, 1, 0,
                    (float) beamAxis.x, (float) beamAxis.y, (float) beamAxis.z));
            float radius = (float) shape.size().x;
            float end = (float) shape.size().z;
            float strength = shape.strength();
            EnergyGeometry.cylinder(vertices, cylinder, radius, -end, end, 24, .58f * strength,
                    .70f * strength, r, g, b);
            cylinder.translate(0, -end, 0);
            cylinder.mulPose(Axis.XP.rotationDegrees(90));
            EnergyGeometry.disc(vertices, cylinder.last().pose(), radius, 24, .74f * strength, 0, r, g, b);
            return;
        }

        // 曲面、冲击壳和撞闪使用同一低面数椭球。片元纹理由少量纬向明暗近似。
        final int rows = 16;
        final int sides = 32;
        for (int j = 0; j < rows; j++) {
            double low = Math.PI * (j / (double) rows - .5);
            double high = Math.PI * ((j + 1) / (double) rows - .5);
            for (int i = 0; i < sides; i++) {
                double left = i * 2 * Math.PI / sides;
                double right = (i + 1) * 2 * Math.PI / sides;
                surfaceVertex(vertices, pose, center, shape, left, low, r, g, b);
                surfaceVertex(vertices, pose, center, shape, right, low, r, g, b);
                surfaceVertex(vertices, pose, center, shape, right, high, r, g, b);
                surfaceVertex(vertices, pose, center, shape, left, high, r, g, b);
            }
        }
    }

    private static void surfaceVertex(VertexConsumer vertices, Matrix4f pose, Vec3 center,
                                      AnalyticEffectMaterial.Shape shape, double around, double elevation,
                                      float r, float g, float b) {
        Vec3 radius = shape.size();
        Vec3 point = center.add(shape.basis().apply(radius.x * Math.cos(around) * Math.cos(elevation),
                radius.y * Math.sin(elevation), radius.z * Math.sin(around) * Math.cos(elevation)));
        float band = (float) (0.5 + 0.5 * Math.cos(8 * elevation + shape.phase()));
        float alpha = shape.strength() * (.13f + .17f * band * band);
        if (shape.kind() == AnalyticEffectMaterial.Kind.IMPACT) alpha = shape.strength() * .54f;
        EnergyGeometry.vertex(vertices, pose, (float) point.x, (float) point.y, (float) point.z,
                0, 0, r, g, b, alpha);
    }

    static void crescent(VertexConsumer vertices, Matrix4f pose, Vec3 camera, Vec3 center) {
        Vec3 position = center.subtract(camera);
        var basis = AnalyticEffectMaterial.Basis.along(new Vec3(.27, -.55, -.79).normalize());
        CrescentGeometry.Station[] stations = new CrescentGeometry.Station[33];
        // 每个截面按同一局部面取径向与法线。宽度和厚度在尖端一起收窄。
        for (int i = 0; i < stations.length; i++) {
            double progress = i / (double) (stations.length - 1);
            double angle = -1.37 + progress * 2.72;
            double taper = Math.sin(Math.PI * progress);
            Vec3 radial = basis.apply(Math.sin(angle), Math.cos(angle), 0);
            stations[i] = new CrescentGeometry.Station(position.add(radial.scale(.99)),
                    radial.scale(-1), basis.axis(), .32 * taper, .12 * taper, .32,
                    new CrescentGeometry.Tint(0xFFE1FF, (float) (.27 + .68 * taper)),
                    new CrescentGeometry.Tint(0xB85CFF, .81f),
                    new CrescentGeometry.Tint(0x7935C5, .32f));
        }
        CrescentGeometry.blade(vertices, pose, stations);
        CrescentGeometry.wake(vertices, pose, stations, 4, new CrescentGeometry.Wake() {
            @Override
            public double length(int index) {
                return .28 * Math.sin(Math.PI * index / (stations.length - 1));
            }

            @Override
            public CrescentGeometry.Tint tint(int index, double along) {
                return new CrescentGeometry.Tint(0xB662FF, (float) (.24 * (1 - along)));
            }
        });
    }
}
