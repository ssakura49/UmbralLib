#version 150

uniform sampler2D SceneColor;
uniform sampler2D SceneDepth;
uniform int EffectEnabled;
uniform float LensDepth;
uniform float PaletteMix;
uniform float NearFlashReduction;
uniform vec3 DraftPrimary;
uniform vec3 DraftAccent;

in vec2 screenUv;
out vec4 fragColor;

void main() {
    vec4 original = texture(SceneColor, screenUv);
    vec2 offset = (screenUv - 0.5) * vec2(2.18, 2.0);
    float radius = length(offset);
    if (EffectEnabled == 0 || radius >= 0.92 || texture(SceneDepth, screenUv).r <= LensDepth) {
        fragColor = original;
        return;
    }

    float edge = 1.0 - smoothstep(0.58, 0.92, radius);
    vec2 displaced = clamp(screenUv + offset * (0.085 * edge), vec2(0.0), vec2(1.0));
    // 滑到近景轮廓时保留原采样点，避免把前景色拉进后面的折射体。
    if (texture(SceneDepth, displaced).r <= LensDepth) displaced = screenUv;
    vec3 backdrop = texture(SceneColor, displaced).rgb;

    float energy = 1.0 - smoothstep(0.05, 0.85, radius);
    float coverage = (0.52 + 0.34 * energy) * edge;
    vec3 base = mix(vec3(0.92, 0.33, 0.07), vec3(1.0, 0.88, 0.57), energy);
    vec3 draft = mix(DraftAccent, DraftPrimary, energy);
    float whiteFlash = (1.0 - smoothstep(0.12, 0.65, radius)) * (0.42 * (1.0 - NearFlashReduction));
    vec3 emitted = clamp((mix(base, draft, PaletteMix) + whiteFlash) * coverage, 0.0, 1.0);

    // 滤色已经衰减过一次背景，只先吸收与目标覆盖率之间的差额。
    vec3 targetLoss = max(emitted, mix(emitted, vec3(coverage), PaletteMix));
    vec3 excessLoss = (targetLoss - emitted) / max(vec3(0.0001), 1.0 - emitted);
    backdrop *= 1.0 - excessLoss;
    fragColor = vec4(emitted + backdrop * (1.0 - emitted), original.a);
}