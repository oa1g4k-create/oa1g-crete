#!/usr/bin/env python3
"""ビルドしたデッキを、Skill のルールに沿って点検する。
使い方: python3 check_deck.py OUT/deck.ledger.json [OUT/deck.measure.json]
- ledger は consul.js の save() が pptx と同じフォルダに出力する
  （タイトル・リード文・出所・注記・ラベル・図の種類、スライドに置いた本文の文字 texts）
- measure は scripts/measure_pdf.py --json の出力（文字数・図形数・文字サイズ・インク率）
検査項目:
  構成  タイトルが体言止めか／リード文が敬体で2〜4文か／出所・図・ラベルがあるか／密度が目安の範囲か
  文体  翻訳調・定型句／機械的な和語化（「の」の連鎖・直訳の和語・資料に合わない和語）／タイトルの「と、」／
        リード文1文目の作業報告／助詞止め／「太字の短句。説明」の反復／特定語彙の集中／対比（〜ではなく）の多用／
        表記ゆれ／示唆バーの文体の混在
  検査しないもの  リード文の数値と本文の数値の不一致（目視で確認する）
文体の検査は、禁止語を和語へ機械的に置き換えた文体を見つけるためのもの。
語を追加するときは references/storyline.md §10 の対応表も同時に更新する。
終了コード: ERROR があれば 1
"""
import sys, json, re, statistics

# 密度の目安（実測から。references/anatomy.md）
DENSITY = dict(chars=(550, 1400), drawings=(30, 999), blocks=(18, 999), ink=(18.0, 60.0), pt_p10_min=7.0)

# 名詞を「の」で4つ以上つないだ連鎖。途中に格助詞を含むもの、「のみ」「ので」などは数えない
_SEG = r"[^\s、。・（）「」がをはにでともへや]+"
CHAIN = r"(?:" + _SEG + r"の(?![みでにはがをもか])){3,}" + _SEG

# (正規表現, 指摘)。タイトル・リード文・注記・本文を対象に、1ページにつき1パターン1回だけ指摘する
PHRASES = [
    # 翻訳調・定型句
    (r"することができ", "「〜できます」に"),
    (r"を行(う|い|っ)|を実施(する|し)", "動詞そのものに（確認を行う → 確認する）"),
    (r"において|における|に関して|という点で", "「〜で」「〜の」「〜は」で足りないか"),
    (r"ではなく、.{0,40}(です|ます)。", "「〜ではなく〜です」の対比。言い切りに直せないか"),
    (r"重要なのは|結論から言うと|と言えるでしょう|ぜひ|お役に立て", "定型句"),
    (r"単なる", "「単なる〜ではない」"),
    (r"レバレッジ|ロバスト|ドラスティック|アプローチ", "言い換えられるカタカナ語"),
    (r"激変|革命|劇的|圧倒的", "誇張。数値で示す"),
    # 機械的な和語化（ルールの禁止語を、和語や別の定型表現へ置き換えただけの文体）
    (r"買い手|売り手", "「導入企業」「顧客」「提供側」に"),
    (r"の側(?![面近])", "「〜の側」。対比の言い換えとして多用しない（部門・企業などの名詞で書く）"),
    (r"物差し|見直しの線|評価の課題|後悔を小さく|業務の文脈", "直訳・浮いた和語。評価指標／見直し基準／評価ベンチマーク／リグレット／業務知識に"),
    (r"(?<![一-龥])道具|(?<![一-龥])回路|(?<![一-龥ァ-ヶ])器(?![一-龥])|紙面|(?<![一-龥])札(?![一-龥])", "資料のトーンに合わない和語。ツール・基盤／改善サイクル／スライド／ラベルに"),
    (r"に根がある|根は、|そのものになる|両立の道|選ぶ理由になる", "格言調の締め。具体的な構造や実務上の帰結で言い切る"),
    (r"できる状態|先に(?:要る|決める|進める)", "AI 構文（tone.md §4-2）。行為か数値で書く"),
    (r"問い(?!合わせ)", "翻訳調。検討テーマ／論点／確認事項に（tone.md §4-2）"),
    (CHAIN, "「の」で4つ以上つないでいる。複合名詞にするか、動詞にほどく"),
]
NOUN_END_NG = re.compile(r"(です|ます|ました|でした|ません|である|だ|する|した|している|れる|なる|ある|いる|ない|。)$")
# 作成者の呼称は、会社の資料が「当社」、執筆者名で出す資料が「筆者」（data.js の WHO）
PROPOSAL = re.compile(r"提案|仮説|(当社|筆者)の(評価|整理|見立て)")
# リード文の1文目が作業報告で終わる形
# タイトルの「Aと、B」。並列の間の読点だけを拾い、条件の「〜すると、」は拾わない（終止形の語尾で見分ける）
TITLE_TO = re.compile(r"(?<![るうくぐすつぬぶむいただ])と、")
PROCEDURE_LEAD = re.compile(r"(分け|照らし|整理し|評価し|まとめ|挙げ|示し)ま(した|す)。$")
# 助詞止め（動詞や名詞を省いて、助詞で終えた行）
PARTICLE_END = re.compile(r"(?:に|へ|から)$")
# 副詞、および範囲・起点を表す「〜から」（4月から・月5万円から）は対象外
PARTICLE_OK = re.compile(r"(?:さらに|とくに|特に|主に|同時に|すでに|既に|次に|ために|ように|順に|別に|これから|[0-9０-９][^\s、。]{0,6}から|(?:月|年|日|期|円|社|件|名|人|本|回|倍|点|時点|以降|開始|初日|当初)から)$")
# デッキ全体での語彙の集中。(表示名, 正規表現, 本文1ページあたりの上限, 最低回数)
OVERUSE = [
    ("確かめる", r"確かめ", 0.3, 6),
    ("要る", r"(?<![必重主概需不])要(?:る|り|ら|っ)", 0.15, 4),
    ("型（単独の語として）", r"(?<![一-龥ァ-ヶーA-Za-z0-9])型(?!名|番|式|紙|枠|落ち|崩れ|破り)", 0.5, 10),
    ("照らす", r"照ら(?:し|す)", 0.1, 3),
    ("〜を当てる", r"[をに]当て(?:る|て|た|ま)", 0.15, 4),
    ("〜の側", r"の側(?![面近])", 0.1, 3),
    ("〜ではなく（対比）", r"ではなく", 0.1, 3, "否定からの言い直しを減らし、結論を言い切る"),
]
# 表記ゆれ（どちらかにそろえる）
VARIANTS = [
    ("くり返し", r"くり返", "繰り返し", r"繰り返"),
    ("分かる", r"分か[らりるっ]", "わかる", r"わか[らりるっ]"),
    ("すべて", r"すべて", "全て", r"全て"),
    ("さまざま", r"さまざま", "様々", r"様々"),
]
POLITE_END = re.compile(r"(です|ます|ました|でした|ません|ください)。?$")
POLITE_MID = re.compile(r"(です|ます|ました|でした|ません)。")


def sentences(t):
    return [x for x in re.split(r"(?<=。)", t.strip()) if x.strip()]


def main():
    if len(sys.argv) < 2:
        print(__doc__); sys.exit(2)
    led = json.load(open(sys.argv[1], encoding="utf-8"))
    mea = json.load(open(sys.argv[2], encoding="utf-8")) if len(sys.argv) > 2 else None
    rows = {r["page"]: r for r in mea["rows"]} if mea else {}
    out, err, warn = [], 0, 0

    def add(level, no, msg):
        nonlocal err, warn
        if level == "ERROR": err += 1
        else: warn += 1
        out.append(f"[{level}] {'全体' if no == 0 else 'p' + str(no)} {msg}")

    bodies = [p for p in led["pages"] if p.get("kind") == "body"]
    has_texts = any(p.get("texts") for p in bodies)
    deck_text, sowhat = [], {}
    for p in bodies:
        no, title, lead = p["no"], str(p.get("title", "")), str(p.get("lead", "") or "")
        t1 = title.replace("\n", "")
        notes = p.get("notes") or []
        body = [t for t in (p.get("texts") or []) if t.get("r") != "chart"]   # グラフの軸・値のラベルは文体の対象外
        is_ref = "出典" in title
        # タイトル
        if lead:
            if NOUN_END_NG.search(re.sub(r"[（(].*?[）)]$", "", t1)):
                add("ERROR", no, f"タイトルが体言止めになっていません：{t1}")
            if len(t1) > 32:
                add("WARN", no, f"タイトルが長い（{len(t1)}字）。1行に収まるか")
        if TITLE_TO.search(t1):
            add("WARN", no, f"タイトルの「Aと、B」。並列の間に読点を打たない：{t1}")
        # リード文
        if not lead:
            add("WARN", no, "リード文がありません（タイトル自体が結論の文なら可）")
        else:
            ss = sentences(lead)
            if ss and PROCEDURE_LEAD.search(ss[0].strip()) and not is_ref:
                add("WARN", no, "リード文の1文目が作業報告になっています。結論から書く")
            if not all(re.search(r"(です|ます|ました|でした|ません|ください)。$", x.strip()) for x in ss):
                add("ERROR", no, "リード文に、敬体（です・ます）で終わっていない文があります")
            if not 2 <= len(ss) <= 4:
                add("WARN", no, f"リード文が {len(ss)} 文（2〜4文が目安）")
            if len(lead) > 190:
                add("WARN", no, f"リード文が長い（{len(lead)}字。3行に収まるか）")
            if not re.search(r"[0-9０-９]", lead) and not PROPOSAL.search(lead) and not is_ref:
                add("WARN", no, "リード文に数値がありません（根拠の数値を1つは入れる）")
            ends = [re.search(r"(です|ます|ました|でした|ません)。$", x.strip()) for x in ss]
            ends = [e.group(1) for e in ends if e]
            if len(ends) >= 3 and len(set(ends)) == 1:
                add("WARN", no, f"文末が「{ends[0]}。」で {len(ends)} 回そろっています")
        # 出所・図・ラベル
        if not (p.get("source") or is_ref):
            add("ERROR", no, "出所がありません（自作の図も「出所: 当社作成」「出所: 筆者作成」と記載する）")
        if not p.get("exhibits"):
            add("ERROR", no, "図がありません")
        if PROPOSAL.search(lead) and re.search(r"提案します|(?<![0-9０-９つ個])仮説です|(当社|筆者)の(評価|仮説|整理|見立て)", lead) and not p.get("stamp"):
            add("WARN", no, "提案・仮説を述べていますが、右上のラベルがありません")
        # 文体（タイトル・リード文・注記・本文）
        if is_ref:
            continue   # 出典一覧は、資料名（固有名詞）が並ぶので文体の対象外
        text = "\n".join([title, lead] + list(notes) + [t["t"] for t in body])
        deck_text.append(text)
        chain_text = re.sub(r"この|その|あの|どの", "〓", text)   # 連体詞の「の」は連鎖に数えない
        for pat, why in PHRASES:
            hits = []
            for m in re.finditer(pat, chain_text if pat is CHAIN else text):
                if m.group(0)[:30] not in hits:
                    hits.append(m.group(0)[:30])
            if hits:
                add("WARN", no, f"言い回し「{'」「'.join(hits[:6])}」：{why}")
        # 助詞止め（本文の行。見出し帯、および同じ箱の中で次の行へ続く行は対象外）
        ends = []
        for t in body:
            if t.get("r") == "band" or t.get("nl"):
                continue
            s = re.sub(r"[）」。\s]+$", "", t["t"])
            if len(s) >= 4 and PARTICLE_END.search(s) and not PARTICLE_OK.search(s):
                ends.append(s[-12:])
        if ends:
            add("WARN", no, f"助詞止めが {len(ends)} 行（例：…{'／…'.join(ends[:3])}）。名詞で言い切るか、動詞まで書く")
        # 「太字の短句。説明」の反復
        nb = sum(1 for t in body if t.get("bl"))
        if nb >= 4:
            add("WARN", no, f"「太字の短句。説明」の行が {nb} 行。全行を同じ形にしない")
        # 示唆バー
        for t in body:
            if t.get("r") == "sowhat":
                s = t["t"].strip()
                sowhat.setdefault("敬体" if POLITE_END.search(s) or POLITE_MID.search(s) else "常体", []).append(no)
        # 密度
        r = rows.get(no)
        if r and not is_ref:
            for k, name in (("chars", "文字数"), ("drawings", "図形数"), ("blocks", "テキストブロック数"), ("ink", "インク率")):
                lo, hi = DENSITY[k]
                if r[k] < lo: add("WARN", no, f"{name}が少ない（{r[k]} < {lo}）。区画か考察の欄を追加できないか")
                if r[k] > hi: add("WARN", no, f"{name}が多い（{r[k]} > {hi}）。ページを分けるか")
            if r["pt_p10"] < DENSITY["pt_p10_min"]:
                add("ERROR", no, f"小さい文字が {r['pt_p10']}pt（下位10%の値。{DENSITY['pt_p10_min']}pt 未満は不可）")

    # デッキ全体
    stamps = sum(1 for p in bodies if p.get("stamp"))
    kinds = sorted({e for p in bodies for e in p.get("exhibits", [])})
    imgs = sum(p.get("images", 0) for p in bodies)
    print(f"本文 {len(bodies)} ページ／図の種類 {len(kinds)}（{'・'.join(kinds)}）／ラベル付き {stamps} ページ／画像 {imgs} 点")
    if rows:
        b = [rows[p['no']] for p in bodies if p['no'] in rows]
        med = lambda k: statistics.median(x[k] for x in b)
        print(f"中央値：文字数 {med('chars'):.0f}・テキストブロック数 {med('blocks'):.0f}・図形数 {med('drawings'):.0f}・インク率 {med('ink'):.1f}%・文字サイズ {med('pt_med'):.1f}pt")
    if not has_texts:
        add("WARN", 0, "ledger に本文（texts）がありません。現行の consul.js でビルドし直すと、本文の文体も検査できます")
    alltext = "\n".join(deck_text)
    for name, pat, rate, floor, *advice in OVERUSE:
        n, lim = len(re.findall(pat, alltext)), max(floor, round(rate * len(bodies)))
        if n > lim:
            add("WARN", 0, f"「{name}」が {n} 回（目安は {lim} 回まで）。" + (advice[0] if advice else "同じ語に寄せず、文脈に応じて使い分ける"))
    for na, pa, nb_, pb in VARIANTS:
        if re.search(pa, alltext) and re.search(pb, alltext):
            add("WARN", 0, f"表記ゆれ：「{na}」と「{nb_}」が混在しています")
    if len(sowhat) == 2:
        minor = min(sowhat, key=lambda k: len(sowhat[k]))
        add("WARN", 0, f"示唆バーの文体が混在しています（{minor}は p{'・p'.join(str(n) for n in sowhat[minor])}）")
    if imgs == 0:
        add("WARN", 0, "画像が 0 点です（ロゴ・実画面・模式図を図の中に入れられないか）")
    for w in led.get("warnings", []):
        add("WARN", 0, f"エンジンの警告：{w}")
    print("\n".join(out) if out else "指摘なし")
    print(f"ERROR {err}・WARN {warn}")
    sys.exit(1 if err else 0)


if __name__ == "__main__":
    main()
