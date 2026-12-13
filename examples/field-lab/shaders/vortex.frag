uniform sampler2D tex, dep, grain;
uniform vec3 origin, owner, target;
uniform float tick, clock, e, fade, skill, flash, radius, power, age, warning, guard, front, lighting, runes,
    quiet, day, large, uptime, heal, link, wall, body, showOwner, contact;
out vec4 result;
// 由固定种子的随机数表插值得到连续三维扰动，数据在页面启动时生成。
float noise3(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3. - 2. * f);
    vec2 cell = i.xy + vec2(37., 17.) * i.z + f.xy;
    vec2 z = textureLod(grain, (cell + .5) / 256., 0.).rg;
    return mix(z.r, z.g, f.z);
}
float clouds(vec3 p) {
    float a = noise3(p);
    p = p.yzx * 2.17 + vec3(-3.1, 1.7, 4.9);
    float b = noise3(p);
    return .57 * a + .289 * b + .141 * noise3(p.zxy * 2.18);
}
float line(float a, float w, float px) {
    return 1. - smoothstep(w, w + px, abs(a));
}
float safe(float d) {
    return 1. - guard * .79 * cut(.23, 2.35, d);
}
vec3 normal(float id) {
    return id == 1.   ? vec3(1, 0, 0)
           : id == 2. ? vec3(-1, 0, 0)
           : id == 3. ? vec3(0, 1, 0)
           : id == 4. ? vec3(0, -1, 0)
           : id == 5. ? vec3(0, 0, 1)
                      : vec3(0, 0, -1);
}
const vec3 red = vec3(.92, .026, .115), rose = vec3(1., .236, .327), pearl = vec3(1., .69, .68),
           violet = vec3(.493, .155, 1.), lilac = vec3(.826, .576, 1.), blue = vec3(.277, .206, 1.);
vec2 spin(vec2 a, float b) {
    float c = cos(b), s = sin(b);
    return vec2(a.x * c - a.y * s, a.x * s + a.y * c);
}
// 处在柱子另一侧的可见表面不接收场地灯。前景表面的明暗按朝向判定。
float litSide(vec3 a, vec3 b) {
    if (wall < .5) return 1.;
    vec3 c = vec3(-3.5, 0., 7.05);
    vec2 v = b.xz - a.xz;
    float h = clamp(dot(c.xz - a.xz, v) / max(.0001, dot(v, v)), .0, 1.);
    vec2 q = abs(a.xz + h * v - c.xz);
    return smoothstep(.48, .65, max(q.x, q.y));
}
// 0–29 刻预警和生效后共用实际半径；亮斑沿边缘游走，不改变边界。
vec3 rim(vec2 p, float r, float t, float aa, float seed) {
    vec2 u = p / max(.001, r);
    float d = r - 3., a = atan(u.y, u.x + .000001);
    float f = .5 + .5 * cos(4. * a - t * .158 + seed + sin(a * 3. + seed) * .68);
    float hot = pow(f, 6.);
    float roll = clouds(vec3(spin(u, -t * .036) * 5.6, seed + t * .034));
    float light = .34 + .35 * hot + .54 * roll * roll;
    float edge = line(d, .011, aa) * .57 + bell(d / (.036 + aa)) * .46 + bell(d / .143) * .31;
    float patches = bell((d + .084 + .042 * sin(5. * a - t * .21 + seed)) / (.027 + aa + .06 * hot)) *
                    smoothstep(.24, .81, f * .55 + roll * .63);
    vec3 col = mix(red, violet, skill), warm = mix(rose, lilac, skill);
    float strength = warning > .5 ? .60 + .42 * power : .85;
    vec3 ink = (col * edge * light + warm * (patches * (.37 + hot * .35) + hot * .62 * line(d, .012, aa))) *
               strength;
    if (warning > .5) {
        // 分段弧由内部靠向边界；终点不另生一圈伤害范围。
        float mark = bell((d + .46 * (1. - power)) / (.025 + aa));
        ink += warm * mark * smoothstep(.4, .97, f) * (.29 + .48 * power) + col * .085 * bell(d / .40);
    }
    float fracture = clouds(vec3(u * 10., seed + 14.));
    float depart = skill > .5 ? .2 : 0.;
    return ink * max(quiet, runes) * cut(.02 + fracture * 1.35, 1. + fracture * 2.72 + depart, e);
}
// 绯红雾层：外沿波纹沿周向移动，亮脊在体内向心传递，不把半径随呼吸缩放。
vec4 leech(vec3 o, vec3 ray, float depth, float t, float seed) {
    float aa = dot(ray.xz, ray.xz) + .000001, bb = dot(o.xz, ray.xz), cc = dot(o.xz, o.xz) - 9.;
    float dd = bb * bb - aa * cc;
    if (dd <= 0.) return vec4(0);
    float d = sqrt(dd);
    float a = max(.055, (-bb - d) / aa), b = min(depth, (-bb + d) / aa);
    float low = (.008 - o.y) / (ray.y + .000001), high = (1.62 - o.y) / (ray.y + .000001);
    a = max(a, min(low, high));
    b = min(b, max(low, high));
    if (a >= b) return vec4(0);
    float dt = (b - a) / 22., it = a + dt * (.45 + .1 * hash(gl_FragCoord.xy));
    vec3 rgb = vec3(0);
    float tr = 1.;
    float lift = .52 + .48 * sin(t * .314159 - .5), breathe = .48 + .52 * cos(t * .314159 - .23),
          peak = uptime * (.80 + .25 * lift);
    for (int j = 0; j < 22; j++, it += dt) {
        vec3 p = o + ray * it;
        float shrink = max(.025, cut(.4, 9.55, e));
        p.xz /= shrink;
        float r = length(p.xz), y = e > 0. ? p.y / (.23 + .77 * shrink) : p.y;
        vec2 u = p.xz / max(.001, r);
        float x = r / 3.;
        float arc = 1. - x * x;
        float envelope = sqrt(max(.0, arc));
        if (y < -.04 || y > 1.45 * envelope + .17) continue;
        float travel = r + .124 * t;
        vec2 v = spin(u, seed * .82 + .28 * r - .027 * t);
        float n = clouds(vec3(v * 2.61 + vec2(.2 * y, .44 * y), travel * .81 - y * 1.16 + seed)) - .50;
        float delta = x + .082 * n;
        float roll = smoothstep(.47, .99, x);
        float z = .092 + .038 * lift + .15 * n + .039 * sin(4.3 * travel + 4. * v.x + 3. * n) + .109 * roll;
        float mantle = bell((y - z) / (.142 + .081 * roll + .121 * n));
        float air = bell((y - .123) / .265);
        float h = length(vec2(x / .948, (y - .046) / (.96 + .35 * lift)));
        float veil = bell((h - .94 - .033 * n + .047 * breathe) / .091) * cut(.04, 1.46, y);
        if (mantle + air + veil < .007) continue;
        float thin = clouds(vec3(spin(v, r * .9 + 2.21 * n) * 5.1, travel * 1.76 - y * 3.2 + seed));
        float fold = bell((thin - .538 + .18 * n) / .073);
        float ink = smoothstep(.12, .66, thin + .82 * n);
        float rush = bell((fract(travel / 2.48 + .056 * n) - .50) / .107);
        float strands = bell((y - z + .127 * (thin - .48)) / (.024 + .014 * roll)) * fold;
        float reach = smoothstep(.025, .24, x) * cut(2.85, 3., r);
        float mist = (.044 * air + .68 * mantle * ink * ink + .19 * veil * ink + .18 * roll * mantle) *
                     (.56 + .53 * roll + .24 * breathe);
        float glow = reach * ((.32 * mantle * ink + .33 * veil * ink) * fold + .57 * strands * ink +
                              .40 * rush * mantle * (.15 + ink));
        float mass = reach * mist + glow;
        float w = safe(it) * tr * dt * peak * .80;
        rgb += w * (red * (mass * .67 + mist * .16) + rose * glow * (.68 + .34 * rush) +
                    pearl * strands * ink * .19 * reach);
        tr *= exp(-dt * (mist * .75 + glow * .52) * peak * reach);
    }
    return vec4(rgb, 1. - tr);
}

// 盘面沿世界 Y 轴转动。以 +X 向右、+Z 向下俯视，正角是顺时针。
// 坑口只画在地表。三股细流由外向内贴地沉降，不对视线做弯折。
float pit() {
    return .59 * cut(7.55, 9.96, e);
}
float streamScale() {
    return max(.016, cut(1.45, 8.35, e));
}
float spinOut() {
    return .026 * e * e;
}
vec4 disk(vec3 o, vec3 ray, float depth, float t, float seed) {
    if (e >= 8.32) return vec4(0);
    float w0 = streamScale(), rc = pit(), R = rc + (2.98 - .59) * w0;
    float t0 = t * .035 + seed + spinOut();
    float occ = 0.;
    vec3 rgb = vec3(0);
    float maxD = depth;
    float aa = dot(ray.xz, ray.xz) + .000001, bb = dot(o.xz, ray.xz), cc = dot(o.xz, o.xz) - R * R,
          dd = bb * bb - aa * cc;
    if (dd > 0.) {
        float d = sqrt(dd), a = max(.042, (-bb - d) / aa), b = min(maxD, (-bb + d) / aa);
        float low = (.009 - o.y) / (ray.y + .0000001), high = (.49 - o.y) / (ray.y + .0000001);
        a = max(a, min(low, high));
        b = min(b, max(low, high));
        if (b > a) {
            float dt = (b - a) / 24., jitter = hash(gl_FragCoord.xy);
            float tr = 1.;
            for (int j = 0; j < 24; j++) {
                float dist = a + dt * (float(j) + .42 + .12 * jitter);
                vec3 p = o + ray * dist;
                float rr = length(p.xz);
                if (rr < rc - .025) continue;
                float r = .59 + (rr - rc) / w0;
                if (r < .5 || r > 2.96) continue;
                float f = r / 3., hot = cut(.7, 1.65, r);
                vec2 n = p.xz / max(.001, rr);
                float sink = smoothstep(.535, 1.41, rr);
                float plane = .012 + sink * (.112 + .065 * bell((rr - 1.64) / .84) +
                                             .031 * sin(t0 * 2. + n.x * 3. + n.y * 1.2 + f * 2.));
                float y = p.y - plane;
                float w = (.028 + .044 * f + .044 * hot) * (.33 + .67 * sink);
                if (abs(y) > 3.45 * w) continue;
                float rate = .046 + .096 / (.31 + r);
                float phase = 2.20 * log(3.1 / (r + .21));
                vec2 u = spin(n, -t0 - phase);
                vec2 z = spin(n, -rate * t - seed - spinOut());
                float arc = .5 + .5 * (u.x * u.x * u.x - 3. * u.x * u.y * u.y);
                float fog = clouds(vec3(u * 2.7, r * 3. + t * .13 + seed)) - .5;
                float fil = clouds(vec3(z * 2.41, r * 12. + .25 * t + fog * .87 + seed));
                float drift = sink * ((.032 + .081 * f) * fog + .016 * sin(r * 11. + t * .24 + u.x * 2.7));
                float sheet = bell((y - drift) / w);
                float thread = bell((y - drift) / (.014 + .012 * f));
                float flare = clamp(.87 + .29 * dot(vec2(-n.y, n.x), -ray.xz), .25, 1.24);
                float wave = pow(arc, 3.) * (.46 + .64 * fil);
                float spar = .45 + .69 * smoothstep(.22, .79, fil + .37 * fog);
                float fine = bell((fil + .19 * fog - .55) / .071);
                float lip = bell((r - .76 - .055 * fog) / .225);
                float band = (.08 + .15 * hot + 1.22 * wave + .13 * lip) * spar;
                float heat = pow(max(.0, 1. - f), 1.53);
                float peak = (band + .43 * lip + .32 * heat) * (.40 + .70 * fil + .67 * fine);
                float density = (sheet * band * 2.65 + thread * peak * 2.83) *
                                cut(2.39 + fog * .39, 2.94, r) * cut(6.75, 8.3, e);
                float gain = (.81 + .18 * smoothstep(.06, .40, abs(ray.y))) * flare * dt * safe(dist) * tr *
                             density * (1.24 + .31 * hot);
                vec3 shade = mix(blue, violet, .28 + .67 * arc);
                shade += lilac * (.73 * hot + .46 * fine + .38 * wave) + vec3(.94, .86, 1.) * lip * .46;
                rgb += shade * gain;
                tr *= exp(-dt * density * 1.8);
            }
            occ = 1. - tr;
        }
    }
    return vec4(rgb, occ) * uptime;
}

void main() {
    vec2 uv = gl_FragCoord.xy / size;
    vec3 scene = texture(tex, uv).rgb;
    vec4 enc = texture(dep, uv);
    float depth = (enc.r + enc.g / 255.) * 160.;
    vec3 ray = dir(), world = eye + ray * depth;
    if (fade <= .0001) {
        result = vec4(scene, 1.);
        return;
    }
    vec3 norm = normal(floor(enc.b * 255. + .5));
    bool surface = enc.a > .001, ground = surface && norm.y > .5 && world.y < .013;
    vec3 add = vec3(0);
    float cover = 0.;
    float protectedView = 1. - front * guard * .41 * cut(.0, .72, length(uv - .5));
    float bright = lighting * (1. - quiet);
    for (int index = 0; index < 3; index++) {
        if (index > 0 && large < .5) break;
        vec3 center = origin + (index == 0 ? vec3(0) : vec3(index == 1 ? -4. : 4., 0, -2.));
        vec3 loc = world - center;
        float seed = float(index) * 1.73;
        float t = age + .52 * e;
        float r = length(loc.xz);
        vec2 u = loc.xz / max(.001, r);
        vec3 c = vec3(0.);
        float fog = 0.;
        if (ground && r < 3.65) {
            float aa = clamp(depth * lens / size.y * 1.75 / max(.095, abs(ray.y)), .005, .072);
            c += rim(loc.xz, r, tick, aa, seed);
            float x = r / 3., lip = bell((r - 2.76) / .32);
            float soft = cut(2.81, 3., r);
            float seedFlow = clouds(vec3(spin(u, -tick * .022 + seed + .76 * r) * 3., r * 2. + tick * .093));
            // 结算独立于颜色、半径、纹理相位。用反向采样让先前的纹路随盘面一起卷入坑口。
            float rise = warning > .5 ? .055 + .114 * power : .19 + .04 * flash;
            if (skill < .5) {
                float shrink = max(.028, cut(.4, 9.55, e));
                float rad = r / shrink;
                if (e > 0.) {
                    lip = bell((rad - 2.76) / .32);
                    soft = cut(2.81, 3., rad);
                    seedFlow =
                        clouds(vec3(spin(u, -tick * .022 + seed + .76 * rad) * 3., rad * 2. + tick * .093));
                }
                float push = bell((fract((t * .05 + rad / 2.48) + .098 * (seedFlow - .5)) - .5) / .082);
                float mass = rise * (.17 + seedFlow * .47 + .62 * lip) * soft;
                c += red * (mass + uptime * push * seedFlow * .25 * mix(1., soft, smoothstep(0., 1.48, e))) *
                     cut(.1, 8., e);
                c += rose * (.33 * lip + .12 * push) * smoothstep(.49, .82, seedFlow) * soft;
                fog += mass * .87;
            } else {
                float rc = pit(), d = r - rc, w = streamScale(), rad = .59 + d / w;
                float phase = seed + spinOut() + .035 * t + 2.20 * log(3.1 / (max(.0, rad) + .21));
                vec2 v = spin(u, -phase);
                float arms = pow(max(.0, .5 + .5 * (v.x * v.x * v.x - 3. * v.x * v.y * v.y)), 4.);
                float core = bell((rad - .73) / .32);
                lip = bell((rad - 2.76) / .32);
                soft = cut(2.81, 3., rad) * cut(7.0, 8.29, e);
                float spinLight = (.31 + .65 * seedFlow) * (.21 + 1.18 * arms + .35 * lip + .81 * core);
                float hole = cut(-.026, aa * .65, d) * uptime;
                float thread = clouds(vec3(spin(u, -.137 * t - spinOut()) * 3.3, rad * 9. + .28 * t));
                float inside =
                    bell((d + .056 + .023 * sin(d * 36. + .48 * t + v.x * 3.)) / (.015 + aa * .26));
                float edge = bell((d - .018) / (.019 + aa * .4)) * (.35 + .92 * thread + .28 * arms);
                float silk = bell((d - .076) / (.125 + aa * .43));
                c += (violet * (rise + .29 * uptime + .32 * quiet * uptime) * spinLight +
                      .24 * blue * uptime * core) *
                     soft * (1. - hole);
                c += uptime * (lilac * edge * .92 + violet * silk * (.23 + .48 * thread) +
                               blue * inside * .3 * thread);
                fog += mix(soft * rise * (1.6 + spinLight), .995, hole);
            }
        }
        if (surface && r < 4.1 && bright > .0) {
            float source = skill > .5 ? .14 : .19;
            vec3 q = vec3(0, source, 0) - loc;
            float atten = bell((r - 2.89) / .48) * bell(loc.y / .71) * .118 +
                          uptime * (skill > .5 ? .3 : .105) * bell(length(q) / 1.64);
            c += mix(red, violet, skill) * atten * bright * litSide(world, center) *
                 (.32 + .68 * max(.0, dot(norm, normalize(q)))) * cut(.0, 5., e);
        }
        if (quiet < .5 && uptime > .0001) {
            vec4 bulk = skill < .5 ? leech(eye - center, ray, depth, t, seed)
                                   : disk(eye - center, ray, depth, t, seed);
            c += bulk.rgb;
            fog += bulk.a;
        }
        float weight = large > .5 ? .775 : 1.;
        add += c * weight;
        cover = 1. - (1. - cover) * (1. - min(.989, fog) * weight);
    }
    if (surface && bright > .0) {
        float nearActor = length(world - owner - vec3(0, 1.11, 0));
        float nearVictim = length(world - target - vec3(0, .97, 0));
        vec3 key = mix(rose, lilac, skill);
        add += bright * key *
               (heal * .52 * bell(nearActor / .86) +
                body * (contact * .24 * (1. - skill) + .07 * link) * bell(nearVictim / .74));
    }
    // 叠加时柔和压缩峰值，近端不冲白。
    float v = fade * protectedView;
    vec3 lum = add * v;
    lum = lum / (1. + .29 * lum);
    lum = min(lum, vec3(.83)) + .169 * (1. - exp(-max(vec3(0), lum - .83) * 5.92));
    result = vec4(scene * (1. - fade * cover) + lum, 1.);
}
