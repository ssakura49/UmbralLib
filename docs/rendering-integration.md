# Rendering integration on Forge 1.20.1

UmbralLib has two entry points for late rendering. Use `PostComposite` for geometry located in the world. Use `AfterWorldOverlay.Layer` for an independent scene rendered over the world image, such as an entity preview. Each draws against a different depth buffer.

## World geometry with and without shader packs

Register a `PostCompositeLayer` once from client setup. Keep the ordinary Forge render event for the same effect and skip that path whenever `PostComposite.deferred()` is true.

```java
event.enqueueWork(() -> PostComposite.register(new ResourceLocation(MOD_ID, "projection"),
        new PostCompositeLayer() {
            @Override
            public void render(Frame frame) {
                drawProjection(frame.poseStack(), frame.camera().getPosition(), null);
            }
        }));
```

In the ordinary world hook, call the same helper with the event pose, camera position and frustum at the chosen stage. The example uses `AFTER_PARTICLES`; the registered callback uses `AFTER_LEVEL` with an active shader pack. The [complete projection example](../examples/rendering-smoke/ProjectionProbe.java) uses `StructureProjectionRenderer` for both paths.

- Use camera-relative vertices with `Frame.poseStack()`. If the renderer already accepts a camera origin, pass the world coordinates and camera origin separately. The late pose holds camera rotation; view bobbing is already part of the projection. Additional roll from `ComputeCameraAngles` is outside this pose.
- Use the active scene depth for testing and leave it available for subsequent layers. The example verifies this with an opaque stone wall under Oculus 1.8.0 and BSL 10.1. Effects that sample depth or reconstruct world position should keep the source depth and its camera matrices together for the same frame. Validate transparent surfaces and other shader packs with separate scenes.
- Treat shader availability and scheduling separately. The active pack selects the late callback. `forceVanillaRendering` can still select the fallback material there. With the shader state unknown, the usual stage remains responsible for the draw. Flush each batch inside the selected callback and scope any GL state the effect changes.

## Independent preview or overlay

Own one `AfterWorldOverlay.Layer` for the lifetime of the screen or overlay. On the render thread, call it after world rendering, such as from `RenderGuiEvent.Pre`. Check `available()` at the call site and draw your fallback if it returns false. Supply projection, model-view and tint in the context. Use the provided buffer source for draws submitted during the callback.

The layer owns a color target and its own depth attachment. The resulting color is composited over the caller's image. Reuse the layer across frames and let it resize with the main target. Call `close()` when its owner closes. The [overlay example](../examples/rendering-smoke/QuietOverlayProbe.java) draws a near red quad first, then a larger far blue quad; the overlap stays red if private depth works. The example inspects internal target handles solely to verify deletion.

For a bounded preview with a shader that samples scene depth or color, one design is to render the preview scene into a rectangle-sized target and composite effects into a separate output target. Sample the first target while writing to the second, then copy the output rectangle into the GUI with the active clip. Preserve the caller's read and draw framebuffer bindings, viewport, scissor and any render states the preview changes. When testing texture state, inspect the Minecraft shader slots and the actual GL bindings as separate values.

## Rendering smoke checks

The [fixture](../examples/rendering-smoke/README.md) runs without a visible window or audio on Windows. It uses a fresh local world, the reobfuscated UmbralLib jar and a separate probe jar. It records the exact input hashes and takes screenshots from the game render target.

| Display setup | Projection | Overlay lifecycle |
| --- | --- | --- |
| Forge 47.4.23 | Ordinary stage, wall blocks only the center projection | Near red overlaps far blue; resize, reload and close |
| Oculus 1.8.0 and Embeddium 0.3.31 with shaders off | Ordinary stage, same wall result | |
| Same mods, BSL 10.1 active | Late stage, same wall result | Same private-depth and lifecycle checks |

Projection verification compares baseline, wall and wall removed at a fixed camera position. Overlay verification checks 960 × 540, resize to 800 × 450, resource reload, and the deletion of the framebuffer and both textures on close. The projection checks shader availability inside the late callback; the visible blocks use the structure renderer's passes.


### Verified on Forge 47.4.23

A Java 17 run used the same reobfuscated UmbralLib jar for all five modes. With and without a shader pack, the center region had 0 magenta pixels with the wall up and 1,296 after it was removed. Both overlay runs passed resize, resource reload, target deletion and 48 before/after caller-state comparisons each.

| BSL 10.1 with the wall | BSL 10.1 after removing the wall | Private overlay after resize and reload |
| --- | --- | --- |
| ![Center projection occluded by a stone wall](images/rendering-smoke/bsl-wall.png) | ![All three magenta projections visible](images/rendering-smoke/bsl-open.png) | ![The smaller near red quad covers the far blue quad](images/rendering-smoke/bsl-overlay-reloaded.png) |
