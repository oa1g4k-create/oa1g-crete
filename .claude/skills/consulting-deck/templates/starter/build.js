// <資料名>
// 実行: node build.js        （全ページ → out/deck.pptx）
//       node build.js 01     （pages/ の先頭が一致する章だけ → out/part.pptx）
// Skill を ~/.claude/skills/consulting-deck 以外に置いたときは、場所を渡す:
//       CONSUL_SKILL=<Skill の場所> node build.js   （render.sh も同じ変数を読む）
// 描画: consulting-deck/assets/consul.js   数値と出典: data.js   設計: 設計書.md
"use strict";
const path = require("path");
const fs = require("fs");
const SKILL = process.env.CONSUL_SKILL || path.join(require("os").homedir(), ".claude", "skills", "consulting-deck");
const { createDeck } = require(path.join(SKILL, "assets", "consul.js"));
const X = require("./data.js");

(async () => {
  const only = process.argv.slice(2);
  // 画像は、案件フォルダの assets/ → Skill の assets/ の順に探す
  const D = createDeck({ title: X.TITLE, theme: process.env.THEME || "navy", footerLabel: X.FOOTER, assetDirs: [path.join(__dirname, "assets")] });
  if (!only.length) D.cover({ client: X.CLIENT, title: X.TITLE_COVER, subtitle: X.SUBTITLE, date: X.DATE, by: X.BY, stamp: X.COVER_STAMP || undefined });
  fs.readdirSync(path.join(__dirname, "pages")).filter(f => f.endsWith(".js")).sort()
    .forEach(f => { if (!only.length || only.some(k => f.startsWith(k))) require("./pages/" + f)(D, X); });
  const out = path.join(__dirname, "out", only.length ? "part.pptx" : "deck.pptx");
  fs.mkdirSync(path.dirname(out), { recursive: true });
  await D.save(out);
  // 他のページを「p.◯」で参照している箇所が、実際のページ番号と合っているかを検証する
  if (!only.length) {
    const bad = Object.keys(X.PG_TITLE).filter(k => { const p = D.ledger.pages[X.PG[k] - 1]; return !p || !String(p.title).includes(X.PG_TITLE[k]); });
    if (bad.length) { console.error("[error] ページ番号がずれています: " + bad.map(k => k + "=p." + X.PG[k]).join(", ")); process.exitCode = 1; }
    // 登録したのに、どのページからも参照していない出典（使うか、登録から外す）
    const unused = X.REFS.filter(r => !r.used.length).map(r => r.key);
    if (unused.length) console.warn("[warn] どのページからも参照していない出典: " + unused.join(", "));
  }
})();
