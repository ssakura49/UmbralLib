package example.umbralib.scenelight;

import com.mojang.blaze3d.pipeline.RenderTarget;
import com.mojang.blaze3d.pipeline.TextureTarget;
import com.mojang.blaze3d.platform.GlStateManager;
import com.mojang.blaze3d.systems.RenderSystem;
import net.minecraft.client.Minecraft;
import org.lwjgl.opengl.GL11;
import org.lwjgl.opengl.GL13;
import org.lwjgl.opengl.GL14;
import org.lwjgl.opengl.GL20;
import org.lwjgl.opengl.GL30;

final class SceneTargets {
    private TextureTarget opaque;
    private TextureTarget terrain;
    private TextureTarget color;

    int copyOpaqueDepth(RenderTarget source) {
        opaque = prepare(opaque, source, true);
        blit(source, opaque, GL11.GL_DEPTH_BUFFER_BIT);
        return opaque.getDepthTextureId();
    }

    int copyTerrainDepth(RenderTarget source) {
        terrain = prepare(terrain, source, true);
        blit(source, terrain, GL11.GL_DEPTH_BUFFER_BIT);
        return terrain.getDepthTextureId();
    }

    int copyColor(RenderTarget source) {
        color = prepare(color, source, false);
        blit(source, color, GL11.GL_COLOR_BUFFER_BIT);
        return color.getColorTextureId();
    }

    void close() {
        if (opaque != null) opaque.destroyBuffers();
        if (terrain != null) terrain.destroyBuffers();
        if (color != null) color.destroyBuffers();
        opaque = null;
        terrain = null;
        color = null;
    }

    private static TextureTarget prepare(TextureTarget target, RenderTarget source, boolean depth) {
        boolean stencil = depth && source.isStencilEnabled();
        if (target != null && target.width == source.width && target.height == source.height
                && target.isStencilEnabled() == stencil) return target;
        if (target != null) target.destroyBuffers();
        TextureTarget created = new TextureTarget(source.width, source.height, depth, Minecraft.ON_OSX);
        if (stencil) created.enableStencil();
        return created;
    }

    private static void blit(RenderTarget source, RenderTarget destination, int mask) {
        GlStateManager._glBindFramebuffer(GL30.GL_READ_FRAMEBUFFER, source.frameBufferId);
        GlStateManager._glBindFramebuffer(GL30.GL_DRAW_FRAMEBUFFER, destination.frameBufferId);
        GlStateManager._glBlitFrameBuffer(0, 0, source.width, source.height,
                0, 0, destination.width, destination.height, mask, GL11.GL_NEAREST);
    }

    // 只有示例自身采样的三个纹理槽会被改动，退出时恢复实际 GL 绑定。
    static final class State implements AutoCloseable {
        private final int read = GL11.glGetInteger(GL30.GL_READ_FRAMEBUFFER_BINDING);
        private final int draw = GL11.glGetInteger(GL30.GL_DRAW_FRAMEBUFFER_BINDING);
        private final int program = GL11.glGetInteger(GL20.GL_CURRENT_PROGRAM);
        private final int active = GlStateManager._getActiveTexture();
        private final int[] viewport = new int[4];
        private final int[] textures = new int[3];
        private final int depthFunction = GL11.glGetInteger(GL11.GL_DEPTH_FUNC);
        private final boolean depthWrite = GL11.glGetBoolean(GL11.GL_DEPTH_WRITEMASK);
        private final boolean depthTest = GL11.glIsEnabled(GL11.GL_DEPTH_TEST);
        private final boolean cull = GL11.glIsEnabled(GL11.GL_CULL_FACE);
        private final boolean blend = GL11.glIsEnabled(GL11.GL_BLEND);
        private final int srcRgb = GL11.glGetInteger(GL14.GL_BLEND_SRC_RGB);
        private final int dstRgb = GL11.glGetInteger(GL14.GL_BLEND_DST_RGB);
        private final int srcAlpha = GL11.glGetInteger(GL14.GL_BLEND_SRC_ALPHA);
        private final int dstAlpha = GL11.glGetInteger(GL14.GL_BLEND_DST_ALPHA);

        State() {
            GL11.glGetIntegerv(GL11.GL_VIEWPORT, viewport);
            for (int i = 0; i < textures.length; i++) {
                GlStateManager._activeTexture(GL13.GL_TEXTURE0 + i);
                textures[i] = GL11.glGetInteger(GL11.GL_TEXTURE_BINDING_2D);
            }
            GlStateManager._activeTexture(GL13.GL_TEXTURE0);
        }

        @Override
        public void close() {
            GlStateManager._glUseProgram(program);
            RenderSystem.depthFunc(depthFunction);
            RenderSystem.depthMask(depthWrite);
            if (depthTest) RenderSystem.enableDepthTest(); else RenderSystem.disableDepthTest();
            if (cull) RenderSystem.enableCull(); else RenderSystem.disableCull();
            if (blend) RenderSystem.enableBlend(); else RenderSystem.disableBlend();
            RenderSystem.blendFuncSeparate(srcRgb, dstRgb, srcAlpha, dstAlpha);
            for (int i = 0; i < textures.length; i++) {
                GlStateManager._activeTexture(GL13.GL_TEXTURE0 + i);
                GlStateManager._bindTexture(textures[i]);
            }
            GlStateManager._activeTexture(active);
            RenderSystem.viewport(viewport[0], viewport[1], viewport[2], viewport[3]);
            GlStateManager._glBindFramebuffer(GL30.GL_READ_FRAMEBUFFER, read);
            GlStateManager._glBindFramebuffer(GL30.GL_DRAW_FRAMEBUFFER, draw);
        }
    }
}
