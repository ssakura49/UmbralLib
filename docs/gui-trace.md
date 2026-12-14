# GUI 多笔描光 · 潮汐信标

## 是什么

在自己的 `Screen` 或 GUI 绘制回调里，用一组有起止时间的二维路径写出图形。每一笔保留线芯和柔光，笔尖带着一段高亮前进，碎光从笔尖经过的位置散开。可以让多笔同时起步、沿曲线反向写入，或在完笔后单独扫过一道光。

![潮汐信标，从两侧起笔，海浪交织，灯塔亮起并回落](images/rendering-smoke/tide-beacon.gif)

上图由 Forge 客户端固定时间采样导出，960 × 540，20 帧/秒，含最后的停留共 4 秒。示例使用 UmbralLib 的 `FxEnvelope` 与 `VisualMath`，通过原版 `guiOverlay` 批次绘制。图案、时序和探针在 `examples/` 内独立编译，接入时把需要的示例类放入下游客户端源码集。

| 入口 | 下游需要提供什么 | 可以替换什么 |
| --- | --- | --- |
| [TracePath](../examples/gui-trace/TracePath.java) | 一笔连续的 `Shape`、展平误差 | 直线、椭圆弧、二次或三次贝塞尔、闭合轮廓 |
| [TraceSequence](../examples/gui-trace/TraceSequence.java) | 种子、每笔的起止毫秒、RGB、宽度、碎光数 | 并行或交错起笔、碎光寿命和运动 |
| [TraceInk](../examples/gui-trace/TraceInk.java) | 当前 `GuiGraphics`、绘制矩形、设计直径、短边占比、GUI 缩放 | 线芯、辉光、短亮梢、圆形端帽、局部点光 |
| [TideBeacon](../examples/gui-trace/TideBeacon.java) | 从动画开始计算的毫秒数 | 独立图案和灯光编排，替换这里即可换题材 |

## 为什么这样画

1. **短边定尺寸。** 以图心为原点，Y 轴向下。示例外圈直径 200 个设计单位，目标直径为 `min(宽, 高) × 占比`。外侧刻度与辉光需要额外边距。以实际 GUI 缩放折回设计空间，避免小窗口细线消失。
2. **按走过的距离取样。** 初始化时用 JDK `java.awt.geom` 展平单笔并缓存累计弧长。读取当前进度时二分查找所在段，在段内插值。长直线与密集曲线接在一起时，笔尖速度仍由时间曲线控制。收笔处的亮梢取最后 15 个设计单位，长度与采样点疏密无关。
3. **让碎光跟着笔尖。** 先沿路径分层取位置 `p`，再用 `acos(1 − 2p) / π` 反解余弦缓动的到达时间。碎光有独立寿命，按当前时间直接算位置。相同种子和笔序下，倒拖、重播及跨帧跳转都能复现。换缓动曲线时同步更换反函数，或者用单调曲线查表反求时间。
4. **分清线芯、笔尖与余晖。** 线身由一个清晰的窄带和两层低透明度的宽带组成。相邻段共用斜接边，端部仅向外补半圆，闭合路径省略端帽。笔尖强度用 `sin(πp)^0.38`，到末端自然归零。完笔后单独用 `FxEnvelope.env` 调整灯室的峰值与衰退，使图案仍可辨认。

## 怎么接入

以下字段和方法放进使用 Mojang 映射的客户端界面类。在自己的 `render` 中画完背景后调用 `drawBeacon`，再画文字或按钮。计时起点由界面持有，缩窗时沿用原起点。开始新的一次播放时重设 `startedAt`。

```java
private final TideBeacon beacon = new TideBeacon();
private long startedAt = net.minecraft.Util.getMillis();

private void drawBeacon(net.minecraft.client.gui.GuiGraphics gui) {
    float age = net.minecraft.Util.getMillis() - startedAt;
    float guiScale = (float) net.minecraft.client.Minecraft.getInstance().getWindow().getGuiScale();
    beacon.draw(gui, age, 0.55f, guiScale);
}
```

实际加载时长可变。进度已知时可把进度映射到动画时间。进度未知时按单调时间绘制，到达收笔后保持末帧，界面关闭即结束。若渲染线程处于同步阻塞阶段，恢复绘制后会直接跳到对应时间。接入者决定屏幕生命周期，示例无需等待世界或玩家对象。

### 自定义一笔

```java
// 编排阶段，沿各自方向定义路径。各次 moveTo 代表不同笔画，应分别构造。
var line = new java.awt.geom.Path2D.Float();
line.moveTo(-60, 0);
line.curveTo(-30, -40, 30, 40, 60, 0);
var path = new TracePath(line, 0.12);
var sequence = new TraceSequence(42);
sequence.add(path, 100, 1300, 0x8ceaff, 2.3f, 12);

// 绘制阶段，每帧使用当前矩阵及窗口尺寸。timeMs、guiScale 来自调用方。
var ink = new TraceInk(gui, 0, 0, gui.guiWidth(), gui.guiHeight(), 200, 0.55f, guiScale);
sequence.draw(ink, timeMs, 1);
```

- 多点起笔时，镜像或旋转原始路径后分别加入同一时间段。若需要对向闭合，分别从两端定义半段路径。
- 交织留白时，将下穿笔画在交叉点两侧分段。例如先画 `ink.line(path, 0, 0.46f, 1, rgb, 1)`，再画 `ink.line(path, 0.54f, 1, 1, rgb, 1)`，最后画上穿线。按端帽半径额外留出间距。需要亮点跟随时用 `path.at(p)` 取同一弧长位置。
- 模型以 200 单位直径、0.12 单位展平误差为示例。特别尖锐的折返可拆为两笔，避免过宽辉光在转角自交。仅在图形变化时重建路径和碎光。使用裁剪时由宿主设置和恢复剪裁区。
- `TraceInk` 只在当前连续提交期间使用。切换到其他渲染批次后重新取得画笔。普通 GUI 透明混合适合深色背景；在亮底上需要更强对比时，可先给局部铺暗底。截图或读取像素前由调用者 `gui.flush()`。

## 复跑与边界

在仓库根目录可以用 JDK 17 独立验证弧长、重复点、跨段裁切、折角、闭合和非法输入。

```powershell
javac --release 17 -encoding UTF-8 -d build/trace-checks examples/gui-trace/TracePath.java examples/gui-trace/TracePathChecks.java
java -cp build/trace-checks example.umbralib.trace.TracePathChecks
```

按[静默复跑说明](../examples/rendering-smoke/README.md)选择 `trace trace-bsl`，用 `verify.py` 的 `--modes trace trace-bsl` 对账。[TraceProbe](../examples/rendering-smoke/TraceProbe.java) 在独立测试世界的 GUI 阶段铺黑底并采样。可选 JVM 参数 `-Dulib.probe.traceFrames=true` 额外保存 0～3600 ms 的全部 50 ms 间隔帧。

| 采样时点 | 检查项 |
| --- | --- |
| 0、350 ms | 空白首帧，左右同步起笔，波浪尚未亮起 |
| 1250 ms | 波浪出现，灯室仍暗。末帧后回看同一时刻，逐像素一致 |
| 2450、3600 ms | 灯室达到亮峰后回落，线芯保留，顶部端帽向外逐渐变暗 |
| 55% 和 50% | 比较稳定帧的居中与等比缩放，阈值包围框含四向刻度 |

Forge 1.20.1 / 47.4.23 上已分别用 UmbralLib 0.4.1 和 0.5.0 验证普通画质及 Oculus 1.8.0、Embeddium 0.3.31、BSL 10.1 组合。两种占比的可见宽度为 336、306 像素。0.5.0 两组的 73 张定时采样及回看、缩放共 75 对截图逐像素一致。真实存档切换时的生命周期、不同宿主的加载界面和其他加载器仍需在下游验证。
