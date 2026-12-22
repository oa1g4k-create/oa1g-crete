// （補足）データの限界と残る論点・出典一覧。出典の「使用ページ」は、各ページの X.at() と X.c()・X.src() から自動で入る
// 検証手続きの開示（把握済みだった数値、基準ちょうどの判定、単独評価）は、このページと各ページの注記に書く
"use strict";
module.exports = function (D, X) {
  const { PG } = X;
  let s, b;
  D.divider({ items: X.CHAPTERS, at: X.CHAPTERS.length - 1 });

  // ---------- データの限界 ----------
  X.at("limits");
  s = D.page({
    tracker: X.TR[X.TR.length - 1],
    title: "データの限界と残る論点",
    lead: "本資料の事実関係は◯年◯月◯日時点の公開情報に基づいています。確認できなかった項目は◯件あり、評価スコアは" + X.WHO + "による判断です。判断基準を変えた場合に結論が変わる論点と追加の検証方法を整理しました。",
    notes: ["確認できなかった項目の例を、ここに記載する。"],
    source: "出所: " + X.WHO + "作成",
  });
  b = D.body(s);
  D.labelRows(s, b, {
    heads: ["限界・論点の内容", "本資料での扱い", "追加の検証方法"], labelHead: "項目", labelW: 1.9, groupW: 0.38, colRatios: [1.3, 1.05, 0.8], size: 8.5, labelSize: 9.5, maxStretch: 1.6, maxSize: 9,
    rows: [
      { group: "データの限界", label: "限界の名称", cells: ["何が分かっていないか", "スライドでの扱い（p." + PG.sample + "）", "確認に必要な調査"] },
      { group: "データの限界", label: X.WHO + "による評価", cells: ["評価スコアは" + X.WHO + "の判断。基準設定時点で数値を把握していた仮説があれば明記", "評価軸と判定ルールを各ページに明記", "受け手の担当者による再評価"] },
      { group: "残る論点", label: "論点の名称", tone: "accent2", cells: ["公開情報だけでは判断できない事項", "留意点として記載", "追加の調査・実証"] },
    ],
  });

  // ---------- 出典一覧（20件を超えたら、同じ関数を2回呼んで2ページに分ける） ----------
  const refPage = (key, from, to, lead, note) => {
    X.at(key);
    s = D.page({ tracker: X.TR[X.TR.length - 1], title: "出典一覧", lead, notes: [note] });
    b = D.body(s);
    D.table(s, b, {
      size: 7.5, valign: "middle", closeRule: true, maxStretch: 1.25, gapX: 0.1, padY: 0.02, minRowH: 0.2,
      cols: [{ head: "No", w: 0.3, align: "center", bold: true }, { head: "発行元", w: 1.75 }, { head: "資料名", w: 3.55 }, { head: "公表日・概要", w: 2.5 }, { head: "参照先", w: 3.45, size: 6.5, color: D.TH.mute }, { head: "使用ページ", w: 0.95, align: "center" }],
      rows: X.REFS.slice(from, to).map((r, i) => ({
        cells: [String(from + i + 1), "**" + r.org + "**", r.title, r.meta, r.url.replace(/^https:\/\//, ""), r.used.length ? "p." + r.used.map(k => PG[k]).sort((a, c) => a - c).join("・") : "—"],
        sep: i < to - from - 1 && X.REFS[from + i + 1].grp !== r.grp ? "solid" : "dot",   // 区分の変わり目は実線
      })),
    });
  };
  refPage("refs", 0, X.REFS.length,
    "本資料で参照した出典" + X.REFS.length + "件の発行元・公表日・参照先です。数値は発行元の一次情報で確認し、報道だけで確認した値は「二次」と記載しました。",
    "参照先は、複数のページを参照した出典では主な1件を記載。");
};
