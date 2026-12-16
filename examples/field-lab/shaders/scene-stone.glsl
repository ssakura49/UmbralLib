void box(vec3 a, vec3 b, int m, vec3 c) {
    vec3 s = (a - boxOrigin) * inv, e = (b - boxOrigin) * inv, lo = min(s, e), hi = max(s, e);
    float t = max(lo.x, max(lo.y, lo.z));
    if (t < .001 || t >= z || t >= min(hi.x, min(hi.y, hi.z)))
        return;
    z = t;
    n = -sign(inv) * step(vec3(t - .00008), lo);
    mat = float(m);
    tint = c;
}
const vec3 stone = vec3(.33, .375, .445), edge = vec3(.425, .46, .515), slate = vec3(.185, .225, .295),
           gold = vec3(.64, .365, .13), metal = vec3(.16, .15, .185);
void pillar(vec3 p) {
    box(p + vec3(-.49, 0, -.49), p + vec3(.49, 5.85, .49), 2, stone);
    box(p + vec3(-.65, 0, -.65), p + vec3(.65, .46, .65), 2, edge);
    box(p + vec3(-.56, .46, -.56), p + vec3(.56, .7, .56), 2, slate);
    box(p + vec3(-.56, 3.43, -.56), p + vec3(.56, 3.65, .56), 2, slate);
    box(p + vec3(-.59, 3.65, -.59), p + vec3(.59, 3.75, .59), 3, gold);
    box(p + vec3(-.66, 3.75, -.66), p + vec3(.66, 4.02, .66), 2, edge);
    box(p + vec3(-.65, 5.72, -.65), p + vec3(.65, 6.05, .65), 2, edge);
}
void lamp(vec3 p) {
    box(p - vec3(.16, .24, .16), p + vec3(.16, .24, .16), 4, vec3(1., .68, .28));
    for (int i = 0; i < 2; i++) {
        float d = float(i) * .49;
        box(p + vec3(-.215, d - .30, -.215), p + vec3(.215, d - .19, .215), 3, metal);
        float x = float(i) * .30;
        box(p + vec3(x - .17, -.25, .15), p + vec3(x - .13, .25, .18), 3, gold);
    }
    box(p + vec3(-.1, .30, -.1), p + vec3(.1, .44, .1), 3, metal);
}
