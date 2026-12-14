uniform sampler2D tex, dep, ink;
uniform vec3 origin, tone;
uniform float tick, style, life, flow, locking, burst, decay, radius, lighting, day, quiet, guard, clockwise,
    spin, wind, fade;
out vec4 col;
// 两条异相流光越过固定刻纹。弧段、亮点、弱光底线分别保留，避免整圈同步呼吸。
float glint(float a, float p) {
    float x = cos(a - p);
    return max(x, 0.);
}
float crest(float a, float p) {
    float s = glint(a, p);
    float k = s * s;
    k *= k;
    k *= k;
    k *= k;
    k *= k;
    return k * (.28 + .72 * k * k * k);
}
float glints(float a) {
    return crest(a, .32) + .69 * crest(a, 2.51) + .84 * crest(a, -1.65) + .42 * crest(a, 1.67);
}
float micro(float a, float t) {
    return pow(.5 + .5 * cos(a * 7. + .85 * sin(3. * a + t * .32)), 15.) * .7 +
           .26 * pow(.5 + .5 * sin(a * 13. - t), 6.);
}
float distanceGate(float a, float count) {
    return acos(clamp(cos(a * count), -1., 1.)) * .31831;
}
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
    float pix = max(.00025, fwidth(r) * .6);
    if (fade <= 0. || t >= z + .007 || r > 1.21 || ray.y >= -.0001) return;
    float a = atan(p.y, p.x + .000001), axis = a + 1.57079633;
    float spoke = distanceGate(axis, style == 1. ? 6. : 4.);
    // 由几个相隔的节点起笔，逐段连通。最外缘在准备段完整保留。
    float base = smoothstep(0., 5., tick);
    float start = smoothstep(0., 4.8, tick - (.6 + spoke * 6.0 + abs(.76 - r) * 6.3));
    float border = smoothstep(.964, .99, r);
    float on = mix(start, base, border);
    float source = flow * mix(.20, -.19, cut(.27, .39, r));
    float angle = a + source;
    float lobe = glints(angle + .055 * sin(r * 22.));
    float fleck = micro(angle, flow);
    float glimmer =
        spin * pow(.5 + .5 * cos(5. * angle + sin(3. * angle + .93)), 28.) * smoothstep(.87, .95, r);
    float light = spin * (lobe * .87 + fleck * (.35 + .56 * lobe));
    float rib = sin(6. * a + 11. * r + .71 * flow) * .5 + .5;
    float sharp = pow(rib, 5.);
    // 先熄灭判定外缘，余光沿笔画逐段回到节点，保留交叠处的间隙。
    float wait = style == 2. ? spoke * .9 + .75 * (1. - r) : .6 * spoke + 1.1 * abs(.74 - r);
    float exit =
        mix(1. - smoothstep(0., .38, decay * (.96 + .58 * spoke)),
            1. - smoothstep(.06 + .26 * wait, .52 + .33 * wait, decay), 1. - smoothstep(.88, .972, r));
    float outGate = on * exit * fade;
    float vis = smoothstep(.0, .1, 1.17 - r);
    vec3 mark = textureGrad(ink, st, dx, dy).rgb;
    vec3 soft = textureLod(ink, st, 3.5).rgb, wide = textureLod(ink, st, 5.4).rgb;
    float rim = bell((r - .996) / (pix + .0029)) * min(1., .004 / pix);
    float edge = 1. - smoothstep(1., 1. + pix, r);
    float fine = mark.r * .78 + mark.g * 1.13 + mark.b * .55;
    float burn = (.20 + .78 * locking) * bell((r - (1. - .80 * locking)) / .065) * locking;
    float beat = burst * (.38 + .84 * bell((r - .18 - (tick - 76.) * .17) / .14));
    float accents = light * (.85 + .42 * sharp) + .1 * spin * sharp;
    float edgeBand = smoothstep(.885, .949, r);
    float hot = (.83 - .20 * edgeBand + accents * (1.55 + edgeBand * .51) + glimmer * 1.21 + burn + beat +
                 .14 * locking);
    float energy = max(fine, .48 * rim) * hot * (1. + .17 * day) * outGate * edge;
    float halo = (dot(soft, vec3(.54, .84, .28)) + dot(wide, vec3(.64, .88, .3)) * .93) * hot;
    // C 的独立锁爪只在阵内滑动，四面外框、指向线均不随锁定缩小。
    if (style == 2.) {
        vec2 q = abs(p);
        q = vec2(min(q.x, q.y), max(q.x, q.y));
        float off = q.y - (.357 - .20 * locking) - q.x * .98;
        float mask = cut(.081, .092, q.x) * smoothstep(.002, .013, q.x);
        float d = abs(off);
        float e = bell(d / (pix + .006)) * mask;
        float first = bell((d - .035) / (.003 + pix)) * cut(.065, .070, q.x) * mask;
        energy += (e + .36 * first) * (.74 + locking * .55 + burst) * outGate;
        halo += bell(d / .038) * mask * .32;
    }
    float centerLift = style == 1. ? (.13 * bell((r - .225) / .059) + .057 * bell((r - .945) / .034)) : 0.;
    float aura = (halo * .81 + centerLift + .056 * bell((r - .98) / .063) * hot) * outGate * vis;
    // 起笔高光与释放波分离，后者在阵内结束，不扩展轮廓。
    float peak = smoothstep(75.8, 76.72, tick) * cut(77.4, 82.2, tick);
    float sweep = bell((r - (.16 + .142 * (tick - 76.))) / .079) * peak * edge;
    energy += outGate * (sweep * (.185 + .47 * fine) + .05 * peak * bell((r - .95) / .034));
    aura += outGate * (sweep * .24 + .22 * glimmer * bell((r - .989) / .046));
    float shield = 1. - guard * (1. - smoothstep(.65, 3.65, t)) * .39;
    float diffuse = 0.;
    if (quiet < .5 && lighting > .5) {
        // 只在石面落光，前景物仍由原场景深度裁掉。几何以外没有判定描线。
        float around = bell((r - .966) / .128) * (.126 + .25 * accents + .12 * glimmer);
        float hubs = bell((r - .73) / .168) * bell(spoke / .33) * .33;
        diffuse = (around + (style == 1. ? hubs + .082 * bell((r - .236) / .13) : 0.) +
                   .084 * beat * cut(.93, 1.01, r)) *
                  outGate * vis;
    }
    float f = energy * shield;
    float dye = clamp(.72 * smoothstep(.51, 1.78, f) + .16 * mark.g, 0., .95);
    vec3 pigment = mix(tone, vec3(1.), dye);
    vec3 haze = tone * vec3(.69, .82, .95);
    float glow = quiet > .5 ? 0. : aura * .79 * shield;
    vec3 radiance = pigment * f + haze * (glow + diffuse * 1.16);
    vec3 result = bg * (1. - min(.45, f * .36)) + radiance;
    col = vec4(result, 1.);
}
