#version 300 es
precision highp float;
uniform sampler2D tex, dep;
uniform vec3 eye, fw, rt, up, glowAt, glowColor;
uniform vec2 size;
uniform float lens, gain, guard, reach;
out vec4 pixel;
float hash(vec2 p) {
    vec3 a = fract(p.xyx * vec3(.1031, .1030, .0973));
    a += dot(a, a.yzx + 33.33);
    return fract((a.x + a.y) * a.z);
}

float tnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y);
}
float flow8(vec2 p) { return .55 * tnoise(p) + .29 * tnoise(p * 2.03 + 7.1) + .16 * tnoise(p * 4.15 + 16.); }
uniform float tick, skill, veins, wall;
uniform vec3 owner, obstacle;
uniform float vignette, landing;
uniform vec3 target0, target1, target2, target3;
void main() {
    ivec2 ij = ivec2(gl_FragCoord.xy);
    pixel = texelFetch(tex, ij, 0);
    float actor = pixel.a;
    pixel.a = 1.;
    vec2 vCoord = (gl_FragCoord.xy / size - .5) * 2.;
    pixel.rgb = mix(pixel.rgb, glowColor * .25, vignette * smoothstep(.45, 1.28, length(vCoord)));
    if (gain <= 0. && veins <= 0. && landing <= 0.)
        return;
    vec4 z = texelFetch(dep, ij, 0);
    if (z.a == 0.)
        return;
    vec2 uv = (2. * gl_FragCoord.xy - size) / size.y;
    vec3 p = eye + normalize(fw + lens * (uv.x * rt + uv.y * up)) * (z.r + z.g / 255.) * 160.;
    vec3 delta = glowAt - p;
    float d = length(delta);
    int f = int(z.b * 255. + .5);
    vec3 n = (f < 3 ? vec3(1, 0, 0) : f < 5 ? vec3(0, 1, 0) : vec3(0, 0, 1)) * ((f % 2) == 1 ? 1. : -1.);
    float refl = (.23 + .77 * max(0., dot(n, delta / max(d, .001)))) * (1. - smoothstep(0., reach, d)) /
                 (1. + .6 * d * d);
    // 石柱遮掉墙背的点光，受光与体表余焰分开。
    if (wall > .5) {
        vec3 a = obstacle + vec3(-.49, 0., -.49), b = obstacle + vec3(.49, 5.85, .49);
        vec3 v = (a - p) / (delta + vec3(.00001)), w = (b - p) / (delta + vec3(.00001)), l = min(v, w),
             h = max(v, w);
        if (max(.004, max(l.x, max(l.y, l.z))) < min(.996, min(h.x, min(h.y, h.z))))
            refl = 0.;
    }
    if (landing > 0. && p.y < .01) {
        float local = 0.;
        for (int i = 0; i < 4; i++) {
            vec3 pt = i == 0 ? target0 : i == 1 ? target1 : i == 2 ? target2 : target3;
            float dist = length(pt - p);
            local = max(local, 1. - smoothstep(0., 2.7, dist));
        }
        pixel.rgb += glowColor * .34 * local * landing * (.16 + pixel.rgb * 1.61);
    }
    if (actor > .5 && veins > 0.) {
        vec3 q = p - glowAt;
        float dragon = step(1.5, skill);
        vec2 a = vec2(q.x + .33 * q.z, q.y + q.z * .485) * mix(5., 2.87, dragon);
        float f = flow8(a + vec2(.023, -.09) * tick);
        float crack = pow(max(0., 1. - abs(f - .54) * 9.), 2.);
        float m = 1. - smoothstep(.55, 2.14,
                                  length((q - vec3(0, 1.14 * (1. - dragon), 0)) *
                                         mix(vec3(2.6, 1.7, 2.9), vec3(.85, .8, .89), dragon)));
        pixel.rgb += veins * m * (glowColor * (.23 + .94 * crack) + vec3(.34, .26, .22) * crack);
    }
    pixel.rgb += glowColor * gain * refl * (.27 + pixel.rgb * 1.28) * (.29 + .71 * z.a) * (1. - .45 * guard);
}
