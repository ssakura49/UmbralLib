# Forge 1.20.1 渲染接入指南

[渲染示例索引](README.md)

UmbralLib 提供两个晚阶段绘制入口。世界中的几何体用 `PostComposite`，叠在世界画面上的独立场景用 `AfterWorldOverlay.Layer`。两者使用各自的深度缓冲。

## 普通画质与光影下的世界几何

客户端初始化时注册一次 `PostCompositeLayer`。普通阶段仍保留同一效果的绘制入口，`PostComposite.deferred()` 为真时跳过，避免一帧画两次。

```java
event.enqueueWork(() -> PostComposite.register(new ResourceLocation(MOD_ID, "projection"),
        new PostCompositeLayer() {
            @Override
            public void render(Frame frame) {
                drawProjection(frame.poseStack(), frame.camera().getPosition(), null);
            }
        }));
```

普通阶段将事件提供的姿态、相机位置与视锥传给同一个绘制函数。示例选用 `AFTER_PARTICLES`，开启光影时改由库在 `AFTER_LEVEL` 调用注册层。[完整投影示例](../examples/rendering-smoke/ProjectionProbe.java)的两条路径都使用 `StructureProjectionRenderer`。

- `Frame.poseStack()` 包含相机旋转。提交相机相对顶点，或把世界坐标与相机原点分别交给能处理两者的渲染器。走路晃动已在投影矩阵中，`ComputeCameraAngles` 附加的滚转角需另行处理。
- 场景深度只用于测试，保留给后续图层。示例验证了 Oculus 1.8.0 与 BSL 10.1 下不透明石墙的遮挡。需要采样深度或反算世界位置的效果，应成对保存同帧的深度与相机矩阵。透明表面和其他光影包需单独验证。
- 绘制阶段和着色器可用性分别判断。光影激活时仍走晚阶段，`forceVanillaRendering` 可使该阶段使用回退材质。光影状态未知时由常规阶段负责绘制。在选中的阶段内提交并刷新批次，结束时恢复效果动过的渲染状态。

## 独立预览与叠加层

由页面或叠加层持有一个 `AfterWorldOverlay.Layer`。在世界绘制结束后，从渲染线程调用，例如 `RenderGuiEvent.Pre`。先检查 `available()`，为假时走调用方的回退绘制。通过上下文传入投影、模型视图与颜色，在回调内使用给出的缓冲源提交几何。

叠加层自带颜色和深度附件，最后把颜色合成到调用方画面。各帧复用同一层，尺寸跟随主目标，持有者关闭时调用 `close()`。[叠加层示例](../examples/rendering-smoke/QuietOverlayProbe.java)先提交近红面，再提交更大的远蓝面。中心仍是红色，说明私有深度生效。示例读取内部句柄是为了验证关闭后资源确实释放。

局部预览如果需要采样场景深度或颜色，可以先把场景画入与预览矩形匹配的目标，再把特效合成到独立输出。读取第一个目标，写入第二个，最后按 GUI 裁剪范围复制输出。需要恢复调用方的读写 FBO、视口、裁剪及预览实际改动的状态。可参照[局部特效预览示例](local-effect-preview.md)。对账纹理时，分别检查 Minecraft 的着色器纹理槽与实际 OpenGL 绑定。

## 渲染验证

[测试夹具](../examples/rendering-smoke/README.md)在 Windows 上启动隐藏、禁音的 Forge 客户端。每组使用独立测试世界、重混淆后的 UmbralLib 和独立探针 JAR，保存输入哈希与游戏渲染目标截图。

| 环境 | 世界投影 | 独立层生命周期 |
| --- | --- | --- |
| Forge 47.4.23 | 走常规阶段，墙只遮住中间的投影 | 近红面盖住远蓝面，验证缩窗、重载与回收 |
| Oculus 1.8.0、Embeddium 0.3.31，关闭光影 | 走常规阶段，遮挡相同 | |
| 相同模组，开启 BSL 10.1 | 走晚阶段，遮挡相同 | 同样验证私有深度与生命周期 |

投影组在固定机位比对基准、有墙与撤墙。独立层先以 960 × 540 绘制，缩到 800 × 450 后重载资源，关闭时检查 FBO 和两张纹理。投影组同时检查晚阶段内自定义着色器的可用状态，截图中的几何由结构投影渲染器提交。

### Forge 47.4.23 实测

Java 17 的五组测试使用同一个重混淆 JAR。三组投影在有墙时中心区域都是 0 个品红像素，撤墙后都是 1,296 个。两组独立层分别通过 48 次绘制前后状态对账，以及缩窗、重载和资源释放检查。

| BSL 有墙 | BSL 撤墙 | 私有叠加层缩窗及重载后 |
| --- | --- | --- |
| ![石墙遮住中央的品红投影](images/rendering-smoke/bsl-wall.png) | ![三块品红投影均可见](images/rendering-smoke/bsl-open.png) | ![近处的小红面遮住远处的大蓝面](images/rendering-smoke/bsl-overlay-reloaded.png) |
