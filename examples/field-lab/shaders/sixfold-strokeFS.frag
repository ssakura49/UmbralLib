uniform sampler2D dep;
uniform float tick;
in vec4 rgba;
in vec2 coord;
in float dist;
flat in float kind;
out vec4 col;
void main() {
    vec2 enc = texture(dep, gl_FragCoord.xy / size).rg;
    float z = (enc.r + enc.g / 255.) * 160.;
    if (z < dist / dot(dir(), fw) - .009)
        discard;
    float t = coord.x, x = coord.y, a = 0.;
    if (kind < 1.5) {
        a = bell(x * 2.46) * bell((t - .26) * 2.62) * smoothstep(0., .23, t) * cut(.65, .99, t);
    } else if (kind < 2.5) {
        float rr = length(vec2((t - .5) * 1.45, x));
        a = (bell(rr * 4.1) + .24 * bell(rr * 2.24)) * cut(.66, .83, rr);
    } else {
        vec2 d = vec2((t - .5) * 1.5, x);
        a = .6 * bell(length(d) * 2.7) + .82 * bell(d.y * 14.) * bell(d.x * 2.72) +
            .51 * bell(d.x * 19.) * bell(d.y * 4.93);
    }
    col = vec4(rgba.rgb * a * rgba.w, 0.);
}
