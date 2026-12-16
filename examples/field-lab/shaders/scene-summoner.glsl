void caster() {
    vec3 p = owner, ruby = mix(vec3(.67, .046, .12), vec3(.346, .127, .57), skill),
         light = mix(vec3(1., .22, .38), vec3(.79, .51, 1.), skill);
    for (int i = 0; i < 2; i++) {
        float k = float(i) * 2. - 1.;
        vec3 a = p + vec3(k * .162, 0, 0);
        box(a + vec3(-.155, .01, -.176), a + vec3(.156, .72, .148), 3, metal);
        box(a + vec3(-.16, .15, -.177), a + vec3(.16, .205, .163), 3, gold);
        vec3 hand = p + vec3(k * .476, 1.2, .12);
        box(hand + vec3(-.14, -.28, -.13), hand + vec3(.14, .246, .15), 3, slate);
        box(hand + vec3(-.138, -.24, .04), hand + vec3(.138, .064, .41), 3, metal);
        box(hand + vec3(-.153, -.19, .345), hand + vec3(.153, .04, .449), 3, gold);
        box(hand + vec3(-.101, -.16, .445), hand + vec3(.101, -.006, .475), 4, light);
        box(hand + vec3(-.194, .063, -.243), hand + vec3(.194, .35, .23), 3, ruby);
        box(hand + vec3(-.20, .224, -.251), hand + vec3(.2, .29, .232), 3, gold);
    }
    box(p + vec3(-.374, .28, -.206), p + vec3(.374, .86, .217), 3, ruby * .76);
    box(p + vec3(-.31, .7, -.23), p + vec3(.31, 1.49, .242), 3, ruby);
    box(p + vec3(-.323, .77, -.25), p + vec3(.323, .87, .253), 3, metal);
    box(p + vec3(-.18, .964, .241), p + vec3(.18, 1.335, .262), 3, slate);
    box(p + vec3(-.09, 1.04, .262), p + vec3(.09, 1.238, .282), 4, light);
    box(p + vec3(-.30, 1.47, -.231), p + vec3(.30, 2.007, .28), 3, ruby);
    box(p + vec3(-.23, 1.505, .28), p + vec3(.23, 1.924, .295), 3, metal * .38);
    box(p + vec3(-.196, 1.703, .295), p + vec3(.196, 1.752, .307), 4, light);
    box(p + vec3(-.048, 1.89, .28), p + vec3(.048, 2.078, .296), 3, gold);
}
