#version 150

uniform sampler2D OpaqueDepth;
uniform sampler2D TerrainDepth;
uniform int Layer;

in vec2 patternUv;
out vec4 fragColor;

void main() {
    ivec2 pixel = ivec2(gl_FragCoord.xy);
    float opaque = texelFetch(OpaqueDepth, pixel, 0).r;
    if (gl_FragCoord.z >= opaque) discard;

    float terrain = texelFetch(TerrainDepth, pixel, 0).r;
    // 透明目标可能继承不透明深度。只有更近的像素才提供单独的透明层。
    bool behind = terrain + 0.000002 < opaque && gl_FragCoord.z > terrain + 0.000002;
    if (Layer == 1 && !behind) discard;
    if (Layer == 2 && behind) discard;

    float stripe = smoothstep(0.04, 0.12, abs(fract(patternUv.y * 4.0) - 0.5));
    vec3 color = mix(vec3(0.96, 0.3, 0.12), vec3(1.0, 0.85, 0.25), stripe);
    float alpha = 0.76;
    // 普通图形设置已经直绘透明地形，晚绘时只近似覆盖色与透过率。
    if (Layer == 0 && behind) {
        color *= vec3(0.22, 0.57, 0.88);
        alpha = 0.36;
    }
    fragColor = vec4(color, alpha);
}
