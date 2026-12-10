# Rendering smoke fixture

The fixture builds a separate client probe and launches five isolated Forge instances on Windows. No files are written to the input installation. It needs Java 17, Python 3, a complete Forge 1.20.1 client installation with a flattened launcher version manifest (including inherited libraries and arguments), and a working OpenGL client. Install Pillow for the verification step.

Build UmbralLib at the repository root with `gradlew.bat build`. Use `build/libs/umbralib-0.4.1.jar` and the build's mapping file `build/createMcpToSrg/output.tsrg`. Use the ForgeGradle mapped Forge jar and ForgeAutoRenamingTool (renamer) 2.0.4 from the ForgeGradle cache. If the compiler requires split Forge libraries such as the mergetool API or FML libraries, pass their local jars with repeated `--compile-lib` arguments.

Run from the repository root in PowerShell, substituting the paths for your installation.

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

The output directory must be new. All modes use the same captured UmbralLib jar. The launcher compiles its test-only window agent, uses a fixed offline test profile, sets master volume to zero and selects the OpenAL null driver. Forge, the renderer and shader packs are supplied by the caller. Logs, screenshots and input hashes stay in the output directory.

The projection test measures separately the left, center and right image regions. A magenta projection must appear only in the left and right with the wall up, then in all three once it is removed. The overlay test checks the red and blue samples, sizes and deletion events. Run `python examples/rendering-smoke/run.py --help` for the arguments. The verifier uses Python assertions; run it without `-O`.

Summy contributed the examples and fixture under the repository's MIT license.
