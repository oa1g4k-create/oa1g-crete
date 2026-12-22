#!/usr/bin/env python3
"""PDF にしたスライドを、同じ方法で計測する。
使い方: python3 -I measure_pdf.py DECK.pdf [--pages 3-20] [--json out.json] [--png outdir --dpi 110]
- 文字数（空白を除く）・テキストブロック数・図形数（ベクター）・画像数
- 文字サイズ（13.33in 幅のスライドに換算した pt。文字数で重み付けした中央値と下位10%の値）
- インク率（背景色と異なる画素の割合。密度の目安）
"""
import sys, json, argparse, statistics, os
import fitz

def parse_pages(spec, n):
    if not spec:
        return list(range(n))
    out = []
    for part in spec.split(','):
        if '-' in part:
            a, b = part.split('-'); out += list(range(int(a) - 1, min(int(b), n)))
        else:
            out.append(int(part) - 1)
    return [p for p in out if 0 <= p < n]

def wquant(pairs, q):
    pairs = sorted(pairs)
    tot = sum(w for _, w in pairs)
    if tot == 0:
        return 0
    acc = 0
    for v, w in pairs:
        acc += w
        if acc >= tot * q:
            return v
    return pairs[-1][0]

def measure(path, pages=None, png=None, dpi=110):
    doc = fitz.open(path)
    rows = []
    for i in parse_pages(pages, len(doc)):
        pg = doc[i]
        W = pg.rect.width
        k = 960.0 / W            # 13.33in 幅への換算
        d = pg.get_text("dict")
        sizes, nchar, nblock, nline = [], 0, 0, 0
        for b in d["blocks"]:
            if b.get("type") != 0:
                continue
            nblock += 1
            for ln in b["lines"]:
                nline += 1
                for sp in ln["spans"]:
                    t = "".join(sp["text"].split())
                    if not t:
                        continue
                    nchar += len(t)
                    sizes.append((round(sp["size"] * k, 1), len(t)))
        draws = pg.get_drawings()
        imgs = pg.get_images(full=True)
        pm = pg.get_pixmap(dpi=40, alpha=False)
        px = pm.samples; n = pm.width * pm.height; step = pm.n
        from collections import Counter
        cnt = Counter()
        for j in range(0, len(px), step * 7):
            cnt[(px[j] >> 3, px[j + 1] >> 3, px[j + 2] >> 3)] += 1
        bg = cnt.most_common(1)[0][0]
        ink = 0
        for j in range(0, len(px), step):
            if abs((px[j] >> 3) - bg[0]) + abs((px[j + 1] >> 3) - bg[1]) + abs((px[j + 2] >> 3) - bg[2]) > 2:
                ink += 1
        rows.append(dict(page=i + 1, chars=nchar, blocks=nblock, lines=nline, drawings=len(draws), images=len(imgs),
                         pt_med=wquant(sizes, 0.5), pt_p10=wquant(sizes, 0.1), pt_min=min([s for s, _ in sizes], default=0),
                         ink=round(100.0 * ink / n, 1)))
        if png:
            os.makedirs(png, exist_ok=True)
            pg.get_pixmap(dpi=dpi, alpha=False).save(os.path.join(png, "p%02d.png" % (i + 1)))
    return rows

def summarize(rows):
    def med(k): return statistics.median([r[k] for r in rows]) if rows else 0
    return {k: med(k) for k in ["chars", "blocks", "drawings", "images", "pt_med", "pt_p10", "ink"]}

if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("pdf"); ap.add_argument("--pages"); ap.add_argument("--json"); ap.add_argument("--png"); ap.add_argument("--dpi", type=int, default=110)
    a = ap.parse_args()
    rows = measure(a.pdf, a.pages, a.png, a.dpi)
    print("page chars blocks drawings images pt_med pt_p10 pt_min ink%")
    for r in rows:
        print("%4d %5d %6d %8d %6d %6.1f %6.1f %6.1f %5.1f" % (r["page"], r["chars"], r["blocks"], r["drawings"], r["images"], r["pt_med"], r["pt_p10"], r["pt_min"], r["ink"]))
    s = summarize(rows)
    print("中央値:", json.dumps(s, ensure_ascii=False))
    if a.json:
        json.dump(dict(rows=rows, median=s), open(a.json, "w"), ensure_ascii=False, indent=1)
