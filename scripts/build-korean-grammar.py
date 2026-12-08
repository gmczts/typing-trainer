#!/usr/bin/env python3
"""Build src/data/korean-grammar.json from the Korean Grammar Library HTML file.

Usage:
  python3 scripts/build-korean-grammar.py <path-to-html> [opencc_dir]

Extracts the embedded `const DATA = [...]` array (551 TOPIK grammar patterns),
orders entries cleanly by TOPIK tier (1·2 -> 3·4 -> 5·6 -> ungraded), converts
Simplified Chinese glosses & example translations to Traditional Chinese (zh-TW)
via local OpenCC tables, and derives clean pure-Hangul typing targets + accepted
alternates (e.g. `－아/어서` -> target `아서`, alts `["어서"]`).
"""
import json
import os
import re
import sys
from typing import Dict, List, Tuple

DEFAULT_OPENCC_DIR = "/home/ubuntu/lingua/data/opencc"

TW_PHRASE_FIXES: List[Tuple[str, str]] = [
    ("信息", "資訊"),
    ("軟件", "軟體"),
    ("硬件", "硬體"),
    ("網絡", "網路"),
    ("默認", "預設"),
    ("視頻", "影片"),
    ("博客", "部落格"),
    ("數據", "資料"),
    ("服務器", "伺服器"),
    ("屏幕", "螢幕"),
    ("鼠標", "滑鼠"),
    ("質量", "品質"),
    ("聯繫", "聯絡"),
    ("計劃", "計畫"),
    ("記錄", "紀錄"),
    ("賬戶", "帳戶"),
    ("賬號", "帳號"),
    ("地鐵", "捷運"),
    ("公交車", "公車"),
    ("出租車", "計程車"),
    ("自行車", "腳踏車"),
    ("隻", "只"),
]


class OpenCCConverter:
    """Pure-Python max-match OpenCC s2tw converter."""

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

        # Avoid uncommon single-char candidates in zh-TW
        for k, v in {
            "只": "只", "干": "乾", "后": "後", "面": "面", "发": "發",
            "里": "裡", "钟": "鐘", "松": "鬆", "复": "複", "冲": "沖",
            "斗": "鬥", "余": "餘", "谷": "谷", "系": "系", "台": "台",
            "占": "佔", "准": "準", "划": "劃", "伙": "夥", "签": "簽",
            "脏": "髒", "累": "累", "着": "著", "么": "麼",
        }.items():
            self.chars[k] = v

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
                dst = parts[1].split(" ")[0]
                if src and dst:
                    target[src] = dst

    def convert(self, text: str) -> str:
        if not text:
            return ""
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
        tw_map = self.tw_variants
        trad = "".join(tw_map.get(c, c) for c in trad)
        for src, dst in TW_PHRASE_FIXES:
            if src in trad:
                trad = trad.replace(src, dst)
        return trad


def only_syllables(s: str) -> str:
    """Keep only complete Hangul syllables (가-힣) and single spaces."""
    s = re.sub(r"[^가-힣\s]", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def derive_typing_targets(ko: str, kr: str) -> Tuple[str, List[str]]:
    """Derive a clean primary Hangul typing target and optional accepted alternates.

    Examples:
      `－(ㄴ/는) 김에`             -> ('김에', [])
      `－아/어서`                 -> ('아서', ['어서'])
      `－아/어도 되다`            -> ('아도 되다', ['어도 되다'])
      `－ㄹ/을 수 있다 [없다]`    -> ('을 수 있다', ['수 있다'])
      `－기 어렵다/힘들다`        -> ('기 어렵다', ['기 힘들다'])
      `－아 있다/ 어 있다/ 여 있다` -> ('아 있다', ['어 있다', '여 있다'])
      `－ㄴ/은/는`                -> ('은', ['는'])
      `음/ㅁ`                     -> ('음', [])
    """
    # 1. Strip parenthetical optional chunks, bracketed opposites like [없다], and punctuation
    base = re.sub(r"\[[^\]]*\]|【[^】]*】", "", ko)
    base = re.sub(r"\([^)]*\)|（[^）]*）", "", base)
    base = re.sub(r"[－–—~～·・?!？！.,。，`'\"‘’“”]", " ", base)
    base = re.sub(r"\s+", " ", base).strip()

    variants: List[str] = []

    # Case A: Entire expression separated by " / " or "/ " like "아 있다/ 어 있다/ 여 있다"
    if re.search(r"/\s+|\s+/", base):
        parts = [only_syllables(p) for p in re.split(r"[/／]", base)]
        variants = [p for p in parts if p]
    elif "/" in base or "／" in base:
        # Case B: Inline token alternation like "아/어서", "기 어렵다/힘들다", "ㄹ/을 수 있다"
        tokens = base.split(" ")
        expanded: List[List[str]] = [[]]
        for tok in tokens:
            if "/" in tok or "／" in tok:
                # Split token around slash, preserving prefix/suffix attached to the slash group.
                # E.g. "아/어서" -> prefix="", alts=["아","어"], suffix="서"
                # E.g. "어렵다/힘들다" -> alts=["어렵다","힘들다"]
                raw_parts = [p for p in re.split(r"[/／]", tok) if p]
                # Detect shared suffix when first part is 1 char and last part > 1 char
                # e.g. 아/어서 -> ["아", "어서"] => suffix "서", choices ["아서", "어서"]
                # e.g. 아/어/여서 -> ["아", "어", "여서"] => suffix "서"
                if (
                    len(raw_parts) >= 2
                    and all(len(p) == 1 for p in raw_parts[:-1])
                    and len(raw_parts[-1]) >= 2
                    and re.fullmatch(r"[가-힣ㄱ-ㅎㅏ-ㅣ]+", raw_parts[-1])
                ):
                    # Only share suffix across complete Hangul syllables (e.g. 아/어서 -> 아서, 어서).
                    # Skip bare jamo like ㅂ/습니다 -> keep 습니다 cleanly.
                    suffix = raw_parts[-1][1:]
                    syllable_heads = [p for p in raw_parts[:-1] if "가" <= p <= "힣"]
                    if syllable_heads and "가" <= raw_parts[-1][0] <= "힣":
                        heads = syllable_heads + [raw_parts[-1][0]]
                        tok_choices = [only_syllables(h + suffix) for h in heads]
                    else:
                        tok_choices = [only_syllables(p) for p in raw_parts]
                else:
                    tok_choices = [only_syllables(p) for p in raw_parts]
                tok_choices = [c for c in dict.fromkeys(tok_choices) if c]
                if not tok_choices:
                    continue
                next_exp: List[List[str]] = []
                for prefix_list in expanded:
                    for ch in tok_choices:
                        next_exp.append(prefix_list + [ch])
                expanded = next_exp[:8]
            else:
                clean_tok = only_syllables(tok)
                if clean_tok:
                    for prefix_list in expanded:
                        prefix_list.append(clean_tok)
        variants = [" ".join(v).strip() for v in expanded if v]
    else:
        c = only_syllables(base)
        if c:
            variants = [c]

    # Deduplicate preserving order
    deduped = list(dict.fromkeys(v for v in variants if v))

    # Fallback to kr pronunciation if empty
    if not deduped:
        kr_clean = only_syllables(re.split(r"[/／]", kr)[0] if kr else "")
        if kr_clean:
            deduped = [kr_clean]

    primary = deduped[0] if deduped else ""
    alts = deduped[1:]

    # Also accept omitting leading particle-like syllable for `을 수 있다` -> `수 있다`
    if primary.startswith("을 ") and len(primary) > 2:
        short = primary[2:].strip()
        if short and short not in alts:
            alts.append(short)

    return primary, alts


LEVEL_ORDER = ["1·2", "3·4", "5·6", ""]
LEVEL_UNIT_META = {
    "1·2": ("topik-1-2", "TOPIK 1·2 初級", "基礎助詞、時態與日常必備句型"),
    "3·4": ("topik-3-4", "TOPIK 3·4 中級", "連結語尾、間接引用與語氣表達"),
    "5·6": ("topik-5-6", "TOPIK 5·6 高級", "書面語、論理推演與高階慣用句型"),
    "": ("extra", "補充（未分級）", "常用語尾與進階表現補充"),
}


def pick_best_example(ex_list: List[List[str]], converter: OpenCCConverter) -> Tuple[str, str, str]:
    """Select the clearest example sentence (preferring one with Chinese translation)."""
    if not ex_list:
        return "", "", ""
    # Prefer entries with non-empty Chinese translation (index 3)
    chosen = None
    for row in ex_list:
        if len(row) >= 4 and row[0].strip() and row[3].strip():
            chosen = row
            break
    if chosen is None:
        for row in ex_list:
            if row and row[0].strip():
                chosen = row
                break
    if chosen is None:
        return "", "", ""
    ko_ex = chosen[0].strip().rstrip("`")
    jp_ex = chosen[1].strip().rstrip("`") if len(chosen) >= 2 and chosen[1] else ""
    zh_ex = converter.convert(chosen[3].strip().rstrip("`")) if len(chosen) >= 4 and chosen[3] else ""
    return ko_ex, zh_ex, jp_ex


def main() -> None:
    if len(sys.argv) < 2:
        sys.exit("usage: build-korean-grammar.py <path-to-html> [opencc_dir]")

    html_path = sys.argv[1]
    opencc_dir = sys.argv[2] if len(sys.argv) > 2 else DEFAULT_OPENCC_DIR

    here = os.path.dirname(os.path.abspath(__file__))
    out_path = os.path.join(here, "..", "src", "data", "korean-grammar.json")

    converter = OpenCCConverter(opencc_dir)

    text = open(html_path, encoding="utf-8").read()
    m = re.search(r"const DATA = (\[.*?\]);", text, re.S)
    if not m:
        sys.exit("Could not locate `const DATA = [...]` in HTML.")
    raw_data = json.loads(m.group(1))

    # Group by TOPIK level order while preserving original relative order within each tier
    buckets: Dict[str, List[dict]] = {lv: [] for lv in LEVEL_ORDER}
    for entry in raw_data:
        lv = entry.get("lv", "")
        buckets[lv if lv in buckets else ""].append(entry)

    items: List[dict] = []
    units: List[dict] = []
    cursor = 0

    for lv in LEVEL_ORDER:
        group = buckets[lv]
        if not group:
            continue
        uid, title, subtitle = LEVEL_UNIT_META[lv]
        start = cursor
        for d in group:
            ko = d.get("ko", "").strip()
            kr = d.get("kr", "").strip()
            target, alts = derive_typing_targets(ko, kr)
            if not target:
                raise ValueError(f"Empty typing target for {d.get('id')} {ko}")

            zh = converter.convert(d.get("zh", "").strip())
            jp = d.get("jp", "").strip()
            cat = "連結語尾" if d.get("cat") == "L" else "終結語尾"
            syn = [s.strip() for s in d.get("syn", []) if s and s.strip()]
            desc = [s.strip() for s in d.get("desc", []) if s and s.strip()]
            ex_ko, ex_zh, ex_jp = pick_best_example(d.get("ex", []), converter)

            row: dict = {
                "id": str(d.get("id", "")),
                "form": ko,
                "target": target,
                "lv": lv or "補充",
                "cat": cat,
                "zh": zh,
            }
            if alts:
                row["alts"] = alts
            if kr:
                row["kr"] = kr
            if jp:
                row["jp"] = jp
            if syn:
                row["syn"] = syn
            if desc:
                row["desc"] = desc[:6]
            if ex_ko:
                row["ex"] = ex_ko
            if ex_zh:
                row["exzh"] = ex_zh
            elif ex_jp:
                row["exjp"] = ex_jp

            items.append(row)
            cursor += 1

        units.append({
            "id": uid,
            "title": title,
            "subtitle": subtitle,
            "from": start,
            "count": len(group),
        })

    payload = {"units": units, "items": items}
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))

    size_kb = os.path.getsize(out_path) / 1024
    print(f"Wrote {out_path} ({size_kb:.1f} KB), total {len(items)} patterns across {len(units)} units.")
    for u in units:
        print(f"  Unit {u['id']:10s} ({u['title']}): from={u['from']}, count={u['count']}")
    print("Samples:")
    for idx in [0, 1, 10, 91, 120, 310, 500]:
        if idx < len(items):
            r = items[idx]
            print(f"  [{idx:3d}] {r['form']} -> target={r['target']!r} alts={r.get('alts', [])} | {r['lv']} | {r['zh']}")


if __name__ == "__main__":
    main()
