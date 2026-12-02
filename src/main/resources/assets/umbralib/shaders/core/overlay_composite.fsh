#version 150

uniform sampler2D Sampler0;
uniform vec3 umbralib_Tint;
in vec2 texCoord;
out vec4 fragColor;

void main() {
    vec4 projected = texture(Sampler0, texCoord);
    if (projected.a <= 0.001) {
        discard;
    }
    fragColor = vec4(min(projected.rgb * umbralib_Tint, vec3(projected.a)), projected.a);
}
