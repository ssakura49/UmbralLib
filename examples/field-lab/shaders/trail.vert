#version 300 es
precision highp float;
uniform vec3 eye, fw, rt, up, center;
uniform vec2 size;
uniform float lens, rad, terrain;
layout(location = 0) in vec3 pos;
layout(location = 1) in vec4 rgba;
layout(location = 2) in vec3 detail;
out vec3 world;
out vec4 paint;
out vec3 key;
void main() {
    if (terrain > .5) {
        int n = gl_VertexID;
        vec2 v = vec2((n == 1 || n == 2 || n == 4) ? 1. : -1., (n == 2 || n == 4 || n == 5) ? 1. : -1.);
        world = center + vec3(v.x * rad * 1.31, .019, v.y * rad * 1.31);
    } else
        world = pos;
    vec3 d = world - eye;
    float z = dot(d, fw);
    gl_Position = vec4(dot(d, rt) * size.y / size.x / lens, dot(d, up) / lens, 1.001 * z - .095, z);
    paint = rgba;
    key = detail;
}
