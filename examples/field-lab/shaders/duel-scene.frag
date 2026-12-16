#version 300 es
#include "scene-space.glsl"
uniform float day, wall, body, skill, stride, raise, water, scaleBody, roof;
uniform vec3 roofAt;
uniform vec3 target0, target1, target2, target3, owner, obstacle;
vec3 target;
uniform float showOwner;
layout(location = 0) out vec4 base;
layout(location = 1) out vec4 depth;
// 静态试射场只在切换镜头或光照后生成。最近表面距离另存，装饰层共用同一遮挡测试。
vec3 inv, n, rayEye;
float z = 150., mat = 0.;
vec3 tint;
#define boxOrigin rayEye
#include "scene-stone.glsl"
#undef boxOrigin
void guardBox(vec3 a, vec3 b, int m, vec3 c) {
    box(target + (a - target) * scaleBody, target + (b - target) * scaleBody, m, c);
}
#include "scene-figure.glsl"

// 原创浮空铁卫：同一副肩甲、面具与胸前晶核，用于比较四种防护。
uniform float yaw;
mat2 turn(float a) {
    float c = cos(a), s = sin(a);
    return mat2(c, -s, s, c);
}
uniform float fall, vanish;
// 预览用的普通亡灵人形：身高约 1.95 格；召唤者与援军共用几何。
void walker(vec3 root, float ang, float slump) {
    vec3 d = dir(), v = root + vec3(0, 1., 0) - eye;
    if (length(v - dot(d, v) * d) > 2.24)
        return;
    float old = z;
    vec3 keep = inv;
    rayEye = eye - root;
    rayEye.xz = turn(-ang) * rayEye.xz;
    d.xz = turn(-ang) * d.xz;
    float roll = 1.56 * slump;
    rayEye.y -= .26 * slump;
    rayEye.xy = turn(-roll) * rayEye.xy;
    d.xy = turn(-roll) * d.xy;
    inv = 1. / (d + vec3(.0000001));
    vec3 skin = vec3(.406, .58, .391), shirt = vec3(.151, .514, .529), jeans = vec3(.253, .283, .452),
         dark = vec3(.097, .123, .155), rag = vec3(.27, .345, .362), sash = vec3(.446, .284, .184);
    // 右侧靶穿灰蓝板甲，和左侧青衣的能力携带者区分。
    if (root.x > .3) {
        skin = vec3(.68, .531, .405);
        shirt = vec3(.403, .485, .613);
        jeans = vec3(.28, .186, .222);
        box(vec3(-.269, .87, -.167), vec3(.269, 1.427, .166), 3, shirt);
        box(vec3(-.272, .978, -.174), vec3(.272, 1.02, .174), 3, rag);
        box(vec3(-.272, 1.205, -.174), vec3(.272, 1.229, .174), 3, rag);
        box(vec3(-.265, 1.77, -.268), vec3(.265, 1.975, .268), 3, dark);
        box(vec3(-.273, 1.758, -.275), vec3(.273, 1.808, .275), 3, shirt);
    }
    box(vec3(-.255, .72, -.134), vec3(.255, 1.46, .134), 3, shirt);
    box(vec3(-.26, .716, -.136), vec3(.26, .844, .136), 3, sash);
    box(vec3(-.068, .717, .14), vec3(.068, .839, .147), 3, vec3(.81, .58, .28));
    box(vec3(-.25, 1.451, -.25), vec3(.25, 1.95, .25), 3, skin);
    box(vec3(-.125, 1.522, .25), vec3(.125, 1.577, .26), 3, skin * .59);
    box(vec3(-.0625, 1.576, .25), vec3(.0625, 1.704, .271), 3, skin * .72);
    box(vec3(-.19, 1.827, .25), vec3(-.065, 1.95, .252), 3, skin * .79);
    box(vec3(.126, 1.76, .25), vec3(.25, 1.888, .252), 3, skin * .9);
    for (int i = 0; i < 2; i++) {
        float x = float(i) * 2. - 1.;
        vec3 a = vec3(x * .37, 1.32, 0);
        if (root.x > .3) {
            // 甲士垂臂，将正面护甲留给裂口和火星。
            box(a + vec3(-.118, -.585, -.135), a + vec3(.118, .12, .097), 3, skin);
            box(a + vec3(-.134, -.172, -.16), a + vec3(.134, .13, .121), 3, shirt);
            box(a + vec3(-.126, -.412, -.143), a + vec3(.126, -.255, .108), 3, dark);
        } else {
            box(a + vec3(-.122, -.12, -.126), a + vec3(.122, .12, .607), 3, skin);
            box(a + vec3(-.126, -.127, -.131), a + vec3(.126, .127, .137), 3, shirt);
            box(a + vec3(-.124, -.123, .33), a + vec3(.124, .123, .401), 3, skin * .74);
        }
        vec3 leg = vec3(x * .125, 0, x * .072);
        box(leg + vec3(-.122, 0, -.122), leg + vec3(.122, .72, .122), 3, jeans);
        box(leg + vec3(-.125, 0, -.129), leg + vec3(.125, .116, .14), 3, dark);
        vec3 e = vec3(x * .126, 1.671, .251);
        box(e - vec3(.066, .035, 0), e + vec3(.066, .035, .01), 3, dark);
        box(e - vec3(.027, .026, -.012), e + vec3(.027, .026, .016), 4, vec3(.86, .72, .31));
    }
    if (z < old) {
        n.xy = turn(roll) * n.xy;
        n.xz = turn(ang) * n.xz;
    }
    inv = keep;
    rayEye = eye;
}
float sourceDepth = 0.;
void hall() {
    if (showOwner > .5 && (vanish <= 0. || hash(floor(gl_FragCoord.xy / 4.)) > vanish)) {
        walker(owner, yaw, fall);
        sourceDepth = z;
    }
    if (body > .5) {
        for (int i = 0; i < 4; i++) {
            target = i == 0 ? target0 : i == 1 ? target1 : i == 2 ? target2 : target3;
            if (target.y < -4.)
                continue;
            vec3 delta = target + vec3(0, 1, 0) - eye;
            float front = dot(delta, dir());
            if (front > 0. && length(delta - front * dir()) < 1.39)
                walker(target, -.71, 0.);
        }
    }
    target = target0;
    box(vec3(-36, -1, -32), vec3(36, 0, 37), 1, stone);
    box(vec3(-25, 0, -22.5), vec3(24, 3.2, -22.0), 2, slate);
    box(vec3(-25, 4.6, -22.5), vec3(24, 5.0, -21.8), 2, slate);
    box(vec3(-24.4, 0, -22), vec3(-23.9, 4.2, 23), 2, stone);
    box(vec3(23.6, 0, -22), vec3(24.1, 4.2, 23), 2, stone);
    for (int i = 0; i < 9; i++) {
        float x = 5.5 * float(i) - 22.;
        pillar(vec3(x, 0, -21.7));
        lamp(vec3(x, 2.86, -21.1));
    }
    for (int i = 0; i < 7; i++) {
        float h = 6. * float(i) - 18.;
        pillar(vec3(-23.6, 0, h));
        pillar(vec3(23.35, 0, h));
    }
    if (raise > .5)
        box(roofAt + vec3(-1.06, 0, -.96), roofAt + vec3(1.06, 2.77, .96), 2, stone);
    if (wall > .5)
        pillar(obstacle);
    if (roof > .5)
        box(roofAt + vec3(-1.12, 1.91, -1.07), roofAt + vec3(1.12, 2.14, 1.07), 2, slate);
}
#include "scene-sky.glsl"

void main() {
    vec3 r = dir();
    inv = 1. / (r + vec3(.00000013));
    rayEye = eye;
    hall();
    vec3 p = eye + z * r;
    vec3 local = p, faceN = n;
    if (z == sourceDepth) {
        local -= owner;
        local.xz = turn(-yaw) * local.xz;
        faceN.xz = turn(-yaw) * n.xz;
    }
    vec2 cell = abs(faceN.y) > .5 ? local.xz : vec2(abs(faceN.x) > .5 ? local.z : local.x, local.y);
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
        if (f.y > .935 && f.y < .98 && mat == 2.)
            c *= 1.2;
        if (mat == 1.) {
            if (abs(p.z) > 3.98 && abs(p.z) < 4.16)
                c *= .83;
            c *= .74 + .24 * smoothstep(0., 1., min(16.7 - p.x, p.z + 12.));
        }
    } else if (mat == 3.)
        c *= .98 + noise;
    if (mat == 5.) {
        vec2 uv = floor((cell - vec2(0, 1.54)) * 16. + .5) / 16.;
        float k = length(uv);
        c *= .78 + noise + .12 * hash(vec2(floor(cell.x * 6.), 1.));
        if (abs(k - .8) < .044 || abs(k - .40) < .032 || k < .16)
            c = gold * .92;
        if (max(abs(uv.x), abs(uv.y)) > .94)
            c = gold * .69;
    }
    float key = max(0., dot(n, normalize(vec3(-.55, 1., .65))));
    float occ = .70 + .30 * smoothstep(0., .64, p.y);
    if (n.y > .5)
        occ = 1.;
    float shade = .48 + .42 * key;
    vec3 illumination = mix(vec3(.68, .77, .98), vec3(1.14, 1.18, 1.18), day) * shade;
    if (day > .5) {
        float lit =
            step(-5.7, p.z + .9 * p.y) * smoothstep(-.04, .04, sin((p.x - p.z * .46 + p.y * .35) * 1.57) - .05);
        illumination += vec3(.34, .29, .20) * lit * key;
    }
    vec3 result = c * illumination * occ;
    if (mat == 1.) {
        vec2 q = p.xz - target.xz; // 平面水面只验证底色对比与贴面光的可读性，不模拟游戏的透明通道。
        if (water > .5) {
            vec2 tile = floor(p.xz * 16.) / 16.;
            float wave = sin(tile.x * 3. + tile.y * 7.) * .5 + .5 * sin(tile.x * 1.62 - tile.y * 4.7);
            float caustic = smoothstep(.65, .83, wave) * .16 +
                            smoothstep(.79, .991, hash(floor(tile * vec2(2., 4.)))) * .087;
            result = mix(vec3(.029, .15, .245), vec3(.067, .395, .53), day) +
                     vec3(.42, .81, .94) * (.055 * wave + .065 * g + caustic);
        }
        result *= 1. - showOwner * .66 *
                           bell(length((p.xz - owner.xz) * vec2(.72, 1.13)) / (skill > 1.5 ? 1.98 : .53));
        for (int i = 0; i < 4; i++) {
            vec3 a = i == 0 ? target0 : i == 1 ? target1 : i == 2 ? target2 : target3;
            if (a.y > -4.)
                result *= 1. - body * .65 * bell(length((p.xz - a.xz) * vec2(.52, 1.15)) / (.48 * scaleBody));
        }
    }
    vec3 pos = vec3(23.35, 2.86, clamp(floor(p.z / 6.) * 6., -18., 18.));
    pos.x = 5.78;
    for (int i = 0; i < 3; i++) {
        if (i == 1)
            pos = vec3(clamp(round(p.x / 5.5) * 5.5, -22., 22.), 2.87, -21.1);
        if (i == 2)
            pos = vec3(-23.6, 2.8, clamp(round(p.z / 6.) * 6., -18., 18.));
        vec3 delta = pos - p;
        result += vec3(.57, .255, .073) * (.22 + .78 * max(0., dot(n, normalize(delta)))) /
                  (1. + dot(delta, delta) * 2.7);
        vec3 v = pos - eye;
        float d = dot(v, r);
        if (d > 0. && d <= z + .4)
            result += vec3(.22, .09, .03) * bell(length(v - r * d) / .45);
    }
    if (mat == 4.)
        result = tint;
    result = mix(result, mix(vec3(.135, .195, .266), vec3(.54, .66, .8), day), .45 * smoothstep(9., 34., z));
    if (mat == 0.)
        result = sky(r);
    base = vec4(result, (mat > 0. && z == sourceDepth) ? 1. : 0.);
    float enc = clamp(z / 160., 0., .99999); // 深度的剩余两通道分别存表面方向与材质反射率，天空无受光。
    float face = (n.x > .5 ? 1. : n.x < -.5 ? 2. : n.y > .5 ? 3. : n.y < -.5 ? 4. : n.z > .5 ? 5. : 6.);
    depth = vec4(floor(enc * 255.) / 255., fract(enc * 255.), face / 255.,
                 mat == 0. ? 0. : clamp(dot(c, vec3(.8, 1., .6)), .16, 1.));
}
