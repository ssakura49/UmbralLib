package example.umbralib.trace;

import com.ssakuracotero.umbralib.api.math.FxEnvelope;
import java.util.ArrayList;
import java.util.List;
import java.util.Random;

/** 一次编排，多次采样。时间以毫秒计，暂停、倒拖、跳帧和重播均不依赖前一帧。 */
public final class TraceSequence {
    private record Stroke(TracePath path, int start, int end, int rgb, float width) {}
    private record Spark(TracePath.Point origin, float birth, float life, float drift, float rise, int rgb) {}

    private final List<Stroke> strokes = new ArrayList<>();
    private final List<Spark> sparks = new ArrayList<>();
    private final Random random;

    public TraceSequence(long seed) {
        random = new Random(seed);
    }

    public void add(TracePath path, int start, int end, int rgb, float width, int sparkCount) {
        if (end <= start || !Float.isFinite(width) || width <= 0 || sparkCount < 0) {
            throw new IllegalArgumentException("请检查笔画时段、宽度和碎光数量");
        }
        strokes.add(new Stroke(path, start, end, rgb, width));
        for (int i = 0; i < sparkCount; i++) {
            // 先沿弧长分层撒点，再反解余弦缓动。慢起笔、慢收笔时也不会扎堆。
            float position = (i + 0.2f + random.nextFloat() * 0.6f) / sparkCount;
            float birth = start + (end - start) * (float) (Math.acos(1 - 2 * position) / Math.PI);
            sparks.add(new Spark(path.at(position), birth, 240 + random.nextFloat() * 270,
                    random.nextFloat() * 16 - 8, 5 + random.nextFloat() * 15, rgb));
        }
    }

    public void draw(TraceInk ink, float time, float opacity) {
        if (opacity <= 0) return;
        for (Stroke stroke : strokes) {
            float age = (time - stroke.start) / (stroke.end - stroke.start);
            if (age <= 0) continue;
            float progress = age >= 1 ? 1 : (float) (0.5 - 0.5 * Math.cos(Math.PI * age));
            ink.trace(stroke.path, progress, stroke.width, stroke.rgb, opacity);
        }
        for (Spark spark : sparks) {
            float age = (time - spark.birth) / spark.life;
            if (age <= 0 || age >= 1) continue;
            float strength = opacity * FxEnvelope.env(age, 0.08f, 0, 0.92f);
            float x = spark.origin.x() + spark.drift * age;
            float y = spark.origin.y() - spark.rise * age;
            ink.light(x, y, 3.5f, spark.rgb, strength * 0.48f);
            ink.light(x, y, 1.2f, 0xfff9e5, strength);
        }
    }
}
