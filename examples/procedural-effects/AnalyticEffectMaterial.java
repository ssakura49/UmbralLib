package example.umbralib;

import com.mojang.blaze3d.vertex.DefaultVertexFormat;
import com.mojang.blaze3d.vertex.VertexFormat;
import com.mojang.logging.LogUtils;
import com.ssakuracotero.umbralib.api.client.ClientShaderCompatibility;
import com.ssakuracotero.umbralib.api.client.VisualLibrary;
import com.ssakuracotero.umbralib.api.client.render.PostComposite;
import example.umbralib.effects.ProjectedBounds;
import net.minecraft.client.renderer.MultiBufferSource;
import net.minecraft.client.renderer.RenderType;
import net.minecraft.client.renderer.ShaderInstance;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.world.phys.Vec3;
import net.minecraftforge.client.event.RegisterShadersEvent;
import org.joml.Matrix4f;
import org.joml.Vector4f;

import java.io.IOException;

final class AnalyticEffectMaterial extends RenderType {
    private static ShaderInstance program;
    private static final String NAME = "ulib_example_analytic";
    private static final RenderType TYPE = create(NAME, DefaultVertexFormat.POSITION,
            VertexFormat.Mode.QUADS, 256, false, false, CompositeState.builder()
                    .setShaderState(new ShaderStateShard(() -> program))
                    .setTransparencyState(TRANSLUCENT_TRANSPARENCY)
                    .setCullState(NO_CULL)
                    .setDepthTestState(LEQUAL_DEPTH_TEST)
                    .setWriteMaskState(COLOR_WRITE)
                    .createCompositeState(false));

    enum Kind {
        FILM(0), CYLINDER(1), SHOCK(2), IMPACT(3);

        final int shaderValue;

        Kind(int shaderValue) {
            this.shaderValue = shaderValue;
        }
    }

    record Basis(Vec3 right, Vec3 up, Vec3 axis) {
        static Basis along(Vec3 axis) {
            Vec3 reference = Math.abs(axis.y) > .9 ? new Vec3(1, 0, 0) : new Vec3(0, 1, 0);
            Vec3 right = reference.cross(axis).normalize();
            return new Basis(right, axis.cross(right), axis);
        }

        Vec3 apply(double x, double y, double z) {
            return right.scale(x).add(up.scale(y)).add(axis.scale(z));
        }
    }

    /** Cylinder 的尺寸为两个径向半径和轴向半长。其他形体使用椭球半轴。 */
    record Shape(Kind kind, Vec3 center, Basis basis, Vec3 size, int rgb, float strength, float phase) { }

    private AnalyticEffectMaterial() {
        super(NAME, DefaultVertexFormat.POSITION, VertexFormat.Mode.QUADS, 256,
                false, false, () -> { }, () -> { });
    }

    static void register(RegisterShadersEvent event) {
        program = null;
        try {
            event.registerShader(new ShaderInstance(event.getResourceProvider(),
                    new ResourceLocation("ulibprojectionprobe", "analytic_effect"), DefaultVertexFormat.POSITION),
                    loaded -> program = loaded);
        } catch (IOException failure) {
            LogUtils.getLogger().warn("解析特效着色器未加载，使用几何回退", failure);
        }
    }

    static boolean available() {
        return program != null && VisualLibrary.settings().energyShaders()
                && !VisualLibrary.settings().forceVanillaRendering()
                && (PostComposite.inScope() || ClientShaderCompatibility.allowsCustomPrograms());
    }

    static void draw(MultiBufferSource.BufferSource buffers, Matrix4f clip, Matrix4f inverseClip,
                     Vec3 camera, Shape shape) {
        Vec3 center = shape.center.subtract(camera);
        Basis basis = shape.basis;
        Vec3 size = shape.size;
        // 局部盒旋到世界坐标后取其 AABB。光束跨度只沿主轴扩张。
        Vec3 extent = absolute(basis.right).scale(size.x)
                .add(absolute(basis.up).scale(size.y)).add(absolute(basis.axis).scale(size.z));
        Vec3 min = center.subtract(extent);
        Vec3 max = center.add(extent);
        Vector4f bounds = ProjectedBounds.of(clip, (float) min.x, (float) min.y, (float) min.z,
                (float) max.x, (float) max.y, (float) max.z);
        if (bounds == null) return;

        program.safeGetUniform("Clip").set(clip);
        program.safeGetUniform("InverseClip").set(inverseClip);
        vector("Center", center);
        vector("Right", basis.right);
        vector("Up", basis.up);
        vector("Axis", basis.axis);
        vector("Size", size);
        program.safeGetUniform("Pigment").set(channel(shape.rgb, 16), channel(shape.rgb, 8), channel(shape.rgb, 0));
        program.safeGetUniform("Strength").set(shape.strength);
        program.safeGetUniform("Phase").set(shape.phase);
        program.safeGetUniform("Kind").set(shape.kind.shaderValue);

        // 每笔在切 uniform 前提交，从远面到近面分别对场景深度测试。
        for (int layer = 1; layer >= 0; layer--) {
            program.safeGetUniform("BackLayer").set(layer);
            var quad = buffers.getBuffer(TYPE);
            quad.vertex(bounds.x, bounds.y, 0).endVertex();
            quad.vertex(bounds.z, bounds.y, 0).endVertex();
            quad.vertex(bounds.z, bounds.w, 0).endVertex();
            quad.vertex(bounds.x, bounds.w, 0).endVertex();
            buffers.endBatch(TYPE);
        }
    }

    private static Vec3 absolute(Vec3 vector) {
        return new Vec3(Math.abs(vector.x), Math.abs(vector.y), Math.abs(vector.z));
    }

    private static void vector(String name, Vec3 value) {
        program.safeGetUniform(name).set((float) value.x, (float) value.y, (float) value.z);
    }

    static float channel(int rgb, int shift) {
        return (rgb >> shift & 255) / 255f;
    }
}
