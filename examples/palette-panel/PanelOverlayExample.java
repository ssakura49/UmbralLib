package example.umbralib.panel;

import com.ssakuracotero.umbralib.api.client.geometry.EnergyGeometry;
import com.ssakuracotero.umbralib.api.client.post.AfterWorldOverlay;
import org.joml.Matrix4f;

/** 在同一张图中展示曲面正视、曲面侧视、双黑和 90° 平板封边。 */
public final class PanelOverlayExample implements AutoCloseable {
    private static final ContinuousPalette.Rgb WARM = new ContinuousPalette.Rgb(.95f, .73f, .32f);
    private static final ContinuousPalette.Rgb AMBER = new ContinuousPalette.Rgb(.6f, .21f, .04f);
    private static final ContinuousPalette COOL = new ContinuousPalette(
            new ContinuousPalette.Rgb(.22f, .92f, .85f),
            new ContinuousPalette.Rgb(.5f, .1f, .9f), WARM, AMBER);
    private static final ContinuousPalette BLACK = new ContinuousPalette(
            ContinuousPalette.BLACK, ContinuousPalette.BLACK, WARM, AMBER);

    private final AfterWorldOverlay.Layer layer = new AfterWorldOverlay.Layer();

    public boolean render() {
        if (!layer.available()) return false;

        layer.render(new AfterWorldOverlay.Context(new Matrix4f(), new Matrix4f(), 1, 1, 1), buffers -> {
            var vertices = buffers.getBuffer(EnergyGeometry.energyType());
            PalettePanelRenderer.draw(vertices, transform(-.65f), COOL, .8f, .05f, 0);
            PalettePanelRenderer.draw(vertices, transform(-.16f).rotateY((float) (Math.PI / 2)),
                    COOL, .8f, .05f, 0);
            PalettePanelRenderer.draw(vertices, transform(.24f), BLACK, .8f, .05f, 0);
            PalettePanelRenderer.draw(vertices, transform(.72f).rotateY((float) (Math.PI / 2)),
                    COOL, 0, .05f, 0);
        });
        return true;
    }

    private static Matrix4f transform(float x) {
        return new Matrix4f().translate(x, 0, 0).scale(.078f, .15f, .2f);
    }

    @Override
    public void close() {
        layer.close();
    }
}
