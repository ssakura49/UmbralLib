uniform sampler2D dep;
in vec4 rgba;
in vec2 coord;
in float dist;
flat in float kind;
out vec4 col;
void main() {
    vec2 enc = texture(dep, gl_FragCoord.xy / size).rg;
    float z = (enc.r + enc.g / 255.) * 160.;
    if (z < dist / dot(dir(), fw) - .008) discard;
    float t = coord.x, x = coord.y;
    float a = 0.;
    if (kind < .5) {  // 纤细的竖向亮丝，自底边起、向上散去。
        a = (.6 * bell(x * 1.88) + .4 * cut(.38, 1., abs(x))) * smoothstep(0., .068, t) * pow(1. - t, 1.6) *
            cut(.77, .99, t);
    } else if (kind < 1.5) {  // 分组的弥散雾晕
        a = bell(x * 2.3) * bell((t - .29) * 2.48) * smoothstep(0., .24, t) * cut(.77, .99, t);
    } else {
        float rr = length(vec2((t - .5) * 1.55, x));
        a = (bell(rr * 5.) + .29 * bell(rr * 2.7)) * cut(.65, .81, rr);
    }
    col = vec4(rgba.rgb * a * rgba.w, 0.);
}
