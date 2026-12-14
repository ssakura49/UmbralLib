package example.umbralib;

import com.mojang.blaze3d.pipeline.TextureTarget;
import com.mojang.blaze3d.systems.RenderSystem;
import com.mojang.blaze3d.vertex.BufferBuilder;
import com.mojang.blaze3d.vertex.BufferUploader;
import com.mojang.blaze3d.vertex.DefaultVertexFormat;
import com.mojang.blaze3d.vertex.VertexFormat;
import com.mojang.logging.LogUtils;
import com.ssakuracotero.umbralib.api.client.post.AfterWorldOverlay;
import net.minecraft.client.Minecraft;
import net.minecraft.client.Screenshot;
import net.minecraft.client.renderer.GameRenderer;
import net.minecraftforge.api.distmarker.Dist;
import net.minecraftforge.client.event.ClientPlayerNetworkEvent;
import net.minecraftforge.client.event.RenderGuiEvent;
import net.minecraftforge.event.TickEvent;
import net.minecraftforge.eventbus.api.SubscribeEvent;
import net.minecraftforge.fml.common.Mod;
import org.joml.Matrix4f;
import org.lwjgl.glfw.GLFW;
import org.lwjgl.opengl.GL11;
import org.lwjgl.opengl.GL30;

import java.lang.reflect.Field;
import java.util.Arrays;
import java.util.concurrent.CompletableFuture;

@Mod.EventBusSubscriber(modid = "ulibprojectionprobe", value = Dist.CLIENT)
public final class QuietOverlayProbe {
    private static final AfterWorldOverlay.Layer LAYER = new AfterWorldOverlay.Layer();
    private static final BufferBuilder QUADS = new BufferBuilder(512);
    private static int frame;
    private static int phase;
    private static int stateChecks;
    private static CompletableFuture<Void> reload;

    @SubscribeEvent
    public static void render(RenderGuiEvent.Pre event) {
        Minecraft mc = Minecraft.getInstance();
        if (!ProjectionProbe.LIFECYCLE || mc.player == null || mc.screen != null || mc.getOverlay() != null
                || !LAYER.available() || phase > 3) return;
        RenderState before = RenderState.capture();
        LAYER.render(new AfterWorldOverlay.Context(new Matrix4f(), new Matrix4f(), 1, 1, 1), buffers -> draw());
        RenderState after = RenderState.capture();
        if (!before.equals(after)) {
            throw new IllegalStateException("Overlay changed caller state: " + before + " -> " + after);
        }
        stateChecks++;
        if (phase == 0 && ++frame == 45) {
            verifyTarget(mc, "before", 960, 540);
            phase = 1;
        } else if (phase == 2 && mc.getMainRenderTarget().width == 800 && mc.getMainRenderTarget().height == 450) {
            verifyTarget(mc, "resized", 800, 450);
            phase = 3;
        } else if (phase == 3 && reload != null && reload.isDone()) {
            reload.join();
            verifyTarget(mc, "reloaded", 800, 450);
            phase = 4;
        }
    }

    @SubscribeEvent
    public static void tick(TickEvent.ClientTickEvent event) {
        if (!ProjectionProbe.LIFECYCLE || event.phase != TickEvent.Phase.END) return;
        Minecraft mc = Minecraft.getInstance();
        if (phase == 1) {
            GLFW.glfwSetWindowSize(mc.getWindow().getWindow(), 800, 450);
            phase = 2;
        } else if (phase == 3 && reload == null) {
            reload = mc.reloadResourcePacks();
        } else if (phase == 4) {
            phase = 5;
            // 走游戏的正常退出路径，由登出回调关闭叠加缓冲。
            mc.stop();
        }
    }

    @SubscribeEvent
    public static void logout(ClientPlayerNetworkEvent.LoggingOut event) {
        if (!ProjectionProbe.LIFECYCLE || target() == null) return;
        TextureTarget target = target();
        int framebuffer = target.frameBufferId;
        int color = target.getColorTextureId();
        int depth = target.getDepthTextureId();
        if (!GL30.glIsFramebuffer(framebuffer) || !GL11.glIsTexture(color) || !GL11.glIsTexture(depth)) {
            throw new IllegalStateException("Overlay resources are missing before close");
        }
        LAYER.close();
        if (target() != null || GL30.glIsFramebuffer(framebuffer) || GL11.glIsTexture(color) || GL11.glIsTexture(depth)) {
            throw new IllegalStateException("Overlay resources remain after close");
        }
        LogUtils.getLogger().info("ULIB_OVERLAY logout framebuffer/color/depth deleted");
        LogUtils.getLogger().info("ULIB_DONE overlay lifecycle stateChecks={}", stateChecks);
    }

    private static void verifyTarget(Minecraft mc, String stage, int width, int height) {
        TextureTarget target = target();
        if (target == null || target.width != width || target.height != height
                || mc.getMainRenderTarget().width != width || mc.getMainRenderTarget().height != height) {
            throw new IllegalStateException("Main and overlay target sizes differ");
        }
        Screenshot.grab(mc.gameDirectory, "overlay-" + stage + ".png", mc.getMainRenderTarget(),
                result -> LogUtils.getLogger().info("ULIB_OVERLAY {} {}x{} {}", stage, width, height, result.getString()));
    }

    private static TextureTarget target() {
        try {
            Field field = AfterWorldOverlay.Layer.class.getDeclaredField("target");
            field.setAccessible(true);
            return (TextureTarget) field.get(LAYER);
        } catch (ReflectiveOperationException e) {
            throw new IllegalStateException(e);
        }
    }

    // 只对账此示例调用中有明确恢复义务的状态。
    private record RenderState(int readFramebuffer, int drawFramebuffer, int shaderTexture,
                               boolean depthTest, boolean depthWrite, boolean scissor, String viewport) {
        static RenderState capture() {
            int[] viewport = new int[4];
            GL11.glGetIntegerv(GL11.GL_VIEWPORT, viewport);
            return new RenderState(GL11.glGetInteger(GL30.GL_READ_FRAMEBUFFER_BINDING),
                    GL11.glGetInteger(GL30.GL_DRAW_FRAMEBUFFER_BINDING), RenderSystem.getShaderTexture(0),
                    GL11.glIsEnabled(GL11.GL_DEPTH_TEST), GL11.glGetBoolean(GL11.GL_DEPTH_WRITEMASK),
                    GL11.glIsEnabled(GL11.GL_SCISSOR_TEST), Arrays.toString(viewport));
        }
    }

    private static void draw() {
        RenderSystem.enableDepthTest();
        RenderSystem.depthMask(true);
        RenderSystem.depthFunc(GL11.GL_LEQUAL);
        RenderSystem.disableCull();
        RenderSystem.disableBlend();
        RenderSystem.setShaderColor(1, 1, 1, 1);
        RenderSystem.setShader(GameRenderer::getPositionColorShader);
        QUADS.begin(VertexFormat.Mode.QUADS, DefaultVertexFormat.POSITION_COLOR);
        // 先提交近红面，再提交远蓝面。只有私有深度实际生效时，中心才能保持红色。
        quad(0.18f, 0.18f, 0.0f, 1, 0.1f, 0.1f);
        quad(0.58f, 0.38f, 0.5f, 0.1f, 0.35f, 1);
        BufferUploader.drawWithShader(QUADS.end());
    }

    private static void quad(float x, float y, float z, float r, float g, float b) {
        QUADS.vertex(-x, -y, z).color(r, g, b, 1).endVertex();
        QUADS.vertex(x, -y, z).color(r, g, b, 1).endVertex();
        QUADS.vertex(x, y, z).color(r, g, b, 1).endVertex();
        QUADS.vertex(-x, y, z).color(r, g, b, 1).endVertex();
    }
}
