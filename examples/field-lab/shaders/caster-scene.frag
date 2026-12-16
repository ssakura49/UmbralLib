#version 300 es
#include "scene-space.glsl"
uniform float day, wall, body, skill, stride, raise, water, scaleBody;
uniform vec3 target0, target1, target2, target3, owner, obstacle;
vec3 target;
uniform float showOwner;
layout(location = 0) out vec4 base;
layout(location = 1) out vec4 depth;
// 静态试射场只在切换镜头或光照后生成。最近表面距离另存，装饰层共用同一遮挡测试。
vec3 inv, n;
float z = 150., mat = 0.;
vec3 tint;
#define boxOrigin eye
#include "scene-stone.glsl"
#undef boxOrigin
void guardBox(vec3 a, vec3 b, int m, vec3 c) {
    vec3 l = target + (a - target) * scaleBody * vec3(-1, 1, -1),
         h = target + (b - target) * scaleBody * vec3(-1, 1, -1);
    box(min(l, h), max(l, h), m, c);
}
void dummy() {
    vec3 p = target, iron = vec3(.35, .389, .46), cloth = vec3(.125, .325, .45), dark = vec3(.115, .13, .184),
         bronze = vec3(.62, .375, .14);
    vec3 hot = vec3(.43, .94, 1.);
    for (int i = 0; i < 2; i++) {
        float k = float(i) * 2. - 1., dz = k * stride * .135;
        vec3 a = p + vec3(k * .151, 0, dz);
        guardBox(a + vec3(-.136, .01, -.13), a + vec3(.136, .74, .122), 3, dark);
        guardBox(a + vec3(-.141, .0, -.15), a + vec3(.14, .226, .179), 3, iron);
        guardBox(a + vec3(-.144, .30, -.136), a + vec3(.143, .351, .139), 3, bronze);
        vec3 hand = p + vec3(.463 * k, 1.28, -dz + .07);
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
// 施法者比目标高一半，背侧镜头可越过角色看到举起的双手。
void royal(vec3 a, vec3 b, int m, vec3 col) {
    box(owner + 1.48 * (a - owner), owner + 1.48 * (b - owner), m, col);
}
void caster() {
    vec3 p = owner, ruby = vec3(.53, .17, .315), light = vec3(1., .72, .36);
    for (int i = 0; i < 2; i++) {
        float k = float(i) * 2. - 1.;
        vec3 a = p + vec3(k * .162, 0, 0);
        royal(a + vec3(-.155, .01, -.176), a + vec3(.156, .72, .148), 3, metal);
        royal(a + vec3(-.16, .15, -.177), a + vec3(.16, .205, .163), 3, gold);
        vec3 hand = p + vec3(k * .476, 1.2 + raise * .535, .12 + .091 * raise);
        royal(hand + vec3(-.14, -.28, -.13), hand + vec3(.14, .246, .15), 3, slate);
        royal(hand + vec3(-.138, -.24, .04), hand + vec3(.138, .064, .41), 3, metal);
        royal(hand + vec3(-.153, -.19, .345), hand + vec3(.153, .04, .449), 3, gold);
        royal(hand + vec3(-.101, -.16, .445), hand + vec3(.101, -.006, .475), 4, light);
        royal(hand + vec3(-.194, .063, -.243), hand + vec3(.194, .35, .23), 3, ruby);
        royal(hand + vec3(-.20, .224, -.251), hand + vec3(.2, .29, .232), 3, gold);
    }
    royal(p + vec3(-.374, .28, -.206), p + vec3(.374, .86, .217), 3, ruby * .76);
    royal(p + vec3(-.31, .7, -.23), p + vec3(.31, 1.49, .242), 3, ruby);
    royal(p + vec3(-.323, .77, -.25), p + vec3(.323, .87, .253), 3, metal);
    royal(p + vec3(-.18, .964, .241), p + vec3(.18, 1.335, .262), 3, slate);
    royal(p + vec3(-.09, 1.04, .262), p + vec3(.09, 1.238, .282), 4, light);
    royal(p + vec3(-.30, 1.47, -.231), p + vec3(.30, 2.007, .28), 3, ruby);
    royal(p + vec3(-.23, 1.505, .28), p + vec3(.23, 1.924, .295), 3, metal * .38);
    royal(p + vec3(-.196, 1.703, .295), p + vec3(.196, 1.752, .307), 4, light);
    royal(p + vec3(-.048, 1.89, .28), p + vec3(.048, 2.078, .296), 3, gold);
}
void hall() {
    if (showOwner > .5)
        caster();
    if (body > .5) {
        for (int i = 0; i < 4; i++) {
            target = i == 0 ? target0 : i == 1 ? target1 : i == 2 ? target2 : target3;
            if (target.y < -4.)
                continue;
            vec3 delta = target + vec3(0, 1, 0) - eye;
            float front = dot(delta, dir());
            if (front > 0. && length(delta - front * dir()) < 1.39)
                dummy();
        }
    }
    target = target0;
    box(vec3(-26, -1, -23), vec3(24, 0, 37), 1, stone);
    box(vec3(-18, 0, -12.4), vec3(17.72, 3.3, -12.), 2, slate);
    box(vec3(-18, 0, -12.), vec3(17, .47, -11.72), 2, stone);
    box(vec3(-18, 3.12, -12.2), vec3(17.1, 3.38, -11.85), 2, stone);
    box(vec3(-18, 5.51, -12.5), vec3(17.1, 5.92, -11.8), 2, stone);
    box(vec3(-18, 5.41, -12.), vec3(17.1, 5.54, -11.86), 3, gold * .63);
    for (int i = 0; i < 8; i++) {
        float x = float(i) * 4. - 13.6;
        pillar(vec3(x, 0, -11.55));
        lamp(vec3(x, 2.87, -10.88));
        if (i < 7) {
            box(vec3(x + .48, 0, -12.01), vec3(x + 3.55, 2.47, -11.89), 2, stone * .68);
            box(vec3(x + .45, 5.12, -12.), vec3(x + .98, 5.56, -11.54), 2, stone);
            box(vec3(x + 3.0, 5.12, -12.), vec3(x + 3.55, 5.56, -11.54), 2, stone);
            box(vec3(x + .42, 2.42, -12.), vec3(x + 3.58, 2.54, -11.55), 2, stone);
        }
    }
    box(vec3(16.7, 0, -12.), vec3(17.63, 6.3, 20), 2, stone * .82);
    box(vec3(16.35, 0, -12.), vec3(16.71, .38, 20), 2, edge);
    box(vec3(16.5, 3.54, -12.), vec3(16.71, 3.72, 20), 2, edge);
    box(vec3(16.4, 5.62, -12.), vec3(16.75, 6.4, 20), 2, slate);
    for (int i = 0; i < 4; i++) {
        float k = float(i) * 5. - 2.5;
        pillar(vec3(16.46, 0, k));
        lamp(vec3(15.78, 2.86, k));
    }
    // 天井两侧的砌石立柱可作为尺度参照。
    for (int j = 0; j < 2; j++) {
        float x = -5.6 + float(j) * 10.;
        box(vec3(x - .5, 5.9, -12.1), vec3(x + .5, 8.95, -11.18), 2, slate);
        box(vec3(x - .61, 8.88, -12.25), vec3(x + .61, 9.3, -11.08), 2, edge);
        box(vec3(x - .41, 9.3, -12.), vec3(x + .41, 9.46, -11.3), 3, gold);
        lamp(vec3(x, 9.78, -11.65));
    }
    box(vec3(-20, 0, -12.), vec3(-19.55, 6.3, 23), 2, stone * .75);
    for (int i = 0; i < 5; i++) {
        float k = float(i) * 4. - 5.5;
        pillar(vec3(-19.35, 0, k));
        lamp(vec3(-18.7, 2.8, k));
    }
    if (wall > .5)
        pillar(obstacle);
}
#include "scene-sky.glsl"

void main() {
    vec3 r = dir();
    inv = 1. / (r + vec3(.00000013));
    hall();
#include "scene-paving.glsl"
    result *= 1. - showOwner * .66 * bell(length((p.xz - owner.xz) * vec2(.72, 1.13)) / .53);
    for (int i = 0; i < 4; i++) {
        vec3 a = i == 0 ? target0 : i == 1 ? target1 : i == 2 ? target2 : target3;
        if (a.y > -4.)
            result *= 1. - body * .65 * bell(length((p.xz - a.xz) * vec2(.52, 1.15)) / (.48 * scaleBody));
    }
}
vec3 pos = vec3(16.46, 2.86, clamp(floor(p.z / 5.) * 5. + 2.5, -2.5, 12.5));
pos.x = 5.78;
for (int i = 0; i < 3; i++) {
    if (i == 1)
        pos = vec3(clamp(floor((p.x + 15.6) / 4.) * 4. - 13.6, -13.6, 6.4), 2.87, -10.88);
    if (i == 2)
        pos = vec3(-18.7, 2.8, clamp(floor((p.z + 7.5) / 4.) * 4. - 5.5, -5.5, 10.5));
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
base = vec4(result, 1.);
float enc = clamp(z / 160., 0., .99999); // 深度的剩余两通道分别存表面方向与材质反射率，天空无受光。
float face = (n.x > .5 ? 1. : n.x < -.5 ? 2. : n.y > .5 ? 3. : n.y < -.5 ? 4. : n.z > .5 ? 5. : 6.);
depth = vec4(floor(enc * 255.) / 255., fract(enc * 255.), face / 255.,
             mat == 0. ? 0. : clamp(dot(c, vec3(.8, 1., .6)), .16, 1.));
}
