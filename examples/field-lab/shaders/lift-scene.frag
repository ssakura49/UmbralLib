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

#include "scene-summoner.glsl"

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
    if (roof > .5)
        box(roofAt + vec3(-1.12, 1.91, -1.07), roofAt + vec3(1.12, 2.14, 1.07), 2, slate);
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
