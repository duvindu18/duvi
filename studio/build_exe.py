"""Build the portable single-file app.

    python build_exe.py

1. Freezes the Python engine with PyInstaller (onedir: fast start-up).
2. Zips it and embeds the zip in the Rust launcher (launcher-rs).
3. Writes dist/EmberStudio.exe (Windows) or dist/EmberStudio (Linux) + .sha256.

Needs: pip install -r requirements.txt pyinstaller, and a Rust toolchain.
"""
from __future__ import annotations

import hashlib
import os
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
BUILD = ROOT / "build"
DIST = ROOT / "dist"
WINDOWS = sys.platform.startswith("win")


def run(cmd, **kw):
    print("+", " ".join(str(c) for c in cmd), flush=True)
    subprocess.run(cmd, check=True, **kw)


def freeze_engine() -> Path:
    work = BUILD / "pyinstaller"
    out = BUILD / "engine-dist"
    run([sys.executable, "-m", "PyInstaller", "--noconfirm", "--clean", "--onedir",
         "--name", "ember-engine", "--console",
         "--distpath", str(out), "--workpath", str(work), "--specpath", str(BUILD),
         "--add-data", f"{ROOT / 'app' / 'static'}{os.pathsep}app/static",
         "--icon", str(ROOT / "app" / "static" / "icon.ico"),
         "--collect-submodules", "uvicorn",
         "--hidden-import", "websockets.sync.client",
         "--exclude-module", "tkinter", "--exclude-module", "numpy",
         str(ROOT / "launcher.py")], cwd=ROOT)
    return out / "ember-engine"


def zip_dir(folder: Path, target: Path) -> Path:
    target.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for path in sorted(folder.rglob("*")):
            info = zipfile.ZipInfo.from_file(path, path.relative_to(folder).as_posix())
            if path.is_dir():
                zf.writestr(info, b"")
            else:
                info.compress_type = zipfile.ZIP_DEFLATED
                with open(path, "rb") as fh:
                    zf.writestr(info, fh.read(), compresslevel=9)
    return target


def build_launcher(engine_zip: Path) -> Path:
    env = dict(os.environ, EMBER_ENGINE_ZIP=str(engine_zip))
    run(["cargo", "build", "--release"], cwd=ROOT / "launcher-rs", env=env)
    name = "EmberStudio.exe" if WINDOWS else "EmberStudio"
    return ROOT / "launcher-rs" / "target" / "release" / name


def main() -> int:
    engine = freeze_engine()
    exe_name = "ember-engine.exe" if WINDOWS else "ember-engine"
    if not (engine / exe_name).is_file():
        print(f"PyInstaller did not produce {exe_name}", file=sys.stderr)
        return 1
    engine_zip = zip_dir(engine, BUILD / "engine.zip")
    print(f"engine.zip: {engine_zip.stat().st_size / 2**20:.1f} MB")
    launcher = build_launcher(engine_zip)
    DIST.mkdir(exist_ok=True)
    final = DIST / launcher.name
    shutil.copy2(launcher, final)
    digest = hashlib.sha256(final.read_bytes()).hexdigest()
    (DIST / (final.name + ".sha256")).write_text(f"{digest}  {final.name}\n")
    print(f"built {final} ({final.stat().st_size / 2**20:.1f} MB) sha256 {digest}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
