void dummy() {
    vec3 p = target, iron = vec3(.35, .389, .46), cloth = vec3(.125, .325, .45), dark = vec3(.115, .13, .184),
         bronze = vec3(.62, .375, .14);
    vec3 hot = vec3(.43, .94, 1.);
    for (int i = 0; i < 2; i++) {
        float k = float(i) * 2. - 1., dz = k * stride * .135;
        vec3 a = p + vec3(k * .151, 0, dz);
        guardBox(a + vec3(-.136, .01, -.13), a + vec3(.136, .74, .122), 3, dark);
        guardBox(a + vec3(-.141, .0, -.15), a + vec3(.14, .226, .179), 3, iron);
        guardBox(a + vec3(-.144, .30, -.136), a + vec3(.143, .351, .139), 3, bronze);
        vec3 hand = p + vec3(.463 * k, 1.28 + raise * .185, -dz + .07 + raise * .18);
        guardBox(hand + vec3(-.145, -.41, -.138), hand + vec3(.145, .12, .14), 3, cloth);
        guardBox(hand + vec3(-.16, -.527, -.16), hand + vec3(.16, -.26, .193), 3, iron);
        guardBox(hand + vec3(-.17, -.335, -.17), hand + vec3(.17, -.289, .206), 3, bronze);
        guardBox(hand + vec3(-.122, -.573, -.121), hand + vec3(.122, -.53, .149), 3, dark);
        guardBox(hand + vec3(-.19, .002, -.213), hand + vec3(.192, .20, .222), 3, dark);
        guardBox(hand + vec3(-.20, .051, -.229), hand + vec3(.205, .102, .233), 3, bronze);
        guardBox(hand + vec3(-.16, .18, -.167), hand + vec3(.16, .249, .182), 3, iron);
        guardBox(p + vec3(k * .26 - .042, 1.75, -.065), p + vec3(k * .26 + .042, 2.045, .05), 3, bronze);
    }
    guardBox(p + vec3(-.281, .61, -.185), p + vec3(.281, 1.423, .185), 3, cloth);
    guardBox(p + vec3(-.288, .71, -.203), p + vec3(.288, .827, .203), 3, dark);
    guardBox(p + vec3(-.088, .71, .203), p + vec3(.088, .835, .226), 3, bronze);
    guardBox(p + vec3(-.307, 1.13, -.21), p + vec3(.307, 1.412, .21), 3, iron);
    guardBox(p + vec3(-.115, 1.066, .21), p + vec3(.115, 1.286, .236), 3, bronze);
    guardBox(p + vec3(-.052, 1.127, .235), p + vec3(.052, 1.232, .262), 4, hot);
    guardBox(p + vec3(-.244, 1.41, -.248), p + vec3(.244, 1.894, .248), 3, dark);
    guardBox(p + vec3(-.252, 1.53, -.255), p + vec3(.252, 1.839, .254), 3, iron);
    guardBox(p + vec3(-.238, 1.581, .252), p + vec3(.238, 1.729, .27), 3, metal * .4);
    guardBox(p + vec3(-.198, 1.619, .272), p + vec3(.198, 1.67, .285), 4, hot);
    guardBox(p + vec3(-.048, 1.536, .272), p + vec3(.048, 1.788, .298), 3, bronze);
    guardBox(p + vec3(-.275, 1.745, -.266), p + vec3(.275, 1.81, .291), 3, bronze);
    guardBox(p + vec3(-.26, 1.809, -.255), p + vec3(.26, 1.923, .259), 3, iron);
}
