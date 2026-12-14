package example.umbralib.preview;

import com.mojang.blaze3d.pipeline.RenderTarget;
import com.mojang.blaze3d.pipeline.TextureTarget;
import com.mojang.blaze3d.platform.GlStateManager;
import com.mojang.blaze3d.shaders.ProgramManager;
import com.mojang.blaze3d.systems.RenderSystem;
import com.mojang.blaze3d.vertex.BufferBuilder;
import com.mojang.blaze3d.vertex.BufferUploader;
import com.mojang.blaze3d.vertex.DefaultVertexFormat;
import com.mojang.blaze3d.vertex.VertexFormat;
import com.ssakuracotero.umbralib.api.client.ClientShaderCompatibility;
import com.ssakuracotero.umbralib.api.client.VisualLibrary;
import net.minecraft.client.Minecraft;
import net.minecraft.client.renderer.ShaderInstance;
import net.minecraft.resources.ResourceLocation;
import net.minecraftforge.client.event.RegisterShadersEvent;
import org.lwjgl.opengl.GL11;
import org.lwjgl.opengl.GL13;
import org.lwjgl.opengl.GL20;
import org.lwjgl.opengl.GL30;

import java.io.IOException;

/** 只复制局部区域，场景为只读输入，合成结果写入独立目标。 */
final class LocalEffectPreview implements AutoCloseable {
    private static ShaderInstance shader;
    private final BufferBuilder quad = new BufferBuilder(256);
    private TextureTarget scene;
    private TextureTarget output;

    record Area(int x, int y, int width, int height) {
        boolean fits(RenderTarget target) {
            return x >= 0 && y >= 0 && width > 0 && height > 0
                    && width <= target.width - x && height <= target.height - y;
        }
    }

    record Settings(int primary, int accent, float amount, float flashReduction, boolean effect) { }

    record Buffers(int sceneFramebuffer, int sceneColor, int sceneDepth, int outputFramebuffer, int outputColor,
                   int width, int height) { }

    static void registerShaders(RegisterShadersEvent event) throws IOException {
        shader = null;
        event.registerShader(new ShaderInstance(event.getResourceProvider(),
                        new ResourceLocation("ulibprojectionprobe", "local_preview"), DefaultVertexFormat.POSITION_TEX),
                loaded -> shader = loaded);
    }

    boolean renderPreview(RenderTarget main, Area area, Settings sample) {
        if (VisualLibrary.settings().forceVanillaRendering()) return false;
        return render(main, area, sample, 0.62f, false);
    }

    boolean renderWorld(RenderTarget main, Area area, Settings applied, float depth) {
        if (!ClientShaderCompatibility.allowsCustomPrograms() || !main.useDepth
                || !Float.isFinite(depth) || depth <= 0 || depth >= 1) return false;
        return render(main, area, applied, depth, true);
    }

    private boolean render(RenderTarget main, Area area, Settings settings, float depth, boolean fromWorld) {
        ShaderInstance program = shader;
        if (program == null || !area.fits(main)) return false;
        try (DrawState state = new DrawState()) {
            GlStateManager._activeTexture(GL13.GL_TEXTURE0);
            RenderSystem.disableScissor();
            RenderSystem.colorMask(true, true, true, true);
            ensureTargets(area, fromWorld && main.isStencilEnabled());
            if (fromWorld) {
                blit(main, scene, area, new Area(0, 0, area.width(), area.height()),
                        GL11.GL_COLOR_BUFFER_BIT | GL11.GL_DEPTH_BUFFER_BIT);
            } else {
                paintScene();
            }
            output.bindWrite(true);
            RenderSystem.disableDepthTest();
            RenderSystem.depthMask(false);
            RenderSystem.disableCull();
            program.setSampler("SceneColor", scene.getColorTextureId());
            program.setSampler("SceneDepth", scene.getDepthTextureId());
            program.safeGetUniform("LensDepth").set(depth);
            program.safeGetUniform("PaletteMix").set(settings.amount());
            program.safeGetUniform("NearFlashReduction").set(settings.flashReduction());
            program.safeGetUniform("EffectEnabled").set(settings.effect() ? 1 : 0);
            setColor(program, "DraftPrimary", settings.primary());
            setColor(program, "DraftAccent", settings.accent());
            program.apply();
            try {
                RenderSystem.disableBlend();
                drawQuad();
            } finally {
                program.clear();
            }
            // 回写颜色时恢复调用方裁剪区域，原世界深度始终保留。
            state.restoreScissor();
            blit(output, main, new Area(0, 0, area.width(), area.height()), area, GL11.GL_COLOR_BUFFER_BIT);
        }
        return true;
    }

    private void ensureTargets(Area area, boolean stencil) {
        if (scene != null && scene.width == area.width() && scene.height == area.height()
                && scene.isStencilEnabled() == stencil && output != null) return;
        destroyTargets();
        scene = new TextureTarget(area.width(), area.height(), true, Minecraft.ON_OSX);
        if (stencil) scene.enableStencil();
        output = new TextureTarget(area.width(), area.height(), false, Minecraft.ON_OSX);
    }

    private void paintScene() {
        scene.bindWrite(true);
        RenderSystem.depthMask(true);
        int width = scene.width;
        int height = scene.height;
        clear(0x26334D, 1);
        // 色块提供易辨的折射背景，中心立柱提供单独的近景深度。
        paintRect(0, 0, width, height * 3 / 5, 0x39546A, 0.83);
        paintRect(0, height / 4, width, height / 10, 0x97B8BF, 0.82);
        paintRect(width / 5, height / 5, width / 12, height * 3 / 5, 0xCF8E4A, 0.80);
        paintRect(width * 2 / 3, height / 5, width / 12, height * 3 / 5, 0xA0C2D0, 0.80);
        paintRect(width * 46 / 100, 0, width * 8 / 100, height * 9 / 10, 0x687481, 0.31);
        RenderSystem.disableScissor();
    }

    private static void paintRect(int x, int y, int width, int height, int color, double depth) {
        RenderSystem.enableScissor(x, y, width, height);
        clear(color, depth);
    }

    private static void clear(int rgb, double depth) {
        RenderSystem.clearColor(channel(rgb, 16), channel(rgb, 8), channel(rgb, 0), 1);
        RenderSystem.clearDepth(depth);
        RenderSystem.clear(GL11.GL_COLOR_BUFFER_BIT | GL11.GL_DEPTH_BUFFER_BIT, Minecraft.ON_OSX);
    }

    private void drawQuad() {
        quad.begin(VertexFormat.Mode.QUADS, DefaultVertexFormat.POSITION_TEX);
        quad.vertex(-1, -1, 0).uv(0, 0).endVertex();
        quad.vertex(1, -1, 0).uv(1, 0).endVertex();
        quad.vertex(1, 1, 0).uv(1, 1).endVertex();
        quad.vertex(-1, 1, 0).uv(0, 1).endVertex();
        BufferUploader.draw(quad.end());
    }

    private static void blit(RenderTarget from, RenderTarget to, Area source, Area destination, int mask) {
        GlStateManager._glBindFramebuffer(GL30.GL_READ_FRAMEBUFFER, from.frameBufferId);
        GlStateManager._glBindFramebuffer(GL30.GL_DRAW_FRAMEBUFFER, to.frameBufferId);
        GlStateManager._glBlitFrameBuffer(source.x(), source.y(), source.x() + source.width(), source.y() + source.height(),
                destination.x(), destination.y(), destination.x() + destination.width(), destination.y() + destination.height(),
                mask, GL11.GL_NEAREST);
    }

    private static void setColor(ShaderInstance program, String uniform, int rgb) {
        program.safeGetUniform(uniform).set(channel(rgb, 16), channel(rgb, 8), channel(rgb, 0));
    }

    private static float channel(int rgb, int shift) {
        return ((rgb >> shift) & 255) / 255f;
    }

    Buffers buffers() {
        return scene == null || output == null ? null : new Buffers(scene.frameBufferId, scene.getColorTextureId(),
                scene.getDepthTextureId(), output.frameBufferId, output.getColorTextureId(), scene.width, scene.height);
    }

    @Override
    public void close() {
        if (scene == null && output == null) return;
        try (DrawState state = new DrawState()) {
            GlStateManager._activeTexture(GL13.GL_TEXTURE0);
            destroyTargets();
        }
    }

    private void destroyTargets() {
        if (scene != null) {
            scene.destroyBuffers();
            scene = null;
        }
        if (output != null) {
            output.destroyBuffers();
            output = null;
        }
    }

    // 顶点已经是裁剪空间坐标，合成无需改 Minecraft 的投影、颜色或 shader texture slots。
    private static final class DrawState implements AutoCloseable {
        private final int read = GL11.glGetInteger(GL30.GL_READ_FRAMEBUFFER_BINDING);
        private final int draw = GL11.glGetInteger(GL30.GL_DRAW_FRAMEBUFFER_BINDING);
        private final int activeTexture = GlStateManager._getActiveTexture();
        private final int program = GL11.glGetInteger(GL20.GL_CURRENT_PROGRAM);
        private final boolean depthTest = GL11.glIsEnabled(GL11.GL_DEPTH_TEST);
        private final boolean depthMask = GL11.glGetBoolean(GL11.GL_DEPTH_WRITEMASK);
        private final boolean cull = GL11.glIsEnabled(GL11.GL_CULL_FACE);
        private final boolean blend = GL11.glIsEnabled(GL11.GL_BLEND);
        private final boolean scissorTest = GL11.glIsEnabled(GL11.GL_SCISSOR_TEST);
        private final int[] viewport = new int[4];
        private final int[] scissor = new int[4];
        private final float[] clearColor = new float[4];
        private final double clearDepth = GL11.glGetDouble(GL11.GL_DEPTH_CLEAR_VALUE);
        private final boolean[] colorMask = new boolean[4];
        private final int texture0;
        private final int texture1;

        private DrawState() {
            GL11.glGetIntegerv(GL11.GL_VIEWPORT, viewport);
            GL11.glGetIntegerv(GL11.GL_SCISSOR_BOX, scissor);
            GL11.glGetFloatv(GL11.GL_COLOR_CLEAR_VALUE, clearColor);
            try (var stack = org.lwjgl.system.MemoryStack.stackPush()) {
                var mask = stack.malloc(4);
                GL11.glGetBooleanv(GL11.GL_COLOR_WRITEMASK, mask);
                for (int i = 0; i < colorMask.length; i++) colorMask[i] = mask.get(i) != 0;
            }
            GlStateManager._activeTexture(GL13.GL_TEXTURE0);
            texture0 = GL11.glGetInteger(GL11.GL_TEXTURE_BINDING_2D);
            GlStateManager._activeTexture(GL13.GL_TEXTURE1);
            texture1 = GL11.glGetInteger(GL11.GL_TEXTURE_BINDING_2D);
            GlStateManager._activeTexture(activeTexture);
        }

        private void restoreScissor() {
            if (scissorTest) RenderSystem.enableScissor(scissor[0], scissor[1], scissor[2], scissor[3]);
            else RenderSystem.disableScissor();
        }

        @Override
        public void close() {
            GlStateManager._glBindFramebuffer(GL30.GL_READ_FRAMEBUFFER, read);
            GlStateManager._glBindFramebuffer(GL30.GL_DRAW_FRAMEBUFFER, draw);
            RenderSystem.viewport(viewport[0], viewport[1], viewport[2], viewport[3]);
            restoreScissor();
            if (depthTest) RenderSystem.enableDepthTest(); else RenderSystem.disableDepthTest();
            RenderSystem.depthMask(depthMask);
            if (cull) RenderSystem.enableCull(); else RenderSystem.disableCull();
            if (blend) RenderSystem.enableBlend(); else RenderSystem.disableBlend();
            RenderSystem.colorMask(colorMask[0], colorMask[1], colorMask[2], colorMask[3]);
            RenderSystem.clearColor(clearColor[0], clearColor[1], clearColor[2], clearColor[3]);
            RenderSystem.clearDepth(clearDepth);
            GlStateManager._activeTexture(GL13.GL_TEXTURE0);
            GlStateManager._bindTexture(texture0);
            GlStateManager._activeTexture(GL13.GL_TEXTURE1);
            GlStateManager._bindTexture(texture1);
            GlStateManager._activeTexture(activeTexture);
            ProgramManager.glUseProgram(program);
        }
    }
}