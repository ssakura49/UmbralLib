# 渲染测试夹具

夹具编译独立客户端探针，在 Windows 上逐组启动独立的 Forge 客户端。需要 Java 17、Python 3、可用的 OpenGL 环境、Forge 1.20.1 安装与合并过继承依赖和参数的启动清单。像素对账依赖 Pillow。各组使用独立输出目录。

在仓库根目录运行 `gradlew.bat build`。使用 `build/libs/umbralib-0.4.1.jar` 与 `build/createMcpToSrg/output.tsrg`。映射后的 Forge JAR 和 ForgeAutoRenamingTool 2.0.4 可从 ForgeGradle 缓存取得。编译缺少拆分出的 Forge 库时，通过 `--compile-lib` 逐个传入 mergetool API 或 FML 等 JAR。

在仓库根目录用 PowerShell 执行，下列变量填写本机路径。

```powershell
python examples/rendering-smoke/run.py `
  --minecraft $minecraftRoot --manifest $forgeVersionManifest --version-jar $forgeVersionJar `
  --java $java17 --forge-mapped $mappedForge --renamer $renamer `
  --mappings build/createMcpToSrg/output.tsrg --umbralib build/libs/umbralib-0.4.1.jar `
  --compile-lib $mergetoolApi --compile-lib $javaFmlLanguage --compile-lib $fmlCore `
  --shader-mod $oculus --shader-mod $embeddium --shader-pack $bsl `
  --output $freshOutputDirectory vanilla off bsl lifecycle lifecycle-bsl panel panel-bsl world world-bsl `
  scene scene-fabulous scene-bsl preview preview-bsl effects effects-fallback effects-bsl effects-fallback-bsl `
  effects-rays effects-rays-bsl trace trace-bsl
python examples/rendering-smoke/verify.py $freshOutputDirectory
```

输出目录必须是新目录。每轮只编译并重混淆一份探针 JAR，各组使用相同探针及被测 JAR。启动器编译本地隐藏窗口代理，使用固定离线测试档案、零主音量和 OpenAL 空输出。日志、截图与输入哈希保存在输出目录。

| 组别 | 对账内容 |
| --- | --- |
| `vanilla`、`off`、`bsl` | 品红色投影、有墙及撤墙，以及普通阶段和光影合成后的调度 |
| `lifecycle`、`lifecycle-bsl` | 私有层红蓝采样、缩窗、重载、绘制状态与回收 |
| `panel`、`panel-bsl` | 顶点与片元分别绘制，检查连续双色、双黑覆盖及 90° 侧视 |
| `world`、`world-bsl` | 六面真实碰撞、正反面打光、基础方块光照、墙后及水面上方的曲面 |
| `scene`、`scene-fabulous`、`scene-bsl` | 同帧深度、点光与线光、墙背遮挡、视线前后透明层及降级 |
| `preview`、`preview-bsl` | 局部连续双色、前景遮挡、双黑吸收、近端保护、尺寸变化、关闭及重开 |
| `effects`、`effects-fallback`、`effects-bsl`、`effects-fallback-bsl` | 解析与网格两条路径、场景遮挡及曲面掠视 |
| `effects-rays`、`effects-rays-bsl` | 细线瞄准、射线贯通、撞点余光、墙体遮挡及完整清场 |
| `trace`、`trace-bsl` | [GUI 多笔描光](../../docs/gui-trace.md)的并行起笔、错时出现、灯光回落、端帽渐变、倒拖复现和短边缩放 |

只复跑部分组时，在对账命令末尾用 `--modes` 列出相同组名。执行对账时保留 Python 断言。

Summy 按本仓库的 MIT 许可贡献示例与测试夹具。
