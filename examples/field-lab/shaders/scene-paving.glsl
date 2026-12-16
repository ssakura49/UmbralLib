vec3 p = eye + z * r;
vec2 cell = abs(n.y) > .5 ? p.xz : vec2(abs(n.x) > .5 ? p.z : p.x, p.y);
vec2 px = floor(cell * 16.);
float g = hash(px);
float noise = (g - .5) * .14 + (hash(floor(px / 2.)) - .5) * .1;
vec3 c = tint;
vec2 row = cell;
if (mat < 2.5) {
    if (mat == 2.) {
        row.y *= 2.;
        row.x += mod(floor(row.y), 2.) * .5;
    }
    vec2 f = fract(row), d = min(f, 1. - f) / vec2(1., mat == 2. ? 2. : 1.);
    float seam = min(d.x, d.y);
    float block = hash(floor(row));
    c *= .88 + noise + .22 * (block - .5);
    c *= mix(.51, 1., smoothstep(.001, .019, seam));
    if (f.y > .935 && f.y < .98 && mat == 2.)
        c *= 1.2;
    if (mat == 1.) {
        if (abs(p.z) > 3.98 && abs(p.z) < 4.16)
            c *= .83;
        c *= .74 + .24 * smoothstep(0., 1., min(16.7 - p.x, p.z + 12.));
    }
} else if (mat == 3.)
    c *= .98 + noise;
if (mat == 5.) {
    vec2 uv = floor((cell - vec2(0, 1.54)) * 16. + .5) / 16.;
    float k = length(uv);
    c *= .78 + noise + .12 * hash(vec2(floor(cell.x * 6.), 1.));
    if (abs(k - .8) < .044 || abs(k - .40) < .032 || k < .16)
        c = gold * .92;
    if (max(abs(uv.x), abs(uv.y)) > .94)
        c = gold * .69;
}
float key = max(0., dot(n, normalize(vec3(-.55, 1., .65))));
float occ = .70 + .30 * smoothstep(0., .64, p.y);
if (n.y > .5)
    occ = 1.;
float shade = .48 + .42 * key;
vec3 illumination = mix(vec3(.68, .77, .98), vec3(1.14, 1.18, 1.18), day) * shade;
if (day > .5) {
    float lit =
        step(-5.7, p.z + .9 * p.y) * smoothstep(-.04, .04, sin((p.x - p.z * .46 + p.y * .35) * 1.57) - .05);
    illumination += vec3(.34, .29, .20) * lit * key;
}
vec3 result = c * illumination * occ;
if (mat == 1.) {
    vec2 q = p.xz - target.xz; // 平面水面只验证底色对比与贴面光的可读性，不模拟游戏的透明通道。
    if (water > .5) {
        vec2 tile = floor(p.xz * 16.) / 16.;
        float wave = sin(tile.x * 3. + tile.y * 7.) * .5 + .5 * sin(tile.x * 1.62 - tile.y * 4.7);
        float caustic =
            smoothstep(.65, .83, wave) * .16 + smoothstep(.79, .991, hash(floor(tile * vec2(2., 4.)))) * .087;
        result = mix(vec3(.029, .15, .245), vec3(.067, .395, .53), day) +
                 vec3(.42, .81, .94) * (.055 * wave + .065 * g + caustic);
    }
