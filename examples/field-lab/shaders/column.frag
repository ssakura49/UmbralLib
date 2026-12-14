uniform sampler2D tex, dep;
uniform vec3 foot, target;
uniform float age, fade, impact, day, front, guard, lighting, wall, body, charge, sparks, runes, pulse, power;
out vec4 result;
const vec3 jade = vec3(.14, 1., .46), mint = vec3(.29, 1., .78), ivory = vec3(.94, 1., .83),
           grass = vec3(.45, 1., .18);
// 分别绘制目标脚下的四方刻纹与实际落点，外晕不作判定提示。
float ring(float r, float x, float w, float aa) {
    return 1. - smoothstep(w, w + aa, abs(r - x));
}
vec3 seal(vec2 a, vec2 b, float lit, float aa) {
    float r = length(a), z = length(b);
    vec2 p = abs(a);
    float u = max(p.x, p.y), v = min(p.x, p.y);
    float aim = .43 * ring(r, .608, .009, aa) * smoothstep(.052, .11, v) +
                .64 * ring(r, .556, .012, aa) * cut(.127, .176, v);
    float diamonds = abs(u - .64) + v;
    aim += ring(diamonds, .088, .016, aa) + .7 * cut(.02, .026 + aa, diamonds);
    float close = .83 - .32 * charge;
    aim += (1. - lit) *
           (.72 * ring(r, close, .01, aa) + .6 * ring(u - v * .7, close, .018, aa) * cut(.078, .105, v));
    vec2 mark = abs(b);
    float side = max(mark.x, mark.y), along = min(mark.x, mark.y);
    float burn =
        ring(z, .4, .011, aa) * (.54 + .4 * lit) + .6 * ring(z, .353, .005, aa) * cut(.09, .14, along);
    burn += ring(side, .4, .014, aa) * smoothstep(.245, .30, along) * cut(.385, .41, along);
    return mint * aim * .86 + mix(grass, ivory, .29) * burn * .87;
}
// 破裂自发射端沿轴传到地面。每个高度的消散时刻固定，尾端只能下行。
float releaseAt(float y) {
    return .84 + (12. - clamp(y, 0., 12.)) * .434;
}
float unravel(float y, float e) {
    float phase = e - releaseAt(y) + .26 * sin(7.1 * y) + .13 * sin(y * 19.6);
    return cut(-.37, .77, phase);
}
// 最近两个晶胞之间的边界先裂开；裂缝拓宽时，各片独立脱离球心。
float fissure(vec2 p, float e) {
    vec2 c = floor(p);
    float d1 = 10., d2 = 10.;
    for (int j = -1; j <= 1; j++)
        for (int i = -1; i <= 1; i++) {
            vec2 idx = c + vec2(i, j), delta = idx + .14 + .72 * vec2(hash(idx + 3.), hash(idx + 53.)) - p;
            float d = dot(delta, delta);
            d2 = min(d2, max(d1, d));
            d1 = min(d1, d);
        }
    float gap = d2 - d1;
    return mix(1., smoothstep(.014 + .27 * e * e, .068 + .27 * e * e, gap), smoothstep(.0, .34, e));
}
void main() {
    vec2 uv = gl_FragCoord.xy / size;
    vec3 r = dir();
    vec4 enc = texture(dep, uv);
    float depth = (enc.r + enc.g / 255.) * 160.;
    vec3 base = texture(tex, uv).rgb;
    if (fade < .00001) {
        result = vec4(base, 1);
        return;
    }
    vec3 p = eye + r * depth, orb = foot + vec3(0, 12., 0), D = orb - eye;
    float lit = step(0., age), time = age + 30.;
    float exitT = max(0., age - 160.);
    float pre = smoothstep(-8., -.04, age) * (1. - lit), fire = cut(.3, 3.9, abs(age)) * lit;
    float energy = mix(.16 + .24 * charge + .12 * pre, 1. + .26 * impact + .31 * fire, lit);
    vec3 light = vec3(0);
    float dz = length(p.xz - foot.xz);
    if (enc.a > .001) {
        float id = floor(enc.b * 255. + .5);
        vec3 n = id == 1.   ? vec3(1, 0, 0)
                 : id == 2. ? vec3(-1, 0, 0)
                 : id == 3. ? vec3(0, 1, 0)
                 : id == 4. ? vec3(0, -1, 0)
                 : id == 5. ? vec3(0, 0, 1)
                            : vec3(0, 0, -1);
        vec3 to = foot + vec3(0., clamp(p.y, .44, 11.98), 0) - p;
        float direct = .15 + .85 * max(0., dot(n, to / max(.001, length(to)))),
              pool = bell(p.y / 1.55) * bell(dz / 1.33);
        light += cut(releaseAt(p.y), releaseAt(p.y) + 2.6, exitT) * lighting * (.49 + .51 * enc.a) * energy *
                 (jade * (.26 * direct * bell(dz / 1.85) + .16 * pool) + grass * (.16 + .24 * impact) * pool);
        if (abs(p.y) < .006 && n.y > .5) {
            float aa = min(.048, lens * depth / size.y * 1.6 / max(.22, -r.y));
            light += cut(.0, 2.65, exitT) * runes * seal(p.xz - target.xz, p.xz - foot.xz, lit, aa);
            float scorch = bell(dz / .245);
            float spokes = .57 + .43 * cos(atan(p.z - foot.z, p.x - foot.x) * 9. + time * .29 + dz * 3.6);
            light +=
                cut(5.46, 8.26, exitT) * energy *
                (ivory * .67 * scorch + jade * .27 * bell(dz / .49) + grass * .18 * spokes * bell(dz / .62));
            light += pulse * .58 * mint * ring(dz, .18 + 1.25 * (1. - pulse), .012, aa);
        }
    }
    // 光束高度与接触盒分离。仅在可见的有限线段上取最近距离，近景先压掉外晕。
    vec3 F = foot - eye;
    float q = dot(r.xz, r.xz);
    float h = clamp(r.y * dot(F.xz, r.xz) / max(.00001, q) - F.y, 0., 12.);
    vec3 vec = F + vec3(0, h, 0);
    float d = dot(r, vec), w = length(vec - d * r);
    float show = smoothstep(.025, .105, d) * cut(.004, .035, d - depth);
    float nearFade = 1. - guard * cut(.21, 2.15, d);
    if (show > 0. && w < 2.25) {
        float trail = (12. - h) * .78 - time * .286, flow = fract(trail), bump = bell((flow - .64) / .115);
        float edge = .5 + .5 * sin(12. * h + time * 3.83 + 1.1 * sin(time * .83 + h * 4.1));
        float ripple = .94 + .049 * sin(h * 16. + time * 2.95) + .046 * sin(h * 6.5 + time * 1.93);
        float width = mix(.015 + .023 * charge, .074 + .015 * impact + .016 * fire, lit) * ripple;
        width *= mix(.24, 1., nearFade) * (1. + .17 * edge + .13 * bump);
        float aa = max(.001, d * lens / size.y);
        float core = 1. - smoothstep(.42 * width, width + aa * 1.5, w), thin = bell(w / (width * 1.72 + aa));
        float bodyGlow = bell(w / (.12 + width * 1.36 + .045 * bump));
        float radiance = bell(w / .49) * (.88 + .12 * sin(trail * 3.14159));
        float drift = bell((w - .114 - .034 * sin(h * 4.7 + time * 1.63)) / (.014 + aa)) * (.15 + .85 * bump);
        vec3 column = ivory * (1.38 * core) + grass * .23 * thin + mint * .49 * thin +
                      jade * (.34 * bodyGlow + .105 * radiance + .09 * drift * sparks);
        column += mint * .18 * bump * bodyGlow * sparks;
        if (exitT > 0.) {
            float keep = unravel(h, exitT);
            column *= keep * (1. - .26 * smoothstep(.02, 1.3, exitT));
            column += mint * .23 * bell(w / .22) * bell((exitT - releaseAt(h)) / .33) * keep;
        }
        light += show * energy * column * (.15 + .85 * nearFade);
    }
    // 向下发光的种核：外层薄雾、亮缘与窄横向星芒相互独立。
    float t = dot(D, r);
    vec3 off = D - t * r;
    if (t > .1 && t < depth + .065) {
        float rad = length(off),
              radius = mix(.093 + .085 * charge, .27 + .033 * impact, lit) * (1. + .045 * sin(time * .69));
        vec2 a = vec2(dot(off, rt), dot(off, up));
        float m = rad / radius;
        float glint = bell(a.y / .034) * bell(a.x / (radius * 3.9)) +
                      bell(a.x / .025) * bell(a.y / (radius * 1.9)) * .42;
        float corona = bell((m - 1.23) / .11) * (.55 + .45 * cos(atan(a.y, a.x) * 7. - time * .38));
        float spark = .39 + .21 * charge + .3 * lit + .21 * pre + .23 * fire + .17 * impact;
        if (exitT > 0.) {
            float crack = m < 1.54 && exitT < 1.8 ? fissure(a * 7.5 + 4.12, exitT) : 1.;
            float surface = cut(1.02, 1.54, m);
            spark *= mix(cut(.0, 2.15, exitT), crack * cut(.44, 1.5, exitT), surface);
            glint *= cut(0., .53, exitT);
            corona *= cut(.04, .93, exitT);
        }
        light += spark * (ivory * (1.34 * bell(m / .76) + .46 * glint) + grass * .48 * bell(m / 1.43) +
                          jade * (.4 * bell(m / 2.) + .21 * bell(m / 3.6) + .08 * bell(m / 6.7)) +
                          mint * .45 * corona);
    }
    // 只在接触检查成功时加边缘闪光。第一人称保留中间大部分视野。
    if (front > .5) {
        float margin = length((uv - .5) * vec2(1.51, 1.));
        float close = cut(.23, .92, length(foot - target));
        // 脚下和正上方都在玩家视野之外：用两侧下行光丝指示来向，中央留空。
        float side = abs(uv.x - .5) * 2., lateral = clamp(foot.x - target.x, -1., 1.);
        float cue = (.24 + .72 * close) * (.29 + .55 * charge) * (1. + .62 * lateral * sign(uv.x - .5)) *
                    (1. - .48 * guard);
        float fringe = smoothstep(.57, .99, side) * (.21 + .79 * uv.y * uv.y);
        float sliver = 0.;
        for (int i = 0; i < 5; i++) {
            float k = float(i), u = fract(time * (.038 + .005 * k) + k * .412 + step(.5, uv.x) * .26);
            float loc = .77 + .215 * hash(vec2(k, 24.)) + (.50 - uv.y) * (.025 + .038 * k);
            float seg = uv.y - (1.45 - 1.96 * u), b = bell((seg - .05) / .21);
            sliver += b * (bell((side - loc) / .0034) * .64 + .26 * bell((side - loc) / .028));
        }
        float throb = .75 + .25 * cos(time * 1.25664);
        light += cut(0., 2.5, exitT) * jade * (.11 * energy * close + .26 * impact + .06 * pre) *
                 (1.3 - .3 * guard) * smoothstep(.24, .92, margin);
        light += cut(0., 2.5, exitT) * cue *
                 (.17 * mint * fringe * throb +
                  sparks * mix(mint, grass, .32) * sliver * (.61 + .26 * throb) * smoothstep(.48, .7, side));
    }
    result = vec4(base + fade * light, 1.);
}
