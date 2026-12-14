package example.umbralib;

import com.mojang.logging.LogUtils;
import com.ssakuracotero.umbralib.api.client.ClientShaderCompatibility;
import com.ssakuracotero.umbralib.api.client.render.ClientVisualShaders;
import com.ssakuracotero.umbralib.api.client.render.PostComposite;
import com.ssakuracotero.umbralib.api.client.render.PostCompositeLayer;
import com.ssakuracotero.umbralib.api.client.render.StructureProjectionRenderer;
import example.umbralib.panel.FragmentPaletteMaterial;
import example.umbralib.preview.LocalPreviewProbe;
import example.umbralib.scenelight.SceneLightProbe;
import net.minecraft.client.Minecraft;
import net.minecraft.client.Screenshot;
import net.minecraft.client.gui.screens.TitleScreen;
import net.minecraft.core.BlockPos;
import net.minecraft.resources.ResourceLocation;
import net.minecraft.sounds.SoundSource;
import net.minecraft.world.Difficulty;
import net.minecraft.world.level.GameRules;
import net.minecraft.world.level.GameType;
import net.minecraft.world.level.LevelSettings;
import net.minecraft.world.level.WorldDataConfiguration;
import net.minecraft.world.level.block.Blocks;
import net.minecraft.world.level.levelgen.WorldOptions;
import net.minecraft.world.level.levelgen.presets.WorldPresets;
import net.minecraftforge.api.distmarker.Dist;
import net.minecraftforge.client.event.RegisterShadersEvent;
import net.minecraftforge.client.event.RenderGuiEvent;
import net.minecraftforge.client.event.RenderLevelStageEvent;
import net.minecraftforge.event.TickEvent;
import net.minecraftforge.eventbus.api.EventPriority;
import net.minecraftforge.eventbus.api.SubscribeEvent;
import net.minecraftforge.fml.common.Mod;
import net.minecraftforge.fml.event.lifecycle.FMLClientSetupEvent;
import org.lwjgl.glfw.GLFW;

import java.io.IOException;
import java.util.List;

@Mod("ulibprojectionprobe")
public final class ProjectionProbe {
    // 三格投影与相机同高，中间一格由近处石墙完全遮住。
    private static final List<StructureProjectionRenderer.Cell> CELLS = List.of(cell(-4), cell(0), cell(4));
    private static final StructureProjectionRenderer.Style STYLE =
            new StructureProjectionRenderer.Style(0xFFFF38FF, 0xFFFF38FF, 0xFFFF38FF);
    static final String MODE = System.getProperty("ulib.probe.mode", "");
    static final boolean LIFECYCLE = MODE.startsWith("lifecycle");
    static final boolean TRACE = MODE.startsWith("trace");
    static final boolean PANEL = MODE.startsWith("panel");
    static final boolean WORLD = MODE.startsWith("world");
    private static final boolean SCENE = MODE.startsWith("scene");
    private static final boolean PREVIEW = MODE.startsWith("preview");
    private static final boolean EFFECTS = MODE.startsWith("effects");
    private static final boolean PROJECTION = !(WORLD || SCENE || PREVIEW || EFFECTS || PANEL || LIFECYCLE || TRACE);
    private static volatile boolean sceneReady;
    private static int frameNumber;
    private static int lastDrawFrame = -1;
    private static int ordinaryFrames;
    private static int compositeFrames;
    private static boolean customProgramInComposite;

    private static StructureProjectionRenderer.Cell cell(int x) {
        return new StructureProjectionRenderer.Cell(new BlockPos(x, 201, 10),
                Blocks.WHITE_CONCRETE.defaultBlockState(), false);
    }

    @Mod.EventBusSubscriber(modid = "ulibprojectionprobe", value = Dist.CLIENT, bus = Mod.EventBusSubscriber.Bus.MOD)
    public static final class Setup {
        @SubscribeEvent
        public static void setup(FMLClientSetupEvent event) {
            if (WORLD) {
                event.enqueueWork(WorldProbe::register);
                return;
            }
            if (SCENE) event.enqueueWork(() -> SceneLightProbe.install(MODE));
            if (PREVIEW) event.enqueueWork(() -> LocalPreviewProbe.install(MODE));
            if (EFFECTS) event.enqueueWork(() -> ProceduralEffectsExample.install(MODE));
            if (!PROJECTION) return;
            event.enqueueWork(() -> PostComposite.register(new ResourceLocation("ulibprojectionprobe", "world"),
                    new PostCompositeLayer() {
                        @Override
                        public void render(Frame frame) {
                            if (!drawProjection()) return;
                            recordDraw();
                            compositeFrames++;
                            customProgramInComposite |= ClientVisualShaders.available(ClientVisualShaders.ENERGY);
                            StructureProjectionRenderer.render(new StructureProjectionRenderer.Context(
                                    frame.poseStack(), frame.camera().getPosition(), null, CELLS, STYLE));
                        }
                    }));
        }

        @SubscribeEvent
        public static void registerShaders(RegisterShadersEvent event) throws IOException {
            if (PANEL) FragmentPaletteMaterial.register(event);
            if (SCENE) SceneLightProbe.registerShaders(event);
            if (PREVIEW) LocalPreviewProbe.registerShaders(event);
            if (EFFECTS) ProceduralEffectsExample.registerShaders(event);
        }
    }

    @Mod.EventBusSubscriber(modid = "ulibprojectionprobe", value = Dist.CLIENT)
    public static final class Events {
        private static boolean opened;
        private static boolean setupQueued;
        private static int startupTicks;
        private static int clearWallFrame;

        @SubscribeEvent
        public static void tick(TickEvent.ClientTickEvent event) {
            if (event.phase != TickEvent.Phase.END || setupQueued) return;
            Minecraft client = Minecraft.getInstance();
            if (!opened && ++startupTicks % 100 == 1) {
                LogUtils.getLogger().info("ULIB_START screen={} overlay={}", client.screen, client.getOverlay());
            }
            if (!opened && client.getOverlay() == null && client.screen instanceof TitleScreen) {
                opened = true;
                var settings = new LevelSettings("Projection", GameType.CREATIVE, false, Difficulty.PEACEFUL,
                        true, new GameRules(), WorldDataConfiguration.DEFAULT);
                client.createWorldOpenFlows().createFreshLevel("Projection", settings, new WorldOptions(42, false, false),
                        WorldPresets::createNormalWorldDimensions);
                return;
            }
            if (client.level == null || client.player == null || client.getSingleplayerServer() == null
                    || client.screen != null) return;
            var server = client.getSingleplayerServer();
            setupQueued = true;
            int visible = GLFW.glfwGetWindowAttrib(client.getWindow().getWindow(), GLFW.GLFW_VISIBLE);
            float master = client.options.getSoundSourceVolume(SoundSource.MASTER);
            LogUtils.getLogger().info("ULIB_QUIET GLFW_VISIBLE={} master={}", visible, master);
            if (visible != 0 || master != 0) throw new IllegalStateException("Expected a hidden and muted client");
            server.execute(() -> {
                var source = server.createCommandSourceStack().withSuppressedOutput();
                for (String command : List.of("gamerule doDaylightCycle false", "gamerule doWeatherCycle false",
                        "gamerule doMobSpawning false", "weather clear", "time set noon", "gamemode spectator @a",
                        "tp @a 0.5 199.88 0.5 0 0", "fill -8 199 1 8 199 13 minecraft:smooth_stone",
                        "fill -1 200 6 1 203 6 minecraft:stone")) {
                    server.getCommands().performPrefixedCommand(source, command);
                }
                if (WORLD || SCENE || EFFECTS) {
                    for (String command : List.of("time set midnight", "tp @a 0.5 199.88 0.5 0 6",
                            "fill -9 199 1 10 199 16 minecraft:smooth_stone",
                            "fill -1 200 6 1 203 6 minecraft:air",
                            "fill -2 200 9 2 203 9 minecraft:stone",
                            "fill 3 200 9 8 200 15 minecraft:water",
                            "setblock 7 203 8 minecraft:stone")) {
                        server.getCommands().performPrefixedCommand(source, command);
                    }
                }
                if (PREVIEW) {
                    for (String command : List.of("fill -10 200 12 -4 204 12 minecraft:cyan_concrete",
                            "fill -3 200 12 3 204 12 minecraft:orange_concrete",
                            "fill 4 200 12 10 204 12 minecraft:blue_concrete")) {
                        server.getCommands().performPrefixedCommand(source, command);
                    }
                }
                sceneReady = true;
            });
        }

        @SubscribeEvent
        public static void world(RenderLevelStageEvent event) {
            if (event.getStage() != RenderLevelStageEvent.Stage.AFTER_PARTICLES
                    || PostComposite.deferred() || !drawProjection()) return;
            recordDraw();
            ordinaryFrames++;
            StructureProjectionRenderer.render(new StructureProjectionRenderer.Context(
                    event.getPoseStack(), event.getCamera().getPosition(), event.getFrustum(), CELLS, STYLE));
        }

        @SubscribeEvent(priority = EventPriority.LOWEST)
        public static void capture(RenderGuiEvent.Pre event) {
            if (!PROJECTION || !sceneReady) return;
            Minecraft client = Minecraft.getInstance();
            if (client.level == null) return;
            boolean wall = client.level.getBlockState(new BlockPos(0, 201, 6)).is(Blocks.STONE);
            if (frameNumber < 90 && !wall) return;
            frameNumber++;
            if (frameNumber == 60 || frameNumber == 85) {
                String name = frameNumber == 60 ? "baseline.png" : "projection.png";
                Screenshot.grab(client.gameDirectory, name, client.getMainRenderTarget(),
                        result -> LogUtils.getLogger().info("ULIB_SCREENSHOT {}", result.getString()));
            }
            if (frameNumber == 90) {
                var server = client.getSingleplayerServer();
                server.execute(() -> server.getCommands().performPrefixedCommand(
                        server.createCommandSourceStack().withSuppressedOutput(), "fill -1 200 6 1 203 6 minecraft:air"));
            }
            if (frameNumber >= 90 && !wall && clearWallFrame == 0) clearWallFrame = frameNumber;
            if (clearWallFrame > 0 && frameNumber == clearWallFrame + 50) {
                Screenshot.grab(client.gameDirectory, "open.png", client.getMainRenderTarget(),
                        result -> LogUtils.getLogger().info("ULIB_SCREENSHOT {}", result.getString()));
            }
            if (clearWallFrame > 0 && frameNumber == clearWallFrame + 60) {
                LogUtils.getLogger().info(
                        "ULIB_DONE state={} deferred={} ordinary={} composite={} customInside={} camera={}",
                        ClientShaderCompatibility.state(), PostComposite.deferred(), ordinaryFrames, compositeFrames,
                        customProgramInComposite, client.gameRenderer.getMainCamera().getPosition());
                client.stop();
            }
        }
    }

    private static void recordDraw() {
        if (lastDrawFrame == frameNumber) {
            throw new IllegalStateException("Projection was drawn twice in the same frame");
        }
        lastDrawFrame = frameNumber;
    }
    private static boolean drawProjection() {
        return PROJECTION && sceneReady && frameNumber >= 70;
    }

    public static boolean sceneReady() {
        return sceneReady;
    }
}
