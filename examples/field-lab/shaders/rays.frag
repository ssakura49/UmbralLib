uniform sampler2D tex, dep;
uniform vec3 origin, goal, hue, core, outer;
uniform float age, charge, verdict, front, guard, lighting, wall, body, victim, day;
out vec4 result;
// 取观察射线与有限线段的最近点，光核与装饰共用真实的截断端点。
vec3 closest(vec3 r, vec3 v, float depth) {
    vec3 p = origin - eye;
    float b = dot(r, v), k = dot(r, p);
    float t = clamp((b * k - dot(v, p)) / max(1.e-6, dot(v, v) - b * b), 0., 1.);
    // 临近视点时取截面，避免最近点退到眼后。均衡模式压缩角宽而保留连续的入射核心。
    if (b < -.001) t = min(t, clamp((k - .14) / (-b), 0., 1.));
    vec3 d = p + v * t;
    float h = dot(r, d);
    if (h < .095 || h > depth + .012) return vec3(1.e4, t, 0.);
    return vec3(length(d - h * r), t, h);
}
vec3 flare(vec3 r, float depth, vec3 anchor, float radius, float gain, float star) {
    vec3 delta = anchor - eye;
    float d = dot(delta, r);
    if (d < .10) return vec3(0);
    // 与锚点相隔明显的前景保留硬遮挡；同一墙面斜视时，用半径内的深度差连续退辉，避免截出硬圆。
    vec3 q = delta - d * r;
    float x = length(q) / radius;
    float behind = max(d - depth, dot(delta, fw) - depth * dot(r, fw));
    gain *= cut(.018, .045 + min(.53, radius * .91), behind) * cut(6., 9.5, x);
    vec2 s = vec2(dot(q, rt), dot(q, up)) / radius;
    float spoke = bell(s.x / 3.3) * bell(s.y / .12) + .47 * bell(s.x / .105) * bell(s.y / 2.1);
    return gain * (core * (1.15 * bell(x / .56) + spoke * .60 * star) +
                   hue * (.73 * bell(x) + .23 * bell(x / 2.)) + outer * .16 * bell(x / 4.5));
}
// 在接收面和光源间做线段遮挡。石柱与发射台用主包围盒，人偶分躯干与头盔。
bool intersects(vec3 p, vec3 ray, vec3 a, vec3 b) {
    vec3 q = (a - p) * ray, h = (b - p) * ray, l = min(q, h), u = max(q, h);
    return max(max(max(l.x, l.y), l.z), .002) < min(min(min(u.x, u.y), u.z), .994);
}
float visible(vec3 p, vec3 light) {
    vec3 ray = 1. / (light - p + vec3(.000001));
    if (wall > .5 && intersects(p, ray, vec3(-2., 0., 1.19), vec3(-1., 5.85, 2.17))) return 0.;
    if (intersects(p, ray, vec3(-7., 0., -.40), vec3(-6.2, 2.65, .40))) return 0.;
    if (body > .5 && (intersects(p, ray, vec3(3.01, 0., -.24), vec3(3.29, 1.36, .24)) ||
                      intersects(p, ray, vec3(2.91, 1.36, -.24), vec3(3.39, 1.84, .24))))
        return 0.;
    return 1.;
}
float lampAt(vec3 p, vec3 n, vec3 source, float radius) {
    vec3 dif = source - p;
    float d = length(dif), face = dot(n, dif) / max(.001, d);
    if (d >= radius || face <= 0.) return 0.;
    float r = d / radius;
    return (.22 + .78 * face) * cut(.15, 1., r) / (1. + 4. * r * r) * visible(p + n * .012, source);
}
vec3 bounce(vec3 p, vec4 info, vec3 bg) {
    if (lighting < .5 || info.a <= .0 || age > 10.) return vec3(0);
    int side = int(info.b * 255. + .5);
    vec3 n = side == 1   ? vec3(1, 0, 0)
             : side == 2 ? vec3(-1, 0, 0)
             : side == 3 ? vec3(0, 1, 0)
             : side == 4 ? vec3(0, -1, 0)
             : side == 5 ? vec3(0, 0, 1)
                         : vec3(0, 0, -1);
    vec3 axis = goal - origin;
    float f = clamp(dot(p - origin, axis) / dot(axis, axis), 0., 1.);
    float v = verdict, t = max(0., age), flash = exp(-t * 1.28), e = age < 0. ? 0. : 1.;
    float wind = charge * charge * (.44 + .42 * v + .1 * sin(age * 1.56));
    float src = mix(wind, (1.93 + .85 * v) * exp(-t * .6) * cut(3., 6., t), e);
    float tube = e * (.68 + .37 * v + .57 * flash) * cut(.35 + f * (1.1 + v), 4.4 + v * 1.7 + f, t);
    float endLight = e * ((2.6 + .63 * v) * flash + (.91 + .6 * v) * cut(.5, 6.4 + v * 2.5, t));
    vec3 emissive = mix(outer, hue, .47);
    vec3 highlight = mix(hue, core, .37);
    float source = lampAt(p, n, origin + vec3(.31, 0., 0.), 4.8 + v) * src;
    float along = lampAt(p, n, origin + axis * f, 3.9 + .6 * v) * tube;
    float impact = lampAt(p, n, goal - vec3(.64, 0, 0), 4.6 + .65 * v) * endLight;
    float player = victim * e * lampAt(p, n, vec3(2.63, 1.68, 0.), 2.9) * cut(.12, 3.7, t);
    vec3 radiance = emissive * (along + source * .74 + impact * .87 + player * .85) +
                    highlight * (source * .26 + impact * .13);
    return radiance * (.24 + .70 * info.a) * (.96 - .23 * day) * (.66 + bg * .83);
}
void main() {
    vec2 uv = gl_FragCoord.xy / size;
    vec3 bg = texture(tex, uv).rgb;
    vec4 info = texture(dep, uv);
    vec2 enc = info.rg;
    float depth = (enc.x + enc.y / 255.) * 160.;
    vec3 r = dir(), delta = goal - origin;
    vec3 L = closest(r, delta, depth);
    float d = L.x, u = L.y;
    float aa = max(.0005, L.z * lens * 2. / size.y);
    float nearEye = guard * cut(.52, 3.45, L.z);
    float safe = (1. - .09 * guard - .31 * nearEye) * mix(1., smoothstep(.14, 1.13, L.z), front);
    float closeFade = guard * cut(.34, 2.2, L.z);
    vec3 fx = vec3(0);
    float v = verdict;
    if (age < 0.) {
        float w =
            mix(max(aa * .68, .014 + .003 * charge), max(aa * .7, L.z * .0035), front * cut(.25, 3.9, L.z));
        float a = (.74 + .22 * charge) * smoothstep(0., .11, charge);
        float beads = pow(.5 + .5 * cos(u * 108. + age * 1.23), 12.);
        fx += safe * a *
              (mix(hue, core, .50) * bell(d / w) * (.78 + .19 * beads) + hue * .15 * bell(d / (3. * w)));
        float load = charge * (.83 + .07 * sin(age * 1.31) + .12 * smoothstep(-2., -.5, age));
        float radius = (.075 + .16 * charge + v * .135 * charge) * (1. - .36 * smoothstep(-1.5, -.25, age));
        fx += flare(r, depth, origin, radius, load * (1.02 + .35 * v), .88);
    } else {
        float blow = exp(-age * (1.04 - .30 * v)) * cut(3., 6., age);
        float energy = cut(.75 + v * .58, 4.75 + v * 1.9, age);
        // 中心贯通仍是第一帧；宽光峰和余辉逐段向末端转移。
        float sweep = smoothstep(.08 + u * 1.6, 2.3 + u * 2.7, age);
        float lift = 1. + .092 * sin(u * 21. - age * 2.65) * v;
        float pulse = bell((u - .16 - age * .53) / .26);
        float width = mix(.046, .089, v) * (1. + .52 * blow + .12 * pulse) *
                      mix(1.09 - .34 * u, .73 + .56 * u, v) * (1. - sweep * (.49 + .19 * v));
        float endBloom = smoothstep(.67, 1., u) * (.6 + .85 * v);
        float shaft = safe * (1. + .29 * pulse + .32 * blow) * (.87 + .3 * energy) *
                      cut(1.2 + u * (1.1 + 1.1 * v), 5.3 + 2. * v + u * .69, age);
        float halfW = max(.65 * aa, mix(width * lift, min(width * lift, L.z * (.035 + .017 * v)), guard));
        float off = d / halfW;
        float fill = 1. - smoothstep(max(.0, halfW - aa), halfW + aa, d);
        fill = mix(fill, bell(off / .94), closeFade);
        float halo = 1. - .73 * nearEye;
        fx += shaft * (core * (fill * .78 + .64 * bell(off / .73)) + hue * .76 * bell(off / 1.68) +
                       halo * (hue * .36 * bell(off / 3.25) + outer * (.162 + .12 * blow) * bell(off / 7.8) +
                               outer * .053 * bell(off / (14. + endBloom * 5.))));
        float muzzle = (1.57 + .45 * v) * exp(-age * (.94 - .27 * v)) * cut(3., 6., age) * (1. - .12 * guard);
        fx += flare(r, depth, origin + normalize(delta) * .13, .295 + .17 * v + .077 * blow, muzzle, 1.);
        // 靶面短促白闪、紧随的暖色焦点各有独立包络。
        vec3 contact = goal + vec3(-.185, 0, 0);
        fx += flare(r, depth, contact, .195 + .185 * v + blow * .435,
                    (2.05 * blow + .91 * cut(1., 5.8 + 2. * v, age)) * (1. + .12 * v), 1.);
        fx += flare(r, depth, goal - vec3(.36, 0, 0), .59 + .24 * v + .19 * age,
                    blow * .36 * cut(.6, 3., age), .12);
        if (body > .5)
            fx += flare(r, depth, vec3(2.82, 1.68, 0.), .20 + .10 * v + .1 * blow,
                        1.25 * blow + .34 * cut(.2, 3., age), .84);
    }
    vec3 point = eye + r * depth;
    fx += bounce(point, info, bg);
    float shade = 1. - .19 * smoothstep(.32, 1.4, length((uv - .5) * vec2(2., 1.4)));
    vec3 lit = bg * shade + (1. - bg * shade) * (1. - exp(-fx * 1.28));
    result = vec4(lit, 1.);
}
