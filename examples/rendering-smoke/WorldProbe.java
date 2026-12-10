package example.umbralib;

import com.mojang.blaze3d.vertex.BufferBuilder;
import com.mojang.logging.LogUtils;
import com.ssakuracotero.umbralib.api.client.geometry.EnergyGeometry;
import com.ssakuracotero.umbralib.api.client.render.PostComposite;
import com.ssakuracotero.umbralib.api.client.render.PostCompositeLayer;
import example.umbralib.light.SurfaceLightExample;
import example.umbralib.panel.ContinuousPalette;
import example.umbralib.panel.PalettePanelRenderer;
import net.minecraft.client.Minecraft;
import net.minecraft.client.Screenshot;
import net.minecraft.client.multiplayer.ClientLevel;
import net.minecraft.client.renderer.MultiBufferSource;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Direction;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.world.level.ClipContext;
import net.minecraft.world.level.LightLayer;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.phys.BlockHitResult;
import net.minecraft.world.phys.Vec3;
import net.minecraftforge.api.distmarker.Dist;
import net.minecraftforge.client.event.RenderGuiEvent;
import net.minecraftforge.client.event.RenderLevelStageEvent;
import net.minecraftforge.eventbus.api.EventPriority;
import net.minecraftforge.eventbus.api.SubscribeEvent;
import net.minecraftforge.fml.common.Mod;
import org.joml.Matrix4f;

import java.util.List;

@Mod.EventBusSubscriber(modid = "ulibprojectionprobe", value = Dist.CLIENT)
public final class WorldProbe {
    private static final BlockPos WALL = new BlockPos(0, 201, 9);
    private static final BlockPos TEST_BLOCK = new BlockPos(7, 203, 8);
    private static final BlockPos POOL = new BlockPos(5, 200, 12);
    private static final ContinuousPalette.Rgb CYAN = new ContinuousPalette.Rgb(.08f, .94f, 1);
    private static final ContinuousPalette.Rgb BLUE = new ContinuousPalette.Rgb(.18f, .34f, 1);
    private static final ContinuousPalette.Rgb WARM = new ContinuousPalette.Rgb(.95f, .73f, .32f);
    private static final ContinuousPalette.Rgb AMBER = new ContinuousPalette.Rgb(.6f, .21f, .04f);
    private static final ContinuousPalette PALETTE = new ContinuousPalette(CYAN, BLUE, WARM, AMBER);
    private static final MultiBufferSource.BufferSource BUFFER = MultiBufferSource.immediate(new BufferBuilder(8192));
    private static List<SurfaceLightExample.Patch> front;
    private static List<SurfaceLightExample.Patch> back;
    private static int frame;
    private static int drawFrame = -1;

    static void register() {
        PostComposite.register(new ResourceLocation("ulibprojectionprobe", "surface"),
                new PostCompositeLayer() {
                    @Override
                    public void render(Frame frame) {
                        draw(frame.poseStack().last().pose(), frame.camera().getPosition());
                    }
                });
    }

    @SubscribeEvent
    public static void world(RenderLevelStageEvent event) {
        if (ProjectionProbe.WORLD && !PostComposite.deferred()
                && event.getStage() == RenderLevelStageEvent.Stage.AFTER_PARTICLES) {
            draw(event.getPoseStack().last().pose(), event.getCamera().getPosition());
        }
    }

    private static void draw(Matrix4f pose, Vec3 camera) {
        if (frame < 61 || frame >= 120) return;
        if (drawFrame == frame) throw new IllegalStateException("同一帧重复绘制世界示例");
        drawFrame = frame;
        var renderType = EnergyGeometry.energyType();
        var vertices = BUFFER.getBuffer(renderType);
        if (frame < 100) {
            SurfaceLightExample.draw(vertices, pose, camera, frame < 80 ? front : back);
        } else {
            // 三份同一网格依次位于干地、墙后和水面上方。
            for (float x : new float[]{-3.7f, .5f, 4.7f}) {
                Matrix4f panel = new Matrix4f(pose)
                        .translate((float) (x - camera.x), (float) (201.85 - camera.y), (float) (12 - camera.z))
                        .scale(.43f).rotateY((float) Math.PI);
                PalettePanelRenderer.draw(vertices, panel, PALETTE, .8f, .05f, 0);
            }
        }
        BUFFER.endBatch(renderType);
    }

    @SubscribeEvent(priority = EventPriority.LOWEST)
    public static void capture(RenderGuiEvent.Pre event) {
        if (!ProjectionProbe.WORLD || !ProjectionProbe.sceneReady()) return;
        Minecraft mc = Minecraft.getInstance();
        ClientLevel level = mc.level;
        if (level == null || mc.player == null || mc.screen != null || mc.getOverlay() != null
                || !level.getBlockState(WALL).is(Blocks.STONE)
                || !level.getBlockState(TEST_BLOCK).is(Blocks.STONE)
                || !level.getBlockState(POOL).is(Blocks.WATER)) return;
        frame++;
        if (frame == 55) {
            prepare(level);
            grab(mc, "baseline");
        }
        if (frame == 75) grab(mc, "light-front");
        if (frame == 95) grab(mc, "light-back");
        if (frame == 115) grab(mc, "world-panel");
        if (frame == 129) {
            if (level.getBrightness(LightLayer.BLOCK, WALL.north()) != 0 || drawFrame != 119) {
                throw new IllegalStateException("实际方块光照变化或世界几何未提交");
            }
            LogUtils.getLogger().info("ULIB_DONE world deferred={}", PostComposite.deferred());
            mc.stop();
        }
    }

    private static void prepare(ClientLevel level) {
        for (Direction side : Direction.values()) {
            var hit = hit(level, TEST_BLOCK, side);
            var light = SurfaceLightExample.place(level, hit);
            Vec3 offset = Vec3.atLowerCornerOf(side.getNormal()).scale(.35);
            if (hit.getDirection() != side || !hit.getBlockPos().equals(TEST_BLOCK) || light == null
                    || light.origin().subtract(light.impact()).distanceTo(offset) > 1e-6) {
                throw new IllegalStateException("命中面外移失败 " + side + " " + hit);
            }
        }
        var near = SurfaceLightExample.place(level, hit(level, WALL, Direction.NORTH));
        var far = SurfaceLightExample.place(level, hit(level, WALL, Direction.SOUTH));
        if (near == null || far == null) throw new IllegalStateException("缺少墙面光源");
        Vec3 receivingFace = near.impact().add(0, .25, -.01);
        boolean lit = SurfaceLightExample.unobstructed(level, near.origin(), receivingFace);
        boolean leaks = SurfaceLightExample.unobstructed(level, far.origin(), receivingFace);
        int blockLight = level.getBrightness(LightLayer.BLOCK, WALL.north());
        if (!lit || leaks || blockLight != 0) throw new IllegalStateException("墙体遮挡或基础光照异常");
        front = SurfaceLightExample.sample(level, near);
        back = SurfaceLightExample.sample(level, far);
        if (front.isEmpty() || back.isEmpty()) throw new IllegalStateException("没有生成受光面");
        LogUtils.getLogger().info("ULIB_WORLD directions=6 front={} back={} blockLight={} patches={}/{}",
                lit, leaks, blockLight, front.size(), back.size());
    }

    private static BlockHitResult hit(ClientLevel level, BlockPos block, Direction side) {
        Vec3 point = Vec3.atCenterOf(block);
        Vec3 normal = Vec3.atLowerCornerOf(side.getNormal());
        return level.clip(new ClipContext(point.add(normal.scale(.8)), point,
                ClipContext.Block.COLLIDER, ClipContext.Fluid.NONE, null));
    }

    private static void grab(Minecraft mc, String name) {
        Screenshot.grab(mc.gameDirectory, name + ".png", mc.getMainRenderTarget(),
                result -> LogUtils.getLogger().info("ULIB_SCREENSHOT {}", result.getString()));
    }
}
