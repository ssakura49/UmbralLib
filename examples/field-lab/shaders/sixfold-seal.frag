uniform sampler2D tex, dep, ink;
uniform vec3 origin, tone;
uniform float tick, flow, burst, decay, radius, lighting, day, quiet, guard, spin;
out vec4 col;
void main() {
    vec2 uv = gl_FragCoord.xy / size;
    vec3 bg = texture(tex, uv).rgb;
    col = vec4(bg, 1.);
    vec4 enc = texture(dep, uv);
    float z = (enc.r + enc.g / 255.) * 160.;
    vec3 ray = dir();
    float t = (origin.y + .031 - eye.y) / min(-.00001, ray.y);
    vec2 p = (eye + ray * t - origin).xz / radius;
    float r = length(p);
    vec2 st = p * (1000. / 2048.) + .5;
    vec2 dx = dFdx(st), dy = dFdy(st);
    if (decay >= 29. || tick < .27 || t >= z + .007 || r > 1.19 || ray.y >= -.0001)
        return;
    float a = atan(p.y, p.x + .000001) + 1.57079633;
    float gap = .5 + .5 * cos(6. * a);
    float dose = .5 + .5 * sin(a * 3.0 + r * 13.0);
    // 细纹、骨架、主符分通道退亮。涌动经过驻留的主符，文字与空间坐标不转。
    vec3 rem = remaining(a, r, decay);
    vec3 mark = textureGrad(ink, st, dx, dy).rgb * rem;
    vec3 soft = textureLod(ink, st, 3.63).rgb * rem, wide = textureLod(ink, st, 5.17).rgb * rem;
    vec3 pool = textureLod(ink, st, 6.57).rgb * rem;
    float sparkle = moving(a, r, flow, tick, spin);
    float h = dot(mark, vec3(.61, .89, 1.24));
    float core = min(1.6, h) * (.938 + sparkle + 1.08 * burst) * (1. + day * .19);
    float glow = dot(soft, vec3(.28, .46, .63)) + .79 * dot(wide, vec3(.32, .61, .8));
    float surface = lighting * dot(pool, vec3(.27, .46, .85)) * 1.26;
    float lensGain = 1. - guard * (1. - smoothstep(.65, 3.65, t)) * .41;
    float aura = (glow + surface) * (.8 + 1.3 * sparkle + 1.75 * burst);
    float whole = cut(1., 1.174, r) * smoothstep(.063, .164, r);
    float ambient = burst * (.102 + .096 * gap) * bell((r - .73) / .4);
    vec3 pigment =
        mix(tone, vec3(1.), clamp(.15 + .52 * smoothstep(.49, 1.45, core) + .2 * mark.b + .16 * burst, 0., 1.));
    vec3 bloom = mix(tone * vec3(.4, .69, 1.), tone, .23 + burst * .24);
    vec3 light = pigment * core + bloom * (aura + ambient) * (1. - quiet) * whole;
    // 以柔肩保住峰值时的双线和小字，亮部接近冰白。
    vec3 c = bg * (1. - min(.47, core * .33)) + light * lensGain;
    col = vec4(min(c, vec3(.79)) + .21 * (1. - exp(-max(vec3(0.), c - .79) * 4.76)), 1.);
}
