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
    // 沿阵纹向上流动的光雾。下沿近亮，越高越薄，窄亮丝与宽雾分开流动。
    else if (key.z > 4.5 && key.z < 5.5) {
        float h = clamp(.5 + .5 * key.y, 0., 1.);
        float x = key.x;
        float phase = dot(world.xz, vec2(2.71, 1.32));
        float local = tick * .125 + phase;
        float wobble = .067 * h * sin(h * 5. - local + phase * .33);
        float u = x + wobble;
        float core = bell(u * 3.25);
        float streak = sin(37. * u + phase + .55 * sin(10. * u - local)) * 0.5 + 0.5;
        float wisps = .47 + .53 * pow(streak, 4.);
        float glow = .55 + .45 * sin(u * 11. + phase * 2. + h * 3. - local);
        float mask = cut(.58, 1., abs(x)) * cut(.29 + .22 * glow, .94 + .06 * glow, h);
        float stream = .5 + .5 * sin(h * 9. - local * 2. + u * 6.);
        a *= mask *
             (.17 * bell(1.62 * u) + (.52 * core + .36 * bell(u * 1.95) * glow) * wisps + .20 * core * stream) *
             (1. - .47 * h);
    }
    // 贴地流光使用软边，避免逐段接缝。横向坐标沿边界展开。
    else if (key.z > 5.5 && key.z < 6.5) {
        float h = clamp(.5 + .5 * key.y, 0., 1.);
        float phase = dot(world.xz, vec2(13.56, 12.13));
        float u = key.x + .08 * h * sin(phase * .7 - tick * .23 + h * 4.);
        float plume = .55 + .45 * sin(5. * u + phase * .25 - tick * .16);
        float rays = .55 + .45 * sin(30. * u + phase + .65 * sin(12. * u + tick * .19));
        a *= bell(1.88 * u) * cut(.62, 1., abs(key.x)) * cut(.12 + .2 * plume, .64 + .36 * plume, h) *
             (.28 + .65 * plume + .35 * rays * rays) * (1. - .67 * h);
    } else
        a *= cut(.01, 1., abs(key.x) + abs(key.y));
    if (guard > .5)
        a *= .37 + .63 * smoothstep(.24, 1.9, d);
    color = vec4(paint.rgb * a, a);
}
