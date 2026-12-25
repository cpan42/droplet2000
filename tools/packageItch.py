"""Package just the HTML entry point, independent of local timestamps and other files."""
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

folder = Path(__file__).resolve().parents[1] / "itch-dist"
page = (folder / "index.html").read_bytes()
archive = folder / "droplet2000-itch.zip"

with ZipFile(archive, "w") as package:
    package.writestr(ZipInfo("index.html"), page, compress_type=ZIP_DEFLATED)

with ZipFile(archive) as package:
    if package.namelist() != ["index.html"] or package.read("index.html") != page:
        raise ValueError("Invalid itch.io archive")

print(f"itch.io upload: {archive} ({archive.stat().st_size / 1024:.1f} KiB)")
