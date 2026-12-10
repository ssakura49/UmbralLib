#version 150

uniform vec3 Primary;
uniform vec3 Accent;
uniform vec3 ReferencePrimary;
uniform vec3 ReferenceAccent;
uniform float NearProtection;
in vec4 authored;
in float energy;
out vec4 fragColor;

float maxChannel(vec3 v) {
    return max(v.x, max(v.y, v.z));
}

vec3 ramp(vec3 primary, vec3 accent, float weight) {
    return sqrt(mix(accent * accent, primary * primary, weight));
}

void main() {
    float weight = smoothstep(0.0, 1.0, energy);
    vec3 target = ramp(Primary, Accent, weight);
    vec3 reference = ramp(ReferencePrimary, ReferenceAccent, weight);
    float change = max(maxChannel(abs(Primary - ReferencePrimary)), maxChannel(abs(Accent - ReferenceAccent)));
    vec3 shifted = clamp(authored.rgb + target - reference, 0.0, 1.0);
    vec3 tint = mix(shifted, target, smoothstep(0.03, 0.24, change));
    float brightness = sqrt(dot(tint * tint, vec3(0.2126, 0.7152, 0.0722)));
    float gain = 1.0 - 0.6 * clamp(NearProtection, 0.0, 1.0) * smoothstep(0.52, 0.92, brightness)
        * smoothstep(0.035, 0.65, authored.a);
    fragColor = vec4(tint * gain, authored.a);
}
