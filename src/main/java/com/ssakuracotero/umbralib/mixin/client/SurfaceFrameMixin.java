package com.ssakuracotero.umbralib.mixin.client;

import com.ssakuracotero.umbralib.internal.client.SurfaceLayerDispatcher;
import net.minecraft.client.renderer.GameRenderer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(GameRenderer.class)
public abstract class SurfaceFrameMixin {
    @Inject(method = "render", at = @At("HEAD"))
    private void umbralib$surfaceFrame(float partialTick, long nanoTime, boolean renderLevel, CallbackInfo ci) {
        SurfaceLayerDispatcher.reset();
    }
}
