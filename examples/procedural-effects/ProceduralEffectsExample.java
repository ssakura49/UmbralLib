package example.umbralib;

import com.mojang.blaze3d.vertex.BufferBuilder;
import com.mojang.logging.LogUtils;
import com.ssakuracotero.umbralib.api.client.geometry.EnergyGeometry;
import com.ssakuracotero.umbralib.api.client.render.PostComposite;
import com.ssakuracotero.umbralib.api.client.render.PostCompositeLayer;
import example.umbralib.effects.ProjectedBoundsChecks;
import net.minecraft.client.Minecraft;
import net.minecraft.client.Screenshot;
import net.minecraft.client.renderer.MultiBufferSource;
import net.minecraft.core.BlockPos;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.phys.Vec3;
import net.minecraftforge.client.event.RegisterShadersEvent;
import net.minecraftforge.client.event.RenderGuiEvent;
import net.minecraftforge.client.event.RenderLevelStageEvent;
import net.minecraftforge.common.MinecraftForge;
import net.minecraftforge.eventbus.api.EventPriority;
import org.joml.Matrix4f;

import java.util.List;

import static example.umbralib.AnalyticEffectMaterial.Basis;
import static example.umbralib.AnalyticEffectMaterial.Kind;
import static example.umbralib.AnalyticEffectMaterial.Shape;

/** 独立的程序化特效展台，由渲染 smoke 启动器运行。 */
public final class ProceduralEffectsExample {
    private static final MultiBufferSource.BufferSource BUFFERS = MultiBufferSource.immediate(new BufferBuilder(8192));
    private static final BlockPos WALL = new BlockPos(0, 201, 9);
    private static final Vec3 SHIELD = new Vec3(-3.35, 202.65, 8.2);
    private static final Vec3 SHIELD_RADII = new Vec3(1.10, .91, .26);
    private static final Basis UPRIGHT = Basis.along(new Vec3(0, 0, -1));
    private static final int FIRST_DRAW = 61;
    private static final int LAST_DRAW = 108;
    private static boolean forceMesh;
    private static boolean fieldLabRays;
    private static int frame;
    private static int drawFrame = -1;
    private static int analyticFrames;
    private static int meshFrames;
    private static int compositeFrames;

    private ProceduralEffectsExample() { }

    public static void install(String mode) {
        forceMesh = mode.contains("fallback");
        fieldLabRays = mode.startsWith("effects-rays");
        ProjectedBoundsChecks.main(new String[0]);
        var events = MinecraftForge.EVENT_BUS;
        events.addListener(ProceduralEffectsExample::world);
        events.addListener(EventPriority.LOWEST, ProceduralEffectsExample::capture);
        PostComposite.register(new ResourceLocation("ulibprojectionprobe", "procedural_effects"),
                new PostCompositeLayer() {
                    @Override
                    public void render(Frame frame) {
                        draw(frame.poseStack().last().pose(), frame.projection(), frame.camera().getPosition(), true);
                    }
                });
    }

    public static void registerShaders(RegisterShadersEvent event) {
        AnalyticEffectMaterial.register(event);
    }

    private static void world(RenderLevelStageEvent event) {
        if (event.getStage() == RenderLevelStageEvent.Stage.AFTER_PARTICLES && !PostComposite.deferred()) {
            draw(event.getPoseStack().last().pose(), event.getProjectionMatrix(), event.getCamera().getPosition(), false);
        }
    }

    private static void draw(Matrix4f pose, Matrix4f projection, Vec3 camera, boolean composite) {
        if (frame < FIRST_DRAW || frame > LAST_DRAW) return;
        if (drawFrame == frame) throw new IllegalStateException("程序化特效同帧重复绘制");
        if (fieldLabRays) {
            FieldLabRays.draw(BUFFERS.getBuffer(EnergyGeometry.energyType()), pose, camera, frame);
            BUFFERS.endBatch(EnergyGeometry.energyType());
            drawFrame = frame;
            meshFrames++;
            if (composite) compositeFrames++;
            return;
        }
        List<Shape> shapes = scene(frame);
        boolean analytic = !forceMesh && AnalyticEffectMaterial.available();
        if (analytic) {
            Matrix4f clip = new Matrix4f(projection).mul(pose);
            Matrix4f inverse = new Matrix4f(clip).invert();
            for (Shape shape : shapes) AnalyticEffectMaterial.draw(BUFFERS, clip, inverse, camera, shape);
            analyticFrames++;
        } else {
            var mesh = BUFFERS.getBuffer(EnergyGeometry.energyType());
            for (Shape shape : shapes) EffectMeshes.shape(mesh, pose, camera, shape);
            meshFrames++;
        }
        var blade = BUFFERS.getBuffer(EnergyGeometry.energyType());
        EffectMeshes.crescent(blade, pose, camera, new Vec3(2.60, 202.43, 7.40));
        BUFFERS.endBatch(EnergyGeometry.energyType());
        drawFrame = frame;
        if (composite) compositeFrames++;
    }

    private static List<Shape> scene(int frame) {
        float age = (frame - FIRST_DRAW) / (float) (LAST_DRAW - FIRST_DRAW);
        float phase = age * 10;
        // 过半后把同一片曲面转到侧视角，近、远面和撞闪仍在原三维坐标系。
        Vec3 normal = (frame >= 91 ? new Vec3(.87, .07, -.49) : new Vec3(.14, .04, -.99)).normalize();
        Basis shieldBasis = Basis.along(normal);
        Vec3 contact = shieldBasis.apply(.22, .23, .26 * Math.sqrt(
                1 - Math.pow(.22 / SHIELD_RADII.x, 2) - Math.pow(.23 / SHIELD_RADII.y, 2)));
        Vec3 surfaceNormal = shieldBasis.apply(.22 / Math.pow(SHIELD_RADII.x, 2),
                .23 / Math.pow(SHIELD_RADII.y, 2), contact.dot(normal) / Math.pow(SHIELD_RADII.z, 2)).normalize();
        float flash = .42f + .48f * (float) Math.exp(-2.5 * age);
        double radius = .46 + 1.22 * (1 - Math.pow(1 - age, 2));
        float shockOpacity = 1.0f - .65f * age;
        double columnEnd = 202.30 + 1.78 * (1 - age);

        return List.of(
                new Shape(Kind.FILM, new Vec3(.48, 201.5, 11.1), UPRIGHT, new Vec3(.53, .50, .36),
                        0xFF2DAB, 1, phase),
                // 此椭球跨过石墙的近表面 z=9。只有自己的近面贡献颜色。
                new Shape(Kind.FILM, new Vec3(1.63, 202.77, 9.03), UPRIGHT, new Vec3(.43, .37, .43),
                        0xEC9D45, .78f, phase),
                cylinder(new Vec3(-4.32, 200.54, 7.1), new Vec3(-.50, 200.84, 10.65),
                        .23, 0x36D7FF, .96f, phase),
                cylinder(new Vec3(-5.30, columnEnd, 8.75), new Vec3(-5.30, 200.13, 8.75),
                        .32, 0x5AFA9A, .95f, phase),
                new Shape(Kind.SHOCK, new Vec3(3.75, 200.79, 8.5), UPRIGHT, new Vec3(radius, radius, radius),
                        0xFF6835, shockOpacity, phase),
                new Shape(Kind.FILM, SHIELD, shieldBasis, SHIELD_RADII, 0x36B4F2, .91f, phase),
                new Shape(Kind.IMPACT, SHIELD.add(contact).add(surfaceNormal.scale(.19)), Basis.along(surfaceNormal),
                        new Vec3(.16, .16, .42), 0xF286DD, flash, phase));
    }

    private static Shape cylinder(Vec3 start, Vec3 end, double radius, int rgb, float strength, float phase) {
        Vec3 delta = end.subtract(start);
        return new Shape(Kind.CYLINDER, start.lerp(end, .5), Basis.along(delta.normalize()),
                new Vec3(radius, radius, delta.length() / 2), rgb, strength, phase);
    }

    private static void capture(RenderGuiEvent.Pre event) {
        if (!ProjectionProbe.sceneReady()) return;
        Minecraft client = Minecraft.getInstance();
        if (client.level == null || client.screen != null || client.getOverlay() != null
                || !client.level.getBlockState(WALL).is(Blocks.STONE)) return;
        frame++;
        if (frame == 55) screenshot(client, "baseline");
        if (fieldLabRays) {
            captureRays(client);
            return;
        }
        if (frame == 77) screenshot(client, "effects");
        if (frame == 100) screenshot(client, "effects-edge");
        if (frame == LAST_DRAW + 3) {
            int expected = LAST_DRAW - FIRST_DRAW + 1;
            if (drawFrame != LAST_DRAW || analyticFrames + meshFrames != expected
                    || compositeFrames != (PostComposite.deferred() ? expected : 0)
                    || analyticFrames != (forceMesh ? 0 : expected)) {
                throw new IllegalStateException("程序化特效的帧数或通路不符合探针设置，analytic="
                        + analyticFrames + " fallback=" + meshFrames + " composite=" + compositeFrames);
            }
            LogUtils.getLogger().info("ULIB_DONE effects analytical={} fallback={} composite={}",
                    analyticFrames, meshFrames, compositeFrames);
            client.stop();
        }
    }

    private static void captureRays(Minecraft client) {
        if (frame == 66) screenshot(client, "aim");
        if (frame == 74) screenshot(client, "burst");
        if (frame == 81) screenshot(client, "outgoing");
        if (frame == LAST_DRAW + 3) {
            screenshot(client, "cleared");
            int expected = LAST_DRAW - FIRST_DRAW + 1;
            if (drawFrame != LAST_DRAW || meshFrames != expected
                    || compositeFrames != (PostComposite.deferred() ? expected : 0)) {
                throw new IllegalStateException("射线探针的帧数或通路不符合设置");
            }
            LogUtils.getLogger().info("ULIB_DONE effects-rays geometry={} composite={}", meshFrames, compositeFrames);
            client.stop();
        }
    }

    private static void screenshot(Minecraft client, String name) {
        Screenshot.grab(client.gameDirectory, name + ".png", client.getMainRenderTarget(),
                result -> LogUtils.getLogger().info("ULIB_SCREENSHOT {}", result.getString()));
    }
}
