#version 300 es
precision highp float;
uniform vec3 eye, fw, rt, up;
uniform float lens;
uniform vec2 size;
vec3 dir() {
    vec2 uv = (2. * gl_FragCoord.xy - size) / size.y;
    return normalize(fw + lens * (uv.x * rt + uv.y * up));
}
float hash(vec2 p) {
    vec3 a = fract(p.xyx * vec3(.1031, .1030, .0973));
    a += dot(a, a.yzx + 33.33);
    return fract((a.x + a.y) * a.z);
}
float bell(float x) { return exp(-x * x); }
float cut(float a, float b, float x) { return 1. - smoothstep(a, b, x); }

uniform sampler2D dep, pattern;
uniform vec3 center, tint;
uniform float old, spacing, monochrome, rad, k, t, age, live, next, guard, fade, flash, freeze, danger, rem,
    quiet, lighting, pulse, progress, ground, shortI, vent;
in vec3 world;
out vec4 pixel;
float band(float d, float w, float aa) { return 1. - smoothstep(max(0., w - aa * .4), w + aa, abs(d)); }
float boxLine(vec2 p, vec2 a, vec2 b, float w, float aa) {
    vec2 d = b - a;
    return band(length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0., 1.)), w, aa);
}
void main() {
    vec4 z = texelFetch(dep, ivec2(gl_FragCoord.xy), 0);
    float depth = (z.x + z.y / 255.) * 160.;
    float dist = length(world - eye);
    if (dist > depth + .014)
        discard;
    vec2 x = (world.xz - center.xz) / rad;
    float r = length(x), a = atan(x.y, x.x);
    float aa = clamp(fwidth(r), .001, .032);
    if (r > 1.28)
        discard;
    float lift = 1. - guard * .56 * cut(.25, 2.65, dist);
    float awake = age >= 0. ? 1. : .46 + .54 * smoothstep(0., 5., t);
    float show = (1. - fade);
    float prep = smoothstep(-6., -.1, age);
    float done = age < 0. ? 0. : 1.;
    float natural = 1. - quiet;
    vec2 uv = .5 + x * (.5 / 1.024);
    float level = clamp(log2(512. * max(length(dFdx(x)), length(dFdy(x)))), 0., 4.);
    vec3 pat = textureLod(pattern, uv, level).rgb;
    vec3 edge = textureLod(pattern, uv, level + 1.77).rgb;
    vec3 broad = textureLod(pattern, uv, level + 3.13).rgb;
    float trim = cut(.957, 1., r), wave = .5 + .5 * sin(3. * a - .25 * t);
    vec2 fold = abs(x);
    vec2 q = vec2(min(fold.x, fold.y), max(fold.x, fold.y));
    float close = 0., rim = 0., detail = 0., burn = 0., contact = 0., disk = 0., ink = 0., aura = 0., fuse = 0.,
          stone = 0.;
    float tooth = fract((a + 3.141593) * 3.8197186 + .5) - .5;
    float tail = 1. - smoothstep(.0, .87, age);
    float hazard = max(danger, done * tail);
    float wait = k == 3. ? mix(.31, 1., next) : 1.;
    float pulseGlow = k == 1. ? flash : 0.;
    float width = .007 + (k == 1. ? .004 : 0.) + (.005 * flash);
    float ring = band(r - (1. - width), width, aa), halo = bell((r - .988) / .038);
    if (k == 0.) {
        float lock = smoothstep(9.75, 11.45, t);
        float l = .734 - .137 * lock - .058 * prep;
        float gate = mix(.08 + .92 * smoothstep(.133, .158, abs(tooth)), 1., freeze);
        rim = gate * mix(.84, 1.26, lock);
        close = hazard * (1. + 1.58 * bell((t - 10.4) / 1.19));
        detail = boxLine(q, vec2(0., l), vec2(.132, l + .121), .018, aa) +
                 .64 * boxLine(q, vec2(.042, l + .13), vec2(.117, l + .197), .008, aa);
        detail += .78 * band(q.x, .013, aa) * smoothstep(l + .071, l + .19, q.y) * cut(l + .235, l + .245, q.y);
        ink = .11 + .88 * prep;
        disk = 1. - smoothstep(.25, .95, r);
    } else if (k == 1.) {
        rim = .62 + .38 * progress;
        close = hazard * .9;
        detail = (.27 + .4 * wave) * band(r - .973, .0045, aa);
        ink = .43 + .57 * smoothstep(0., 26., t);
        float u = shortI > .5 ? .55 : bell((r - .175 * rem) / .185) * cut(4., 6., rem);
        burn = u * pulse;
        disk = .45 + .54 * wave;
    } else if (k == 2.) {
        rim = 1.24;
        close = hazard * (.73 + .41 * progress);
        float l = .70 - .45 * smoothstep(.02, 1., progress);
        float X = q.x;
        float Y = q.y - l;
        detail = boxLine(vec2(X, Y), vec2(0), vec2(.103, .134), .015, aa) +
                 boxLine(vec2(X, Y), vec2(.103, .134), vec2(.103, .205), .012, aa);
        detail += .66 * boxLine(vec2(X, Y), vec2(.038, -.052), vec2(.173, .114), .007, aa) +
                  .66 * boxLine(vec2(X, Y), vec2(.173, .114), vec2(.173, .191), .006, aa);
        detail += .7 * band(r - l * .78, .006, aa) * smoothstep(.12, .2, abs(sin(a * 2.)));
        detail += .9 * band(abs(X) + abs(Y - .112) * .29, .020, aa) * step(.042, Y);
        ink = .05 + .76 * prep;
        disk = .53 + .45 * bell(r / .3);
        stone = bell(r / .36) * (.58 * prep + .18 * flash) * show;
    } else {
        float f = smoothstep(-5., 0., age);
        rim = 1.08 + next * (.48 + f);
        close = hazard * wait;
        vec2 p = abs(x);
        if (mod(vent, 2.) > .5)
            p = p.yx;
        float l = .68 - .43 * f;
        detail = boxLine(p, vec2(l, 0), vec2(l + .105, .127), .023, aa) * next;
        detail += .8 * boxLine(p, vec2(l + .08, 0), vec2(l + .171, .12), .009, aa) * next;
        float bar = clamp(-age / (old > .5 ? 5. : spacing), 0., 1.);
        fuse = next * band(r - .817, .025, aa) * smoothstep(.01, .12, abs(tooth)) *
               cut(3.11 * bar, 3.11 * bar + .015, abs(a));
        if (old < .5 && next > .5) {
            // 只有下一个爆口显示倒计时。两束沿环相向烧尽，爆前合成一点。
            float arc = abs(a), front = 3.14159265 * bar;
            float teeth = smoothstep(.055, .18, abs(sin(a * spacing)));
            float wick = band(r - .805, .032, aa) * teeth * cut(front - .025, front + .025, arc);
            float ember = bell((r - .805) / .045) * bell((arc - front) / .083);
            fuse = wick * .84 + ember * 1.98;
            detail *= .48 + .52 * (1. - bar);
        }
        ink = .21 + .56 * next + .29 * prep;
        disk = .49 + .46 * f;
    }
    float ins = trim * ground;
    float m = age < 0. ? ink : 1.;
    float creep = age < 0. ? cut(m, m + .16, r) : cut(1. - fade, 1.26 - fade, r);
    float branches = cut(.03, .65, fade);
    float trunk = cut(.34, .98, fade);
    vec3 ch = vec3(trunk, branches, 0.);
    float core = dot(pat, ch) * ins * creep;
    float rimCrack = dot(edge, ch) * ins * creep;
    float wide = dot(broad, ch) * ins * creep;
    float charge = (age < 0. ? ink : (k == 1. ? .6 + burn * .95 : cut(0., k == 3. ? 5. : 6.7, age))) * show;
    float gap = (core * .83 + rimCrack * .81 + wide * .84) * (.63 + .28 * m);
    float depthFade = show * (.76 + .24 * natural);
    float occlusion = clamp((gap + .14 * ins * hazard + stone) * depthFade, 0., .92);
    vec3 lit = mix(tint, vec3(1., .89, .56), .11);
    vec3 hot = vec3(1., .90, .66);
    float mainRing = ring * (.73 + flash * .33) * rim + halo * (.21 + .125 * wave) * natural;
    float lines = pat.b * (.7 + .32 * wave) * step(r, 1.) + detail * 1.23 + fuse * 1.27;
    float gleam = (edge.b * .36 + broad.b * .38) * step(r, 1.02) * natural;
    vec3 color = lit * (mainRing + lines + gleam) * close * awake;
    if (k == 3. && next > .5 && monochrome < .5) {
        color *= vec3(1.12, .73, .38);
        color += vec3(.72, .23, .025) * (fuse + .32 * detail);
    }
    color += hot * (.54 * ring + .54 * detail) * close * flash;
    color += tint * (.15 * bell((r - .89) / .147) + disk * .075 * ins) * close * natural;
    color += tint * charge * (core * (.71 + .44 * wave) + rimCrack * .72 + wide * .82) * (.82 + burn);
    color += hot * (core * .73 * flash + burn * .72 * dot(pat.rg, vec2(.34, .69)) * creep * ins);
    color += tint * ins * flash * (.08 + .21 * cut(.36, .96, r));
    if (k == 2. || k == 3.) {
        float blast = k == 2. ? .29 : .54;
        color += mix(tint, hot, .74) * flash * (1.95 * bell(r / blast) + .65 * bell((r - .21) / .13));
    }
    if (old < .5 && k == 3. && next > .5) {
        float remain = clamp(-age / spacing, 0., 1.);
        float dots = bell((abs(a) - remain * 3.14159265) / .156) * bell((r - .805) / .087);
        color += hot * (.68 * dots + .58 * fuse) * awake;
    }
    if (k == 3. && age >= 0.) {
        float wavefront = .21 + .81 * (1. - exp(-1.15 * age));
        color +=
            hot * cut(.42, 3.4, age) * (.59 * bell((r - wavefront) / .055) + .33 * bell((r - wavefront) / .16));
    }
    color += lighting * natural * ground * tint *
             (flash * .32 * bell(r / .79) + wide * .25 * charge + .11 * bell((r - .96) / .17) * close);
    if (k == 0. && age >= 0.)
        color += tint * (.42 * rimCrack + .82 * core + .67 * wide) * cut(1., 5.65, age);
    if (k == 3.)
        color += next * tint * .17 * bell((r - .76) / .22) * (.63 + .37 * wave);
    if (k == 1. && monochrome < .5)
        color *= vec3(.94, .85, .72);
    if (k == 2. && monochrome < .5)
        color *= vec3(1., .84, .76);
    color *= cut(1.005, 1.265, r);
    pixel = vec4(1. - exp(-color * lift * 1.39), occlusion);
}
