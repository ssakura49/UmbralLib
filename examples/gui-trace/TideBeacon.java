package example.umbralib.trace;

import com.ssakuracotero.umbralib.api.math.FxEnvelope;
import java.awt.Shape;
import java.awt.geom.AffineTransform;
import java.awt.geom.Arc2D;
import java.awt.geom.Line2D;
import java.awt.geom.Path2D;
import net.minecraft.client.gui.GuiGraphics;

/** 独立示例「潮汐信标」。外圈直径为 200 个设计单位，原点在图心，Y 向下。 */
public final class TideBeacon {
    private static final int JADE = 0x46e7d7;
    private static final int ICE = 0xbafff9;
    private static final int GOLD = 0xffc570;
    private final TraceSequence sequence = new TraceSequence(7361);
    private final TracePath wave;

    public TideBeacon() {
        // 同一段弧向四个象限展开，在四个方位留出标记的负空间。
        Shape arc = new Arc2D.Double(-100, -100, 200, 200, 7, 76, Arc2D.OPEN);
        for (int side : new int[]{-1, 1}) {
            for (int vertical : new int[]{-1, 1}) {
                AffineTransform quadrant = AffineTransform.getScaleInstance(side, vertical);
                add(quadrant.createTransformedShape(arc), 0, 1020, JADE, 1.9f, 14);
                Shape echo = new Arc2D.Double(-94, -94, 188, 188, 32, 26, Arc2D.OPEN);
                add(quadrant.createTransformedShape(echo), 430, 960, JADE, 1, 0);
            }
            add(new Line2D.Float(109 * side, 0, 91 * side, 0), 0, 260, GOLD, 2.4f, 0);
            add(new Line2D.Float(0, 107 * side, 0, 90 * side), 850, 1160, GOLD, 2.4f, 0);
            add(new Line2D.Float(22 * side, 17, 14 * side, -20), 920, 1590, ICE, 2.8f, 6);
            add(new Line2D.Float(12 * side, -28, 12 * side, -46), 1610, 1930, GOLD, 1.8f, 3);
            add(new Line2D.Float(21 * side, -50, 0, -65), 1810, 2140, ICE, 2.5f, 4);
            add(new Line2D.Float(23 * side, -37, 64 * side, -53), 2160, 2590, GOLD, 1.6f, 4);
            add(new Line2D.Float(28 * side, -32, 76 * side, -30), 2200, 2690, ICE, 2.1f, 6);
            add(new Line2D.Float(25 * side, -27, 57 * side, -13), 2240, 2570, GOLD, 1.6f, 4);
        }
        add(new Line2D.Float(-23, -23, 23, -23), 1400, 1820, ICE, 2.5f, 6);
        add(new Line2D.Float(-13, 3, 12, -11), 1270, 1570, GOLD, 2.5f, 2);
        add(new Line2D.Float(-18, -50, 18, -50), 1720, 2050, GOLD, 1.5f, 3);
        add(new Line2D.Float(0, -65, 0, -76), 2090, 2340, GOLD, 2, 2);

        // 三条独立的三次曲线波浪，第二条反向书写。顶层浪稍后再扫过一道短光。
        Path2D.Float crest = new Path2D.Float();
        crest.moveTo(-76, 19);
        crest.curveTo(-42, -9, -20, 46, 13, 25);
        crest.curveTo(36, 11, 50, 2, 76, 19);
        wave = new TracePath(crest, 0.12);
        sequence.add(wave, 390, 1470, ICE, 2.8f, 18);
        for (int i = 1; i <= 2; i++) {
            float scale = 1 - 0.15f * i;
            AffineTransform offset = AffineTransform.getTranslateInstance(0, 23 * i);
            offset.scale(i == 1 ? -scale : scale, scale);
            add(offset.createTransformedShape(crest), 470 + i * 170, 1490 + i * 150, JADE, 2.5f, 9);
        }
    }

    private void add(Shape shape, int start, int end, int rgb, float width, int sparks) {
        sequence.add(new TracePath(shape, 0.12), start, end, rgb, width, sparks);
    }

    public void draw(GuiGraphics gui, float timeMs, float diameterFraction, float guiScale) {
        if (gui.guiWidth() <= 0 || gui.guiHeight() <= 0 || diameterFraction <= 0) return;
        TraceInk ink = new TraceInk(gui, 0, 0, gui.guiWidth(), gui.guiHeight(), 200, diameterFraction, guiScale);
        float pulse = FxEnvelope.env(timeMs - 2110, 350, 70, 720);
        sequence.draw(ink, timeMs, 0.87f + pulse * 0.13f);
        float sweep = (timeMs - 2220) / 760;
        ink.line(wave, sweep - 0.16f, sweep, 2.8f, 0xffffff, 0.84f);
        float lamp = FxEnvelope.smooth((timeMs - 1880) / 390);
        ink.light(0, -37, 19 + 21 * pulse, GOLD, lamp * (0.35f + pulse * 0.28f));
        ink.light(0, -37, 8 + 4 * pulse, GOLD, lamp);
        ink.light(0, -37, 4, 0xffffff, lamp);
    }
}
