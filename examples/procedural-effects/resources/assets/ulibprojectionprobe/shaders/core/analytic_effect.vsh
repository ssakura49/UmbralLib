#version 150

in vec3 Position;
out vec2 screenPoint;

void main() {
    screenPoint = Position.xy;
    gl_Position = vec4(screenPoint, 0.0, 1.0);
}
