"""核对各组渲染夹具的日志、输入哈希与像素。"""
from pathlib import Path
import argparse
import hashlib
import re

from PIL import Image, ImageStat

from run import MODES


def log_text(run):
    log = (run / 'console.log').read_text(encoding='utf-8', errors='replace')
    assert 'ULIB_QUIET GLFW_VISIBLE=0 master=0.0' in log and 'OpenAL initialized on device No Output' in log
    assert 'Post-composite layer ' not in log or 'failed; skipped for this frame' not in log
    assert 'After-world layer failed' not in log
    return log


def projection(run, expected_state):
    log = log_text(run)
    match = re.search(r'ULIB_DONE state=(\w+) deferred=(\w+) ordinary=(\d+) composite=(\d+) customInside=(\w+)', log)
    assert match and match[1] == expected_state
    deferred = expected_state == 'ACTIVE'
    assert match[2] == str(deferred).lower() and match[5] == str(deferred).lower()
    assert (int(match[3]) == 0 and int(match[4]) > 0) if deferred else (int(match[4]) == 0 and int(match[3]) > 0)
    print(run.name, match[0])
    for name, expected in [('baseline',(False,False,False)), ('projection',(True,False,True)), ('open',(True,True,True))]:
        with Image.open(run / 'screenshots' / f'{name}.png') as source:
            image = source.convert('RGB')
        assert image.size == (960, 540)
        counts = []
        for left, right in [(150, 385), (385, 575), (575, 810)]:
            region = image.crop((left, 150, right, 390))
            pixels = region.get_flattened_data() if hasattr(region, 'get_flattened_data') else region.getdata()
            counts.append(sum(min(r, b) > 100 and min(r, b) > g + 65 for r, g, b in pixels))
        assert all(count >= 100 if should_exist else count == 0 for count, should_exist in zip(counts, expected))
        print(f'  {name:10s} {counts}')


def overlay(run):
    log = log_text(run)
    match = re.search(r"ULIB_DONE overlay lifecycle stateChecks=(\d+)", log)
    assert match and int(match[1]) >= 45
    print(f"{match[1]} caller state comparisons")
    assert 'ULIB_OVERLAY logout framebuffer/color/depth deleted' in log
    for name, dims in [('before', (960,540)), ('resized',(800,450)), ('reloaded',(800,450))]:
        with Image.open(run / 'screenshots' / f'overlay-{name}.png') as source:
            image = source.convert('RGB')
        assert image.size == dims
        assert f'ULIB_OVERLAY {name} {dims[0]}x{dims[1]}' in log
        width, height = dims
        front = image.getpixel((width // 2, height // 2))
        back = image.getpixel((width // 3, height // 2))
        assert front[0] > 220 and max(front[1:]) < 70, front
        assert back[2] > 220 and back[0] < 70, back
        print(name, dims, 'front', front, 'back', back)
    print('framebuffer/color/depth deleted')


def screenshot(run, name):
    with Image.open(run / "screenshots" / f"{name}.png") as source:
        assert source.size == (960, 540), (run, name, source.size)
        return source.convert("RGB")


def panel(run):
    assert "ULIB_DONE panel" in log_text(run)
    baseline = screenshot(run, "baseline")
    for name in ("panel", "panel-fragment"):
        panel_pixels(run, name, baseline)


def panel_pixels(run, name, baseline):
    image = screenshot(run, name)
    row = [image.getpixel((x, 220)) for x in range(60, 276)]
    assert row[0][0] > row[-1][0] + 40 and row[-1][1] > row[0][1] + 100
    max_step = max(max(abs(a - b) for a, b in zip(left, right)) for left, right in zip(row, row[1:]))
    assert max_step <= 3, max_step
    assert max(image.getpixel((600, 220))) <= 10 and min(baseline.getpixel((600, 220))) > 100
    counts = []
    for left, right in [(400, 436), (820, 832)]:
        counts.append(changed(image, baseline, (left, 220, right, 221), step=50))
    assert counts[0] >= 25 and counts[1] >= 1, counts
    print(run.name, name, "邻像素最大通道差", max_step, "侧视可见列", counts)


def changed(image, baseline, bounds, step=12):
    def pixels(crop):
        return crop.get_flattened_data() if hasattr(crop, "get_flattened_data") else crop.getdata()

    return sum(max(abs(a - b) for a, b in zip(pixel, original)) >= step
               for pixel, original in zip(pixels(image.crop(bounds)), pixels(baseline.crop(bounds))))


def world(run):
    log = log_text(run)
    assert "ULIB_WORLD directions=6 front=true back=false blockLight=0" in log
    assert f"ULIB_DONE world deferred={str(run.name.endswith('-bsl')).lower()}" in log
    baseline = screenshot(run, "baseline")
    # 只取实体墙的内部，避开下方随时间变化的水面和地面。
    wall = (415, 180, 545, 250)
    north = changed(screenshot(run, "light-front"), baseline, wall)
    south = changed(screenshot(run, "light-back"), baseline, wall)
    assert north >= 1000 and south == 0, (north, south)
    image = screenshot(run, "world-panel")
    counts = [changed(image, baseline, (left, 215, right, 325), step=28)
              for left, right in [(245, 385), (420, 540), (575, 715)]]
    assert counts[0] >= 150 and counts[1] < 30 and counts[2] >= 150, counts
    print(run.name, "墙面/墙背像素", (north, south), "水面上方/墙后/干地像素", counts)


def scene(run):
    log = log_text(run)
    pattern = (r"ULIB_DONE scene mode=(\S+) deferred=(\w+) opaque=(\d+) terrain=(\d+) "
               r"behind=(\d+) front=(\d+) lights=(\d+) blockLight=(\d+) combined=(\d+)")
    match = re.search(pattern, log)
    assert match and match[1] == run.name, run
    bsl = run.name.endswith("-bsl")
    fabulous = run.name.endswith("-fabulous")
    assert match[2] == str(bsl).lower(), match[0]
    opaque, terrain, behind, front, lights, block_light, combined = map(int, match.groups()[2:])
    assert (opaque, terrain, behind, front, lights, block_light, combined) == (
        120, 0 if bsl else 20, 20 if fabulous else 0, 20, 100, 0, 20), match[0]

    baseline = screenshot(run, "baseline")
    shots = {name: screenshot(run, name) for name in
             ("point-front", "point-back", "line", "line-behind", "combined", "translucent")}
    wall = (415, 180, 545, 250)
    wall_changes = {name: changed(shot, baseline, wall, step=24) for name, shot in shots.items()}
    assert all(wall_changes[name] >= 1000 for name in ("point-front", "line", "combined")), wall_changes
    assert all(wall_changes[name] < 30 for name in ("point-back", "line-behind", "translucent")), wall_changes
    left, right = (150, 235, 385, 410), (575, 235, 810, 410)
    line_counts = [changed(shots["line"], baseline, region, step=24) for region in (left, right)]
    translucent_counts = [changed(shots["translucent"], baseline, region, step=24) for region in (left, right)]
    assert min(line_counts) >= 1000 and min(translucent_counts) >= 500, (run, line_counts, translucent_counts)
    print(run.name, match[0], "墙面像素", wall_changes, "两侧线光／透明斜面", line_counts, translucent_counts)
    if not bsl:
        zones = ((282, 235, 350, 248), (282, 261, 350, 279), (620, 261, 685, 279))
        above, submerged, dry = [ImageStat.Stat(shots["translucent"].crop(zone)).mean[0] for zone in zones]
        assert above - submerged > 100 and dry > 170, (run, above, submerged, dry)
        print("  水上／水下／干地红通道均值", [round(value, 1) for value in (above, submerged, dry)])



def preview(run):
    log = log_text(run)
    match = re.search(r"ULIB_DONE preview worldDraws=(\d+) worldDifferences=(\d+) mode=(\w+)", log)
    assert match, run
    has_world = not run.name.endswith("-bsl")
    assert match[3] == ("ABSENT" if has_world else "ACTIVE"), match[0]
    assert (int(match[1]) == 76 and int(match[2]) > 25) if has_world else (match[1], match[2]) == ("0", "0")
    shots = {name: screenshot(run, f"preview-{name}") for name in
             ("baseline", "original", "mid", "draft", "black", "near", "protected", "closed", "reopened")}
    # 取样位置与探针一致，PNG 坐标自上向下。
    x, y = 24 + int(228 * .67), 539 - (24 + int(154 * .56))
    levels = {name: sum(image.getpixel((x, y))) for name, image in shots.items()}
    assert levels["black"] < levels["baseline"] - 25, levels
    assert levels["protected"] < levels["near"] - 14, levels
    assert levels["original"] == levels["reopened"], levels
    print(run.name, match[0], "近端保护／无遮罩", levels["protected"], levels["near"])


def effects(run):
    if run.name.startswith("effects-rays"):
        return effects_rays(run)
    log = log_text(run)
    is_mesh = "fallback" in run.name
    is_bsl = run.name.endswith("-bsl")
    expected = f"ULIB_DONE effects analytical={0 if is_mesh else 48} fallback={48 if is_mesh else 0} composite={48 if is_bsl else 0}"
    assert expected in log, run
    baseline = screenshot(run, "baseline")
    main = screenshot(run, "effects")
    edge = screenshot(run, "effects-edge")
    central_wall = (452, 215, 508, 275)
    wall_changes = changed(main, baseline, central_wall, step=24)
    assert wall_changes < 30, (run, wall_changes)
    # 取石墙两侧的效果区，避开中心准星和附近水面。
    outside = [(140, 90, 395, 350), (560, 110, 830, 405)]
    added = [changed(main, baseline, bounds, step=28) for bounds in outside]
    motion = [changed(main, edge, bounds, step=28) for bounds in outside]
    assert min(added) >= 120 and min(motion) >= 100, (run, added, motion)
    print(run.name, expected, "墙内", wall_changes, "实景／掠视变化", added, motion)


def effects_rays(run):
    log = log_text(run)
    composite = 48 if run.name.endswith("-bsl") else 0
    expected = f"ULIB_DONE effects-rays geometry=48 composite={composite}"
    assert expected in log, run
    baseline = screenshot(run, "baseline")
    aim, burst, outgoing, cleared = (
        screenshot(run, name) for name in ("aim", "burst", "outgoing", "cleared")
    )
    line = (470, 227, 675, 276)
    impact = (375, 130, 436, 295)
    wall = (447, 193, 531, 226)
    line_counts = [changed(image, baseline, line, step=45) for image in (aim, burst, outgoing, cleared)]
    leaving = changed(outgoing, baseline, impact, step=45)
    wall_changes = max(changed(image, baseline, wall, step=45) for image in (aim, burst, outgoing))
    assert line_counts[0] >= 100 and line_counts[1] >= 850 and line_counts[1] >= 3 * line_counts[0], (run, line_counts)
    assert line_counts[2] <= 10 and line_counts[3] <= 10 and leaving >= 300 and wall_changes <= 10, (
        run, line_counts, leaving, wall_changes
    )
    print(run.name, expected, "光束变化", line_counts, "向外余光", leaving, "墙内变化", wall_changes)


def trace(run):
    state = "ACTIVE" if run.name.endswith("-bsl") else "ABSENT"
    assert f"ULIB_DONE trace state={state}" in log_text(run), run
    shots = {name: screenshot(run, f"trace-{name}") for name in
             ("0", "350", "1250", "2450", "3600", "replay", "smaller")}
    assert shots["0"].getbbox() is None, "首帧已有残影"
    assert shots["1250"].tobytes() == shots["replay"].tobytes(), "回看时笔画或碎光发生变化"

    def brightness(name, box):
        return ImageStat.Stat(shots[name].crop(box).convert("L")).mean[0]

    # 在左右起笔点、波浪区和灯室取样，区分并行、错时和收笔后的回落。
    for edge in ((329, 241, 366, 283), (604, 241, 641, 283)):
        assert brightness("350", edge) > 10
    water = (410, 276, 550, 380)
    lamp = (455, 192, 505, 237)
    assert brightness("350", water) < 1 and brightness("1250", water) > 20
    assert brightness("1250", lamp) < 1
    steady = brightness("3600", lamp)
    assert steady > 40 and brightness("2450", lamp) > steady + 20

    # 顶部刻度的光晕应越过线段端点并逐渐变暗，矩形硬切时外侧两块均为黑色。
    halo = brightness("3600", (478, 106, 482, 109))
    assert brightness("3600", (478, 114, 482, 117)) > halo > 20
    assert brightness("3600", (478, 99, 482, 103)) < halo

    # 触发固定亮度阈值的外沿含短刻度，连同外环按短边等比缩放。
    def width(name):
        mask = shots[name].convert("L").point(lambda level: 255 if level > 30 else 0)
        left, top, right, bottom = mask.getbbox()
        assert abs(left + right - 960) <= 2 and abs(top + bottom - 540) <= 2
        return right - left

    full, small = width("3600"), width("smaller")
    assert 325 <= full <= 345 and abs(small / full - 50 / 55) < 0.02
    print(run.name, state, "回看一致，55% / 50% 可见宽度", full, small)


def verify_inputs(root, mode):
    """检查各组所用场景输入与本轮统一构建的探针和库。"""
    run = root / mode
    recorded = {}
    for row in (run / "inputs.sha256").read_text(encoding="utf-8").splitlines():
        digest, name = row.split("  ", 1)
        assert name not in recorded, (mode, name)
        recorded[name] = digest
    inputs = [root / "hidden-client.jar", *sorted((run / "mods").glob("*.jar")),
              *sorted((run / "shaderpacks").glob("*.zip"))]
    assert set(recorded) == {file.name for file in inputs}, mode
    for file in inputs:
        assert hashlib.sha256(file.read_bytes()).hexdigest() == recorded[file.name], (mode, file.name)
    for original in [root / "probe-build" / "probe.jar", *root.glob("umbralib-*.jar")]:
        assert hashlib.sha256(original.read_bytes()).hexdigest() == recorded[original.name], (mode, original.name)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, help="Directory passed to run.py --output")
    parser.add_argument("--modes", choices=MODES, nargs="+", default=MODES)
    args = parser.parse_args()
    root, found = args.output, args.modes
    candidate, = root.glob("umbralib-*.jar")
    digest = hashlib.sha256(candidate.read_bytes()).hexdigest()
    for mode in found:
        verify_inputs(root, mode)
    print(f"UmbralLib SHA-256 {digest}")
    for mode, state in [("vanilla", "ABSENT"), ("off", "INACTIVE"), ("bsl", "ACTIVE")]:
        if mode in found:
            projection(root / mode, state)
    for mode in ("lifecycle", "lifecycle-bsl"):
        if mode in found:
            print(mode)
            overlay(root / mode)
    for prefix, verify in [("panel", panel), ("world", world), ("scene", scene), ("preview", preview), ("effects", effects), ("trace", trace)]:
        for mode in found:
            if mode.startswith(prefix):
                verify(root / mode)
