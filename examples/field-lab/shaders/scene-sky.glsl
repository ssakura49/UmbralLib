vec3 sky(vec3 r) {
    vec2 s = vec2(atan(r.x, r.z), r.y);
    float a = floor(s.x * 64.);
    float h = .087 + .04 * sin(a * .1) + .023 * hash(vec2(a, 18)) + .035 * sin(a * .22);
    vec3 c = mix(vec3(.21, .36, .54), vec3(.08, .15, .28), smoothstep(.0, .3, s.y));
    if (day > .5)
        c = vec3(.78, .865, .93) - vec3(.49, .32, .11) * smoothstep(.015, .42, s.y);
    if (day < .5) {
        vec2 tile = vec2(s.x * 150., s.y * 160.);
        float stars = hash(floor(tile));
        if (stars > .994)
            c += vec3(.87, .95, 1.) * bell(length(fract(tile) - .5) * 6.) * (.45 + .43 * sin(stars * 987.));
        c += vec3(.025, .096, .09) * bell((s.y - .32 + sin(4. * s.x) * .23) * 3.);
    }
    if (s.y < h)
        c = mix(vec3(.13, .20, .29), vec3(.4, .52, .66), day);
    return c;
}
