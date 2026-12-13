uniform sampler2D tex, dep, grain;
uniform vec3 origin, owner, target;
uniform float tick, fade, guard, front, lighting, runes, quiet, wall;
out vec4 result;
// 由固定种子的随机数表插值得到连续三维扰动，数据在页面启动时生成。
float noise3(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3. - 2. * f);
    vec2 cell = i.xy + vec2(37., 17.) * i.z + f.xy;
    vec2 z = textureLod(grain, (cell + .5) / 256., 0.).rg;
    return mix(z.r, z.g, f.z);
}
float clouds(vec3 p) {
    float a = noise3(p);
    p = p.yzx * 2.17 + vec3(-3.1, 1.7, 4.9);
    float b = noise3(p);
    return .57 * a + .289 * b + .141 * noise3(p.zxy * 2.18);
}
float line(float a, float w, float px) {
    return 1. - smoothstep(w, w + px, abs(a));
}
float safe(float d) {
    return 1. - guard * .79 * cut(.23, 2.35, d);
}
vec3 normal(float id) {
    return id == 1.   ? vec3(1, 0, 0)
           : id == 2. ? vec3(-1, 0, 0)
           : id == 3. ? vec3(0, 1, 0)
           : id == 4. ? vec3(0, -1, 0)
           : id == 5. ? vec3(0, 0, 1)
                      : vec3(0, 0, -1);
}
// 立柱后方接收面不做穿墙受光。
float litSide(vec3 a, vec3 b) {
    if (wall < .5) return 1.;
    vec3 c = vec3(-5., 0., 5.75);
    vec2 v = b.xz - a.xz;
    float h = clamp(dot(c.xz - a.xz, v) / max(.0001, dot(v, v)), .0, 1.);
    vec2 q = abs(a.xz + h * v - c.xz);
    return smoothstep(.48, .65, max(q.x, q.y));
}
// 裂纹锚定世界坐标。泰森多边形的两条最近边界负责断面，贯穿主缝负责传播方向。
const vec3 honey = vec3(1., .49, .058), golden = vec3(1., .754, .279), ember = vec3(1., .212, .025),
           core = vec3(1., .938, .691);
vec2 fractured(vec2 p, float id) {
    vec2 base = floor(p), f = fract(p);
    float a = 10., b = 10.;
    for (int k = -1; k < 2; k++)
        for (int j = -1; j < 2; j++) {
            vec2 d = vec2(float(j), float(k)), h = base + d + id;
            vec2 off = .13 + .74 * vec2(hash(h), hash(h + 91.7));
            vec2 r = d + off - f;
            float v = dot(r, r);
            b = min(b, max(a, v));
            a = min(a, v);
        }
    return vec2(sqrt(b) - sqrt(a), sqrt(a));
}
float seam(float z) {
    float k = floor(z * 2.8);
    return .49 * (mix(hash(vec2(k, 17.)), hash(vec2(k + 1., 17.)), fract(z * 2.8)) - .5);
}
// 环的几何半径只取 1.3 格。待机轮廓保持低亮；各点爆发后独立维持到最后一次判伤。
float contactArc(vec2 p, float i, float a) {
    float insideL = i > 0. ? cut(1.18, 1.39, length(p + vec2(0, 1.75))) : 0.;
    float insideR = i < 7. ? cut(1.18, 1.39, length(p - vec2(0, 1.75))) : 0.;
    float left = insideL * cut(7.66, 9.46, a);
    float right = insideR * (cut(-1.66, .45, a) + smoothstep(3.05, 4.87, a));
    return 1. - .955 * max(left, right);
}
// 线芯固定在 1.3 格；内侧做间断的熔金刻痕。只降低亮度、削短残弧，不收缩判定圈。
vec3 etched(vec2 p, float i, float a, float r, float aa, float charge, float stage) {
    float d = r - 1.3;
    if (abs(d) > .34) return vec3(0);
    vec2 u = p / max(.01, r);
    float t = atan(u.x, u.y + .0001), v = t * 3.8197186 + .21 * i;
    float f = fract(v) - .5;
    float metal = noise3(vec3(u * 4.14, i + 18.));
    float grain = noise3(vec3(u * 9.12, i + 16.));
    float seamMask = smoothstep(.10, .52, metal + .11 * grain);
    float k = .37 + .63 * seamMask;
    float warmth = smoothstep(-8., 0., a) * cut(2.1, 12.96, a);
    float linger = cut(11.62 + grain * 1.16, 12.91 + grain * 1.57, a);
    float emberTail = cut(12.24 + metal * .95, 13.79 + 1.92 * metal, a);
    // 内侧有长短不一的断口，外侧用薄光保留精确范围。每个碎段分别熄灭。
    float cutmark = smoothstep(.021, .136, abs(f + .27 + .079 * metal));
    float nick = mix(.38, 1., cutmark) * (.55 + .53 * smoothstep(.22, .68, grain));
    float tip = (bell(d / (.010 + .74 * aa)) + .17 * bell(d / (.034 + aa))) * nick;
    float halo = bell(d / .107) * (.13 + .09 * metal);
    float chipped = bell((d + .046 + .023 * grain + .032 * abs(f)) / (.009 + aa * .87));
    float gaps = smoothstep(.32, .70, grain + .27 * metal);
    float arc = chipped * (.12 + .88 * gaps) * cut(.12, .47, abs(f)) * .88;
    float notch = cut(.026, .053 + aa * .77, abs(f) * .34);
    float notchPath = abs(.34 * (f + .27) - .45 * d);
    float jaw = bell(notchPath / (.009 + aa * .59)) * smoothstep(-.159, -.044, d) * cut(-.024, .003, d) *
                (.51 + .72 * metal);
    float power = .31 + .76 * charge + .67 * stage;
    vec3 hue = mix(honey, golden, .75 * charge + .18 * warmth);
    float band = (tip * (.77 + .30 * k) + halo) * power * linger;
    float inward = bell((d + .24 * (1. - charge)) / (.016 + aa)) * charge * (.25 + .59 * gaps) * notch;
    vec3 color = hue * band + mix(ember, golden, .34 + .42 * warmth) *
                                  ((jaw + arc) * (.32 + .56 * warmth + .61 * stage) * emberTail + inward);
    return color * contactArc(p, i, a) * max(runes, quiet);
}
// 退火使用落点自身年龄。裂纹的种子和坐标不变，只把断面宽度与热芯逐渐收回石面。
vec4 healedGround(vec2 p, float i, float a, float r, float aa) {
    float x = i + 1., z = p.y + 1.75 * x, feed = smoothstep(-2.3, .8, tick - 1.38 * x);
    if (feed < .001 || r > 1.62 || a >= 21.65) return vec4(0);
    float wind = smoothstep(-8., 0., a), hot = step(0., a), charge = wind * (1. - hot),
          flame = hot * cut(0., 4.4, a);
    float mask = cut(1.21, 1.3, r), stage = hot * (.59 + .41 * cut(3., 13., a));
    vec3 edge = etched(p, i, a, r, aa, charge, stage);
    if (r > 1.32) return vec4(edge * feed, 0.);
    vec2 flow = vec2(p.x, z) * vec2(2.06, 2.67);
    vec2 bend = vec2(noise3(vec3(flow * 1.29, 11.8)), noise3(vec3(flow * 1.2, 8.4))) - .5;
    vec2 q = fractured(flow + .48 * bend + vec2(.37, .29) * p.y, 0.);
    float shard = noise3(vec3(p.x * 2.2, z * 1.7, 31.));
    float f = .5 + .5 * noise3(vec3(p * 4.11, x));
    // 分叉先从外沿和细小末梢愈合，中轴按冲击波的行进方向抚平。
    float endBranch = 14.9 + 3.15 * cut(.12, 1.29, r) + 1.56 * (shard - .45) + .49 * bend.x;
    float endSpine = 19.32 + 1.68 * clamp(p.y, -1., 1.) + .61 * bend.y;
    float branch = cut(endBranch - 3.08, endBranch, a), mainLine = cut(endSpine - 3.57, endSpine, a);
    float cool = smoothstep(11.49, 15.26, a);
    float v = p.x - seam(z) - .31 * seam(z * 3.19), spineW = .22 + .78 * mainLine;
    float spine = bell(v / (.018 * spineW + aa * .87)) + .31 * bell(v / (.119 * spineW));
    float fissure = bell(q.x / (.035 * branch + aa * 1.21)) + .27 * bell(q.x / (.036 + .091 * branch));
    float veins = fissure * (.31 + .69 * bell(r / .88)) * smoothstep(.19, .64, shard) * (.56 + .56 * f) *
                  smoothstep(.02, .58, q.y + .15);
    float along = bell((z - 1.75 * (tick - 23.) / 4.) / 1.43) * cut(-2., -.05, a);
    float lineOn = spine * (.52 + .44 * charge + .16 * stage) * cut(.77, .98, abs(p.y));
    vec3 cold = honey * (.056 + .11 * charge + .23 * stage) + ember * .25 * stage;
    vec3 side = (cold + golden * along + stage * honey * .84) * veins;
    vec3 spineLight = golden * lineOn + stage * ember * spine * .48;
    float soft = stage * cut(8., 13.62, a);
    float heat = bell(r / (.41 + .31 * cut(1., 4., a))),
          ripple = 1.31 * (1. - pow(max(0., 1. - a * .251), 2.));
    vec3 flash = ember * .18 * along + ember * stage * .19 * veins * branch * cut(10., 14., a) +
                 soft * (ember * .28 * bell(r / .92) + golden * heat * .31);
    flash += charge * (golden * (.47 * veins + .51 * spine) * cut(wind + .06, wind + .51, r / 1.3) +
                       honey * .162 * bell(r / .74));
    flash += flame * (core * (heat * 2.65 + .93 * veins) + honey * .75 * bell((r - ripple) / .2));
    // 余温从金色转为暗红；最后只留下细窄的石缝阴影，再恢复原有地砖。
    vec3 heatTint = mix(vec3(1.), vec3(.22, .069, .03), cool);
    vec3 cracks = heatTint * (side * branch + spineLight * mainLine);
    float mark = bell(q.x / (.026 + .078 * branch + aa)) * branch * .64 * shard +
                 bell(v / (.013 + .055 * mainLine + aa * .6)) * mainLine * cut(.8, 1., abs(p.y));
    float scar = clamp(mark * .63, 0., .81) * smoothstep(13.22, 16.21, a);
    return vec4(feed * (edge + mask * (cracks + flash)), scar * mask * feed);
}
// 重心压在地面，只有头两刻有白金爆芯。尘浪受深度裁剪，各段独立退场。
vec4 plume(vec3 rel, vec3 rd, float depth, float a, float i) {
    if (a < 0. || a > 14.) return vec4(0);
    float ra = 1.93;
    vec3 center = vec3(0, .57, 0) - rel;
    float at = dot(center, rd), dd = ra * ra - dot(center, center) + at * at;
    if (dd <= 0.) return vec4(0);
    float lo = max(.06, at - sqrt(dd)), hi = min(depth, at + sqrt(dd));
    float ground = (.016 - rel.y) / (rd.y + .000001), top = (2.1 - rel.y) / (rd.y + .000001);
    lo = max(lo, min(ground, top));
    hi = min(hi, max(ground, top));
    if (hi <= lo) return vec4(0);
    float dt = (hi - lo) / 17., rise = smoothstep(-.22, 2.1, a), glare = cut(.02, 2.74, a),
          dust = smoothstep(.15, 1.82, a) * cut(4., 13.94, a);
    float trans = 1.;
    vec3 sum = vec3(0);
    float spread = .29 + 1.21 * (1. - exp(-a * .278));
    float seed = hash(vec2(i, 8.3)) * 41.;
    for (int j = 0; j < 17; j++) {
        float dist = lo + dt * (float(j) + .42 + .16 * hash(gl_FragCoord.xy));
        vec3 v = rel + rd * dist;
        float r = length(v.xz);
        vec2 u = v.xz / max(r, .001);
        float off = r - spread;
        if (v.y > 1.66 || r > 1.9) continue;
        float n = clouds(vec3(u * 1.52 + seed + .6 * v.xz, off * 2.43 - v.y * 2.06 + a * .114));
        float charge = glare * bell(r / (.58 + .21 * rise)) * bell((v.y - .082) / (.242 + .74 * rise * n)) *
                       (.17 + 2.25 * n);
        float fume = dust * bell((off + .51 * (n - .42)) / .415) *
                     bell((v.y - .033 - .19 * rise - .18 * (n - .37)) / (.098 + .54 * n)) *
                     smoothstep(.23, .67, n) * cut(1.54, 1.86, r);
        float rip = glare * bell((r - .23 - .69 * a + .27 * n) / .224) * bell(v.y / .18);
        float spray =
            cut(1., 5., a) * rise * bell(r / .58) * bell((v.y - .44) / .61) * smoothstep(.41, .76, n);
        vec3 col = mix(vec3(.41, .34, .266), vec3(1.13, .576, .156), cut(1., 6., a));
        sum += trans * dt * safe(dist) *
               (fume * col * 3.08 + charge * (core * 1.45 + honey * 1.72) + rip * golden * 1.51 +
                spray * honey * 1.82);
        trans *= exp(-dt * (fume * 4.26 + charge * .88));
    }
    return vec4(sum, 1. - trans);
}
void main() {
    vec2 uv = gl_FragCoord.xy / size;
    vec3 scene = texture(tex, uv).rgb;
    vec4 enc = texture(dep, uv);
    float depth = (enc.r + enc.g / 255.) * 160.;
    vec3 ray = dir(), world = eye + ray * depth;
    if (fade <= .0001) {
        result = vec4(scene, 1.);
        return;
    }
    vec3 norm = normal(floor(enc.b * 255. + .5));
    bool surface = enc.a > .001, ground = surface && norm.y > .5 && world.y < .013;
    vec3 add = vec3(0);
    float cover = 0.;
    float protectedView = 1. - front * guard * .41 * cut(.0, .72, length(uv - .5));
    float bright = lighting * (1. - quiet);
    float aa = clamp(depth * lens / size.y * 1.48 / max(.1, abs(ray.y)), .006, .055);
    for (int j = 0; j < 8; j++) {
        float i = float(j), a = tick - 28. - 4. * i;
        vec3 c = origin + vec3(0, 0, 1.75 * (i + 1.));
        vec3 delta = world - c;
        float r = length(delta.xz);
        if (ground && r < 1.64) {
            {
                vec4 rock = healedGround(delta.xz, i, a, r, aa);
                add += rock.rgb;
                cover = 1. - (1. - cover) * (1. - rock.a);
            }
        }
        if (a >= 0. && a < 14.) {
            if (bright > .0 && surface && r < 3.7) {
                vec3 q = c + vec3(0, .48, 0) - world;
                float weight = bell(length(q) / 1.81) * (.128 * cut(3., 13., a) + 1.11 * cut(.2, 3.7, a));
                add += bright * litSide(world, c) * honey * weight *
                       (.21 + .79 * max(0., dot(norm, normalize(q))));
            }
            if (quiet < .5) {
                vec4 cloud = plume(eye - c, ray, depth, a, i);
                add += cloud.rgb;
                cover = 1. - (1. - cover) * (1. - cloud.a);
            }
        }
    }
    vec3 q = world - origin;
    float prep = smoothstep(0., 18.5, tick) * cut(19., 24., tick);
    float tap = smoothstep(18.8, 20., tick) * cut(20., 23.3, tick);
    if (ground) {
        float r = length(q.xz), theta = atan(q.z, q.x + .0001);
        add +=
            honey * (.38 * prep * bell((r - .54) / .094) * (.63 + .37 * sin(5. * theta + tick * .25)) +
                     tap * (1.36 * bell(r / .61) + .42 * bell((r - .36 - max(0., tick - 20.) * .24) / .077)));
        add += golden * bell((q.x - seam(q.z) - .31 * seam(q.z * 3.19)) / .035) * smoothstep(.26, .54, q.z) *
               cut(.89, 1.19, q.z) * prep;
    }
    if (bright > 0. && surface) {
        add +=
            honey * prep * .45 * bell(length(world - owner - vec3(0, 1., 0)) / .97) * litSide(world, owner);
    }
    // 叠加时柔和压缩峰值，近端不冲白。
    float v = fade * protectedView;
    vec3 lum = add * v;
    lum = lum / (1. + .29 * lum);
    lum = min(lum, vec3(.83)) + .169 * (1. - exp(-max(vec3(0), lum - .83) * 5.92));
    result = vec4(scene * (1. - fade * cover) + lum, 1.);
}
