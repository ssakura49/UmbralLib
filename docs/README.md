# UmbralLib 渲染接入

本组示例面向 Minecraft 1.20.1 Forge，使用 UmbralLib 0.4.1 的现有 API。客户端探针和着色器位于 `examples/`，通过独立夹具构建。

| 主题 | 内容 |
| --- | --- |
| [渲染阶段与独立缓冲](rendering-integration.md) | 普通画质和光影下的世界绘制、私有深度、资源回收及场景遮挡 |
| [连续双色与厚曲面](palette-curved-panel.md) | 顶点版、片元版、纯黑覆盖、近端降亮和可从侧面看见的封边 |
| [场景受光](environment-light.md) | 保留命中点、沿真实命中面布光、用实体遮挡校验墙面与墙背，以及长束的空间分段 |
| [静默复跑](../examples/rendering-smoke/README.md) | 重混淆、独立测试世界、日志、截图及像素对账 |

示例和夹具按仓库的 [MIT 许可](../LICENSE) 提供。
