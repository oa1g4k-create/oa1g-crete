/*
 * data.js — このデッキで使う数値と出典
 * - 一次情報で確認した公表値だけを置く。報道だけで確認した値は meta に「二次」と書く
 * - 公表値から計算した値は calc の下に置き、スライドでは「当社算出」と書く（執筆者名で出す資料は WHO を「筆者」に）
 * - 課題仮説と打ち手は ID 付きでここに置き、どのページも同じ ID で参照する
 */
"use strict";

const TITLE = "資料名";
const TITLE_COVER = "資料名（表紙用。\n2行にするときは改行）";
const SUBTITLE = "公開調査◯件にもとづく調査報告";
const CLIENT = "◯◯ご担当者様向け";
const DATE = "2026年◯月◯日";
const FOOTER = "フッターに出す短い資料名";
// 作成者の呼称。会社の資料は「当社」、執筆者名で出す資料は「筆者」。ラベル・出所・注記はこの呼称でそろえる
const WHO = "当社";
const BY = "株式会社ギブリー";   // 表紙の名義。執筆者名で出すなら氏名
const COVER_STAMP = "";          // 表紙のラベル（「草案」など）。不要なら空

// ---- 出典。登録順が巻末の番号になる。本文は番号ではなくキーで参照する（並べ替えても番号がずれない）
const REFS = [];
let GRP = "";
const grp = g => { GRP = g; };                       // 以後に登録する出典の区分（巻末の表の区切りと内訳の図に使う）
const ref = (key, o) => { REFS.push(Object.assign({ key, used: [], grp: GRP }, o)); };
const nOf = key => { const i = REFS.findIndex(r => r.key === key); if (i < 0) throw new Error("出典のキーがありません: " + key); return i + 1; };
// 現在どのページを書いているか。pages/*.js が、ページごとに X.at("PG のキー") で知らせる。
// c() と src() は、参照された出典の used にそのページを記録する（巻末の「使用ページ」が自動で入る）
let CUR = null;
const at = key => { CUR = key; return key; };
const touch = k => { const r = REFS[nOf(k) - 1]; if (CUR && !r.used.includes(CUR)) r.used.push(CUR); };
const c = (...keys) => { keys.forEach(touch); return "^^" + keys.map(k => nOf(k) + ")").join("") + "^^"; };   // 文中の上付きの番号
const src = (...keys) => { keys.forEach(touch); return "出所: " + keys.map(k => REFS[nOf(k) - 1].short + "^^" + nOf(k) + ")^^").join("、"); };
const refGroups = () => { const m = []; REFS.forEach(r => { const g = m.find(x => x.label === r.grp); if (g) g.n++; else m.push({ label: r.grp, n: 1 }); }); return m; };

grp("公開調査");
ref("sample_survey", { short: "発行元の略称", org: "発行元", title: "資料名", meta: "公表日。調査の時期・対象・回答数", url: "https://example.com/" });

// ページ番号（表紙と章扉を含む）とタイトルに含まれるはずの文字列。build.js がずれを検出する
const PG = { summary: 2, tree: 3, sample: 5, limits: 7, refs: 8 };
const PG_TITLE = { summary: "要旨", tree: "論点構造", sample: "推移", limits: "限界", refs: "出典" };
const CHAPTERS = ["章1の名称", "章2の名称", "補足（データの限界・出典）"];
const TR = ["（1）章1の名称", "（2）章2の名称", "（3）補足"];

// ---- 公表値（出典のキーを書く）
const trend = { cats: ["2025年\n5月", "2025年\n10月", "2026年\n2月"], months: [0, 5, 9], values: [21.3, 31.1, 44.8] }; // sample_survey

// ---- 算出（公表値からの計算。式を追えるように書く）
const calc = { delta: +(trend.values[2] - trend.values[0]).toFixed(1) };

// ---- 仮説と判定。rule は数値を見る前に書いた判断基準（設計書 §2 と同じ文）。verdict は 支持・不支持・一部・未確認
const HYP = {
  // H1: { text: "仮説を言い切りで", rule: "何がどうなっていれば支持か（数値で）", verdict: "支持", result: "判定結果と数値" },
};

// ---- 課題仮説。s は評価（0〜4）の配列。評価基準の定義は設計書 §4
const ISSUES = [
  // { id: "A1", grp: "区分", text: "課題仮説を体言止めで", basis: "根拠となる数値の説明", s: [4, 3, 2] },
];

module.exports = { TITLE, TITLE_COVER, SUBTITLE, CLIENT, DATE, FOOTER, WHO, BY, COVER_STAMP, REFS, ref, grp, nOf, c, src, at, refGroups, PG, PG_TITLE, CHAPTERS, TR, trend, calc, HYP, ISSUES };
