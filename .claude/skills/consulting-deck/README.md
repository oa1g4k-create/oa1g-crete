# consulting-deck（調査報告・戦略提案型のデッキを作る Skill）

論点の分解、仮説と判断基準、検証、打ち手までのストーリーラインを先に作り、その後に図を選んで pptx を組む Skill です。
Claude Code で使います。

## 準備（初回だけ）

```bash
# 1. zip を展開してできた consulting-deck フォルダを、Claude Code の Skill の場所に置く
mkdir -p ~/.claude/skills && mv consulting-deck ~/.claude/skills/

# 2. 必要なものを入れる（Node.js と Python 3 が必要）
cd ~/.claude/skills/consulting-deck && npm install
python3 -m pip install pymupdf pillow
```

- フォントは Noto Sans JP を使います。入っていない場合は、先にインストールしてください
- PDF への書き出しは Mac の Keynote を使います。Keynote が無い環境では、pptx を PowerPoint などで開いて PDF にしてください

## 使い方

Claude Code を起動して、作りたい資料を伝えます。

> consulting-deck で、◯◯業界の AI 検索の利用状況について調査報告の資料を作って。受け手は◯◯様のマーケ責任者。

最初に、論点・仮説・判断基準の設計書が出てきます。ここを確認して OK を出すと、調査と作図に進みます。
数値を見てから基準を決めると結論に合わせてしまうため、この順番にしています。

## 注意

- ロゴと出典集は同梱していません。ロゴは案件フォルダの `assets/` に置いてください
- 載せる数値は、提出前に出典を自分で開いて確認してください
