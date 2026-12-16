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

    // 对流用局部高度推进，片根不离开锚点。内层近白丝、外层低亮冷焰或金红焰。
    if (key.z > 9.5) {
        float seed = floor(key.z) * .731, v = key.y * .5 + .5, u = key.x;
        vec2 g = vec2(u * 2.27 + seed, v * 3.81 - tick * .32 + seed);
        float ed = flow8(g + vec2(tick * .048, 0.));
        float w = u + .19 * sin(v * 5.6 + seed + tick * .56) * v + (ed - .5) * (.62 + .62 * v);
        float parts = flow8(vec2(w * 4.2 + seed, v * 3.3 - tick * .42) + ed);
        float field = .96 - abs(w) * 1.05 - v * .97 + (ed - .54) * .9 + (parts - .54) * .9;
        float flame =
            smoothstep(.005, .25, field) * cut(.69, 1., v) * cut(.57, .98, abs(u)) * smoothstep(0., .14, v);
        float edge = bell((field - .25) * 7.5), hot = smoothstep(.25, .79, field);
        vec3 tint = mix(paint.rgb * .75, paint.rgb * 1.2 + vec3(.09, .044, .016), edge);
        tint = mix(tint, mix(vec3(1.05, .72, .19), vec3(.96, .74, 1.), step(paint.r, paint.b)), hot);
        a *= flame * (.39 + .56 * edge + hot * .68);
        if (guard > .5)
            a *= .2 + .68 * smoothstep(.2, 2.8, d);
        color = vec4(tint * a, a);
        return;
    }
    if (key.z == 0.) {
        float e = abs(key.y);
        a *= .78 * cut(.015, .28, e) + .31 * bell(2.75 * e) + .085 * cut(.33, 1., e);
    } else if (key.z == 1.)
        a *= bell(2.55 * s) * cut(.73, 1., s);
    else if (key.z == 2.)
        a *= cut(.71, 1., abs(key.y));
    else if (key.z == 3.)
        a *= bell(2. * s) * cut(.64, 1., s) * (.69 + z.a * .6);
    else if (key.z < 4.5)
        a *= cut(.01, 1., abs(key.x) + abs(key.y));
    else if (key.z < 5.5) {
        // 下行幕的主体与亮线共用自上至下的局部坐标。波头下行，宽度由实际顶点收窄。
        float u = key.y, v = (key.x + 1.) * .5, flow = fract((tick * .104 - v + paint.r * .18));
        float band = bell((flow - .53) * 6.);
        float core = bell(5. * (u - .18 * sin(6. * v + tick * .13)));
        float rib = pow(.5 + .5 * cos(19. * u + v * 4. - tick * .19), 5.);
        a *= (.25 + core * .49 + rib * .22 + band * (.68 + rib * .45)) * cut(.42, 1., abs(u)) *
             cut(.67, 1., v) * smoothstep(0., .042, v);
    } else if (key.z < 6.5) {
        float x = key.x, y = key.y;
        float fog = hash(floor(world.xz * 9. + world.y * 4.));
        a *= bell(2.6 * y) * cut(.4, 1., abs(x)) * (.48 + .45 * fog + .25 * cos(x * 13. - tick * .7));
    } else if (key.z > 8.5) {
        a *= 1.;
    } else if (key.z > 7.5) {
        a *= cut(.34, 1., abs(key.x)) * (.85 - .15 * key.x);
    } else {
        a *= cut(.72, 1., max(abs(key.x), abs(key.y))) * (.45 + .53 * max(key.y, 0.));
    }
    if (guard > .5)
        a *= .37 + .63 * smoothstep(.24, 1.9, d);
    color = vec4(paint.rgb * a, a);
}
