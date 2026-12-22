#!/usr/bin/env python3
"""PNG を並べて1枚にする。使い方: montage.py DIR OUT.png [--cols 3] [--pages 6,7,8] [--w 760]"""
import sys, os, argparse
from PIL import Image
ap = argparse.ArgumentParser(); ap.add_argument("dir"); ap.add_argument("out"); ap.add_argument("--cols", type=int, default=3); ap.add_argument("--pages"); ap.add_argument("--w", type=int, default=760)
a = ap.parse_args()
files = sorted(f for f in os.listdir(a.dir) if f.endswith(".png") and f.startswith("p"))
if a.pages:
    want = set()
    for part in a.pages.split(","):
        if "-" in part:
            x, y = part.split("-"); want |= set(range(int(x), int(y) + 1))
        else:
            want.add(int(part))
    files = [f for f in files if int(f[1:3]) in want]
ims = [Image.open(os.path.join(a.dir, f)).convert("RGB") for f in files]
w = a.w; h = int(w * ims[0].height / ims[0].width); pad = 8
rows = (len(ims) + a.cols - 1) // a.cols
M = Image.new("RGB", (a.cols * (w + pad) + pad, rows * (h + pad) + pad), (90, 90, 90))
for i, im in enumerate(ims):
    M.paste(im.resize((w, h), Image.LANCZOS), (pad + (i % a.cols) * (w + pad), pad + (i // a.cols) * (h + pad)))
M.save(a.out); print(a.out, M.size)
