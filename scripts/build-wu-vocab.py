#!/usr/bin/env python3
"""Build src/data/wu-words.json (10,500 Wu Chinese / Shanghainese words, compact columnar JSON).

Phonology standard: Wugniu Zaonhe (吳語學堂上海話通用拼音, NGLI/rime-wugniu_zaonhe).
Sources:
  - Wu readings: wugniu_zaonhe.dict.yaml (9,166 single chars + 24,910 explicit multi-char + 11,480 phrases)
  - Frequency ranking: zh_cn_50k.txt + curated Wu colloquial lexicon + rime-wugniu phrase weights
  - Mandarin pinyin & English glosses: CC-CEDICT (cedict.gz) + zhdict.db + OpenCC s2tw

Output format (compact columnar JSON):
  {
    "units": [{ "id", "title", "subtitle", "from", "count" }],
    "keys":  ["w", "wu", "wuPlain", "py", "zh", "en", "ex", "exwu"],
    "items": [[w, wu, wuPlain, py, zh, en, ex, exwu], ...]
  }
"""
import gzip
import os
import re
import sqlite3
import sys
from collections import defaultdict
from typing import Dict, List, Optional, Tuple

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vocab_common import (
    CACHE_DIR,
    DEFAULT_OPENCC_DIR,
    REPO_ROOT,
    OpenCCConverter,
    write_columnar_json,
)

TARGET_COUNT = 10500
OUT_PATH = os.path.join(REPO_ROOT, "src", "data", "wu-words.json")
CEDICT_GZ = "/home/ubuntu/lingua/data/zhdict-src/cedict.gz"
ZHDICT_DB = "/home/ubuntu/lingua/data/zhdict.db"
WUGNIU_YAML = os.path.join(CACHE_DIR, "wugniu_zaonhe.dict.yaml")
ZH_FREQ_PATH = os.path.join(CACHE_DIR, "zh_cn_50k.txt")
KEYS = ["w", "wu", "wuPlain", "py", "zh", "en", "ex", "exwu"]

PURE_CJK_RE = re.compile(r"^[\u4e00-\u9fff]{1,4}$")
VALID_WU_SYL_RE = re.compile(r"^[a-z]{1,7}$")

# Dominant single-character readings in modern Shanghai Wu (resolving literary/colloquial ties)
CHAR_WU_OVERRIDES: Dict[str, str] = {
    "我": "ngu",
    "儂": "non",
    "伊": "yi",
    "啥": "sa",
    "勿": "veq",
    "覅": "viau",
    "搿": "geq",
    "的": "tiq",
    "個": "geq",
    "了": "leq",
    "是": "zy",
    "在": "ze",
    "有": "yeu",
    "人": "nin",
    "來": "le",
    "去": "chi",
    "好": "hau",
    "大": "du",
    "小": "siau",
    "多": "tu",
    "少": "sau",
    "吃": "chiq",
    "看": "khoe",
    "講": "kaon",
    "聽": "thin",
    "做": "tsu",
    "買": "ma",
    "賣": "ma",
    "給": "ciq",
    "對": "te",
    "要": "yau",
    "會": "we",
    "能": "nen",
    "想": "sian",
    "知": "tsy",
    "道": "dau",
    "上": "zaon",
    "下": "gho",
    "中": "tson",
    "國": "koeq",
    "家": "cia",
    "時": "zy",
    "年": "nyi",
    "月": "nyoeq",
    "日": "nyiq",
    "天": "thi",
    "地": "di",
    "水": "sy",
    "火": "hu",
    "風": "fon",
    "山": "se",
    "一": "iq",
    "二": "nyi",
    "兩": "lian",
    "三": "se",
    "四": "sy",
    "五": "ng",
    "六": "loq",
    "七": "chiq",
    "八": "paq",
    "九": "cieu",
    "十": "zeq",
    "百": "paq",
    "千": "chi",
    "萬": "ve",
}

# Curated Core 50 iconic Wu / Shanghainese words at indices 0..49 (Lv 1-5)
CORE_WU_50: List[List[str]] = [
    ["我", "ngu", "ngu", "wǒ", "我（第一人稱單數）", "I; me", "我是上海人。", "ngu zy zaon he nin"],
    ["儂", "non", "non", "nóng", "你（吳語第二人稱）", "you (Wu/Shanghainese)", "儂好𠲎？", "non hau va"],
    ["伊", "yi", "yi", "yī", "他／她（吳語第三人稱）", "he; she; him; her", "伊是阿拉朋友。", "yi zy a la ban yeu"],
    ["阿拉", "a la", "ala", "ā lā", "我們（上海話第一人稱複數）", "we; us (Shanghainese)", "阿拉一淘去白相。", "a la iq dau chi baq sian"],
    ["啥", "sa", "sa", "shá", "什麼", "what", "儂講啥？", "non kaon sa"],
    ["勿", "veq", "veq", "wù", "不、不是（入聲）", "not; no", "我勿曉得。", "ngu veq shiau teq"],
    ["覅", "viau", "viau", "fiào", "不要、別（勿要合音）", "don't; do not want", "儂覅客氣。", "non viau khaq chi"],
    ["搿", "geq", "geq", "gè", "這、這個（近指指示詞）", "this", "搿個物事蠻好。", "geq geq meq zy me hau"],
    ["白相", "baq sian", "baqsian", "bái xiàng", "玩耍、遊玩、逛逛", "to play; to hang out; to have fun", "禮拜天去外灘白相。", "li pa thi chi nga the baq sian"],
    ["上海", "zaon he", "zaonhe", "shàng hǎi", "上海（吳語核心都市）", "Shanghai", "上海閒話蠻好聽。", "zaon he ghe gho me hau thin"],
    ["謝謝", "zia zia", "ziazia", "xiè xie", "謝謝、感謝", "thank you", "謝謝儂幫忙！", "zia zia non paon maon"],
    ["曉得", "shiau teq", "shiauteq", "xiǎo de", "知道、懂得、明白", "to know; to understand", "我曉得搿樁事體。", "ngu shiau teq geq tsaon zy thi"],
    ["交關", "ciau kue", "ciaukue", "jiāo guān", "非常、很、許多", "very; extremely; a lot", "今朝天氣交關熱。", "cin tsau thi chi ciau kue nyiq"],
    ["辰光", "zen kuaon", "zenkuaon", "chén guāng", "時候、時間", "time; period; moment", "啥辰光出發？", "sa zen kuaon tsheq faq"],
    ["物事", "meq zy", "meqzy", "wù shì", "東西、物件", "thing; object; stuff", "搿點物事放屋裡。", "geq ti meq zy faon oq li"],
    ["小囡", "siau noe", "siaunoe", "xiǎo nān", "小孩、孩子、小姑娘", "child; kid; little girl", "搿個小囡蠻聰明。", "geq geq siau noe me tshon min"],
    ["屋裡", "oq li", "oqli", "wū lǐ", "家裡、屋內", "home; inside the house", "阿拉回屋裡吃飯。", "a la we oq li chiq ve"],
    ["靈光", "lin kuaon", "linkuaon", "líng guāng", "好極了、管用、聰明", "great; effective; clever", "搿個辦法交關靈光。", "geq geq be faq ciau kue lin kuaon"],
    ["結棍", "ciq kuen", "ciqkuen", "jié gùn", "厲害、了不起、結實", "awesome; formidable; sturdy", "伊寫程式蠻結棍。", "yi sia zen seq me ciq kuen"],
    ["軋鬧猛", "gaq nau man", "gaqnauman", "gá nào měng", "湊熱鬧、擠熱鬧", "to join in the fun; to crowd around", "過年去城隍廟軋鬧猛。", "ku nyi chi zen waon miau gaq nau man"],
    ["吃飯", "chiq ve", "chiqve", "chī fàn", "吃飯、用餐", "to eat a meal", "儂吃過夜飯𠲎？", "non chiq ku ya ve va"],
    ["開心", "khe sin", "khesin", "kāi xīn", "開心、高興、愉快", "happy; joyful", "今朝大家交關開心。", "cin tsau da cia ciau kue khe sin"],
    ["蠻好", "me hau", "mehau", "mán hǎo", "挺好、蠻不錯的", "pretty good; quite nice", "搿本書寫得蠻好。", "geq pen sy sia teq me hau"],
    ["呒沒", "m meq", "mmeq", "mú méi", "沒有、無", "to not have; none", "我呒沒時間。", "ngu m meq zy ke"],
    ["哪能", "na nen", "nanen", "nǎ néng", "怎麼、怎樣、如何", "how; in what way", "搿隻字哪能讀？", "geq tsaq zy na nen doq"],
    ["做啥", "tsu sa", "tsusa", "zuò shá", "做什麼、幹嘛", "doing what; why", "儂勒拉做啥？", "non leq la tsu sa"],
    ["閒話", "ghe gho", "ghegho", "xián huà", "語言、話語（上海閒話）", "speech; dialect; talk", "阿拉講上海閒話。", "a la kaon zaon he ghe gho"],
    ["事體", "zy thi", "zythi", "shì tǐ", "事情、事務", "matter; affair; business", "搿樁事體勿急。", "geq tsaon zy thi veq ciq"],
    ["今朝", "cin tsau", "cintsau", "jīn zhāo", "今天、今日", "today", "今朝風蠻大。", "cin tsau fon me du"],
    ["明朝", "min tsau", "mintsau", "míng zhāo", "明天、明日", "tomorrow", "明朝早浪再會。", "min tsau tsau laon tse we"],
    ["昨日", "zoq nyiq", "zoqnyiq", "zuó rì", "昨天、昨日", "yesterday", "昨日落了一日雨。", "zoq nyiq loq leq iq nyiq yu"],
    ["老早", "lau tsau", "lautsau", "lǎo zǎo", "很早以前、早就", "long ago; already", "搿條馬路老早就有了。", "geq diau mo lu lau tsau zieu yeu leq"],
    ["一淘", "iq dau", "iqdau", "yī táo", "一起、一同", "together", "阿拉一淘吃茶。", "a la iq dau chiq zo"],
    ["吃茶", "chiq zo", "chiqzo", "chī chá", "喝茶、飲茶", "to drink tea", "請進來吃茶。", "chin tsin le chiq zo"],
    ["點心", "ti sin", "tisin", "diǎn xin", "點心、小吃", "snack; dim sum; pastry", "上海點心交關好吃。", "zaon he ti sin ciau kue hau chiq"],
    ["生煎", "san ci", "sanci", "shēng jiān", "生煎包、生煎饅頭", "pan-fried pork bun (shengjian)", "早浪吃一客生煎。", "tsau laon chiq iq khaq san ci"],
    ["湯糰", "thaon doe", "thaondoe", "tāng tuán", "湯圓、湯糰", "glutinous rice ball", "冬至要吃黑芝麻湯糰。", "ton tsy yau chiq heq tsy mo thaon doe"],
    ["弄堂", "lon daon", "londaon", "lòng táng", "巷弄、里弄（上海特色巷道）", "alleyway; lane (Shanghai lilong)", "老弄堂裡蠻靜。", "lau lon daon li me zin"],
    ["外灘", "nga the", "ngathe", "wài tān", "外灘（上海黃浦江畔）", "the Bund (Shanghai)", "夜裡去外灘看燈火。", "ya li chi nga the khoe ten hu"],
    ["蘇州", "su tseu", "sutseu", "sū zhōu", "蘇州（吳語代表名城）", "Suzhou", "蘇州園林交關精緻。", "su tseu yoe lin ciau kue tsin tsy"],
    ["杭州", "ghaon tseu", "ghaontseu", "háng zhōu", "杭州（吳語代表名城）", "Hangzhou", "杭州西湖風景好。", "ghaon tseu si wu fon cin hau"],
    ["寧波", "nyin pu", "nyinpu", "níng bō", "寧波（吳語重要城市）", "Ningbo", "寧波湯糰頂出名。", "nyin pu thaon doe tin tsheq min"],
    ["落雨", "loq yu", "loqyu", "luò yǔ", "下雨、落雨", "to rain", "外頭落雨了，帶把傘。", "nga deu loq yu leq ta po se"],
    ["清爽", "chin saon", "chinsaon", "qīng shuǎng", "乾淨、整潔、俐落、爽快", "clean; neat; refreshing", "房間理得交關清爽。", "vaon ke li teq ciau kue chin saon"],
    ["舒齊", "sy zi", "syzi", "shū qí", "舒服、舒坦、妥貼", "comfortable; at ease", "秋風吹起來蠻舒齊。", "chieu fon tshy chi le me sy zi"],
    ["寫意", "sia i", "siai", "xiě yì", "愜意、舒適、自在", "cozy; carefree; pleasant", "禮拜天屋裡看書交關寫意。", "li pa thi oq li khoe sy ciau kue sia i"],
    ["朋友", "ban yeu", "banyeu", "péng you", "朋友、友人", "friend", "老朋友難得碰頭。", "lau ban yeu ne teq ban deu"],
    ["先生", "si san", "sisan", "xiān sheng", "老師、先生", "teacher; Mr.; sir", "張先生講課蠻仔細。", "tsan si san kaon khu me tsy si"],
    ["看書", "khoe sy", "khoesy", "kàn shū", "讀書、看書", "to read a book", "伊每天夜裡看書。", "yi me thi ya li khoe sy"],
    ["走路", "tseu lu", "tseulu", "zǒu lù", "走路、步行", "to walk", "離屋裡勿遠，走路去。", "li oq li veq yoe tseu lu chi"],
]

TONE_MARKS = {
    "a": "āáǎà",
    "e": "ēéěè",
    "i": "īíǐì",
    "o": "ōóǒò",
    "u": "ūúǔù",
    "ü": "ǖǘǚǜ",
}

BAD_EN_RE = re.compile(
    r"^(?:surname\b|variant of\b|old variant of\b|archaic variant of\b|"
    r"erhua variant of\b|see\s+\S+|used in\b|abbr\.\s+for\b|CL:|Taiwan pr\.|"
    r"Japanese variant|Korean|also written\b|alternative form of\b)",
    re.I,
)
VULGAR_RE = re.compile(r"\b(?:fuck|penis|vagina|cunt|asshole|whore|slut|vulgar|profan)\b", re.I)


def numbered_syllable_to_toned(syl: str) -> str:
    s = syl.strip().lower().replace("u:", "ü").replace("v", "ü")
    if not s:
        return ""
    if s[-1] in "12345":
        tone = int(s[-1])
        base = s[:-1]
    else:
        return s
    if tone in (0, 5):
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


def clean_en_glosses(glosses: List[str], max_len: int = 58) -> str:
    picked: List[str] = []
    seen = set()
    for g in glosses:
        g = re.sub(r"\[[^\]]+\]", "", g)
        g = re.sub(r"\([^)]*\)", "", g).strip()
        g = re.sub(r"\s+", " ", g).strip(" ;,.")
        if not g or len(g) < 2:
            continue
        if BAD_EN_RE.match(g) or VULGAR_RE.search(g):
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


def load_wugniu_dict(path: str) -> Tuple[Dict[str, str], Dict[str, str], Dict[str, int]]:
    """Parse wugniu_zaonhe.dict.yaml -> (char_wu, multi_wu, word_weight)."""
    char_wu: Dict[str, str] = dict(CHAR_WU_OVERRIDES)
    multi_wu: Dict[str, str] = {}
    word_weight: Dict[str, int] = {}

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
            w = parts[0].strip()
            code = parts[1].strip().lower() if len(parts) >= 2 else ""
            wt_raw = parts[2].strip() if len(parts) >= 3 else ""
            wt = 0
            if wt_raw.isdigit():
                wt = int(wt_raw)

            if not w or not PURE_CJK_RE.match(w):
                continue
            if wt > word_weight.get(w, 0):
                word_weight[w] = wt

            if code:
                syls = code.split()
                if len(syls) == len(w) and all(VALID_WU_SYL_RE.match(x) for x in syls):
                    if len(w) == 1:
                        if w not in char_wu:
                            char_wu[w] = syls[0]
                    else:
                        if w not in multi_wu:
                            multi_wu[w] = " ".join(syls)
    return char_wu, multi_wu, word_weight


def resolve_wu_reading(w: str, char_wu: Dict[str, str], multi_wu: Dict[str, str]) -> Optional[str]:
    if len(w) == 1:
        return char_wu.get(w)
    if w in multi_wu:
        return multi_wu[w]
    syls: List[str] = []
    for ch in w:
        c = char_wu.get(ch)
        if not c:
            return None
        syls.append(c)
    return " ".join(syls)


def load_cedict_maps(path: str) -> Tuple[Dict[str, Tuple[str, str]], Dict[str, str]]:
    """Return (trad -> (toned_py, en), simp -> trad) from CC-CEDICT."""
    trad_info: Dict[str, Tuple[str, str]] = {}
    simp_to_trad: Dict[str, str] = {}
    line_re = re.compile(r"^(\S+)\s+(\S+)\s+\[([^\]]+)\]\s+/(.+)/\s*$")
    with gzip.open(path, "rt", encoding="utf-8") as fh:
        for line in fh:
            if not line or line.startswith("#"):
                continue
            m = line_re.match(line)
            if not m:
                continue
            trad, simp, py_num, defs = m.groups()
            if not PURE_CJK_RE.match(trad):
                continue
            # Prefer common words over capitalized proper nouns
            is_proper = bool(py_num and py_num[0].isupper())
            en = clean_en_glosses(defs.split("/"))
            if not en:
                continue
            py = numbered_pinyin_to_toned(py_num)
            if trad not in trad_info or (not is_proper and trad_info[trad][0] and trad_info[trad][0][0].isupper()):
                trad_info[trad] = (py, en)
            if simp not in simp_to_trad and not is_proper:
                simp_to_trad[simp] = trad
    return trad_info, simp_to_trad


def load_zhdict_gloss(db_path: str, opencc: OpenCCConverter) -> Dict[str, Tuple[str, str, str]]:
    """Return trad -> (py, zh_short, en) from zhdict.db."""
    res: Dict[str, Tuple[str, str, str]] = {}
    if not os.path.exists(db_path):
        return res
    con = sqlite3.connect(db_path)
    for trad, py, zh, en in con.execute(
        """
        SELECT trad, pinyin, zh_gloss, en_gloss FROM entry
        WHERE trad != '' AND pinyin != '' AND en_gloss != ''
        ORDER BY CASE source WHEN 'both' THEN 0 WHEN 'cedict' THEN 1 ELSE 2 END ASC, priority DESC, id ASC
        """
    ):
        if trad in res or not PURE_CJK_RE.match(trad):
            continue
        en_clean = clean_en_glosses([x.strip() for x in re.split(r"[;/\n]", en)])
        if not en_clean:
            continue
        zh_short = ""
        if zh:
            first_line = zh.splitlines()[0].strip()
            first_line = re.sub(r"^\[[^\]]+\]\s*", "", first_line).strip()
            first_line = re.sub(r"^[（(][^）)]+[）)]\s*", "", first_line).strip()
            first_line = re.split(r"[。；]", first_line)[0].strip()
            if 2 <= len(first_line) <= 28 and not first_line.startswith(("「", "見", "同")):
                zh_short = opencc.convert(first_line)
        res[trad] = (py, zh_short, en_clean)
    con.close()
    return res


def main() -> None:
    opencc = OpenCCConverter(DEFAULT_OPENCC_DIR)
    char_wu, multi_wu, word_weight = load_wugniu_dict(WUGNIU_YAML)
    cedict_trad, simp_to_trad = load_cedict_maps(CEDICT_GZ)
    zhdict = load_zhdict_gloss(ZHDICT_DB, opencc)

    print(
        f"[wu] sources: char_wu={len(char_wu)}, multi_wu={len(multi_wu)}, "
        f"word_weight={len(word_weight)}, cedict={len(cedict_trad)}, zhdict={len(zhdict)}"
    )

    items: List[List[str]] = []
    seen = set()

    # 1. Curated core 50 Wu / Shanghainese words at 0..49
    for row in CORE_WU_50:
        seen.add(row[0])
        items.append(row)

    # 2. Build priority-ranked candidate list:
    #    (a) High-weight Wu phrases from wugniu_zaonhe.dict.yaml that exist in CEDICT/zhdict
    #    (b) Frequency-ranked general Chinese vocabulary from zh_cn_50k.txt mapped to Traditional Chinese
    #    (c) Remaining multi_wu entries present in CEDICT/zhdict
    ranked_candidates: List[str] = []
    seen_cand = set(seen)

    # (a) Explicit high-weight Wu vocabulary first (gives strong Wu flavor in Core 500!)
    weighted_wu = sorted(
        [(wt, w) for w, wt in word_weight.items() if wt >= 500 and w not in seen_cand],
        key=lambda x: (-x[0], len(x[1]), x[1]),
    )
    for _wt, w in weighted_wu:
        if w in cedict_trad or w in zhdict:
            ranked_candidates.append(w)
            seen_cand.add(w)

    # (b) General frequency ranking from zh_cn_50k.txt (mapped simp -> trad)
    with open(ZH_FREQ_PATH, "r", encoding="utf-8") as fh:
        for line in fh:
            parts = line.strip().split()
            if not parts:
                continue
            simp = parts[0].strip()
            trad = simp_to_trad.get(simp) or opencc.convert(simp)
            if trad in seen_cand or not PURE_CJK_RE.match(trad):
                continue
            if trad in cedict_trad or trad in zhdict:
                ranked_candidates.append(trad)
                seen_cand.add(trad)

    # (c) Remaining explicitly coded multi-char Wu entries with CEDICT/zhdict glosses
    for w in sorted(multi_wu.keys(), key=lambda x: (-word_weight.get(x, 0), len(x), x)):
        if w in seen_cand:
            continue
        if w in cedict_trad or w in zhdict:
            ranked_candidates.append(w)
            seen_cand.add(w)

    # 3. Select top TARGET_COUNT clean entries
    len_dist: Dict[int, int] = defaultdict(int)
    entering_count = 0

    for w in ranked_candidates:
        if len(items) >= TARGET_COUNT:
            break
        if w in seen:
            continue
        wu = resolve_wu_reading(w, char_wu, multi_wu)
        if not wu:
            continue
        wu_plain = wu.replace(" ", "")
        if not wu_plain.isalpha():
            continue

        py = ""
        zh_gloss = ""
        en_gloss = ""
        if w in zhdict:
            py, zh_gloss, en_gloss = zhdict[w]
        elif w in cedict_trad:
            py, en_gloss = cedict_trad[w]
        else:
            continue
        if not en_gloss:
            continue

        seen.add(w)
        items.append([w, wu, wu_plain, py, zh_gloss, en_gloss, "", ""])
        len_dist[len(w)] += 1
        if any(syl.endswith("q") for syl in wu.split()):
            entering_count += 1

    if len(items) != TARGET_COUNT:
        raise RuntimeError(f"Expected {TARGET_COUNT} Wu words, built {len(items)}")

    units = [
        {"id": "core-500", "title": "核心 500", "subtitle": "上海吳語核心口語、人稱與高頻字詞（第 1–50 關）", "from": 0, "count": 500},
        {"id": "common-1500", "title": "常用 1,500", "subtitle": "日常會話與吳語生活詞彙（第 51–150 關）", "from": 500, "count": 1000},
        {"id": "intermediate-3000", "title": "進階 3,000", "subtitle": "清濁對立、入聲詞與複合詞彙（第 151–300 關）", "from": 1500, "count": 1500},
        {"id": "advanced-6000", "title": "高階 6,000", "subtitle": "書面語文白讀與高頻雙字詞（第 301–600 關）", "from": 3000, "count": 3000},
        {"id": "master-10500", "title": "精通 10,500", "subtitle": "完整萬詞吳語詞彙與成語覆蓋（第 601–1,050 關）", "from": 6000, "count": 4500},
    ]

    size_bytes = write_columnar_json(OUT_PATH, units, KEYS, items)
    print(
        f"[wu] wrote {len(items)} words ({size_bytes / 1024:.1f} KB) | "
        f"len_dist={dict(sorted(len_dist.items()))} entering_q={entering_count}"
    )
    print("[wu] sample[50..55]:", items[50:56])
    print("[wu] sample[-3:]:", items[-3:])


if __name__ == "__main__":
    main()
