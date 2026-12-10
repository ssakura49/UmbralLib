#version 150

uniform mat4 Clip;
in vec3 Position;
in vec2 UV0;
out vec2 patternUv;

void main() {
    patternUv = UV0;
    gl_Position = Clip * vec4(Position, 1.0);
}
