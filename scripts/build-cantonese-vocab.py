#!/usr/bin/env python3
"""Build src/data/cantonese-words.json (10,500 Cantonese words: 6,000 locked + 4,500 expansion).

Sources:
  - Baseline 0..5999: preserved verbatim from existing src/data/cantonese-words.json
  - Jyutping & Frequency: rime-cantonese (essay-cantonese.txt, jyut6ping3.{chars,words,phrase}.dict.yaml)
  - Mandarin Pinyin & English glosses: CC-CEDICT (cedict.gz), zhdict.db, kaikki Cantonese Wiktionary
  - SGPB double-pinyin algebra: deterministic sg1pb3 encoder, 100% cross-verified on all 6,000 baseline rows

Output format (compact columnar JSON):
  {
    "units": [{ "id", "title", "subtitle", "from", "count" }],
    "keys":  ["w", "jy", "py", "sg", "sgt", "bd", "en", "ex", "exjy", "exen"],
    "items": [[w, jy, py, sg, sgt, bd, en, ex, exjy, exen], ...]
  }
"""
import gzip
import json
import os
import re
import sqlite3
import sys
from collections import defaultdict
from typing import Dict, List, Optional, Tuple

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vocab_common import (
    CACHE_DIR,
    REPO_ROOT,
    load_existing_rows,
    verify_prefix_lock,
    write_columnar_json,
)

TARGET_COUNT = 10500
BASELINE_COUNT = 6000
OUT_PATH = os.path.join(REPO_ROOT, "src", "data", "cantonese-words.json")
CEDICT_GZ = "/home/ubuntu/lingua/data/zhdict-src/cedict.gz"
ZHDICT_DB = "/home/ubuntu/lingua/data/zhdict.db"
KEYS = ["w", "jy", "py", "sg", "sgt", "bd", "en", "ex", "exjy", "exen"]

PURE_CJK_RE = re.compile(r"^[\u4e00-\u9fff\u3400-\u4dbf]{1,4}$")
JYUTPING_SYL_RE = re.compile(r"^([a-z]+)([1-6])$")

# ---------------------------------------------------------------------------
# Deterministic SGPB (rime-sg1pb3) double-pinyin encoder
# ---------------------------------------------------------------------------

SGPB_INITIALS: Dict[str, str] = {
    "gw": "R", "kw": "U", "ng": "V",
    "b": "B", "p": "P", "m": "M", "f": "F",
    "d": "D", "t": "T", "n": "N", "l": "L",
    "g": "G", "k": "K", "h": "H",
    "z": "Z", "c": "C", "s": "S", "j": "J", "w": "W",
}
INITIAL_ORDER = ["gw", "kw", "ng", "b", "p", "m", "f", "d", "t", "n", "l", "g", "k", "h", "z", "c", "s", "j", "w"]

SGPB_FINALS: Dict[str, str] = {
    "aa": "A", "aai": "W", "aau": "Q", "aam": "X", "aan": "Z", "aang": "C", "aap": "X", "aat": "Z", "aak": "C",
    "ai": "F", "au": "D", "am": "V", "an": "S", "ang": "C", "ap": "V", "at": "S", "ak": "C",
    "e": "E", "ei": "I", "eu": "K", "em": "L", "en": "H", "eng": "B", "ep": "L", "et": "H", "ek": "B",
    "i": "I", "iu": "K", "im": "L", "in": "H", "ing": "B", "ip": "L", "it": "H", "ik": "B",
    "o": "O", "oi": "P", "ou": "U", "on": "T", "ong": "M", "ot": "T", "ok": "M",
    "oe": "Y", "oeng": "G", "oek": "G",
    "eoi": "J", "eon": "T", "eot": "T",
    "u": "U", "ui": "J", "un": "R", "ung": "N", "ut": "R", "uk": "N",
    "yu": "Y", "yun": "R", "yut": "R",
}

# Exact single-key shortcuts verified against rime-sg1pb3 baseline
SINGLE_KEY_SHORTCUTS: Dict[str, str] = {
    "m": "M",
    "ng": "V",
    "si": "S",
    "jat": "J",
    "ji": "I",
    "jin": "H",
    "jing": "B",
    "jeng": "B",
    "jiu": "K",
    "jyu": "Y",
    "jyun": "R",
}

ENTERING_MAP = {"1": "7", "3": "8", "6": "9"}


def encode_syllable_sgpb(jy: str) -> Optional[Tuple[str, str, str]]:
    """Convert one toned Jyutping syllable -> (sg_lower, sgt_lower, bd_upper)."""
    m = JYUTPING_SYL_RE.match(jy.strip().lower())
    if not m:
        return None
    base, tone = m.group(1), m.group(2)

    # Entering tone (-p/-t/-k) uses 7/8/9 in 9-tone mode
    sg_tone = ENTERING_MAP.get(tone, tone) if base.endswith(("p", "t", "k")) else tone

    if base in SINGLE_KEY_SHORTCUTS:
        key = SINGLE_KEY_SHORTCUTS[base]
        return key.lower(), key.lower() + sg_tone, key

    # Zero-initial syllables map directly to their single final key
    if base in SGPB_FINALS:
        key = SGPB_FINALS[base]
        return key.lower(), key.lower() + sg_tone, key

    # Standard initial + final
    for ini in INITIAL_ORDER:
        if base.startswith(ini) and len(base) > len(ini):
            fin = base[len(ini):]
            if fin in SGPB_FINALS:
                # rime-sg1pb3 rounded-u merger: g/k + (u|ui|un|ut) -> gw(R)/kw(U)
                if ini == "g" and fin in ("u", "ui", "un", "ut"):
                    k1 = "R"
                elif ini == "k" and fin in ("u", "ui", "un", "ut"):
                    k1 = "U"
                else:
                    k1 = SGPB_INITIALS[ini]
                k2 = SGPB_FINALS[fin]
                sg = (k1 + k2).lower()
                return sg, sg + sg_tone, f"{k1}+{k2}"
    return None


def encode_word_sgpb(jy_phrase: str) -> Optional[Tuple[str, str, str]]:
    """Encode multi-syllable Jyutping string -> (sg, sgt, bd)."""
    syls = jy_phrase.strip().split()
    if not syls:
        return None
    sgs, sgts, bds = [], [], []
    for s in syls:
        enc = encode_syllable_sgpb(s)
        if enc is None:
            return None
        sgs.append(enc[0])
        sgts.append(enc[1])
        bds.append(enc[2])
    return "".join(sgs), "".join(sgts), " ".join(bds)


# ---------------------------------------------------------------------------
# Numbered pinyin -> toned pinyin converter (for CC-CEDICT)
# ---------------------------------------------------------------------------

TONE_MARKS = {
    "a": "āáǎà",
    "e": "ēéěè",
    "i": "īíǐì",
    "o": "ōóǒò",
    "u": "ūúǔù",
    "ü": "ǖǘǚǜ",
}


def numbered_syllable_to_toned(syl: str) -> str:
    s = syl.strip().lower().replace("u:", "ü").replace("v", "ü")
    if not s:
        return ""
    if s[-1] in "12345":
        tone = int(s[-1])
        base = s[:-1]
    else:
        return s
    if tone == 5 or tone == 0:
        return base
    # Standard tone placement: a/e -> o in ou -> last vowel
    for v in ("a", "e"):
        if v in base:
            return base.replace(v, TONE_MARKS[v][tone - 1], 1)
    if "ou" in base:
        return base.replace("o", TONE_MARKS["o"][tone - 1], 1)
    for i in range(len(base) - 1, -1, -1):
        ch = base[i]
        if ch in TONE_MARKS:
            return base[:i] + TONE_MARKS[ch][tone - 1] + base[i + 1 :]
    return base


def numbered_pinyin_to_toned(py: str) -> str:
    return " ".join(numbered_syllable_to_toned(tok) for tok in py.split() if tok)


# ---------------------------------------------------------------------------
# Gloss cleaning & loaders
# ---------------------------------------------------------------------------

BAD_GLOSS_RE = re.compile(
    r"^(?:surname\b|variant of\b|old variant of\b|archaic variant of\b|"
    r"erhua variant of\b|see\s+\S+|used in\b|abbr\.\s+for\b|CL:|Taiwan pr\.|"
    r"Japanese variant|Korean|also written\b|alternative form of\b)",
    re.I,
)


def clean_en_glosses(glosses: List[str], max_len: int = 56) -> str:
    picked: List[str] = []
    seen = set()
    for g in glosses:
        g = re.sub(r"\([^)]*\)", "", g).strip()
        g = re.sub(r"\s+", " ", g).strip(" ;,.")
        if not g or len(g) < 2:
            continue
        if BAD_GLOSS_RE.match(g):
            continue
        # Skip overly encyclopedic or purely grammatical placeholders
        if g.lower().startswith(("classifier for", "particle ", "interjection ")):
            pass
        key = g.lower()
        if key not in seen:
            seen.add(key)
            picked.append(g)
        if len(picked) >= 2:
            break
    if not picked:
        return ""
    out = "; ".join(picked)
    if len(out) > max_len:
        out = picked[0][:max_len].rstrip(" ;,")
    return out


def load_cedict(path: str) -> Dict[str, Tuple[str, str]]:
    """Return trad -> (toned_py, clean_en) from CC-CEDICT."""
    res: Dict[str, Tuple[str, str]] = {}
    if not os.path.exists(path):
        return res
    line_re = re.compile(r"^(\S+)\s+(\S+)\s+\[([^\]]+)\]\s+/(.+)/\s*$")
    with gzip.open(path, "rt", encoding="utf-8") as fh:
        for line in fh:
            if not line or line.startswith("#"):
                continue
            m = line_re.match(line)
            if not m:
                continue
            trad, _simp, py_num, defs = m.groups()
            if not PURE_CJK_RE.match(trad):
                continue
            gloss_parts = defs.split("/")
            en = clean_en_glosses(gloss_parts)
            if not en:
                continue
            py = numbered_pinyin_to_toned(py_num)
            # Keep first non-proper-noun entry (lowercase pinyin preferred over capitalized proper noun)
            if trad not in res or (py_num and py_num[0].islower() and res[trad][0] and res[trad][0][0].isupper()):
                res[trad] = (py, en)
    return res


def load_zhdict_fallback(db_path: str) -> Tuple[Dict[str, Tuple[str, str]], Dict[str, str]]:
    """Return (trad -> (py, en), single_char -> py) from zhdict.db."""
    words: Dict[str, Tuple[str, str]] = {}
    char_py: Dict[str, str] = {}
    if not os.path.exists(db_path):
        return words, char_py
    con = sqlite3.connect(db_path)
    for trad, py, en in con.execute(
        "SELECT trad, pinyin, en_gloss FROM entry WHERE trad != '' AND pinyin != '' ORDER BY priority DESC, id ASC"
    ):
        if len(trad) == 1 and trad not in char_py:
            char_py[trad] = py.split()[0]
        if en and trad not in words and PURE_CJK_RE.match(trad):
            cleaned = clean_en_glosses([x.strip() for x in re.split(r"[;/\n]", en)])
            if cleaned:
                words[trad] = (py, cleaned)
    con.close()
    return words, char_py


def load_kaikki_cantonese(path: str) -> Dict[str, str]:
    """Return trad/word -> clean English gloss from kaikki Cantonese Wiktionary."""
    res: Dict[str, str] = {}
    if not os.path.exists(path):
        return res
    with open(path, "r", encoding="utf-8") as fh:
        for line in fh:
            try:
                obj = json.loads(line)
            except Exception:
                continue
            w = obj.get("word") or ""
            if not PURE_CJK_RE.match(w) or w in res:
                continue
            glosses: List[str] = []
            for s in obj.get("senses") or []:
                for g in s.get("glosses") or []:
                    glosses.append(g)
            en = clean_en_glosses(glosses)
            if en:
                res[w] = en
    return res


def load_rime_yaml(path: str) -> Dict[str, str]:
    """Load word -> primary Jyutping from a rime-cantonese dict.yaml."""
    mapping: Dict[str, str] = {}
    in_body = False
    with open(path, "r", encoding="utf-8") as fh:
        for line in fh:
            s = line.strip()
            if not in_body:
                if s == "...":
                    in_body = True
                continue
            if not s or s.startswith("#"):
                continue
            parts = s.split("\t")
            if len(parts) < 2:
                continue
            w, jy = parts[0].strip(), parts[1].strip()
            if w and jy and w not in mapping:
                if len(w) == len(jy.split()):
                    mapping[w] = jy
    return mapping


VULGAR_CHARS = set("屌撚鳩柒閪屄")
VULGAR_WORDS = {"仆街", "戇鳩", "含家產", "冚家剷", "死開", "收皮"}
VULGAR_GLOSS_RE = re.compile(r"\b(?:fuck|penis|vagina|cunt|asshole|whore|slut|vulgar|profan)\b", re.I)


def compose_phrase_jyutping(
    phrase: str,
    target_w: str,
    target_jy: str,
    rime_words: Dict[str, str],
    rime_chars: Dict[str, str],
) -> Optional[str]:
    """Compose Jyutping for a short Cantonese phrase, preserving target_w's reading."""
    idx = phrase.find(target_w)
    if idx < 0:
        return None

    def resolve_segment(seg: str) -> Optional[List[str]]:
        out: List[str] = []
        i = 0
        n = len(seg)
        while i < n:
            matched = False
            for l in range(min(4, n - i), 1, -1):
                sub = seg[i : i + l]
                if sub in rime_words:
                    out.extend(rime_words[sub].split())
                    i += l
                    matched = True
                    break
            if not matched:
                ch = seg[i]
                cjy = rime_chars.get(ch)
                if not cjy:
                    return None
                out.append(cjy)
                i += 1
        return out

    left = resolve_segment(phrase[:idx])
    right = resolve_segment(phrase[idx + len(target_w) :])
    if left is None or right is None:
        return None
    parts = left + target_jy.split() + right
    if len(parts) != len(phrase):
        return None
    return " ".join(parts)


def load_phrase_examples(
    path: str,
    target_jy_map: Dict[str, str],
    rime_words: Dict[str, str],
    rime_chars: Dict[str, str],
) -> Dict[str, Tuple[str, str]]:
    """Find shortest authentic Cantonese phrase containing each target word."""
    best: Dict[str, str] = {}
    if not os.path.exists(path):
        return {}
    in_body = False
    with open(path, "r", encoding="utf-8") as fh:
        for line in fh:
            s = line.strip()
            if not in_body:
                if s == "...":
                    in_body = True
                continue
            if not s or s.startswith("#"):
                continue
            phrase = s.split("\t")[0].strip()
            plen = len(phrase)
            if plen < 3 or plen > 12:
                continue
            if any(ch in VULGAR_CHARS for ch in phrase):
                continue
            if not re.match(r"^[\u4e00-\u9fff\u3400-\u4dbf]+$", phrase):
                continue
            for sub_len in (1, 2, 3, 4):
                if sub_len >= plen:
                    continue
                for i in range(plen - sub_len + 1):
                    sub = phrase[i : i + sub_len]
                    if sub in target_jy_map:
                        prev = best.get(sub)
                        if prev is None or plen < len(prev):
                            best[sub] = phrase

    resolved: Dict[str, Tuple[str, str]] = {}
    for w, phrase in best.items():
        pjy = compose_phrase_jyutping(phrase, w, target_jy_map[w], rime_words, rime_chars)
        if pjy:
            resolved[w] = (phrase, pjy)
    return resolved


def main() -> None:
    # 1. Load baseline 0..5999 verbatim & verify SGPB encoder 100.00%
    existing = load_existing_rows(OUT_PATH)[:BASELINE_COUNT]
    if len(existing) != BASELINE_COUNT:
        raise RuntimeError(f"Expected {BASELINE_COUNT} baseline Cantonese rows, found {len(existing)}")

    mismatches = 0
    for idx, row in enumerate(existing):
        enc = encode_word_sgpb(row["jy"])
        if enc != (row["sg"], row["sgt"], row["bd"]):
            mismatches += 1
            if mismatches <= 5:
                print(f"  [SGPB mismatch #{idx}] {row['w']} {row['jy']}: got {enc} vs {row['sg']}/{row['sgt']}/{row['bd']}")
    if mismatches > 0:
        raise RuntimeError(f"SGPB encoder mismatched {mismatches}/{BASELINE_COUNT} baseline rows!")
    print(f"[cantonese] SGPB encoder verified: {BASELINE_COUNT}/{BASELINE_COUNT} (100.00%) exact match")

    items: List[List[str]] = []
    seen_words = set()
    for row in existing:
        seen_words.add(row["w"])
        items.append([
            row["w"],
            row.get("jy") or "",
            row.get("py") or "",
            row.get("sg") or "",
            row.get("sgt") or "",
            row.get("bd") or "",
            row.get("en") or "",
            row.get("ex") or "",
            row.get("exjy") or "",
            row.get("exen") or "",
        ])

    # 2. Load linguistic sources
    cedict = load_cedict(CEDICT_GZ)
    zhdict_words, char_py = load_zhdict_fallback(ZHDICT_DB)
    kaikki_yue = load_kaikki_cantonese(os.path.join(CACHE_DIR, "kaikki-cantonese.jsonl"))
    rime_chars = load_rime_yaml(os.path.join(CACHE_DIR, "jyut6ping3.chars.dict.yaml"))
    rime_words = load_rime_yaml(os.path.join(CACHE_DIR, "jyut6ping3.words.dict.yaml"))
    print(
        f"[cantonese] sources loaded: cedict={len(cedict)}, zhdict={len(zhdict_words)}, "
        f"kaikki_yue={len(kaikki_yue)}, rime_words={len(rime_words)}, rime_chars={len(rime_chars)}"
    )

    # 3. Rank candidates by essay-cantonese.txt frequency
    essay_path = os.path.join(CACHE_DIR, "essay-cantonese.txt")
    candidates: List[Tuple[int, str]] = []
    with open(essay_path, "r", encoding="utf-8") as fh:
        for line in fh:
            parts = line.rstrip("\n").split("\t")
            if len(parts) < 2:
                continue
            w = parts[0].strip()
            if w in seen_words or not PURE_CJK_RE.match(w):
                continue
            try:
                freq = int(parts[1])
            except ValueError:
                continue
            candidates.append((freq, w))
    candidates.sort(key=lambda x: (-x[0], len(x[1]), x[1]))

    need = TARGET_COUNT - len(items)
    selected: List[Tuple[str, str, str, str, str, str, str]] = []  # w, jy, py, sg, sgt, bd, en
    len_dist: Dict[int, int] = defaultdict(int)
    src_dist: Dict[str, int] = defaultdict(int)

    for _freq, w in candidates:
        if len(selected) >= need:
            break
        if w in seen_words:
            continue
        if w in VULGAR_WORDS or any(ch in VULGAR_CHARS for ch in w):
            continue

        # Lookup Jyutping
        jy = rime_words.get(w) or (rime_chars.get(w) if len(w) == 1 else None)
        if not jy:
            continue
        enc = encode_word_sgpb(jy)
        if enc is None:
            continue
        sg, sgt, bd = enc

        # Lookup English gloss & Mandarin pinyin
        py = ""
        en = ""
        if w in cedict:
            py, en = cedict[w]
            src_dist["cedict"] += 1
        elif w in zhdict_words:
            py, en = zhdict_words[w]
            src_dist["zhdict"] += 1
        elif w in kaikki_yue:
            en = kaikki_yue[w]
            # Compose char-by-char Mandarin pinyin when all chars exist in zhdict
            ch_pys = [char_py.get(ch, "") for ch in w]
            py = " ".join(ch_pys) if all(ch_pys) else ""
            src_dist["kaikki_yue"] += 1
        else:
            continue

        if VULGAR_GLOSS_RE.search(en):
            continue

        seen_words.add(w)
        selected.append((w, jy, py, sg, sgt, bd, en))
        len_dist[len(w)] += 1

    if len(selected) < need:
        raise RuntimeError(f"Only found {len(selected)}/{need} Cantonese expansion candidates!")

    # 4. Attach shortest authentic phrase examples from jyut6ping3.phrase.dict.yaml
    target_jy_map = {row[0]: row[1] for row in selected}
    phrase_map = load_phrase_examples(
        os.path.join(CACHE_DIR, "jyut6ping3.phrase.dict.yaml"),
        target_jy_map,
        rime_words,
        rime_chars,
    )
    with_ex = 0
    for w, jy, py, sg, sgt, bd, en in selected:
        ex, exjy = phrase_map.get(w, ("", ""))
        if ex:
            with_ex += 1
        items.append([w, jy, py, sg, sgt, bd, en, ex, exjy, ""])

    verify_prefix_lock(existing, items, key_index=0, old_key="w")

    units = [
        {"id": "core-500", "title": "核心 500", "subtitle": "最高頻粵語日常字詞（第 1–50 關）", "from": 0, "count": 500},
        {"id": "common-1500", "title": "常用 1,500", "subtitle": "生活口語與常見短語（第 51–150 關）", "from": 500, "count": 1000},
        {"id": "intermediate-3000", "title": "進階 3,000", "subtitle": "進階詞彙與雙字複合詞（第 151–300 關）", "from": 1500, "count": 1500},
        {"id": "advanced-6000", "title": "高階 6,000", "subtitle": "高頻常用詞彙覆蓋（第 301–600 關）", "from": 3000, "count": 3000},
        {"id": "master-10500", "title": "精通 10,500", "subtitle": "地道粵語詞組、成語與進階詞彙（第 601–1,050 關）", "from": 6000, "count": 4500},
    ]

    size_bytes = write_columnar_json(OUT_PATH, units, KEYS, items)
    print(
        f"[cantonese] wrote {len(items)} words ({size_bytes / 1024:.1f} KB) | "
        f"added={len(selected)} len_dist={dict(sorted(len_dist.items()))} "
        f"src_dist={dict(src_dist)} with_ex={with_ex}/{len(selected)}"
    )
    print("[cantonese] sample new[6000..6005]:", items[6000:6006])
    print("[cantonese] sample new[-3:]:", items[-3:])


if __name__ == "__main__":
    main()
