"""Refresh the homepage WOFF2 after changing its icons (pip install fonttools brotli)."""
import re
from pathlib import Path

from fontTools import subset

root = Path(__file__).resolve().parents[1]
font_dir = root / "assets/vendor/bootstrap-icons/font"
templates = [root / path for path in ("_layouts/index.html", "assets/js/interactive_effects.js", "assets/js/exam_timetable.js")]
for name in ("nav", "site_header", "site_search", "exams_section", "subject_card", "footer"):
    templates.append(root / "_includes" / f"{name}.html")
icon_names = set()
for template in templates:
    source = template.read_text(encoding="utf-8")
    icon_names.update(re.findall(r"\bbi-([\w-]+)", source))
    icon_names.update(re.findall(r"assign subject_icon = '([\w-]+)'", source))

css = (font_dir / "bootstrap-icons.min.css").read_text(encoding="utf-8")
codepoints = {name: int(code, 16) for name, code in re.findall(
    r'\.bi-([\w-]+)::before\{content:"\\([a-f\d]+)"', css
)}
missing = icon_names - codepoints.keys()
if missing or not icon_names:
    raise ValueError(f"Cannot identify homepage icons: {sorted(missing)}")

options = subset.Options()
font = subset.load_font(font_dir / "bootstrap-icons.woff2", options)
selection = subset.Subsetter(options=options)
selection.populate(unicodes=[codepoints[name] for name in sorted(icon_names)])
selection.subset(font)
outfile = font_dir / "home-icons.woff2"
subset.save_font(font, outfile, options)
print(f"{len(icon_names)} homepage icons, {outfile.stat().st_size} bytes")
