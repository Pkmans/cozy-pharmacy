#!/usr/bin/env python3
"""Bundle the game into one offline HTML file: dist/cozy-pharmacy.html."""
import base64
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent
SRC = ROOT / "src"
ORDER = ["util.js", "audio.js", "textures.js", "orders.js", "dialogue.js", "drawings.js", "models.js", "people.js", "pets.js", "arms.js", "world.js", "focus.js", "views.js", "chores.js", "counting.js", "main.js"]

FONT_WAIT = """
try {
  await Promise.race([
    Promise.all([document.fonts.load('800 40px CozyNunito'), document.fonts.load('900 40px CozyNunito'), document.fonts.load('400 40px CozyHand')]),
    new Promise((r) => setTimeout(r, 2000)),
  ]);
} catch (e) {}
"""


def b64(path):
    return base64.b64encode(path.read_bytes()).decode("ascii")


def main():
    parts = []
    for name in ORDER:
        parts.append(f"// ===== {name} =====\n" + (SRC / name).read_text())
        if name == "util.js":
            parts.append(FONT_WAIT)
    game = "\n".join(parts)
    if "</script" in game.lower():
        sys.exit("game code contains </script")
    fonts = (
        "@font-face { font-family: 'CozyNunito'; font-weight: 200 1000; font-display: block; "
        f"src: url(data:font/woff2;base64,{b64(ROOT / 'vendor/nunito.woff2')}) format('woff2'); }}\n"
        "@font-face { font-family: 'CozyHand'; font-weight: 400; font-display: block; "
        f"src: url(data:font/woff2;base64,{b64(ROOT / 'vendor/patrick-hand.woff2')}) format('woff2'); }}\n"
    )
    html = (SRC / "template.html").read_text()
    html = html.replace("/*FONTS*/", fonts)
    html = html.replace("/*THREE*/", b64(ROOT / "vendor/three.module.min.js"))
    html = html.replace("/*GAME*/", game)
    out = ROOT / "dist" / "cozy-pharmacy.html"
    out.parent.mkdir(exist_ok=True)
    out.write_text(html)
    print(f"wrote {out} ({out.stat().st_size / 1024:.0f} KB)")


if __name__ == "__main__":
    main()
