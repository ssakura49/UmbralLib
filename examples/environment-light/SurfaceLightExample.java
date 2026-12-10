package example.umbralib.light;

import com.mojang.blaze3d.vertex.VertexConsumer;
import com.ssakuracotero.umbralib.api.client.geometry.EnergyGeometry;
import net.minecraft.core.BlockPos;
import net.minecraft.core.Direction;
import net.minecraft.world.level.ClipContext;
import net.minecraft.world.level.Level;
import net.minecraft.world.phys.BlockHitResult;
import net.minecraft.world.phys.HitResult;
import net.minecraft.world.phys.Vec3;
import org.joml.Matrix4f;

import java.util.ArrayList;
import java.util.List;

/** 用受光面网格演示实体遮挡。示例仅采样不透明的整格方块。 */
public final class SurfaceLightExample {
    private static final double FACE_BIAS = .004;
    private static final int SAMPLES = 3;
    private static final int SEARCH_RADIUS = 4;

    public record Light(Vec3 impact, Vec3 origin) { }
    public record Patch(Vec3 a, Vec3 b, Vec3 c, Vec3 d, float alpha) { }

    private SurfaceLightExample() { }

    public static Light place(Level level, BlockHitResult hit) {
        if (hit.getType() != HitResult.Type.BLOCK || hit.isInside()) return null;
        Vec3 impact = hit.getLocation();
        Vec3 normal = Vec3.atLowerCornerOf(hit.getDirection().getNormal());
        Vec3 origin = impact.add(normal.scale(.35));
        // 探针只接受无遮挡的发光侧。夹缝里的命中可以跳过此种简化受光。
        return unobstructed(level, impact.add(normal.scale(FACE_BIAS)), origin)
                ? new Light(impact, origin) : null;
    }

    public static boolean unobstructed(Level level, Vec3 from, Vec3 to) {
        return level.clip(new ClipContext(from, to, ClipContext.Block.COLLIDER,
                ClipContext.Fluid.NONE, null)).getType() == HitResult.Type.MISS;
    }

    // 仅在光源或场景发生变化时生成，画面每帧用同一份面片。
    public static List<Patch> sample(Level level, Light light) {
        var patches = new ArrayList<Patch>();
        BlockPos center = BlockPos.containing(light.origin());
        for (BlockPos block : BlockPos.betweenClosed(center.offset(-SEARCH_RADIUS, -SEARCH_RADIUS, -SEARCH_RADIUS),
                center.offset(SEARCH_RADIUS, SEARCH_RADIUS, SEARCH_RADIUS))) {
            if (!level.getBlockState(block).isSolidRender(level, block)) continue;
            for (Direction side : Direction.values()) {
                BlockPos neighbor = block.relative(side);
                if (!level.isEmptyBlock(neighbor)) continue;
                sampleFace(level, light.origin(), block, side, patches);
            }
        }
        return List.copyOf(patches);
    }

    private static void sampleFace(Level level, Vec3 light, BlockPos pos, Direction side, List<Patch> patches) {
        Vec3 normal = Vec3.atLowerCornerOf(side.getNormal());
        Vec3 face = Vec3.atCenterOf(pos).add(normal.scale(.5 + FACE_BIAS));
        if (light.subtract(face).dot(normal) <= 0) return;
        Vec3 reference = side.getAxis() == Direction.Axis.Y ? new Vec3(0, 0, 1) : new Vec3(0, 1, 0);
        Vec3 right = reference.cross(normal).scale(1.0 / SAMPLES);
        Vec3 up = normal.cross(right);
        Vec3 bottomLeft = face.subtract(right.add(up).scale(SAMPLES / 2.0));
        for (int y = 0; y < SAMPLES; y++) {
            for (int x = 0; x < SAMPLES; x++) {
                Vec3 a = bottomLeft.add(right.scale(x)).add(up.scale(y));
                Vec3 center = a.add(right.add(up).scale(.5));
                Vec3 incident = light.subtract(center);
                double fade = Math.max(0, 1 - incident.length() / SEARCH_RADIUS);
                if (fade <= 0 || !unobstructed(level, light, center)) continue;
                float alpha = (float) (.9 * fade * fade * (.3 + .7 * incident.normalize().dot(normal)));
                patches.add(new Patch(a, a.add(right), a.add(right).add(up), a.add(up), alpha));
            }
        }
    }

    public static void draw(VertexConsumer vertices, Matrix4f pose, Vec3 camera, List<Patch> patches) {
        for (Patch patch : patches) {
            vertex(vertices, pose, patch.a().subtract(camera), patch.alpha());
            vertex(vertices, pose, patch.b().subtract(camera), patch.alpha());
            vertex(vertices, pose, patch.c().subtract(camera), patch.alpha());
            vertex(vertices, pose, patch.d().subtract(camera), patch.alpha());
        }
    }

    private static void vertex(VertexConsumer vertices, Matrix4f pose, Vec3 p, float alpha) {
        EnergyGeometry.vertex(vertices, pose, (float) p.x, (float) p.y, (float) p.z, .5f, .5f,
                1, .76f, .36f, alpha);
    }
}
