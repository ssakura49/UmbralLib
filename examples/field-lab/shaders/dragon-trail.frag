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

float tnoise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y);
}
float flow8(vec2 p) { return .55 * tnoise(p) + .29 * tnoise(p * 2.03 + 7.1) + .16 * tnoise(p * 4.15 + 16.); }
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

    // 风纱使用归一化横向坐标，沿长度推进；0 模式供常规线条。
    if (key.z > 9.5) {
        float v = key.x * .5 + .5, u = key.y, seed = floor(key.z) * .317;
        vec2 tuft = vec2(v * 4. - tick * .23 + seed, u * 2.1 + seed);
        float q = flow8(tuft);
        float strand = flow8(tuft * vec2(1.7, 3.8) + q * .35);
        a *=
            cut(.22, 1., abs(u + .37 * (q - .5))) * (.11 + smoothstep(.28, .74, q * .54 + strand * .46) * 1.23);
    } else if (key.z > 8.5) {
    } else if (key.z > 7.5) {
        float f = flow8(key.xy * 3.1 + world.xz * .36 + tick * vec2(.025, -.053));
        a *= bell(1.7 * s) * cut(.68, 1., s) * (.25 + smoothstep(.25, .72, f));
    } else if (key.z > 6.5) {
        a *= cut(.18, 1., abs(key.y));
    } else if (key.z > 5.5)
        a *= cut(.45, 1., abs(key.y)) * cut(.52, 1., abs(key.x));
    else if (key.z > 3.5)
        a *= cut(.01, 1., abs(key.x) + abs(key.y));
    else if (key.z > .5)
        a *= bell(2.55 * s) * cut(.73, 1., s);
    else {
        float e = abs(key.y);
        a *= .78 * cut(.015, .28, e) + .31 * bell(2.75 * e) + .085 * cut(.33, 1., e);
    }
    if (guard > .5)
        a *= .096 + .68 * smoothstep(.62, 4.2, d);
    color = vec4(paint.rgb * a, a);
}
