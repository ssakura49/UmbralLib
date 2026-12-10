#version 150

uniform sampler2D ColorCopy;
uniform sampler2D ReceiverDepth;
uniform sampler2D Occluders;
uniform mat4 InverseClip;
uniform vec3 GridCorner;
uniform vec4 StartRadius0;
uniform vec4 StartRadius1;
uniform vec3 End0;
uniform vec3 End1;
uniform vec3 Tint0;
uniform vec3 Tint1;

in vec2 uv;
out vec4 fragColor;

const int GRID_SIZE = 32;
const float EPSILON = 0.0001;

vec3 unproject(ivec2 pixel, ivec2 size, float depth) {
    vec2 ndc = ((vec2(pixel) + 0.5) / vec2(size)) * 2.0 - 1.0;
    vec4 local = InverseClip * vec4(ndc, depth * 2.0 - 1.0, 1.0);
    return local.xyz / local.w;
}

vec3 neighbor(ivec2 pixel, ivec2 size, vec3 surface) {
    pixel = clamp(pixel, ivec2(0), size - 1);
    float depth = texelFetch(ReceiverDepth, pixel, 0).r;
    if (depth >= 0.999999) return vec3(1e6);
    return unproject(pixel, size, depth) - surface;
}

vec3 shorter(vec3 a, vec3 b) {
    return dot(a, a) <= dot(b, b) ? a : b;
}

bool insideGrid(ivec3 cell) {
    return all(greaterThanEqual(cell, ivec3(0))) && all(lessThan(cell, ivec3(GRID_SIZE)));
}

// 接收者可能看得见光源，也可能与光源之间隔着屏幕以外的墙。这里走三维体素，独立于相机深度。
bool visibleFrom(vec3 surface, vec3 emitter) {
    vec3 ray = emitter - surface;
    float reach = length(ray);
    if (reach < EPSILON) return true;
    vec3 direction = ray / reach;
    vec3 start = surface - GridCorner;
    ivec3 cell = ivec3(floor(start + direction * EPSILON));
    if (!insideGrid(cell) || !insideGrid(ivec3(floor(emitter - GridCorner)))) return false;

    ivec3 step = ivec3(sign(direction));
    vec3 nextWall = vec3(cell) + vec3(greaterThan(step, ivec3(0)));
    vec3 jump = 1.0 / max(abs(direction), vec3(EPSILON));
    vec3 next = abs(nextWall - start) * jump;
    for (int axis = 0; axis < 3; ++axis) {
        if (step[axis] == 0) next[axis] = 1e6;
    }
    float entry = 0.0;
    // 射线两端都在立方体内，每个坐标轴最多跨 GRID_SIZE - 1 条边。
    for (int i = 0; i < 3 * GRID_SIZE; ++i) {
        float edge = min(next.x, min(next.y, next.z));
        if (min(edge, reach) > entry + EPSILON
                && texelFetch(Occluders, ivec2(cell.x + GRID_SIZE * cell.z, cell.y), 0).r > 0.5) {
            return false;
        }
        if (edge >= reach - EPSILON) return true;
        for (int axis = 0; axis < 3; ++axis) {
            if (next[axis] <= edge + EPSILON) {
                cell[axis] += step[axis];
                next[axis] += jump[axis];
            }
        }
        if (!insideGrid(cell)) return false;
        entry = edge;
    }
    return false;
}

vec3 contribution(vec4 startRadius, vec3 end, vec3 tint, vec3 surface, vec3 normal) {
    if (startRadius.w <= 0.0) return vec3(0.0);
    vec3 segment = end - startRadius.xyz;
    float segmentSq = dot(segment, segment);
    // 零长线段就是点光，长线连续求最近发光点，无需把光束拆成一排亮点。
    float along = clamp(dot(surface - startRadius.xyz, segment) / max(segmentSq, EPSILON), 0.0, 1.0);
    vec3 emitter = startRadius.xyz + along * segment;
    vec3 incoming = emitter - surface;
    float distanceSq = dot(incoming, incoming);
    float radiusSq = startRadius.w * startRadius.w;
    if (distanceSq >= radiusSq) return vec3(0.0);
    float facing = max(0.0, dot(normal, incoming) / sqrt(max(distanceSq, EPSILON)));
    if (facing <= 0.0 || !visibleFrom(surface + normal * 0.035, emitter)) return vec3(0.0);
    float relativeSq = distanceSq / radiusSq;
    float falloff = (1.0 - relativeSq) * (1.0 - relativeSq) / (1.0 + 3.0 * relativeSq);
    return tint * facing * falloff;
}

void main() {
    ivec2 size = textureSize(ReceiverDepth, 0);
    ivec2 pixel = clamp(ivec2(uv * vec2(size)), ivec2(0), size - 1);
    vec4 base = texelFetch(ColorCopy, pixel, 0);
    float depth = texelFetch(ReceiverDepth, pixel, 0).r;
    fragColor = base;
    if (depth >= 0.999999) return;

    vec3 surface = unproject(pixel, size, depth);
    vec3 dx = shorter(neighbor(pixel + ivec2(1, 0), size, surface),
            -neighbor(pixel - ivec2(1, 0), size, surface));
    vec3 dy = shorter(neighbor(pixel + ivec2(0, 1), size, surface),
            -neighbor(pixel - ivec2(0, 1), size, surface));
    vec3 crossed = cross(dx, dy);
    if (dot(crossed, crossed) <= 1e-14) return;
    vec3 normal = normalize(crossed);
    if (dot(normal, surface) > 0.0) normal = -normal;
    vec3 light = contribution(StartRadius0, End0, Tint0, surface, normal)
            + contribution(StartRadius1, End1, Tint1, surface, normal);
    // 从已着色的画面估计材质响应，保留纹理起伏。示例无需读写原版方块光照。
    vec3 response = clamp(sqrt(max(vec3(0.0), base.rgb)) * 2.5 + 0.10, 0.0, 1.0);
    vec3 received = vec3(1.0) - exp(-light * response);
    fragColor = vec4(base.rgb + (vec3(1.0) - base.rgb) * received, base.a);
}
