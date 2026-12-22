// 要旨・論点構造（設計書 §1〜2 をそのままスライドにする）
// リード文は結論から書く。作業報告と検証手続きの開示は、リード文に入れず注記に書く（references/storyline.md §11）
"use strict";
module.exports = function (D, X) {
  const { TH } = D, { PG, WHO } = X;
  const p = (...ks) => "p." + ks.map(k => PG[k]).join("・");
  let s, b;

  // ---------- 要旨 ----------
  X.at("summary");
  s = D.page({
    tracker: "エグゼクティブサマリー",
    title: "調査結果の要旨と示唆",
    lead: "1文目に結論を書きます。2文目は、根拠の数値を21.3%のように入れた文です。3文目で、何をすべきかの示唆を示します。",
    stamp: "提案を含む",
    notes: ["左列は各調査の公表値と" + WHO + "算出、右列は" + WHO + "の提案。"],
    source: "出所: 公開調査をもとに" + WHO + "作成",
  });
  b = D.body(s);
  {
    const [top, rest] = D.cutTop(b, 0.5, 0.26);
    D.labelRows(s, top, { labelW: 1.85, size: 9, style: "box", grow: false, rows: [{ label: "調査の目的", tone: "black", cells: ["誰が何を決めるための調査かを1文で"] }] });
    D.flowD(s, { x: b.x + b.w / 2 - 1.2, y: top.y + top.h + 0.06, w: 2.4, h: 0.14 });
    D.labelRows(s, rest, {
      heads: ["結論と根拠（事実）", "示唆（" + WHO + "の提案）"], labelHead: "論点", labelW: 1.85, colRatios: [1.3, 1], size: 9, labelSize: 10, maxStretch: 2.2,
      rows: [
        { label: "論点1\n何が起きているか", cells: ["> 論点1の結論を1行で\n- 根拠の数値（" + p("sample") + "）\n- 根拠の数値", "> 示唆を1行で\n- 具体的な実施内容"] },
        { label: "論点2\n自社に影響するか", cells: ["> 論点2の結論を1行で\n- 根拠の数値", "> 示唆を1行で\n- 具体的な実施内容"] },
        { label: "論点3\n何をすべきか", cells: ["> 論点3の結論を1行で\n- 根拠の数値", "> 示唆を1行で\n- 具体的な実施内容"] },
      ],
    });
  }

  // ---------- 論点構造と検証結果 ----------
  // 仮説の文は、設計書 §2 に書いた表現のまま載せる。数値を見た後に言い換えない（支持されなければ「不支持」「一部」と書く）
  X.at("tree");
  s = D.page({
    tracker: "検討の設計",
    title: "論点構造と検証結果",
    lead: "検討テーマを◯論点・◯のサブ論点に分解し、◯つの仮説を公開データで検証しました。判断基準を満たしたのは◯仮説で、◯◯の仮説は不支持となっています。",
    legend: [{ label: "支持＝基準達成", color: TH.accent }, { label: "不支持＝基準未達", color: TH.black }, { label: "一部", color: TH.gray2 }, { label: "未確認", color: TH.white }, { label: "提案", color: TH.tint, lineColor: TH.accent }],
    notes: ["判断基準は調査前に" + WHO + "が設定（◯年◯月◯日）。基準設定時点で数値を把握していた仮説とデータ確認後に追加した判定条件があれば、ここに明記する。"],
    source: "出所: " + WHO + "作成",
  });
  b = D.body(s);
  {
    const R = (chip, text, o) => Object.assign({ chip, text }, o);
    const yes = t => R("支持", t, { chipFill: "accent" }), no = t => R("不支持", t, { chipFill: "black" }), part = t => R("一部", t, { chipFill: "gray2" });
    const unk = t => R("未確認", t, { chipFill: "white", chipColor: TH.ink, chipLine: TH.rule }), prop = t => R("提案", t, { chipFill: "tint", chipColor: TH.accent, chipLine: TH.accent });
    D.issueTree(s, b, {
      root: "検討テーマを1文で", heads: ["検討テーマ", "論点", "サブ論点"], rootW: 1.15, branchW: 1.75, leafW: 2.15, size: 8.5, gap: 0.24,
      cols: [{ head: "仮説", w: 1.75 }, { head: "判断基準", w: 2.0 }, { head: "判定結果", w: 2.25 }, { head: "掲載", w: 0.5, align: "center" }],
      branches: [
        { label: "論点1\n何が起きているか", leaves: [
          { label: "サブ論点", cells: ["仮説を言い切りで", "何がどうなっていれば支持か（数値で）", no("基準未達。分かったことを1文で"), p("sample")] },
          { label: "サブ論点", cells: ["仮説", "判断基準", yes("判定結果と数値"), "—"] },
        ] },
        { label: "論点2\n自社に影響するか", leaves: [
          { label: "サブ論点", cells: ["仮説", "判断基準", part("海外の調査だけで確認"), "—"] },
          { label: "サブ論点", cells: ["仮説", "判断基準", unk("国内の調査は確認できず"), "—"] },
        ] },
        { label: "論点3\n何をすべきか", leaves: [
          { label: "サブ論点", cells: ["仮説", "評価基準", prop("主要課題は◯つ"), "—"] },
        ] },
      ],
    });
  }
};
