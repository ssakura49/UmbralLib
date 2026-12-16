# UmbralLib 渲染接入

本组示例面向 Minecraft 1.20.1 Forge，使用 UmbralLib 0.4.1 的现有 API。客户端探针和着色器位于 `examples/`，通过独立夹具构建。

| 主题 | 内容 |
| --- | --- |
| [渲染阶段与独立缓冲](rendering-integration.md) | 普通画质和光影下的世界绘制、私有深度、资源回收及场景遮挡 |
| [连续双色与厚曲面](palette-curved-panel.md) | 顶点版、片元版、纯黑覆盖、近端降亮和可从侧面看见的封边 |
| [方块面片点光](environment-light.md) | 保留命中点，沿真实命中面布光，用实体遮挡校验墙面与墙背 |
| [连续场景受光](scene-light-composite.md) | 同帧深度重建、点光与有限线光、沿光路遮挡及水体合成 |
| [局部特效预览](local-effect-preview.md) | 局部双目标、场景折射、草稿双色和近端保护 |
| [程序化光效](procedural-effects.md) | 按真实交点写入片元深度，绘制束、柱、冲击面、曲面边线、碰撞亮斑和厚度剑气 |
| [世界特效试验场](field-lab.md) | 六类 WebGL 2 配方：单笔法阵、束流、波带、电弧、位移与状态反馈，另有 Forge 射线示例 |
| [GUI 多笔描光](gui-trace.md) | 按弧长描边、错时收笔、确定性碎光、短边缩放和潮汐信标实拍 |
| [静默复跑](../examples/rendering-smoke/README.md) | 重混淆、独立测试世界、日志、截图及像素对账 |

![Forge 实机中的连续受光、局部预览和程序化特效](images/rendering-smoke/scene-preview-and-effects.jpg)

## 按需求选用

- 世界中已有网格、粒子或尾迹时，可从 UmbralLib 的 `EnergyGeometry`、`VolumeGeometry`、`VisualPulseRenderer`、`TrailRibbon`、`PostComposite` 和 `VisualMaterials` 开始。示例补充这些入口之外的深度、合成和材质写法。
- 实体预览已有 `EntityPreviewRenderer`。私人预览用 `AfterWorldOverlay`，需要读取局部颜色和深度时可参照双目标示例。世界实体的渐变白化、装备半透明与第一人称例外涉及原版及其他模组的渲染层，属于后续验证。
- 光束、光柱、爆发、冲击面与厚剑气有可运行的基础示例。持续扭动的锥膜、独立寿命的贴地雾片、火焰和环形符文可在此基础上使用各自的空间函数与时间包络。它们的完整视觉样式需要按下游效果验收。
- 本组示例以 Forge 为实测基线。迁移 NeoForge 时应重新核对阶段、目标绑定、着色器接口与画质分支。

示例和夹具按仓库的 [MIT 许可](../LICENSE) 提供。
