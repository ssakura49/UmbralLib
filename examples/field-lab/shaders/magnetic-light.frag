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

// 求相机到球面的两个世界交点，每一面与可见场景深度单独比较。
uniform sampler2D tex, dep;
uniform vec3 center, owner, touch, impact;
uniform float tick, radius, field, guard, skin, lightFx, quiet, power, raise, hit, catchGlow, warn, chargeAmt,
    rel, legacy, still;
out vec4 pixel;
float sq(float x) { return x * x; }
float ripple(vec3 q) {
    return sin(q.x + sin(q.y) * 1.13) + .58 * cos(q.z + q.y * .7) + .38 * sin(q.x * 1.9 - q.z + sin(q.x));
}
// 同向运动的层间差速和经纬扰动。用三维坐标避免球面投影接缝。
vec4 film(vec3 n, vec3 r, float farSide, float fragment) {
    float edge = 1. - abs(dot(n, r));
    float u = mix(tick, 62., still) * .024;
    float c = cos(u), s = sin(u);
    vec2 v = mat2(c, -s, s, c) * n.xz;
    float h = n.y;
    float east = v.x * .79 + v.y * .61, polar = h * 1.6 + v.y * .19;
    float a =
        sin(6. * v.x + 2.9 * polar + .8 * sin(5. * v.y + u)) * .52 + .35 * sin(6. * v.y - 4. * polar - .42 * u);
    float b = .5 + .5 * sin(6. * polar - 3. * east + 2.1 * a + u * .53);
    float w = 0., curl = 0., silk = 0.;
    if (quiet < .5) {
        vec3 f = vec3(7. * east + polar * 12. + a, polar * 14.3 + v.y * 4. - .66 * u,
                      v.x * 4.2 - v.y * 8. + u * .61);
        float g = ripple(f + vec3(a, 1.73 * a, 2. * a));
        float wave = polar * 24. + east * 4. + 3.2 * a + g * .98;
        float veil = .5 + .5 * sin(wave + .45 * sin(wave * 1.83 + east * 2.));
        float fiber = .5 + .5 * sin(wave * 2.48 + 1.03 * g + 1.5 * sin(f.x * 2. + f.y));
        w = (.28 + .72 * b) * (.15 + .85 * veil) * (.38 + .62 * fiber);
        curl = pow(max(0., g * .36 + .21), 2.) * (.25 + .75 * b);
        silk = pow(veil, 6.) * pow(fiber, 2.) * b;
    }
    float rim = pow(edge, 2.3);
    float lip = pow(edge, 13.);
    float hot = clamp(.5 + .5 * a, 0., 1.);
    float band = .43 + .57 * b;
    float mask = .56 + .44 * smoothstep(.2, .88, abs(h));
    float bright = (.029 + .055 * rim + (.19 * w + .11 * curl) * mask) * (.7 + .30 * hot);
    float outline = (.13 + .24 * hot + .28 * w) * rim + (.4 + .35 * b) * lip;
    float flare = bell(length(n * radius + center - touch) * 1.9) * catchGlow;
    float startGlow =
        bell((h + 1. - (tick - 39.) * .35) * 6.) * cut(44., 46., tick) * smoothstep(39., 40., tick);
    float inner = .18 + .78 * smoothstep(.15, .68, length((gl_FragCoord.xy - .5 * size) / size.y));
    float att = field * mix(1., .6, farSide) * mix(1., .55 * inner, guard) * smoothstep(.00, .085, fragment);
    float shade = clamp(att * (.056 + rim * .12 + w * .076), 0., .32);
    vec3 paint = vec3(.055, .96, .54) * (bright + outline * .72) +
                 vec3(.42, 1., .64) * (.1 * silk + .038 * curl + lip * .46 + flare * .48 + startGlow * .21);
    paint += vec3(.15, .37, .085) * rim * band;
    // 球内正视时轮廓项趋零。只从真实内壁交点补一层薄纱，保留落点与受击的原亮度。
    vec3 light = att * paint;
    if (legacy < .5 && guard > .0 && farSide > .5) {
        float inside = smoothstep(.0, .48, radius - length(eye - center));
        float side = smoothstep(.095, .60, length((gl_FragCoord.xy - .5 * size) / size.y));
        float depth = smoothstep(.0, .10, fragment);
        float facing = guard * inside * depth * field * (.14 + .86 * side);
        float glow = .024 + .023 * b + .104 * w + .057 * curl + .066 * silk;
        float y = radius * h + 1.04;
        float hem = (.112 * bell((y - .054) * 36.) + .072 * bell((y - .057) * 5.8)) * (.52 + .48 * b);
        float drift = bell((h - .35 + .11 * east + .12 * a - .22 * b) * 8.) * (.014 + .044 * w);
        light += facing * (vec3(.064, .99, .59) * (glow + drift) + vec3(.34, 1., .76) * hem);
        shade += facing * (.042 + .034 * w + .016 * b);
    }
    return vec4(light, shade);
}
void main() {
    ivec2 id = ivec2(gl_FragCoord.xy);
    vec4 z = texelFetch(dep, id, 0);
    vec3 color = texelFetch(tex, id, 0).rgb;
    vec3 r = dir(), v = center - eye;
    float d = (z.r + z.g / 255.) * 160.;
    vec3 p = eye + r * d, q = p - center;
    float span = dot(v, r), h = dot(v, v) - span * span, dis = radius * radius - h;
    if (z.a > .001 && lightFx > .5) {
        float dist = length(q);
        float nearEdge = bell((dist - radius) * 2.95);
        float rot = .63 + .37 * sin(q.x * 1.66 + q.z * 1.44 + tick * .115 + .75 * sin(q.z * 2. - tick * .074));
        vec3 palm = abs(p - owner - vec3(0., 1.66 + .8 * raise, .85));
        palm.x -= .71;
        float f = power * .61 * bell(length(palm) * 1.41) + .14 * warn * bell(dist * 1.4);
        f += chargeAmt * (.065 * bell(dist * .38) + .09 * bell(dist * 1.15) + nearEdge * (.037 + .10 * rot));
        f += .36 * catchGlow * bell(length(p - touch) * 1.96);
        color += vec3(.06, .91, .57) * f * (.45 + .62 * z.a) +
                 vec3(1., .61, .27) * hit * .74 * bell(length(p - impact) * 2.0);
    }
    if (dis >= 0. && field > .0001 && skin > .5) {
        float delta = sqrt(dis);
        for (int i = 0; i < 2; i++) {
            float x = i == 0 ? span + delta : span - delta;
            if (x < .075 || x > d + .004)
                continue;
            vec4 pass = film((r * x - v) / radius, r, float(1 - i), d - x);
            color = color * (1. - pass.a) + pass.rgb;
        }
    }
    pixel = vec4(color, 1.);
}
