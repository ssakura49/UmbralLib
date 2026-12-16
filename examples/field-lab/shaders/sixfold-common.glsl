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

// 地面与上浮雾以同一处世界坐标、相位和墨色通道求衰减，环上留白不发雾。
float peak(float a, float n) { return pow(max(0., .5 + .5 * cos(a)), n); }
vec3 remaining(float a, float r, float decay) {
    float gap = .5 + .5 * cos(6. * a), dose = .5 + .5 * sin(3. * a + 13. * r);
    return vec3(cut(0., 10. + 3. * dose, decay), cut(4. + 3. * dose, 18. + 2. * gap, decay),
                cut(11. + 2. * gap, 25. + 3. * dose, decay));
}
float moving(float a, float r, float flow, float tick, float spin) {
    if (spin == 0. || tick <= 60.4)
        return 0.;
    float theta = a + flow * .31, opp = a - flow * .37;
    float tide = mix(.81 * peak(opp * 2. + .5, 8.) + .69 * peak(opp + 1.5, 24.),
                     peak(2. * theta - .55, 11.) + .44 * peak(3. * theta + 1.78, 13.), smoothstep(.43, .8, r));
    float glint =
        peak(3. * theta + .36, 138.) * smoothstep(.87, .965, r) + .63 * peak(2. * opp, 75.) * cut(.20, .3, r);
    return smoothstep(60.4, 66.9, tick) * spin *
           (.51 * tide + glint + .105 * peak(9. * theta + 1.7 * sin(2. * a + flow), 8.));
}
