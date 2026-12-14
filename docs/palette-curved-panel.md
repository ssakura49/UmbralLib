# 连续双色与有厚度的曲面

本示例用 UmbralLib 的 `EnergyGeometry` 提交顶点，用 `AfterWorldOverlay.Layer` 绘制可控的正视和侧视对照。任意屏障、薄刃或能量片都可按自身尺寸生成网格。

## 连续双色

几何或材质提供覆盖率，以及独立的 0–1 强度。强度低时偏向副色，强度高时偏向主色。两个颜色在整张网格上连续变化，各面使用同一色阶。

`ContinuousPalette` 用通道平方近似线性光空间，在其中插值，再开方还原。原配色和选定配色各计算一次色阶。小幅选色时，把两个色阶的差值加到原色上。差距增大时，逐步混到选定色阶。默认配色保留原色，纯黑仍保留覆盖率。

示例使用保留 Alpha 的透明合成。纯加色材质的零 RGB 对背景没有贡献。希望纯黑可见时，可以使用透明合成或单独按覆盖率衰减背景。可选的近端降亮在换色后按亮度与覆盖率作用于 RGB，Alpha 沿用原覆盖率。Java 版在顶点计算色阶。片元版将能量装进 UV.x，将原色与覆盖率装进顶点 RGBA，在 [GLSL 程序](../examples/palette-panel/resources/assets/ulibprojectionprobe/shaders/core/palette.fsh)中用插值后的输入计算同一色阶。每次更改配色 uniform 前，先提交前一批网格。

## 曲面与侧边

`CurvedPanelMesh` 沿局部 X 分段。归一化横坐标为 `u` 时，中面取 `z = rise * u * u`。前后面各沿局部 Z 偏移半个厚度，上下边与两端封口，邻面共用对应顶点并使用相反边绕序。默认示例使用 24 段、宽 6 格、高 4.25 格、厚 0.05 格。弧高为 0 时得到仍有实体侧边的平板。这里的厚度是沿局部 Z 的间距。

世界渲染可在已有渲染阶段获取 `EnergyGeometry.energyType()` 对应的缓冲，传入相机相对的变换与配色。同一实例在普通阶段和光影合成后回调之间的切换可沿用 `PostComposite.deferred()`。需要预览时在渲染线程调用 `PanelOverlayExample.render()`，返回假时由调用方绘制回退，页面结束时调用 `close()`。

有厚度的网格提供了侧向可见的面。独立预览用于复查侧视和混色，两条路径共用一份几何。[世界对照](../examples/rendering-smoke/WorldProbe.java)用顶点版在干地、墙后及水面上方放置同一个曲面，分别走普通与光影合成后路径。水面下方、极佳画质以及多层透明几何相交时仍需各自对照。

## 自检

在仓库根目录运行以下命令。算法和拓扑检查只需要 Java 17。

```powershell
javac -encoding UTF-8 -d build/palette-panel-checks examples/palette-panel/ContinuousPalette.java examples/palette-panel/CurvedPanelMesh.java examples/palette-panel/PalettePanelChecks.java
java -cp build/palette-panel-checks example.umbralib.panel.PalettePanelChecks
```

检查覆盖默认原色、8 位单通道微调、双黑覆盖、近端降亮、曲面封边与平板封边。两份渲染示例需随 Forge 客户端和 UmbralLib 编译。

## Forge 实机对照

使用 Java 17、Forge 47.4.23 与 UmbralLib 0.4.1。同一 JAR 分别跑纯 Forge 和 Oculus 1.8.0、Embeddium 0.3.31、BSL 10.1。两个客户端都隐藏窗口并禁音。

从左到右分别是连续双色正视、旋转 90° 的曲面、双黑遮挡、旋转 90° 的平板封边。两组截图中渐变区相邻像素最大通道差均为 2，曲面侧视在采样行有 32 列可见像素，平板侧边有 2 列。双黑区域在明亮背景前仍可见。

在[统一夹具](../examples/rendering-smoke/README.md)中，片元版单独截图并按相同阈值对账。世界曲面的中心样本被石墙完整遮住，干地与水面上方均可见。水面图是固定机位的可见性验证。

| 顶点版 | 片元版 | 世界曲面 |
| --- | --- | --- |
| ![BSL 顶点双色与侧视对照](images/palette-panel/bsl.png) | ![BSL 片元双色与侧视对照](images/palette-panel/bsl-fragment.png) | ![石墙挡住中间曲面，左右仍可见](images/palette-panel/bsl-world.png) |

[纯 Forge 顶点版对照](images/palette-panel/forge.png)。

Summy 按本仓库的 MIT 许可贡献本示例。
