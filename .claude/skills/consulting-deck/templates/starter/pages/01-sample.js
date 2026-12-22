// （1）章1：1ページ1サブ論点。図＋読み取れる点＋示唆
"use strict";
module.exports = function (D, X) {
  let s, b;
  D.divider({ items: X.CHAPTERS, at: 0 });

  X.at("sample");   // このページのキー（PG のキー）。これ以後に参照した出典の「使用ページ」に記録される
  s = D.page({
    tracker: X.TR[0],
    title: "◯◯の推移",
    lead: "1文目に結論を書きます。2文目は、根拠の数値を21.3%から44.8%のように入れた文です。3文目で示唆を示します。",
    notes: ["増加幅は公表値からの" + X.WHO + "算出。"],
    source: X.src("sample_survey"),
  });
  b = D.body(s);
  {
    const [main, sw] = D.cutBottom(b, 0.46, 0.12);
    const [L, R] = D.cols(main, [7.6, 4.6], 0.24);
    const lb = D.band(s, L, "図1　◯◯の推移（%）" + X.c("sample_survey"));
    D.lines(s, lb, {
      cats: X.trend.cats, xs: X.trend.months, max: 60, topPad: 0.3,
      series: [{ name: "系列名", values: X.trend.values, tone: "accent", labels: "all" }],
      bands: [{ from: 1, to: 2, label: "最も伸びた期間" }],
    });
    const rb = D.band(s, R, "読み取れる点");
    D.labelRows(s, rb, {
      labelW: 0.9, size: 9, labelSize: 9.5, style: "panel", maxStretch: 1.8,
      rows: [
        { label: "水準", cells: ["9か月で **+" + X.calc.delta + "pt**（" + X.WHO + "算出）"] },
        { label: "変化の時期", cells: ["どの期間で伸びたか"] },
        { label: "留意点", tone: "gray2", cells: ["調査対象・定義に関する注意"] },
      ],
    });
    D.sowhat(s, sw, "このページの示唆を1行で（常体・体言止め）");
  }
};
