uniform sampler2D src;
uniform float blur;
uniform vec2 center;
out vec4 col;
void main() {
    vec2 uv = gl_FragCoord.xy / size;
    vec3 c = texture(src, uv).rgb;
    if (blur > .00001) {
        vec2 v = uv - center;
        float border = smoothstep(.105, .51, length(v * vec2(1.42, 1.)));
        vec2 axis = v * blur * border;
        vec3 sum = vec3(0);
        for (int j = 0; j < 10; j++)
            sum += texture(src, uv - axis * (float(j) + .5) / 10.).rgb;
        c = mix(c, sum * .1, border * .76);
    }
    col = vec4(c, 1.);
}
