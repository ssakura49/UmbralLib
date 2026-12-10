package example.umbralib.panel;

/** 近似线性光空间内的双色映射，覆盖率始终由几何或材质独立提供。 */
public record ContinuousPalette(Rgb primary, Rgb accent, Rgb referencePrimary, Rgb referenceAccent) {
    public static final Rgb BLACK = new Rgb(0, 0, 0);

    public record Rgb(float r, float g, float b) {
        private float distance(Rgb other) {
            return Math.max(Math.abs(r - other.r), Math.max(Math.abs(g - other.g), Math.abs(b - other.b)));
        }
    }

    public record Sample(Rgb color, float alpha) { }

    public Rgb color(Rgb authored, float energy) {
        float weight = smooth(0, 1, energy);
        Rgb target = ramp(primary, accent, weight);
        Rgb reference = ramp(referencePrimary, referenceAccent, weight);
        // 小幅选色只修正原色差值，大幅选色才逐步替换整个色阶。
        float change = Math.max(primary.distance(referencePrimary), accent.distance(referenceAccent));
        float replace = smooth(.03f, .24f, change);
        return new Rgb(channel(authored.r, target.r, reference.r, replace),
                channel(authored.g, target.g, reference.g, replace),
                channel(authored.b, target.b, reference.b, replace));
    }

    public Sample sample(Rgb authored, float energy, float coverage, float nearProtection) {
        Rgb tinted = color(authored, energy);
        float alpha = clamp(coverage);
        float brightness = (float) Math.sqrt(.2126f * tinted.r * tinted.r
                + .7152f * tinted.g * tinted.g + .0722f * tinted.b * tinted.b);
        float gain = 1 - .6f * clamp(nearProtection) * smooth(.52f, .92f, brightness)
                * smooth(.035f, .65f, alpha);
        return new Sample(new Rgb(tinted.r * gain, tinted.g * gain, tinted.b * gain), alpha);
    }

    private static Rgb ramp(Rgb primary, Rgb accent, float weight) {
        return new Rgb(lightMix(accent.r, primary.r, weight), lightMix(accent.g, primary.g, weight),
                lightMix(accent.b, primary.b, weight));
    }

    private static float lightMix(float a, float b, float weight) {
        return (float) Math.sqrt(a * a * (1 - weight) + b * b * weight);
    }

    private static float channel(float original, float target, float reference, float replace) {
        float shifted = clamp(original + (target - reference));
        return shifted * (1 - replace) + target * replace;
    }

    private static float smooth(float start, float end, float value) {
        float t = clamp((value - start) / (end - start));
        return t * t * (3 - 2 * t);
    }

    private static float clamp(float value) {
        return Math.max(0, Math.min(1, value));
    }
}
