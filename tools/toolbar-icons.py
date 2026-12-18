# Copyright 2026 Hard Keel (https://hardkeel.com)
# SPDX-License-Identifier: LicenseRef-PolyForm-Shield-1.0.0
# Draws the toolbar icons: the Hard Keel mark in its teal on a dark tile, so it reads on a light or a
# dark toolbar, with the site's light as a dot in the corner, the same light as Breakwater's tray.
# The dot has a shape as well as a color, so it reads for people who can't tell red from green:
# green circle with a check, yellow triangle with "!", red circle with "!". Pages Crow's Nest
# doesn't grade get the mark with no dot. The grade letter stays in the pop-up.
# Usage: python3 tools/toolbar-icons.py icons/toolbar [icons]
# With a second folder it also writes the add-on's own icons there (icon-16 to icon-128, the
# plain mark on its tile) for Chrome and Edge, which don't take SVG icons, and for notifications.
# The 128 one keeps 16 clear pixels on each side, as the Chrome Web Store asks.
import sys
from PIL import Image, ImageDraw

TEAL = (90, 169, 157)       # #5aa99d, the Hard Keel teal
TILE = (10, 14, 18)         # #0a0e12
EDGE = (58, 74, 86)         # lets the tile stand off a dark toolbar
COLORS = {"green": (63, 174, 106), "yellow": (232, 176, 38), "red": (217, 83, 79)}
SIZES = (16, 32, 48)
SS = 8  # draw large, then shrink, for smooth edges

# The mark's rings, from icons/icon.svg (a 64-unit box centered at 32,32): radius, start and end angle.
RINGS = [(23, 24, 250), (15.5, 200, 415), (8.5, 108, 300)]

def mark(d, cx, cy, scale, px, stroke):
    rings = RINGS[:1] if px <= 16 else RINGS if px >= 48 else RINGS[:2]
    for r, a0, a1 in rings:
        R = r * scale
        d.arc([cx - R, cy - R, cx + R, cy + R], a0, a1, fill=TEAL, width=stroke)
    dot = 3.4 * scale
    d.ellipse([cx - dot, cy - dot, cx + dot, cy + dot], fill=TEAL)

def badge(d, state, x0, y0, s, outline):
    c = COLORS[state]
    ink = (24, 24, 24) if state == "yellow" else (255, 255, 255)
    if state == "yellow":
        o = outline
        d.polygon([(x0 + s / 2, y0 - o), (x0 + s + o, y0 + s * 0.92 + o * 0.6), (x0 - o, y0 + s * 0.92 + o * 0.6)], fill=TILE)
        d.polygon([(x0 + s / 2, y0), (x0 + s, y0 + s * 0.92), (x0, y0 + s * 0.92)], fill=c)
        w = s * 0.15
        d.rounded_rectangle([x0 + s / 2 - w / 2, y0 + s * 0.3, x0 + s / 2 + w / 2, y0 + s * 0.6], radius=w / 2, fill=ink)
        d.ellipse([x0 + s / 2 - w * 0.6, y0 + s * 0.66, x0 + s / 2 + w * 0.6, y0 + s * 0.66 + w * 1.2], fill=ink)
    else:
        d.ellipse([x0, y0, x0 + s, y0 + s], fill=c, outline=TILE, width=outline)
        if state == "green":
            d.line([(x0 + s * 0.27, y0 + s * 0.52), (x0 + s * 0.44, y0 + s * 0.69), (x0 + s * 0.74, y0 + s * 0.34)], fill=ink, width=int(s * 0.15), joint="curve")
        else:
            w = s * 0.16
            d.rounded_rectangle([x0 + s / 2 - w / 2, y0 + s * 0.2, x0 + s / 2 + w / 2, y0 + s * 0.56], radius=w / 2, fill=ink)
            d.ellipse([x0 + s / 2 - w * 0.62, y0 + s * 0.64, x0 + s / 2 + w * 0.62, y0 + s * 0.64 + w * 1.24], fill=ink)

def draw(state, px):
    n = px * SS
    im = Image.new("RGBA", (n, n), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle([0, 0, n - 1, n - 1], radius=n * 0.22, fill=TILE, outline=EDGE, width=max(SS, int(n * 0.045)))
    stroke = max(int(n * (0.1 if px <= 16 else 0.075 if px <= 32 else 0.06)), SS)
    if state == "none":
        # No light: the mark sits in the middle.
        mark(d, n / 2, n / 2, n * 0.4 / 23, px, stroke)
    else:
        # The mark sits up and to the left, leaving the corner for the dot.
        cx = cy = n * 0.42
        mark(d, cx, cy, n * 0.33 / 23, px, stroke)
        s = n * (0.62 if px <= 16 else 0.56 if px <= 32 else 0.5)
        badge(d, state, n - s, n - s, s, outline=int(n * 0.07))
    return im.resize((px, px), Image.LANCZOS)

out = sys.argv[1]
for state in ("none", *COLORS):
    for px in SIZES:
        draw(state, px).save(f"{out}/{state}-{px}.png", optimize=True)

if len(sys.argv) > 2:
    app = sys.argv[2]
    for px in (16, 32, 48):
        draw("none", px).save(f"{app}/icon-{px}.png", optimize=True)
    big = Image.new("RGBA", (128, 128), (0, 0, 0, 0))
    big.paste(draw("none", 96), (16, 16))
    big.save(f"{app}/icon-128.png", optimize=True)
