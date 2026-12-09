package com.ssakuracotero.umbralib.internal.client;

import com.mojang.blaze3d.systems.RenderSystem;
import com.mojang.blaze3d.vertex.PoseStack;
import com.mojang.math.Axis;
import com.mojang.logging.LogUtils;
import com.ssakuracotero.umbralib.Umbralib;
import com.ssakuracotero.umbralib.api.client.ClientShaderCompatibility;
import com.ssakuracotero.umbralib.api.client.VisualLibrary;
import com.ssakuracotero.umbralib.api.client.render.PostCompositeLayer;
import com.ssakuracotero.umbralib.api.compat.ShaderCompatibility;
import net.minecraft.client.Minecraft;
import net.minecraft.resources.ResourceLocation;
import net.minecraftforge.api.distmarker.Dist;
import net.minecraftforge.client.event.RenderLevelStageEvent;
import net.minecraftforge.eventbus.api.SubscribeEvent;
import net.minecraftforge.fml.common.Mod;
import org.joml.Matrix4f;
import org.slf4j.Logger;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/** Calls post-composite layers at AFTER_LEVEL. Internal: not API. */
@Mod.EventBusSubscriber(modid = Umbralib.MODID, value = Dist.CLIENT, bus = Mod.EventBusSubscriber.Bus.FORGE)
public final class PostCompositeDispatcher {
    private static final Logger LOGGER = LogUtils.getLogger();
    private static final Map<ResourceLocation, PostCompositeLayer> LAYERS = new LinkedHashMap<>();
    private static final Set<String> REPORTED = ConcurrentHashMap.newKeySet();
    private static volatile List<PostCompositeLayer> layers = List.of();
    private static int scopeDepth;

    private PostCompositeDispatcher() { }

    public static synchronized void register(ResourceLocation id, PostCompositeLayer layer) {
        Objects.requireNonNull(id, "id");
        Objects.requireNonNull(layer, "layer");
        PostCompositeLayer previous = LAYERS.put(id, layer);
        if (previous != null && previous != layer) {
            LOGGER.warn("Post-composite layer {} replaced: {} -> {}", id,
                    previous.getClass().getName(), layer.getClass().getName());
        }
        layers = List.copyOf(LAYERS.values());
    }

    public static boolean deferred() {
        return ClientShaderCompatibility.state() == ShaderCompatibility.State.ACTIVE;
    }

    public static boolean inScope() {
        return scopeDepth > 0;
    }

    /** Custom programs are allowed in scope unless vanilla rendering is forced. */
    public static boolean customProgramsInScope() {
        return scopeDepth > 0 && !VisualLibrary.settings().forceVanillaRendering();
    }

    /** SurfaceLayers uses this only for GUI or draws that have no world queue to defer to. */
    static void compositedSurface(Runnable draw) {
        boolean active = deferred();
        if (active) scopeDepth++;
        try { draw.run(); }
        finally { if (active) scopeDepth--; }
    }

    public static void atFarPlane(Runnable draw) {
        var projection = new Matrix4f(RenderSystem.getProjectionMatrix());
        var sorting = RenderSystem.getVertexSorting();
        var far = new Matrix4f(projection)
                .m02(projection.m03()).m12(projection.m13())
                .m22(projection.m23()).m32(projection.m33());
        try {
            RenderSystem.setProjectionMatrix(far, sorting);
            draw.run();
        } finally {
            RenderSystem.setProjectionMatrix(projection, sorting);
        }
    }

    @SubscribeEvent
    public static void onRenderLevel(RenderLevelStageEvent event) {
        if (event.getStage() != RenderLevelStageEvent.Stage.AFTER_LEVEL) return;
        List<PostCompositeLayer> current = layers;
        if (current.isEmpty() || !deferred()) return;
        var level = Minecraft.getInstance().level;
        if (level == null) return;
        // Forge passes AFTER_LEVEL the bobbing stack, which is already folded into the projection. The camera
        // rotation lives on GameRenderer's level pose stack, so rebuild it the same way: pitch, then yaw + 180.
        var camera = event.getCamera();
        var view = new PoseStack();
        view.mulPose(Axis.XP.rotationDegrees(camera.getXRot()));
        view.mulPose(Axis.YP.rotationDegrees(camera.getYRot() + 180));
        var frame = new PostCompositeLayer.Frame(level, camera, view, event.getProjectionMatrix(), event.getPartialTick());
        var projection = new Matrix4f(RenderSystem.getProjectionMatrix());
        var sorting = RenderSystem.getVertexSorting();
        float fogStart = RenderSystem.getShaderFogStart();
        float fogEnd = RenderSystem.getShaderFogEnd();
        for (PostCompositeLayer layer : current) {
            scopeDepth++;
            try {
                layer.render(frame);
            } catch (RuntimeException failure) {
                String name = layer.getClass().getName();
                if (REPORTED.add(name)) {
                    LOGGER.error("Post-composite layer {} failed; skipped for this frame "
                            + "(further failures are not logged)", name, failure);
                }
            } finally {
                scopeDepth--;
                RenderSystem.setProjectionMatrix(projection, sorting);
                RenderSystem.setShaderFogStart(fogStart);
                RenderSystem.setShaderFogEnd(fogEnd);
            }
        }
    }
}
