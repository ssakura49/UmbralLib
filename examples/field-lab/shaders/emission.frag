uniform sampler2D tex, dep, grain;
uniform vec3 target, drift;
uniform float clock, tick, e, fade, skill, flash, radius, power, age, warning, guard, front, lighting, runes,
    quiet, day, born, nozzle;
out vec4 result;
const vec3 coal = vec3(.83, .095, .011), amber = vec3(1., .378, .034), sun = vec3(1., .814, .31),
           lemon = vec3(.78, 1., .19), lime = vec3(.23, .88, .18);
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
// 两个交点独立裁剪。近面、背面都沿球面上升，火根随半径移动而非整屏发光。
// 主墙和碎焰各有自己的频率。沿球面取样，让远近两侧的流向都朝上。
vec3 flame(vec3 p, float d, float z, float R, vec3 ray, float shell) {
    if (d < .025 || d > z + .008) return vec3(0.);
    float lat = abs(p.y / R), rim = 1. - abs(dot(ray, p / R));
    vec2 axis = normalize(p.xz + vec2(.00001));
    float u = clock + .72 * e, m = clamp(.56 * R, 1.1, 5.45);
    float seed = noise3(vec3(axis * m * 1.4, clock * .081));
    float y = p.y - e * (.126 + .198 * seed);
    if (y < -.12 || y > 6.7) return vec3(0);
    float top = min(.89 * R, 2.64 + .098 * R), h = y / max(.15, top);
    vec3 f = vec3(axis * m, (y - u * .172) * .684);
    float warp = clouds(f * 1.14 + vec3(4., 0., u * .031));
    f.xy += vec2(-axis.y, axis.x) * (.51 + .91 * y) * (warp - .5);
    float curl = clouds(f * vec3(2.16, 2.16, 1.43) + vec3(1., 3., 0.));
    float fine = clouds(f * vec3(5.36, 5.36, 2.01) + vec3(vec2(2. * warp), u * .041));
    float heat = .68 * curl + .32 * fine - .41 * h + .14 * (warp - .52);
    float latMask = cut(.16, .93, lat) * cut(.62, 1.44, h);
    float hot = smoothstep(.12, .49, heat) * latMask;
    float film = bell((heat - .29) / .154) * latMask;
    float veil = (.062 + .103 * rim * rim) * cut(.24, .98, lat) * cut(.63, 1.7, h);
    // 主幕先烧穿，低处没有整齐向上移动的切面；小火簇最后熄灭。
    float thin = smoothstep(-.115, .14 + .21 * e, y) * cut(.23 + .94 * seed, 2.78 + seed * 4.2, e);
    float holes = smoothstep(.02, .26, heat + .35 - e * .154 + .26 * seed + .21 * (fine - .5));
    float life = thin * holes;
    float base = bell(y / (.21 + .19 * curl));
    vec3 fire = mix(vec3(.59, .087, .014), vec3(1., .41, .076), smoothstep(.18, .545, heat));
    vec3 hotLayer = fire * hot * (.32 + .51 * curl) + coal * .22 * film + vec3(.96, .208, .033) * veil;
    hotLayer += vec3(1., .65, .19) * base * (.18 + .31 * heat) * latMask;
    return hotLayer * shell * life * safe(d) * (.92 + .07 * day) * cut(.0, .02, d - z);
}
// 火墙尾侧的低矮碎火。独立于高处的橙色幕，根部按周向分片熄灭。
vec3 flares(vec3 p, float dist, float depth, float rad, float phase, float side) {
    if (dist < .025 || dist > depth || p.y < -.02 || p.y > 1.79 || rad < .18) return vec3(0);
    vec2 u = normalize(p.xz + vec2(.00001));
    float t = clock + .78 * e;
    vec2 st = u * max(1.35, rad * .83);
    float seed = clouds(vec3(st * 1.88, phase + clock * .086));
    float y = p.y - e * (.025 + .056 * seed), rise = y - t * .140;
    float bend = noise3(vec3(st * 2.38, rise * 2.)) + noise3(vec3(st * .94, t * .08)) - .99;
    st += vec2(-u.y, u.x) * (.14 + y * .45) * bend;
    float rand = clouds(vec3(st * 3.84, rise * 2.73 + phase));
    float fuel = (.59 * rand + .41 * seed) - .36 * y + .12 * bend;
    float root = bell(y / .087);
    float pieces = smoothstep(.31, .67, seed + .19 * (rand - .52));
    float k = smoothstep(.25, .48, fuel) * (.32 + .68 * pieces) * cut(.54, 1.27, y);
    float die = cut(.2 + seed, 3.31 + 5.7 * seed, e) * smoothstep(.09, .245, fuel + .24 * seed - .085 * e);
    vec3 color = mix(vec3(.94, .193, .015), vec3(1., .758, .263), smoothstep(.25, .58, fuel));
    return (.14 + .86 * pieces) * side * die * (color * k * (.717 + .46 * rand) + sun * root * .28 * pieces) *
           safe(dist) * smoothstep(-.09, .035, y);
}
// 把疏密不同的拂地丝束沿径向送向外缘，不叠加定宽描边。
vec3 pool(vec2 x, float r, float t) {
    if (r >= 3. || r < .38) return vec3(0);
    vec2 pos = x + drift.xz * .25, u = pos / max(.001, length(pos));
    float wave = r - t * .218;
    float turn = clouds(vec3(u * 2.56, wave * .84)) - .50;
    float fringe = smoothstep(1.45, 2.89, r);
    vec2 g = u + vec2(-u.y, u.x) * (.096 * sin(wave * 2.9 + u.x * 3.) + (.41 + .38 * fringe) * turn);
    float a = clouds(vec3(g * 3.8, r * .46 - t * .094));
    float b = clouds(vec3(g * 11.4 + turn, wave * .94));
    float plume = smoothstep(.29, .68, .77 * a + .23 * b);
    float stroke = bell((b + .25 * (a - .5) - .496) / .067);
    float st = clouds(vec3(x * 2.08 + turn * 2., r * 2.1 - t * .27));
    float ridges = bell((st - .54) / .068), v = clamp(plume + .52 * (st - .45), 0., 1.);
    float band = bell((r - 2.59 - .47 * turn - .30 * (st - .5)) / (.228 + .18 * plume));
    float strands = smoothstep(.38, 1.27, r) * cut(2.15, 2.8, r);
    float rise = smoothstep(-.19, .27, born * .35 - r);
    float soft = cut(2.78 + .23 * turn, 3., r);
    float disperse = smoothstep(-.45, .38, r - .40 * e) * cut(.35, 6.85, e);
    vec3 lo = vec3(.112, .209, .018), hi = vec3(.58, .68, .097);
    float breadth = .73 + .27 * rise;
    vec3 edge = lo * (.29 + .68 * v) * (.6 + band * .63) +
                hi * (.021 + .22 * ridges * v + .12 * st * st + .063 * stroke) * band;
    vec3 flow = (lo * .17 + hi * (.11 * stroke + .11 * ridges + .15 * st)) * strands * v * v * rise;
    return (edge * (.17 + .83 * band) * smoothstep(1.67, 2.23, r) * breadth * max(quiet, runes) + flow) *
           soft * disperse * (.64 + .23 * day + .51 * quiet);
}
// 视线同时裁到平底柱和可见深度。体积雾在外缘卷起，底部仍贴地。
vec4 haze(vec3 local, vec3 ray, float depth) {
    float aa = max(.0000001, dot(ray.xz, ray.xz)), bb = dot(local.xz, ray.xz),
          cc = dot(local.xz, local.xz) - 9.;
    float D = bb * bb - aa * cc;
    if (D <= 0.) return vec4(0.);
    D = sqrt(D);
    float a = max(.04, (-bb - D) / aa), z = min(depth, (-bb + D) / aa);
    float inv = 1. / (ray.y + .0000001), lo = (.006 - local.y) * inv, hi = (1.12 + .031 * e - local.y) * inv;
    a = max(a, min(lo, hi));
    z = min(z, max(lo, hi));
    if (z <= a) return vec4(0);
    float ds = (z - a) / 24., at = a + ds * (.42 + .16 * hash(gl_FragCoord.xy)), trans = 1.;
    vec3 fog = vec3(0);
    float t = clock + .58 * e;
    for (int i = 0; i < 24; i++, at += ds) {
        vec3 p = local + at * ray;
        float r = length(p.xz), y = p.y - .031 * e;
        float drain = smoothstep(-.55, .27, r - .375 * e + .04) * cut(1.8, 9., e);
        if (y < -.05 || drain < .001 || y > .74 + .34 * smoothstep(1.41, 2.69, r)) continue;
        vec2 x = p.xz + drift.xz * smoothstep(.1, 2.39, r) * .57;
        float l = length(x);
        vec2 u = x / max(l, .0001);
        float wave = l - t * .216;
        float ridge = smoothstep(1.12, 2.68, r), live = smoothstep(-.25, .26, born * .367 - r + .18);
        float curl = clouds(vec3(u * 3.12, wave * .77 - y * .9)) - .50;
        vec2 steer =
            u + vec2(-u.y, u.x) * (.11 * sin(wave * 2.78 + u.x * 3. + y * 1.83) + (.49 + .5 * ridge) * curl);
        float split = clouds(vec3(steer * 3.53, wave * .66 + y * .64));
        // 喷口贴在脚底：起步平铺，中间只抬一小段，外沿卷浪单独定高。
        float run = smoothstep(.26, 1.52, l), open = smoothstep(.28, 1.87, l);
        float head = mix(nozzle, .132, ridge) + .063 * run * (1. - ridge);
        float crest = bell((r - 2.505 - .59 * curl) / .315);
        float roll =
            crest * (.062 + .207 * split) * (.62 + .38 * sin(10. * r - 1.5 * y - t * .54 + curl * 5.));
        float center = head + roll + open * (.51 * curl + .061 * sin(3.43 * wave + split * 4.3));
        // 以半径减去时间得到向外流动的雾纹，不用结算节拍改变亮度。
        float gust = smoothstep(.24, .79, clouds(vec3(steer * 2.5, wave * .83 + curl * .55)));
        center += .073 * gust * open * cut(1.18, 2.07, l);
        float thick = .052 + .087 * split + .048 * open + .051 * crest;
        float core = bell((y - max(.043, center)) / thick);
        float blanket = bell((y - .079 - roll * .65 - .183 * curl) / (.102 + .095 * crest)) * ridge;
        if (core < .007 && blanket < .007) continue;
        vec3 coord = vec3(steer * (8.4 + 2. * ridge) + vec2(.56, -.21) * curl, wave * 1.12 + y * 2.74);
        float v = clouds(coord + vec3(.82 * y, .4 * y, split)), streak = bell((v - .515) / .061);
        float sheet = smoothstep(.32, .64, .69 * split + .31 * v + .07 * curl);
        float fan = smoothstep(.30, .72, clouds(vec3(u * 2.91 + curl * .35, wave * .36)));
        float jet = core * (.009 + (1.21 + 1.69 * gust) * sheet * sheet * sheet) *
                    (.48 + .58 * streak + .83 * v) * live;
        jet *= smoothstep(.13, .47, l) * mix(.34 + 1.15 * fan, 1., ridge);
        float edge = crest * (.29 + .62 * live) * max(quiet, runes);
        float floorFog =
            blanket * (.027 + .34 * edge + .11 * sheet * live) * (.4 + .96 * sheet + .45 * streak);
        // 外雾头有高低差，细薄的翻边随低雾转移，间隙处露出地面。
        float wisps =
            bell((y - .16 - .198 * curl - .19 * split - .12 * sin(r * 8.4 + 4.3 * curl - t * .52)) / .064) *
            crest * sheet * streak;
        float density = (jet * (.91 - .36 * ridge) + floorFog + wisps * live * .74) *
                        cut(2.695 + .29 * curl, 3., r) * drain;
        float alpha = (1. - exp(-ds * 1.88 * density)) * safe(at);
        vec3 color = mix(vec3(.085, .134, .012), vec3(.264, .362, .025), smoothstep(.35, .76, v + .2 * curl));
        color += vec3(.65, .74, .129) * (.16 * streak + .245 * sheet * sheet + .032 * edge + .36 * wisps);
        fog += alpha * trans * color;
        trans *= 1. - alpha;
    }
    return vec4(fog, 1. - trans);
}
void main() {
    vec2 uv = gl_FragCoord.xy / size;
    vec4 enc = texture(dep, uv);
    vec3 base = texture(tex, uv).rgb;
    float depth = (enc.r + enc.g / 255.) * 160.;
    vec3 r = dir(), O = eye - target, p = O + r * depth;
    float d = length(p.xz), R = max(.055, radius), wallDist = length(p), flick = clock + .26 * e, hot = power;
    float angle = atan(p.z, p.x + .00001),
          aa = max(.003, min(.068, depth * lens / size.y * 1.64 / max(.13, abs(r.y))));
    float deco = 1. - quiet, light = lighting * deco, mark = max(quiet, runes), trail = cut(.14, 2.7, e);
    float near = 1. - (front > .5 ? .45 * guard : guard * .96 * cut(.44, 4.25, abs(length(O) - R))) *
                          cut(.1, .71, length((uv - .5) * vec2(2., 1.)));
    vec3 c = vec3(0), n = normal(floor(enc.b * 255. + .5));
    bool ground = p.y < .012 && n.y > .5 && enc.a > .0;
    if (fade <= .0001) {
        result = vec4(base, 1);
        return;
    }
    if (skill < .5) {
        if (warning > .5) {
            float gather = power * power, u = angle * 3. + clock * .11, dist = d - .80;
            if (ground) {
                float seg = smoothstep(.42, .54, cos(u * 2.)),
                      accent = line(dist, .018, aa) * (.62 + .48 * seg);
                c += mark * (amber * accent + sun * .76 * seg * line(dist - .07, .017, aa)) *
                     (.50 + .46 * power);
                c += deco *
                     (amber * bell(dist / .16) * .23 + sun * .76 * line(d - (1.41 - .87 * power), .012, aa) *
                                                           smoothstep(.1, .18, cos(4. * u))) *
                     trail;
            }
            if (enc.a > .0)
                c += light * (amber * (.09 + .39 * gather) * bell(d / 1.44) * bell(p.y / 1.73) +
                              sun * gather * .15 * bell(d / .63));
        } else {
            float q = dot(O, r), h = q * q - dot(O, O) + R * R, stretch = .97 + .03 * sin(clock * .67);
            if (h > 0. && R > .075) {
                h = sqrt(h);
                float back = -q + h, face = -q - h;
                if (quiet < .5) {
                    c += flame(O + back * r, back, depth, R, r, .51 * near);
                    c += flame(O + face * r, face, depth, R, r, near);
                } else {
                    for (int i = 0; i < 2; i++) {
                        float t = i == 0 ? face : back;
                        if (t < .04 || t >= depth) continue;
                        vec3 b = O + t * r;
                        c += amber * cut(0., R * .72, b.y) * (.19 + .49 * bell(b.y / .42)) * safe(t) * trail;
                    }
                }
            }
            // 沿实际波前向内错开两簇低火，避免重复整面球壳。
            if (quiet < .5 && R > .34) {
                for (int j = 0; j < 2; j++) {
                    float W = R - (j == 0 ? .055 : .427) * smoothstep(0., 1.64, R);
                    float det = q * q - dot(O, O) + W * W;
                    if (det <= 0.) continue;
                    float k = sqrt(det), first = -q - k, last = -q + k,
                          intensity = (j == 0 ? .86 : .52) * near;
                    c += flares(O + r * first, first, depth, W, float(j) * 3.12, intensity);
                    c += flares(O + r * last, last, depth, W, float(j) * 3.12, intensity * .68);
                }
            }
            if (enc.a > .0) {
                float dWall = wallDist - R, fall = bell(dWall / 1.25) * bell(p.y / 2.42),
                      f = bell(dWall / .51);
                float gain = .54 + .36 * noise3(p * 1.65 + clock * .11);
                float face = .39 + .61 * max(0., dot(n, normalize(vec3(-p.x * .12, 1.22 - p.y, -p.z * .12))));
                c += light * (amber * .45 * fall + coal * .21 * bell(dWall / 2.12) + sun * .105 * f) * gain *
                     face * near * cut(.2, 6.45, e);
                c += light * flash * (amber * .52 + sun * .15) * bell(length(p - vec3(0, .57, 0)) / 2.12);
                if (ground) {
                    float delta = d - R;
                    if (delta < .62 && delta > -3.25) {
                        vec2 ax = p.xz / max(.03, d);
                        vec2 st = ax * max(1.5, R * .84);
                        float t = clock + .56 * e;
                        float large = clouds(vec3(st, t * .115));
                        float chips = clouds(vec3(st * 4.2 + vec2(large), t * .23));
                        float frontJitter = (chips - .5) * .153 + (large - .5) * .21;
                        float root = delta + frontJitter, fray = clouds(vec3(p.xz * 3.53, t * .216));
                        float life = cut(.1 + large * .63, 1.32 + large * 2.21, e);
                        float mainBand = bell(root / (.039 + .055 * chips + aa)) * (.64 + .69 * fray);
                        float lip = bell((delta + .312 + .22 * large + .56 * frontJitter) /
                                         (.045 + .095 * fray + aa));
                        float island = smoothstep(.387, .65, .55 * large + .45 * fray);
                        float flecks = bell((delta + .204 + .103 * fray) / .23) *
                                       smoothstep(.34, .79, chips + fray * .16);
                        vec3 core = vec3(1., .795, .361) * mainBand + amber * .32 * bell(root / .227);
                        c += mark * life * core * (.77 + .51 * quiet) * near;
                        c += deco * near * (vec3(1., .54, .106) * lip * island * .96 + sun * flecks * .37) *
                             cut(.45 + chips, 2.47 + 4.23 * chips, e);
                        // 破碎热痕只落在火线扫过的内侧，留白隔断，不画第二圈连续的判定线。
                        float trailWidth = clamp(R * .42, .34, 2.24), back = -delta / trailWidth;
                        float stripe = clouds(vec3(st * 2.73 + frontJitter, back * .91 - t * .053));
                        float tail = bell((stripe - .53) / .09) *
                                     smoothstep(.40, .69, large + .24 * (chips - .44)) *
                                     smoothstep(.06, .4, back) * cut(.44, 1.21, back);
                        c += deco * (amber * .33 * tail + coal * .19 * flecks) *
                             cut(.26 + chips * 1.84, 3.32 + large * 4.12, e) * near;
                    }
                }
            }
            // 从身体高度发出的短促热闪，仅在起爆时出现。
            vec3 k = vec3(0., .7, 0.) - O;
            float a = dot(k, r);
            if (a > 0. && a < depth)
                c += flash * deco * amber * .73 * bell(length(k - a * r) / 1.47) * safe(a);
        }
    } else {
        float strokeClock = clock + e * .48;
        if (enc.a > .001) {
            float port = bell(length(vec3(p.x, p.y - nozzle, p.z)) / .58) * .070 * smoothstep(0., 1.3, born);
            float arcGlow = bell((d - 2.48) / .64) * bell(p.y / .44) * cut(2.69, 3.05, d);
            c += light * vec3(.78, .89, .18) * (port + .084 * arcGlow) * cut(.1, 4.8, e);
            if (ground && d < 3.) {
                vec3 gas = pool(p.xz, d, strokeClock);
                base *= 1. - fade * min(.38, dot(gas, vec3(.42, .29, .07)));
                c += gas;
            }
        }
        if (quiet < .5) {
            vec4 fog = haze(O, r, depth);
            base *= 1. - fog.a * near * .89 * fade;
            c += fog.rgb * near;
        }
    }
    result = vec4(base + c * fade, 1.);
}
