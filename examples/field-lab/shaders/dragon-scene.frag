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
vec3 inv, n;
float z = 150., mat = 0.;
vec3 tint;
#define boxOrigin eye
#include "scene-stone.glsl"
#undef boxOrigin
void guardBox(vec3 a, vec3 b, int m, vec3 c) {
    box(target + (a - target) * scaleBody, target + (b - target) * scaleBody, m, c);
}
#include "scene-figure.glsl"

void caster() {
    vec3 p = owner, ruby = mix(vec3(.414, .085, .078), vec3(.226, .127, .46), skill),
         light = mix(vec3(1., .69, .19), vec3(.79, .51, 1.), skill);
    for (int i = 0; i < 2; i++) {
        float k = float(i) * 2. - 1.;
        vec3 a = p + vec3(k * .162, 0, 0);
        box(a + vec3(-.155, .01, -.176), a + vec3(.156, .72, .148), 3, metal);
        box(a + vec3(-.16, .15, -.177), a + vec3(.16, .205, .163), 3, gold);
        vec3 hand = p + vec3(k * .476, 1.2, .12);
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
// 斜掠的铜冠晶兽是尺寸参照物；中心就是实验传入的躯干中心。
uniform float yaw, nod, wing;
vec3 drEye;
void dragonBox(vec3 a, vec3 b, int m, vec3 c) {
    vec3 s = (a - drEye) * inv, e = (b - drEye) * inv, lo = min(s, e), hi = max(s, e);
    float t = max(lo.x, max(lo.y, lo.z));
    if (t < .001 || t >= z || t >= min(hi.x, min(hi.y, hi.z)))
        return;
    z = t;
    n = -sign(inv) * step(vec3(t - .00008), lo);
    mat = float(m);
    tint = c;
}
void drake() {
    vec3 c = vec3(0.);
    // 只在龙体局部系中求交，地面与扇根不旋转。
    vec3 saveInv = inv, localEye = eye - owner;
    float co = cos(yaw), si = sin(yaw), prior = z;
    mat3 turn = mat3(-si, 0, co, 0, 1, 0, -co, 0, -si);
    drEye = turn * localEye;
    inv = 1. / (turn * dir() + vec3(.00000013));
    if (dot(owner - eye, dir()) < 0. || length(cross(owner - eye, dir())) > 9.) {
        inv = saveInv;
        return;
    }
    vec3 iron = vec3(.245, .283, .393), dark = vec3(.093, .104, .18), cold = vec3(.396, .445, .57),
         copper = vec3(.72, .435, .174), iris = vec3(.4, .9, 1.);
    dragonBox(c + vec3(-1.28, -.84, -.77), c + vec3(1.45, .77, .77), 3, iron);
    dragonBox(c + vec3(-.97, -1., -.48), c + vec3(1.04, .81, .48), 3, dark);
    for (int i = 0; i < 6; i++) {
        float j = float(i);
        vec3 a = c + vec3(-1.16 + j * .46, .04, 0);
        dragonBox(a + vec3(-.173, .64, -.82), a + vec3(.252, .86, .82), 3, mix(cold, iron, j / 5.));
        dragonBox(a + vec3(-.16, .87, -.092), a + vec3(.2, 1.43 - j * .083, .092), 3,
                  i % 2 == 0 ? copper : cold);
        dragonBox(a + vec3(-.205, -.84, -.821), a + vec3(.166, -.41, .821), 3, mix(iron, copper, .39));
    }
    for (int i = 0; i < 9; i++) {
        float j = float(i), w = .64 - .06 * j;
        vec3 q = c + vec3(1.58 + j * .56, -.09 * j + .025 * j * j, -.17 * j);
        dragonBox(q - vec3(.31, w * .84, w), q + vec3(.35, w * .84, w), 3, i % 2 == 0 ? iron : dark);
        dragonBox(q + vec3(-.14, w * .74, -.05), q + vec3(.21, w + .3, .05), 3, i % 2 == 0 ? copper : cold);
    }
    for (int k = -1; k <= 1; k += 2) {
        float d = float(k);
        // 翼膜用厚度有差异的横向鳞板表达，给胸腔保留轮廓。
        for (int i = 0; i < 14; i++) {
            float j = float(i), u = j / 13., x = -.87 + 3.8 * u * u,
                  ht = .38 + min(j, 6.) * .305 - max(0., j - 6.) * .11;
            vec3 a = c + vec3(x, ht, d * (.81 + .397 * j)) + vec3(0., wing * u, 0.);
            dragonBox(a - vec3(.18, .13, .216), a + vec3(.34, .178, .216), 3,
                      i == 5 || i == 12 ? copper : cold);
            dragonBox(a + vec3(.29, -.158, -.215), a + vec3(3.98 - u * 2.54 - .66 * fract(j / 4.), .159, .215),
                      3, i % 4 == 0 ? cold : mix(dark, iron, .42));
        }
        for (int i = 0; i < 2; i++) {
            vec3 a = c + vec3(i == 0 ? -.86 : 1., -.65, d * .71);
            dragonBox(a - vec3(.236, .55, .195), a + vec3(.236, .48, .195), 3, dark);
            dragonBox(a + vec3(-.04, -.82, -.16), a + vec3(.59, -.41, .16), 3, iron);
            dragonBox(a + vec3(-.12, -1.01, -.15), a + vec3(.35, -.82, .15), 3, copper);
        }
    }
    for (int i = 0; i < 3; i++) {
        vec3 q = c + vec3(-1.38 - .46 * float(i), (.14 + nod * .34) * float(i), 0);
        dragonBox(q - vec3(.31, .51, .48), q + vec3(.28, .52, .48), 3, i == 1 ? copper : iron);
    }
    vec3 a = c + vec3(-3.1, .56 + nod, 0);
    dragonBox(a - vec3(.58, .52, .603), a + vec3(.55, .39, .603), 3, iron);
    dragonBox(a + vec3(-1.36, -.52, -.476), a + vec3(-.41, .011, .476), 3, dark);
    dragonBox(a + vec3(-1.32, -.31, -.482), a + vec3(-.5, -.266, .482), 3, copper);
    for (int k = -1; k <= 1; k += 2) {
        float d = float(k);
        vec3 b = a + vec3(-.31, .04, d * .6);
        dragonBox(b - vec3(.219, .058, .025), b + vec3(.219, .07, .025), 4, iris);
        dragonBox(b + vec3(-.285, .098, -.06), b + vec3(.7, .227, .066), 3, copper);
        for (int i = 0; i < 4; i++) {
            float j = float(i);
            vec3 e = b + vec3(.41 + j * .239, .37 + j * .198, 0);
            dragonBox(e - vec3(.175, .135, .105), e + vec3(.175, .135, .105), 3, i == 3 ? copper : cold);
        }
    }
    if (z < prior)
        n = transpose(turn) * n;
    inv = saveInv;
}
float sourceDepth = 0.;
void hall() {
    if (showOwner > .5) {
        drake();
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
                dummy();
        }
    }
    target = target0;
    box(vec3(-62, -1, -51), vec3(62, 0, 49), 1, stone);
    box(vec3(-25, 0, -36.5), vec3(24, 3.2, -36.0), 2, slate);
    box(vec3(-25, 4.6, -36.5), vec3(24, 5.0, -35.8), 2, slate);
    box(vec3(-34.4, 0, -22), vec3(-33.9, 4.2, 23), 2, stone);
    box(vec3(33.6, 0, -22), vec3(34.1, 4.2, 23), 2, stone);
    for (int i = 0; i < 9; i++) {
        float x = 5.5 * float(i) - 22.;
        pillar(vec3(x, 0, -35.7));
        lamp(vec3(x, 2.86, -35.1));
    }
    for (int i = 0; i < 7; i++) {
        float h = 6. * float(i) - 18.;
        pillar(vec3(-33.6, 0, h));
        pillar(vec3(33.35, 0, h));
    }
    if (raise > .5)
        box(roofAt + vec3(-1.06, 0, -.96), roofAt + vec3(1.06, 2.77, .96), 2, stone);
    if (wall > .5)
        pillar(obstacle);
    if (roof > .5) {
        box(vec3(-3.08, 0, 2.38), vec3(-1.12, 14.89, 4.02), 2, stone);
        box(vec3(1.12, 0, 2.38), vec3(3.08, 15.04, 4.02), 2, stone);
    }
}
#include "scene-sky.glsl"

void main() {
    vec3 r = dir();
    inv = 1. / (r + vec3(.00000013));
    hall();
#include "scene-paving.glsl"
    result *=
        1. - showOwner * .66 * bell(length((p.xz - owner.xz) * vec2(.72, 1.13)) / (skill > 1.5 ? 1.98 : .53));
    for (int i = 0; i < 4; i++) {
        vec3 a = i == 0 ? target0 : i == 1 ? target1 : i == 2 ? target2 : target3;
        if (a.y > -4.)
            result *= 1. - body * .65 * bell(length((p.xz - a.xz) * vec2(.52, 1.15)) / (.48 * scaleBody));
    }
}
vec3 pos = vec3(33.35, 2.86, clamp(floor(p.z / 6.) * 6., -18., 18.));
pos.x = 5.78;
for (int i = 0; i < 3; i++) {
    if (i == 1)
        pos = vec3(clamp(round(p.x / 5.5) * 5.5, -22., 22.), 2.87, -35.1);
    if (i == 2)
        pos = vec3(-33.6, 2.8, clamp(round(p.z / 6.) * 6., -18., 18.));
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
