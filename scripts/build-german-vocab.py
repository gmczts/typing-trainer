#!/usr/bin/env python3
"""Build src/data/german-words.json (10,500 German words, compact columnar JSON).

Sources:
  - Frequency ranking: hermitdave/FrequencyWords (2018/de/de_50k.txt)
  - Lemmas, gender (der/die/das), POS, definitions & examples: kaikki.org German Wiktionary
  - Traditional Chinese glosses: /home/ubuntu/lingua/data/dict.db (ECDICT 770K) + OpenCC s2tw

Output format (compact columnar JSON):
  {
    "units": [{ "id", "title", "subtitle", "from", "count" }],
    "keys":  ["w", "g", "pos", "zh", "en", "ex", "exen"],
    "items": [[w, g, pos, zh, en, ex, exen], ...]
  }
"""
import json
import os
import re
import sqlite3
import sys
from typing import Dict, List, Tuple

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vocab_common import (
    CACHE_DIR,
    DEFAULT_OPENCC_DIR,
    REPO_ROOT,
    OpenCCConverter,
    write_columnar_json,
)

TARGET_COUNT = 10500
OUT_PATH = os.path.join(REPO_ROOT, "src", "data", "german-words.json")
ECDICT_DB = "/home/ubuntu/lingua/data/dict.db"
KEYS = ["w", "g", "pos", "zh", "en", "ex", "exen"]

GERMAN_WORD_RE = re.compile(r"^[A-Za-zÄÖÜäöüß]{2,26}$")
SKIP_POS = {"name", "abbrev", "symbol", "punct", "prefix", "suffix", "affix", "character", "proverb", "phrase", "contraction"}

POS_MAP: Dict[str, str] = {
    "noun": "n",
    "verb": "v",
    "adj": "adj",
    "adv": "adv",
    "prep": "prep",
    "conj": "conj",
    "pron": "pron",
    "det": "art",
    "article": "art",
    "num": "num",
    "intj": "intj",
    "particle": "adv",
}

SKIP_SENSE_TAGS = {
    "form-of", "obsolete", "archaic", "vulgar", "offensive", "slur", "misspelling", "alt-of",
    "slang", "colloquial", "dialectal", "regional", "rare", "dated", "nonstandard",
    "informal", "humorous", "pejorative", "derogatory", "historical", "eye-dialect",
    "jocular", "euphemistic", "taboo", "childish", "clipped",
}

SKIP_GLOSS_RE = re.compile(
    r"^(?:inflection of|plural of|feminine|masculine|neuter|diminutive of|augmentative of|"
    r"past participle of|present participle of|gerund of|first-person|second-person|"
    r"third-person|imperative of|subjunctive of|indicative of|participle of|genitive|dative|accusative|"
    r"alternative (?:spelling|form) of|obsolete |archaic |misspelling of|superseded spelling|"
    r"eye dialect of|abbreviation of|initialism of|acronym of|clipping of|"
    r"a (?:male|female|unisex) given name|a surname|surname\b|synonym of|"
    r"contraction of|only used in\b|ellipsis of|female equivalent of|"
    r"superlative degree of|comparative degree of|letter of the\b|"
    r"(?:the )?(?:Hebrew|Greek|Arabic|Cyrillic|Latin|Phoenician) letter\b)",
    re.I,
)

DIRTY_ECDICT_TAG_RE = re.compile(r"\[[^\]]+\]|<[^>]+>")
PROPER_ZH_RE = re.compile(r"(?:人名|男子名|女子名|姓氏|地名|國名|城市名|市名|河流名|山脈名)")
VULGAR_RE = re.compile(
    r"\b(?:fuck|cunt|whore|slut|penis|vagina|shit\w*|asshole|vulgar|blowjob|oral sex|"
    r"goddam\w*|dammit|dick|cock|pussy|bastard|bitch|crap|masturbat\w*|prostitut\w*|erotic|porn\w*)\b",
    re.I,
)

# High-polish overrides for top core German words & anchor verbs (ensures textbook quality at Lv 1-5)
CORE_OVERRIDES: List[List[str]] = [
    ["der", "", "art", "這、那（陽性定冠詞）", "the (masculine definite article)", "Der Zug kommt pünktlich.", "The train arrives on time."],
    ["die", "", "art", "這、那（陰性／複數定冠詞）", "the (feminine/plural definite article)", "Die Sonne scheint heute.", "The sun is shining today."],
    ["das", "", "art", "這、那（中性定冠詞）", "the (neuter definite article)", "Das Haus ist sehr alt.", "The house is very old."],
    ["und", "", "conj", "和、與、而且", "and", "Kaffee und Kuchen, bitte.", "Coffee and cake, please."],
    ["sein", "", "v", "是；存在；處於", "to be; to exist", "Es ist schon spät.", "It is already late."],
    ["haben", "", "v", "有；擁有；助動詞", "to have", "Ich habe eine Frage.", "I have a question."],
    ["werden", "", "v", "變成、成為；將要", "to become; will (auxiliary)", "Es wird bald dunkel.", "It will get dark soon."],
    ["ich", "", "pron", "我", "I", "Ich lerne Deutsch.", "I am learning German."],
    ["nicht", "", "adv", "不、沒有", "not", "Das stimmt nicht.", "That is not right."],
    ["mit", "", "prep", "與、和、用、帶著", "with; by means of", "Ich fahre mit dem Zug.", "I am traveling by train."],
    ["für", "", "prep", "為了、給、對於", "for", "Vielen Dank für deine Hilfe.", "Many thanks for your help."],
    ["auf", "", "prep", "在……上面；向、往", "on; onto; upon", "Das Buch liegt auf dem Tisch.", "The book is lying on the table."],
    ["machen", "", "v", "做、製造、進行", "to make; to do", "Ich mache jeden Morgen Kaffee.", "I make coffee every morning."],
    ["gehen", "", "v", "走、去；行得通", "to go; to walk", "Wir gehen heute ins Kino.", "We are going to the cinema today."],
    ["kommen", "", "v", "來、到達、出身於", "to come; to arrive", "Woher kommen Sie?", "Where do you come from?"],
    ["geben", "", "v", "給、給予；存在（es gibt）", "to give; there is (es gibt)", "Es gibt hier viele Cafés.", "There are many cafés here."],
    ["nehmen", "", "v", "拿、取；搭乘；花費", "to take", "Ich nehme den nächsten Bus.", "I will take the next bus."],
    ["wissen", "", "v", "知道、了解、懂得", "to know (a fact)", "Ich weiß die Antwort nicht.", "I do not know the answer."],
    ["können", "", "v", "能夠、會、可以", "can; to be able to", "Kannst du mir kurz helfen?", "Can you help me briefly?"],
    ["müssen", "", "v", "必須、不得不", "must; to have to", "Ich muss jetzt losgehen.", "I have to leave now."],
    ["schön", "", "adj", "美麗的、美好的、宜人的", "beautiful; nice; lovely", "Was für ein schöner Tag!", "What a lovely day!"],
    ["groß", "", "adj", "大的、高大的、偉大的", "big; large; tall", "Berlin ist eine große Stadt.", "Berlin is a big city."],
    ["Straße", "f", "n", "街道、馬路", "street; road", "Die Straße ist sehr ruhig.", "The street is very quiet."],
    ["Haus", "n", "n", "房子、住宅、家", "house; home", "Wir wohnen in einem kleinen Haus.", "We live in a small house."],
    ["Zeit", "f", "n", "時間、時期、時代", "time; period", "Ich habe heute wenig Zeit.", "I have little time today."],
    ["Mensch", "m", "n", "人、人類", "human; person", "Jeder Mensch macht Fehler.", "Every person makes mistakes."],
    ["Jahr", "n", "n", "年、年度", "year", "Nächstes Jahr reise ich nach Wien.", "Next year I will travel to Vienna."],
    ["Tag", "m", "n", "天、白晝、日子", "day", "Guten Tag!", "Good day!"],
    ["Welt", "f", "n", "世界、地球", "world", "Die Welt verändert sich schnell.", "The world is changing fast."],
    ["Wasser", "n", "n", "水", "water", "Ein Glas Wasser, bitte.", "A glass of water, please."],
    ["du", "", "pron", "你（非正式單數）", "you (informal singular)", "Wo wohnst du?", "Where do you live?"],
    ["er", "", "pron", "他", "he", "Er arbeitet in München.", "He works in Munich."],
    ["sie", "", "pron", "她；他們；您（Sie）", "she; they", "Sie spricht sehr gut Deutsch.", "She speaks German very well."],
    ["es", "", "pron", "它（中性代名詞）", "it", "Wo ist das Buch? Es liegt auf dem Tisch.", "Where is the book? It is on the table."],
    ["wir", "", "pron", "我們", "we", "Wir treffen uns um acht Uhr.", "We are meeting at eight o'clock."],
    ["was", "", "pron", "什麼", "what", "Was machst du heute?", "What are you doing today?"],
    ["zu", "", "prep", "到、向；太、過於", "to; towards; too", "Ich gehe zum Bahnhof.", "I am going to the train station."],
    ["in", "", "prep", "在……裡面、進入", "in; into", "Sie lebt in Hamburg.", "She lives in Hamburg."],
]


def clean_en_gloss(raw: str) -> str:
    s = raw
    for _ in range(4):
        nxt = re.sub(r"\([^()]*\)", "", s)
        if nxt == s:
            break
        s = nxt
    s = re.sub(r"[()]", "", s)
    s = re.sub(r"\s+", " ", s).strip(" ;,.")
    return s


def extract_ecdict_zh(raw_trans: str, opencc: OpenCCConverter) -> str:
    if not raw_trans or PROPER_ZH_RE.search(raw_trans):
        return ""
    parts: List[str] = []
    seen = set()
    for line in raw_trans.replace("\\n", "\n").splitlines():
        line = DIRTY_ECDICT_TAG_RE.sub("", line).strip()
        if not line:
            continue
        line = re.sub(r"^[a-z]{1,5}\.\s*", "", line).strip()
        if not line:
            continue
        for seg in re.split(r"[；;，,]", line):
            seg = re.sub(r"[（(][^）)]*[）)]", "", seg).strip()
            seg = re.sub(r"^[a-zA-Z]{1,8}\.\s*", "", seg).strip()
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
    for g in en_glosses:
        chunks = [c.strip() for c in re.split(r"[;,]", g) if c.strip()]
        for chunk in chunks[:3]:
            c = chunk.lower().strip()
            c = re.sub(r"^(?:to|a|an|the|one who|someone who|something that|act of|state of being)\s+", "", c).strip()
            if not c:
                continue
            if c in ecdict:
                zh = extract_ecdict_zh(ecdict[c], opencc)
                if zh:
                    return zh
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


def load_german_wiktionary(jsonl_path: str) -> Dict[str, List[Tuple[str, str, str, List[str], str, str]]]:
    """Map lowercase key -> list of candidate (word, gender, pos, en_list, ex, exen)."""
    by_low: Dict[str, List[Tuple[str, str, str, List[str], str, str]]] = {}
    with open(jsonl_path, "r", encoding="utf-8") as fh:
        for line in fh:
            try:
                obj = json.loads(line)
            except Exception:
                continue
            w = (obj.get("w") or "").strip()
            if not w or not GERMAN_WORD_RE.match(w):
                continue
            raw_pos = (obj.get("pos") or "").lower()
            if raw_pos in SKIP_POS:
                continue
            pos = POS_MAP.get(raw_pos)
            if not pos:
                continue
            # Enforce authentic German orthography: nouns capitalized, non-nouns lowercase
            if pos == "n" and not w[0].isupper():
                continue
            if pos != "n" and w[0].isupper():
                continue
            gender = (obj.get("g") or "").strip() if pos == "n" else ""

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
                    gl = g.lower()
                    if "hebrew letter" in gl or "greek letter" in gl or "arabic letter" in gl:
                        continue
                    cg = clean_en_gloss(g)
                    if cg and 2 <= len(cg) <= 68 and cg.lower() not in {x.lower() for x in en_list}:
                        en_list.append(cg)
                        if len(en_list) >= 2:
                            break
                if not ex_text:
                    for ex in s.get("examples") or []:
                        t = re.sub(r"\s+", " ", ex.get("text") or "").strip()
                        if 10 <= len(t) <= 90:
                            ex_text = t
                            ex_en = re.sub(r"\s+", " ", ex.get("english") or "").strip()[:110]
                            break

            if not en_list:
                continue
            by_low.setdefault(w.lower(), []).append((w, gender, pos, en_list, ex_text, ex_en))
    return by_low


def main() -> None:
    opencc = OpenCCConverter(DEFAULT_OPENCC_DIR)
    ecdict = build_ecdict_lookup(ECDICT_DB)
    wikt = load_german_wiktionary(os.path.join(CACHE_DIR, "kaikki-german-de50k.jsonl"))
    print(f"[german] loaded wikt keys={len(wikt)}, ecdict={len(ecdict)}")

    items: List[List[str]] = []
    seen_lower = set()

    # 1. Place curated top core words at indices 0..37 (anchors for deconstructions & Lv 1-4)
    for row in CORE_OVERRIDES:
        seen_lower.add(row[0].lower())
        items.append(row)

    # 2. Walk de_50k.txt in frequency order
    gender_counts = {"m": 0, "f": 0, "n": 0, "": 0}
    with_ex = sum(1 for r in items if r[5])

    with open(os.path.join(CACHE_DIR, "de_50k.txt"), "r", encoding="utf-8") as fh:
        for line in fh:
            if len(items) >= TARGET_COUNT:
                break
            parts = line.strip().split()
            if not parts:
                continue
            key = parts[0].strip().lower()
            cands = wikt.get(key)
            if not cands:
                continue

            # Prefer nouns with gender, verbs, adjectives, adverbs; allow both e.g. 'essen' (v) and 'Essen' (n) if distinct exact case?
            # Keep one primary lemma per frequency slot (preferring non-noun if closed-class/verb, else noun with gender)
            def cand_priority(c: Tuple[str, str, str, List[str], str, str]) -> Tuple[int, int]:
                _w, g, pos, _en, ex, _exen = c
                pos_rank = {"v": 0, "adj": 1, "adv": 2, "prep": 0, "conj": 0, "pron": 0, "n": 1 if g else 3}.get(pos, 4)
                return (pos_rank, 0 if ex else 1)

            cands_sorted = sorted(cands, key=cand_priority)
            for w, gender, pos, en_list, ex_text, ex_en in cands_sorted:
                if len(items) >= TARGET_COUNT:
                    break
                if w.lower() in seen_lower:
                    continue
                en_str = "; ".join(en_list[:2])
                if len(en_str) > 64:
                    en_str = en_list[0][:64].rstrip(" ;,")
                if not en_str:
                    continue
                zh_str = lookup_zh_via_en(en_list, ecdict, opencc)
                if not zh_str:
                    continue

                seen_lower.add(w.lower())
                items.append([w, gender, pos, zh_str, en_str, ex_text, ex_en])
                gender_counts[gender] = gender_counts.get(gender, 0) + 1
                if ex_text:
                    with_ex += 1
                break  # one primary lemma per de_50k frequency line

    if len(items) != TARGET_COUNT:
        raise RuntimeError(f"Expected {TARGET_COUNT} German words, built {len(items)}")

    units = [
        {"id": "core-500", "title": "核心 500", "subtitle": "A1 基礎核心詞彙、冠詞與高頻動詞（第 1–50 關）", "from": 0, "count": 500},
        {"id": "common-1500", "title": "常用 1,500", "subtitle": "A2 日常會話與生活高頻詞（第 51–150 關）", "from": 500, "count": 1000},
        {"id": "intermediate-3000", "title": "進階 3,000", "subtitle": "B1 中級主題、變音與複合名詞（第 151–300 關）", "from": 1500, "count": 1500},
        {"id": "advanced-6000", "title": "高階 6,000", "subtitle": "B2 報刊閱讀與抽象表達詞彙（第 301–600 關）", "from": 3000, "count": 3000},
        {"id": "master-10500", "title": "精通 10,500", "subtitle": "C1–C2 進階語篇與精準詞元（第 601–1,050 關）", "from": 6000, "count": 4500},
    ]

    size_bytes = write_columnar_json(OUT_PATH, units, KEYS, items)
    print(
        f"[german] wrote {len(items)} words ({size_bytes / 1024:.1f} KB) | "
        f"gender={gender_counts} with_ex={with_ex}/{len(items)}"
    )
    print("[german] sample[30..36]:", items[30:37])
    print("[german] sample[-3:]:", items[-3:])


if __name__ == "__main__":
    main()
