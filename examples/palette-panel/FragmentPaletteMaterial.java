package example.umbralib.panel;

import com.mojang.blaze3d.vertex.DefaultVertexFormat;
import com.mojang.blaze3d.vertex.VertexFormat;
import net.minecraft.client.renderer.MultiBufferSource;
import net.minecraft.client.renderer.RenderType;
import net.minecraft.client.renderer.ShaderInstance;
import net.minecraft.resources.ResourceLocation;
import net.minecraftforge.client.event.RegisterShadersEvent;
import org.joml.Matrix4f;

import java.io.IOException;

/** 与顶点示例使用同一组输入，在私有预览缓冲中按片元计算。 */
public final class FragmentPaletteMaterial extends RenderType {
    private static ShaderInstance program;
    private static final RenderType TYPE = create("ulib_example_palette", DefaultVertexFormat.NEW_ENTITY,
            VertexFormat.Mode.QUADS, 1024, false, true, CompositeState.builder()
                    .setShaderState(new ShaderStateShard(() -> program))
                    .setTransparencyState(TRANSLUCENT_TRANSPARENCY)
                    .setCullState(NO_CULL)
                    .setDepthTestState(LEQUAL_DEPTH_TEST)
                    .setWriteMaskState(COLOR_WRITE)
                    .createCompositeState(false));

    private FragmentPaletteMaterial() {
        super("ulib_example_palette", DefaultVertexFormat.NEW_ENTITY, VertexFormat.Mode.QUADS,
                1024, false, true, () -> { }, () -> { });
    }

    public static void register(RegisterShadersEvent event) throws IOException {
        program = null;
        event.registerShader(new ShaderInstance(event.getResourceProvider(),
                new ResourceLocation("ulibprojectionprobe", "palette"), DefaultVertexFormat.NEW_ENTITY),
                loaded -> program = loaded);
    }

    static boolean available() {
        return program != null;
    }

    static void draw(MultiBufferSource.BufferSource buffers, Matrix4f pose, ContinuousPalette palette,
                     float rise, float thickness, float protection) {
        setColor("Primary", palette.primary());
        setColor("Accent", palette.accent());
        setColor("ReferencePrimary", palette.referencePrimary());
        setColor("ReferenceAccent", palette.referenceAccent());
        program.safeGetUniform("NearProtection").set(protection);
        PalettePanelRenderer.drawFragmentGeometry(buffers.getBuffer(TYPE), pose, rise, thickness);
        // 先提交本段再切换 uniform，避免下一段的配色覆盖本段。
        buffers.endBatch(TYPE);
    }

    private static void setColor(String name, ContinuousPalette.Rgb color) {
        program.safeGetUniform(name).set(color.r(), color.g(), color.b());
    }
}
