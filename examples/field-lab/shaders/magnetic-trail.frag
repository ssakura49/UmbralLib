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
uniform float guard;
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
    float e = abs(key.y);
    if (key.z < .5)
        a *= .67 * bell(5.7 * e) + .34 * bell(2.5 * e) + .063 * cut(.21, 1., e);
    else if (key.z < 1.5)
        a *= bell(2.26 * s) * cut(.66, 1., s);
    else if (key.z < 2.5)
        a *= cut(.6, 1., e);
    else if (key.z < 3.5)
        a *= bell(1.95 * s) * cut(.67, 1., s) * (.58 + z.a * .61);
    else if (key.z < 4.5)
        a *= cut(.06, .99, abs(key.x) + abs(key.y));
    else
        a *= bell(1.6 * e) * cut(.65, 1., e);
    if (guard > .01) {
        float side = length((gl_FragCoord.xy - .5 * size) / size.y);
        float v = mix(.16, 1., smoothstep(.07, .55, side));
        a *= mix(1., (.06 + .94 * smoothstep(.36, 1.8, d)) * v, guard);
    }
    color = vec4(paint.rgb * a, a);
}
