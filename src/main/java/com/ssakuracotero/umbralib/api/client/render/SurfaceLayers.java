package com.ssakuracotero.umbralib.api.client.render;

import com.mojang.blaze3d.vertex.VertexConsumer;
import com.ssakuracotero.umbralib.internal.client.SurfaceLayerDispatcher;
import net.minecraft.client.renderer.MultiBufferSource;
import net.minecraft.resources.ResourceLocation;

import java.util.function.Consumer;

/** Material overlays for baked and animated meshes. Coordinates must already include the caller's pose. */
public final class SurfaceLayers {
    private SurfaceLayers() { }

    /**
     * Captures NEW_ENTITY quads. World draws with active shader packs replay after composition using the exact
     * captured projection/model-view. GUI draws are immediate. Base buffers flush before an immediate overlay.
     * Caller must submit complete quads, not retain the consumer, and leave base depth/foil rendering intact.
     */
    public static void draw(ResourceLocation material, ResourceLocation texture, MultiBufferSource base,
                            boolean gui, Consumer<VertexConsumer> geometry) {
        draw(material, texture, base, gui, false, geometry);
    }

    /** Set viewOffset for geometry whose base uses vanilla armor view-offset layering. */
    public static void draw(ResourceLocation material, ResourceLocation texture, MultiBufferSource base,
                            boolean gui, boolean viewOffset, Consumer<VertexConsumer> geometry) {
        SurfaceLayerDispatcher.draw(material, texture, base, gui, viewOffset, geometry);
    }
}
