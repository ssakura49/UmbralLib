// 试验场只作可见面与深度输入。宏对应六组复现机位，世界单位一致。
uniform float day, wall, body, skill, stride, raise, water, scaleBody;
uniform vec3 target, owner, obstacle;
uniform float showOwner;
layout(location = 0) out vec4 base;
layout(location = 1) out vec4 depth;
// 静态试射场只在切换镜头或光照后生成。最近表面距离另存，装饰层共用同一遮挡测试。
vec3 inv, n;
float z = 150., mat = 0.;
vec3 tint;
void box(vec3 a, vec3 b, int m, vec3 c) {
    vec3 s = (a - eye) * inv, e = (b - eye) * inv, lo = min(s, e), hi = max(s, e);
    float t = max(lo.x, max(lo.y, lo.z));
    if (t < .001 || t >= z || t >= min(hi.x, min(hi.y, hi.z))) return;
    z = t;
    n = -sign(inv) * step(vec3(t - .00008), lo);
    mat = float(m);
    tint = c;
}
const vec3 stone = vec3(.33, .375, .445), edge = vec3(.425, .46, .515), slate = vec3(.185, .225, .295),
           gold = vec3(.64, .365, .13), metal = vec3(.16, .15, .185);
void pillar(vec3 p) {
    box(p + vec3(-.49, 0, -.49), p + vec3(.49, 5.85, .49), 2, stone);
    box(p + vec3(-.65, 0, -.65), p + vec3(.65, .46, .65), 2, edge);
    box(p + vec3(-.56, .46, -.56), p + vec3(.56, .7, .56), 2, slate);
    box(p + vec3(-.56, 3.43, -.56), p + vec3(.56, 3.65, .56), 2, slate);
    box(p + vec3(-.59, 3.65, -.59), p + vec3(.59, 3.75, .59), 3, gold);
    box(p + vec3(-.66, 3.75, -.66), p + vec3(.66, 4.02, .66), 2, edge);
    box(p + vec3(-.65, 5.72, -.65), p + vec3(.65, 6.05, .65), 2, edge);
}
void lamp(vec3 p) {
    box(p - vec3(.16, .24, .16), p + vec3(.16, .24, .16), 4, vec3(1., .68, .28));
    for (int i = 0; i < 2; i++) {
        float d = float(i) * .49;
        box(p + vec3(-.215, d - .30, -.215), p + vec3(.215, d - .19, .215), 3, metal);
        float x = float(i) * .30;
        box(p + vec3(x - .17, -.25, .15), p + vec3(x - .13, .25, .18), 3, gold);
    }
    box(p + vec3(-.1, .30, -.1), p + vec3(.1, .44, .1), 3, metal);
}
#ifdef RAYS
void gate(vec3 c) {
    box(c + vec3(-.74, 0, -.74), c + vec3(.74, .24, .74), 2, edge);
    box(c + vec3(-.55, .24, -.55), c + vec3(.55, .5, .55), 3, metal);
    box(c + vec3(-.40, .50, -.40), c + vec3(.40, 1.18, .40), 2, slate);
    box(c + vec3(-.42, .89, -.42), c + vec3(.42, .986, .42), 3, gold);
    box(c + vec3(-.62, 1.18, -.62), c + vec3(.62, 1.42, .62), 3, metal);
    box(c + vec3(-.5, 1.42, -.50), c + vec3(.5, 1.53, .50), 3, gold);
    box(c + vec3(-.41, 1.53, -.41), c + vec3(.41, 2.41, .41), 3, slate);
    box(c + vec3(-.51, 2.4, -.51), c + vec3(.51, 2.55, .51), 3, gold);
    box(c + vec3(-.39, 2.55, -.39), c + vec3(.39, 2.73, .39), 3, metal);
    box(c + vec3(.41, 1.69, -.30), c + vec3(.52, 2.31, .30), 3, metal);
    box(c + vec3(.52, 1.81, -.19), c + vec3(.595, 2.19, .19), 4, vec3(1., .64, .20));
    for (int i = 0; i < 2; i++) {
        float k = float(i) * .74;
        box(c + vec3(-.38, 1.57, k - .42), c + vec3(-.26, 2.44, k - .31), 3, gold);
    }
}
#endif
#if defined(RAYS) || defined(COLUMN)
// 方块人偶跟随脚底锚点。
void dummy() {
    vec3 p = target, iron = vec3(.53, .63, .74), cloth = vec3(.11, .34, .42), dark = vec3(.145, .19, .265);
    for (int i = 0; i < 2; i++) {
        float k = float(i) * .24;
        box(p + vec3(-.12, .02, k - .236), p + vec3(.12, .69, k - .008), 3, dark);
        box(p + vec3(-.16, 0, k - .238), p + vec3(.13, .195, k - .004), 3, metal);
        box(p + vec3(-.13, .74, k * 3. - .47), p + vec3(.13, 1.395, k * 3. - .25), 3, cloth);
        box(p + vec3(-.158, 1.19, k * 3. - .496), p + vec3(.16, 1.419, k * 3. - .226), 3, iron);
        box(p + vec3(-.15, .7, k * 3. - .48), p + vec3(.14, .88, k * 3. - .236), 3, metal);
    }
    box(p + vec3(-.142, .65, -.25), p + vec3(.14, 1.36, .25), 3, cloth);
    box(p + vec3(-.15, .665, -.26), p + vec3(.15, .744, .26), 3, gold);
    box(p + vec3(-.16, 1.06, -.265), p + vec3(.16, 1.355, .265), 3, iron);
    box(p + vec3(-.242, 1.36, -.24), p + vec3(.242, 1.84, .24), 3, dark);
    box(p + vec3(-.256, 1.465, -.19), p + vec3(-.23, 1.645, .19), 3, metal);
    box(p + vec3(-.26, 1.558, -.135), p + vec3(-.244, 1.60, .135), 3, vec3(.44, .97, 1.));
    box(p + vec3(-.26, 1.68, -.26), p + vec3(.263, 1.87, .26), 3, iron);
    box(p + vec3(-.268, 1.65, -.269), p + vec3(.27, 1.7, .269), 3, gold);
}
#else
#if defined(RUPTURE) || defined(SIGILS)
void guardBox(vec3 a, vec3 b, int m, vec3 c) {
    vec3 l = target + (a - target) * scaleBody * vec3(-1, 1, -1),
         h = target + (b - target) * scaleBody * vec3(-1, 1, -1);
    box(min(l, h), max(l, h), m, c);
}
#else
void guardBox(vec3 a, vec3 b, int m, vec3 c) {
    box(target + (a - target) * scaleBody, target + (b - target) * scaleBody, m, c);
}
#endif
void dummy() {
#ifdef EMISSION
    vec3 p = target, iron = vec3(.35, .389, .46),
         cloth = mix(vec3(.45, .125, .06), vec3(.119, .345, .195), skill), dark = vec3(.115, .13, .184),
         bronze = vec3(.62, .375, .14);
    vec3 hot = mix(vec3(1., .59, .11), vec3(.68, 1., .25), skill);
#else
    vec3 p = target, iron = vec3(.35, .389, .46), cloth = vec3(.125, .325, .45), dark = vec3(.115, .13, .184),
         bronze = vec3(.62, .375, .14);
    vec3 hot = vec3(.43, .94, 1.);
#endif
    for (int i = 0; i < 2; i++) {
        float k = float(i) * 2. - 1., dz = k * stride * .135;
        vec3 a = p + vec3(k * .151, 0, dz);
        guardBox(a + vec3(-.136, .01, -.13), a + vec3(.136, .74, .122), 3, dark);
        guardBox(a + vec3(-.141, .0, -.15), a + vec3(.14, .226, .179), 3, iron);
        guardBox(a + vec3(-.144, .30, -.136), a + vec3(.143, .351, .139), 3, bronze);
#if defined(RUPTURE) || defined(SIGILS)
        vec3 hand = p + vec3(.463 * k, 1.28, -dz + .07);
#else
        vec3 hand = p + vec3(.463 * k, 1.28 + raise * .185, -dz + .07 + raise * .18);
#endif
        guardBox(hand + vec3(-.145, -.41, -.138), hand + vec3(.145, .12, .14), 3, cloth);
        guardBox(hand + vec3(-.16, -.527, -.16), hand + vec3(.16, -.26, .193), 3, iron);
        guardBox(hand + vec3(-.17, -.335, -.17), hand + vec3(.17, -.289, .206), 3, bronze);
        guardBox(hand + vec3(-.122, -.573, -.121), hand + vec3(.122, -.53, .149), 3, dark);
        guardBox(hand + vec3(-.19, .002, -.213), hand + vec3(.192, .20, .222), 3, dark);
        guardBox(hand + vec3(-.20, .051, -.229), hand + vec3(.205, .102, .233), 3, bronze);
        guardBox(hand + vec3(-.16, .18, -.167), hand + vec3(.16, .249, .182), 3, iron);
        guardBox(p + vec3(k * .26 - .042, 1.75, -.065), p + vec3(k * .26 + .042, 2.045, .05), 3, bronze);
    }
    guardBox(p + vec3(-.281, .61, -.185), p + vec3(.281, 1.423, .185), 3, cloth);
    guardBox(p + vec3(-.288, .71, -.203), p + vec3(.288, .827, .203), 3, dark);
    guardBox(p + vec3(-.088, .71, .203), p + vec3(.088, .835, .226), 3, bronze);
    guardBox(p + vec3(-.307, 1.13, -.21), p + vec3(.307, 1.412, .21), 3, iron);
    guardBox(p + vec3(-.115, 1.066, .21), p + vec3(.115, 1.286, .236), 3, bronze);
    guardBox(p + vec3(-.052, 1.127, .235), p + vec3(.052, 1.232, .262), 4, hot);
    guardBox(p + vec3(-.244, 1.41, -.248), p + vec3(.244, 1.894, .248), 3, dark);
    guardBox(p + vec3(-.252, 1.53, -.255), p + vec3(.252, 1.839, .254), 3, iron);
    guardBox(p + vec3(-.238, 1.581, .252), p + vec3(.238, 1.729, .27), 3, metal * .4);
    guardBox(p + vec3(-.198, 1.619, .272), p + vec3(.198, 1.67, .285), 4, hot);
    guardBox(p + vec3(-.048, 1.536, .272), p + vec3(.048, 1.788, .298), 3, bronze);
    guardBox(p + vec3(-.275, 1.745, -.266), p + vec3(.275, 1.81, .291), 3, bronze);
    guardBox(p + vec3(-.26, 1.809, -.255), p + vec3(.26, 1.923, .259), 3, iron);
}
void caster() {
#if defined(RUPTURE) || defined(SIGILS)
    vec3 p = owner, ruby = vec3(.75, .28, .051), light = vec3(1., .79, .25);
#else
    vec3 p = owner, ruby = mix(vec3(.67, .046, .12), vec3(.346, .127, .57), skill),
         light = mix(vec3(1., .22, .38), vec3(.79, .51, 1.), skill);
#endif
    for (int i = 0; i < 2; i++) {
        float k = float(i) * 2. - 1.;
        vec3 a = p + vec3(k * .162, 0, 0);
        box(a + vec3(-.155, .01, -.176), a + vec3(.156, .72, .148), 3, metal);
        box(a + vec3(-.16, .15, -.177), a + vec3(.16, .205, .163), 3, gold);
#if defined(RUPTURE) || defined(SIGILS)
        vec3 hand = p + vec3(k * .476, 1.2 + raise * .535, .12 + .091 * raise);
#else
        vec3 hand = p + vec3(k * .476, 1.2, .12);
#endif
        box(hand + vec3(-.14, -.28, -.13), hand + vec3(.14, .246, .15), 3, slate);
        box(hand + vec3(-.138, -.24, .04), hand + vec3(.138, .064, .41), 3, metal);
        box(hand + vec3(-.153, -.19, .345), hand + vec3(.153, .04, .449), 3, gold);
        box(hand + vec3(-.101, -.16, .445), hand + vec3(.101, -.006, .475), 4, light);
        box(hand + vec3(-.194, .063, -.243), hand + vec3(.194, .35, .23), 3, ruby);
        box(hand + vec3(-.20, .224, -.251), hand + vec3(.2, .29, .232), 3, gold);
    }
    box(p + vec3(-.374, .28, -.206), p + vec3(.374, .86, .217), 3, ruby * .76);
    box(p + vec3(-.31, .7, -.23), p + vec3(.31, 1.49, .242), 3, ruby);
    box(p + vec3(-.323, .77, -.25), p + vec3(.323, .87, .253), 3, metal);
    box(p + vec3(-.18, .964, .241), p + vec3(.18, 1.335, .262), 3, slate);
    box(p + vec3(-.09, 1.04, .262), p + vec3(.09, 1.238, .282), 4, light);
    box(p + vec3(-.30, 1.47, -.231), p + vec3(.30, 2.007, .28), 3, ruby);
    box(p + vec3(-.23, 1.505, .28), p + vec3(.23, 1.924, .295), 3, metal * .38);
    box(p + vec3(-.196, 1.703, .295), p + vec3(.196, 1.752, .307), 4, light);
    box(p + vec3(-.048, 1.89, .28), p + vec3(.048, 2.078, .296), 3, gold);
}
#endif
void hall() {
#if !defined(RAYS) && !defined(COLUMN) && !defined(EMISSION)
    if (showOwner > .5) caster();
#endif
    if (body > .5) dummy();
#if defined(RAYS) || defined(COLUMN)
    box(vec3(-18, -1, -11), vec3(7.63, 0, 22), 1, stone);
#else
    box(vec3(-26, -1, -15), vec3(24, 0, 37), 1, stone);
#endif
    box(vec3(-18, 0, -7.4), vec3(7.72, 3.3, -7), 2, slate);
    box(vec3(-18, 0, -7.), vec3(7, .47, -6.72), 2, stone);
    box(vec3(-18, 3.12, -7.2), vec3(7.1, 3.38, -6.85), 2, stone);
    box(vec3(-18, 5.51, -7.5), vec3(7.1, 5.92, -6.8), 2, stone);
    box(vec3(-18, 5.41, -7.), vec3(7.1, 5.54, -6.86), 3, gold * .63);
    for (int i = 0; i < 6; i++) {
        float x = float(i) * 4. - 13.6;
        pillar(vec3(x, 0, -6.55));
        lamp(vec3(x, 2.87, -5.88));
        if (i < 5) {
            box(vec3(x + .48, 0, -7.01), vec3(x + 3.55, 2.47, -6.89), 2, stone * .68);
            box(vec3(x + .45, 5.12, -7), vec3(x + .98, 5.56, -6.54), 2, stone);
            box(vec3(x + 3.0, 5.12, -7), vec3(x + 3.55, 5.56, -6.54), 2, stone);
            box(vec3(x + .42, 2.42, -7), vec3(x + 3.58, 2.54, -6.55), 2, stone);
        }
    }
    box(vec3(6.7, 0, -7), vec3(7.63, 6.3, 20), 2, stone * .82);
    box(vec3(6.35, 0, -7), vec3(6.71, .38, 20), 2, edge);
    box(vec3(6.5, 3.54, -7), vec3(6.71, 3.72, 20), 2, edge);
    box(vec3(6.4, 5.62, -7), vec3(6.75, 6.4, 20), 2, slate);
    for (int i = 0; i < 4; i++) {
        float k = float(i) * 5. - 2.5;
        pillar(vec3(6.46, 0, k));
        lamp(vec3(5.78, 2.86, k));
    }
#ifdef RAYS
    // 射击台与校准靶。撞点取墙面实体的正面。
    gate(vec3(-6.6, 0, 0));
    box(vec3(6.62, .42, -1.1), vec3(6.71, 2.66, 1.1), 3, metal);
    box(vec3(6.59, .51, -1.01), vec3(6.64, 2.57, 1.01), 5, vec3(.31, .24, .22));
#else
    // 天井两侧的砌石立柱可作为尺度参照。
    for (int j = 0; j < 2; j++) {
        float x = -5.6 + float(j) * 10.;
        box(vec3(x - .5, 5.9, -7.1), vec3(x + .5, 8.95, -6.18), 2, slate);
        box(vec3(x - .61, 8.88, -7.25), vec3(x + .61, 9.3, -6.08), 2, edge);
        box(vec3(x - .41, 9.3, -7.), vec3(x + .41, 9.46, -6.3), 3, gold);
        lamp(vec3(x, 9.78, -6.65));
    }
#endif
    box(vec3(-14, 0, -7), vec3(-13.55, 6.3, 23), 2, stone * .75);
    for (int i = 0; i < 5; i++) {
        float k = float(i) * 4. - 5.5;
        pillar(vec3(-13.35, 0, k));
        lamp(vec3(-12.7, 2.8, k));
    }
    if (wall > .5) pillar(obstacle);
}
vec3 sky(vec3 r) {
    vec2 s = vec2(atan(r.x, r.z), r.y);
    float a = floor(s.x * 64.);
    float h = .087 + .04 * sin(a * .1) + .023 * hash(vec2(a, 18)) + .035 * sin(a * .22);
    vec3 c = mix(vec3(.21, .36, .54), vec3(.08, .15, .28), smoothstep(.0, .3, s.y));
    if (day > .5) c = vec3(.78, .865, .93) - vec3(.49, .32, .11) * smoothstep(.015, .42, s.y);
#ifndef RAYS
    if (day < .5) {
        vec2 tile = vec2(s.x * 150., s.y * 160.);
        float stars = hash(floor(tile));
        if (stars > .994)
            c += vec3(.87, .95, 1.) * bell(length(fract(tile) - .5) * 6.) * (.45 + .43 * sin(stars * 987.));
        c += vec3(.025, .096, .09) * bell((s.y - .32 + sin(4. * s.x) * .23) * 3.);
    }
#endif
    if (s.y < h) c = mix(vec3(.13, .20, .29), vec3(.4, .52, .66), day);
    return c;
}
void main() {
    vec3 r = dir();
    inv = 1. / (r + vec3(.00000013));
    hall();
    vec3 p = eye + z * r;
    vec2 cell = abs(n.y) > .5 ? p.xz : vec2(abs(n.x) > .5 ? p.z : p.x, p.y);
    vec2 px = floor(cell * 16.);
    float g = hash(px);
    float noise = (g - .5) * .14 + (hash(floor(px / 2.)) - .5) * .1;
    vec3 c = tint;
    vec2 row = cell;
    if (mat < 2.5) {
        if (mat == 2.) {
            row.y *= 2.;
            row.x += mod(floor(row.y), 2.) * .5;
        }
        vec2 f = fract(row), d = min(f, 1. - f) / vec2(1., mat == 2. ? 2. : 1.);
        float seam = min(d.x, d.y);
        float block = hash(floor(row));
        c *= .88 + noise + .22 * (block - .5);
        c *= mix(.51, 1., smoothstep(.001, .019, seam));
        if (f.y > .935 && f.y < .98 && mat == 2.) c *= 1.2;
        if (mat == 1.) {
#ifdef RAYS
            float line = abs(abs(p.z) - .98);
            float dash = abs(fract(p.x + .5) - .5);
            if (line < .054 || (dash < .038 && abs(p.z) < 1. && abs(p.z) > .72)) c = mix(c, gold, .57);
#endif
#if defined(RAYS) || defined(COLUMN)
            if (abs(p.z) > 3.98 && abs(p.z) < 4.16) c = slate;
#else
            if (abs(p.z) > 3.98 && abs(p.z) < 4.16) c *= .83;
#endif
            c *= .74 + .24 * smoothstep(0., 1., min(6.7 - p.x, p.z + 7.));
        }
    } else if (mat == 3.)
        c *= .98 + noise;
    if (mat == 5.) {
        vec2 uv = floor((cell - vec2(0, 1.54)) * 16. + .5) / 16.;
        float k = length(uv);
        c *= .78 + noise + .12 * hash(vec2(floor(cell.x * 6.), 1.));
        if (abs(k - .8) < .044 || abs(k - .40) < .032 || k < .16) c = gold * .92;
        if (max(abs(uv.x), abs(uv.y)) > .94) c = gold * .69;
    }
    float key = max(0., dot(n, normalize(vec3(-.55, 1., .65))));
    float occ = .70 + .30 * smoothstep(0., .64, p.y);
    if (n.y > .5) occ = 1.;
    float shade = .48 + .42 * key;
    vec3 illumination = mix(vec3(.68, .77, .98), vec3(1.14, 1.18, 1.18), day) * shade;
    if (day > .5) {
        float lit = step(-5.7, p.z + .9 * p.y) *
                    smoothstep(-.04, .04, sin((p.x - p.z * .46 + p.y * .35) * 1.57) - .05);
        illumination += vec3(.34, .29, .20) * lit * key;
    }
    vec3 result = c * illumination * occ;
#ifdef RAYS
    if (mat == 1.) {
        vec2 q = p.xz - vec2(-6.6, 0);
        result *= 1. - .37 * bell(length(q * vec2(.67, 1.1)));
    }
#elif defined(COLUMN)
    if (mat == 1.) {
        vec2 q = p.xz - target.xz;
        result *= 1. - body * .65 * bell(length(q * vec2(.52, 1.15)) / .48);
    }
#else
    if (mat == 1.) {
        vec2 q = p.xz - target.xz;  // 平面水面只验证底色对比与贴面光的可读性，不模拟游戏的透明通道。
        if (water > .5) {
            vec2 tile = floor(p.xz * 16.) / 16.;
            float wave = sin(tile.x * 3. + tile.y * 7.) * .5 + .5 * sin(tile.x * 1.62 - tile.y * 4.7);
            float caustic = smoothstep(.65, .83, wave) * .16 +
                            smoothstep(.79, .991, hash(floor(tile * vec2(2., 4.)))) * .087;
            result = mix(vec3(.029, .15, .245), vec3(.067, .395, .53), day) +
                     vec3(.42, .81, .94) * (.055 * wave + .065 * g + caustic);
        }
#ifndef EMISSION
        result *= 1. - showOwner * .66 * bell(length((p.xz - owner.xz) * vec2(.72, 1.13)) / .53);
#endif
        result *= 1. - body * .65 * bell(length(q * vec2(.52, 1.15)) / (.48 * scaleBody));
    }
#endif
    vec3 pos = vec3(6.46, 2.86, clamp(floor(p.z / 5.) * 5. + 2.5, -2.5, 12.5));
    pos.x = 5.78;
    for (int i = 0; i < 3; i++) {
        if (i == 1) pos = vec3(clamp(floor((p.x + 15.6) / 4.) * 4. - 13.6, -13.6, 6.4), 2.87, -5.88);
        if (i == 2) pos = vec3(-12.7, 2.8, clamp(floor((p.z + 7.5) / 4.) * 4. - 5.5, -5.5, 10.5));
        vec3 delta = pos - p;
        result += vec3(.57, .255, .073) * (.22 + .78 * max(0., dot(n, normalize(delta)))) /
                  (1. + dot(delta, delta) * 2.7);
        vec3 v = pos - eye;
        float d = dot(v, r);
        if (d > 0. && d <= z + .4) result += vec3(.22, .09, .03) * bell(length(v - r * d) / .45);
    }
    if (mat == 4.) result = tint;
    result = mix(result, mix(vec3(.135, .195, .266), vec3(.54, .66, .8), day), .45 * smoothstep(9., 34., z));
    if (mat == 0.) result = sky(r);
    base = vec4(result, 1.);
    float enc = clamp(z / 160., 0., .99999);  // 深度的剩余两通道分别存表面方向与材质反射率，天空无受光。
    float face = (n.x > .5 ? 1. : n.x < -.5 ? 2. : n.y > .5 ? 3. : n.y < -.5 ? 4. : n.z > .5 ? 5. : 6.);
    depth = vec4(floor(enc * 255.) / 255., fract(enc * 255.), face / 255.,
                 mat == 0. ? 0. : clamp(dot(c, vec3(.8, 1., .6)), .16, 1.));
}
