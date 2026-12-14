package example.umbralib.preview;

import com.mojang.blaze3d.pipeline.RenderTarget;
import com.mojang.blaze3d.platform.GlStateManager;
import com.mojang.logging.LogUtils;
import com.ssakuracotero.umbralib.api.client.ClientShaderCompatibility;
import example.umbralib.ProjectionProbe;
import net.minecraft.client.Minecraft;
import net.minecraft.client.Screenshot;
import net.minecraft.core.BlockPos;
import net.minecraft.world.level.block.Blocks;
import net.minecraftforge.client.event.ClientPlayerNetworkEvent;
import net.minecraftforge.client.event.RegisterShadersEvent;
import net.minecraftforge.client.event.RenderGuiEvent;
import net.minecraftforge.client.event.RenderLevelStageEvent;
import net.minecraftforge.common.MinecraftForge;
import org.joml.Vector4f;
import org.lwjgl.opengl.GL11;
import org.lwjgl.opengl.GL30;
import org.lwjgl.system.MemoryStack;

import java.io.IOException;

public final class LocalPreviewProbe {
    private static final LocalEffectPreview PREVIEW = new LocalEffectPreview();
    private static final LocalEffectPreview WORLD = new LocalEffectPreview();
    private static final BlockPos WALL = new BlockPos(0, 201, 12);
    private static final int DRAFT_MAIN = 0x2CE1A5;
    private static final int DRAFT_ACCENT = 0x5E39DA;
    private static int frame;
    private static int worldDraws;
    private static int worldDifferences;
    private static int lastWorldFrame;
    private static boolean expectsWorld;
    private static Pixel baseline;
    private static Pixel foreground;
    private static Pixel original;
    private static Pixel midpoint;
    private static Pixel unrestrictedFlash;

    private LocalPreviewProbe() {
    }

    public static void install(String mode) {
        if (!mode.startsWith("preview")) return;
        expectsWorld = !mode.endsWith("-bsl");
        MinecraftForge.EVENT_BUS.addListener(LocalPreviewProbe::drawWorld);
        MinecraftForge.EVENT_BUS.addListener(LocalPreviewProbe::capture);
        MinecraftForge.EVENT_BUS.addListener(LocalPreviewProbe::logout);
    }

    public static void registerShaders(RegisterShadersEvent event) throws IOException {
        LocalEffectPreview.registerShaders(event);
    }

    private static void drawWorld(RenderLevelStageEvent event) {
        if (event.getStage() != RenderLevelStageEvent.Stage.AFTER_LEVEL) return;
        int nextFrame = frame + 1;
        Minecraft mc = Minecraft.getInstance();
        if (!ready(mc) || nextFrame < 35 || nextFrame > 110 || lastWorldFrame == nextFrame) return;
        lastWorldFrame = nextFrame;
        RenderTarget main = mc.getMainRenderTarget();
        LocalEffectPreview.Area world = new LocalEffectPreview.Area((main.width - 400) / 2,
                (main.height - 186) / 2, 400, 186);
        // 相机前 8 格的平面位于近墙之后、三色远墙之前。进 GUI 前原版会清除场景深度。
        Vector4f clip = new Vector4f(0, 0, -8, 1).mul(event.getProjectionMatrix());
        float depth = (clip.z / clip.w + 1) * 0.5f;
        Pixel beforeWorld = Pixel.at(main, world, .82f, .52f);
        Pixel beforeWall = Pixel.at(main, world, .5f, .5f);
        LocalEffectPreview.Settings applied = settings(nextFrame);
        if (nextFrame >= 94) {
            float mix = Math.max(0, (108 - nextFrame) / 14.0f);
            applied = new LocalEffectPreview.Settings(DRAFT_MAIN, DRAFT_ACCENT, mix, 0, true);
        }
        if (WORLD.renderWorld(main, world, applied, depth)) worldDraws++;
        if (beforeWorld.difference(Pixel.at(main, world, .82f, .52f)) > 12) worldDifferences++;
        require(beforeWall.equals(Pixel.at(main, world, .5f, .5f)), "近墙被世界折射覆盖");
    }

    private static boolean ready(Minecraft client) {
        return ProjectionProbe.sceneReady() && client.level != null && client.screen == null
                && client.getOverlay() == null && client.level.getBlockState(WALL).is(Blocks.ORANGE_CONCRETE)
                && client.getMainRenderTarget().width >= 900 && client.getMainRenderTarget().height >= 450;
    }

    private static void capture(RenderGuiEvent.Pre event) {
        Minecraft mc = Minecraft.getInstance();
        if (!ready(mc)) return;
        RenderTarget main = mc.getMainRenderTarget();
        LocalEffectPreview.Area panel = new LocalEffectPreview.Area(24, 24, frame == 89 ? 160 : 228, 154);
        require(ClientShaderCompatibility.allowsCustomPrograms() == expectsWorld, "光影状态不符合夹具配置");

        frame++;
        LocalEffectPreview.Settings settings = settings(frame);
        if (frame == 94) {
            var buffers = PREVIEW.buffers();
            require(buffers != null, "关闭前没有私有缓冲");
            PREVIEW.close();
            require(PREVIEW.buffers() == null && !GL30.glIsFramebuffer(buffers.sceneFramebuffer())
                    && !GL30.glIsFramebuffer(buffers.outputFramebuffer())
                    && !GL11.glIsTexture(buffers.sceneColor()) && !GL11.glIsTexture(buffers.sceneDepth())
                    && !GL11.glIsTexture(buffers.outputColor()), "关闭后仍有私有 framebuffer 或纹理");
        }
        if (frame < 94 || frame >= 101) {
            require(PREVIEW.renderPreview(main, panel, settings), "私有预览无法绘制");
            if (frame == 90 || frame == 91) {
                var buffers = PREVIEW.buffers();
                require(buffers.width() == panel.width() && buffers.height() == panel.height(), "私有缓冲未随局部尺寸重建");
            }
        }
        Pixel fill = Pixel.at(main, panel, .67f, .56f);
        Pixel center = Pixel.at(main, panel, .50f, .50f);

        if (frame >= 35 && frame < 94) require(center.equals(foreground), "预览前景未被深度遮住");
        switch (frame) {
            case 30 -> {
                baseline = fill;
                foreground = center;
                screenshot(mc, "baseline");
            }
            case 35 -> {
                original = fill;
                require(original.difference(baseline) > 24, "原色折射输出与原场景相同");
                screenshot(mc, "original");
            }
            case 49 -> {
                midpoint = fill;
                screenshot(mc, "mid");
            }
            case 64 -> {
                require(midpoint.difference(original) > 10 && midpoint.difference(fill) > 10
                        && original.difference(fill) > midpoint.difference(fill), "连续配色的中间帧无效");
                screenshot(mc, "draft");
            }
            case 72 -> {
                require(fill.total() < baseline.total() - 25, "黑色草稿未吸收背景");
                screenshot(mc, "black");
            }
            case 79 -> {
                unrestrictedFlash = fill;
                screenshot(mc, "near");
            }
            case 86 -> {
                require(unrestrictedFlash.total() > fill.total() + 14, "近端保护未降低白闪");
                screenshot(mc, "protected");
            }
            case 98 -> screenshot(mc, "closed");
            case 104 -> {
                require(fill.equals(original) && center.equals(foreground), "重开沿用了草稿或旧深度");
                screenshot(mc, "reopened");
            }
            case 114 -> {
                require(expectsWorld ? worldDraws == 76 && worldDifferences > 25
                        : worldDraws == 0 && worldDifferences == 0, "世界合成或光影降级不符合预期");
                LogUtils.getLogger().info("ULIB_DONE preview worldDraws={} worldDifferences={} mode={}",
                        worldDraws, worldDifferences, ClientShaderCompatibility.state());
                mc.stop();
            }
            default -> { }
        }
    }

    private static LocalEffectPreview.Settings settings(int frame) {
        boolean effect = frame >= 35;
        float progress = Math.min(1, Math.max(0, (frame - 35) / 29.0f));
        if (frame >= 101) progress = 0;
        boolean black = frame >= 70 && frame < 76;
        float flashReduction = black || frame >= 84 && frame < 94 ? 1 : 0;
        return new LocalEffectPreview.Settings(black ? 0 : DRAFT_MAIN, black ? 0 : DRAFT_ACCENT,
                progress, flashReduction, effect);
    }

    private static void screenshot(Minecraft mc, String shot) {
        Screenshot.grab(mc.gameDirectory, "preview-" + shot + ".png", mc.getMainRenderTarget(),
                result -> LogUtils.getLogger().info("ULIB_PREVIEW {} {}", shot, result.getString()));
    }

    private static void logout(ClientPlayerNetworkEvent.LoggingOut event) {
        PREVIEW.close();
        WORLD.close();
    }

    private static void require(boolean passed, String detail) {
        if (!passed) throw new IllegalStateException(detail);
    }

    private record Pixel(int red, int green, int blue) {
        int total() {
            return red + green + blue;
        }

        int difference(Pixel other) {
            return Math.abs(red - other.red) + Math.abs(green - other.green) + Math.abs(blue - other.blue);
        }

        static Pixel at(RenderTarget target, LocalEffectPreview.Area area, float x, float y) {
            int previousRead = GL11.glGetInteger(GL30.GL_READ_FRAMEBUFFER_BINDING);
            try (MemoryStack stack = MemoryStack.stackPush()) {
                var rgba = stack.malloc(4);
                GlStateManager._glBindFramebuffer(GL30.GL_READ_FRAMEBUFFER, target.frameBufferId);
                GL11.glReadPixels(area.x() + (int) (x * area.width()), area.y() + (int) (y * area.height()),
                        1, 1, GL11.GL_RGBA, GL11.GL_UNSIGNED_BYTE, rgba);
                return new Pixel(Byte.toUnsignedInt(rgba.get(0)), Byte.toUnsignedInt(rgba.get(1)),
                        Byte.toUnsignedInt(rgba.get(2)));
            } finally {
                GlStateManager._glBindFramebuffer(GL30.GL_READ_FRAMEBUFFER, previousRead);
            }
        }
    }
}