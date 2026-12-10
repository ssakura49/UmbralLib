#version 150

uniform mat4 Clip;
uniform mat4 InverseClip;
uniform vec3 Center;
uniform vec3 Right;
uniform vec3 Up;
uniform vec3 Axis;
uniform vec3 Size;
uniform vec3 Pigment;
uniform float Strength;
uniform float Phase;
uniform int Kind;
uniform int BackLayer;

in vec2 screenPoint;
out vec4 fragColor;

const float EPSILON = 0.00001;
const vec2 EMPTY = vec2(1.0, -1.0);
const vec2 UNBOUNDED = vec2(-1e15, 1e15);

vec3 unproject(float z) {
    vec4 point = InverseClip * vec4(screenPoint, z, 1.0);
    return point.xyz / point.w;
}

vec3 toLocal(vec3 delta) {
    return vec3(dot(Right, delta), dot(Up, delta), dot(Axis, delta));
}

vec2 ellipsoid(vec3 start, vec3 ray) {
    // 缩放后求单位球交段。先算最近点，减轻大距离下判别式相减的精度损失。
    vec3 p = start / Size;
    vec3 v = ray / Size;
    float vv = dot(v, v);
    float center = -dot(p, v) / vv;
    vec3 nearest = p + center * v;
    float gap = 1.0 - dot(nearest, nearest);
    if (gap <= 0.0) return EMPTY;
    float offset = sqrt(gap / vv);
    return vec2(center - offset, center + offset);
}

vec2 cylinder(vec3 start, vec3 ray) {
    // 无穷圆柱侧壁区间与两端盖之间的轴向区间求交。
    vec2 p = start.xy / Size.xy;
    vec2 v = ray.xy / Size.xy;
    float vv = dot(v, v);
    vec2 radial = UNBOUNDED;
    if (vv > EPSILON * EPSILON) {
        float center = -dot(p, v) / vv;
        vec2 nearest = p + center * v;
        float gap = 1.0 - dot(nearest, nearest);
        if (gap <= 0.0) return EMPTY;
        float offset = sqrt(gap / vv);
        radial = vec2(center - offset, center + offset);
    } else if (dot(p, p) >= 1.0) {
        return EMPTY;
    }

    vec2 axial = UNBOUNDED;
    if (abs(ray.z) > EPSILON) {
        vec2 caps = (vec2(-Size.z, Size.z) - start.z) / ray.z;
        axial = vec2(min(caps.x, caps.y), max(caps.x, caps.y));
    } else if (abs(start.z) > Size.z) {
        return EMPTY;
    }
    return vec2(max(radial.x, axial.x), min(radial.y, axial.y));
}

void main() {
    vec3 eye = unproject(-1.0);
    // 中间裁剪深度处的点即可定向，避免远平面齐次坐标太小。
    vec3 viewRay = normalize(unproject(0.0) - eye);
    vec3 start = toLocal(eye - Center);
    vec3 ray = toLocal(viewRay);
    vec2 span = Kind == 1 ? cylinder(start, ray) : ellipsoid(start, ray);
    float chord = span.y - span.x;
    // 相切只产生一个点，忽略零厚度区间。眼睛在物体内时只可能画远交点。
    float hit = BackLayer == 1 ? span.y : span.x;
    if (chord <= EPSILON || hit <= EPSILON) discard;

    vec3 p = start + hit * ray;
    vec3 unit = p / Size;
    float alpha;
    float edge;
    if (Kind == 1) {
        float lengthFade = smoothstep(0.0, 0.24, chord / min(Size.x, Size.y));
        float travel = 0.5 + 0.5 * cos(14.0 * unit.z - Phase);
        float cap = smoothstep(0.96, 1.0, abs(unit.z));
        edge = mix(0.17 + 0.55 * travel * travel, 1.0 - length(unit.xy) * 0.55, cap);
        alpha = (0.34 + 0.43 * edge) * lengthFade;
    } else {
        vec3 normal = normalize(unit / Size);
        float rim = pow(1.0 - clamp(abs(dot(normal, ray)), 0.0, 1.0), 2.0);
        // 掠视时弦长趋零，渐隐两道解，避免近、远面在剪影边缘叠成硬线。
        float rimCoverage = smoothstep(0.0, 0.32, chord / min(Size.x, min(Size.y, Size.z)));
        if (Kind == 0) {
            float stripe = pow(0.5 + 0.5 * cos(19.0 * length(unit.xy) - Phase), 9.0);
            edge = max(rim, stripe * 0.72);
            alpha = (0.12 + 0.55 * edge) * rimCoverage;
        } else if (Kind == 2) {
            float ribs = pow(0.5 + 0.5 * cos(9.0 * atan(unit.x, unit.z + EPSILON) + Phase), 6.0);
            edge = max(rim, ribs * 0.65);
            alpha = (0.10 + 0.7 * edge) * rimCoverage;
        } else {
            edge = 0.45 + 0.55 * abs(unit.z);
            alpha = (0.46 + 0.48 * edge) * rimCoverage;
        }
    }
    if (BackLayer == 1) {
        alpha *= 0.63;
        edge *= 0.62;
    }
    alpha *= Strength;
    if (alpha < 0.011) discard;

    // 以交点而非包围四边形计算硬件深度，两个面可分别被同一面墙遮掉。
    vec4 projected = Clip * vec4(eye + hit * viewRay, 1.0);
    float depth = 0.5 + 0.5 * (projected.z / projected.w);
    if (!(depth > 0.0 && depth < 1.0)) discard;
    gl_FragDepth = depth;
    fragColor = vec4(mix(Pigment, vec3(1.0), edge * 0.78), alpha);
}
