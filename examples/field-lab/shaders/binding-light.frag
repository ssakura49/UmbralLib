#version 300 es
precision highp float;
uniform vec3 eye, fw, rt, up;
uniform float lens;
uniform vec2 size;
vec3 dir() {
    vec2 uv = (2. * gl_FragCoord.xy - size) / size.y;
    return normalize(fw + lens * (uv.x * rt + uv.y * up));
}
float hash(vec2 p) {
    vec3 a = fract(p.xyx * vec3(.1031, .1030, .0973));
    a += dot(a, a.yzx + 33.33);
    return fract((a.x + a.y) * a.z);
}
float bell(float x) { return exp(-x * x); }
float cut(float a, float b, float x) { return 1. - smoothstep(a, b, x); }

// 使用石庭保存的深度恢复接收点，让方印的光落在地板和护甲上。
uniform sampler2D dep, tex;
uniform vec3 player, owner;
uniform float bossPower, sealPower, markPower, lightFx, boom, pin, post;
out vec4 pixel;
void main() {
    ivec2 id = ivec2(gl_FragCoord.xy);
    vec4 z = texelFetch(dep, id, 0);
    vec3 c = texelFetch(tex, id, 0).rgb;
    float d = (z.r + z.g / 255.) * 160.;
    vec3 pos = eye + dir() * d;
    vec3 a = pos - player, b = pos - owner;
    float dist = length(a.xz), f = 0.;
    if (z.a > 0. && lightFx > .5) {
        float h = length(b - vec3(0., 2.22, .99));
        float body = 1. - smoothstep(.58, .83, dist);
        float rim = 0.;
        if (body > 0. && a.y > .02) {
            for (int i = 0; i < 4; i++) {
                ivec2 off = i == 0 ? ivec2(2, 0) : i == 1 ? ivec2(-2, 0) : i == 2 ? ivec2(0, 2) : ivec2(0, -2);
                vec2 n = texelFetch(dep, clamp(id + off, ivec2(0), ivec2(size) - 1), 0).rg;
                rim = max(rim, smoothstep(.06, .7, 160. * (n.x + n.y / 255.) - d));
            }
        }
        float edge = max(abs(a.x), abs(a.z));
        float ring = bell((dist - 1.09) * 3.0) + .69 * bell((edge - 1.56) * 3.6) * cut(1.56, 2.1, edge);
        vec3 L = vec3(.42, .19, .88) * bossPower * (.85 * bell(h * .74) + .11 * bell(h * .31));
        L += vec3(1., .53, .18) * bossPower * bossPower * .72 * bell(h * 1.2);
        L += vec3(.57, .33, 1.) *
             (markPower * .18 * bell(length(a - vec3(0., 1., 0.))) +
              sealPower * (.14 * ring * bell(a.y * 1.7) + .15 * bell(dist * .79) * bell(a.y * .8)) +
              boom * .56 * bell(length(a - vec3(0., 1.26, 0.)) * .78));
        L += vec3(.68, .52, 1.) * body * (.16 + .75 * rim) * (sealPower * .61 + markPower * .72 + pin * .3);
        c += L * (.81 + .44 * z.a);
    }
    pixel = vec4(c, 1.);
}
