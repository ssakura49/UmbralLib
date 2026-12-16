uniform sampler2D ink, runeMap;
uniform float tick, flow, decay, spin, steady;
out vec4 roots;
void main() {
    vec2 uv = gl_FragCoord.xy / 2048.;
    vec2 p = (uv - .5) * 2.048;
    float r = length(p), a = atan(p.y, p.x + .000001) + 1.57079633;
    vec3 rem = remaining(a, r, decay);
    // 每一枚符的实际墨迹控制本地雾根，不用极坐标定位的矩形雾片。流光只在真实的亮纹之上升起。
    vec3 sig = textureLod(runeMap, uv, 0.).rgb * rem * steady;
    float mainRune =
        1. - step(.088 * .088, r * r + .827 * .827 - 1.654 * r * cos(a - round(a / 1.04719755) * 1.04719755));
    float sparkle = moving(a, r, flow, tick, spin);
    vec3 bright = textureLod(ink, uv, 0.).rgb * rem;
    roots = vec4(sig.b * mainRune, dot(sig, vec3(.31, .47, .88)) * (1. - mainRune),
                 min(1., dot(bright, vec3(.62, .85, 1.))) * smoothstep(.15, 1.03, sparkle), 1.);
}
