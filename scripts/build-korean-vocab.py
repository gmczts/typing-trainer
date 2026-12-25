#!/usr/bin/env python3
"""Build src/data/korean-words.json (10,500 Korean words: 6,000 locked + 4,500 NIKL TOPIK).

Sources:
  - Baseline 0..5999: preserved verbatim from existing src/data/korean-words.json
  - Expansion 6000..10499: /home/ubuntu/lingua/data/kodict.db (NIKL KRDict)
  - Traditional Chinese conversion: /home/ubuntu/lingua/data/opencc/

Output format (compact columnar JSON):
  {
    "units": [{ "id", "title", "subtitle", "from", "count" }],
    "keys":  ["w", "rom", "zh", "en", "pos", "ex", "exzh"],
    "items": [[w, rom, zh, en, pos, ex, exzh], ...]
  }
"""
import json
import os
import re
import sqlite3
import sys
from typing import Dict, List, Optional, Tuple

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vocab_common import (
    DEFAULT_OPENCC_DIR,
    REPO_ROOT,
    OpenCCConverter,
    load_existing_rows,
    verify_prefix_lock,
    write_columnar_json,
)

TARGET_COUNT = 10500
BASELINE_COUNT = 6000
KODICT_DB = "/home/ubuntu/lingua/data/kodict.db"
OUT_PATH = os.path.join(REPO_ROOT, "src", "data", "korean-words.json")
KEYS = ["w", "rom", "zh", "en", "pos", "ex", "exzh"]

PURE_HANGUL_RE = re.compile(r"^[\uac00-\ud7a3]{1,8}$")

# Map kodict Chinese POS labels -> existing compact Korean POS tags in adapter.ts
KODICT_POS_MAP: Dict[str, str] = {
    "名詞": "명",
    "動詞": "동",
    "形容詞": "형",
    "副詞": "부",
    "冠形詞": "관",
    "依存名詞": "의",
    "感嘆詞": "감",
    "代詞": "대",
    "數詞": "수",
    "補助動詞": "보",
    "補助形容詞": "보",
}

# ---------------------------------------------------------------------------
# NIKL Revised Romanization (RR) for Hangul syllables with basic assimilation
# ---------------------------------------------------------------------------

CHOSEONG = [
    "g", "kk", "n", "d", "tt", "r", "m", "b", "pp",
    "s", "ss", "", "j", "jj", "ch", "k", "t", "p", "h",
]
JUNGSEONG = [
    "a", "ae", "ya", "yae", "eo", "e", "yeo", "ye", "o",
    "wa", "wae", "oe", "yo", "u", "wo", "we", "wi", "yu",
    "eu", "ui", "i",
]
JONGSEONG = [
    "", "k", "k", "k", "n", "n", "n", "t", "l",
    "k", "m", "l", "l", "l", "l", "l", "m", "p",
    "p", "t", "t", "ng", "t", "t", "k", "t", "p", "t",
]
# Pronunciation index for coda-onset interaction (simplified NIKL rules)
# Coda representative consonant: '', 'k', 'n', 't', 'l', 'm', 'p', 'ng'
# Special liaison codas before ㅇ (empty onset)
LIAISON_SINGLE: Dict[int, Tuple[str, str]] = {
    1: ("", "g"),    # ㄱ -> g
    2: ("", "kk"),   # ㄲ -> kk
    4: ("", "n"),    # ㄴ -> n
    7: ("", "d"),    # ㄷ -> d
    8: ("", "r"),    # ㄹ -> r
    16: ("", "m"),   # ㅁ -> m
    17: ("", "b"),   # ㅂ -> b
    19: ("", "s"),   # ㅅ -> s
    20: ("", "ss"),  # ㅆ -> ss
    22: ("", "j"),   # ㅈ -> j
    23: ("", "ch"),  # ㅊ -> ch
    24: ("", "k"),   # ㅋ -> k
    25: ("", "t"),   # ㅌ -> t
    26: ("", "p"),   # ㅍ -> p
    27: ("", ""),    # ㅎ drops before vowel
    # Compound codas before vowel
    3: ("k", "s"),   # ㄳ
    5: ("n", "j"),   # ㄵ
    6: ("n", ""),    # ㄶ
    9: ("l", "g"),   # ㄺ
    10: ("l", "m"),  # ㄻ
    11: ("l", "b"),  # ㄼ
    12: ("l", "s"),  # ㄽ
    13: ("l", "t"),  # ㄾ
    14: ("l", "p"),  # ㄿ
    15: ("l", ""),   # ㅀ
    18: ("p", "s"),  # ㅄ
}


def romanize_hangul(word: str) -> str:
    """Compute NIKL Revised Romanization for a Hangul string."""
    syls: List[Tuple[int, int, int]] = []
    for ch in word:
        code = ord(ch)
        if 0xAC00 <= code <= 0xD7A3:
            offset = code - 0xAC00
            cho = offset // 588
            jung = (offset % 588) // 28
            jong = offset % 28
            syls.append((cho, jung, jong))
        else:
            syls.append((-1, -1, -1))

    out_parts: List[str] = []
    n = len(syls)
    prev_coda = ""

    for i, (cho, jung, jong) in enumerate(syls):
        if cho < 0:
            out_parts.append(prev_coda)
            prev_coda = ""
            out_parts.append(word[i])
            continue

        onset = CHOSEONG[cho]
        vowel = JUNGSEONG[jung]
        coda = JONGSEONG[jong]

        # Apply phonological assimilation across syllable boundary (i-1 -> i)
        if i > 0 and syls[i - 1][0] >= 0:
            prev_jong = syls[i - 1][2]
            if prev_jong != 0:
                if cho == 11:  # ㅇ (vowel onset) -> liaison
                    if prev_jong in LIAISON_SINGLE:
                        # Palatalization: ㄷ/ㅌ + 이 -> j/ch
                        if prev_jong == 7 and jung == 20:
                            prev_coda, onset = "", "j"
                        elif prev_jong == 25 and jung == 20:
                            prev_coda, onset = "", "ch"
                        else:
                            prev_coda, onset = LIAISON_SINGLE[prev_jong]
                else:
                    # Nasalization before ㄴ(2) or ㅁ(6)
                    if cho in (2, 6):
                        if prev_coda == "k":
                            prev_coda = "ng"
                        elif prev_coda == "t":
                            prev_coda = "n"
                        elif prev_coda == "p":
                            prev_coda = "m"
                    # Liquid assimilation: ㄴ+ㄹ or ㄹ+ㄴ -> l+l
                    if prev_coda == "n" and cho == 5:
                        prev_coda, onset = "l", "l"
                    elif prev_coda == "l" and cho == 2:
                        prev_coda, onset = "l", "l"
                    elif prev_coda == "l" and cho == 5:
                        prev_coda, onset = "l", "l"
                    # Aspiration with ㅎ (cho == 18 or prev_jong in (27, 6, 15))
                    elif cho == 18:
                        if prev_jong in (1, 2, 24):
                            prev_coda, onset = "", "k"
                        elif prev_jong in (7, 19, 20, 22, 23, 25):
                            prev_coda, onset = "", "t"
                        elif prev_jong in (17, 26):
                            prev_coda, onset = "", "p"
                    elif prev_jong in (27, 6, 15):
                        asp_map = {0: "k", 3: "t", 7: "p", 12: "ch"}
                        if cho in asp_map:
                            prev_coda = "" if prev_jong == 27 else ("n" if prev_jong == 6 else "l")
                            onset = asp_map[cho]

        out_parts.append(prev_coda)
        out_parts.append(onset)
        out_parts.append(vowel)
        prev_coda = coda

    out_parts.append(prev_coda)
    return "".join(out_parts)


def clean_gloss(raw: Optional[str], max_len: int = 44, is_zh: bool = False) -> str:
    """Extract concise head glosses from multi-line KRDict 'gloss：explanation' lines."""
    if not raw:
        return ""
    heads: List[str] = []
    seen = set()
    for line in raw.splitlines():
        line = line.strip()
        if not line:
            continue
        # KRDict format: "词义1，词义2：详细解释..."
        head = re.split(r"[：:]", line, maxsplit=1)[0].strip()
        head = re.sub(r"^\d+\.\s*", "", head).strip()
        if not head:
            continue
        if is_zh:
            # Split by comma/semicolon and keep concise top synonyms
            parts = [p.strip() for p in re.split(r"[，,；;、]", head) if p.strip()]
            for p in parts[:3]:
                if p not in seen and len(p) <= 18:
                    seen.add(p)
                    heads.append(p)
        else:
            parts = [p.strip() for p in re.split(r"[;]", head) if p.strip()]
            for p in parts[:2]:
                if p.lower() not in seen and len(p) <= 32:
                    seen.add(p.lower())
                    heads.append(p)
        if len(heads) >= (3 if is_zh else 2):
            break
    sep = "、" if is_zh else "; "
    joined = sep.join(heads)
    if len(joined) > max_len:
        # Trim at separator boundary
        acc: List[str] = []
        for h in heads:
            cand = sep.join(acc + [h])
            if len(cand) > max_len and acc:
                break
            acc.append(h)
        joined = sep.join(acc)[:max_len].rstrip("、; ")
    return joined


def pick_example(examples_json: Optional[str], word: str) -> str:
    """Pick the most natural, concise Korean example sentence."""
    if not examples_json:
        return ""
    try:
        exs = json.loads(examples_json)
    except Exception:
        return ""
    if not isinstance(exs, list):
        return ""
    candidates: List[Tuple[int, str]] = []
    for ex in exs:
        if not isinstance(ex, str):
            continue
        s = re.sub(r"\s+", " ", ex).strip()
        # Skip dialogue fragments or overly short/long sentences
        if not s or len(s) < 10 or len(s) > 70:
            continue
        if ":" in s or "가:" in s or (s.startswith("가 ") and " 나 " in s):
            continue
        # Prefer sentences around 22-40 chars containing the word stem
        stem = word[:-1] if word.endswith("다") and len(word) >= 2 else word
        has_stem = 0 if stem in s else 1
        score = abs(len(s) - 28) + has_stem * 15
        candidates.append((score, s))
    if not candidates:
        return ""
    candidates.sort(key=lambda x: x[0])
    return candidates[0][1]


def main() -> None:
    opencc = OpenCCConverter(DEFAULT_OPENCC_DIR)

    # 1. Load baseline 0..5999 verbatim
    existing = load_existing_rows(OUT_PATH)[:BASELINE_COUNT]
    if len(existing) != BASELINE_COUNT:
        raise RuntimeError(f"Expected {BASELINE_COUNT} baseline Korean rows, found {len(existing)}")

    items: List[List[str]] = []
    seen_words = set()
    for row in existing:
        w = row["w"]
        seen_words.add(w)
        items.append([
            w,
            row.get("rom") or "",
            row.get("zh") or "",
            row.get("en") or "",
            row.get("pos") or "명",
            row.get("ex") or "",
            row.get("exzh") or "",
        ])

    # Sanity-check our romanizer on baseline sample
    rr_exact = sum(1 for r in existing[:500] if romanize_hangul(r["w"]) == r.get("rom"))
    print(f"[korean] baseline locked={len(items)} | romanizer exact match on top-500={rr_exact}/500")

    # 2. Query kodict.db for top 4,500 new TOPIK words
    need = TARGET_COUNT - len(items)
    con = sqlite3.connect(KODICT_DB)
    cur = con.cursor()
    cur.execute(
        """
        SELECT word, pos, level, level_rank, score, zh_gloss, en_gloss, examples_json
        FROM word
        WHERE zh_gloss IS NOT NULL AND zh_gloss != ''
          AND en_gloss IS NOT NULL AND en_gloss != ''
        ORDER BY
          CASE level_rank WHEN 1 THEN 1 WHEN 2 THEN 2 WHEN 3 THEN 3 ELSE 4 END ASC,
          score DESC,
          length(word) ASC,
          id ASC
        """
    )

    added = 0
    level_counts: Dict[str, int] = {}
    with_example = 0

    for word, raw_pos, level, _lrank, _score, zh_raw, en_raw, ex_json in cur:
        if added >= need:
            break
        if not word or word in seen_words:
            continue
        if not PURE_HANGUL_RE.match(word):
            continue
        pos_tag = KODICT_POS_MAP.get(raw_pos or "")
        if not pos_tag:
            continue

        zh_clean = opencc.convert(clean_gloss(zh_raw, max_len=40, is_zh=True))
        en_clean = clean_gloss(en_raw, max_len=48, is_zh=False)
        if not zh_clean or not en_clean:
            continue

        rom = romanize_hangul(word)
        if not rom:
            continue

        ex = pick_example(ex_json, word)
        if ex:
            with_example += 1

        seen_words.add(word)
        items.append([word, rom, zh_clean, en_clean, pos_tag, ex, ""])
        added += 1
        level_counts[level or "未分級"] = level_counts.get(level or "未分級", 0) + 1

    con.close()

    if len(items) != TARGET_COUNT:
        raise RuntimeError(f"Expected {TARGET_COUNT} Korean words, built {len(items)}")

    # 3. Verify strict prefix lock & write columnar JSON
    verify_prefix_lock(existing, items, key_index=0, old_key="w")

    units = [
        {"id": "core-500", "title": "核心 500", "subtitle": "最高頻基礎核心詞彙", "from": 0, "count": 500},
        {"id": "common-1500", "title": "常用 1,500", "subtitle": "日常會話與閱讀高頻詞", "from": 500, "count": 1000},
        {"id": "intermediate-3000", "title": "進階 3,000", "subtitle": "中級主題與書面語詞彙", "from": 1500, "count": 1500},
        {"id": "advanced-6000", "title": "高階 6,000", "subtitle": "進階閱讀與精準表達詞彙", "from": 3000, "count": 3000},
        {"id": "master-10500", "title": "精通 10,500", "subtitle": "TOPIK 中高級核心與語篇擴充（第 601–1,050 關）", "from": 6000, "count": 4500},
    ]

    size_bytes = write_columnar_json(OUT_PATH, units, KEYS, items)
    print(
        f"[korean] wrote {len(items)} words ({size_bytes / 1024:.1f} KB) | "
        f"added={added} (levels={level_counts}, with_example={with_example}/{added})"
    )
    print("[korean] sample new[6000..6004]:", items[6000:6005])
    print("[korean] sample new[-3:]:", items[-3:])


if __name__ == "__main__":
    main()
