package com.ssakuracotero.umbralib.api.client.render;

import com.ssakuracotero.umbralib.internal.client.PostCompositeDispatcher;
import net.minecraft.resources.ResourceLocation;

/**
 * Public entry point for drawing custom visuals after a shader pack's final composite.
 *
 * <p>With a shader pack active, custom programs are normally blocked because they would bypass the pack's
 * G-buffers. Forge's {@code RenderLevelStageEvent.Stage.AFTER_LEVEL} runs after Oculus 1.8.0 has finished its
 * composite and final passes, with Minecraft's main target bound and its depth texture holding the scene depth.
 * Layers registered here are drawn at that point with their own programs instead of a vanilla fallback.
 *
 * <p><b>Client only.</b> Call {@link #register} from client mod construction or {@code FMLClientSetupEvent}.
 * Registering an id again replaces its layer and logs a warning. A layer that throws is logged once per stage and
 * skipped for that frame; other layers still draw.
 *
 * <p>Placement and programs are separate. Layers are drawn after the composite whenever a shader pack is active.
 * Inside that call, custom programs are allowed unless {@code forceVanillaRendering} is set; then
 * {@link VisualRenderTypes#material} returns its vanilla emissive type and the layer stays visible. With an unknown
 * shader state nothing is deferred, and layers draw in their usual stage on the vanilla path.
 */
public final class PostComposite {
    private PostComposite() { }

    public static void register(ResourceLocation id, PostCompositeLayer layer) {
        PostCompositeDispatcher.register(id, layer);
    }

    /**
     * {@code true} while a shader pack is active. Registered layers are then drawn after the composite, so their
     * usual render stage should not draw them as well.
     */
    public static boolean deferred() {
        return PostCompositeDispatcher.deferred();
    }

    /** {@code true} only inside {@link PostCompositeLayer#render}. */
    public static boolean inScope() {
        return PostCompositeDispatcher.inScope();
    }

    /**
     * Runs {@code draw} with clip-space Z pinned to W, so geometry sits on the far plane and LEQUAL depth testing
     * fills only pixels the scene left empty. Restores the projection matrix afterwards. Call on the render thread.
     */
    public static void atFarPlane(Runnable draw) {
        PostCompositeDispatcher.atFarPlane(draw);
    }
}
