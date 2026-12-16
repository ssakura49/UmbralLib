#version 300 es
precision highp float;
uniform sampler2D tex, dep;
uniform vec3 eye, fw, rt, up, glowAt, glowColor;
uniform vec2 size;
uniform float lens, gain, guard, reach;
out vec4 pixel;
void main() {
    ivec2 ij = ivec2(gl_FragCoord.xy);
    pixel = texelFetch(tex, ij, 0);
    if (gain <= 0.)
        return;
    vec4 z = texelFetch(dep, ij, 0);
    if (z.a == 0.)
        return;
    vec2 uv = (2. * gl_FragCoord.xy - size) / size.y;
    vec3 p = eye + normalize(fw + lens * (uv.x * rt + uv.y * up)) * (z.r + z.g / 255.) * 160.;
    vec3 delta = glowAt - p;
    float d = length(delta);
    int f = int(z.b * 255. + .5);
    vec3 n = (f < 3 ? vec3(1, 0, 0) : f < 5 ? vec3(0, 1, 0) : vec3(0, 0, 1)) * ((f % 2) == 1 ? 1. : -1.);
    float refl = (.23 + .77 * max(0., dot(n, delta / max(d, .001)))) * (1. - smoothstep(0., reach, d)) /
                 (1. + .6 * d * d);
    pixel.rgb += glowColor * gain * refl * (.27 + pixel.rgb * 1.28) * (.29 + .71 * z.a) * (1. - .45 * guard);
}
