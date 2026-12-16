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
    hall();
#include "scene-paving.glsl"
    result *= 1. - showOwner * .66 * bell(length((p.xz - owner.xz) * vec2(.72, 1.13)) / .53);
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
base = vec4(result, 1.);
float enc = clamp(z / 160., 0., .99999); // 深度的剩余两通道分别存表面方向与材质反射率，天空无受光。
float face = (n.x > .5 ? 1. : n.x < -.5 ? 2. : n.y > .5 ? 3. : n.y < -.5 ? 4. : n.z > .5 ? 5. : 6.);
depth = vec4(floor(enc * 255.) / 255., fract(enc * 255.), face / 255.,
             mat == 0. ? 0. : clamp(dot(c, vec3(.8, 1., .6)), .16, 1.));
}
