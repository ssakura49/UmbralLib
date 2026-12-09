package com.ssakuracotero.umbralib.internal.client;

import com.mojang.blaze3d.systems.RenderSystem;
import com.mojang.blaze3d.vertex.BufferBuilder;
import com.mojang.blaze3d.vertex.VertexConsumer;
import com.ssakuracotero.umbralib.Umbralib;
import com.ssakuracotero.umbralib.api.client.render.PostComposite;
import com.ssakuracotero.umbralib.api.client.render.PostCompositeLayer;
import com.ssakuracotero.umbralib.api.client.render.VisualRenderTypes;
import com.ssakuracotero.umbralib.api.client.render.VisualMaterials;
import com.ssakuracotero.umbralib.api.client.render.ClientVisualShaders;
import net.minecraft.client.Minecraft;
import net.minecraft.client.multiplayer.ClientLevel;
import net.minecraft.client.renderer.MultiBufferSource;
import net.minecraft.resources.ResourceLocation;
import net.minecraftforge.api.distmarker.Dist;
import net.minecraftforge.client.event.RenderLevelStageEvent;
import net.minecraftforge.eventbus.api.SubscribeEvent;
import net.minecraftforge.fml.common.Mod;
import org.joml.Matrix4f;
import org.lwjgl.opengl.GL11;
import org.lwjgl.opengl.GL14;

import java.util.ArrayList;
import java.util.List;
import java.util.function.Consumer;

@Mod.EventBusSubscriber(modid = Umbralib.MODID, value = Dist.CLIENT, bus = Mod.EventBusSubscriber.Bus.FORGE)
public final class SurfaceLayerDispatcher {
    private record Vertex(float x, float y, float z, float r, float g, float b, float a,
                          float u, float v, int overlay, int light, float nx, float ny, float nz) {
        void emit(VertexConsumer out) { out.vertex(x,y,z,r,g,b,a,u,v,overlay,light,nx,ny,nz); }
    }
    private record Mesh(ResourceLocation material, ResourceLocation texture, Matrix4f projection,
                        Matrix4f modelView, boolean viewOffset, List<Vertex> vertices) { }
    private static final List<Mesh> PENDING = new ArrayList<>();
    private static final MultiBufferSource.BufferSource BUFFERS = MultiBufferSource.immediate(new BufferBuilder(4096));
    private static ClientLevel collecting;
    private static boolean initialized;
    private static boolean worldComplete;

    private SurfaceLayerDispatcher() { }

    private static void initialize() {
        if (initialized) return;
        initialized = true;
        PostComposite.register(new ResourceLocation(Umbralib.MODID, "surface_layers"), new PostCompositeLayer() {
            @Override public void render(Frame frame) {
                try {
                    if (frame.level() == collecting) for (Mesh mesh : PENDING) paint(mesh);
                } finally { reset(); worldComplete = true; }
            }
        });
    }

    @SubscribeEvent
    public static void beginWorld(RenderLevelStageEvent event) {
        initialize();
        if (event.getStage() == RenderLevelStageEvent.Stage.AFTER_SKY
                || event.getStage() == RenderLevelStageEvent.Stage.AFTER_SOLID_BLOCKS) {
            reset();
            collecting = PostComposite.deferred() ? Minecraft.getInstance().level : null;
        }
    }

    public static void reset() { PENDING.clear(); collecting = null; worldComplete = false; }

    public static void draw(ResourceLocation material, ResourceLocation texture, MultiBufferSource base,
                            boolean gui, boolean viewOffset, Consumer<VertexConsumer> geometry) {
        initialize();
        var capture = new Capture();
        geometry.accept(capture);
        if (capture.vertices.isEmpty() || capture.vertices.size() % 4 != 0) return;
        var mesh = new Mesh(material, texture, new Matrix4f(RenderSystem.getProjectionMatrix()),
                new Matrix4f(RenderSystem.getModelViewMatrix()), viewOffset, List.copyOf(capture.vertices));
        if (!gui && PostComposite.deferred() && !PostComposite.inScope() && !worldComplete) {
            if (collecting == Minecraft.getInstance().level && collecting != null) PENDING.add(mesh);
            return;
        }
        if (base instanceof MultiBufferSource.BufferSource source) source.endBatch();
        PostCompositeDispatcher.compositedSurface(() -> paint(mesh));
    }

    private static void paint(Mesh mesh) {
        // This is an optional overlay: a missing program retains the caller's original base and tint.
        if (!ClientVisualShaders.available(VisualMaterials.get(mesh.material()).shader())) return;
        var projection = new Matrix4f(RenderSystem.getProjectionMatrix());
        var sorting = RenderSystem.getVertexSorting();
        var shader = RenderSystem.getShader();
        boolean blend = GL11.glIsEnabled(GL11.GL_BLEND);
        boolean depth = GL11.glIsEnabled(GL11.GL_DEPTH_TEST);
        boolean cull = GL11.glIsEnabled(GL11.GL_CULL_FACE);
        boolean depthMask = GL11.glGetBoolean(GL11.GL_DEPTH_WRITEMASK);
        int depthFunc = GL11.glGetInteger(GL11.GL_DEPTH_FUNC);
        int srcRgb = GL11.glGetInteger(GL14.GL_BLEND_SRC_RGB), dstRgb = GL11.glGetInteger(GL14.GL_BLEND_DST_RGB);
        int srcAlpha = GL11.glGetInteger(GL14.GL_BLEND_SRC_ALPHA), dstAlpha = GL11.glGetInteger(GL14.GL_BLEND_DST_ALPHA);
        var modelView = RenderSystem.getModelViewStack();
        modelView.pushPose();
        try {
            RenderSystem.setProjectionMatrix(mesh.projection(), sorting);
            modelView.setIdentity();
            modelView.mulPoseMatrix(mesh.modelView());
            RenderSystem.applyModelViewMatrix();
            VertexConsumer out = BUFFERS.getBuffer(VisualRenderTypes.material(mesh.material(), mesh.texture(), mesh.viewOffset()));
            for (Vertex vertex : mesh.vertices()) vertex.emit(out);
            BUFFERS.endBatch();
        } finally {
            BUFFERS.endBatch();
            modelView.popPose();
            RenderSystem.applyModelViewMatrix();
            RenderSystem.setProjectionMatrix(projection, sorting);
            RenderSystem.setShader(() -> shader);
            RenderSystem.depthMask(depthMask);
            RenderSystem.depthFunc(depthFunc);
            if (depth) RenderSystem.enableDepthTest(); else RenderSystem.disableDepthTest();
            if (cull) RenderSystem.enableCull(); else RenderSystem.disableCull();
            RenderSystem.blendFuncSeparate(srcRgb, dstRgb, srcAlpha, dstAlpha);
            if (blend) RenderSystem.enableBlend(); else RenderSystem.disableBlend();
        }
    }

    private static final class Capture implements VertexConsumer {
        final List<Vertex> vertices = new ArrayList<>();
        float x,y,z,r=1,g=1,b=1,a=1,u,v,nx,ny,nz;
        int overlay,light;
        boolean fixed;
        @Override public VertexConsumer vertex(double x,double y,double z) { this.x=(float)x;this.y=(float)y;this.z=(float)z;return this; }
        @Override public VertexConsumer color(int r,int g,int b,int a) { if(!fixed){this.r=r/255f;this.g=g/255f;this.b=b/255f;this.a=a/255f;}return this; }
        @Override public VertexConsumer uv(float u,float v) {this.u=u;this.v=v;return this;}
        @Override public VertexConsumer overlayCoords(int u,int v) {overlay=u|(v<<16);return this;}
        @Override public VertexConsumer uv2(int u,int v) {light=u|(v<<16);return this;}
        @Override public VertexConsumer normal(float x,float y,float z) {nx=x;ny=y;nz=z;return this;}
        @Override public void endVertex() {vertices.add(new Vertex(x,y,z,r,g,b,a,u,v,overlay,light,nx,ny,nz));}
        @Override public void defaultColor(int r,int g,int b,int a) {fixed=false;color(r,g,b,a);fixed=true;}
        @Override public void unsetDefaultColor() {fixed=false;}
    }
}
