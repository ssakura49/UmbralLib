package example.umbralib;

import com.mojang.logging.LogUtils;
import example.umbralib.panel.PanelOverlayExample;
import net.minecraft.client.Minecraft;
import net.minecraft.client.Screenshot;
import net.minecraftforge.api.distmarker.Dist;
import net.minecraftforge.client.event.ClientPlayerNetworkEvent;
import net.minecraftforge.client.event.RenderGuiEvent;
import net.minecraftforge.eventbus.api.SubscribeEvent;
import net.minecraftforge.fml.common.Mod;

@Mod.EventBusSubscriber(modid = "ulibprojectionprobe", value = Dist.CLIENT)
public final class PanelProbe {
    private static final PanelOverlayExample SAMPLE = new PanelOverlayExample();
    private static int frame;

    @SubscribeEvent
    public static void capture(RenderGuiEvent.Pre event) {
        Minecraft mc = Minecraft.getInstance();
        if (!ProjectionProbe.PANEL || mc.player == null || mc.screen != null
                || mc.getOverlay() != null || !ProjectionProbe.sceneReady()) return;
        frame++;
        if (frame >= 30) {
            boolean drew = frame >= 56 ? SAMPLE.renderFragments() : SAMPLE.render();
            if (!drew) throw new IllegalStateException("叠加材质不可用");
        }
        if (frame == 29) grab(mc, "baseline");
        if (frame == 55) grab(mc, "panel");
        if (frame == 65) grab(mc, "panel-fragment");
        if (frame == 75) {
            LogUtils.getLogger().info("ULIB_DONE panel");
            mc.stop();
        }
    }

    private static void grab(Minecraft mc, String name) {
        Screenshot.grab(mc.gameDirectory, name + ".png", mc.getMainRenderTarget(),
                result -> LogUtils.getLogger().info("ULIB_SCREENSHOT {}", result.getString()));
    }

    @SubscribeEvent
    public static void close(ClientPlayerNetworkEvent.LoggingOut event) {
        if (ProjectionProbe.PANEL) SAMPLE.close();
    }
}
