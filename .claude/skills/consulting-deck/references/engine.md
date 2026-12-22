# 描画エンジンの API

`assets/consul.js`（基本の部品・ページ・表）、`assets/consul-charts.js`（チャート）、`assets/consul-figures.js`（構造の図）。
チャートも表も画像にせず、図形と文字で描く。座標はインチ、スライドは 13.333 × 7.5。

```js
const { createDeck } = require(SKILL + "/assets/consul.js");
const D = createDeck({ title: "資料名", theme: "navy", footerLabel: "フッターの資料名" });
const s = D.page({ tracker: "（1）章名", title: "体言止めのタイトル", lead: "結論を2〜3文で書きます。", source: "出所: …", notes: ["注"], stamp: "提案", legend: [{ label, color }] });
const b = D.body(s);                       // 本文に使える箱 { x, y, w, h }
const [L, R] = D.cols(b, [5, 7], 0.24);    // 左右に分ける
const lb = D.band(s, L, "見出し帯");       // 帯を描き、その下の箱を返す
D.hbars(s, lb, { … });
await D.save("out/deck.pptx");             // pptx と *.ledger.json・*.storyline.txt を書く
```

## createDeck の引数

`title`・`theme`（navy・purple・brown・givery・deca）・`font`（既定 Noto Sans JP）・`footerLabel`・`marginX`・`assetDirs`（画像を探すフォルダ）・`colors`（色の上書き）・`quiet`

`D.TH` に色（`ink`・`sub`・`mute`・`rule`・`accent`・`accent2`・`accent3`・`tint`・`tint2`・`panel`・`panel2`・`gray`・`gray2`・`gray3`・`hot`・`hotTint`・`warn`・`warnTint`・`black`・`white`）、`D.FS` に文字サイズが入っている。
色を渡す所には、色の名前（`"accent"` など）も使える。基本の図形（`rect`・`oval`・`seg`・`poly`）と `T` の `fill`・`line`・`color` も同じ。

画像（ロゴ・実画面）は、`assetDirs` に渡したフォルダ、Skill の `assets/` の順に探す。
starter の `build.js` は、案件フォルダの `assets/` を `assetDirs` に渡している。同梱のロゴは `"brands/copilot.png"` のように書く。

## ページ

| 関数 | 内容 |
|---|---|
| `page({ tracker, title, lead, source, notes, stamp, legend })` | 本文ページ。`lead` を省くとタイトルが結論の文になる（2行まで） |
| `body(s)` | 本文に使える箱 |
| `cover({ client, title, subtitle, date, by, stamp })` | 表紙 |
| `divider({ items, at })` | 章扉。`at` 番目を帯で示す |
| `save(path)` | 書き出し。エンジンの警告は `ledger.warnings` に残る |

## 文字

`T(s, box, content, opts)`。`content` は文字か、段落の配列。

- 行頭の記法：`- `（箇条書き）、`-- `（2段目）、`# `（小見出し）、`> `（強調色の太字の行）
- 文中の印：`**太字**`、`==強調色==`、`!!赤!!`、`^^上付き^^`、`~~薄い字~~`
- 段落を個別に指定するとき：`{ text, size, bold, color, gap, align }`
- `opts`：`size`・`bold`・`color`・`fill`・`line`・`lw`・`align`・`valign`・`ls`（行送りの倍率）・`gap`（段落の間・pt）・`inset`
- 見積もり：`estH(content, size, 幅)`（高さ）、`fitSize(content, box, max, min)`（収まる最大の文字サイズ）、`textW(str, size)`、`linesOf`

## 図形と小さい部品

`rect`・`oval`・`dot`・`seg`・`elbow`（折れ線の矢印。`mode`・`midX`）・`poly`・`blockArrow`・`flowR`・`flowD`（区画の間の三角）・
`chevron`（矢羽根）・`pentaD`（下向きの五角形）・`arcBand`（円弧の帯）・`bracketV`・`bracketH`（かっこ）・`hrule`・`vrule`

`box`（中央に文字を置くボックス）・`chip`（ラベル）・`badge`（丸い番号）・`vlabel`（縦書き）・`harvey`（0〜4）・`kpi`（大きい数字。`label`・`value`・`unit`・`note`）・
`legend`・`callout`（注釈＋引き出し線）・`img`・`logoRow`（面積をそろえたロゴの列）・`shot`（画面の画像＋キャプション＋番号）

## レイアウト

| 関数 | 戻り値 |
|---|---|
| `cols(b, 比の配列, gap)`・`rows(b, 比の配列, gap)` | 箱の配列 |
| `inset(b, 左, 上, 右, 下)` | 内側の箱 |
| `cutTop`・`cutBottom`・`cutLeft`・`cutRight(b, 大きさ, gap)` | 2つの箱。`cutTop` は [切った上, 残り]、`cutBottom` は [残り, 切った下]、`cutLeft` は [切った左, 残り]、`cutRight` は [残り, 切った右] |
| `band(s, b, 見出し, { level })` | 帯の下の箱。`level` は 1（黒）・2（灰）・`"accent"`・`"tint"` |
| `head(s, b, 見出し)` | 見出し（太字＋下線）の下の箱 |
| `panel(s, b, { tag, title, body })` | 灰色のパネル（読み取れる点・留意点） |
| `sowhat(s, b, 文, { label })` | 下端の示唆バー |

## ラベル付きの行：`labelRows(s, b, sp)`

```js
D.labelRows(s, b, {
  heads: ["確認できた数字", "求められること"], labelHead: "段階", labelW: 1.2, colRatios: [1.15, 1],
  rows: [{ group: "親ラベル", label: "① 掲載・更新", tone: "accent2", cells: ["…", "…"] }, …],
  style: "box",        // "box"（白地＋枠）・"panel"（灰色のパネル）・"tint"・"none"
  shape: "penta",      // 番号付きの五角形の手順にする
  size: 8.5, labelSize: 9.5, maxStretch: 2.4, maxSize: 9.5, grow: false, vertical: true, gapY, pad, valign,
});
```

同じ `group` が続く行は、縦書きの親ラベルでまとめる。余白があれば行を伸ばし（`maxStretch`）、文字を大きくする（`maxSize`。止めるなら `grow: false`）。
文字サイズは自動で調整される。枠に収まらなければ `size` から 0.5pt ずつ下げ、余白があれば `maxSize`（既定は `size` + 1）まで上げる。
隣のページと文字サイズをそろえたいときは、`size` と `maxSize` を同じ値にする。ほかに `groupW`・`gapY`・`pad`・`minRowH` がある。

## 表：`table(s, b, sp)`

```js
const tb = D.table(s, b, {
  cols: [{ head: "調査", w: 1.75, bold: true }, { head: "利用率（%）", w: 2.35, max: 100 }, { head: "確認", w: 0.45, align: "center" }],
  groups: [{ from: 4, to: 6, label: "評価（塗りが多いほど高い）" }],
  rows: [ ["**総務省**^^7)^^", { bar: 91.7, label: "91.7" }, { chip: "一次" }], { cells: […], fill: "tint", sep: "solid" } ],
  size: 8.5, valign: "middle", closeRule: true, maxStretch: 1.6, gapX: 0.1,
});
// tb = { y, size, headSize, cols, rowH, rowY }。行や列の座標に注釈を追加できる
```

セルに置けるもの：文字、段落の配列、`{ text, bold, color, fill, align }`、`{ bar, label, tone, labelIn }`（棒）、`{ harvey: 0〜4 }`、
`{ chip, chipFill, chipColor, chipLine, text }`（ラベル）、`{ logo }`・`{ logos }`、`{ num, unit, note }`（数字）、`{ badge, badgeFill, text }`

- 列の見出しは自動では縮まない。狭い列では1行5字ほどで折れるので、切りたい所に `\n` を入れる（例：`"コードなし\nで作成"`）
- 行の高さは `padY`（セルの上下の余白。既定 0.06）と `minRowH`（既定 0.28）で決まる。行数が多い表は両方を下げる（出典一覧は `padY: 0.02, minRowH: 0.2`）
- 行の高さをそろえたいときは、`minRowH` を上げて `maxStretch` を下げる（例：`minRowH: 0.62, maxStretch: 1.3`）
- 行は `{ cells, fill, sep }` でも書ける。`fill` は行の塗り（選んだ行の強調）、`sep` は下の線（`"solid"`・`"dot"`・`"none"`）。区分の変わり目を実線にする
- `{ logo, text }` は、ロゴを文字の上に配置する。高さは `logoH`
- `headStyle: "band"` で、見出しを黒の帯にする。列の見出しが主役の表に使う

## チャート（`consul-charts.js`）

どれも `title`・`sub`・`caption` を受ける。戻り値にデータの座標を出す関数が入っているので、注釈を重ねられる。

| 関数 | 主な引数 |
|---|---|
| `hbars` 横棒 | `items:[{ label, value, tone, bold, mute, sep, text, range:[下限, 上限] }]`・`focus`・`bracket:{ from, to, value, label }`・`ref:{ value, label }`・`band:{ from, to, label, tone }`・`fmt`・`grid`・`labelW`・`maxPitch`・`barH` |
| `bars` 縦棒 | `cats`・`series:[{ name, values, tone }]`・`stacked`・`highlight`・`deltas:[{ from, to, label, lift }]`・`max`・`ticks`・`digits`・`topPad` |
| `vbars` 少数の縦棒 | `items:[{ label, value, text, tone, bold }]`・`delta:{ from, to, label, tone, side, x }`・`max`・`digits`・`valueSize`・`barW` |
| `lines` 折れ線 | `cats`・`xs`（横の位置。月数などに比例させる）・`series:[{ name, values, tone, dash, labels, labelPos }]`・`bands:[{ from, to, label }]`・`endLabels`・`legend`・`padX`・`topPad` |
| `dumbbell` 2時点の差 | `items:[{ label, from, to, tone, bold, fill }]`・`fromLabel`・`toLabel`・`cols:[{ head, fmt }]`・`colW`・`maxPitch` |
| `stack100` 100%積み上げ | `rows:[{ label, segs:[{ v, color }] }]`・`legend`・`brackets:[{ row, from, to, label, side }]`・`barH`・`labelW` |
| `scatter` 散布図 | `points:[{ x, y, label, tone, dx, dy, lw, align }]`・`hband`・`refLines:[{ p1, p2, label, at, dx, dy }]`・`groups`・軸の範囲とラベル |
| `deltaV`・`deltaH` | 差分の矢印を単独で置く。`deltaV(s, x, y1, y2, label, { tone, side, guide1, guide2 })` は、矢印の先端が `y2` に向く |

使い分けと補足。

- `hbars` の `band` は、値の範囲を薄い帯で塗る（自社の価格帯、目標の範囲）。`range` を持つ項目は、0 からの棒ではなく下限から上限までの枠だけの棒になる（為替で幅が出る値など）。値のラベルは `text` で上書きできる（`"22米ドル"`）。桁区切りは `fmt: v => v.toLocaleString("en-US")`。`grid: "axis"` は目盛り線をやめて軸だけにする
- `vbars` は、値のラベルを文字で書ける縦棒（`text: "25未満"` のような、不等号付きの公表値）。`delta` で2本の上端を矢印で結ぶ。離れた棒を結ぶときは、矢印が `to` の棒の手前の隙間に出るので、`delta.x` と `side` で位置を合わせる。系列が複数あるとき、積み上げるときは `bars`
- `lines` の `labels: "ends"` は、系列の始点どうしが近いとラベルが重なる。`"none"` にして、戻り値の `X`・`Y` で必要な点にだけ `T` で置く
- `lines` の右端の系列名は `endLabels: false` で消せる。凡例を上に出すなら `legend: true`

## 構造の図（`consul-figures.js`）

| 関数 | 引数 |
|---|---|
| `issueTree(s, b, { root, branches:[{ label, leaves:[{ label, cells }] }], cols, heads, rootW, branchW, leafW, size, gap, maxStretch })` | 論点ツリー。右側は `table` と同じ列。判定結果の列はラベル付きのセル（`{ chip: "支持", text }`）にする |
| `processMatrix(s, b, { steps, rows:[{ label, sub, tone, cells }], labelW, colRatios })` | 工程 × レイヤー。セルは文字、`{ kpi, logos, bars, cards:[{ id, text, tone:"hot" }], body }` |
| `mapping(s, b, { heads, groups:[{ issues, cat, items }], outs:[{ no, title, body, next, from, slot, tone }], widths, maxPillH, outH })` | 課題 → 打ち手 → 方向性。`from` は打ち手の ID、`slot` は幹の位置。`maxPillH` は打ち手の高さの上限（既定 0.44）、`outH` は方向性ボックスの高さの上限（既定 1.35） |
| `matrix2x2(s, b, { xLabel, yLabel, xLo, xHi, yLo, yHi, quads, points:[{ x, y, n, label, tone, left }] })` | 2×2。`quads` は左上・右上・左下・右下の順。`x`・`y` は 0〜1 |
| `gantt(s, b, { cols, spans, groups:[{ label, tone, rows:[{ label, bars:[{ from, to, label, tone }], marks:[{ at, label, left }] }] }], labelW })` | 工程表。`from`・`to`・`at` は列の番号（小数可） |
| `cycle(s, b, { center, nodes:[{ label, tag, tone }], nodeW, nodeH, size, centerR, centerSize, start })` | 循環。箱と矢印が重なるときは、`nodeW`・`nodeH` を小さくするか `centerR` を指定する |
| `screenMock(s, b, { bar, blocks:[{ key, kind:"ai"\|"result", label, lines, h }], notes:[{ at, text, tone }], noteW })` | 画面の模式図＋引き出しの注記 |
| `chevronRow`・`refList` | 矢羽根の列、段組みの出典 |

## 点検用の記録（ledger）

`save()` は pptx と同じフォルダに `*.ledger.json` を出力する。`scripts/check_deck.py` はこのファイルを読む。

- ページごとに、タイトル・リード文・出所・注記・ラベル・図の種類・画像の点数を記録する
- `texts` には、`T` で置いた本文の文字を1行ずつ記録する（文体の検査用）。`r` は部品の種類で、`body`（本文）・`band`（見出し帯）・`sowhat`（示唆バー）・`chart`（グラフの軸と値。文体の検査では対象外）のいずれか
- `bl` は「太字の短句。説明」の形の行、`nl` は同じ箱の中で次の行へ続く行（ラベルの改行など。助詞止めの検査では対象外）
- タイトル・リード文・注記・ページ番号など、`page()` が描く文字は `texts` に入れない（別の項目に記録済み）

## 実行時の注意

- 図が枠に収まらないと `[warn]` が出る。出たら文言を削るか、区画の比率を変える
- `mapping` の方向性のボックスは、本文が入らないと 7pt で止まって `[warn]` を出す。`outH` を上げるか、文を削る。下端に示唆バーを置くとボックスが縮むので、対応図のページでは示唆バーを付けないほうが収まる
- `blockArrow(s, 箱, "right", { fill })` の向きは3つ目の引数。`flowD(s, 箱)` は区画間に置く下向きの三角
- Skill を `~/.claude/skills/consulting-deck` 以外に置いたときは、環境変数 `CONSUL_SKILL` に Skill の場所を渡す（`build.js` と `render.sh` が読む）
- 文字の箱は余白 0。箱の内側の余白は `inset` で取る
- 線を消すときは `line` を書かない。`{ none: true }` は黒枠になる
- 表や行の高さは、文字幅の見積もり（全角 1em・数字 0.56em）から出している。フォントを替えると折り返しがずれる
- Keynote で PDF にして確認する。Google スライドでは、行送りと custGeom の表示を別途確認する
