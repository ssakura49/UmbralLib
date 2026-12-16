#version 300 es
precision highp float;
uniform sampler2D tex, dep;
uniform vec3 eye, fw, rt, up, ground0, ground1, ground2, tone;
uniform float lens, flash;
uniform vec2 size;
out vec4 pixel;
float lightAt(vec3 pt, vec3 norm, vec3 anchor) {
    // 落点附近只照亮同一侧受光面；小半径，光强不随三圈相交叠加。
    vec3 delta = anchor + vec3(0., .85, 0.) - pt;
    float d = length(delta);
    return (.22 + .78 * max(0., dot(norm, delta / max(.001, d)))) * (1. - smoothstep(0., 4.25, d)) /
           (1. + .52 * d * d);
}
void main() {
    ivec2 frag = ivec2(gl_FragCoord.xy);
    pixel = texelFetch(tex, frag, 0);
    if (flash <= .0001)
        return;
    vec4 z = texelFetch(dep, frag, 0);
    if (z.a < .01)
        return;
    vec2 uv = (2. * gl_FragCoord.xy - size) / size.y;
    vec3 ray = normalize(fw + lens * (uv.x * rt + uv.y * up)), pt = eye + ray * (z.r + z.g / 255.) * 160.;
    int face = int(z.b * 255. + .5);
    vec3 normal = face == 1   ? vec3(1, 0, 0)
                  : face == 2 ? vec3(-1, 0, 0)
                  : face == 3 ? vec3(0, 1, 0)
                  : face == 4 ? vec3(0, -1, 0)
                  : face == 5 ? vec3(0, 0, 1)
                              : vec3(0, 0, -1);
    float gain =
        max(lightAt(pt, normal, ground0), max(lightAt(pt, normal, ground1), lightAt(pt, normal, ground2)));
    pixel.rgb += tone * gain * flash * (.28 + .77 * z.a) * (.55 + 1.44 * pixel.rgb);
}
