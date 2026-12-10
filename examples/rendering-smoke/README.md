# 渲染测试夹具

夹具编译独立客户端探针，在 Windows 上分别启动五组 Forge 客户端。需要 Java 17、Python 3、可用的 OpenGL 环境、Forge 1.20.1 安装与合并过继承依赖和参数的启动清单。像素对账依赖 Pillow。各组使用独立输出目录。

在仓库根目录运行 `gradlew.bat build`。使用 `build/libs/umbralib-0.4.1.jar` 与 `build/createMcpToSrg/output.tsrg`。映射后的 Forge JAR 和 ForgeAutoRenamingTool 2.0.4 可从 ForgeGradle 缓存取得。编译缺少拆分出的 Forge 库时，通过 `--compile-lib` 逐个传入 mergetool API 或 FML 等 JAR。

在仓库根目录用 PowerShell 执行，下列变量填写本机路径。

```powershell
python examples/rendering-smoke/run.py `
  --minecraft $minecraftRoot --manifest $forgeVersionManifest --version-jar $forgeVersionJar `
  --java $java17 --forge-mapped $mappedForge --renamer $renamer `
  --mappings build/createMcpToSrg/output.tsrg --umbralib build/libs/umbralib-0.4.1.jar `
  --compile-lib $mergetoolApi --compile-lib $javaFmlLanguage --compile-lib $fmlCore `
  --shader-mod $oculus --shader-mod $embeddium --shader-pack $bsl `
  --output $freshOutputDirectory vanilla off bsl lifecycle lifecycle-bsl
python examples/rendering-smoke/verify.py $freshOutputDirectory
```

输出目录必须是新目录。启动器固定一份被测 JAR，编译本地隐藏窗口代理，使用固定离线测试档案、零主音量和 OpenAL 空输出。日志、截图与输入哈希保存在输出目录。

对账脚本按左、中、右分区检查品红色投影。有墙时只显示两侧，撤墙后三处都可见。独立层另核对红蓝采样、缓冲尺寸、绘制前后状态与关闭记录。用 `run.py --help` 查看参数。执行对账时保留 Python 断言。

Summy 按本仓库的 MIT 许可贡献示例与测试夹具。
