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
uniform float tick, skill, veins, wall, gild;
uniform vec3 owner, obstacle;
void main() {
    ivec2 ij = ivec2(gl_FragCoord.xy);
    pixel = texelFetch(tex, ij, 0);
    float actor = pixel.a;
    pixel.a = 1.;
    // 仅在可见实体轮廓外着淡金；前景几何比取样点近时不受影响。
    if (gild > .5 && actor < .5) {
        float a = 0.;
        vec4 here = texelFetch(dep, ij, 0);
        float depth = here.x + here.y / 255.;
        for (int k = 0; k < 12; k++) {
            float ang = float(k) * .52359877;
            ivec2 pos = clamp(ij + ivec2(round(3. * vec2(cos(ang), sin(ang)))), ivec2(0), ivec2(size) - 1);
            if (texelFetch(tex, pos, 0).a > .5) {
                vec4 h = texelFetch(dep, pos, 0);
                if (depth >= h.x + h.y / 255. - .0001)
                    a = 1.;
            }
        }
        pixel.rgb = mix(pixel.rgb, vec3(.96, .608, .109), a * .66);
    }
    if (gain <= 0. && veins <= 0.)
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
    if (actor > .5 && veins > 0.) {
        vec3 q = p - owner;
        float dragon = step(1.5, skill);
        vec2 a = vec2(q.x + .33 * q.z, q.y + q.z * .485) * mix(5., 2.87, dragon);
        float f = flow8(a + vec2(.023, -.09) * tick);
        float crack = pow(max(0., 1. - abs(f - .54) * 9.), 2.);
        float m = 1. - smoothstep(.55, 2.14,
                                  length((q - vec3(0, 1.17 * (1. - dragon), 0)) *
                                         mix(vec3(1.75, 2.5, 1.95), vec3(.85, .8, .89), dragon)));
        pixel.rgb += veins * m * (glowColor * (.23 + .94 * crack) + vec3(.34, .26, .22) * crack);
    }
    pixel.rgb += glowColor * gain * refl * (.27 + pixel.rgb * 1.28) * (.29 + .71 * z.a) * (1. - .45 * guard);
}
