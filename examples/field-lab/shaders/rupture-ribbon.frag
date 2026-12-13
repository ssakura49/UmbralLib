uniform sampler2D dep;

in vec4 rgba;
in vec2 coord;
in float dist;
flat in float kind;
out vec4 col;
void main() {
    vec2 enc = texture(dep, gl_FragCoord.xy / size).rg;
    float depth = (enc.r + enc.g / 255.) * 160.;
    if (dist > depth * dot(fw, dir()) + .008) discard;

    float strength = smoothstep(0., .18, min(coord.x, 1. - coord.x));
    float g = bell(coord.y * 2.38) * strength;
    if (kind == 1.) {  // 锥尖和锐边：长光丝由细尾过渡到亮头。
        float x = coord.x;
        g = bell(coord.y * 1.85 / (.09 + .91 * x)) * smoothstep(.02, .68, x) * cut(.8, 1., x);
    } else if (kind == 2.) {  // 细粒保留方块高光，外围用同色柔化。
        vec2 q = abs(vec2(coord.x * 2. - 1., coord.y));
        g = cut(.32, 1., max(q.x, q.y));
    } else if (kind == 3.) {  // 撞点悬尘。局部噪声跟随粒子，不随镜头抖动。
        vec2 q = vec2(coord.x * 2. - 1., coord.y);
        g = bell(length(q) * 1.84) * (.52 + .48 * hash(floor(q * 13.)));
    } else if (kind == 4.) {
        g = bell(coord.y * 2.4) * smoothstep(0., .27, min(coord.x, 1. - coord.x));
    }
    if (kind == 5.) {  // 非对称晶片，单侧亮棱和斜切面分别随翻转扫过视线。
        float x = coord.x, y = coord.y;
        float ridge = min(x / .32, (1. - x) / .68), edge = ridge - abs(y + .22 * x - .10);
        float facet = smoothstep(-.04, .02, y + .41 * x - .18);
        g = smoothstep(-.08, .045, edge) * (.46 + .36 * facet + .56 * cut(.0, .135, edge));
    }
    if (kind == 6.) {
        vec2 q = vec2(coord.x * 2. - 1., coord.y);
        vec2 m = abs(q);
        if (max(m.x, m.y) > .93 || m.y + .49 * m.x > 1.145) discard;
        float face = q.y > abs(q.x) * .49 - .27 ? 1.24 : q.x < 0. ? .37 : .68;
        float grain = .73 + .36 * hash(floor(q * 4.));
        col = vec4(rgba.rgb * grain * face * rgba.a, rgba.a);
        return;
    }
    col = vec4(rgba.rgb * rgba.a * g, 0.);
}
