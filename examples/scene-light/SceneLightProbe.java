package example.umbralib.scenelight;

import com.mojang.blaze3d.pipeline.RenderTarget;
import com.mojang.blaze3d.platform.GlStateManager;
import com.mojang.blaze3d.platform.TextureUtil;
import com.mojang.blaze3d.systems.RenderSystem;
import com.mojang.blaze3d.vertex.BufferBuilder;
import com.mojang.blaze3d.vertex.BufferUploader;
import com.mojang.blaze3d.vertex.DefaultVertexFormat;
import com.mojang.blaze3d.vertex.VertexFormat;
import com.mojang.logging.LogUtils;
import com.ssakuracotero.umbralib.api.client.ClientShaderCompatibility;
import com.ssakuracotero.umbralib.api.client.VisualLibrary;
import com.ssakuracotero.umbralib.api.client.render.PostComposite;
import com.ssakuracotero.umbralib.api.client.render.PostCompositeLayer;
import net.minecraft.client.Minecraft;
import net.minecraft.client.Screenshot;
import net.minecraft.client.multiplayer.ClientLevel;
import net.minecraft.client.renderer.ShaderInstance;
import net.minecraft.core.BlockPos;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.world.level.LightLayer;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.phys.Vec3;
import net.minecraftforge.client.event.ClientPlayerNetworkEvent;
import net.minecraftforge.client.event.RegisterShadersEvent;
import net.minecraftforge.client.event.RenderGuiEvent;
import net.minecraftforge.client.event.RenderLevelStageEvent;
import net.minecraftforge.common.MinecraftForge;
import net.minecraftforge.eventbus.api.EventPriority;
import org.joml.Matrix4f;
import org.lwjgl.BufferUtils;
import org.lwjgl.opengl.GL11;
import org.lwjgl.opengl.GL30;

import java.io.IOException;
import java.util.Comparator;
import java.util.List;

public final class SceneLightProbe {
    private static final BlockPos WALL = new BlockPos(0, 201, 9);
    private static final BlockPos POOL = new BlockPos(5, 200, 12);
    private static final BlockPos FLOOR = new BlockPos(0, 199, 5);
    private static final BlockPos GRID_CORNER = new BlockPos(-16, 188, 0);
    private static final int GRID_SIZE = 32;
    private static final SceneTargets TARGETS = new SceneTargets();
    private static final BufferBuilder QUADS = new BufferBuilder(1024);
    private static final Light FRONT_POINT = Light.point(new Vec3(0.5, 201.3, 7.6), 5.7f, 1.6f, .62f, .18f);
    private static final Light BACK_POINT = Light.point(new Vec3(0.5, 201.3, 10.9), 5.7f, 1.6f, .62f, .18f);
    private static final Light FRONT_LINE = new Light(new Vec3(-7.2, 200.9, 7.25), new Vec3(8.2, 200.9, 7.25),
            4.8f, .24f, 1.20f, 1.68f);
    private static final Light BACK_LINE = new Light(new Vec3(-7.2, 200.9, 10.85), new Vec3(8.2, 200.9, 10.85),
            4.8f, .24f, 1.20f, 1.68f);
    private static final Light EMPTY = Light.point(Vec3.ZERO, 0, 0, 0, 0);
    private static ShaderInstance lighting;
    private static ShaderInstance marker;
    private static ClientLevel gridLevel;
    private static int grid;
    private static String mode;
    private static Frame frame;
    private static int serial;
    private static int opaquePasses;
    private static int terrainPasses;
    private static int behindPasses;
    private static int frontPasses;
    private static int lightPasses;
    private static int twoLightPasses;

    private SceneLightProbe() { }

    public static void install(String probeMode) {
        if (!probeMode.startsWith("scene")) return;
        mode = probeMode;
        MinecraftForge.EVENT_BUS.addListener(EventPriority.LOW, SceneLightProbe::world);
        MinecraftForge.EVENT_BUS.addListener(EventPriority.LOWEST, SceneLightProbe::screenshot);
        MinecraftForge.EVENT_BUS.addListener(SceneLightProbe::logout);
        PostComposite.register(id("scene_light"), new PostCompositeLayer() {
            @Override
            public void render(PostCompositeLayer.Frame context) {
                lateShaderPack(context);
            }
        });
    }

    public static void registerShaders(RegisterShadersEvent event) throws IOException {
        var provider = event.getResourceProvider();
        event.registerShader(new ShaderInstance(provider, id("scene_lighting"), DefaultVertexFormat.POSITION),
                shader -> lighting = shader);
        event.registerShader(new ShaderInstance(provider, id("scene_marker"), DefaultVertexFormat.POSITION_TEX),
                shader -> marker = shader);
    }

    private static ResourceLocation id(String path) {
        return new ResourceLocation("ulibprojectionprobe", path);
    }

    private static void world(RenderLevelStageEvent event) {
        if (PostComposite.deferred() || !ClientShaderCompatibility.allowsCustomPrograms()
                || !active() || !ready(Minecraft.getInstance())) return;
        var stage = event.getStage();
        Minecraft mc = Minecraft.getInstance();
        RenderTarget main = mc.getMainRenderTarget();
        if (stage == RenderLevelStageEvent.Stage.AFTER_BLOCK_ENTITIES) {
            var clip = new Matrix4f(event.getProjectionMatrix()).mul(event.getPoseStack().last().pose());
            Vec3 camera = event.getCamera().getPosition();
            try (var ignored = new SceneTargets.State()) {
                frame = new Frame(serial, mc.level, main, camera, clip, TARGETS.copyOpaqueDepth(main));
                opaquePasses++;
                // 原版水与玻璃在此之后自行覆盖受光的不透明表面。
                applyLight(frame);
            }
        }
        if (!markerPhase() || !current(mc)) return;
        if (stage == RenderLevelStageEvent.Stage.AFTER_TRANSLUCENT_BLOCKS) {
            RenderTarget translucent = event.getLevelRenderer().getTranslucentTarget();
            boolean split = usable(translucent, main) && usable(event.getLevelRenderer().getParticlesTarget(), main);
            try (var ignored = new SceneTargets.State()) {
                frame.terrain = TARGETS.copyTerrainDepth(split ? translucent : main);
                frame.split = split;
                terrainPasses++;
            }
        } else if (stage == RenderLevelStageEvent.Stage.AFTER_PARTICLES && frame.split && frame.terrain != 0) {
            // 粒子目标独立且已拷贝不透明深度。只为进入排序的片段写此目标的深度。
            drawMarker(frame, event.getLevelRenderer().getParticlesTarget(), 1);
            behindPasses++;
        } else if (stage == RenderLevelStageEvent.Stage.AFTER_LEVEL) {
            drawMarker(frame, main, frame.split ? 2 : 0);
            frontPasses++;
            frame = null;
        }
    }

    private static void lateShaderPack(PostCompositeLayer.Frame context) {
        Minecraft mc = Minecraft.getInstance();
        if (!active() || !ready(mc) || context.level() != mc.level
                || VisualLibrary.settings().forceVanillaRendering()) return;
        RenderTarget main = mc.getMainRenderTarget();
        Matrix4f clip = new Matrix4f(context.projection()).mul(context.poseStack().last().pose());
        Frame late;
        try (var ignored = new SceneTargets.State()) {
            // 光影管线到这时才承诺主目标可读。深度仅代表它公开的最近表面。
            late = new Frame(serial, mc.level, main, context.camera().getPosition(), clip,
                    TARGETS.copyOpaqueDepth(main));
            opaquePasses++;
            applyLight(late);
        }
        if (markerPhase()) {
            drawMarker(late, main, 0);
            frontPasses++;
        }
    }

    private static boolean usable(RenderTarget candidate, RenderTarget main) {
        return candidate != null && candidate.getDepthTextureId() > 0
                && candidate.width == main.width && candidate.height == main.height;
    }

    private static boolean current(Minecraft mc) {
        return frame != null && frame.serial == serial && frame.level == mc.level
                && frame.main == mc.getMainRenderTarget();
    }

    private static void applyLight(Frame target) {
        List<Light> lights = switch ((serial - 60) / 20) {
            case 0 -> List.of(FRONT_POINT);
            case 1 -> List.of(BACK_POINT);
            case 2 -> List.of(FRONT_LINE);
            case 3 -> List.of(BACK_LINE);
            case 5 -> List.of(FRONT_POINT, FRONT_LINE);
            default -> List.of();
        };
        if (lights.isEmpty()) return;
        prepareGrid(target.level);
        // 按相机到整段光源的最近距离预算。固定两个槽共用一次全屏写回。
        var selected = lights.stream().sorted(Comparator.comparingDouble(light -> -light.priority(target.camera)))
                .limit(2).toList();
        int colorCopy = TARGETS.copyColor(target.main);
        target.main.bindWrite(true);
        lighting.setSampler("ColorCopy", colorCopy);
        lighting.setSampler("ReceiverDepth", target.opaque);
        lighting.setSampler("Occluders", grid);
        lighting.safeGetUniform("InverseClip").set(new Matrix4f(target.clip).invert());
        var corner = Vec3.atLowerCornerOf(GRID_CORNER).subtract(target.camera);
        position(lighting, "GridCorner", corner);
        for (int i = 0; i < 2; i++) {
            Light light = i < selected.size() ? selected.get(i) : EMPTY;
            var start = light.start.subtract(target.camera);
            lighting.safeGetUniform("StartRadius" + i).set((float) start.x, (float) start.y,
                    (float) start.z, light.radius);
            position(lighting, "End" + i, light.end.subtract(target.camera));
            lighting.safeGetUniform("Tint" + i).set(light.red, light.green, light.blue);
        }
        lighting.apply();
        try {
            RenderSystem.disableDepthTest();
            RenderSystem.depthMask(false);
            RenderSystem.disableCull();
            RenderSystem.disableBlend();
            QUADS.begin(VertexFormat.Mode.QUADS, DefaultVertexFormat.POSITION);
            QUADS.vertex(-1, -1, 0).endVertex();
            QUADS.vertex(1, -1, 0).endVertex();
            QUADS.vertex(1, 1, 0).endVertex();
            QUADS.vertex(-1, 1, 0).endVertex();
            BufferUploader.draw(QUADS.end());
            lightPasses++;
            if (selected.size() == 2) twoLightPasses++;
        } finally {
            lighting.clear();
        }
    }

    private static void position(ShaderInstance shader, String uniform, Vec3 point) {
        shader.safeGetUniform(uniform).set((float) point.x, (float) point.y, (float) point.z);
    }

    private static void drawMarker(Frame target, RenderTarget output, int layer) {
        try (var ignored = new SceneTargets.State()) {
            output.bindWrite(true);
            marker.setSampler("OpaqueDepth", target.opaque);
            marker.setSampler("TerrainDepth", target.terrain != 0 ? target.terrain : target.opaque);
            marker.safeGetUniform("Clip").set(target.clip);
            marker.safeGetUniform("Layer").set(layer);
            marker.apply();
            try {
                RenderSystem.disableCull();
                RenderSystem.enableBlend();
                RenderSystem.blendFuncSeparate(GL11.GL_SRC_ALPHA, GL11.GL_ONE_MINUS_SRC_ALPHA,
                        GL11.GL_ONE, GL11.GL_ONE_MINUS_SRC_ALPHA);
                if (layer == 1) {
                    RenderSystem.enableDepthTest();
                    RenderSystem.depthFunc(GL11.GL_LEQUAL);
                    RenderSystem.depthMask(true);
                } else {
                    RenderSystem.disableDepthTest();
                    RenderSystem.depthMask(false);
                }
                // 斜面从水面下升到水面上，横穿石墙、干地与水池。
                QUADS.begin(VertexFormat.Mode.QUADS, DefaultVertexFormat.POSITION_TEX);
                vertex(target.camera, -7.0, 200.20, 10.0, 0, 0);
                vertex(target.camera, 8.5, 200.20, 10.0, 1, 0);
                vertex(target.camera, 8.5, 201.85, 14.0, 1, 1);
                vertex(target.camera, -7.0, 201.85, 14.0, 0, 1);
                BufferUploader.draw(QUADS.end());
            } finally {
                marker.clear();
            }
        }
    }

    private static void vertex(Vec3 camera, double x, double y, double z, float u, float v) {
        QUADS.vertex(x - camera.x, y - camera.y, z - camera.z).uv(u, v).endVertex();
    }

    private static void prepareGrid(ClientLevel level) {
        if (grid != 0 && gridLevel == level) return;
        if (grid != 0) TextureUtil.releaseTextureId(grid);
        var occupancy = BufferUtils.createByteBuffer(GRID_SIZE * GRID_SIZE * GRID_SIZE);
        var block = new BlockPos.MutableBlockPos();
        for (int y = 0; y < GRID_SIZE; y++) {
            for (int z = 0; z < GRID_SIZE; z++) {
                for (int x = 0; x < GRID_SIZE; x++) {
                    block.set(GRID_CORNER.getX() + x, GRID_CORNER.getY() + y, GRID_CORNER.getZ() + z);
                    occupancy.put((byte) (level.getBlockState(block).isSolidRender(level, block) ? 255 : 0));
                }
            }
        }
        occupancy.flip();
        grid = TextureUtil.generateTextureId();
        gridLevel = level;
        GlStateManager._bindTexture(grid);
        GL11.glTexParameteri(GL11.GL_TEXTURE_2D, GL11.GL_TEXTURE_MIN_FILTER, GL11.GL_NEAREST);
        GL11.glTexParameteri(GL11.GL_TEXTURE_2D, GL11.GL_TEXTURE_MAG_FILTER, GL11.GL_NEAREST);
        GL11.glTexImage2D(GL11.GL_TEXTURE_2D, 0, GL30.GL_R8, GRID_SIZE * GRID_SIZE, GRID_SIZE, 0,
                GL11.GL_RED, GL11.GL_UNSIGNED_BYTE, occupancy);
    }

    private static boolean active() {
        return serial >= 60 && serial < 180 && lighting != null && marker != null;
    }

    private static boolean markerPhase() {
        return serial >= 140 && serial < 160;
    }

    private static boolean ready(Minecraft mc) {
        ClientLevel level = mc.level;
        return level != null && mc.player != null && mc.screen == null && mc.getOverlay() == null
                && level.getBlockState(WALL).is(Blocks.STONE) && level.getBlockState(POOL).is(Blocks.WATER)
                && level.getBlockState(FLOOR).is(Blocks.SMOOTH_STONE);
    }

    private static void screenshot(RenderGuiEvent.Pre event) {
        Minecraft mc = Minecraft.getInstance();
        if (!ready(mc)) return;
        frame = null;
        serial++;
        String image = switch (serial) {
            case 55 -> "baseline";
            case 75 -> "point-front";
            case 95 -> "point-back";
            case 115 -> "line";
            case 135 -> "line-behind";
            case 155 -> "translucent";
            case 175 -> "combined";
            default -> null;
        };
        if (image != null) {
            Screenshot.grab(mc.gameDirectory, image + ".png", mc.getMainRenderTarget(),
                    result -> LogUtils.getLogger().info("ULIB_SCREENSHOT {}", result.getString()));
        }
        if (serial != 185) return;
        int blockLight = mc.level.getBrightness(LightLayer.BLOCK, WALL.north());
        if (opaquePasses == 0 || lightPasses == 0 || twoLightPasses == 0 || frontPasses == 0 || blockLight != 0
                || (mode.equals("scene-fabulous") && behindPasses == 0)) {
            throw new IllegalStateException("场景深度、双光源、透明绘制或方块光照检查失败");
        }
        LogUtils.getLogger().info("ULIB_DONE scene mode={} deferred={} opaque={} terrain={} behind={} front={} lights={} blockLight={} combined={}",
                mode, PostComposite.deferred(), opaquePasses, terrainPasses, behindPasses, frontPasses, lightPasses,
                blockLight, twoLightPasses);
        mc.stop();
    }

    private static void logout(ClientPlayerNetworkEvent.LoggingOut event) {
        frame = null;
        serial = 0;
        TARGETS.close();
        if (grid != 0) TextureUtil.releaseTextureId(grid);
        grid = 0;
        gridLevel = null;
    }

    private static final class Frame {
        private final int serial;
        private final ClientLevel level;
        private final RenderTarget main;
        private final Vec3 camera;
        private final Matrix4f clip;
        private final int opaque;
        private int terrain;
        private boolean split;

        private Frame(int serial, ClientLevel level, RenderTarget main, Vec3 camera, Matrix4f clip, int opaque) {
            this.serial = serial;
            this.level = level;
            this.main = main;
            this.camera = camera;
            this.clip = clip;
            this.opaque = opaque;
        }
    }

    private record Light(Vec3 start, Vec3 end, float radius, float red, float green, float blue) {
        private static Light point(Vec3 position, float radius, float red, float green, float blue) {
            return new Light(position, position, radius, red, green, blue);
        }

        private double priority(Vec3 camera) {
            Vec3 axis = end.subtract(start);
            double along = Math.max(0.0, Math.min(1.0,
                    camera.subtract(start).dot(axis) / Math.max(axis.lengthSqr(), 0.0001)));
            double distanceSq = camera.distanceToSqr(start.add(axis.scale(along)));
            return Math.max(red, Math.max(green, blue)) * radius * radius / (radius * radius + distanceSq);
        }
    }
}
