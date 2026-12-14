package example.umbralib;

import com.mojang.blaze3d.vertex.VertexConsumer;
import com.ssakuracotero.umbralib.api.client.geometry.EnergyGeometry;
import net.minecraft.world.phys.Vec3;
import org.joml.Matrix4f;

/** 世界特效试验场的撞点算法在 Forge 中的最小示例。 */
final class FieldLabRays {
    private static final int CORE = 0xFFF6DE;
    private static final int SHEATH = 0xFF792B;
    private static final Vec3 START = new Vec3(-3.25, 201.15, 7.25);
    private static final Vec3 CONTACT = new Vec3(1.25, 201.45, 7.65);
    private static final Vec3 HIDDEN_FROM = new Vec3(-.35, 201.8, 11.25);
    private static final Vec3 HIDDEN_TO = new Vec3(.6, 201.8, 11.3);

    private FieldLabRays() { }

    static void draw(VertexConsumer out, Matrix4f pose, Vec3 camera, int frame) {
        // 验证夹具把游戏刻映射到渲染帧，业务接线应传入同步后的阶段与插值刻。
        double age = (frame - 70) / 5.0;
        if (age < 0) {
            ribbon(out, pose, camera, START, CONTACT, .014, CORE, .65);
            ribbon(out, pose, camera, HIDDEN_FROM, HIDDEN_TO, .025, CORE, .65);
            return;
        }
        double opacity = 1 - smooth(0, 2.1, age);
        var head = START.lerp(CONTACT, smooth(-.1, .52, age));
        var tail = START.lerp(CONTACT, smooth(.65, 2.05, age));
        ribbon(out, pose, camera, tail, head, .18, SHEATH, .78 * opacity);
        ribbon(out, pose, camera, tail, head, .072, CORE, opacity);
        ribbon(out, pose, camera, HIDDEN_FROM, HIDDEN_TO, .23, SHEATH, opacity);
        impact(out, pose, camera, CONTACT, age);
    }

    private static void impact(VertexConsumer out, Matrix4f pose, Vec3 camera, Vec3 contact, double age) {
        if (age < .25 || age >= 3.23) return;
        double t = age - .25;
        for (int i = 0; i < 14; i++) {
            double angle = i * 2.399963229728653;
            var direction = new Vec3(.36 + .25 * random(i + 500), Math.cos(angle), Math.sin(angle)).normalize();
            // 头部持续外移，尾部从后方追上。每条光丝独立变细并淡出。
            double velocity = .63 + random(i + 2009) * .92;
            double glide = .55 * (.08 + velocity * (t + .085) / (1 + .44 * (t + .085)));
            double reach = (.52 + 1.46 * random(i + 405)) * smooth(-.08, .69, t);
            double head = glide + reach;
            double tail = glide + reach * smooth(.69, 3.04 + .31 * random(i + 3012), t);
            double width = (.042 + .065 * random(i + 335)) * (1 - .68 * smooth(.75, 3.2, t));
            double opacity = 1 - smooth(.53, 2.96 + .27 * random(i + 380), t);
            ribbon(out, pose, camera, contact.add(direction.scale(tail)), contact.add(direction.scale(head)),
                    width, i % 3 == 0 ? CORE : SHEATH, opacity);
        }
    }

    private static void ribbon(VertexConsumer out, Matrix4f pose, Vec3 camera,
                               Vec3 a, Vec3 b, double width, int rgb, double alpha) {
        var axis = b.subtract(a);
        if (alpha <= 0 || axis.lengthSqr() < 1e-6) return;
        var side = axis.normalize().cross(camera.subtract(a.lerp(b, .5)).normalize());
        if (side.lengthSqr() < 1e-6) side = axis.normalize().cross(new Vec3(0, 1, 0));
        side = side.normalize().scale(width);
        vertex(out, pose, a.subtract(side).subtract(camera), rgb, alpha);
        vertex(out, pose, a.add(side).subtract(camera), rgb, alpha);
        vertex(out, pose, b.add(side).subtract(camera), rgb, alpha);
        vertex(out, pose, b.subtract(side).subtract(camera), rgb, alpha);
    }

    private static void vertex(VertexConsumer out, Matrix4f pose, Vec3 position, int rgb, double alpha) {
        EnergyGeometry.vertex(out, pose, (float) position.x, (float) position.y, (float) position.z, .5f, .5f,
                (rgb >> 16 & 255) / 255f, (rgb >> 8 & 255) / 255f, (rgb & 255) / 255f, (float) alpha);
    }

    private static double smooth(double a, double b, double t) {
        double u = Math.max(0, Math.min(1, (t - a) / (b - a)));
        return u * u * (3 - 2 * u);
    }

    private static double random(int index) {
        int bits = (index + 68123) * 0x85ebca6b;
        bits = (bits ^ (bits >>> 16)) * 0x7feb352d;
        bits = (bits ^ (bits >>> 15)) * 0x846ca68b;
        return Integer.toUnsignedLong(bits ^ (bits >>> 16)) / 4294967296.0;
    }
}
