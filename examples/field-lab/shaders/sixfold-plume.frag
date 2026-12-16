uniform sampler2D dep, source;
uniform vec3 origin, tone;
uniform float tick, guard, burst, day;
out vec4 col;
float noise2(vec2 p) {
    vec2 j = floor(p), u = fract(p);
    u = u * u * (3. - 2. * u);
    return mix(mix(hash(j), hash(j + vec2(1, 0)), u.x), mix(hash(j + vec2(0, 1)), hash(j + 1.), u.x), u.y);
}
void main() {
    vec3 ray = dir();
    vec2 enc = texture(dep, gl_FragCoord.xy / size).rg;
    float z = (enc.x + enc.y / 255.) * 160.;
    // 只积到最近的不透明面。所有取样都用场地的 XZ 坐标；纹向、宽度与露空由同一幅底纹给出。
    vec3 box = vec3(4.094, .72, 4.094), o = eye - origin - vec3(0, .751, 0);
    vec3 A = (-box - o) / (ray + .0000001), B = (box - o) / (ray + .0000001), lo = min(A, B), hi = max(A, B);
    float l = max(max(lo.x, lo.z), max(.09, lo.y)), end = min(min(hi.x, hi.z), min(z, hi.y));
    if (end <= l)
        discard;
    float stride = (end - l) / 112., shift = .5 + (hash(gl_FragCoord.xy) - .5) * .85;
    float mist = 0., silk = 0.;
    for (int j = 0; j < 112; j++) {
        float dist = end - (float(j) + shift) * stride;
        vec3 q = o + ray * dist;
        vec2 uv = q.xz / 8.192 + .5;
        float h = q.y + .72, u = h / 1.44;
        // 根部逐像素吻合，离地后再按高度小幅散开；不在横向平移或随相机扭转。
        float lod = clamp(4.35 * sqrt(u) + .57 * smoothstep(.04, .24, h), 0., 4.85) * smoothstep(.035, .12, h);
        vec3 rho = textureLod(source, uv, lod).rgb;
        if (dot(rho, vec3(1.)) < .001)
            continue;
        vec2 st = q.xz * 3.4;
        float n = noise2(st + vec2(h * 2.03 - .088 * tick, .061 * tick - 2.43 * h));
        float w = noise2(st * 2.76 + vec2(1.2 * n, .094 * tick - 3.7 * h));
        float f = .59 + .55 * n + .18 * w;
        vec3 v = clamp(1. - h / (vec3(1.33, .72, 1.04) * f), 0., 1.);
        float fade = 1. - guard * (.18 + .6 * cut(.1, 2.2, dist));
        float dens = dot(rho * sqrt(v) * v, vec3(4.35, 2.84, 2.73)) * smoothstep(.0, .076, h) * fade;
        mist += dens * (.16 + .74 * n + .66 * w);
        silk += dens * smoothstep(.61, .96, w) * smoothstep(.22, .78, n);
    }
    float angle = smoothstep(.0, .72, length(ray.xz));
    float amp = stride * (.17 + .83 * angle) * (1. + .43 * burst + .13 * day);
    vec3 fog = tone * vec3(.62, .84, 1.) * mist + mix(tone, vec3(1.), .41) * silk * 1.68;
    col = vec4(.75 * (1. - exp(-fog * amp * 1.54)), 0.);
}
