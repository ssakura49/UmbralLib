package example.umbralib.panel;

import java.util.ArrayList;
import java.util.List;

public final class PalettePanelChecks {
    public static void main(String[] args) {
        var warm = new ContinuousPalette.Rgb(1, .8f, .4f);
        var accent = new ContinuousPalette.Rgb(.3f, .1f, .05f);
        var authored = new ContinuousPalette.Rgb(.84f, .51f, .23f);
        var preset = new ContinuousPalette(warm, accent, warm, accent);
        for (int i = 0; i <= 100; i++) {
            float energy = i / 100f;
            require(preset.color(authored, energy).equals(authored), "默认配色偏离原色");
        }
        var black = new ContinuousPalette(ContinuousPalette.BLACK, ContinuousPalette.BLACK, warm, accent);
        require(black.color(authored, .5f).equals(ContinuousPalette.BLACK), "双黑仍有颜色");
        require(Math.abs(black.sample(authored, .5f, .75f, 0).alpha() - .75f) < 1e-6,
                "双黑丢失覆盖率");
        var almost = new ContinuousPalette(new ContinuousPalette.Rgb(1, .8f, .4f - 1f / 255),
                accent, warm, accent);
        for (int i = 0; i <= 100; i++) {
            var color = almost.color(authored, i / 100f);
            require(Math.abs(color.r() - authored.r()) < .001f
                    && Math.abs(color.g() - authored.g()) < .001f
                    && Math.abs(color.b() - authored.b()) <= 2f / 255, "微调发生跳变");
        }
        var white = new ContinuousPalette.Rgb(1, 1, 1);
        var bright = new ContinuousPalette(white, white, warm, accent);
        require(bright.sample(authored, .5f, 1, 1).color().r() < bright.color(authored, .5f).r(),
                "高亮换色后没有降亮");
        require(bright.sample(authored, .5f, 1, 1).alpha() == 1, "降亮改变覆盖率");
        require(black.sample(authored, .5f, 1, 1).color().equals(ContinuousPalette.BLACK),
                "降亮改变黑色");

        List<CurvedPanelMesh.Quad> panel = new ArrayList<>();
        CurvedPanelMesh.emit(3, 2.125f, .8f, .05f, 24, panel::add);
        require(panel.size() == 98, "截面分段或封口缺失");
        require(panel.stream().allMatch(quad -> areaSquared(quad) > 0), "存在退化四边形");
        require(panel.stream().allMatch(quad -> closed(quad, panel)), "边界不闭合或面绕序错误");
        var middle = panel.get(12 * 4).a();
        require(Math.abs(middle.x()) < 1e-6 && Math.abs(middle.z() - .025f) < 1e-6, "中心点偏移");
        var left = panel.get(0).a();
        require(Math.abs(left.x() + 3) < 1e-6 && Math.abs(left.z() - .825f) < 1e-6, "曲面边点错误");
        require(Math.abs(panel.get(1).b().z() - left.z() + .05f) < 1e-6, "厚度错误");

        List<CurvedPanelMesh.Quad> flat = new ArrayList<>();
        CurvedPanelMesh.emit(1, 1, 0, .05f, 1, flat::add);
        require(flat.size() == 6 && flat.stream().allMatch(quad -> areaSquared(quad) > 0),
                "平面退化时侧边消失");
        require(flat.stream().allMatch(quad -> closed(quad, flat)), "平面边缘未封闭");
        System.out.println("双色连续性、默认原色、纯黑覆盖、近端降亮及曲面网格检查通过");
    }

    private static boolean closed(CurvedPanelMesh.Quad face, List<CurvedPanelMesh.Quad> mesh) {
        var corners = corners(face);
        for (int i = 0; i < 4; i++) {
            var from = corners.get(i);
            var to = corners.get((i + 1) % 4);
            long reversed = 0;
            for (var other : mesh) {
                var adjacent = corners(other);
                for (int j = 0; j < 4; j++) {
                    if (adjacent.get(j).equals(to) && adjacent.get((j + 1) % 4).equals(from)) reversed++;
                }
            }
            if (reversed != 1) return false;
        }
        return true;
    }

    private static List<CurvedPanelMesh.Point> corners(CurvedPanelMesh.Quad quad) {
        return List.of(quad.a(), quad.b(), quad.c(), quad.d());
    }

    private static float areaSquared(CurvedPanelMesh.Quad quad) {
        var a = quad.a();
        var b = quad.b();
        var d = quad.d();
        float x = (b.y() - a.y()) * (d.z() - a.z()) - (b.z() - a.z()) * (d.y() - a.y());
        float y = (b.z() - a.z()) * (d.x() - a.x()) - (b.x() - a.x()) * (d.z() - a.z());
        float z = (b.x() - a.x()) * (d.y() - a.y()) - (b.y() - a.y()) * (d.x() - a.x());
        return x * x + y * y + z * z;
    }
    private static void require(boolean condition, String message) {
        if (!condition) throw new AssertionError(message);
    }
}
