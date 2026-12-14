"""在全新的 Windows Forge 实例内编译并运行渲染探针。"""

import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
from zipfile import ZIP_DEFLATED, ZipFile

HERE = Path(__file__).resolve().parent
MODES = (
    "vanilla", "off", "bsl", "lifecycle", "lifecycle-bsl", "panel", "panel-bsl", "world", "world-bsl",
    "scene", "scene-fabulous", "scene-bsl", "preview", "preview-bsl", "effects", "effects-fallback", "effects-bsl", "effects-fallback-bsl",
    "effects-rays", "effects-rays-bsl", "trace", "trace-bsl",
)
JAVA_ASM = "--add-exports=java.base/jdk.internal.org.objectweb.asm=ALL-UNNAMED"


def windows_rules_allow(rules=None):
    allowed = not rules
    for rule in rules or []:
        system = rule.get("os", {})
        if system.get("name", "windows") != "windows" or system.get("arch", "amd64") not in ("amd64", "x86_64"):
            continue
        if not rule.get("features"):
            allowed = rule["action"] == "allow"
    return allowed


def manifest_libraries(minecraft, manifest):
    libraries = []
    for entry in manifest["libraries"]:
        if not windows_rules_allow(entry.get("rules")):
            continue
        group, artifact, version, *classifier = entry["name"].split(":")
        suffix = "-" + classifier[0] if classifier else ""
        fallback = f"{group.replace('.', '/')}/{artifact}/{version}/{artifact}-{version}{suffix}.jar"
        relative = entry.get("downloads", {}).get("artifact", {}).get("path", fallback)
        if "natives-" in relative and "natives-windows" not in relative:
            continue
        libraries.append(minecraft / "libraries" / relative)
    return list(dict.fromkeys(libraries))


def expand(arguments, values):
    for arg in arguments:
        if isinstance(arg, str):
            yield re.sub(r"\$\{([^}]+)\}", lambda match: values[match[1]], arg)
        elif windows_rules_allow(arg.get("rules")):
            value = arg["value"]
            yield from expand(value if isinstance(value, list) else [value], values)


def argfile(path, arguments):
    # Java 17 在 Windows 上使用平台编码读取参数文件。
    def quote(arg):
        return '"' + str(arg).replace("\\", "\\\\").replace('"', '\\"') + '"'

    path.write_text("\n".join(map(quote, arguments)), encoding="mbcs")
    return "@" + str(path)


def build_agent(options):
    # 启动代理只用于测试夹具，不随 UmbralLib 发布。
    classes = options.output / "agent-classes"
    classes.mkdir(parents=True)
    subprocess.run([options.java.with_name("javac.exe"), JAVA_ASM, "-encoding", "UTF-8",
                    "-d", classes, HERE / "HiddenClientAgent.java"], check=True)
    agent = options.output / "hidden-client.jar"
    with ZipFile(agent, "w", ZIP_DEFLATED) as jar:
        jar.writestr("META-INF/MANIFEST.MF", "Manifest-Version: 1.0\nPremain-Class: HiddenClientAgent\n\n")
        for class_file in classes.rglob("*.class"):
            jar.write(class_file, class_file.relative_to(classes).as_posix())
    return agent


def build_probe(options, libraries):
    work = options.output / "probe-build"
    work.mkdir()
    classes = work / "classes"
    classes.mkdir()
    deps = [options.forge_mapped, options.umbralib, *options.compile_lib, *libraries]
    sources = sorted(file for file in HERE.parent.rglob("*.java")
                     if file.name != "HiddenClientAgent.java")
    subprocess.run([options.java.with_name("javac.exe"), argfile(work / "compile.args", [
        "--release", "17", "-proc:none", "-encoding", "UTF-8",
        "-cp", os.pathsep.join(map(str, deps)), "-d", classes,
        *sources,
    ])], check=True)

    mapped = work / "probe-mojmap.jar"
    with ZipFile(mapped, "w", ZIP_DEFLATED) as jar:
        for file in classes.rglob("*.class"):
            jar.write(file, file.relative_to(classes).as_posix())
        for resources in sorted(HERE.parent.glob("*/resources")):
            for file in sorted(resources.rglob("*")):
                if file.is_file():
                    name = file.relative_to(resources).as_posix()
                    if name in jar.namelist():
                        raise ValueError(f"示例资源重复：{name}")
                    jar.write(file, name)
        jar.writestr("pack.mcmeta", '{"pack":{"pack_format":15,"description":"UmbralLib rendering probe"}}')
        jar.writestr("META-INF/mods.toml", 'modLoader="javafml"\nloaderVersion="[47,)"\nlicense="MIT"\n'
                     '[[mods]]\nmodId="ulibprojectionprobe"\nversion="1"\ndisplayName="UmbralLib Rendering Probe"\n')
        jar.write(HERE.parent.parent / "LICENSE", "LICENSE")

    probe = work / "probe.jar"
    with (work / "remap.log").open("wb") as log:
        subprocess.run([options.java, "-jar", options.renamer, "--input", mapped,
                        "--output", probe, "--names", options.mappings,
                        "--lib", options.forge_mapped, "--lib", options.umbralib, "--threads", "2"],
                       stdout=log, stderr=subprocess.STDOUT, check=True)
    return probe


def run(options, mode, manifest, libraries, agent, probe):
    work = options.output / mode
    work.mkdir(parents=True)
    for directory in ("mods", "natives", "config"):
        (work / directory).mkdir()
    for jar in (options.umbralib, probe):
        shutil.copy2(jar, work / "mods")
    (work / "config/fml.toml").write_text("earlyWindowControl = false\n")
    if mode in ("off", "bsl") or mode.endswith("-bsl"):
        for mod in options.shader_mod:
            shutil.copy2(mod, work / "mods")
        (work / "shaderpacks").mkdir()
        shutil.copy2(options.shader_pack, work / "shaderpacks")
        enabled = str(mode != "off").lower()
        (work / "config/oculus.properties").write_text(
            f"shaderPack={options.shader_pack.name}\nenableShaders={enabled}\nmaxShadowRenderDistance=32\n")

    (work / "options.txt").write_text(
        'lang:en_us\nonboardAccessibility:false\ntutorialStep:none\npauseOnLostFocus:false\nfullscreen:false\n'
        'soundCategory_master:0.0\nbobView:false\nrenderClouds:"false"\nrenderDistance:5\nsimulationDistance:5\n'
        'maxFps:30\nenableVsync:false\nguiScale:2\n'
        + ("graphicsMode:2\n" if mode == "scene-fabulous" else ""))
    values = dict(auth_player_name="UlibProbe", auth_uuid="ed9f3255008b34029c0680b6aa842689",
                  auth_access_token="0", version_name=manifest["id"], game_directory=str(work),
                  assets_root=str(options.minecraft / "assets"), assets_index_name=manifest["assets"],
                  clientid="", auth_xuid="", user_type="legacy", version_type="release",
                  natives_directory=str(work / "natives"), launcher_name="ulib-rendering-smoke", launcher_version="1",
                  classpath=os.pathsep.join(map(str, libraries)),
                  library_directory=str(options.minecraft / "libraries"), classpath_separator=os.pathsep)
    args = ["-Xmx2G", "-XX:ActiveProcessorCount=4", "-Dfile.encoding=UTF-8", f"-Dulib.probe.mode={mode}",
            JAVA_ASM,
            f"-javaagent:{agent}", *expand(manifest["arguments"]["jvm"], values),
            manifest["mainClass"], *expand(manifest["arguments"]["game"], values), "--width", "960", "--height", "540"]
    inputs = [agent, *(work / "mods").glob("*.jar"), *(work / "shaderpacks").glob("*.zip")]
    (work / "inputs.sha256").write_text("\n".join(
        f"{hashlib.sha256(path.read_bytes()).hexdigest()}  {path.name}" for path in sorted(inputs)) + "\n")
    log = work / "console.log"
    with log.open("wb") as output:
        subprocess.run([options.java, argfile(work / "launch.args", args)], cwd=work,
                       stdout=output, stderr=subprocess.STDOUT, timeout=150, check=True,
                       creationflags=subprocess.CREATE_NO_WINDOW, env={**os.environ, "ALSOFT_DRIVERS": "null"})
    for line in log.read_text(encoding="utf-8", errors="replace").splitlines():
        if "ULIB_" in line:
            print(line, flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for field in ("minecraft", "manifest", "version-jar", "java", "forge-mapped", "renamer",
                  "mappings", "umbralib", "output"):
        parser.add_argument("--" + field, required=True, type=lambda raw: Path(raw).resolve())
    for field in ("compile-lib", "shader-mod"):
        parser.add_argument("--" + field, action="append", default=[], type=lambda raw: Path(raw).resolve())
    parser.add_argument("--shader-pack", type=lambda raw: Path(raw).resolve())
    parser.add_argument("modes", nargs="+", choices=MODES)
    options = parser.parse_args()
    if os.name != "nt":
        parser.error("需要 Windows 和已经合并继承项的 Forge 启动清单。")
    if options.output.exists():
        parser.error("--output 必须指向尚未创建的目录。")
    if len(set(options.modes)) != len(options.modes):
        parser.error("各测试组只能指定一次。")
    if any(mode in ("off", "bsl") or mode.endswith("-bsl") for mode in options.modes):
        if not options.shader_mod or not options.shader_pack:
            parser.error("Oculus 测试组需要 --shader-mod 和 --shader-pack。")
    manifest = json.loads(options.manifest.read_text(encoding="utf-8-sig"))
    libraries = list(dict.fromkeys([*manifest_libraries(options.minecraft, manifest), options.version_jar]))
    agent = build_agent(options)
    # 固定本轮 JAR，避免构建期间不同场景读到不同产物。
    candidate = options.output / options.umbralib.name
    shutil.copy2(options.umbralib, candidate)
    options.umbralib = candidate
    probe = build_probe(options, libraries)
    for mode in options.modes:
        run(options, mode, manifest, libraries, agent, probe)


if __name__ == "__main__":
    main()
