#!/usr/bin/env python3
"""Build src/data/spanish-words.json (10,500 Spanish words: 6,000 locked + 4,500 expansion).

Sources:
  - Baseline 0..5999: preserved verbatim from existing src/data/spanish-words.json
  - Frequency ranking: hermitdave/FrequencyWords (2018/es/es_50k.txt)
  - Definitions & examples: kaikki.org Spanish Wiktionary (stream-filtered to es_50k)
  - Traditional Chinese gloss fallback: /home/ubuntu/lingua/data/dict.db (ECDICT 770K) + OpenCC s2tw

Output format (compact columnar JSON):
  {
    "units": [{ "id", "title", "subtitle", "from", "count" }],
    "keys":  ["w", "zh", "en", "ex", "exzh", "exen"],
    "items": [[w, zh, en, ex, exzh, exen], ...]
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
    CACHE_DIR,
    DEFAULT_OPENCC_DIR,
    REPO_ROOT,
    OpenCCConverter,
    load_existing_rows,
    verify_prefix_lock,
    write_columnar_json,
)

TARGET_COUNT = 10500
BASELINE_COUNT = 6000
OUT_PATH = os.path.join(REPO_ROOT, "src", "data", "spanish-words.json")
ECDICT_DB = "/home/ubuntu/lingua/data/dict.db"
KEYS = ["w", "zh", "en", "ex", "exzh", "exen"]

SPANISH_WORD_RE = re.compile(r"^[a-záéíóúüñ]{2,22}$")
SKIP_POS = {"name", "abbrev", "symbol", "punct", "prefix", "suffix", "affix", "character", "proverb"}
SKIP_GLOSS_RE = re.compile(
    r"^(?:inflection of|plural of|feminine|masculine|diminutive of|augmentative of|"
    r"past participle of|present participle of|gerund of|first-person|second-person|"
    r"third-person|imperative of|subjunctive of|indicative of|participle of|"
    r"alternative (?:spelling|form) of|obsolete |archaic |misspelling of|"
    r"eye dialect of|abbreviation of|initialism of|acronym of|clipping of|"
    r"a (?:male|female|unisex) given name|a surname|surname\b|synonym of|"
    r"apocopic form of|contraction of|only used in\b|ellipsis of|"
    r"female equivalent of|superlative degree of|comparative degree of|"
    r"(?:the )?(?:Hebrew|Greek|Arabic|Cyrillic|Latin|Phoenician) letter\b|"
    r"letter of the\b)",
    re.I,
)
DIRTY_ECDICT_TAG_RE = re.compile(r"\[[^\]]+\]|<[^>]+>")
PROPER_ZH_RE = re.compile(r"(?:人名|男子名|女子名|姓氏|地名|國名|城市名|市名|河流名|山脈名)")
VULGAR_RE = re.compile(
    r"\b(?:fuck|cunt|whore|slut|penis|vagina|shit\w*|asshole|vulgar|blowjob|oral sex|"
    r"goddam\w*|dammit|dick|cock|pussy|bastard|bitch|crap|masturbat\w*|prostitut\w*|erotic|porn\w*)\b",
    re.I,
)
SKIP_SENSE_TAGS = {
    "form-of", "obsolete", "archaic", "vulgar", "offensive", "slur", "misspelling", "alt-of",
    "slang", "colloquial", "dialectal", "regional", "rare", "dated", "nonstandard",
    "informal", "humorous", "pejorative", "derogatory", "historical", "eye-dialect",
    "jocular", "euphemistic", "taboo", "childish", "poetic", "literary", "clipped",
}


def clean_en_gloss(raw: str) -> str:
    s = raw
    # Iteratively strip nested parentheses
    for _ in range(4):
        nxt = re.sub(r"\([^()]*\)", "", s)
        if nxt == s:
            break
        s = nxt
    s = re.sub(r"[()]", "", s)
    s = re.sub(r"\s+", " ", s).strip(" ;,.")
    return s


def extract_ecdict_zh(raw_trans: str, opencc: OpenCCConverter) -> str:
    """Clean one ECDICT Chinese translation string into a concise zh-TW gloss."""
    if not raw_trans:
        return ""
    if PROPER_ZH_RE.search(raw_trans):
        return ""
    parts: List[str] = []
    seen = set()
    for line in raw_trans.replace("\\n", "\n").splitlines():
        line = DIRTY_ECDICT_TAG_RE.sub("", line).strip()
        if not line:
            continue
        # Strip leading POS marker like "n. " or "vt. "
        line = re.sub(r"^[a-z]{1,5}\.\s*", "", line).strip()
        if not line:
            continue
        for seg in re.split(r"[；;，,]", line):
            seg = re.sub(r"[（(][^）)]*[）)]", "", seg).strip()
            if not seg or len(seg) > 14:
                continue
            if not re.search(r"[\u4e00-\u9fff]", seg):
                continue
            if seg not in seen:
                seen.add(seg)
                parts.append(seg)
            if len(parts) >= 3:
                break
        if len(parts) >= 3:
            break
    if not parts:
        return ""
    return opencc.convert("、".join(parts))


def build_ecdict_lookup(db_path: str) -> Dict[str, str]:
    """Load lowercase English word -> raw translation from local ECDICT sqlite."""
    con = sqlite3.connect(db_path)
    lookup: Dict[str, str] = {}
    for w, trans in con.execute(
        """
        SELECT word, translation FROM word
        WHERE translation IS NOT NULL AND translation != ''
          AND length(word) BETWEEN 2 AND 28
        ORDER BY oxford DESC, collins DESC, CASE WHEN frq > 0 THEN frq ELSE 999999 END ASC
        """
    ):
        lw = w.lower()
        if lw not in lookup:
            lookup[lw] = trans
    con.close()
    return lookup


def lookup_zh_via_en(en_glosses: List[str], ecdict: Dict[str, str], opencc: OpenCCConverter) -> str:
    """Resolve concise zh-TW gloss from English glosses via ECDICT."""
    for g in en_glosses:
        # Split into candidate English phrases/words
        chunks = [c.strip() for c in re.split(r"[;,]", g) if c.strip()]
        for chunk in chunks[:3]:
            c = chunk.lower().strip()
            c = re.sub(r"^(?:to|a|an|the|one who|someone who|something that|act of|state of being)\s+", "", c).strip()
            if not c:
                continue
            # 1. Exact phrase match in ECDICT
            if c in ecdict:
                zh = extract_ecdict_zh(ecdict[c], opencc)
                if zh:
                    return zh
            # 2. First 1-2 word head match (only if the chunk is short and direct, <= 3 words)
            words = re.findall(r"[a-z]+(?:-[a-z]+)?", c)
            if len(words) == 1 and words[0] in ecdict:
                zh = extract_ecdict_zh(ecdict[words[0]], opencc)
                if zh:
                    return zh
            if len(words) == 2:
                pair = f"{words[0]} {words[1]}"
                if pair in ecdict:
                    zh = extract_ecdict_zh(ecdict[pair], opencc)
                    if zh:
                        return zh
    return ""


def load_spanish_wiktionary(
    jsonl_path: str,
    opencc: OpenCCConverter,
) -> Dict[str, Tuple[List[str], List[str], str, str]]:
    """Parse filtered kaikki Spanish JSONL into word -> (en_glosses, zh_list, ex, exen)."""
    entries: Dict[str, Tuple[List[str], List[str], str, str]] = {}
    with open(jsonl_path, "r", encoding="utf-8") as fh:
        for line in fh:
            try:
                obj = json.loads(line)
            except Exception:
                continue
            w = (obj.get("w") or "").strip()
            if not w or w != w.lower() or not SPANISH_WORD_RE.match(w):
                continue
            pos = (obj.get("pos") or "").lower()
            if pos in SKIP_POS:
                continue

            en_list: List[str] = []
            ex_text = ""
            ex_en = ""
            for s in obj.get("senses") or []:
                if s.get("has_form_of"):
                    continue
                tags = {t.lower() for t in (s.get("tags") or [])}
                if tags & SKIP_SENSE_TAGS:
                    continue
                for g in s.get("glosses") or []:
                    if SKIP_GLOSS_RE.match(g.strip()) or VULGAR_RE.search(g):
                        continue
                    if "hebrew letter" in g.lower() or "greek letter" in g.lower() or "arabic letter" in g.lower():
                        continue
                    cg = clean_en_gloss(g)
                    if cg and 2 <= len(cg) <= 68 and cg.lower() not in {x.lower() for x in en_list}:
                        en_list.append(cg)
                        if len(en_list) >= 2:
                            break
                if not ex_text:
                    for ex in s.get("examples") or []:
                        t = re.sub(r"\s+", " ", ex.get("text") or "").strip()
                        if 10 <= len(t) <= 85:
                            ex_text = t
                            ex_en = re.sub(r"\s+", " ", ex.get("english") or "").strip()[:100]
                            break

            if not en_list:
                continue

            zh_list: List[str] = []
            for z in obj.get("zh") or []:
                z = re.sub(r"[（(][^）)]*[）)]", "", z).strip()
                if z and re.search(r"[\u4e00-\u9fff]", z) and len(z) <= 12:
                    z_tw = opencc.convert(z)
                    if z_tw not in zh_list:
                        zh_list.append(z_tw)
                    if len(zh_list) >= 3:
                        break

            if w not in entries:
                entries[w] = (en_list, zh_list, ex_text, ex_en)
            else:
                prev_en, prev_zh, prev_ex, prev_exen = entries[w]
                merged_zh = prev_zh or zh_list
                merged_ex = prev_ex or ex_text
                merged_exen = prev_exen if prev_ex else ex_en
                entries[w] = (prev_en, merged_zh, merged_ex, merged_exen)
    return entries


def main() -> None:
    opencc = OpenCCConverter(DEFAULT_OPENCC_DIR)

    # 1. Load baseline 0..5999 verbatim
    existing = load_existing_rows(OUT_PATH)[:BASELINE_COUNT]
    if len(existing) != BASELINE_COUNT:
        raise RuntimeError(f"Expected {BASELINE_COUNT} baseline Spanish rows, found {len(existing)}")

    items: List[List[str]] = []
    seen_words = set()
    for row in existing:
        w = row["w"]
        seen_words.add(w)
        items.append([
            w,
            row.get("zh") or "",
            row.get("en") or "",
            row.get("ex") or "",
            row.get("exzh") or "",
            row.get("exen") or "",
        ])

    # 2. Load Spanish Wiktionary + local ECDICT
    wikt = load_spanish_wiktionary(os.path.join(CACHE_DIR, "kaikki-spanish-es50k.jsonl"), opencc)
    ecdict = build_ecdict_lookup(ECDICT_DB)
    print(f"[spanish] baseline locked={len(items)} | wikt lemmas={len(wikt)}, ecdict={len(ecdict)}")

    # 3. Walk es_50k.txt in frequency order
    need = TARGET_COUNT - len(items)
    added = 0
    zh_direct = 0
    zh_ecdict = 0
    with_ex = 0

    with open(os.path.join(CACHE_DIR, "es_50k.txt"), "r", encoding="utf-8") as fh:
        for line in fh:
            if added >= need:
                break
            parts = line.strip().split()
            if not parts:
                continue
            w = parts[0].strip().lower()
            if w in seen_words or not SPANISH_WORD_RE.match(w):
                continue
            entry = wikt.get(w)
            if not entry:
                continue
            en_list, zh_list, ex_text, ex_en = entry
            en_str = "; ".join(en_list[:2])
            if len(en_str) > 64:
                en_str = en_list[0][:64].rstrip(" ;,")
            if not en_str:
                continue

            if zh_list:
                zh_str = "、".join(zh_list[:3])
                zh_direct += 1
            else:
                zh_str = lookup_zh_via_en(en_list, ecdict, opencc)
                if not zh_str:
                    continue
                zh_ecdict += 1

            if ex_text:
                with_ex += 1

            seen_words.add(w)
            items.append([w, zh_str, en_str, ex_text, "", ex_en])
            added += 1

    if len(items) != TARGET_COUNT:
        raise RuntimeError(f"Expected {TARGET_COUNT} Spanish words, built {len(items)}")

    verify_prefix_lock(existing, items, key_index=0, old_key="w")

    units = [
        {"id": "core-500", "title": "核心 500", "subtitle": "最高頻基礎核心詞彙", "from": 0, "count": 500},
        {"id": "common-1500", "title": "常用 1,500", "subtitle": "日常會話與閱讀高頻詞", "from": 500, "count": 1000},
        {"id": "intermediate-3000", "title": "進階 3,000", "subtitle": "中級主題與書面語詞彙", "from": 1500, "count": 1500},
        {"id": "advanced-6000", "title": "高階 6,000", "subtitle": "進階閱讀與精準表達詞彙", "from": 3000, "count": 3000},
        {"id": "master-10500", "title": "精通 10,500", "subtitle": "高階詞元、重音對立與精準表達（第 601–1,050 關）", "from": 6000, "count": 4500},
    ]

    size_bytes = write_columnar_json(OUT_PATH, units, KEYS, items)
    print(
        f"[spanish] wrote {len(items)} words ({size_bytes / 1024:.1f} KB) | "
        f"added={added} (zh_direct={zh_direct}, zh_ecdict={zh_ecdict}, with_ex={with_ex}/{added})"
    )
    print("[spanish] sample new[6000..6005]:", items[6000:6006])
    print("[spanish] sample new[-3:]:", items[-3:])


if __name__ == "__main__":
    main()
