"""Check the logs and pixels from the five rendering smoke runs."""
from pathlib import Path
import argparse
import hashlib
import re

from PIL import Image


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


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path, help="Directory passed to run.py --output")
    root = parser.parse_args().output
    candidate, = root.glob("umbralib-*.jar")
    digest = hashlib.sha256(candidate.read_bytes()).hexdigest()
    for mode in ("vanilla", "off", "bsl", "lifecycle", "lifecycle-bsl"):
        hashes = (root / mode / "inputs.sha256").read_text().splitlines()
        assert f"{digest}  {candidate.name}" in hashes, mode
    print(f"UmbralLib SHA-256 {digest}")
    for mode, state in [("vanilla", "ABSENT"), ("off", "INACTIVE"), ("bsl", "ACTIVE")]:
        projection(root / mode, state)
    for mode in ("lifecycle", "lifecycle-bsl"):
        print(mode)
        overlay(root / mode)
