/*
 * consul-charts.js — 図形で描くチャート。どれも { X, Y, plot … } を返すので、呼んだ側でデータの座標に注釈を足せる。
 *   hbars（横棒・括り・値の範囲の帯）／bars（縦棒・積み上げ・増減の矢印）／vbars（少数の縦棒・値のラベルを文字で指定・差の矢印）／lines（折れ線・強調系列・帯）／
 *   dumbbell（2時点の差・派生指標の列）／stack100（100%積み上げ・括り）／scatter（散布図・基準線・帯）／deltaV・deltaH（差分の矢印）
 */
"use strict";
exports.install = function (D, K) {
  const { TH, tone, sum, textW, linesOf, niceMax, mark, ann } = K;
  const { T, rect, seg, dot, oval, hrule, vrule, chip, bracketV, bracketH, legend, vlabel } = D;

  const fmtV = (v, d = 1) => (v == null ? "" : Number(v).toFixed(d));
  const fmtTick = v => (Math.abs(v - Math.round(v)) < 1e-6 ? String(Math.round(v)) : Number(v).toFixed(1));
  const palette = () => [TH.accent, TH.accent2, TH.accent3, TH.gray, TH.gray3];
  const isDark = c => [TH.accent, TH.accent2, TH.gray2, TH.band, TH.hot, TH.sub, TH.black].includes(c);

  // 図のタイトル（太字）＋右に単位や n。下にキャプション
  function chartHead(s, b, o) {
    let y = b.y, bot = b.y + b.h;
    if (o.title) {
      const subW = o.sub ? textW(o.sub, 7.5) + 0.15 : 0;
      const h = (linesOf(o.title, 9.5, b.w - subW) * 9.5 * 1.25) / 72;
      T(s, { x: b.x, y, w: b.w - subW, h }, o.title, { size: 9.5, bold: true, ls: 1.25 });
      if (o.sub) T(s, { x: b.x + b.w - subW, y, w: subW, h }, o.sub, { size: 7.5, color: TH.mute, align: "right", valign: "bottom", ls: 1.25 });
      y += h + 0.07;
    }
    if (o.caption) { const ch = (7.5 * 1.25 * linesOf(o.caption, 7.5, b.w)) / 72; T(s, { x: b.x, y: bot - ch, w: b.w, h: ch }, o.caption, { size: 7.5, color: TH.mute, ls: 1.25 }); bot -= ch + 0.04; }
    return { x: b.x, y, w: b.w, h: bot - y };
  }

  // 差分の矢印（縦）。x の位置で y1 → y2 を結び、中ほどにラベルを置く
  function deltaV(s, x, y1, y2, label, o = {}) {
    seg(s, x, y1, x, y2, { color: o.color || TH.sub, w: o.w || 1, head: o.head !== false, tail: o.both ? true : undefined });
    if (o.guide1 != null) seg(s, o.guide1, y1, x, y1, { color: TH.faint, dash: "sysDash" });
    if (o.guide2 != null) seg(s, o.guide2, y2, x, y2, { color: TH.faint, dash: "sysDash" });
    const cw = textW(label, o.size || 8.5) + 0.2, ch = 0.22;
    const lx = o.side === "left" ? x - cw - 0.06 : x + 0.06;
    chip(s, lx, (y1 + y2) / 2 - ch / 2, label, { size: o.size || 8.5, w: cw, h: ch, fill: o.tone ? tone(o.tone) : TH.white, color: o.tone ? TH.white : TH.ink, line: o.tone ? undefined : TH.sub, round: true });
    ann();
  }
  function deltaH(s, x1, x2, y, label, o = {}) {
    seg(s, x1, y, x2, y, { color: o.color || TH.sub, w: o.w || 1, head: o.head !== false, tail: o.both ? true : undefined });
    const cw = textW(label, o.size || 8.5) + 0.2, ch = 0.22;
    chip(s, (x1 + x2) / 2 - cw / 2, y - ch / 2, label, { size: o.size || 8.5, w: cw, h: ch, fill: o.tone ? tone(o.tone) : TH.white, color: o.tone ? TH.white : TH.ink, line: o.tone ? undefined : TH.sub, round: true });
    ann();
  }

  /* 横棒  o = { items:[{ label, value, tone, bold, mute, sep }], max, unit, digits, labelW, focus:[行番号…], bracket:{ from, to, value, label, tone, w }, ref:{ value, label }, title, sub } */
  function hbars(s, b, o) {
    const box = chartHead(s, b, o), items = o.items, n = items.length, size = o.size || 8.5;
    const hiOf = it => (it.range ? it.range[1] : it.value);
    const max = o.max || niceMax(Math.max(...items.map(hiOf)) * 1.02);
    const brW = o.bracket ? o.bracket.w || 1.3 : 0, valW = o.valW || 0.55;
    const labelW = o.labelW || Math.min(box.w * 0.46, Math.max(...items.map(i => textW(i.label, size))) + 0.08);
    const x0 = box.x + labelW + 0.08, trackW = box.w - labelW - 0.08 - valW - brW;
    const bandH = o.band && o.band.label ? 0.2 : 0, y0 = box.y + bandH;   // 帯のラベルの分だけ上を空ける
    const pitch = Math.min(o.maxPitch || 0.52, (box.h - bandH) / n), barH = Math.min(o.barH || 0.24, pitch * 0.62);
    const X = v => x0 + (trackW * v) / max;
    const fmt = o.fmt || (v => fmtV(v, o.digits == null ? 1 : o.digits) + (o.unit || ""));
    if (o.band) {   // 値の範囲を帯で塗る（自社の価格帯、目標の範囲など）。棒より先に描く
      const bd = o.band, bx = X(bd.from), bw = X(bd.to) - X(bd.from);
      rect(s, { x: bx, y: y0 - 0.03, w: bw, h: pitch * n + 0.06 }, { fill: bd.tone ? tone(bd.tone) : TH.tint });
      if (bd.label) { const lw = Math.max(bw, textW(bd.label, 7.5) + 0.1); T(s, { x: bx + bw / 2 - lw / 2, y: box.y, w: lw, h: bandH - 0.03 }, bd.label, { size: 7.5, bold: true, color: TH.accent, align: "center", valign: "middle", ls: 1.1 }); }
      ann();
    }
    if (o.grid === "axis") vrule(s, x0, y0 - 0.03, pitch * n + 0.06, { color: TH.rule });
    else if (o.grid !== false) for (let t = 0; t <= 4; t++) vrule(s, X((max * t) / 4), y0, pitch * n, { color: t === 0 ? TH.rule : TH.grid });
    items.forEach((it, i) => {
      const top = y0 + pitch * i, cy = top + pitch / 2;
      const focus = o.focus ? o.focus.includes(i) : true;
      const col = it.tone ? tone(it.tone) : focus ? tone(o.tone) : TH.gray;
      T(s, { x: box.x, y: top, w: labelW, h: pitch }, it.label, { size, valign: "middle", align: o.labelAlign || "left", bold: !!it.bold, ls: 1.2, color: it.mute ? TH.mute : TH.ink });
      // range があれば、0 からの棒ではなく [下限, 上限] の枠だけの棒にする（為替で幅が出る値など）
      if (it.range) rect(s, { x: X(it.range[0]), y: cy - barH / 2, w: Math.max(X(it.range[1]) - X(it.range[0]), 0.01), h: barH }, { fill: TH.white, line: col, lw: 1 });
      else rect(s, { x: x0, y: cy - barH / 2, w: Math.max(X(it.value) - x0, 0.01), h: barH }, { fill: col });
      T(s, { x: X(hiOf(it)) + 0.05, y: top, w: valW + 0.4, h: pitch }, it.text != null ? it.text : fmt(it.value), { size: size + 0.5, bold: focus || !!it.tone, valign: "middle", color: it.mute ? TH.mute : TH.ink, ls: 1.1 });
      if (it.sep) hrule(s, box.x, top + pitch, box.w - brW, { color: TH.rule, dash: "sysDash" });
    });
    if (o.bracket) {
      const br = o.bracket, y1 = y0 + pitch * br.from + 0.05, y2 = y0 + pitch * (br.to + 1) - 0.05, bx = box.x + box.w - brW + 0.1;
      bracketV(s, bx, y1, y2, { color: TH.ink, w: 1 });
      const paras = [];
      if (br.value) paras.push({ text: br.value, size: br.valueSize || 17, bold: true, color: tone(br.tone) });
      paras.push({ text: br.label, size: 8, bold: true, gap: 1 });
      T(s, { x: bx + 0.1, y: y1, w: brW - 0.2, h: y2 - y1 }, paras, { valign: "middle", size: 8, ls: 1.2 });
    }
    if (o.ref) { const rx = X(o.ref.value); vrule(s, rx, y0 - 0.03, pitch * n + 0.03, { color: TH.hot, dash: "dash", w: 1 }); if (o.ref.label) T(s, { x: rx + 0.04, y: y0 + pitch * n - 0.2, w: 1.4, h: 0.18 }, o.ref.label, { size: 7.5, color: TH.hot, bold: true, ls: 1.1 }); ann(); }
    mark("hbars");
    return { X, rowY: i => y0 + pitch * i + pitch / 2, box, pitch, x0, bottom: y0 + pitch * n };
  }

  /* 少数の縦棒（2〜4本）。値のラベルを文字で指定できる（「25未満」など、不等号つきの公表値）。差の矢印つき
   * o = { items:[{ label, value, text, tone, bold }], max, digits, valueSize, barW, delta:{ from, to, label, tone, side, x }, title, sub, caption } */
  function vbars(s, b, o) {
    const box = chartHead(s, b, o), items = o.items, n = items.length, vs = o.valueSize || 14;
    const max = o.max || niceMax(Math.max(...items.map(i => i.value)) * 1.05);
    const gw = box.w / n, bw = Math.min(o.barW || 1.0, gw * 0.46);
    const labH = (Math.max(...items.map(i => linesOf(i.label, 8, gw - 0.08))) * 8 * 1.2) / 72 + 0.1;
    const topPad = (vs * 1.25) / 72 + 0.09, top = box.y + topPad, ph = box.h - topPad - labH;
    const X = i => box.x + gw * i + gw / 2, Y = v => top + ph * (1 - v / max);
    [0.25, 0.5, 0.75, 1].forEach(t => hrule(s, box.x, top + ph * (1 - t), box.w, { color: TH.grid }));
    hrule(s, box.x, top + ph, box.w, { color: TH.rule });
    items.forEach((it, i) => {
      const col = it.tone ? tone(it.tone) : TH.gray2;
      rect(s, { x: X(i) - bw / 2, y: Y(it.value), w: bw, h: Math.max(top + ph - Y(it.value), 0.01) }, { fill: col });
      T(s, { x: X(i) - gw / 2, y: Y(it.value) - topPad + 0.03, w: gw, h: topPad - 0.06 }, it.text != null ? it.text : fmtV(it.value, o.digits == null ? 1 : o.digits), { size: vs, bold: true, align: "center", valign: "bottom", color: it.tone ? col : TH.ink, ls: 1.1 });
      T(s, { x: X(i) - gw / 2 + 0.04, y: top + ph + 0.05, w: gw - 0.08, h: labH - 0.05 }, it.label, { size: 8, align: "center", color: TH.sub, ls: 1.2, bold: !!it.bold });
    });
    if (o.delta) {   // 2本の上端の高さを結ぶ。矢印の先端は to に向く。矢印は to の棒のすぐ手前の隙間に置く（間の棒に重ねない）
      const d = o.delta, dir = d.to > d.from ? -1 : 1, adjacent = Math.abs(d.to - d.from) === 1;
      const x = d.x != null ? d.x : (X(d.to) + X(d.to + dir)) / 2, up = items[d.to].value > items[d.from].value;
      const y1 = Y(items[d.from].value), y2 = Y(items[d.to].value);
      deltaV(s, x, y1 + (adjacent ? (up ? -0.02 : 0.02) : 0), y2 + (up ? 0.02 : -0.02), d.label, { tone: d.tone, side: d.side, both: d.both, guide1: adjacent ? undefined : X(d.from) - (dir * bw) / 2 });
    }
    mark("vbars");
    return { X, Y, plot: { x: box.x, y: top, w: box.w, h: ph }, barW: bw };
  }

  /* 縦棒  o = { cats, series:[{ name, values, color, tone }], stacked, max, unit, digits, highlight, deltas:[{ from, to, label, tone, lift }], title, sub, ticks } */
  function bars(s, b, o) {
    const box = chartHead(s, b, o), cats = o.cats, S = o.series, nC = cats.length, nS = S.length, stacked = !!o.stacked, size = o.size || 8.5, pal = palette(), dg = o.digits == null ? 1 : o.digits;
    const totals = cats.map((_, i) => sum(S.map(se => se.values[i] || 0)));
    const max = o.max || niceMax((stacked ? Math.max(...totals) : Math.max(...S.flatMap(se => se.values.filter(v => v != null)))) * 1.05);
    const axisW = o.yAxis === false ? 0 : 0.34, legH = nS > 1 && o.legend !== false ? 0.24 : 0;
    const xLabH = o.xLabH || (Math.max(...cats.map(c => String(c).split("\n").length)) * 8 * 1.2) / 72 + 0.08;
    const topPad = o.topPad != null ? o.topPad : o.deltas ? 0.55 : 0.24;
    const plot = { x: box.x + axisW, y: box.y + legH + topPad, w: box.w - axisW, h: box.h - legH - topPad - xLabH };
    const Y = v => plot.y + plot.h * (1 - v / max);
    if (legH) legend(s, box.x + axisW, box.y, S.map((se, i) => ({ label: se.name, color: se.color ? tone(se.color) : pal[i] })));
    const nT = o.ticks || 4;
    if (o.yAxis !== false) for (let t = 0; t <= nT; t++) { const v = (max * t) / nT; if (t) hrule(s, plot.x, Y(v), plot.w, { color: TH.grid }); T(s, { x: box.x, y: Y(v) - 0.09, w: axisW - 0.06, h: 0.18 }, fmtTick(v) + (t === nT && o.unit ? o.unit : ""), { size: 7.5, color: TH.mute, align: "right", valign: "middle", ls: 1.1 }); }
    hrule(s, plot.x, Y(0), plot.w, { color: TH.rule });
    const gw = plot.w / nC, bw = stacked || nS === 1 ? Math.min(gw * 0.58, o.barW || 0.72) : Math.min((gw * 0.78) / nS, o.barW || 0.42);
    const cx = i => plot.x + gw * i + gw / 2, tops = [];
    const isHi = i => o.highlight == null || o.highlight === i || (Array.isArray(o.highlight) && o.highlight.includes(i));
    cats.forEach((c, i) => {
      T(s, { x: plot.x + gw * i, y: Y(0) + 0.05, w: gw, h: xLabH }, String(c), { size: 8, color: TH.sub, align: "center", ls: 1.2 });
      if (stacked) {
        let acc = 0;
        S.forEach((se, si) => {
          const v = se.values[i] || 0;
          if (!v) return;
          const y1 = Y(acc + v), h = Y(acc) - y1, col = se.color ? tone(se.color) : pal[si];
          rect(s, { x: cx(i) - bw / 2, y: y1, w: bw, h: Math.max(h - 0.01, 0.01) }, { fill: col });
          if (o.segLabels !== false && h > 0.17) T(s, { x: cx(i) - bw / 2, y: y1, w: bw, h }, fmtV(v, dg), { size: 7.5, color: isDark(col) ? TH.white : TH.ink, align: "center", valign: "middle", ls: 1.1 });
          acc += v;
        });
        if (o.totals !== false) T(s, { x: cx(i) - gw / 2, y: Y(acc) - 0.21, w: gw, h: 0.18 }, fmtV(acc, dg), { size, bold: true, align: "center", valign: "middle", ls: 1.1 });
        tops.push(Y(acc));
      } else {
        S.forEach((se, si) => {
          const v = se.values[i];
          if (v == null) return;
          const x = cx(i) - (bw * nS) / 2 + bw * si, hi = isHi(i), col = nS === 1 ? (hi ? tone(se.tone) : TH.gray) : se.color ? tone(se.color) : pal[si];
          rect(s, { x: x + 0.015, y: Y(v), w: bw - 0.03, h: Math.max(Y(0) - Y(v), 0.01) }, { fill: col });
          if (o.valueLabels !== false) T(s, { x: x - 0.2, y: Y(v) - 0.21, w: bw + 0.4, h: 0.18 }, fmtV(v, dg), { size, bold: hi, align: "center", valign: "middle", ls: 1.1, color: nS === 1 ? TH.ink : isDark(col) ? col : TH.sub });
        });
        tops.push(Y(Math.max(...S.map(se => se.values[i] || 0))));
      }
    });
    (o.deltas || []).forEach(d => {
      const yA = Math.min(tops[d.from], tops[d.to]) - 0.36 - (d.lift || 0);
      seg(s, cx(d.from), tops[d.from] - 0.24, cx(d.from), yA, { color: TH.sub });
      seg(s, cx(d.from), yA, cx(d.to), yA, { color: TH.sub });
      seg(s, cx(d.to), yA, cx(d.to), tops[d.to] - 0.24, { color: TH.sub, head: true });
      const cw = textW(d.label, 8.5) + 0.22;
      chip(s, (cx(d.from) + cx(d.to)) / 2 - cw / 2, yA - 0.11, d.label, { size: 8.5, w: cw, h: 0.22, fill: d.tone ? tone(d.tone) : TH.white, color: d.tone ? TH.white : TH.ink, line: d.tone ? undefined : TH.sub, round: true });
      ann();
    });
    mark("bars");
    return { Y, cx, plot, bw, tops };
  }

  /* 折れ線  o = { cats, xs（横の位置。省くと等間隔）, series:[{ name, values, tone:"accent"|"hot"|"mute", dash, labels:"all"|"ends"|"none", labelPos:"below" }], min, max, unit, bands:[{ from, to, label }], endW, title, sub } */
  function lines(s, b, o) {
    const box = chartHead(s, b, o), cats = o.cats, xs = o.xs || cats.map((_, i) => i), S = o.series, size = o.size || 8.5, dg = o.digits == null ? 1 : o.digits;
    const all = S.flatMap(se => se.values.filter(v => v != null));
    const min = o.min == null ? 0 : o.min, max = o.max || niceMax(Math.max(...all) * 1.05);
    const axisW = 0.36, endW = o.endLabels === false ? 0.2 : o.endW || 0.95, xLabH = o.xLabH || 0.38, legH = o.legend ? 0.26 : 0, topPad = (o.topPad == null ? 0.22 : o.topPad) + legH;
    const plot = { x: box.x + axisW, y: box.y + topPad, w: box.w - axisW - endW, h: box.h - topPad - xLabH };
    const colOf = se => (se.color ? tone(se.color) : se.tone && se.tone !== "mute" ? tone(se.tone) : TH.gray2);
    if (o.legend) legend(s, box.x + axisW, box.y + 0.02, S.map(se => ({ label: String(se.name).replace(/\n/g, ""), color: colOf(se), line: true, dash: se.dash })));
    const padX = o.padX == null ? 0.32 : o.padX;
    const Xv = v => plot.x + padX + ((plot.w - padX * 2) * (v - xs[0])) / (xs[xs.length - 1] - xs[0]);
    const Y = v => plot.y + plot.h * (1 - (v - min) / (max - min));
    (o.bands || []).forEach(bd => {
      const x1 = Xv(xs[bd.from]) - (bd.pad == null ? 0.2 : bd.pad), x2 = Xv(xs[bd.to]) + (bd.pad == null ? 0.2 : bd.pad);
      rect(s, { x: x1, y: plot.y, w: x2 - x1, h: plot.h }, { fill: bd.fill ? tone(bd.fill) : TH.panel });
      if (bd.label) T(s, { x: x1 + 0.03, y: plot.y + 0.04, w: x2 - x1 - 0.06, h: 0.34 }, bd.label, { size: 7.5, color: TH.sub, align: "center", bold: true, ls: 1.2 });
      ann();
    });
    const nT = o.ticks || 4;
    for (let t = 0; t <= nT; t++) { const v = min + ((max - min) * t) / nT; hrule(s, plot.x, Y(v), plot.w, { color: t === 0 ? TH.rule : TH.grid }); T(s, { x: box.x, y: Y(v) - 0.09, w: axisW - 0.06, h: 0.18 }, fmtTick(v) + (t === nT && o.unit ? o.unit : ""), { size: 7.5, color: TH.mute, align: "right", valign: "middle", ls: 1.1 }); }
    cats.forEach((c, i) => { seg(s, Xv(xs[i]), Y(min), Xv(xs[i]), Y(min) + 0.04, { color: TH.rule }); T(s, { x: Xv(xs[i]) - 0.6, y: Y(min) + 0.07, w: 1.2, h: xLabH - 0.07 }, String(c), { size: 8, color: TH.sub, align: "center", ls: 1.2 }); });
    S.forEach(se => {
      const hot = !!se.tone && se.tone !== "mute", col = colOf(se), w = se.w || (hot ? 2.25 : 1.5);
      const pts = se.values.map((v, i) => (v == null ? null : [Xv(xs[i]), Y(v)]));
      for (let i = 0; i < pts.length - 1; i++) if (pts[i] && pts[i + 1]) seg(s, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], { color: col, w, dash: se.dash });
      const mode = se.labels || (hot ? "all" : "ends");
      pts.forEach((p, i) => {
        if (!p) return;
        dot(s, p[0], p[1], hot ? 0.11 : 0.08, { fill: se.hollow ? TH.white : col, line: se.hollow ? col : undefined, lw: 1.25 });
        if (mode === "all" || (mode === "ends" && (i === 0 || i === pts.length - 1))) T(s, { x: p[0] - 0.4, y: se.labelPos === "below" ? p[1] + 0.07 : p[1] - 0.26, w: 0.8, h: 0.18 }, fmtV(se.values[i], dg), { size, bold: hot, color: hot ? col : TH.sub, align: "center", valign: "middle", ls: 1.1 });
      });
      const last = pts[pts.length - 1];
      if (o.endLabels !== false && last && se.name) T(s, { x: last[0] + 0.16, y: last[1] - 0.22, w: endW - 0.12, h: 0.44 }, se.name, { size: 8.5, bold: true, color: col, valign: "middle", ls: 1.15 });
    });
    mark("lines");
    return { X: i => Xv(xs[i]), Xv, Y, plot };
  }

  /* 2時点の差  o = { items:[{ label, from, to, tone, bold, fill }], max, unit, fromLabel, toLabel, cols:[{ head, fmt:(item)=>文字 | { text, bold, tone } }], labelW, colW, title, sub } */
  function dumbbell(s, b, o) {
    const box = chartHead(s, b, o), items = o.items, n = items.length, size = o.size || 8.5, dg = o.digits == null ? 1 : o.digits;
    const max = o.max || niceMax(Math.max(...items.map(i => Math.max(i.from, i.to))) * 1.05);
    const C = o.cols || [], colW = o.colW || 0.78, colsW = C.length * colW;
    const labelW = o.labelW || Math.max(...items.map(i => textW(i.label, size + 0.5))) + 0.14;
    const headH = 0.32, x0 = box.x + labelW + 0.3, trackW = box.w - labelW - 0.3 - colsW - 0.42;
    const X = v => x0 + (trackW * v) / max;
    const top = box.y + headH, pitch = Math.min(o.maxPitch || 0.56, (box.h - headH - 0.24) / n);
    items.forEach((it, i) => { if (it.fill) rect(s, { x: box.x, y: top + pitch * i + 0.02, w: box.w, h: pitch - 0.04 }, { fill: tone(it.fill) }); });
    for (let t = 0; t <= 4; t++) { const v = (max * t) / 4; vrule(s, X(v), top, pitch * n, { color: t === 0 ? TH.rule : TH.grid }); T(s, { x: X(v) - 0.3, y: top + pitch * n + 0.04, w: 0.6, h: 0.16 }, fmtTick(v) + (o.unit || ""), { size: 7.5, color: TH.mute, align: "center", ls: 1.1 }); }
    legend(s, x0, box.y + 0.05, [{ label: o.fromLabel, color: TH.white, dot: true, lineColor: TH.gray2 }, { label: o.toLabel, color: tone(o.tone), dot: true }]);
    const colsX = box.x + box.w - colsW;
    C.forEach((c, ci) => { const cx = colsX + colW * ci; T(s, { x: cx, y: box.y, w: colW, h: headH - 0.07 }, c.head, { size: 8, bold: true, align: "center", valign: "bottom", ls: 1.15 }); hrule(s, cx + 0.05, top - 0.04, colW - 0.1, { color: TH.ink }); });
    items.forEach((it, i) => {
      const cy = top + pitch * i + pitch / 2, col = it.tone ? tone(it.tone) : tone(o.tone);
      T(s, { x: box.x + 0.05, y: cy - pitch / 2, w: labelW, h: pitch }, it.label, { size: size + 0.5, bold: !!it.bold, valign: "middle", ls: 1.2 });
      seg(s, X(it.from), cy, X(it.to), cy, { color: col, w: 2 });
      dot(s, X(it.from), cy, 0.13, { fill: TH.white, line: TH.gray2, lw: 1.5 });
      dot(s, X(it.to), cy, 0.15, { fill: col });
      T(s, { x: X(it.from) - 0.64, y: cy - 0.1, w: 0.52, h: 0.2 }, fmtV(it.from, dg), { size, color: TH.mute, align: "right", valign: "middle", ls: 1.1 });
      T(s, { x: X(it.to) + 0.13, y: cy - 0.1, w: 0.6, h: 0.2 }, fmtV(it.to, dg), { size: size + 0.5, bold: true, color: col, valign: "middle", ls: 1.1 });
      C.forEach((c, ci) => { const v = c.fmt(it), ob = typeof v === "object" ? v : { text: v }; T(s, { x: colsX + colW * ci, y: cy - 0.11, w: colW, h: 0.22 }, ob.text, { size: size + 0.5, bold: !!ob.bold, color: ob.tone ? tone(ob.tone) : TH.ink, align: "center", valign: "middle", ls: 1.1 }); });
      if (i < n - 1) hrule(s, box.x, top + pitch * (i + 1), box.w, { color: TH.hair, dash: "sysDot" });
    });
    mark("dumbbell");
    return { X, rowY: i => top + pitch * i + pitch / 2, pitch, top, box, colsX, labelW };
  }

  /* 100%積み上げ  o = { rows:[{ label, segs:[{ v, color }] }], legend:[{ label, color }], brackets:[{ row, from, to, label, tone, side:"top"|"bottom" }], barH, title, sub } */
  function stack100(s, b, o) {
    const box = chartHead(s, b, o), R = o.rows, n = R.length, size = o.size || 8.5, dg = o.digits == null ? 1 : o.digits;
    const labelW = o.labelW == null ? (R.some(r => r.label) ? Math.max(...R.map(r => textW(r.label || "", size))) + 0.12 : 0) : o.labelW;
    const legH = o.legend ? 0.28 : 0, br = o.brackets || [], brTop = br.some(x => x.side !== "bottom") ? 0.44 : 0, brBot = br.some(x => x.side === "bottom") ? 0.46 : 0.18;
    const pal = (o.palette || [TH.accent, TH.accent2, TH.gray3, TH.gray, TH.gray2]).map(c => tone(c));
    if (o.legend) legend(s, box.x + labelW, box.y, o.legend.map((l, i) => ({ label: l.label || l, color: l.color ? tone(l.color) : pal[i % pal.length] })), { gap: 0.16 });
    const x0 = box.x + labelW, w = box.w - labelW, top = box.y + legH + brTop;
    const pitch = Math.min(o.maxPitch || 0.75, (box.h - legH - brTop - brBot) / n), barH = Math.min(o.barH || 0.36, pitch * 0.72);
    const geo = [];
    R.forEach((r, i) => {
      const cy = top + pitch * i + barH / 2, tot = sum(r.segs.map(g => g.v));
      if (r.label) T(s, { x: box.x, y: cy - pitch / 2, w: labelW - 0.08, h: pitch }, r.label, { size, valign: "middle", ls: 1.2 });
      let acc = 0;
      const g = [];
      r.segs.forEach((sg, si) => {
        const sx = x0 + (w * acc) / tot, sw = (w * sg.v) / tot, col = sg.color ? tone(sg.color) : pal[si % pal.length];
        rect(s, { x: sx, y: cy - barH / 2, w: Math.max(sw - 0.015, 0.01), h: barH }, { fill: col });
        if (sw > 0.36) T(s, { x: sx, y: cy - barH / 2, w: sw, h: barH }, fmtV(sg.v, dg), { size, bold: true, color: isDark(col) ? TH.white : TH.ink, align: "center", valign: "middle", ls: 1.1 });
        else T(s, { x: sx - 0.25, y: cy + barH / 2 + 0.01, w: sw + 0.5, h: 0.16 }, fmtV(sg.v, dg), { size: 7.5, color: TH.sub, align: "center", ls: 1.1 });
        g.push({ x1: sx, x2: sx + sw });
        acc += sg.v;
      });
      geo.push({ cy, segs: g });
    });
    br.forEach(q => {
      const g = geo[q.row || 0], x1 = g.segs[q.from].x1 + 0.01, x2 = g.segs[q.to].x2 - 0.025, down = q.side === "bottom";
      const y = down ? g.cy + barH / 2 + 0.24 : g.cy - barH / 2 - 0.09;
      bracketH(s, x1, x2, y, { side: down ? "up" : "down", color: TH.ink, w: 1 });
      // ラベルは図の幅からはみ出さないように寄せる
      const lw2 = Math.min(textW(q.label, 9) + 0.1, w), mid = (x1 + x2) / 2, lx = Math.min(Math.max(mid - lw2 / 2, x0), x0 + w - lw2);
      T(s, { x: lx, y: down ? y + 0.03 : y - 0.27, w: lw2, h: 0.24 }, q.label, { size: 9, bold: true, align: "center", valign: "middle", color: q.tone ? tone(q.tone) : TH.ink, ls: 1.1 });
    });
    mark("stack100");
    return { geo, barH, x0, w, bottom: top + pitch * n };
  }

  /* 散布図  o = { points:[{ x, y, label, tone, r, dx, dy, bold }], xMin, xMax, yMin, yMax, xLabel, yLabel, xUnit, yUnit, xTicks, yTicks,
   *              hband:{ from, to, label }, refLines:[{ p1:[x,y], p2:[x,y], label, tone, dash, at }], groups:[{ cx, cy, rx, ry, label, fill }], title, sub } */
  function scatter(s, b, o) {
    const box = chartHead(s, b, o), size = o.size || 8.5;
    const yLabW = o.yLabel ? 0.24 : 0, axisW = 0.4, xLabH = o.xLabel ? 0.46 : 0.26;
    const plot = { x: box.x + yLabW + axisW, y: box.y + 0.1, w: box.w - yLabW - axisW - 0.18, h: box.h - 0.1 - xLabH };
    const xMin = o.xMin || 0, xMax = o.xMax, yMin = o.yMin || 0, yMax = o.yMax;
    const X = v => plot.x + (plot.w * (v - xMin)) / (xMax - xMin), Y = v => plot.y + plot.h * (1 - (v - yMin) / (yMax - yMin));
    if (o.hband) { rect(s, { x: plot.x, y: Y(o.hband.to), w: plot.w, h: Y(o.hband.from) - Y(o.hband.to) }, { fill: o.hband.fill ? tone(o.hband.fill) : TH.tint }); if (o.hband.label) T(s, { x: plot.x + 0.08, y: Y(o.hband.to) + 0.03, w: plot.w - 0.16, h: 0.2 }, o.hband.label, { size: 8, bold: true, color: TH.accent, align: o.hband.align || "right", ls: 1.1 }); ann(); }
    const nx = o.xTicks || 4, ny = o.yTicks || 4;
    for (let t = 0; t <= nx; t++) { const v = xMin + ((xMax - xMin) * t) / nx; vrule(s, X(v), plot.y, plot.h, { color: t === 0 ? TH.rule : TH.grid }); T(s, { x: X(v) - 0.35, y: plot.y + plot.h + 0.04, w: 0.7, h: 0.16 }, fmtTick(v) + (o.xUnit || ""), { size: 7.5, color: TH.mute, align: "center", ls: 1.1 }); }
    for (let t = 0; t <= ny; t++) { const v = yMin + ((yMax - yMin) * t) / ny; hrule(s, plot.x, Y(v), plot.w, { color: t === 0 ? TH.rule : TH.grid }); T(s, { x: plot.x - axisW, y: Y(v) - 0.09, w: axisW - 0.06, h: 0.18 }, fmtTick(v) + (o.yUnit || ""), { size: 7.5, color: TH.mute, align: "right", valign: "middle", ls: 1.1 }); }
    if (o.xLabel) T(s, { x: plot.x, y: plot.y + plot.h + 0.23, w: plot.w, h: 0.2 }, o.xLabel, { size: 8, bold: true, color: TH.sub, align: "center", ls: 1.1 });
    if (o.yLabel) vlabel(s, { x: box.x, y: plot.y, w: yLabW, h: plot.h }, o.yLabel, { fill: null, color: TH.sub, size: 8 });
    (o.groups || []).forEach(g => { oval(s, { x: X(g.cx - g.rx), y: Y(g.cy + g.ry), w: X(g.cx + g.rx) - X(g.cx - g.rx), h: Y(g.cy - g.ry) - Y(g.cy + g.ry) }, { fill: g.fill ? tone(g.fill) : TH.tint, alpha: g.alpha == null ? 35 : g.alpha, rotate: g.rotate }); if (g.label) T(s, { x: X(g.lx != null ? g.lx : g.cx) - 0.9, y: Y(g.ly != null ? g.ly : g.cy + g.ry) - 0.24, w: 1.8, h: 0.22 }, g.label, { size: 8, bold: true, align: "center", color: TH.sub, ls: 1.1 }); ann(); });
    (o.refLines || []).forEach(l => {
      seg(s, X(l.p1[0]), Y(l.p1[1]), X(l.p2[0]), Y(l.p2[1]), { color: l.tone ? tone(l.tone) : TH.gray2, w: 1, dash: l.dash === false ? undefined : "dash" });
      if (l.label) { const at = l.at || l.p2; T(s, { x: X(at[0]) + (l.dx == null ? -1.0 : l.dx), y: Y(at[1]) + (l.dy == null ? -0.22 : l.dy), w: 1.0, h: 0.2 }, l.label, { size: 8, bold: true, color: l.tone ? tone(l.tone) : TH.sub, align: l.align || "right", ls: 1.1 }); }
      ann();
    });
    (o.points || []).forEach(p => {
      const col = p.tone ? tone(p.tone) : TH.gray2, r = p.r || 0.17;
      dot(s, X(p.x), Y(p.y), r, { fill: col, line: TH.white, lw: 0.75 });
      if (p.label) T(s, { x: X(p.x) + (p.dx == null ? r / 2 + 0.04 : p.dx), y: Y(p.y) + (p.dy == null ? -0.1 : p.dy), w: p.lw || 1.3, h: 0.2 }, p.label, { size, bold: p.bold !== false && !!p.tone, color: p.tone ? col : TH.sub, valign: "middle", ls: 1.1, align: p.align || "left" });
    });
    mark("scatter");
    return { X, Y, plot };
  }

  Object.assign(D, { hbars, bars, vbars, lines, dumbbell, stack100, scatter, deltaV, deltaH, chartHead });
};
