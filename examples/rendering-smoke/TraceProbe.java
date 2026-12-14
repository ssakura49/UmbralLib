package example.umbralib;

import com.mojang.logging.LogUtils;
import com.ssakuracotero.umbralib.api.client.ClientShaderCompatibility;
import example.umbralib.trace.TideBeacon;
import net.minecraft.client.Minecraft;
import net.minecraft.client.Screenshot;
import net.minecraft.client.gui.GuiGraphics;
import net.minecraftforge.api.distmarker.Dist;
import net.minecraftforge.client.event.RenderGuiEvent;
import net.minecraftforge.eventbus.api.SubscribeEvent;
import net.minecraftforge.fml.common.Mod;

/** 把示例画在纯色 GUI 上。固定时间采样，分别验证首帧、收笔、回看和缩放。 */
@Mod.EventBusSubscriber(modid = "ulibprojectionprobe", value = Dist.CLIENT)
public final class TraceProbe {
    private static final int END = 3600;
    private static final int STEP = 50;
    private static int frame;
    private static TideBeacon beacon;

    @SubscribeEvent
    public static void capture(RenderGuiEvent.Pre event) {
        if (!ProjectionProbe.TRACE || !ProjectionProbe.sceneReady()) return;
        Minecraft mc = Minecraft.getInstance();
        if (mc.player == null || mc.screen != null || mc.getOverlay() != null) return;
        if (beacon == null) beacon = new TideBeacon();
        int time = frame++ * STEP;
        if (time == END + 10 * STEP) {
            LogUtils.getLogger().info("ULIB_DONE trace state={}", ClientShaderCompatibility.state());
            mc.stop();
            return;
        }
        if (time > END + 2 * STEP) return;
        boolean replay = time == END + STEP;
        boolean smaller = time == END + 2 * STEP;
        GuiGraphics gui = event.getGuiGraphics();
        gui.fill(0, 0, gui.guiWidth(), gui.guiHeight(), 0xff000000);
        beacon.draw(gui, replay ? 1250 : time, smaller ? 0.50f : 0.55f, (float) mc.getWindow().getGuiScale());
        gui.flush();
        if (time == 0 || time == 350 || time == 1250 || time == 2450 || time >= END
                || Boolean.getBoolean("ulib.probe.traceFrames")) {
            String name = replay ? "replay" : smaller ? "smaller" : Integer.toString(time);
            Screenshot.grab(mc.gameDirectory, "trace-" + name + ".png", mc.getMainRenderTarget(),
                    result -> LogUtils.getLogger().info("ULIB_SCREENSHOT {}", result.getString()));
        }
    }
}
