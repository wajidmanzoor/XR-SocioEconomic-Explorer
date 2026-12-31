"""Give index.html a new version number for every script, style and data file.

Run it after changing anything in src/ or data/. Browsers keep old copies of files, and an old
script next to a new page stops the whole site from starting. A new number makes them fetch again.
"""
import hashlib, json, pathlib, re

root = pathlib.Path(__file__).resolve().parent.parent
files = sorted([*root.glob("src/**/*.js"), root / "src/style.css", *root.glob("data/*.json")])
v = hashlib.sha256(b"".join(f.read_bytes() for f in files)).hexdigest()[:8]
names = ["./" + f.relative_to(root).as_posix() for f in files if f.suffix == ".js"]
block = '<script type="importmap">' + json.dumps({"imports": {n: f"{n}?v={v}" for n in names}}) + "</script>"
page = root / "index.html"
html = re.sub(r'<script type="importmap">.*?</script>\n', "", page.read_text(encoding="utf-8"), flags=re.S)
html = re.sub(r'src/style\.css(\?v=\w+)?"', f'src/style.css?v={v}"', html)
html = re.sub(r'<script type="module" src="src/main\.js[^"]*"></script>', f'{block}\n<script type="module" src="src/main.js?v={v}"></script>', html)
page.write_text(html, encoding="utf-8")
print("Version", v)
