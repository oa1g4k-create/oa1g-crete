/*
 * consul.js — 調査報告・戦略提案型スライドの描画エンジン（13.333 × 7.5in・ネイティブ図形）
 *
 * 使い方:
 *   const { createDeck } = require(SKILL + "/assets/consul.js");
 *   const D = createDeck({ title: "…", theme: "navy" });
 *   const s = D.page({ tracker: "（1）検索行動の変化", title: "体言止めのタイトル", lead: "結論を2〜3行で書きます。", source: "…" });
 *   const b = D.body(s);                 // 本文に使える箱 { x, y, w, h }
 *   D.labelRows(s, b, { … });  D.hbars(s, b, { … });
 *   await D.save("out.pptx");
 *
 * 方針:
 *   - チャートも表も画像に焼かず、図形と文字で描く（PowerPoint・Google スライドで直せる。注釈を重ねられる）
 *   - 行送りは pt の固定値で出す（フォントが替わっても高さの見積もりが崩れにくい）
 *   - 文字の箱は余白 0。箱の内側の余白は座標で取る
 *   - 線を消すときは line を書かないか NL()。{ none: true } は黒枠になる
 */
"use strict";
const fs = require("fs");
const path = require("path");
// 初回に Skill のフォルダで npm install を実行しておく
const pptxgen = require("pptxgenjs");

const W = 13.333, H = 7.5;
const NL = () => ({ type: "none" });

const BASE = {
  ink: "1A1A1A", sub: "404040", mute: "6E6E6E", faint: "A6A6A6",
  rule: "7F7F7F", hair: "C4C4C4", grid: "E2E2E2",
  panel: "F0F0F0", panel2: "DEDEDE", white: "FFFFFF", black: "111111",
  gray: "B0B0B0", gray2: "8A8A8A", gray3: "D2D2D2",
  hot: "C8102E", hotTint: "FBE3E6", pos: "2E7D32", warn: "B7791F", warnTint: "FFF1CC",
};
const THEMES = {
  navy: { accent: "0E3A6B", accent2: "2E75B6", accent3: "9DBFE3", tint: "DCE8F5", tint2: "C2D7EE", em: "1A5FB4", title: "111111", band: "111111", band2: "8A8A8A" },
  purple: { accent: "5B0FB5", accent2: "A100FF", accent3: "D6B3F5", tint: "EFE1FF", tint2: "E0C6FB", em: "9B00F5", title: "111111", band: "111111", band2: "8A8A8A" },
  brown: { accent: "6B2A0A", accent2: "D04A02", accent3: "F8B48C", tint: "FBDDCB", tint2: "FFD89A", em: "D04A02", title: "111111", band: "111111", band2: "5A5A5A" },
  givery: { accent: "C60000", accent2: "7F7F7F", accent3: "E9A3A3", tint: "FBEAEA", tint2: "F3CACA", em: "C60000", title: "111111", band: "111111", band2: "8A8A8A", hot: "8E0000" },
  deca: { accent: "1D2088", accent2: "4A4DB0", accent3: "B9BCE0", tint: "E6E8F6", tint2: "CDD0EC", em: "E4007F", title: "1D2088", band: "1D2088", band2: "8A8A8A", hot: "E4007F" },
};
const FS = { title: 21, lead: 13, tracker: 10.5, band: 11, head: 10.5, body: 10, small: 9, tiny: 8, note: 7.5 };

// ---------- 文字幅の見積もり（em） ----------
function emOf(ch) {
  const c = ch.codePointAt(0);
  if (c === 0x20) return 0.28;
  if (c < 0x7f) {
    if (c >= 0x30 && c <= 0x39) return 0.56;
    if ("ilI.,:;'|!".includes(ch)) return 0.28;
    if ("()[]/-".includes(ch)) return 0.36;
    if ("mwMW%@".includes(ch)) return 0.88;
    if (c >= 0x41 && c <= 0x5a) return 0.66;
    return 0.56;
  }
  if (c >= 0xff61 && c <= 0xff9f) return 0.5;
  if (c === 0x2013 || c === 0x2212 || c === 0xb1 || c === 0xd7) return 0.58;
  return 1.0;
}
const plain = str => String(str == null ? "" : str).replace(/\*\*|==|\^\^|~~|!!/g, "");
// 文体検査用の素の文字列（出典番号などの上付きは落とす）
const bare = str => String(str == null ? "" : str).replace(/\^\^[^^]+\^\^/g, "").replace(/\*\*|==|~~|!!/g, "");
function emWidth(str) { let w = 0; for (const ch of plain(str)) w += emOf(ch); return w; }
function textW(str, size) { return (Math.max(...String(plain(str)).split("\n").map(l => emWidth(l))) * size) / 72; }
function linesOf(str, size, widthIn) {
  const per = Math.max(1, (widthIn * 72) / size);
  let n = 0;
  for (const para of String(str == null ? "" : str).split("\n")) n += Math.max(1, Math.ceil((emWidth(para) * 1.03) / per));
  return n;
}
function niceMax(v) {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const m = v / p;
  const steps = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
  return steps.find(x => x >= m - 1e-9) * p;
}
function imgSize(file) {
  const b = fs.readFileSync(file);
  if (b[0] === 0x89 && b[1] === 0x50) return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
  if (b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i < b.length) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1];
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7) };
      i += 2 + b.readUInt16BE(i + 2);
    }
  }
  throw new Error("画像の大きさを読めません（PNG か JPEG にする）: " + file);
}
const sum = a => a.reduce((p, c) => p + c, 0);
const rad = d => (d * Math.PI) / 180;

function createDeck(opts = {}) {
  const pres = new pptxgen();
  pres.defineLayout({ name: "WIDE", width: W, height: H });
  pres.layout = "WIDE";
  pres.title = opts.title || "";
  pres.author = opts.author || "";
  const TH = Object.assign({}, BASE, THEMES[opts.theme || "navy"], opts.colors || {});
  const FONT = opts.font || "Noto Sans JP";
  const MX = opts.marginX || 0.45, CW = W - MX * 2;
  const ASSET_DIRS = [].concat(opts.assetDirs || [], [path.join(__dirname)]);
  const ledger = { title: opts.title || "", theme: opts.theme || "navy", pages: [], warnings: [] };
  let cur = null, pageNo = 0;
  const warn = m => { ledger.warnings.push((cur ? "p" + cur.no + " " : "") + m); if (!opts.quiet) console.warn("[warn] " + (cur ? "p" + cur.no + " " : "") + m); };
  const mark = (type, n = 0) => { if (cur) { cur.exhibits.push(type); cur.annotations += n; } };
  const ann = (n = 1) => { if (cur) cur.annotations += n; };
  const tone = (t, dflt) => (t == null ? dflt || TH.accent : TH[t] || t);
  // 文体検査（check_deck.py）のために、スライドに置いた文字を ledger の texts に記録する。
  // role は描画中の部品の種類。"chrome"（タイトル・リード文・注記など、別に記録済みのもの）は記録しない
  let role = null;
  const withRole = (r, fn) => { const prev = role; role = r; try { return fn(); } finally { role = prev; } };
  // 基本の図形と文字にも、色の名前（"accent"・"hot" など）を渡せるようにする。16進の色はそのまま通る
  const col = c => (typeof c === "string" && Object.prototype.hasOwnProperty.call(TH, c) ? TH[c] : c);

  function asset(file) {
    if (path.isAbsolute(file)) return file;
    for (const d of ASSET_DIRS) { const p = path.join(d, file); if (fs.existsSync(p)) return p; }
    throw new Error("素材が見つかりません: " + file);
  }

  // ================= 基本図形 =================
  function rect(s, b, o = {}) {
    const q = { x: b.x, y: b.y, w: Math.max(b.w, 0.001), h: Math.max(b.h, 0.001) };
    if (o.fill) q.fill = { color: col(o.fill), transparency: o.alpha || 0 };
    q.line = o.line ? { color: col(o.line), width: o.lw || 0.75, dashType: o.dash || "solid" } : NL();
    if (o.radius) q.rectRadius = Math.min(o.radius, Math.min(q.w, q.h) / 2);
    s.addShape(o.radius ? pres.shapes.ROUNDED_RECTANGLE : pres.shapes.RECTANGLE, q);
  }
  function oval(s, b, o = {}) {
    const q = { x: b.x, y: b.y, w: b.w, h: b.h };
    if (o.fill) q.fill = { color: col(o.fill), transparency: o.alpha || 0 };
    q.line = o.line ? { color: col(o.line), width: o.lw || 0.75, dashType: o.dash || "solid" } : NL();
    if (o.rotate) q.rotate = o.rotate;
    s.addShape(pres.shapes.OVAL, q);
  }
  function dot(s, x, y, d, o = {}) { oval(s, { x: x - d / 2, y: y - d / 2, w: d, h: d }, o); }
  function seg(s, x1, y1, x2, y2, o = {}) {
    const line = { color: col(o.color) || TH.rule, width: o.w || 0.75 };
    if (o.dash) line.dashType = o.dash === true ? "dash" : o.dash;
    if (o.head) line.endArrowType = o.head === true ? "triangle" : o.head;
    if (o.tail) line.beginArrowType = o.tail === true ? "triangle" : o.tail;
    s.addShape(pres.shapes.LINE, { x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1), line, flipH: x2 < x1, flipV: y2 < y1 });
  }
  // 折れ線の矢印。mode: "hv"（横→縦）/ "vh"（縦→横）/ "hvh"（横→縦→横。mid は折れる位置の割合、midX は座標）/ "vhv"
  function elbow(s, x1, y1, x2, y2, o = {}) {
    const m = o.mode || "hvh", t = o.mid == null ? 0.5 : o.mid, q = { color: o.color, w: o.w, dash: o.dash };
    const last = Object.assign({}, q, { head: o.head });
    if (m === "hv") { seg(s, x1, y1, x2, y1, q); seg(s, x2, y1, x2, y2, last); }
    else if (m === "vh") { seg(s, x1, y1, x1, y2, q); seg(s, x1, y2, x2, y2, last); }
    else if (m === "hvh") { const xm = o.midX != null ? o.midX : x1 + (x2 - x1) * t; seg(s, x1, y1, xm, y1, q); if (Math.abs(y2 - y1) > 0.002) seg(s, xm, y1, xm, y2, q); seg(s, xm, y2, x2, y2, last); }
    else { const ym = o.midY != null ? o.midY : y1 + (y2 - y1) * t; seg(s, x1, y1, x1, ym, q); if (Math.abs(x2 - x1) > 0.002) seg(s, x1, ym, x2, ym, q); seg(s, x2, ym, x2, y2, last); }
  }
  function poly(s, pts, o = {}) {
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    const x = Math.min(...xs), y = Math.min(...ys), w = Math.max(Math.max(...xs) - x, 0.001), h = Math.max(Math.max(...ys) - y, 0.001);
    const points = pts.map((p, i) => (i === 0 ? { x: p[0] - x, y: p[1] - y, moveTo: true } : { x: p[0] - x, y: p[1] - y }));
    if (o.close !== false) points.push({ close: true });
    const q = { x, y, w, h, points };
    if (o.fill) q.fill = { color: col(o.fill), transparency: o.alpha || 0 };
    q.line = o.line ? { color: col(o.line), width: o.lw || 0.75, dashType: o.dash || "solid" } : NL();
    s.addShape(pres.shapes.CUSTOM_GEOMETRY, q);
  }
  // 太い矢印（頭の長さを自分で決められる）。dir: right / down / left / up
  function blockArrow(s, b, dir = "right", o = {}) {
    const t = o.shaft == null ? 0.56 : o.shaft;
    const { x, y, w, h } = b;
    let pts;
    if (dir === "right" || dir === "left") {
      const hl = o.headLen == null ? Math.min(w * 0.45, h * 0.6) : o.headLen, a = y + (h * (1 - t)) / 2, c = y + (h * (1 + t)) / 2;
      pts = [[x, a], [x + w - hl, a], [x + w - hl, y], [x + w, y + h / 2], [x + w - hl, y + h], [x + w - hl, c], [x, c]];
      if (dir === "left") pts = pts.map(p => [2 * x + w - p[0], p[1]]);
    } else {
      const hl = o.headLen == null ? Math.min(h * 0.45, w * 0.6) : o.headLen, a = x + (w * (1 - t)) / 2, c = x + (w * (1 + t)) / 2;
      pts = [[a, y], [c, y], [c, y + h - hl], [x + w, y + h - hl], [x + w / 2, y + h], [x, y + h - hl], [a, y + h - hl]];
      if (dir === "up") pts = pts.map(p => [p[0], 2 * y + h - p[1]]);
    }
    poly(s, pts, { fill: o.fill || TH.gray3, line: o.line, lw: o.lw });
  }
  // 区画と区画の間に置く三角（右向き・下向き）。「だから」「次に」を示す
  function flowR(s, b, o = {}) { poly(s, [[b.x, b.y], [b.x + b.w, b.y + b.h / 2], [b.x, b.y + b.h]], { fill: o.fill || TH.gray3 }); }
  function flowD(s, b, o = {}) { poly(s, [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w / 2, b.y + b.h]], { fill: o.fill || TH.gray3 }); }
  // 工程の矢羽根（first は左が平ら）
  function chevron(s, b, text, o = {}) {
    const d = o.depth == null ? Math.min(b.h * 0.42, 0.2) : o.depth, { x, y, w, h } = b;
    const pts = o.first ? [[x, y], [x + w - d, y], [x + w, y + h / 2], [x + w - d, y + h], [x, y + h]] : [[x, y], [x + w - d, y], [x + w, y + h / 2], [x + w - d, y + h], [x, y + h], [x + d, y + h / 2]];
    poly(s, pts, { fill: o.fill || TH.band, line: o.line });
    if (text != null) T(s, { x: x + (o.first ? 0.06 : d + 0.02), y, w: w - d - (o.first ? 0.08 : d + 0.02), h }, text, { size: o.size || FS.small, bold: o.bold !== false, color: o.color || TH.white, align: "center", valign: "middle", ls: 1.2 });
  }
  // 下向きの五角形（縦に並べる手順）
  function pentaD(s, b, o = {}) {
    const d = o.depth == null ? Math.min(b.h * 0.2, 0.16) : o.depth, { x, y, w, h } = b;
    poly(s, [[x, y], [x + w, y], [x + w, y + h - d], [x + w / 2, y + h], [x, y + h - d]], { fill: o.fill || TH.tint, line: o.line, lw: o.lw });
  }
  // 円弧の帯（0度＝真上・時計回り）。head を付けると終点が矢じりになる
  function arcBand(s, cx, cy, rO, rI, a1, a2, o = {}) {
    const dir = Math.sign(a2 - a1) || 1, n = Math.max(6, Math.ceil(Math.abs(a2 - a1) / 5));
    const arc = (r, f, t) => { const out = []; for (let i = 0; i <= n; i++) { const a = rad(f + ((t - f) * i) / n); out.push([cx + r * Math.sin(a), cy - r * Math.cos(a)]); } return out; };
    let pts;
    if (o.head) {
      const hd = o.headDeg || 16, t = rO - rI, ab = a2 - dir * hd, P = (r, a) => [cx + r * Math.sin(rad(a)), cy - r * Math.cos(rad(a))];
      pts = [...arc(rO, a1, ab), P(rO + t * 0.5, ab), P((rO + rI) / 2, a2), P(rI - t * 0.5, ab), ...arc(rI, ab, a1)];
    } else pts = [...arc(rO, a1, a2), ...arc(rI, a2, a1)];
    poly(s, pts, { fill: o.fill || TH.accent2, line: o.line, lw: o.lw, alpha: o.alpha });
  }
  // 縦のかっこ（] の形）。x は縦線の位置、開く向きは side
  function bracketV(s, x, y1, y2, o = {}) {
    const t = o.tick == null ? 0.07 : o.tick, d = o.side === "right" ? t : -t, q = { color: o.color || TH.sub, w: o.w || 0.75 };
    seg(s, x + d, y1, x, y1, q); seg(s, x, y1, x, y2, q); seg(s, x, y2, x + d, y2, q);
    ann();
  }
  function bracketH(s, x1, x2, y, o = {}) {
    const t = o.tick == null ? 0.07 : o.tick, d = o.side === "down" ? t : -t, q = { color: o.color || TH.sub, w: o.w || 0.75 };
    seg(s, x1, y + d, x1, y, q); seg(s, x1, y, x2, y, q); seg(s, x2, y, x2, y + d, q);
    ann();
  }

  // ================= 文字 =================
  const IND = 9; // 箇条書きの字下げ（pt）
  function parseParas(content) {
    const arr = Array.isArray(content) ? content : String(content == null ? "" : content).split("\n");
    return arr.map(p => {
      if (p && typeof p === "object") return Object.assign({ lvl: 0, kind: "p" }, p);
      let m;
      if ((m = /^-- (.*)$/.exec(p))) return { text: m[1], lvl: 2, kind: "dash" };
      if ((m = /^- (.*)$/.exec(p))) return { text: m[1], lvl: 1, kind: "dot" };
      if ((m = /^# (.*)$/.exec(p))) return { text: m[1], lvl: 0, kind: "h" };
      if ((m = /^> (.*)$/.exec(p))) return { text: m[1], lvl: 0, kind: "lead" };
      return { text: p, lvl: 0, kind: "p" };
    });
  }
  // 文中の印: **太字**  ==強調色の太字==  !!赤の太字!!  ^^上付き^^  ~~薄い字~~
  function inlineRuns(text, base) {
    const out = [], re = /(\*\*[^*]+\*\*|==[^=]+==|!![^!]+!!|\^\^[^^]+\^\^|~~[^~]+~~)/g;
    let last = 0, m;
    const push = (t, extra) => out.push({ text: t, options: Object.assign({}, base, extra) });
    while ((m = re.exec(text))) {
      if (m.index > last) push(text.slice(last, m.index));
      const tok = m[0], body = tok.slice(2, -2);
      if (tok[0] === "*") push(body, { bold: true });
      else if (tok[0] === "=") push(body, { bold: true, color: base._em || TH.em });
      else if (tok[0] === "!") push(body, { bold: true, color: TH.hot });
      else if (tok[0] === "^") push(body, { superscript: true });
      else push(body, { color: TH.mute });
      last = m.index + tok.length;
    }
    if (last < text.length) push(text.slice(last));
    if (!out.length) push("");
    out.forEach(r => delete r.options._em);
    return out;
  }
  const gapOf = (p, i, size, o) => (i === 0 ? 0 : p.gap != null ? p.gap : p.kind === "h" || p.kind === "lead" ? size * 0.5 : o.gap != null ? o.gap : size * 0.22);
  // 段落の高さの見積もり（in）
  function estH(content, size, widthIn, o = {}) {
    const ls = o.ls || 1.32;
    let pt = 0;
    parseParas(content).forEach((p, i) => {
      const ps = p.size || size, ind = (p.lvl === 1 ? IND : p.lvl === 2 ? IND * 2 : 0) / 72;
      pt += linesOf(p.text, ps, Math.max(widthIn - ind, 0.1)) * (ps * ls) + gapOf(p, i, ps, o);
    });
    return pt / 72;
  }
  // 箱に入る最大の文字サイズ
  function fitSize(content, b, max, min = 7, o = {}) {
    let sz = max;
    while (sz > min && estH(content, sz, b.w, o) > b.h) sz -= 0.5;
    return sz;
  }
  function T(s, b, content, o = {}) {
    const size = o.size || FS.body, ls = o.ls || 1.32;
    const ps = parseParas(content), runs = [];
    if (cur && cur.texts && role !== "chrome") ps.forEach((p, i) => {
      const t = bare(p.text).trim();
      if (!t) return;
      const rec = { r: role || "body", k: p.kind, t };
      if (/^\*\*[^*]{1,24}。\*\*\s*\S/.test(String(p.text))) rec.bl = 1; // 「太字の短句。説明」の行
      if (p.kind === "p" && ps[i + 1] && ps[i + 1].kind === "p") rec.nl = 1; // 同じ箱の中で次の行へ続く（ラベルの改行など）
      cur.texts.push(rec);
    });
    ps.forEach((p, i) => {
      const psz = p.size || size;
      const base = { fontSize: psz, fontFace: FONT, color: col(p.color) || (p.kind === "lead" ? TH.em : col(o.color) || TH.ink), _em: o.em };
      if (p.bold != null ? p.bold : p.kind === "h" || p.kind === "lead" || o.bold) base.bold = true;
      if (p.underline || (p.kind === "h" && o.hUnderline)) base.underline = { style: "sng" };
      const rs = inlineRuns(String(p.text == null ? "" : p.text), base);
      const f = rs[0].options;
      if (p.kind === "dot") f.bullet = { characterCode: "2022", indent: IND };
      if (p.kind === "dash") { f.bullet = { characterCode: "2013", indent: IND }; f.indentLevel = 1; }
      const gap = gapOf(p, i, psz, o);
      if (gap) f.paraSpaceBefore = gap;
      if (psz !== size) f.lineSpacing = psz * ls;
      if (p.align) f.align = p.align;
      if (i < ps.length - 1) rs[rs.length - 1].options.breakLine = true;
      runs.push(...rs);
    });
    const q = { x: b.x, y: b.y, w: Math.max(b.w, 0.05), h: Math.max(b.h, 0.05), margin: 0, valign: o.valign || "top", align: o.align || "left", lineSpacing: size * ls, fontFace: FONT, fontSize: size, color: col(o.color) || TH.ink, fit: "none", wrap: o.wrap !== false };
    if (o.rotate) q.rotate = o.rotate;
    if (o.shape || o.fill || o.line) {
      q.shape = o.shape || (o.radius ? pres.shapes.ROUNDED_RECTANGLE : pres.shapes.RECTANGLE);
      if (o.fill) q.fill = { color: col(o.fill), transparency: o.alpha || 0 };
      q.line = o.line ? { color: col(o.line), width: o.lw || 0.75, dashType: o.dash || "solid" } : NL();
      if (o.radius) q.rectRadius = Math.min(o.radius, Math.min(q.w, q.h) / 2);
      if (o.inset) q.margin = [o.inset * 72, o.inset * 72, 0, 0];
    }
    s.addText(runs, q);
    return { h: estH(content, size, b.w, o) };
  }
  // 図形の中央に文字を置く箱。文字が入らなければ小さくする
  function box(s, b, text, o = {}) {
    const inset = o.inset == null ? 0.06 : o.inset;
    const size = o.fit === false ? o.size || FS.small : fitSize(text, { w: b.w - inset * 2, h: b.h - 0.04 }, o.size || FS.small, 6.5, { ls: o.ls || 1.25 });
    return T(s, b, text, Object.assign({ align: "center", valign: "middle", fill: TH.tint, ls: 1.25, bold: true }, o, { size, inset }));
  }
  function chip(s, x, y, text, o = {}) {
    const size = o.size || 8, h = o.h || (size * 1.75) / 72, w = o.w || textW(text, size) + (o.padX == null ? 0.09 : o.padX) * 2;
    T(s, { x, y, w, h }, text, { size, bold: o.bold !== false, color: o.color || TH.white, fill: o.fill || TH.accent, line: o.line, lw: o.lw, radius: o.round ? h / 2 : 0, align: "center", valign: "middle", ls: 1.1 });
    return { w, h };
  }
  function badge(s, x, y, d, label, o = {}) {
    T(s, { x, y, w: d, h: d }, String(label), { size: o.size || Math.max(6.5, d * 72 * 0.5), bold: true, color: o.color || TH.white, fill: o.fill || TH.accent, line: o.line, shape: pres.shapes.OVAL, align: "center", valign: "middle", ls: 1.0 });
  }
  function hrule(s, x, y, w, o = {}) { seg(s, x, y, x + w, y, o); }
  function vrule(s, x, y, h, o = {}) { seg(s, x, y, x, y + h, o); }

  // 縦書きのラベル（1文字ずつ積む。英数字は3文字まで横に並べる）
  function vlines(text) {
    const map = { "ー": "｜", "（": "︵", "）": "︶", "(": "︵", ")": "︶", "「": "﹁", "」": "﹂", "〜": "∣", "―": "｜", "-": "｜" };
    const out = [];
    let buf = "";
    const flush = () => { if (!buf) return; if (buf.length <= 3) out.push(buf); else for (const c of buf) out.push(c); buf = ""; };
    for (const ch of String(text)) {
      if (ch === "\n") { flush(); continue; }
      if (/[A-Za-z0-9&.%]/.test(ch)) { buf += ch; continue; }
      flush();
      out.push(map[ch] || ch);
    }
    flush();
    return out;
  }
  function vlabel(s, b, text, o = {}) {
    const ls = vlines(text);
    let size = o.size || FS.small;
    while (size > 6 && (ls.length * size * 1.14) / 72 > b.h - 0.06) size -= 0.5;
    if ((ls.length * size * 1.14) / 72 > b.h) warn("縦書きのラベルが収まりません: " + text);
    T(s, b, ls, { size, bold: o.bold !== false, color: o.color || TH.white, fill: o.fill === undefined ? TH.band : o.fill, line: o.line, radius: o.radius, align: "center", valign: "middle", ls: 1.14, gap: 0 });
  }

  function img(s, b, file, o = {}) {
    const f = asset(file), sz = imgSize(f), ar = sz.w / sz.h;
    let w = b.w, h = b.w / ar;
    if (h > b.h) { h = b.h; w = b.h * ar; }
    const x = o.align === "left" ? b.x : o.align === "right" ? b.x + b.w - w : b.x + (b.w - w) / 2;
    const y = o.valign === "top" ? b.y : o.valign === "bottom" ? b.y + b.h - h : b.y + (b.h - h) / 2;
    s.addImage({ path: f, x, y, w, h });
    if (o.frame) rect(s, { x, y, w, h }, { line: o.frame === true ? TH.hair : o.frame, lw: 0.75 });
    if (cur) cur.images++;
    return { x, y, w, h };
  }
  // ロゴを面積をそろえて横に並べる
  function logoRow(s, b, files, o = {}) {
    const n = files.length, gap = o.gap == null ? 0.14 : o.gap, cell = (b.w - gap * (n - 1)) / n;
    files.forEach((f, i) => {
      const sz = imgSize(asset(f)), ar = sz.w / sz.h, area = o.area || 0.1;
      let w = Math.sqrt(area * ar), h = w / ar;
      if (w > cell) { w = cell; h = w / ar; }
      if (h > b.h) { h = b.h; w = h * ar; }
      const cx = o.align === "left" ? b.x + i * (cell + gap) : b.x + i * (cell + gap) + (cell - w) / 2;
      img(s, { x: cx, y: b.y + (b.h - h) / 2, w, h }, f);
    });
  }
  // 画面の画像＋キャプション＋番号。markers: [{ x:0〜1, y:0〜1, n }]
  function shot(s, b, file, o = {}) {
    const capH = o.caption ? estH(o.caption, o.capSize || FS.tiny, b.w) + 0.05 : 0;
    const r = img(s, { x: b.x, y: b.y, w: b.w, h: b.h - capH }, file, { frame: o.frame !== false, valign: "top", align: o.align || "center" });
    (o.markers || []).forEach(m => { badge(s, r.x + r.w * m.x - 0.11, r.y + r.h * m.y - 0.11, 0.22, m.n, { fill: m.fill || TH.hot }); ann(); });
    if (o.caption) T(s, { x: b.x, y: r.y + r.h + 0.05, w: b.w, h: capH }, o.caption, { size: o.capSize || FS.tiny, color: TH.sub });
    return r;
  }

  // ================= レイアウト =================
  function cols(b, ratios, gap = 0.25) {
    const tot = sum(ratios), avail = b.w - gap * (ratios.length - 1);
    let x = b.x;
    return ratios.map(r => { const w = (avail * r) / tot, q = { x, y: b.y, w, h: b.h }; x += w + gap; return q; });
  }
  function rows(b, ratios, gap = 0.15) {
    const tot = sum(ratios), avail = b.h - gap * (ratios.length - 1);
    let y = b.y;
    return ratios.map(r => { const h = (avail * r) / tot, q = { x: b.x, y, w: b.w, h }; y += h + gap; return q; });
  }
  const inset = (b, l, t = l, r = l, bt = t) => ({ x: b.x + l, y: b.y + t, w: b.w - l - r, h: b.h - t - bt });
  const cutTop = (b, h, gap = 0) => [{ x: b.x, y: b.y, w: b.w, h }, { x: b.x, y: b.y + h + gap, w: b.w, h: b.h - h - gap }];
  const cutBottom = (b, h, gap = 0) => [{ x: b.x, y: b.y, w: b.w, h: b.h - h - gap }, { x: b.x, y: b.y + b.h - h, w: b.w, h }];
  const cutLeft = (b, w, gap = 0) => [{ x: b.x, y: b.y, w, h: b.h }, { x: b.x + w + gap, y: b.y, w: b.w - w - gap, h: b.h }];
  const cutRight = (b, w, gap = 0) => [{ x: b.x, y: b.y, w: b.w - w - gap, h: b.h }, { x: b.x + b.w - w, y: b.y, w, h: b.h }];

  // 帯の見出し。level 1＝黒、2＝灰、"accent"＝強調色、"tint"＝薄い色。戻り値は帯の下の箱
  function band(s, b, text, o = {}) {
    const lv = o.level || 1, size = o.size || (lv === 1 ? FS.band : FS.head);
    const fill = o.fill || (lv === 1 ? TH.band : lv === 2 ? TH.band2 : lv === "accent" ? TH.accent : lv === "tint" ? TH.tint : TH.band);
    const h = o.h || Math.max(0.27, (linesOf(text, size, b.w - 0.2) * size * 1.25) / 72 + 0.09);
    withRole("band", () => T(s, { x: b.x, y: b.y, w: b.w, h }, text, { size, bold: true, color: o.color || (lv === "tint" ? TH.ink : TH.white), fill, align: o.align || "center", valign: "middle", ls: 1.25, inset: 0.08, radius: o.radius }));
    if (cur) cur.zones++;
    const g = o.gap == null ? 0.08 : o.gap;
    return { x: b.x, y: b.y + h + g, w: b.w, h: b.h - h - g };
  }
  // 区画の見出し（太字＋下線）。戻り値は見出しの下の箱
  function head(s, b, text, o = {}) {
    const size = o.size || FS.head;
    const n = linesOf(text, size, b.w - (o.badge ? 0.3 : 0));
    const th = (n * size * 1.25) / 72;
    const subH = o.sub ? (linesOf(o.sub, FS.tiny, b.w) * FS.tiny * 1.25) / 72 : 0;
    let tx = b.x;
    if (o.badge) { badge(s, b.x, b.y + (th - 0.22) / 2, 0.22, o.badge, { fill: o.badgeFill || TH.accent }); tx += 0.3; }
    T(s, { x: tx, y: b.y, w: b.w - (tx - b.x), h: th }, text, { size, bold: o.bold !== false, color: o.color || TH.ink, align: o.align || "left", ls: 1.25, valign: "middle" });
    if (o.sub) T(s, { x: b.x, y: b.y + th, w: b.w, h: subH }, o.sub, { size: FS.tiny, color: TH.mute, ls: 1.25, align: o.align || "left" });
    const ry = b.y + th + subH + 0.04;
    if (o.rule !== false) hrule(s, b.x, ry, b.w, { color: o.ruleColor || TH.ink, w: o.ruleW || 0.75 });
    const used = th + subH + 0.04 + (o.gap == null ? 0.09 : o.gap);
    if (cur) cur.zones++;
    return { x: b.x, y: b.y + used, w: b.w, h: b.h - used };
  }
  // 灰色のパネル（読み取れる点・示唆・声）
  function panel(s, b, o = {}) {
    rect(s, b, { fill: o.fill || TH.panel, line: o.line, radius: o.radius });
    const pad = o.pad == null ? 0.13 : o.pad;
    let inner = inset(b, pad, pad);
    if (o.tag) { const c = chip(s, inner.x, inner.y, o.tag, { fill: o.tagFill || TH.gray2, size: 7.5 }); if (!o.title) inner = { x: inner.x, y: inner.y + c.h + 0.06, w: inner.w, h: inner.h - c.h - 0.06 }; else inner = { x: inner.x + c.w + 0.1, y: inner.y, w: inner.w - c.w - 0.1, h: inner.h }; }
    if (o.title) {
      const size = o.titleSize || FS.head, th = (linesOf(o.title, size, inner.w) * size * 1.25) / 72;
      T(s, { x: inner.x, y: inner.y, w: inner.w, h: th }, o.title, { size, bold: true, color: o.titleColor || TH.ink, ls: 1.25 });
      const x0 = b.x + pad, w0 = b.w - pad * 2;
      if (o.rule !== false) hrule(s, x0, inner.y + th + 0.04, w0, { color: TH.rule });
      inner = { x: x0, y: inner.y + th + 0.13, w: w0, h: inner.h - th - 0.13 };
    }
    if (o.body) T(s, inner, o.body, { size: o.size || FS.small, gap: o.gap == null ? (o.size || FS.small) * 0.45 : o.gap, color: o.color, em: o.em, valign: o.valign });
    if (cur) cur.zones++;
    return inner;
  }
  // 下端の「示唆」の帯
  function sowhat(s, b, text, o = {}) {
    const lw = o.labelW || 0.9;
    rect(s, b, { fill: o.fill || TH.tint });
    withRole("chrome", () => T(s, { x: b.x, y: b.y, w: lw, h: b.h }, o.label || "示唆", { size: FS.small, bold: true, color: TH.white, fill: o.labelFill || TH.accent, align: "center", valign: "middle", ls: 1.2 }));
    const tb = { x: b.x + lw + 0.14, y: b.y + 0.03, w: b.w - lw - 0.28, h: b.h - 0.06 };
    withRole("sowhat", () => T(s, tb, text, { size: fitSize(text, tb, o.size || FS.body, 8), valign: "middle", bold: o.bold !== false, color: TH.ink }));
    ann();
  }
  // 注釈の箱＋引き出し線。to: [x, y]（指す先）
  function callout(s, b, text, o = {}) {
    const size = o.size || FS.tiny;
    if (o.to) {
      const cx = b.x + b.w / 2, cy = b.y + b.h / 2, [tx, ty] = o.to;
      let sx = cx, sy = cy;
      if (Math.abs(tx - cx) / b.w > Math.abs(ty - cy) / b.h) { sx = tx < cx ? b.x : b.x + b.w; sy = Math.min(Math.max(ty, b.y + 0.04), b.y + b.h - 0.04); }
      else { sy = ty < cy ? b.y : b.y + b.h; sx = Math.min(Math.max(tx, b.x + 0.04), b.x + b.w - 0.04); }
      seg(s, sx, sy, tx, ty, { color: o.lineColor || TH.sub, w: 0.75 });
      if (o.dot !== false) dot(s, tx, ty, 0.06, { fill: o.lineColor || TH.sub });
    }
    rect(s, b, { fill: o.fill || TH.white, line: o.line === undefined ? TH.sub : o.line, lw: 0.75 });
    T(s, inset(b, 0.06, 0.03), text, { size, valign: "middle", align: o.align || "left", color: o.color || TH.ink, bold: o.bold, ls: 1.25 });
    ann();
  }
  function legendW(items, o = {}) {
    const size = o.size || FS.tiny;
    return sum(items.map(it => (it.line ? 0.28 : 0.19) + textW(it.label, size) + 0.04 + (o.gap == null ? 0.2 : o.gap))) - (o.gap == null ? 0.2 : o.gap);
  }
  function legend(s, x, y, items, o = {}) {
    const size = o.size || FS.tiny;
    let cx = o.right ? x - legendW(items, o) : x;
    items.forEach(it => {
      if (it.line) seg(s, cx, y + 0.08, cx + 0.22, y + 0.08, { color: it.color, w: it.w || 1.75, dash: it.dash });
      else if (it.dot) dot(s, cx + 0.07, y + 0.08, 0.11, { fill: it.color, line: it.lineColor });
      else rect(s, { x: cx, y: y + 0.02, w: 0.14, h: 0.12 }, { fill: it.color, line: it.lineColor || (it.color === TH.white ? TH.rule : undefined) });
      const lx = cx + (it.line ? 0.28 : 0.19), tw = textW(it.label, size) + 0.04;
      T(s, { x: lx, y: y - 0.02, w: tw + 0.1, h: 0.2 }, it.label, { size, color: TH.sub, ls: 1.15, valign: "middle" });
      cx = lx + tw + (o.gap == null ? 0.2 : o.gap);
    });
  }
  // ハーベイボール（0〜4）
  function harvey(s, x, y, d, level, o = {}) {
    const col = o.color || TH.accent;
    oval(s, { x, y, w: d, h: d }, { fill: level >= 4 ? col : TH.white, line: col, lw: 0.75 });
    if (level > 0 && level < 4) { const pts = [[x + d / 2, y + d / 2]]; for (let a = 0; a <= level * 90; a += 10) pts.push([x + d / 2 + (d / 2) * Math.sin(rad(a)), y + d / 2 - (d / 2) * Math.cos(rad(a))]); poly(s, pts, { fill: col }); }
  }
  // 数字の見せ場（大きい数字＋単位＋ラベル）
  function kpi(s, b, o = {}) {
    const vs = o.size || 24, vw = textW(String(o.value), vs) + 0.03;
    const vh = (vs * 1.1) / 72;
    let y = b.y;
    if (o.label) { const lh = estH(o.label, o.labelSize || FS.tiny, b.w, { ls: 1.25 }); T(s, { x: b.x, y, w: b.w, h: lh }, o.label, { size: o.labelSize || FS.tiny, bold: true, color: TH.sub, ls: 1.25 }); y += lh + 0.01; }
    T(s, { x: b.x, y, w: vw + 0.05, h: vh }, String(o.value), { size: vs, bold: true, color: tone(o.tone), ls: 1.05, valign: "bottom" });
    if (o.unit) T(s, { x: b.x + vw + 0.03, y, w: 0.9, h: vh - 0.02 }, o.unit, { size: vs * 0.45, bold: true, color: tone(o.tone), valign: "bottom", ls: 1.05 });
    y += vh + 0.03;
    if (o.note) T(s, { x: b.x, y, w: b.w, h: Math.max(b.h - (y - b.y), 0.1) }, o.note, { size: o.noteSize || 7.5, color: TH.mute, ls: 1.25 });
  }

  // ================= ページ =================
  function footerLines(p) {
    const out = [];
    (p.notes || []).forEach((n, i) => out.push((i === 0 ? "注: " : "　　") + n));
    if (p.source) out.push(/^出所|^Source/.test(p.source) ? p.source : "出所: " + p.source);
    return out;
  }
  /* page({ tracker, title, lead, source, notes, stamp, legend })
   *   lead あり → タイトルは体言止めの1行、その下に結論を書いたリード文（2〜3行）
   *   lead なし → タイトル自体が結論の文（2行まで）
   */
  function page(p = {}) {
    const s = pres.addSlide();
    s.background = { color: "FFFFFF" };
    pageNo++;
    cur = { no: pageNo, kind: p.kind || "body", tracker: p.tracker || "", title: p.title || "", lead: plain(p.lead || ""), exhibits: [], annotations: 0, zones: 0, images: 0, source: p.source || "", notes: p.notes || [], stamp: p.stamp || "", texts: [] };
    ledger.pages.push(cur);
    role = "chrome";
    let rightX = W - MX;
    if (p.stamp) { const sw = textW(p.stamp, 9) + 0.26; chip(s, rightX - sw, 0.27, p.stamp, { size: 9, w: sw, h: 0.26, fill: TH.white, color: TH.hot, line: TH.hot }); rightX -= sw + 0.18; }
    if (p.legend) { legend(s, rightX, 0.33, p.legend, { right: true }); rightX -= legendW(p.legend) + 0.2; }
    if (p.tracker) T(s, { x: MX, y: 0.26, w: rightX - MX, h: 0.22 }, p.tracker, { size: FS.tracker, bold: true, color: TH.sub, ls: 1.2, valign: "middle" });
    let bodyTop;
    if (p.lead) {
      let ts = p.titleSize || FS.title;
      while (ts > 16 && textW(p.title || "", ts) > CW) ts -= 0.5;
      if (textW(p.title || "", ts) > CW) warn("タイトルが1行に収まりません（文言を削る）");
      T(s, { x: MX, y: 0.5, w: CW, h: 0.42 }, p.title || "", { size: ts, bold: true, color: TH.title, ls: 1.2, valign: "middle" });
      let lsz = FS.lead;
      while (lsz > 11.5 && linesOf(p.lead, lsz, CW) > 3) lsz -= 0.5;
      const n = linesOf(p.lead, lsz, CW);
      if (n > 3) warn("リード文が4行以上になります（文言を削る）");
      const lh = (n * lsz * 1.3) / 72;
      T(s, { x: MX, y: 0.97, w: CW, h: lh }, p.lead, { size: lsz, color: TH.ink, ls: 1.3 });
      bodyTop = 0.97 + lh + 0.13;
    } else {
      let ts = p.titleSize || 20;
      while (ts > 16 && linesOf(p.title || "", ts, CW) > 2) ts -= 1;
      if (linesOf(p.title || "", ts, CW) > 2) warn("タイトルが3行以上になります（文言を削る）");
      T(s, { x: MX, y: 0.52, w: CW, h: 0.84 }, p.title || "", { size: ts, bold: true, color: TH.title, ls: 1.22, valign: "top" });
      bodyTop = 1.5;
    }
    // 下端：注・出所・ページ番号
    const fl = footerLines(p), pitch = (FS.note * 1.3) / 72;
    const pgLabel = (opts.footerLabel ? opts.footerLabel + "　" : "") + pageNo, pgW = Math.max(0.5, textW(pgLabel, FS.note) + 0.12), fw = CW - pgW - 0.3;
    let fh = 0;
    fl.forEach(l => (fh += linesOf(l, FS.note, fw) * pitch));
    const fb = H - 0.2;
    if (fl.length) T(s, { x: MX, y: fb - fh, w: fw, h: fh }, fl, { size: FS.note, color: TH.mute, ls: 1.3, gap: 0 });
    T(s, { x: W - MX - pgW, y: fb - 0.16, w: pgW, h: 0.16 }, pgLabel, { size: FS.note, color: TH.mute, align: "right", ls: 1.2, valign: "middle", wrap: false });
    const bodyBot = fb - Math.max(fh, 0.16) - 0.1;
    s._body = { x: MX, y: p.bodyTop || bodyTop, w: CW, h: bodyBot - (p.bodyTop || bodyTop) };
    role = null;
    return s;
  }
  const body = s => Object.assign({}, s._body);
  function cover(p = {}) {
    const s = pres.addSlide();
    s.background = { color: "FFFFFF" };
    pageNo++;
    cur = { no: pageNo, kind: "cover", title: p.title || "", exhibits: [], annotations: 0, zones: 0, images: 0 };
    ledger.pages.push(cur);
    rect(s, { x: 0, y: 0, w: W, h: 0.55 }, { fill: TH.band });
    rect(s, { x: 0, y: 0.55, w: W, h: 0.08 }, { fill: TH.accent2 });
    if (p.client) T(s, { x: 0.9, y: 1.75, w: 11.5, h: 0.4 }, p.client, { size: 15, color: TH.sub });
    T(s, { x: 0.9, y: 2.3, w: 11.5, h: 1.9 }, p.title || "", { size: 30, bold: true, color: TH.title, ls: 1.25, valign: "top" });
    if (p.subtitle) T(s, { x: 0.9, y: 4.3, w: 11.5, h: 0.5 }, p.subtitle, { size: 15, color: TH.sub });
    hrule(s, 0.9, 5.35, 3.2, { color: TH.ink, w: 1 });
    T(s, { x: 0.9, y: 5.5, w: 11.5, h: 0.7 }, [p.date || "", p.by || ""].filter(Boolean), { size: 12, color: TH.sub });
    if (p.stamp) chip(s, W - 2.3, 1.0, p.stamp, { size: 11, fill: TH.white, color: TH.hot, line: TH.hot, h: 0.34 });
    return s;
  }
  // 章扉（目次の現在地を帯で示す）
  function divider(p = {}) {
    const s = pres.addSlide();
    s.background = { color: p.bg || TH.tint };
    pageNo++;
    cur = { no: pageNo, kind: "divider", title: (p.items || [])[p.at] || "", exhibits: [], annotations: 0, zones: 0, images: 0 };
    ledger.pages.push(cur);
    const items = p.items || [], ih = 0.62, y0 = (H - ih * items.length) / 2;
    items.forEach((t, i) => {
      const on = i === p.at;
      if (on) rect(s, { x: 0, y: y0 + i * ih + 0.03, w: W, h: ih - 0.06 }, { fill: TH.band });
      T(s, { x: 1.4, y: y0 + i * ih, w: W - 2.8, h: ih }, "（" + (i + 1) + "）　" + t, { size: 22, bold: on, color: on ? TH.white : TH.ink, valign: "middle" });
    });
    T(s, { x: W - MX - 1.4, y: H - 0.36, w: 1.4, h: 0.16 }, String(pageNo), { size: FS.note, color: TH.mute, align: "right" });
    return s;
  }

  // ================= 見出しブロック＋中身の箱の行 =================
  /* sp = {
   *   rows: [{ group, label, cells: [内容, …] または body, fill, tone }],   同じ group が続く行は、縦書きの親ラベルでまとめる
   *   heads: ["実施内容", "実施結果"], colRatios, labelW, groupW,
   *   style: "box"（白地＋枠）| "panel"（灰色の面）| "tint" | "none", size, labelSize, vertical: true（ラベルを縦書きに）
   * }
   */
  function labelRows(s, b, sp) {
    let size = sp.size || FS.small;
    const labelSize = sp.labelSize || FS.body, gapX = sp.gapX == null ? 0.06 : sp.gapX, gapY = sp.gapY == null ? 0.07 : sp.gapY, pad = sp.pad == null ? 0.09 : sp.pad;
    const R = sp.rows.map(r => Object.assign({}, r, { cells: r.cells || [r.body] }));
    const hasGroup = R.some(r => r.group), groupW = hasGroup ? sp.groupW || 0.4 : 0;
    const labelW = sp.vertical ? sp.labelW || 0.36 : sp.labelW || 1.5;
    const lx = b.x + groupW + (hasGroup ? gapX : 0), cx0 = lx + labelW + gapX;
    const nC = Math.max(...R.map(r => r.cells.length));
    const C = cols({ x: cx0, y: 0, w: b.x + b.w - cx0, h: 0 }, sp.colRatios || Array(nC).fill(1), gapX);
    let y = b.y;
    if (sp.heads) {
      const hh = (FS.head * 1.25) / 72 + 0.05;
      sp.heads.forEach((t, i) => { if (!t || !C[i]) return; T(s, { x: C[i].x, y, w: C[i].w, h: hh - 0.05 }, t, { size: FS.head, bold: true, align: "center", valign: "middle", ls: 1.25 }); hrule(s, C[i].x, y + hh - 0.03, C[i].w, { color: TH.ink }); });
      if (sp.labelHead) { T(s, { x: lx, y, w: labelW, h: hh - 0.05 }, sp.labelHead, { size: FS.head, bold: true, align: "center", valign: "middle", ls: 1.25 }); hrule(s, lx, y + hh - 0.03, labelW, { color: TH.ink }); }
      y += hh + 0.05;
    }
    const avail = b.y + b.h - y - gapY * (R.length - 1);
    const measure = sz => R.map(r => {
      const hc = Math.max(...r.cells.map((c, i) => (c == null ? 0 : estH(c, sz, C[i].w - pad * 2 - 0.02, { gap: sz * 0.3 }) + pad * 2)));
      const hl = sp.vertical ? (vlines(r.label).length * labelSize * 1.14) / 72 + 0.1 : estH(r.label, labelSize, labelW - 0.16, { ls: 1.25 }) + 0.14;
      return Math.max(hc, hl, sp.minRowH || 0.38);
    });
    let hs = measure(size);
    while (sum(hs) > avail + 0.01 && size > 7.5) { size -= 0.5; hs = measure(size); }
    if (sum(hs) > avail + 0.04) warn("ラベル付きの行が枠に収まりません（" + sum(hs).toFixed(2) + "in > " + avail.toFixed(2) + "in）");
    // 余るときは字を大きくして埋める（既定は +1pt まで）
    if (sp.grow !== false) { const cap = sp.maxSize || (sp.size || FS.small) + 1; while (size + 0.5 <= cap) { const h2 = measure(size + 0.5); if (sum(h2) > avail * 0.93) break; size += 0.5; hs = h2; } }
    if (sp.stretch !== false && sum(hs) < avail) { const k = Math.min(sp.maxStretch || 2.2, avail / sum(hs)); hs = hs.map(h => h * k); }
    const ys = [];
    hs.forEach((h, i) => { ys.push(y); y += h + gapY; });
    // 親ラベル
    let i = 0;
    while (i < R.length) {
      if (R[i].group) {
        let j = i;
        while (j + 1 < R.length && R[j + 1].group === R[i].group) j++;
        vlabel(s, { x: b.x, y: ys[i], w: groupW, h: ys[j] + hs[j] - ys[i] }, R[i].group, { fill: sp.groupFill || TH.band, size: labelSize });
        i = j + 1;
      } else i++;
    }
    const style = sp.style || "box";
    // 下向きの五角形を縦に並べて手順にする。先が次の行に食い込むので、下の行から描く
    if (sp.shape === "penta") for (let ri = R.length - 1; ri >= 0; ri--) {
      const r = R[ri], d = 0.17, last = ri === R.length - 1;
      pentaD(s, { x: lx, y: ys[ri], w: labelW, h: hs[ri] + (last ? 0 : gapY + d) }, { fill: tone(r.tone || r.fill, sp.labelFill || TH.tint2), depth: last ? 0.001 : d, line: TH.white, lw: 2.25 });
    }
    R.forEach((r, ri) => {
      const fill = tone(r.tone || r.fill, sp.labelFill || TH.accent), lcol = r.labelColor || sp.labelColor || TH.white;
      const lb = r.group || !hasGroup ? { x: lx, y: ys[ri], w: labelW, h: hs[ri] } : { x: b.x, y: ys[ri], w: groupW + gapX + labelW, h: hs[ri] };
      if (sp.shape === "penta") {
        const pc = r.labelColor || sp.labelColor || TH.ink;
        T(s, { x: lb.x + 0.1, y: lb.y + 0.04, w: lb.w - 0.2, h: lb.h - 0.08 }, r.label, { size: fitSize(r.label, { w: lb.w - 0.2, h: lb.h - 0.1 }, labelSize, 7.5, { ls: 1.25 }), bold: true, color: pc, align: "center", valign: "middle", ls: 1.25 });
        if (sp.numbered !== false) badge(s, lb.x - 0.07, lb.y - 0.05, 0.27, ri + 1, { fill: sp.badgeFill || TH.accent });
      } else if (sp.vertical) vlabel(s, lb, r.label, { fill, color: lcol, size: labelSize });
      else T(s, lb, r.label, { size: fitSize(r.label, { w: lb.w - 0.16, h: lb.h - 0.06 }, labelSize, 7.5, { ls: 1.25 }), bold: true, color: lcol, fill, align: "center", valign: "middle", ls: 1.25, inset: 0.08 });
      r.cells.forEach((c, ci) => {
        if (c == null || !C[ci]) return;
        const cb = { x: C[ci].x, y: ys[ri], w: C[ci].w, h: hs[ri] };
        if (style === "box") rect(s, cb, { fill: TH.white, line: TH.rule });
        else if (style === "panel") rect(s, cb, { fill: TH.panel });
        else if (style === "tint") rect(s, cb, { fill: TH.tint });
        T(s, inset(cb, pad, pad), c, { size, gap: size * 0.3, valign: sp.valign || "middle" });
      });
    });
    mark("labelRows");
    return { ys, hs, cols: C, size };
  }

  // ================= 表（罫線だけで組む表） =================
  /* sp = {
   *   cols: [{ head, w, align, valign, kind:"text"|"block", bold, color, size }],
   *   groups: [{ from, to, label }],       列の上にもう1段の見出し
   *   rows: [ [cell…] | { cells:[…], fill, sep:"solid"|"dot"|"none", band:"帯の見出し" } ],
   *   size, headSize, rowSep, stretch, minRowH, padY, gapX, headStyle:"rule"|"band"
   * }
   * cell = "文字" | ["段落", "- 箇条書き"] | { text, bold, color, fill, align }
   *      | { bar: 値, max, label, tone } | { harvey: 0〜4 } | { chip: "済", chipFill, chipColor }
   *      | { logo: "brands/x.png", text } | { logos: […] } | { num: "57.8", unit: "%", note } | { badge: "1", text }
   */
  function table(s, b, sp) {
    const colsD = sp.cols.map(c => Object.assign({}, c));
    const gapX = sp.gapX == null ? 0.12 : sp.gapX;
    const totR = colsD.reduce((a, c) => a + (c.w || 1), 0), availW = b.w - gapX * (colsD.length - 1);
    let x = b.x;
    colsD.forEach(c => { c._x = x; c._w = (availW * (c.w || 1)) / totR; x += c._w + gapX; });
    let size = sp.size || FS.small;
    const padY = sp.padY == null ? 0.06 : sp.padY, minRowH = sp.minRowH || 0.28;
    const rowsD = sp.rows.map(r => (Array.isArray(r) ? { cells: r } : r));
    const hasHead = colsD.some(c => c.head);
    const headSize = sp.headSize || Math.min(size + 0.5, FS.head);
    const bandHead = sp.headStyle === "band";
    const headH = hasHead ? (Math.max(...colsD.map(c => linesOf(c.head || "", headSize, c._w - (bandHead ? 0.1 : 0)))) * headSize * 1.25) / 72 + (bandHead ? 0.1 : 0.07) : 0;
    const groupH = sp.groups ? (headSize * 1.25) / 72 + 0.12 : 0;
    const availH = b.h - headH - groupH - (hasHead ? 0.04 : 0);
    const cellText = c => (c == null ? "" : typeof c === "string" || Array.isArray(c) ? c : c.text == null ? "" : c.text);
    const cellH = (c, col, sz) => {
      if (c && typeof c === "object" && !Array.isArray(c)) {
        if (c.num != null) return (c.note ? estH(c.note, 7.5, col._w, { ls: 1.25 }) : 0) + 0.3 + padY * 2;
        if (c.logo || c.logos) return (c.text ? estH(c.text, sz, col._w) + 0.04 : 0) + (c.logoH || 0.28) + padY * 2;
        if (c.bar != null || c.harvey != null || c.chip != null) return (c.text ? estH(c.text, sz, col._w - 0.3) : 0.2) + padY * 2;
        if (c.badge != null) return estH(c.text || "", sz, col._w - 0.3) + padY * 2;
      }
      return estH(cellText(c), (c && c.size) || col.size || sz, col._w - (col.kind === "block" ? 0.16 : 0.02), { gap: sz * 0.25 }) + padY * 2;
    };
    const measure = sz => rowsD.map(r => (r.band != null ? (sz * 1.3) / 72 + 0.1 : Math.max(r.h || 0, minRowH, ...r.cells.map((c, i) => (colsD[i] ? cellH(c, colsD[i], sz) : 0)))));
    let hs = measure(size);
    while (sum(hs) > availH + 0.01 && size > 7) { size -= 0.5; hs = measure(size); }
    if (sum(hs) > availH + 0.03) warn("表が枠に収まりません（" + sum(hs).toFixed(2) + "in > " + availH.toFixed(2) + "in）。行を減らすか文を削る");
    const extra = availH - sum(hs);
    if (sp.stretch !== false && extra > 0) {
      const bodyH = hs.reduce((p, h, i) => p + (rowsD[i].band != null ? 0 : h), 0), cap = sp.maxStretch || 1.8;
      hs = hs.map((h, i) => (rowsD[i].band != null ? h : Math.min(h * cap, h + (extra * h) / bodyH)));
    }
    let y = b.y;
    if (sp.groups) {
      sp.groups.forEach(g => {
        const gx = colsD[g.from]._x, gw = colsD[g.to]._x + colsD[g.to]._w - gx;
        T(s, { x: gx, y, w: gw, h: groupH - 0.07 }, g.label, { size: headSize, bold: true, align: "center", valign: "middle" });
        hrule(s, gx, y + groupH - 0.06, gw, { color: TH.ink });
      });
      y += groupH;
    }
    if (hasHead) {
      colsD.forEach((c, ci) => {
        if (c.head == null) return;
        if (bandHead) {   // 帯は列の間の隙間まで塗る。両端の列は、表の枠からはみ出さないように止める
          const hx = ci === 0 ? c._x : c._x - gapX / 2 + 0.01, hr = ci === colsD.length - 1 ? c._x + c._w : c._x + c._w + gapX / 2 - 0.01;
          T(s, { x: hx, y, w: hr - hx, h: headH }, c.head, { size: headSize, bold: true, color: TH.white, fill: sp.headFill || TH.band, align: "center", valign: "middle", ls: 1.25 });
        } else {
          T(s, { x: c._x, y, w: c._w, h: headH - 0.05 }, c.head, { size: headSize, bold: true, color: sp.headColor || TH.ink, align: c.headAlign || c.align || "left", valign: "bottom", ls: 1.25 });
          if (c.head !== "" || sp.ruleAll) hrule(s, c._x, y + headH, c._w, { color: TH.ink, w: 0.75 });
        }
      });
      y += headH + 0.04;
    }
    const fullX = b.x, fullW = b.w, rowY = [];
    rowsD.forEach((r, ri) => {
      const h = hs[ri];
      rowY.push(y);
      if (r.band != null) {
        rect(s, { x: fullX, y: y + 0.02, w: fullW, h: h - 0.04 }, { fill: r.fill || TH.tint });
        T(s, { x: fullX + 0.08, y, w: fullW - 0.16, h }, r.band, { size, bold: true, valign: "middle", color: TH.accent });
        y += h; return;
      }
      if (r.fill) rect(s, { x: fullX, y, w: fullW, h }, { fill: tone(r.fill) });
      r.cells.forEach((c, ci) => {
        const col = colsD[ci];
        if (!col || c == null) return;
        const cb = { x: col._x, y: y + padY, w: col._w, h: h - padY * 2 };
        const o = c && typeof c === "object" && !Array.isArray(c) ? c : {};
        if (o.fill) rect(s, { x: col._x - gapX / 2 + 0.01, y: y + 0.015, w: col._w + gapX - 0.02, h: h - 0.03 }, { fill: tone(o.fill) });
        const align = o.align || col.align || "left", valign = o.valign || col.valign || sp.valign || "top";
        const tsz = o.size || col.size || size;
        if (o.num != null) {
          const vs = o.numSize || 15, vw = textW(String(o.num), vs) + 0.02;
          T(s, { x: cb.x, y: cb.y, w: vw + 0.04, h: 0.28 }, String(o.num), { size: vs, bold: true, color: tone(o.tone), valign: "bottom", ls: 1.05 });
          if (o.unit) T(s, { x: cb.x + vw + 0.03, y: cb.y, w: 0.5, h: 0.26 }, o.unit, { size: 8.5, bold: true, color: tone(o.tone), valign: "bottom", ls: 1.05 });
          if (o.note) T(s, { x: cb.x, y: cb.y + 0.3, w: cb.w, h: cb.h - 0.3 }, o.note, { size: 7.5, color: TH.mute, ls: 1.25 });
        } else if (o.logo || o.logos) {
          const lh = o.logoH || 0.28;
          if (o.logos) logoRow(s, { x: cb.x, y: cb.y, w: Math.min(cb.w, o.logos.length * 0.42), h: lh }, o.logos, { area: o.area || 0.06, gap: 0.08 });
          else img(s, { x: cb.x, y: cb.y, w: Math.min(cb.w, o.logoW || 1.2), h: lh }, o.logo, { align: align === "center" ? "center" : "left" });
          if (o.text) T(s, { x: cb.x, y: cb.y + lh + 0.04, w: cb.w, h: cb.h - lh - 0.04 }, o.text, { size: tsz, bold: o.bold, align });
        } else if (o.bar != null) {
          const max = o.max || col.max || 100, vw = 0.46, bw = Math.max(0.01, ((cb.w - vw) * o.bar) / max), bh = Math.min(0.17, cb.h);
          const by = valign === "middle" ? y + (h - bh) / 2 : cb.y + 0.02;
          rect(s, { x: cb.x, y: by, w: bw, h: bh }, { fill: tone(o.tone || col.tone) });
          if (o.labelIn) T(s, { x: cb.x, y: by - 0.03, w: bw - 0.05, h: bh + 0.06 }, o.label != null ? o.label : String(o.bar), { size: tsz, bold: true, color: TH.white, align: "right", valign: "middle" });
          else T(s, { x: cb.x + bw + 0.05, y: by - 0.03, w: vw, h: bh + 0.06 }, o.label != null ? o.label : String(o.bar), { size: tsz, bold: true, valign: "middle" });
        } else if (o.harvey != null) {
          const d = 0.18;
          harvey(s, align === "center" ? cb.x + (cb.w - d) / 2 : cb.x, valign === "middle" ? y + (h - d) / 2 : cb.y + 0.01, d, o.harvey, { color: o.color });
          if (o.text) T(s, { x: cb.x + d + 0.08, y: cb.y, w: cb.w - d - 0.08, h: cb.h }, o.text, { size: tsz, valign });
        } else if (o.chip != null) {
          const cw = textW(o.chip, 8) + 0.2;
          chip(s, align === "center" ? cb.x + (cb.w - cw) / 2 : cb.x, valign === "middle" ? y + (h - 0.2) / 2 : cb.y, o.chip, { w: cw, fill: tone(o.chipFill), color: o.chipColor || TH.white, line: o.chipLine });
          if (o.text) T(s, { x: cb.x + cw + 0.08, y: cb.y, w: cb.w - cw - 0.08, h: cb.h }, o.text, { size: tsz, valign });
        } else if (o.badge != null) {
          badge(s, cb.x, valign === "middle" ? y + (h - 0.22) / 2 : cb.y - 0.01, 0.22, o.badge, { fill: tone(o.badgeFill) });
          T(s, { x: cb.x + 0.3, y: cb.y, w: cb.w - 0.3, h: cb.h }, o.text || "", { size: tsz, bold: o.bold != null ? o.bold : col.bold, valign, color: o.color || col.color });
        } else if (col.kind === "block") {
          T(s, { x: col._x, y: y + 0.03, w: col._w, h: h - 0.06 }, cellText(c), { size: tsz, bold: true, color: o.color || TH.white, fill: tone(o.blockFill || col.fill), align: "center", valign: "middle", ls: 1.25, inset: 0.05 });
        } else {
          T(s, cb, cellText(c), { size: tsz, bold: o.bold != null ? o.bold : col.bold, color: o.color || col.color, align, valign, gap: tsz * 0.25 });
        }
      });
      y += h;
      const sep = r.sep || sp.rowSep || "dot";
      if (sep !== "none" && ri < rowsD.length - 1 && rowsD[ri + 1].band == null) hrule(s, fullX, y, fullW, { color: sep === "solid" ? TH.rule : TH.hair, dash: sep === "dot" ? "sysDot" : undefined });
    });
    if (sp.closeRule) hrule(s, fullX, y, fullW, { color: TH.ink });
    mark("table");
    return { y, size, headSize, cols: colsD.map(c => ({ x: c._x, w: c._w })), rowH: hs, rowY };
  }

  const K = { pres, TH, FONT, FS, W, H, MX, CW, NL, warn, mark, ann, tone, sum, rad, emWidth, textW, linesOf, niceMax, estH, fitSize, imgSize, asset, vlines, cur: () => cur };
  const D = {
    pres, TH, FS, W, H, MX, CW, K,
    page, body, cover, divider,
    rect, oval, dot, seg, elbow, poly, blockArrow, flowR, flowD, chevron, pentaD, arcBand, bracketV, bracketH, hrule, vrule,
    T, text: T, box, chip, badge, vlabel, img, logoRow, shot, harvey, kpi, legend, legendW, callout, panel, sowhat, head, band,
    cols, rows, inset, cutTop, cutBottom, cutLeft, cutRight,
    labelRows, table, estH, fitSize, textW, linesOf,
    ann, mark,
    ledger,
    async save(out) {
      await pres.writeFile({ fileName: out });
      const pages = ledger.pages.filter(p => p.kind === "body");
      fs.writeFileSync(out.replace(/\.pptx$/, "") + ".ledger.json", JSON.stringify(ledger, null, 1));
      fs.writeFileSync(out.replace(/\.pptx$/, "") + ".storyline.txt", pages.map(p => "p" + p.no + "｜" + p.tracker + "｜" + p.title + "\n　" + p.lead).join("\n") + "\n");
      if (!opts.quiet) console.log("[build] " + ledger.pages.length + "枚（本文 " + pages.length + "）／警告 " + ledger.warnings.length + " 件 → " + out);
      return out;
    },
  };
  require("./consul-charts.js").install(D, K);
  ["hbars", "bars", "vbars", "lines", "dumbbell", "stack100", "scatter"].forEach(n => { const f = D[n]; D[n] = (...a) => withRole("chart", () => f(...a)); });
  require("./consul-figures.js").install(D, K);
  return D;
}

module.exports = { createDeck, THEMES, FS, W, H, emWidth, textW, linesOf, niceMax };
