#version 300 es
precision highp float;
layout(location = 0) in vec3 a;
layout(location = 1) in vec3 b;
layout(location = 2) in vec4 tone;
layout(location = 3) in vec2 extra;
uniform vec3 eye, fw, rt, up;
uniform float lens, guard;
uniform vec2 size;
out vec4 rgba;
out vec2 coord;
out float dist;
flat out float kind;
vec3 view(vec3 w) {
    vec3 v = w - eye;
    return vec3(dot(v, rt), dot(v, up), dot(v, fw));
}
void main() {
    vec3 p = view(a), q = view(b);
    vec2 c = vec2(float(gl_VertexID == 1 || gl_VertexID == 2 || gl_VertexID == 4),
                  float(gl_VertexID == 2 || gl_VertexID == 4 || gl_VertexID == 5));
    if (max(p.z, q.z) < .16) {
        gl_Position = vec4(2, 2, 2, 1);
        return;
    }
    // 掠过镜头的长光丝只裁掉近平面以内一段。
    if (p.z < .16)
        p = mix(p, q, (.16 - p.z) / (q.z - p.z));
    if (q.z < .16)
        q = mix(q, p, (.16 - q.z) / (p.z - q.z));
    vec2 s = p.xy / p.z, t = q.xy / q.z;
    vec2 d = t - s;
    float dl = length(d);
    d = dl < 1.e-6 ? vec2(1., 0.) : d / dl;
    float z = mix(p.z, q.z, c.x);
    float rad = max(min(extra.x / z, mix(2., .034, guard)), 1.85 * lens / size.y);
    vec2 screen = mix(s, t, c.x) + vec2(-d.y, d.x) * (c.y * 2. - 1.) * rad + d * (2. * c.x - 1.) * rad * .72;
    gl_Position = vec4(screen * vec2(size.y / size.x, 1.) * z / lens, 0., z);
    kind = extra.y;
    rgba = tone;
    coord = vec2(c.x, c.y * 2. - 1.);
    dist = z;
    rgba.a *= 1. - guard * (.12 + .54 * (1. - smoothstep(.20, 2.5, z)));
}
