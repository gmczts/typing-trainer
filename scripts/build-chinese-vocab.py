#!/usr/bin/env python3
"""Build src/data/chinese-words.json (10,500 Mandarin words: 6,000 HSK 1-7 locked + 4,500 expansion).

Sources:
  - Baseline 0..5999: preserved verbatim from existing src/data/chinese-words.json
  - Tier 1 (lv=8, HSK 7-9 補全): complete-hsk-vocabulary (HSK 3.0 complete 1-9 bands)
  - Tier 2 (lv=9, 高頻進階): hermitdave FrequencyWords zh_cn_50k × zhdict.db / CC-CEDICT
  - Validation: every added syllable is verified against Mandarin Shuangpin (4 schemes)

Output format (compact columnar JSON):
  {
    "units": [{ "id", "title", "subtitle", "from", "count" }],
    "keys":  ["w", "py", "pyPlain", "pos", "ko", "en", "lv"],
    "items": [[w, py, pyPlain, pos, ko, en, lv], ...]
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
OUT_PATH = os.path.join(REPO_ROOT, "src", "data", "chinese-words.json")
CEDICT_GZ = "/home/ubuntu/lingua/data/zhdict-src/cedict.gz"
ZHDICT_DB = "/home/ubuntu/lingua/data/zhdict.db"
KEYS = ["w", "py", "pyPlain", "pos", "ko", "en", "lv"]

PURE_HANZI_RE = re.compile(r"^[\u4e00-\u9fff]{1,4}$")

# Exact tone map & valid Shuangpin-encodable Mandarin syllables matching adapter.ts + shuangpin.ts
TONE_INFO: Dict[str, Tuple[str, int]] = {
    "ā": ("a", 1), "á": ("a", 2), "ǎ": ("a", 3), "à": ("a", 4),
    "ē": ("e", 1), "é": ("e", 2), "ě": ("e", 3), "è": ("e", 4),
    "ī": ("i", 1), "í": ("i", 2), "ǐ": ("i", 3), "ì": ("i", 4),
    "ō": ("o", 1), "ó": ("o", 2), "ǒ": ("o", 3), "ò": ("o", 4),
    "ū": ("u", 1), "ú": ("u", 2), "ǔ": ("u", 3), "ù": ("u", 4),
    "ǖ": ("v", 1), "ǘ": ("v", 2), "ǚ": ("v", 3), "ǜ": ("v", 4),
    "ü": ("v", 0),
}

ZERO_INITIALS = {"a", "o", "e", "ai", "ei", "ao", "ou", "an", "en", "ang", "eng", "er"}
SINGLE_INITIALS = set("bpmfdtnlgkhjqxrzcsyw")
VALID_FINALS = {
    "a", "o", "e", "i", "u", "v",
    "iu", "ei", "uan", "er", "ue", "ve", "un",
    "uo", "ie", "ong", "iong", "ai", "en", "eng",
    "ang", "an", "ing", "uai", "iang", "uang",
    "ou", "ia", "ua", "ao", "ui", "in", "iao", "ian",
}

TONE_MARKS = {
    "a": "āáǎà",
    "e": "ēéěè",
    "i": "īíǐì",
    "o": "ōóǒò",
    "u": "ūúǔù",
    "ü": "ǖǘǚǜ",
}

HSK_POS_MAP: Dict[str, str] = {
    "n": "名詞",
    "v": "動詞",
    "a": "形容詞",
    "d": "副詞",
    "p": "介詞",
    "c": "連詞",
    "r": "代詞",
    "m": "數詞",
    "q": "量詞",
    "u": "助詞",
    "e": "嘆詞",
    "o": "擬聲詞",
    "b": "區別詞",
    "f": "方位詞",
    "t": "時間詞",
    "s": "處所詞",
    "z": "狀態詞",
    "nr": "名詞",
    "ns": "名詞",
    "nt": "名詞",
    "nz": "名詞",
    "ng": "名詞",
    "vg": "動詞",
    "ag": "形容詞",
    "i": "成語",
    "l": "慣用語",
}

BAD_EN_RE = re.compile(
    r"^(?:surname\b|variant of\b|old variant of\b|archaic variant of\b|"
    r"erhua variant of\b|see\s+\S+|used in\b|abbr\.\s+for\b|CL:|Taiwan pr\.|"
    r"Japanese variant|Korean|also written\b|alternative form of\b)",
    re.I,
)


def is_shuangpin_valid_syllable(plain: str) -> bool:
    """Verify a plain lowercase syllable (ü->v) encodes cleanly across all 4 Shuangpin schemes."""
    if not plain or not plain.isalpha():
        return False
    # Allow erhua suffix if base is valid
    if len(plain) >= 2 and plain.endswith("r") and plain != "er":
        base = plain[:-1]
        if base in ZERO_INITIALS:
            return True
        return is_shuangpin_valid_syllable(base)
    if plain in ZERO_INITIALS:
        return True
    if plain.startswith(("zh", "ch", "sh")):
        fin = plain[2:]
        return fin in VALID_FINALS
    if plain[0] in SINGLE_INITIALS:
        fin = plain[1:]
        # Standard orthography: j/q/x/y + u/ue/uan/un are valid finals (u, ue, uan, un)
        return fin in VALID_FINALS
    return False


def normalize_and_validate_pinyin(py_raw: str, char_count: int) -> Optional[Tuple[str, str]]:
    """Validate and normalize spaced toned pinyin -> (clean_toned_py, pyPlain).

    Returns None if any syllable cannot be cleanly parsed & Shuangpin-encoded.
    """
    if not py_raw:
        return None
    primary = py_raw.split(",")[0]
    primary = re.sub(r"[（(][^）)]*[）)]", "", primary).strip()
    tokens = [t for t in re.split(r"[\s'’\-·/]+", primary) if t]
    if not tokens:
        return None
    # Syllable count must match character count (or char_count - 1 for erhua 儿)
    if len(tokens) > char_count or len(tokens) < max(1, char_count - 1):
        return None

    clean_tokens: List[str] = []
    plain_parts: List[str] = []
    for tok in tokens:
        t_low = tok.lower()
        plain = ""
        tone_count = 0
        for ch in t_low:
            if ch in TONE_INFO:
                base_ch, tone = TONE_INFO[ch]
                plain += base_ch
                if tone > 0:
                    tone_count += 1
            elif "a" <= ch <= "z":
                plain += ch
            else:
                return None
        if tone_count > 1 or not is_shuangpin_valid_syllable(plain):
            return None
        clean_tokens.append(t_low)
        plain_parts.append(plain)

    # Space-separated toned pinyin avoids ambiguous boundary splits (e.g. xī ān vs xiān)
    return " ".join(clean_tokens), "".join(plain_parts)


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


def clean_en_glosses(glosses: List[str], max_len: int = 64) -> str:
    picked: List[str] = []
    seen = set()
    for g in glosses:
        g = re.sub(r"\([^)]*\)", "", g).strip()
        g = re.sub(r"\s+", " ", g).strip(" ;,.")
        if not g or len(g) < 2:
            continue
        if BAD_EN_RE.match(g):
            continue
        k = g.lower()
        if k not in seen:
            seen.add(k)
            picked.append(g)
        if len(picked) >= 2:
            break
    if not picked:
        return ""
    out = "; ".join(picked)
    if len(out) > max_len:
        out = picked[0][:max_len].rstrip(" ;,")
    return out


def load_cedict_simp(path: str) -> Dict[str, Tuple[str, str]]:
    """Return simp -> (toned_py, clean_en) from CC-CEDICT."""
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
            _trad, simp, py_num, defs = m.groups()
            if not PURE_HANZI_RE.match(simp):
                continue
            # Skip proper nouns with capitalized pinyin
            if py_num and py_num[0].isupper():
                continue
            en = clean_en_glosses(defs.split("/"))
            if not en:
                continue
            py = numbered_pinyin_to_toned(py_num)
            if simp not in res:
                res[simp] = (py, en)
    return res


def load_zhdict_simp(db_path: str) -> Dict[str, Tuple[str, str, str]]:
    """Return simp -> (py, en, pos) from zhdict.db (preferring entries in both MOE+CEDICT)."""
    res: Dict[str, Tuple[str, str, str]] = {}
    if not os.path.exists(db_path):
        return res
    con = sqlite3.connect(db_path)
    for simp, py, en, pos, source in con.execute(
        """
        SELECT simp, pinyin, en_gloss, pos, source
        FROM entry
        WHERE simp != '' AND pinyin != '' AND en_gloss != ''
          AND source IN ('both', 'cedict')
        ORDER BY CASE source WHEN 'both' THEN 0 ELSE 1 END ASC, priority DESC, id ASC
        """
    ):
        if simp in res or not PURE_HANZI_RE.match(simp):
            continue
        cleaned = clean_en_glosses([x.strip() for x in re.split(r"[;/\n]", en)])
        if not cleaned:
            continue
        res[simp] = (py, cleaned, (pos or "").strip())
    con.close()
    return res


def map_hsk_pos(pos_list: List[str]) -> str:
    mapped: List[str] = []
    for p in pos_list:
        lbl = HSK_POS_MAP.get(p.lower())
        if lbl and lbl not in mapped:
            mapped.append(lbl)
        if len(mapped) >= 2:
            break
    return "/".join(mapped)


def main() -> None:
    # 1. Load baseline 0..5999 verbatim
    existing = load_existing_rows(OUT_PATH)[:BASELINE_COUNT]
    if len(existing) != BASELINE_COUNT:
        raise RuntimeError(f"Expected {BASELINE_COUNT} baseline Chinese rows, found {len(existing)}")

    items: List[List] = []
    seen_words = set()
    lv_bounds: Dict[int, List[int]] = {}
    for idx, row in enumerate(existing):
        w = row["w"]
        seen_words.add(w)
        lv = int(row["lv"])
        if lv not in lv_bounds:
            lv_bounds[lv] = [idx, idx, 1]
        else:
            lv_bounds[lv][1] = idx
            lv_bounds[lv][2] += 1
        items.append([
            w,
            row.get("py") or "",
            row.get("pyPlain") or "",
            row.get("pos") or "",
            row.get("ko") or "",
            row.get("en") or "",
            lv,
        ])

    cedict = load_cedict_simp(CEDICT_GZ)
    zhdict = load_zhdict_simp(ZHDICT_DB)
    print(f"[chinese] baseline locked={len(items)} (unique={len(seen_words)}) | cedict={len(cedict)}, zhdict={len(zhdict)}")

    # 2. Tier 1 (lv=8): Missing official HSK 3.0 words (complete-hsk.min.json), sorted by level & frequency q
    hsk_path = os.path.join(CACHE_DIR, "complete-hsk.min.json")
    hsk_raw = json.load(open(hsk_path, "r", encoding="utf-8"))

    def hsk_sort_key(entry: dict) -> Tuple[int, int, str]:
        lvls = entry.get("l") or []
        best_rank = 99
        for tag in lvls:
            m = re.match(r"^[not](\d+)$", str(tag))
            if m:
                best_rank = min(best_rank, int(m.group(1)))
        freq_q = entry.get("q") if isinstance(entry.get("q"), int) else 999999
        return (best_rank, freq_q, entry.get("s") or "")

    hsk_raw.sort(key=hsk_sort_key)

    need = TARGET_COUNT - len(items)
    added_hsk = 0
    for entry in hsk_raw:
        if added_hsk >= need:
            break
        w = (entry.get("s") or "").strip()
        if not w or w in seen_words or not PURE_HANZI_RE.match(w):
            continue

        forms = entry.get("f") or []
        py_raw = ""
        en_raw: List[str] = []
        if forms:
            py_raw = (forms[0].get("i") or {}).get("y") or ""
            en_raw = forms[0].get("m") or []

        en = clean_en_glosses(en_raw)
        if not en:
            if w in cedict:
                en = cedict[w][1]
            elif w in zhdict:
                en = zhdict[w][1]
        if not en:
            continue

        # Validate pinyin (prefer HSK form, fall back to CEDICT/zhdict)
        validated = normalize_and_validate_pinyin(py_raw, len(w))
        if validated is None and w in cedict:
            validated = normalize_and_validate_pinyin(cedict[w][0], len(w))
        if validated is None and w in zhdict:
            validated = normalize_and_validate_pinyin(zhdict[w][0], len(w))
        if validated is None:
            continue
        py_clean, py_plain = validated

        pos = map_hsk_pos(entry.get("p") or [])
        seen_words.add(w)
        items.append([w, py_clean, py_plain, pos, "", en, 8])
        added_hsk += 1

    # 3. Tier 2 (lv=9): Top up to exact TARGET_COUNT using FrequencyWords zh_cn_50k × zhdict/CEDICT
    added_freq = 0
    if len(items) < TARGET_COUNT:
        freq_path = os.path.join(CACHE_DIR, "zh_cn_50k.txt")
        with open(freq_path, "r", encoding="utf-8") as fh:
            for line in fh:
                if len(items) >= TARGET_COUNT:
                    break
                parts = line.strip().split()
                if not parts:
                    continue
                w = parts[0].strip()
                if not w or w in seen_words or not PURE_HANZI_RE.match(w):
                    continue
                py_src, en_src, pos_src = "", "", ""
                if w in cedict:
                    py_src, en_src = cedict[w]
                    if w in zhdict:
                        pos_src = zhdict[w][2]
                elif w in zhdict:
                    py_src, en_src, pos_src = zhdict[w]
                else:
                    continue
                validated = normalize_and_validate_pinyin(py_src, len(w))
                if validated is None:
                    continue
                py_clean, py_plain = validated
                seen_words.add(w)
                items.append([w, py_clean, py_plain, pos_src[:12], "", en_src, 9])
                added_freq += 1

    if len(items) != TARGET_COUNT:
        raise RuntimeError(f"Expected {TARGET_COUNT} Chinese words, built {len(items)}")

    verify_prefix_lock(existing, items, key_index=0, old_key="w")

    # Build units preserving exact HSK 1-7 + new lv=8 (and lv=9 if used)
    HSK_TITLES = {
        1: ("hsk-1", "HSK 1", "入門基礎詞彙（150 詞）"),
        2: ("hsk-2", "HSK 2", "初級日常交流詞彙"),
        3: ("hsk-3", "HSK 3", "初進階生活與學習詞彙"),
        4: ("hsk-4", "HSK 4", "中級常用書面與口語詞彙"),
        5: ("hsk-5", "HSK 5", "中高級閱讀與表達詞彙"),
        6: ("hsk-6", "HSK 6", "高級語篇與抽象詞彙"),
        7: ("hsk-7", "HSK 7", "高等進階與專業詞彙"),
        8: ("hsk-8", "HSK 7–9 補全", "HSK 3.0 高等 7–9 級官方完整補全詞彙"),
        9: ("hsk-9", "高頻進階", "現代書面與高頻進階擴充詞彙"),
    }

    bounds: Dict[int, List[int]] = {}
    for idx, row in enumerate(items):
        lv = int(row[6])
        if lv not in bounds:
            bounds[lv] = [idx, 1]
        else:
            bounds[lv][1] += 1

    units = []
    for lv in sorted(bounds.keys()):
        uid, title, subtitle = HSK_TITLES[lv]
        start_idx, cnt = bounds[lv]
        units.append({"id": uid, "title": title, "subtitle": subtitle, "from": start_idx, "count": cnt})

    size_bytes = write_columnar_json(OUT_PATH, units, KEYS, items)
    print(
        f"[chinese] wrote {len(items)} words ({size_bytes / 1024:.1f} KB) | "
        f"added_hsk={added_hsk} (lv=8), added_freq={added_freq} (lv=9)"
    )
    print("[chinese] units:", [(u["id"], u["from"], u["count"]) for u in units])
    print("[chinese] sample new[6000..6004]:", items[6000:6005])
    print("[chinese] sample new[-3:]:", items[-3:])


if __name__ == "__main__":
    main()
