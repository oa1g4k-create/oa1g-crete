/*
 * consul-figures.js — 構造を見せる図
 *   issueTree（論点ツリー＋検証の列）／processMatrix（工程×層。課題カード・数字・ロゴを升目に置く）／
 *   mapping（課題 → 打ち手 → 方向性を線でつなぐ）／matrix2x2／gantt（工程表）／cycle（循環）／chevronRow／refList（出典の一覧）／
 *   screenMock（画面の模式図。実画面を載せられないときに、構造だけを図形で見せる）
 */
"use strict";
exports.install = function (D, K) {
  const { TH, FS, tone, sum, rad, textW, estH, fitSize, warn, mark, ann } = K;
  const { T, rect, seg, oval, dot, hrule, vrule, poly, chip, badge, elbow, vlabel, chevron, blockArrow, arcBand, cols, inset, table, logoRow } = D;
  const isLight = c => [TH.tint, TH.tint2, TH.panel, TH.panel2, TH.white, TH.warnTint, TH.hotTint, TH.gray3, TH.accent3].includes(c);

  /* 論点ツリー＋列
   * sp = { root, branches:[{ label, leaves:[{ label, cells:[…] }] }], cols:[{ head, w, … }]（table と同じ）, heads:["主論点","サブ論点","検証事項"], rootW, branchW, leafW, size } */
  function issueTree(s, b, sp) {
    const rootW = sp.rootW || 1.5, branchW = sp.branchW || 2.0, leafW = sp.leafW || 2.6, g = sp.gap || 0.26, size = sp.size || 8.5;
    const xR = b.x, xB = xR + rootW + g, xL = xB + branchW + g, xT = xL + leafW + 0.14;
    const leaves = sp.branches.flatMap((br, bi) => br.leaves.map(l => Object.assign({ bi }, l)));
    const tb = table(s, { x: xT, y: b.y, w: b.x + b.w - xT, h: b.h }, {
      cols: sp.cols, size, valign: "middle", maxStretch: sp.maxStretch || 2.6, headSize: sp.headSize,
      rows: leaves.map((l, i) => ({ cells: l.cells, h: estH(l.label, size, leafW - 0.2, { ls: 1.25 }) + 0.2, sep: i < leaves.length - 1 && leaves[i + 1].bi !== l.bi ? "solid" : "dot" })),
    });
    const ys = tb.rowY, hs = tb.rowH, top = ys[0], bot = ys[ys.length - 1] + hs[hs.length - 1];
    if (sp.heads) {
      const hh = top - b.y - 0.04;
      [[xR, rootW], [xB, branchW], [xL, leafW]].forEach(([x, w], i) => { if (!sp.heads[i]) return; T(s, { x, y: b.y, w, h: hh - 0.05 }, sp.heads[i], { size: tb.headSize, bold: true, valign: "bottom", ls: 1.25 }); hrule(s, x, b.y + hh, w, { color: TH.ink }); });
    }
    const leafMid = leaves.map((l, i) => ys[i] + hs[i] / 2);
    let k = 0;
    const brMid = [];
    sp.branches.forEach(br => {
      const i0 = k, i1 = k + br.leaves.length - 1;
      k += br.leaves.length;
      const y0 = ys[i0] + 0.04, y1 = ys[i1] + hs[i1] - 0.04, mid = (y0 + y1) / 2;
      const bh = Math.min(y1 - y0, Math.max(0.62, estH(br.label, size + 0.5, branchW - 0.2, { ls: 1.25 }) + 0.26));
      for (let i = i0; i <= i1; i++) elbow(s, xB + branchW, mid, xL, leafMid[i], { midX: xB + branchW + g * 0.5, color: TH.rule });
      T(s, { x: xB, y: mid - bh / 2, w: branchW, h: bh }, br.label, { size: size + 0.5, bold: true, fill: tone(br.tone, TH.tint), valign: "middle", ls: 1.25, inset: 0.09 });
      brMid.push(mid);
    });
    const rm = (top + bot) / 2, rh = Math.min(bot - top, Math.max(1.3, estH(sp.root, size + 1, rootW - 0.22, { ls: 1.25 }) + 0.34));
    brMid.forEach(m => elbow(s, xR + rootW, rm, xB, m, { midX: xR + rootW + g * 0.5, color: TH.rule }));
    T(s, { x: xR, y: rm - rh / 2, w: rootW, h: rh }, sp.root, { size: size + 1, bold: true, color: TH.white, fill: TH.accent, valign: "middle", ls: 1.25, inset: 0.11 });
    leaves.forEach((l, i) => T(s, { x: xL, y: ys[i] + 0.04, w: leafW, h: hs[i] - 0.08 }, l.label, { size, fill: TH.white, line: TH.rule, valign: "middle", ls: 1.25, inset: 0.09 }));
    mark("issueTree");
    return tb;
  }

  // 矢羽根を箱の並びに合わせて置く
  function chevronRow(s, boxes, labels, o = {}) {
    const h = o.h || 0.36, n = boxes.length;
    boxes.forEach((c, i) => chevron(s, { x: c.x, y: c.y, w: c.w + (i < n - 1 ? (o.overlap == null ? 0.05 : o.overlap) : 0), h }, labels[i], { first: i === 0, size: o.size || 9.5, fill: o.fills ? tone(o.fills[i]) : o.fill ? tone(o.fill) : TH.band, color: o.color }));
    return boxes.map(c => ({ x: c.x, y: c.y + h + 0.08, w: c.w, h: c.h - h - 0.08 }));
  }

  // 升目の中身（processMatrix の cell）
  const cardH = (cd, w, size) => estH(cd.text, size, w - 0.16, { ls: 1.25 }) + (cd.id ? 0.17 : 0) + 0.1;
  function cellH(c, w, size, pad) {
    if (c == null) return 0;
    if (typeof c === "string" || Array.isArray(c)) return estH(c, size, w - pad * 2, { gap: size * 0.3 }) + pad * 2;
    let h = pad * 2;
    if (c.kpi) h += 0.4 + (c.kpi.label ? estH(c.kpi.label, 8, w - pad * 2, { ls: 1.2 }) + 0.03 : 0);
    if (c.logos) h += 0.32;
    if (c.bars) h += c.bars.length * 0.2 + 0.05;
    if (c.cards) h += sum(c.cards.map(cd => cardH(cd, w - pad * 2, size))) + 0.05 * (c.cards.length - 1);
    if (c.body) h += estH(c.body, size, w - pad * 2, { gap: size * 0.3 }) + 0.05;
    return h;
  }
  function drawCell(s, cb, c, size, pad) {
    const ib = inset(cb, pad, pad);
    if (typeof c === "string" || Array.isArray(c)) { T(s, ib, c, { size, gap: size * 0.3, valign: "middle" }); return; }
    let y = ib.y;
    if (c.kpi) {
      const k = c.kpi, vs = k.size || 20, vw = textW(String(k.value), vs) + 0.03, uw = k.unit ? textW(k.unit, 9) + 0.06 : 0;
      T(s, { x: ib.x, y, w: vw + 0.05, h: 0.36 }, String(k.value), { size: vs, bold: true, color: tone(k.tone), valign: "bottom", ls: 1.05 });
      if (k.unit) T(s, { x: ib.x + vw + 0.03, y, w: uw + 0.1, h: 0.34 }, k.unit, { size: 9, bold: true, color: tone(k.tone), valign: "bottom", ls: 1.05 });
      if (k.side) T(s, { x: ib.x + vw + uw + 0.1, y, w: ib.w - vw - uw - 0.1, h: 0.35 }, k.side, { size: 7.5, color: TH.sub, valign: "bottom", ls: 1.2 });
      y += 0.4;
      if (k.label) { const lh = estH(k.label, 8, ib.w, { ls: 1.2 }); T(s, { x: ib.x, y, w: ib.w, h: lh }, k.label, { size: 8, bold: true, ls: 1.2 }); y += lh + 0.03; }
    }
    if (c.logos) { logoRow(s, { x: ib.x, y, w: Math.min(ib.w, c.logos.length * 0.42), h: 0.28 }, c.logos, { area: 0.055, gap: 0.07, align: "left" }); y += 0.32; }
    if (c.bars) {
      const lw = ib.w * 0.5, max = c.max || Math.max(...c.bars.map(x => x.value));
      c.bars.forEach((br, i) => {
        const by = y + 0.2 * i, hi = c.focus == null || c.focus.includes(i);
        T(s, { x: ib.x, y: by, w: lw - 0.04, h: 0.2 }, br.label, { size: 7.5, valign: "middle", ls: 1.1 });
        const bw = ((ib.w - lw - 0.44) * br.value) / max;
        rect(s, { x: ib.x + lw, y: by + 0.045, w: Math.max(bw, 0.01), h: 0.11 }, { fill: hi ? tone(c.tone) : TH.gray });
        T(s, { x: ib.x + lw + bw + 0.04, y: by, w: 0.5, h: 0.2 }, Number(br.value).toFixed(1) + (c.unit || ""), { size: 7.5, bold: hi, valign: "middle", ls: 1.1 });
      });
      y += c.bars.length * 0.2 + 0.05;
    }
    if (c.cards) c.cards.forEach(cd => {
      const h = cardH(cd, ib.w, size), hot = cd.tone === "hot";
      rect(s, { x: ib.x, y, w: ib.w, h }, { fill: hot ? TH.tint : TH.white, line: hot ? TH.accent2 : TH.hair });
      if (cd.id) T(s, { x: ib.x + 0.07, y: y + 0.03, w: 0.7, h: 0.16 }, cd.id, { size: 7.5, bold: true, color: hot ? TH.accent : TH.sub, ls: 1.1 });
      if (cd.tag) { const tw = textW(cd.tag, 6.5) + 0.12; chip(s, ib.x + ib.w - tw - 0.03, y + 0.03, cd.tag, { size: 6.5, w: tw, h: 0.15, fill: tone(cd.tagFill, TH.accent) }); }
      T(s, { x: ib.x + 0.08, y: y + (cd.id ? 0.19 : 0.05), w: ib.w - 0.16, h: h - (cd.id ? 0.22 : 0.1) }, cd.text, { size, ls: 1.25 });
      y += h + 0.05;
    });
    if (c.body) T(s, { x: ib.x, y: y + 0.02, w: ib.w, h: Math.max(ib.y + ib.h - y - 0.02, 0.1) }, c.body, { size, gap: size * 0.3 });
  }

  /* 工程×層のマトリクス
   * sp = { steps:[…], rows:[{ label, sub, tone, cells:[cell…] }], labelW, size, stepFill }
   * cell = 文字 | [段落] | { kpi:{ value, unit, tone, label, side }, logos:[…], bars:[{ label, value }], cards:[{ id, text, tone:"hot", tag }], body } */
  function processMatrix(s, b, sp) {
    const size = sp.size || 8.5, labelW = sp.labelW || 1.25, gx = sp.gapX == null ? 0.08 : sp.gapX, headH = sp.headH || 0.36, n = sp.steps.length, pad = 0.09, gy = 0.07;
    const C = cols({ x: b.x + labelW + gx, y: b.y, w: b.w - labelW - gx, h: b.h }, sp.colRatios || Array(n).fill(1), gx);
    C.forEach((c, i) => chevron(s, { x: c.x, y: b.y, w: c.w + (i < n - 1 ? gx * 0.7 : 0), h: headH }, sp.steps[i], { first: i === 0, size: 9.5, fill: sp.stepFill ? tone(sp.stepFill) : TH.band }));
    const top = b.y + headH + 0.08, availH = b.y + b.h - top;
    let hs = sp.rows.map(r => Math.max(0.45, ...r.cells.map((c, i) => (C[i] ? cellH(c, C[i].w, size, pad) : 0)), estH(r.label, 9.5, labelW - 0.16, { ls: 1.25 }) + (r.sub ? estH(r.sub, 7.5, labelW - 0.16, { ls: 1.2 }) + 0.03 : 0) + 0.16));
    const tot = sum(hs) + gy * (hs.length - 1);
    if (tot > availH + 0.02) warn("工程×レイヤーの図が枠に収まりません（" + tot.toFixed(2) + "in > " + availH.toFixed(2) + "in）");
    else { const k = Math.min(sp.maxStretch || 1.7, (availH - gy * (hs.length - 1)) / sum(hs)); hs = hs.map(h => h * k); }
    const totalH = sum(hs) + gy * (hs.length - 1);
    if (sp.colBg !== false) C.forEach(c => rect(s, { x: c.x, y: top, w: c.w, h: totalH }, { fill: TH.panel }));
    let y = top;
    const rowY = [];
    sp.rows.forEach((r, ri) => {
      const h = hs[ri], fill = tone(r.tone, TH.accent), lb = { x: b.x, y, w: labelW, h };
      rowY.push(y);
      rect(s, lb, { fill });
      T(s, inset(lb, 0.08, 0.05), [{ text: r.label, bold: true, size: 9.5 }].concat(r.sub ? [{ text: r.sub, size: 7.5, gap: 2 }] : []), { size: 9.5, color: isLight(fill) ? TH.ink : TH.white, align: "center", valign: "middle", ls: 1.25 });
      r.cells.forEach((c, ci) => { if (c != null && C[ci]) drawCell(s, { x: C[ci].x, y, w: C[ci].w, h }, c, size, pad); });
      y += h + gy;
      if (ri < sp.rows.length - 1) rect(s, { x: b.x + labelW + gx - 0.01, y: y - gy, w: b.w - labelW - gx + 0.02, h: gy }, { fill: TH.white });
    });
    mark("processMatrix");
    return { cols: C, top, hs, rowY, bottom: top + totalH };
  }

  /* 課題 → 打ち手 → 方向性
   * sp = { heads:[左, 中, 右],
   *        groups:[{ issues:[{ id, text, tone }], cat, items:[{ id, text, tone }] }],   課題のまとまりと打ち手の区分は1対1
   *        outs:[{ no, title, body, next, from:[打ち手の id…], tone }], widths:{ issue, cat, out, trunk } } */
  function mapping(s, b, sp) {
    const size = sp.size || 8.5, W0 = Object.assign({ issue: 2.9, arrow: 0.32, cat: 1.15, out: 2.95, trunk: 0.8 }, sp.widths || {});
    const itemW = b.w - W0.issue - W0.arrow - W0.cat - 0.08 - W0.trunk - W0.out;
    const xI = b.x, xC = xI + W0.issue + W0.arrow, xM = xC + W0.cat + 0.08, xO = b.x + b.w - W0.out;
    let top = b.y;
    if (sp.heads) {
      const hh = 0.27;
      [[xI, W0.issue], [xC, W0.cat + 0.08 + itemW], [xO, W0.out]].forEach(([x, w], i) => { T(s, { x, y: b.y, w, h: hh - 0.05 }, sp.heads[i], { size: FS.head, bold: true, align: "center", valign: "middle", ls: 1.2 }); hrule(s, x, b.y + hh - 0.02, w, { color: TH.ink }); });
      top += hh + 0.08;
    }
    const nItems = sum(sp.groups.map(g => g.items.length)), gGap = 0.13, iGap = 0.05;
    const availH = b.y + b.h - top - gGap * (sp.groups.length - 1);
    const pillH = Math.min(sp.maxPillH || 0.44, (availH - iGap * (nItems - sp.groups.length)) / nItems);
    const pos = {};
    let y = top;
    sp.groups.forEach(g => {
      const gh = g.items.length * pillH + iGap * (g.items.length - 1);
      T(s, { x: xC, y, w: W0.cat, h: gh }, g.cat, { size: 9, bold: true, color: TH.accent, fill: TH.tint, align: "center", valign: "middle", ls: 1.25, inset: 0.05 });
      g.items.forEach((it, ii) => {
        const iy = y + (pillH + iGap) * ii, hot = it.tone === "hot", txt = "**" + it.id + ".**　" + it.text;
        T(s, { x: xM, y: iy, w: itemW, h: pillH }, txt, { size: fitSize(txt, { w: itemW - 0.34, h: pillH - 0.04 }, size, 7, { ls: 1.2 }), fill: hot ? TH.tint2 : TH.panel2, radius: pillH / 2, valign: "middle", ls: 1.2, inset: 0.16 });
        pos[it.id] = { y: iy + pillH / 2, x: xM + itemW };
      });
      const n = g.issues.length, ih = (gh - 0.05 * (n - 1)) / n, idW = 0.44;
      g.issues.forEach((is, k) => {
        const iy = y + (ih + 0.05) * k, hot = is.tone === "hot";
        rect(s, { x: xI, y: iy, w: W0.issue, h: ih }, { fill: TH.white, line: hot ? TH.accent : TH.rule, lw: hot ? 1.25 : 0.75 });
        T(s, { x: xI, y: iy, w: idW, h: ih }, is.id, { size: 8.5, bold: true, color: TH.white, fill: hot ? TH.accent : TH.gray2, align: "center", valign: "middle" });
        const tb = { x: xI + idW + 0.08, y: iy + 0.02, w: W0.issue - idW - 0.14, h: ih - 0.04 };
        T(s, tb, is.text, { size: fitSize(is.text, tb, size, 7, { ls: 1.2 }), valign: "middle", ls: 1.2 });
      });
      blockArrow(s, { x: xI + W0.issue + 0.06, y: y + gh / 2 - 0.16, w: W0.arrow - 0.12, h: 0.32 }, "right", { fill: TH.gray3 });
      y += gh + gGap;
    });
    const nO = sp.outs.length, oGap = 0.14, bottom = y - gGap;
    const oh = Math.min(sp.outH || 1.35, (bottom - top - oGap * (nO - 1)) / nO);
    const oy = sp.outs.map(o => { const ys = o.from.map(id => pos[id].y); return (Math.min(...ys) + Math.max(...ys)) / 2 - oh / 2; });
    for (let i = 0; i < nO; i++) oy[i] = Math.max(oy[i], i === 0 ? top : oy[i - 1] + oh + oGap);
    for (let i = nO - 1; i >= 0; i--) oy[i] = Math.min(oy[i], i === nO - 1 ? bottom - oh : oy[i + 1] - oh - oGap);
    sp.outs.forEach((o, i) => {
      const col = tone(o.tone, TH.accent), tx = xM + itemW + 0.16 + (W0.trunk - 0.4) * (nO === 1 ? 0.5 : (o.slot == null ? i : o.slot) / (nO - 1));
      const cy = oy[i] + oh / 2, ys = o.from.map(id => pos[id].y);
      o.from.forEach(id => seg(s, pos[id].x + 0.02, pos[id].y, tx, pos[id].y, { color: col, w: 1 }));
      seg(s, tx, Math.min(...ys, cy), tx, Math.max(...ys, cy), { color: col, w: 1 });
      seg(s, tx, cy, xO - 0.02, cy, { color: col, w: 1, head: true });
      rect(s, { x: xO, y: oy[i], w: W0.out, h: oh }, { fill: TH.white, line: col, lw: 1.25 });
      badge(s, xO + 0.08, oy[i] + 0.08, 0.26, o.no, { fill: col });
      const th = estH(o.title, 9.5, W0.out - 0.52, { ls: 1.25 }), nextH = o.next ? 0.25 : 0;
      T(s, { x: xO + 0.42, y: oy[i] + 0.07, w: W0.out - 0.52, h: Math.max(th, 0.28) }, o.title, { size: 9.5, bold: true, color: col, ls: 1.25, valign: "middle" });
      const by = oy[i] + 0.12 + Math.max(th, 0.28), bb = { x: xO + 0.1, y: by, w: W0.out - 0.2, h: oy[i] + oh - by - nextH - 0.05 };
      if (o.body) {   // 7pt を割らせない。入らないときは黙って縮めず、警告を出す
        const fs = fitSize(o.body, bb, 8, 7, { gap: 2 });
        if (estH(o.body, fs, bb.w, { gap: 2 }) > bb.h + 0.04) warn("方向性のボックスに本文が収まりません（" + String(o.title).replace(/\n/g, "") + "）。outH を上げるか、文を削る");
        T(s, bb, o.body, { size: fs, gap: 2 });
      }
      if (o.next) T(s, { x: xO + 0.1, y: oy[i] + oh - 0.28, w: W0.out - 0.2, h: 0.22 }, "→ " + o.next, { size: 8, bold: true, color: TH.em, valign: "middle", ls: 1.1 });
      ann();
    });
    mark("mapping");
    return { pos, top, bottom };
  }

  /* 2×2  sp = { xLabel, yLabel, xLo, xHi, yLo, yHi, quads:[左上, 右上, 左下, 右下] = { title, body, tone, titleFill }, points:[{ x:0〜1, y:0〜1, n, label, tone }] } */
  function matrix2x2(s, b, sp) {
    const axW = 0.56, axH = 0.5, g = { x: b.x + axW, y: b.y, w: b.w - axW, h: b.h - axH }, hw = g.w / 2, hh = g.h / 2, Q = [[0, 0], [1, 0], [0, 1], [1, 1]];
    (sp.quads || []).forEach((q, i) => {
      if (!q) return;
      const qb = { x: g.x + hw * Q[i][0] + 0.03, y: g.y + hh * Q[i][1] + 0.03, w: hw - 0.06, h: hh - 0.06 };
      rect(s, qb, { fill: q.tone ? tone(q.tone) : TH.panel });
      if (q.title) { const tw = Math.min(qb.w - 0.2, textW(q.title, 9.5) + 0.32); T(s, { x: qb.x + 0.1, y: qb.y + 0.09, w: tw, h: 0.26 }, q.title, { size: 9.5, bold: true, color: q.titleFill ? TH.white : TH.ink, fill: q.titleFill ? tone(q.titleFill) : TH.white, radius: 0.13, align: "center", valign: "middle", ls: 1.1 }); }
      if (q.body) T(s, { x: qb.x + 0.12, y: qb.y + (q.title ? 0.43 : 0.1), w: qb.w - 0.24, h: qb.h - (q.title ? 0.5 : 0.2) }, q.body, { size: sp.size || 8.5, gap: 2.5 });
    });
    seg(s, g.x, g.y + g.h + 0.04, g.x + g.w, g.y + g.h + 0.04, { color: TH.ink, w: 1, head: true });
    seg(s, g.x - 0.04, g.y + g.h, g.x - 0.04, g.y, { color: TH.ink, w: 1, head: true });
    T(s, { x: g.x, y: g.y + g.h + 0.2, w: g.w, h: 0.22 }, sp.xLabel || "", { size: 9, bold: true, align: "center", ls: 1.1 });
    if (sp.xLo) T(s, { x: g.x, y: g.y + g.h + 0.08, w: 1.6, h: 0.18 }, sp.xLo, { size: 8, color: TH.sub, ls: 1.1 });
    if (sp.xHi) T(s, { x: g.x + g.w - 1.7, y: g.y + g.h + 0.08, w: 1.6, h: 0.18 }, sp.xHi, { size: 8, color: TH.sub, align: "right", ls: 1.1 });
    if (sp.yLabel) vlabel(s, { x: b.x, y: g.y + 0.5, w: 0.24, h: g.h - 1.0 }, sp.yLabel, { fill: null, color: TH.ink, size: 9 });
    if (sp.yHi) T(s, { x: b.x, y: g.y, w: axW - 0.1, h: 0.4 }, sp.yHi, { size: 8, color: TH.sub, align: "center", ls: 1.15 });
    if (sp.yLo) T(s, { x: b.x, y: g.y + g.h - 0.4, w: axW - 0.1, h: 0.4 }, sp.yLo, { size: 8, color: TH.sub, align: "center", valign: "bottom", ls: 1.15 });
    (sp.points || []).forEach(p => {
      const px = g.x + g.w * p.x, py = g.y + g.h * (1 - p.y);
      badge(s, px - 0.14, py - 0.14, 0.28, p.n, { fill: tone(p.tone, TH.accent) });
      if (p.label) T(s, { x: p.left ? px - 0.2 - (p.lw || 1.7) : px + 0.19, y: py - 0.13, w: p.lw || 1.7, h: 0.26 }, p.label, { size: 8, bold: true, valign: "middle", ls: 1.15, align: p.left ? "right" : "left" });
    });
    mark("matrix2x2");
    return { grid: g };
  }

  /* 工程表  位置は列の番号（0 から。小数可）
   * sp = { cols:["4月",…], spans:[{ from, to, label }], groups:[{ label, tone, rows:[{ label, fill, bars:[{ from, to, label, tone }], marks:[{ at, label, tone, lw }] }] }], now, nowLabel, labelW, groupW } */
  function gantt(s, b, sp) {
    const size = sp.size || 8, groupW = sp.groupW || 0.36, labelW = sp.labelW || 1.9, headH = sp.spans ? 0.5 : 0.26;
    const x0 = b.x + groupW + 0.05 + labelW + 0.06, gw = b.x + b.w - x0, n = sp.cols.length, cw = gw / n, X = v => x0 + cw * v;
    let y = b.y;
    if (sp.spans) { sp.spans.forEach(sn => T(s, { x: X(sn.from) + 0.01, y, w: X(sn.to) - X(sn.from) - 0.02, h: 0.23 }, sn.label, { size: 8.5, bold: true, color: TH.white, fill: TH.band, align: "center", valign: "middle" })); y += 0.25; }
    sp.cols.forEach((c, i) => T(s, { x: X(i) + 0.01, y, w: cw - 0.02, h: 0.25 }, c, { size: 8.5, bold: true, color: TH.white, fill: sp.spans ? TH.band2 : TH.band, align: "center", valign: "middle" }));
    const top = b.y + headH + 0.07, nR = sum(sp.groups.map(g => g.rows.length)), gGap = 0.07;
    const rowH = Math.min(sp.maxRowH || 0.52, (b.y + b.h - top - gGap * (sp.groups.length - 1)) / nR);
    const totalH = rowH * nR + gGap * (sp.groups.length - 1);
    for (let i = 0; i <= n; i++) vrule(s, X(i), top, totalH, { color: TH.grid });
    let ry = top;
    sp.groups.forEach(g => {
      const gh = rowH * g.rows.length;
      vlabel(s, { x: b.x, y: ry, w: groupW, h: gh }, g.label, { fill: tone(g.tone, TH.band), size: 9 });
      g.rows.forEach((r, ri) => {
        const y0 = ry + rowH * ri, lb = { x: b.x + groupW + 0.05, y: y0 + 0.025, w: labelW, h: rowH - 0.05 };
        T(s, lb, r.label, { size: fitSize(r.label, { w: labelW - 0.16, h: rowH - 0.08 }, size + 0.5, 7, { ls: 1.2 }), bold: !!r.bold, fill: r.fill ? tone(r.fill) : TH.panel, valign: "middle", ls: 1.2, inset: 0.08 });
        hrule(s, x0, y0 + rowH, gw, { color: TH.hair, dash: "sysDot" });
        (r.bars || []).forEach(br => {
          const bx = X(br.from), bw = X(br.to) - bx, bh = Math.min(0.27, rowH - 0.12), col = tone(br.tone, TH.accent);
          T(s, { x: bx + 0.01, y: y0 + (rowH - bh) / 2, w: bw - 0.02, h: bh }, br.label || "", { size: fitSize(br.label || "", { w: bw - 0.1, h: bh }, size, 6.5, { ls: 1.1 }), bold: true, color: isLight(col) ? TH.ink : TH.white, fill: col, align: "center", valign: "middle", ls: 1.1 });
        });
        (r.marks || []).forEach(m => {
          const mx = X(m.at), my = y0 + rowH / 2, col = tone(m.tone, TH.hot);
          poly(s, [[mx, my - 0.1], [mx + 0.1, my + 0.07], [mx - 0.1, my + 0.07]], { fill: col });
          if (m.label) T(s, { x: m.left ? mx - 0.13 - (m.lw || 1.5) : mx + 0.13, y: my - 0.12, w: m.lw || 1.5, h: 0.24 }, m.label, { size: 7.5, bold: true, color: col, valign: "middle", ls: 1.1, align: m.left ? "right" : "left" });
        });
      });
      ry += gh + gGap;
    });
    if (sp.now != null) { vrule(s, X(sp.now), top - 0.04, totalH + 0.04, { color: TH.hot, w: 1.25, dash: "dash" }); if (sp.nowLabel) chip(s, X(sp.now) - 0.3, top + totalH + 0.02, sp.nowLabel, { size: 7.5, w: 0.6, fill: TH.hot }); ann(); }
    mark("gantt");
    return { X, top, rowH, bottom: top + totalH };
  }

  /* 循環  sp = { center, nodes:[{ label, tag, tone }], r, nodeW, nodeH, start } 箱は円周の上に置き、箱と箱の間を矢印の弧でつなぐ */
  function cycle(s, b, sp) {
    const n = sp.nodes.length, cx = b.x + b.w / 2, cy = b.y + b.h / 2, nodeW = sp.nodeW || 1.9, nodeH = sp.nodeH || 0.62;
    const rx = sp.rx || b.w / 2 - nodeW / 2 - 0.05, ry = sp.ry || b.h / 2 - nodeH / 2 - 0.05, r = sp.r || Math.min(rx, ry), t = sp.thick || 0.15, step = 360 / n, a0 = sp.start || 0;
    const P = a => [cx + r * Math.sin(rad(a)), cy - r * Math.cos(rad(a))];
    const clear = a => { const [px, py] = P(a); for (let d = 4; d < step / 2; d += 2) { const [qx, qy] = P(a + d); if (Math.abs(qx - px) > nodeW / 2 + 0.1 || Math.abs(qy - py) > nodeH / 2 + 0.1) return d + 4; } return step / 2 - 6; };
    const cr = sp.centerR || Math.min(r * 0.56, Math.max(0.42, r - Math.max(nodeW / 2, nodeH / 2) - 0.14));
    oval(s, { x: cx - cr, y: cy - cr, w: cr * 2, h: cr * 2 }, { fill: sp.centerFill ? tone(sp.centerFill) : TH.tint, line: TH.accent, lw: 1.5 });
    T(s, { x: cx - cr * 0.86, y: cy - cr * 0.7, w: cr * 1.72, h: cr * 1.4 }, sp.center, { size: sp.centerSize || 10.5, bold: true, align: "center", valign: "middle", ls: 1.25 });
    const boxes = [];
    sp.nodes.forEach((nd, i) => {
      const a = a0 + step * i, a2 = a + step;
      arcBand(s, cx, cy, r + t / 2, r - t / 2, a + clear(a), a2 - clear(a2), { head: true, fill: tone(nd.arrowTone, TH.accent2), headDeg: 12 });
    });
    sp.nodes.forEach((nd, i) => {
      const [px, py] = P(a0 + step * i), nb = { x: px - nodeW / 2, y: py - nodeH / 2, w: nodeW, h: nodeH }, fill = tone(nd.tone, TH.white);
      T(s, nb, nd.label, { size: fitSize(nd.label, { w: nodeW - 0.16, h: nodeH - 0.06 }, sp.size || 9.5, 7, { ls: 1.25 }), bold: true, color: isLight(fill) ? TH.ink : TH.white, fill, line: TH.accent, lw: 1, align: "center", valign: "middle", ls: 1.25, inset: 0.08 });
      if (nd.tag) { const tw = textW(nd.tag, 7.5) + 0.16; chip(s, nb.x, nb.y - 0.2, nd.tag, { size: 7.5, w: tw, h: 0.18, fill: TH.white, color: TH.sub, line: TH.rule }); }
      boxes.push(nb);
    });
    mark("cycle");
    return { cx, cy, r, boxes };
  }

  // 出典の一覧（番号つき・段組み）
  function refList(s, b, items, o = {}) {
    const n = o.cols || 2, size = o.size || 8, C = cols(b, Array(n).fill(1), 0.3), gap = size * 0.5;
    const paras = items.map(it => ({ text: "**" + it.n + ")** " + it.text + (it.url ? "　~~" + it.url + "~~" : ""), gap }));
    const hs = paras.map(p => estH([p], size, C[0].w) + gap / 72), total = sum(hs), buckets = Array.from({ length: n }, () => []);
    let acc = 0, ci = 0;
    paras.forEach((p, i) => { if (acc + hs[i] / 2 > (total / n) * (ci + 1) && ci < n - 1) ci++; buckets[ci].push(p); acc += hs[i]; });
    buckets.forEach((bk, i) => { if (bk.length) T(s, C[i], bk, { size, ls: 1.3 }); });
    mark("refList");
  }

  /* 画面の模式図  sp = { bar:"検索窓の文字", blocks:[{ key, kind:"ai"|"result", label, lines, h（高さの比）, tone }], notes:[{ at:key, text, tone }], noteW, size }
   * 左に画面、右に引き出しの注記。本文は線で代用し、他社の画面や文面を写さずに「どこに何が出るか」だけを示す */
  function screenMock(s, b, sp) {
    const notes = sp.notes || [], noteW = notes.length ? sp.noteW || b.w * 0.5 : 0, gap = notes.length ? 0.3 : 0, sw = b.w - noteW - gap, size = sp.size || 8, barH = 0.18;
    rect(s, { x: b.x, y: b.y, w: sw, h: b.h }, { fill: TH.white, line: TH.rule, lw: 1 });
    rect(s, { x: b.x, y: b.y, w: sw, h: barH }, { fill: TH.panel2 });
    [0, 1, 2].forEach(i => dot(s, b.x + 0.1 + i * 0.09, b.y + barH / 2, 0.05, { fill: TH.gray3 }));
    let y = b.y + barH + 0.07;
    if (sp.bar) { T(s, { x: b.x + 0.1, y, w: sw - 0.2, h: 0.22 }, sp.bar, { size: size - 0.5, color: TH.sub, fill: TH.white, line: TH.rule, lw: 0.75, valign: "middle", inset: 0.07 }); y += 0.29; }
    const bg = 0.08, unit = (b.y + b.h - y - 0.08 - bg * (sp.blocks.length - 1)) / sum(sp.blocks.map(k => k.h || 1)), pos = {};
    sp.blocks.forEach((k, i) => {
      const h = unit * (k.h || 1), ai = k.kind === "ai", px = ai ? 0.08 : 0, kb = { x: b.x + 0.1, y, w: sw - 0.2, h };
      if (ai) rect(s, kb, { fill: tone(k.tone, TH.tint), line: TH.accent, lw: 1 });
      let ty = y + (ai ? 0.06 : 0.01);
      if (k.label) { T(s, { x: kb.x + px, y: ty, w: kb.w - px * 2, h: 0.15 }, k.label, { size: size - 0.5, bold: true, color: ai ? TH.accent : TH.sub, valign: "middle" }); ty += 0.19; }
      else if (!ai) { rect(s, { x: kb.x, y: ty + 0.01, w: kb.w * 0.5, h: 0.06 }, { fill: TH.accent2 }); ty += 0.12; }
      const n = k.lines || 2, lg = Math.min(0.1, (y + h - ty - (ai ? 0.05 : 0)) / n);
      for (let j = 0; j < n; j++) rect(s, { x: kb.x + px, y: ty + j * lg, w: (kb.w - px * 2) * (j === n - 1 && n > 1 ? 0.62 : 1), h: Math.min(0.05, lg * 0.55) }, { fill: ai ? TH.accent3 : TH.gray3 });
      pos[k.key !== undefined ? k.key : i] = { y, h };
      y += h + bg;
    });
    if (notes.length) {
      const nx = b.x + sw + gap, ex = b.x + sw - 0.1;
      const its = notes.map(nt => { const p = pos[nt.at], h = estH(nt.text, size + 0.5, noteW - 0.14, { ls: 1.3 }) + 0.1; return { nt, p, h, y: p.y + p.h / 2 - h / 2 }; }).sort((p, q) => p.y - q.y);
      its.forEach((it, i) => { if (i && it.y < its[i - 1].y + its[i - 1].h + 0.08) it.y = its[i - 1].y + its[i - 1].h + 0.08; });
      const over = its[its.length - 1].y + its[its.length - 1].h - (b.y + b.h);
      if (over > 0) its.forEach(it => { it.y -= over; });
      its.forEach(it => {
        const c = tone(it.nt.tone, TH.accent), py = it.p.y + it.p.h / 2, my = it.y + it.h / 2;
        elbow(s, ex, py, nx, my, { midX: b.x + sw + gap * 0.5, color: c, lw: 1 });
        dot(s, ex, py, 0.07, { fill: c });
        rect(s, { x: nx, y: it.y, w: 0.04, h: it.h }, { fill: c });
        T(s, { x: nx + 0.1, y: it.y, w: noteW - 0.1, h: it.h }, it.nt.text, { size: size + 0.5, valign: "middle", ls: 1.3 });
        ann();
      });
    }
    mark("screenMock");
  }

  Object.assign(D, { issueTree, chevronRow, processMatrix, mapping, matrix2x2, gantt, cycle, refList, screenMock });
};
