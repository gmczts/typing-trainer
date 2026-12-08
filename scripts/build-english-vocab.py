#!/usr/bin/env python3
"""Build src/data/english-words.json (10,000 most frequent English words).

Sources:
  - ECDICT (MIT License): /home/ubuntu/lingua/data/dict/ecdict.csv
  - OpenCC dictionaries (Apache 2.0): /home/ubuntu/lingua/data/opencc/

Usage:
  python3 scripts/build-english-vocab.py [ecdict.csv] [opencc_dir]

Output format (compact columnar JSON, matching japanese-vocab.json):
  {
    "units": [{ "id", "title", "subtitle", "from", "count" }],
    "keys":  ["w", "p", "m", "d", "pos", "t", "x", "e", "ez"],
    "items": [[word, ipa, zh_tw, en_def, pos, badge, exchange_note, ex, ex_zh], ...]
  }
"""
import csv
import json
import os
import re
import sys
from typing import Dict, List, Optional, Tuple

DEFAULT_ECDICT = "/home/ubuntu/lingua/data/dict/ecdict.csv"
DEFAULT_OPENCC_DIR = "/home/ubuntu/lingua/data/opencc"

KEYS = ["w", "p", "m", "d", "pos", "t", "x", "e", "ez"]

# Core 20 image verbs preserved at indices 0..19 for 100% lossless SRS & deconstruction compatibility
CORE_20: List[Dict[str, str]] = [
    {"w": "make", "p": "/meɪk/", "pos": "v.", "m": "做；製造；使得；賺（錢）", "d": "to bring something into existence", "e": "I make coffee every morning.", "ez": "我每天早上都沖咖啡。"},
    {"w": "know", "p": "/noʊ/", "pos": "v.", "m": "知道；認識；懂得", "d": "to have settled knowledge in one's head", "e": "I know how to swim.", "ez": "我懂得怎麼游泳。"},
    {"w": "take", "p": "/teɪk/", "pos": "v.", "m": "拿；帶走；花（時間）；搭（車）", "d": "to pull something from over there to over here", "e": "I take the subway to work.", "ez": "我搭捷運去上班。"},
    {"w": "get", "p": "/ɡɛt/", "pos": "v.", "m": "得到；拿到；變得；到達", "d": "to come into possession or reach a state", "e": "Did you get my message?", "ez": "你收到我的訊息了嗎？"},
    {"w": "give", "p": "/ɡɪv/", "pos": "v.", "m": "給；遞出；提供；付出", "d": "to hand something outward from yourself to another", "e": "Please give me a minute.", "ez": "請給我一分鐘。"},
    {"w": "do", "p": "/duː/", "pos": "v.", "m": "做；處理；執行；完成", "d": "to step in and handle an existing task", "e": "I will do the dishes tonight.", "ez": "今晚我來洗碗。"},
    {"w": "put", "p": "/pʊt/", "pos": "v.", "m": "放；擺；置於；表達", "d": "to place something onto a specific spot", "e": "Put the keys on the table.", "ez": "把鑰匙放在桌上。"},
    {"w": "set", "p": "/sɛt/", "pos": "v.", "m": "設定；放妥；固定；日落", "d": "to place firmly into a ready, fixed position", "e": "Let's set an alarm for seven.", "ez": "我們設個七點的鬧鐘吧。"},
    {"w": "keep", "p": "/kiːp/", "pos": "v.", "m": "保持；留住；繼續；守住", "d": "to hold a state or object so it does not slip away", "e": "Keep the door closed, please.", "ez": "請讓門保持關著。"},
    {"w": "hold", "p": "/hoʊld/", "pos": "v.", "m": "握住；承載；舉行；暫停", "d": "to grip firmly in hand and support its weight", "e": "Hold my bag for a second.", "ez": "幫我拿一下包包。"},
    {"w": "run", "p": "/rʌn/", "pos": "v.", "m": "跑；運轉；經營；流淌", "d": "to move continuously forward along a track", "e": "This server can run all night.", "ez": "這台伺服器可以整晚穩定運轉。"},
    {"w": "turn", "p": "/tɜːrn/", "pos": "v.", "m": "轉彎；翻面；變成；輪到", "d": "to pivot around a center and change direction", "e": "Turn left at the next corner.", "ez": "在下一個轉角左轉。"},
    {"w": "break", "p": "/breɪk/", "pos": "v.", "m": "打破；中斷；故障；休息", "d": "to snap a continuous whole apart into pieces", "e": "Let's take a short break.", "ez": "我們稍微休息一下吧。"},
    {"w": "bring", "p": "/brɪŋ/", "pos": "v.", "m": "帶來；引起；促使", "d": "to carry something along toward where the speaker is", "e": "Don't forget to bring your umbrella.", "ez": "別忘了帶傘過來。"},
    {"w": "come", "p": "/kʌm/", "pos": "v.", "m": "來；抵達；變成；出現", "d": "to move toward the speaker's anchor point", "e": "Come over whenever you're free.", "ez": "你隨時有空都可以過來。"},
    {"w": "go", "p": "/ɡoʊ/", "pos": "v.", "m": "去；離開；進展；運行", "d": "to move away from here toward another point", "e": "Everything will go smoothly.", "ez": "一切都會順利進行。"},
    {"w": "see", "p": "/siː/", "pos": "v.", "m": "看見；明白；會面", "d": "for an image to enter your eyes and register", "e": "Now I see what you mean.", "ez": "我現在明白你的意思了。"},
    {"w": "look", "p": "/lʊk/", "pos": "v.", "m": "看；望向；尋找；看起來", "d": "to aim your gaze intentionally toward a target", "e": "Look at that sunset.", "ez": "看那道夕陽。"},
    {"w": "feel", "p": "/fiːl/", "pos": "v.", "m": "感覺；摸起來；覺得", "d": "to touch with skin or senses and receive an impression", "e": "I feel much better today.", "ez": "我今天感覺好多了。"},
    {"w": "let", "p": "/lɛt/", "pos": "v.", "m": "讓；允許；放手；出租", "d": "to lift the barrier and allow something to happen", "e": "Let me think about it.", "ez": "讓我想一下。"},
]

# Manual high-polish overrides for top function words whose raw ECDICT glosses have quirks
FUNCTION_WORD_OVERRIDES: Dict[str, Tuple[str, str, str]] = {
    "the": ("art. 這、那（定冠詞）", "definite article specifying a known noun", "art."),
    "a": ("art. 一個、任一（不定冠詞）", "indefinite article used before a singular noun", "art."),
    "an": ("art. 一個、任一（母音前不定冠詞）", "indefinite article used before a vowel sound", "art."),
    "be": ("v. 是；存在；處於", "to exist, occur, or have a specified state", "v."),
    "and": ("conj. 和、與、而且", "used to connect words, phrases, or clauses", "conj."),
    "of": ("prep. ……的、屬於、由……構成", "expressing belonging, origin, or relation", "prep."),
    "to": ("prep. 到、向、朝著；inf. 不定詞標記", "expressing direction, recipient, or infinitive", "prep."),
    "in": ("prep. 在……裡面、在……期間；adv. 進入", "inside a place, period, or state", "prep."),
    "it": ("pron. 它、這件事", "pronoun referring to a thing or situation", "pron."),
    "is": ("v. 是（be 的第三人稱單數現在式）", "third-person singular present of be", "v."),
}

PROPER_NOUN_NOISE_RE = re.compile(
    r"(?:人名|男子名|女子名|姓氏|地名|王朝|郡$|州名|國名|城市名|市名|河流名|山脈名)"
)
# Taiwan terminology refinements applied after OpenCC STPhrases + STCharacters + TWVariants
TW_PHRASE_FIXES: List[Tuple[str, str]] = [
    ("信息", "資訊"),
    ("軟體", "軟體"),
    ("軟件", "軟體"),
    ("硬件", "硬體"),
    ("網絡", "網路"),
    ("默認", "預設"),
    ("視頻", "影片"),
    ("博客", "部落格"),
    ("數據庫", "資料庫"),
    ("數據", "資料"),
    ("服務器", "伺服器"),
    ("屏幕", "螢幕"),
    ("鼠標", "滑鼠"),
    ("內存", "記憶體"),
    ("芯片", "晶片"),
    ("激光", "雷射"),
    ("打印機", "印表機"),
    ("打印", "列印"),
    ("光盤", "光碟"),
    ("硬盤", "硬碟"),
    ("人工智能", "人工智慧"),
    ("質量", "品質"),
    ("聯繫", "聯絡"),
    ("聯繫人", "聯絡人"),
    ("計程車", "計程車"),
    ("出租車", "計程車"),
    ("公交車", "公車"),
    ("地鐵", "捷運"),
    ("自行車", "腳踏車"),
    ("土豆", "馬鈴薯"),
    ("西紅柿", "番茄"),
    ("獼猴桃", "奇異果"),
    ("酸奶", "優格"),
    ("方便麵", "泡麵"),
    ("空調", "冷氣"),
    ("程序員", "程式設計師"),
    ("計算機", "電腦"),
    ("賬戶", "帳戶"),
    ("賬號", "帳號"),
    ("賬單", "帳單"),
    ("記錄", "紀錄"),
    ("計劃", "計畫"),
    ("藉口", "藉口"),
    ("借口", "藉口"),
    ("隻", "只"),
]


class OpenCCConverter:
    """Pure-Python max-match OpenCC s2tw converter (zero external deps)."""

    def __init__(self, opencc_dir: str) -> None:
        self.phrases: Dict[str, str] = {}
        self.chars: Dict[str, str] = {}
        self.tw_variants: Dict[str, str] = {}
        self.max_phrase_len = 1

        self._load_table(os.path.join(opencc_dir, "STPhrases.txt"), self.phrases)
        self._load_table(os.path.join(opencc_dir, "STCharacters.txt"), self.chars)
        self._load_table(os.path.join(opencc_dir, "TWVariants.txt"), self.tw_variants)
        if self.phrases:
            self.max_phrase_len = min(16, max(len(k) for k in self.phrases))

        # Patch common single-character pitfalls where first candidate is unusual in zh-TW
        self.chars["只"] = "只"
        self.chars["干"] = "乾"
        self.chars["后"] = "後"
        self.chars["面"] = "面"
        self.chars["发"] = "發"
        self.chars["里"] = "裡"
        self.chars["钟"] = "鐘"
        self.chars["松"] = "鬆"
        self.chars["复"] = "複"
        self.chars["冲"] = "沖"
        self.chars["斗"] = "鬥"
        self.chars["余"] = "餘"
        self.chars["谷"] = "谷"
        self.chars["系"] = "系"
        self.chars["台"] = "台"
        self.chars["占"] = "佔"
        self.chars["准"] = "準"
        self.chars["划"] = "劃"
        self.chars["伙"] = "夥"
        self.chars["签"] = "簽"
        self.chars["脏"] = "髒"
        self.chars["累"] = "累"
        self.chars["着"] = "著"

    @staticmethod
    def _load_table(path: str, target: Dict[str, str]) -> None:
        if not os.path.exists(path):
            raise FileNotFoundError(f"Missing OpenCC table: {path}")
        with open(path, encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if not line or line.startswith("#"):
                    continue
                parts = line.split("\t")
                if len(parts) < 2:
                    continue
                src = parts[0]
                # Take the first candidate when multiple variants are space-separated
                dst = parts[1].split(" ")[0]
                if src and dst:
                    target[src] = dst

    def convert(self, text: str) -> str:
        if not text:
            return ""
        # Pass 1: max-match phrases + single chars (S -> T)
        out: List[str] = []
        i = 0
        n = len(text)
        max_len = self.max_phrase_len
        phrases = self.phrases
        chars = self.chars
        while i < n:
            matched = False
            upper = min(max_len, n - i)
            for length in range(upper, 1, -1):
                seg = text[i : i + length]
                rep = phrases.get(seg)
                if rep is not None:
                    out.append(rep)
                    i += length
                    matched = True
                    break
            if not matched:
                ch = text[i]
                out.append(chars.get(ch, ch))
                i += 1
        trad = "".join(out)

        # Pass 2: Taiwan variants (T -> TW)
        tw_map = self.tw_variants
        trad = "".join(tw_map.get(c, c) for c in trad)

        # Pass 3: Taiwan phrase refinements
        for src, dst in TW_PHRASE_FIXES:
            if src in trad:
                trad = trad.replace(src, dst)
        return trad


DOMAIN_TAG_RE = re.compile(
    r"^(?:[a-zA-Z]+\.\s*)?\[(?:计|法|机|医|化|经|电|建|矿|军|生|农|体|音|哲|心|数|物|地|天|纺|印|商|航|邮|林|渔|史|政|宗|文|语|剧|摄|人名|网络|拉|德|西|意|俄|日|希|荷|葡|阿|澳|美|英|苏|爱|古|俚|口|谑|废|罕)\]"
)
INLINE_DOMAIN_TAG_RE = re.compile(
    r"\[(?:计|法|机|医|化|经|电|建|矿|军|生|农|体|音|哲|心|数|物|地|天|纺|印|商|航|邮|林|渔|史|政|宗|文|语|剧|摄|人名|网络)\]\s*"
)
POS_PREFIX_RE = re.compile(
    r"^(n|vt|vi|v|a|adj|adv|prep|conj|pron|aux|art|num|int|interj|det|abbr|pl)\.\s*",
    re.IGNORECASE,
)


def normalize_pos_token(raw: str) -> str:
    r = raw.lower().rstrip(".")
    if r in ("vt", "vi", "v"):
        return "v."
    if r in ("a", "adj"):
        return "adj."
    if r in ("int", "interj"):
        return "int."
    return f"{r}."


def extract_primary_pos(pos_field: str, cleaned_lines: List[str]) -> str:
    # Prefer the first explicit POS marker from cleaned translation lines
    for line in cleaned_lines:
        m = POS_PREFIX_RE.match(line)
        if m:
            return normalize_pos_token(m.group(1))
    # Fallback to ECDICT pos distribution field (e.g., "n:60/v:40")
    if pos_field:
        best_pos = ""
        best_pct = -1
        for part in pos_field.split("/"):
            if ":" in part:
                k, v = part.split(":", 1)
                if v.isdigit() and int(v) > best_pct:
                    best_pct = int(v)
                    best_pos = k.strip()
        if best_pos:
            return normalize_pos_token(best_pos)
    return ""


def truncate_clean(text: str, max_len: int) -> str:
    if len(text) <= max_len:
        return text
    cut = text[:max_len]
    for sep in ("；", "、", "，", ";", ","):
        idx = cut.rfind(sep)
        if idx >= int(max_len * 0.55):
            return cut[:idx].rstrip("；、，;, ")
    return cut.rstrip("；、，;, ")


def clean_translation(raw_tr: str, converter: OpenCCConverter) -> Tuple[str, str]:
    """Return (cleaned_zh_tw_gloss, primary_pos_tag)."""
    if not raw_tr:
        return "", ""
    # ECDICT stores literal "\n" inside CSV fields
    normalized = raw_tr.replace("\\r\\n", "\n").replace("\\n", "\n").replace("\r\n", "\n")
    raw_lines = [ln.strip() for ln in normalized.split("\n") if ln.strip()]

    general_lines: List[str] = []
    fallback_lines: List[str] = []
    for ln in raw_lines:
        if DOMAIN_TAG_RE.match(ln):
            stripped = INLINE_DOMAIN_TAG_RE.sub("", ln).strip()
            if stripped:
                fallback_lines.append(stripped)
        else:
            cleaned = INLINE_DOMAIN_TAG_RE.sub("", ln).strip()
            if cleaned:
                general_lines.append(cleaned)

    chosen = general_lines if general_lines else fallback_lines
    if not chosen:
        return "", ""

    pos = extract_primary_pos("", chosen)

    # Normalize punctuation & take up to 3 concise lines
    formatted: List[str] = []
    for ln in chosen[:3]:
        # Normalize "a. " -> "adj. " for reader clarity
        ln = re.sub(r"^a\.\s*", "adj. ", ln)
        ln = re.sub(r"\s*,\s*", "、", ln)
        ln = re.sub(r"\s*;\s*", "；", ln)
        ln = re.sub(r"\s+", " ", ln).strip()
        if ln:
            formatted.append(ln)

    joined = "；".join(formatted)
    trad = converter.convert(joined)
    trad = truncate_clean(trad, 72)
    return trad, pos


def clean_definition(raw_def: str) -> str:
    if not raw_def:
        return ""
    normalized = raw_def.replace("\\r\\n", "\n").replace("\\n", "\n").replace("\r\n", "\n")
    lines = [ln.strip() for ln in normalized.split("\n") if ln.strip()]
    for ln in lines:
        cleaned = re.sub(r"^[a-z]+\.\s*", "", ln).strip()
        if not cleaned or re.match(r"^See\s+", cleaned, re.IGNORECASE):
            continue
        cleaned = re.sub(r"\s+", " ", cleaned)
        return truncate_clean(cleaned, 76)
    return ""


def format_ipa(raw_ipa: str) -> str:
    s = raw_ipa.strip()
    if not s:
        return ""
    # Normalize Cyrillic schwa (U+04D9) to true IPA schwa (U+0259)
    s = s.replace("\u04d9", "ə").replace("'", "ˈ")
    # Keep first pronunciation if comma-separated variants exist
    if "," in s:
        s = s.split(",", 1)[0].strip()
    if not s:
        return ""
    if not (s.startswith("/") and s.endswith("/")):
        s = f"/{s.strip('/')}/"
    return s


def format_badge(oxford: bool, collins: int, tag_field: str) -> str:
    parts: List[str] = []
    if oxford:
        parts.append("Oxford")
    if collins >= 1:
        parts.append(f"★{collins}")
    if len(parts) < 2 and tag_field:
        tags = set(tag_field.lower().split())
        for key, label in (
            ("ielts", "IELTS"),
            ("toefl", "TOEFL"),
            ("gre", "GRE"),
            ("cet6", "CET-6"),
            ("cet4", "CET-4"),
        ):
            if key in tags:
                parts.append(label)
                break
    return " · ".join(parts[:2])


EXCHANGE_LABELS = [
    ("p", "過去式"),
    ("d", "過去分詞"),
    ("i", "現在分詞"),
    ("3", "三單"),
    ("s", "複數"),
    ("r", "比較級"),
    ("t", "最高級"),
]


def format_exchange(raw_exchange: str, headword: str) -> str:
    if not raw_exchange:
        return ""
    mapping: Dict[str, str] = {}
    for seg in raw_exchange.split("/"):
        if ":" not in seg:
            continue
        k, v = seg.split(":", 1)
        k = k.strip()
        v = v.strip()
        if k and v and k not in mapping:
            mapping[k] = v

    notes: List[str] = []
    for code, label in EXCHANGE_LABELS:
        val = mapping.get(code)
        if val and val.lower() != headword.lower():
            notes.append(f"{label} {val}")
    base = mapping.get("0")
    if not notes and base and base.lower() != headword.lower():
        notes.append(f"原形 {base}")
    return " · ".join(notes)


def main() -> None:
    ecdict_path = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_ECDICT
    opencc_dir = sys.argv[2] if len(sys.argv) > 2 else DEFAULT_OPENCC_DIR

    here = os.path.dirname(os.path.abspath(__file__))
    out_path = os.path.join(here, "..", "src", "data", "english-words.json")

    print(f"Loading OpenCC dictionaries from {opencc_dir} ...")
    converter = OpenCCConverter(opencc_dir)

    core_map = {c["w"]: c for c in CORE_20}
    core_ecdict: Dict[str, Dict[str, str]] = {}

    candidates: List[Tuple[float, str, Dict[str, str]]] = []
    seen_words = set(core_map.keys())

    print(f"Scanning {ecdict_path} ...")
    with open(ecdict_path, encoding="utf-8") as f:
        for row in csv.DictReader(f):
            w = row["word"].strip()
            if w in core_map and w not in core_ecdict:
                core_ecdict[w] = row
                continue

            if not re.fullmatch(r"[a-z]+", w):
                continue
            if len(w) == 1 and w != "a":
                continue
            if w in seen_words:
                continue

            tr = row["translation"].strip()
            if not tr:
                continue

            frq = int(row["frq"]) if row["frq"].isdigit() and int(row["frq"]) > 0 else 0
            bnc = int(row["bnc"]) if row["bnc"].isdigit() and int(row["bnc"]) > 0 else 0
            ox = row["oxford"] == "1"
            col = int(row["collins"]) if row["collins"].isdigit() else 0
            if not (frq or bnc or ox or col):
                continue

            ex = row["exchange"].strip()
            m0 = re.search(r"(?:^|/)0:([^/]+)", ex)
            base_lemma = m0.group(1).strip().lower() if m0 else None
            # Skip pure inflections pointing to a DIFFERENT base lemma unless Oxford / Collins >= 2
            if base_lemma and base_lemma != w and not ox and col < 2:
                continue

            # Skip pure proper-noun / surname / place-name entries without Collins/Oxford backing
            if not ox and col == 0 and PROPER_NOUN_NOISE_RE.search(tr):
                continue

            if frq and bnc:
                score = frq * 0.65 + bnc * 0.35
            elif frq:
                score = frq * 1.15
            elif bnc:
                score = bnc * 1.45
            else:
                score = 30000.0 - col * 2000.0 - (5000.0 if ox else 0.0)

            if ox:
                score *= 0.85

            seen_words.add(w)
            candidates.append((score, w, row))

    candidates.sort(key=lambda item: (item[0], item[1]))

    # Assemble final 10,000 items: Core 20 + top 9,980 clean frequency-ranked words
    items: List[List[str]] = []

    # 0..19: Core 20 image verbs
    for c in CORE_20:
        row = core_ecdict.get(c["w"], {})
        ox = row.get("oxford") == "1"
        col = int(row["collins"]) if row.get("collins", "").isdigit() else 5
        badge = format_badge(ox or True, col, row.get("tag", ""))
        ex_note = format_exchange(row.get("exchange", ""), c["w"])
        items.append([
            c["w"],
            c["p"],
            c["m"],
            c["d"],
            c["pos"],
            badge,
            ex_note,
            c["e"],
            c["ez"],
        ])

    # 20..9999: Top 9,980 frequency words with clean Traditional Chinese glosses
    for _, w, row in candidates:
        if len(items) >= 10000:
            break
        if w in FUNCTION_WORD_OVERRIDES:
            zh, en_def, pos = FUNCTION_WORD_OVERRIDES[w]
        else:
            zh, pos = clean_translation(row["translation"], converter)
            if not zh:
                continue
            if not pos:
                pos = extract_primary_pos(row.get("pos", ""), [])
            en_def = clean_definition(row.get("definition", ""))
        ipa = format_ipa(row.get("phonetic", ""))
        ox = row.get("oxford") == "1"
        col = int(row["collins"]) if row.get("collins", "").isdigit() else 0
        badge = format_badge(ox, col, row.get("tag", ""))
        ex_note = format_exchange(row.get("exchange", ""), w)
        items.append([w, ipa, zh, en_def, pos, badge, ex_note, "", ""])

    assert len(items) == 10000, f"Expected 10,000 items, got {len(items)}"

    units = [
        {"id": "core-image", "title": "核心意象 20 詞", "subtitle": "高頻動詞核心意象 · 附手繪 7 層拆詞卡", "from": 0, "count": 20},
        {"id": "freq-500", "title": "基礎高頻 500", "subtitle": "英文最高頻基礎骨架詞彙", "from": 20, "count": 480},
        {"id": "freq-1500", "title": "日常核心 1,500", "subtitle": "日常會話與基礎閱讀高頻詞", "from": 500, "count": 1000},
        {"id": "freq-3000", "title": "常用進階 3,000", "subtitle": "涵蓋 Oxford 3000 主幹詞彙", "from": 1500, "count": 1500},
        {"id": "freq-6000", "title": "閱讀高頻 6,000", "subtitle": "中高級閱讀、新聞與雅思核心", "from": 3000, "count": 3000},
        {"id": "freq-10000", "title": "深度擴充 10,000", "subtitle": "進階學術、托福與 GRE 常用詞", "from": 6000, "count": 4000},
    ]

    payload = {"units": units, "keys": KEYS, "items": items}
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))

    size_kb = os.path.getsize(out_path) / 1024
    ipa_cnt = sum(1 for it in items if it[1])
    ox_cnt = sum(1 for it in items if "Oxford" in it[5])
    ex_cnt = sum(1 for it in items if it[6])
    print(f"Wrote {out_path} ({size_kb:.1f} KB)")
    print(f"Total: {len(items)} words | IPA: {ipa_cnt} ({ipa_cnt/100:.1f}%) | Oxford: {ox_cnt} | Exchange notes: {ex_cnt}")
    print("Samples:")
    for idx in [0, 20, 25, 100, 500, 1500, 3000, 6000, 9999]:
        print(f"  [{idx:4d}] {items[idx][:7]}")


if __name__ == "__main__":
    main()
