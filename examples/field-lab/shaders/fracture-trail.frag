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

uniform sampler2D dep;
uniform float guard, tick;
in vec3 world;
in vec4 paint;
in vec3 key;
out vec4 color;
float noise2(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x),
               f.y);
}
void main() {
    vec4 z = texelFetch(dep, ivec2(gl_FragCoord.xy), 0);
    float d = length(world - eye);
    if (d > (z.r + z.g / 255.) * 160. + .005)
        discard;
    float a = paint.a * (1. - guard * .78 * cut(.23, 2.15, d));
    vec3 rgb = paint.rgb;
    if (key.z < .5) {
        vec3 face = normalize(cross(dFdx(world), dFdy(world)));
        float dust = hash(floor(world.xz * 18. + world.y * 19.));
        rgb *= .79 + .39 * dust + .16 * max(dot(face, normalize(vec3(.3, .84, -.46))), 0.);
    } else {
        float r = length(key.xy);
        if (r >= 1.)
            discard;
        float seed = fract(key.z) * 90.;
        if (key.z < 2.) {
            vec2 p = key.xy * 2.25 + seed + vec2(.8, -tick * .075);
            float n = noise2(p) * .74 + .26 * noise2(p * 2.61);
            a *= cut(.17, .96, r + .45 * (.54 - n)) * smoothstep(.12, .68, n);
            rgb *= .65 + .76 * n;
        } else if (key.z < 3.) {
            a *= .22 * bell(r / .68) + .87 * cut(.14, .48, r);
        } else {
            a *= bell(r / .49) * (.58 + .77 * noise2(key.xy * 4. + seed));
        }
    }
    color = vec4(rgb * a, a);
}
