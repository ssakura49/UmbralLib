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
void main() {
    vec4 z = texelFetch(dep, ivec2(gl_FragCoord.xy), 0);
    float d = length(world - eye);
    if (d > (z.r + z.g / 255.) * 160. + .009)
        discard;
    float s = length(key.xy);
    float a = paint.a;
    if (key.z == 0.) {
        float e = abs(key.y);
        a *= .78 * cut(.015, .28, e) + .31 * bell(2.75 * e) + .085 * cut(.33, 1., e);
    } else if (key.z == 1.)
        a *= bell(2.55 * s) * cut(.73, 1., s);
    else if (key.z == 2.)
        a *= cut(.71, 1., abs(key.y));
    else if (key.z == 3.)
        a *= bell(2. * s) * cut(.64, 1., s) * (.69 + z.a * .6);
    else
        a *= cut(.01, 1., abs(key.x) + abs(key.y));
    if (guard > .5)
        a *= .37 + .63 * smoothstep(.24, 1.9, d);
    color = vec4(paint.rgb * a, a);
}
