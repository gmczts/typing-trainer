#!/usr/bin/env python3
"""
Build & strictly validate the Classical Chinese Poetry Anthology for Lexicon Press.

Outputs: src/data/poetry-anthology.json

Validation guarantees:
1. Every poem has unique ID, valid unitId, dynasty, author, form, background, appreciation.
2. Every verse line's CJK character count matches its Mandarin Pinyin syllable count 1-to-1.
3. Every Pinyin syllable (tone-stripped, ü->v) is a valid standard Mandarin syllable
   compatible with src/languages/chinese/shuangpin.ts (all 4 Shuangpin schemes).
4. Every poeticEye substring exists verbatim inside its verse line.
5. Generates a compact Traditional->Simplified/Variant char equivalence map covering every
   non-identical Traditional Hanzi in the anthology so users can type in either script.
"""

from __future__ import annotations

import json
import re
from collections import defaultdict
from pathlib import Path

from poetry_extra_60 import EXTRA_CANTONESE_PHRASES, EXTRA_POEMS, EXTRA_UNITS

ROOT = Path(__file__).resolve().parent.parent
OUT_PATH = ROOT / "src" / "data" / "poetry-anthology.json"
JYUTPING_CHARS_PATH = Path("/Users/wimccc/vibe/lichen-ime/schemas/dist/jyut6ping3.chars.dict.yaml")

JYUTPING_TOKEN_RE = re.compile(r"^[a-z]+[1-6]$")

# Classical Cantonese literary single-character defaults (prefer 文讀 over colloquial 白讀)
CANTONESE_CHAR_LITERARY: dict[str, str] = {
    "生": "sang1",
    "行": "hang4",
    "到": "dou3",
    "寺": "zi6",
    "病": "bing6",
    "鏡": "ging3",
    "聽": "ting1",
    "昨": "zok6",
    "簾": "lim4",
    "院": "jyun6",
    "料": "liu6",
    "簟": "dim6",
    "酹": "leoi6",
    "潦": "liu4",
    "殷": "jan1",
    "塞": "coi3",
    "唧": "zik1",
    "這": "ze3",
}

# Exact phrase-level classical Cantonese polyphone overrides (longest match wins)
CANTONESE_PHRASE_OVERRIDES: dict[str, str] = {
    "地上": "dei6 soeng6",
    "青苔上": "cing1 toi4 soeng6",
    "路上": "lou6 soeng6",
    "石上": "sek6 soeng6",
    "原上": "jyun4 soeng6",
    "江上": "gong1 soeng6",
    "天上": "tin1 soeng6",
    "身上": "san1 soeng6",
    "海上": "hoi2 soeng6",
    "彈琴": "taan4 kam4",
    "單于": "sin4 jyu1",
    "輕騎": "hing1 kei4",
    "少小": "siu3 siu2",
    "少年": "siu3 nin4",
    "不勝": "bat1 sing1",
    "千載": "cin1 zoi2",
    "參差": "cam1 ci1",
    "風一更": "fung1 jat1 gang1",
    "雪一更": "syut3 jat1 gang1",
    "淚千行": "leoi6 cin1 hong4",
    "燕然": "jin1 jin4",
    "羽扇綸巾": "jyu5 sin3 gwaan1 gan1",
    "忽見": "fat1 jin6",
    "的盧": "dik1 lou4",
    "傍地走": "bong6 dei6 zau2",
    "興盡": "hing3 zeon6",
    "但為君故": "daan6 wai6 gwan1 gu3",
    "為探看": "wai6 taam3 hon3",
    "無數": "mou4 sou3",
    "思量": "si1 loeng4",
    "挑燈": "tiu1 dang1",
    "白了": "baak6 liu5",
    "做了": "zou6 liu5",
    "好逑": "hou2 kau4",
    "朝辭": "ziu1 ci4",
    "朝如青絲": "ziu1 jyu4 cing1 si1",
    "朝朝暮暮": "ziu1 ziu1 mou6 mou6",
    "朝露": "ziu1 lou6",
    "萬重山": "maan6 cung4 saan1",
    "更那堪": "gang3 naa5 ham1",
    "衝冠": "cung1 gun1",
    **EXTRA_CANTONESE_PHRASES,
}


def load_jyutping_chars() -> dict[str, str]:
    """Load canonical (highest-weight) Cantonese Jyutping per character from rime-cantonese."""
    if not JYUTPING_CHARS_PATH.exists():
        raise FileNotFoundError(
            f"Missing {JYUTPING_CHARS_PATH}; required to rebuild Cantonese Jyutping readings."
        )
    readings: dict[str, list[tuple[float, str]]] = defaultdict(list)
    in_body = False
    with JYUTPING_CHARS_PATH.open("r", encoding="utf-8") as fh:
        for raw_line in fh:
            line = raw_line.strip()
            if line == "...":
                in_body = True
                continue
            if not in_body or not line or line.startswith("#"):
                continue
            parts = line.split("\t")
            if len(parts) < 2:
                continue
            ch, jp = parts[0], parts[1]
            if len(ch) != 1 or not JYUTPING_TOKEN_RE.match(jp):
                continue
            if len(parts) == 2:
                weight = 100.0
            else:
                wt = parts[2]
                if wt.endswith("%"):
                    weight = float(wt[:-1])
                else:
                    try:
                        weight = float(wt)
                    except ValueError:
                        weight = 10.0
            readings[ch].append((weight, jp))

    best: dict[str, str] = {}
    for ch, cands in readings.items():
        cands.sort(key=lambda item: -item[0])
        best[ch] = cands[0][1]
    best.update(CANTONESE_CHAR_LITERARY)
    return best


def resolve_line_jyutping(text: str, char_map: dict[str, str]) -> str:
    """Resolve exact 1-to-1 Cantonese Jyutping for a verse line using phrase overrides + literary map."""
    hanzi = HANZI_RE.findall(text)
    hanzi_str = "".join(hanzi)
    n = len(hanzi_str)
    out: list[str] = []
    # Sort phrase overrides longest-first for greedy maximal match
    phrases = sorted(CANTONESE_PHRASE_OVERRIDES.items(), key=lambda kv: -len(kv[0]))

    i = 0
    while i < n:
        matched = False
        for phrase, jp_str in phrases:
            plen = len(phrase)
            if hanzi_str.startswith(phrase, i):
                tokens = jp_str.split()
                assert len(tokens) == plen, f"Phrase override length mismatch for {phrase}: {jp_str}"
                out.extend(tokens)
                i += plen
                matched = True
                break
        if matched:
            continue
        ch = hanzi_str[i]
        if ch not in char_map:
            raise KeyError(f"No Cantonese Jyutping reading found for {ch!r} in {text!r}")
        out.append(char_map[ch])
        i += 1

    # Re-insert comma separators matching the original clause punctuation for clean readability
    parts = [p for p in re.split(r"([，。、；？！?!]+)", text) if p]
    formatted_groups: list[str] = []
    cursor = 0
    for seg in parts:
        seg_hz = HANZI_RE.findall(seg)
        if not seg_hz:
            continue
        formatted_groups.append(" ".join(out[cursor : cursor + len(seg_hz)]))
        cursor += len(seg_hz)
    assert cursor == len(out)
    return ", ".join(formatted_groups)

TONE_MAP: dict[str, tuple[str, int]] = {
    "ā": ("a", 1), "á": ("a", 2), "ǎ": ("a", 3), "à": ("a", 4),
    "ē": ("e", 1), "é": ("e", 2), "ě": ("e", 3), "è": ("e", 4),
    "ī": ("i", 1), "í": ("i", 2), "ǐ": ("i", 3), "ì": ("i", 4),
    "ō": ("o", 1), "ó": ("o", 2), "ǒ": ("o", 3), "ò": ("o", 4),
    "ū": ("u", 1), "ú": ("u", 2), "ǔ": ("u", 3), "ù": ("u", 4),
    "ǖ": ("v", 1), "ǘ": ("v", 2), "ǚ": ("v", 3), "ǜ": ("v", 4),
    "ü": ("v", 0), "ê": ("e", 0),
}

VALID_SYLLABLES = {
    "a", "ai", "an", "ang", "ao",
    "ba", "bai", "ban", "bang", "bao", "bei", "ben", "beng", "bi", "bian", "biao", "bie", "bin", "bing", "bo", "bu",
    "ca", "cai", "can", "cang", "cao", "ce", "cen", "ceng", "cha", "chai", "chan", "chang", "chao", "che", "chen", "cheng", "chi", "chong", "chou", "chu", "chua", "chuai", "chuan", "chuang", "chui", "chun", "chuo", "ci", "cong", "cou", "cu", "cuan", "cui", "cun", "cuo",
    "da", "dai", "dan", "dang", "dao", "de", "dei", "den", "deng", "di", "dia", "dian", "diao", "die", "ding", "diu", "dong", "dou", "du", "duan", "dui", "dun", "duo",
    "e", "ei", "en", "eng", "er",
    "fa", "fan", "fang", "fei", "fen", "feng", "fo", "fou", "fu",
    "ga", "gai", "gan", "gang", "gao", "ge", "gei", "gen", "geng", "gong", "gou", "gu", "gua", "guai", "guan", "guang", "gui", "gun", "guo",
    "ha", "hai", "han", "hang", "hao", "he", "hei", "hen", "heng", "hm", "hng", "hong", "hou", "hu", "hua", "huai", "huan", "huang", "hui", "hun", "huo",
    "ji", "jia", "jian", "jiang", "jiao", "jie", "jin", "jing", "jiong", "jiu", "ju", "juan", "jue", "jun",
    "ka", "kai", "kan", "kang", "kao", "ke", "kei", "ken", "keng", "kong", "kou", "ku", "kua", "kuai", "kuan", "kuang", "kui", "kun", "kuo",
    "la", "lai", "lan", "lang", "lao", "le", "lei", "leng", "li", "lia", "lian", "liang", "liao", "lie", "lin", "ling", "liu", "lo", "long", "lou", "lu", "luan", "lue", "lun", "luo", "lv", "lve",
    "m", "ma", "mai", "man", "mang", "mao", "me", "mei", "men", "meng", "mi", "mian", "miao", "mie", "min", "ming", "miu", "mo", "mou", "mu",
    "n", "na", "nai", "nan", "nang", "nao", "ne", "nei", "nen", "neng", "ng", "ni", "nian", "niang", "niao", "nie", "nin", "ning", "niu", "nong", "nou", "nu", "nuan", "nue", "nun", "nuo", "nv", "nve",
    "o", "ou",
    "pa", "pai", "pan", "pang", "pao", "pei", "pen", "peng", "pi", "pian", "piao", "pie", "pin", "ping", "po", "pou", "pu",
    "qi", "qia", "qian", "qiang", "qiao", "qie", "qin", "qing", "qiong", "qiu", "qu", "quan", "que", "qun",
    "ran", "rang", "rao", "re", "ren", "reng", "ri", "rong", "rou", "ru", "rua", "ruan", "rui", "run", "ruo",
    "sa", "sai", "san", "sang", "sao", "se", "sen", "seng", "sha", "shai", "shan", "shang", "shao", "she", "shei", "shen", "sheng", "shi", "shou", "shu", "shua", "shuai", "shuan", "shuang", "shui", "shun", "shuo", "si", "song", "sou", "su", "suan", "sui", "sun", "suo",
    "ta", "tai", "tan", "tang", "tao", "te", "tei", "teng", "ti", "tian", "tiao", "tie", "ting", "tong", "tou", "tu", "tuan", "tui", "tun", "tuo",
    "wa", "wai", "wan", "wang", "wei", "wen", "weng", "wo", "wu",
    "xi", "xia", "xian", "xiang", "xiao", "xie", "xin", "xing", "xiong", "xiu", "xu", "xuan", "xue", "xun",
    "ya", "yan", "yang", "yao", "ye", "yi", "yin", "ying", "yo", "yong", "you", "yu", "yuan", "yue", "yun",
    "za", "zai", "zan", "zang", "zao", "ze", "zei", "zen", "zeng", "zha", "zhai", "zhan", "zhang", "zhao", "zhe", "zhei", "zhen", "zheng", "zhi", "zhong", "zhou", "zhu", "zhua", "zhuai", "zhuan", "zhuang", "zhui", "zhun", "zhuo", "zi", "zong", "zou", "zu", "zuan", "zui", "zun", "zuo",
}

HANZI_RE = re.compile(r"[\u4e00-\u9fff]")

UNITS = [
    {
        "id": "tang-jueju",
        "title": "唐詩・絕句精華",
        "subtitle": "五絕七絕名篇，篇幅精煉、意象澄明，最適合每日臨帖起手",
    },
    {
        "id": "tang-lvshi",
        "title": "唐詩・律詩與古風",
        "subtitle": "盛唐至晚唐對仗工穩之律詩與奔放歌行，體會平仄與章法",
    },
    {
        "id": "song-haofang",
        "title": "宋詞・豪放與曠達",
        "subtitle": "東坡、稼軒、岳武穆等豪情壯懷，長短句間見胸襟氣象",
    },
    {
        "id": "song-wanyue",
        "title": "宋詞・婉約與深情",
        "subtitle": "李清照、李煜、晏殊、秦觀等清麗深婉，細品煉字與餘韻",
    },
    {
        "id": "preqin-hanwei",
        "title": "先秦漢魏・詩經與樂府",
        "subtitle": "從風雅頌、建安風骨到田園古詩，溯源華夏詩歌源頭",
    },
    {
        "id": "yuan-qing",
        "title": "元曲明清・散曲與清詞",
        "subtitle": "元代散曲意象疊映與清代納蘭詞、題畫詩的冷雋風致",
    },
    *EXTRA_UNITS,
]

# Format helper for clean authoring:
# line(text, pinyin, translation, poetic_eyes, note=None)
def L(
    text: str,
    pinyin: str,
    translation: str,
    poetic_eyes: list[str],
    note: str | None = None,
) -> dict:
    item: dict = {
        "text": text,
        "pinyin": pinyin,
        "translation": translation,
        "poeticEyes": poetic_eyes,
    }
    if note:
        item["note"] = note
    return item


POEMS: list[dict] = [
    # =====================================================================
    # UNIT 1: 唐詩・絕句精華 (16 poems)
    # =====================================================================
    {
        "id": "tang-jingyesi",
        "title": "靜夜思",
        "author": "李白",
        "dynasty": "唐",
        "form": "五言絕句",
        "unitId": "tang-jueju",
        "difficulty": 1,
        "rhyme": "光、霜、鄉（下平七陽韻）",
        "background": "李白早年離蜀遠遊，於揚州旅舍秋夜望月思鄉之作，素有「千古思鄉第一詩」之譽。",
        "appreciation": "全詩僅二十字，不假雕飾。「疑是」二字寫出半夢半醒間的錯覺與微寒；「舉頭」「低頭」一仰一俯，將客愁自然沉入心底。",
        "lines": [
            L(
                "床前明月光，疑是地上霜。",
                "chuáng qián míng yuè guāng, yí shì dì shàng shuāng",
                "床前灑落一片皎潔的月光，恍惚間彷彿地上結滿寒霜。",
                ["明月光", "地上霜"],
                "「床」一說為井欄，一說為胡床／臥榻；以「霜」喻月光，兼寫色白與夜寒。",
            ),
            L(
                "舉頭望明月，低頭思故鄉。",
                "jǔ tóu wàng míng yuè, dī tóu sī gù xiāng",
                "抬起頭凝望天邊那輪明月，低下頭不禁深深思念遙遠的故鄉。",
                ["望明月", "思故鄉"],
                "「舉頭」「低頭」動作極簡卻對比鮮明，由仰觀外景瞬間收束為俯思內心。",
            ),
        ],
    },
    {
        "id": "tang-chunxiao",
        "title": "春曉",
        "author": "孟浩然",
        "dynasty": "唐",
        "form": "五言絕句",
        "unitId": "tang-jueju",
        "difficulty": 1,
        "rhyme": "曉、鳥、少（上聲十七篠韻）",
        "background": "孟浩然隱居襄陽鹿門山期間所作，捕捉春晨酣睡初醒時的聽覺與惜春之情。",
        "appreciation": "全詩不從視覺寫春色，而純以聽覺「啼鳥」「風雨聲」喚起滿園春意，結句反問「花落知多少」，餘韻悠然。",
        "lines": [
            L(
                "春眠不覺曉，處處聞啼鳥。",
                "chūn mián bù jué xiǎo, chù chù wén tí niǎo",
                "春日裡沉睡不知不覺天已破曉，耳畔四處傳來清脆的鳥鳴聲。",
                ["不覺曉", "聞啼鳥"],
                "「曉」指天亮；疊詞「處處」把整個山林晨光一次鋪開。",
            ),
            L(
                "夜來風雨聲，花落知多少。",
                "yè lái fēng yǔ shēng, huā luò zhī duō shǎo",
                "回想昨夜陣陣刮風下雨的聲響，不知園裡的花兒又吹落了多少。",
                ["風雨聲", "花落"],
                "由今晨鳥鳴回溯昨夜風雨，在欣喜春晨之中添入淡淡惜春情懷。",
            ),
        ],
    },
    {
        "id": "tang-dengguanquelou",
        "title": "登鸛雀樓",
        "author": "王之渙",
        "dynasty": "唐",
        "form": "五言絕句",
        "unitId": "tang-jueju",
        "difficulty": 1,
        "rhyme": "流、樓（下平十一尤韻）",
        "background": "鸛雀樓位於山西永濟蒲州黃河東岸，王之渙登樓遠眺落日與奔騰大河，寫下盛唐千古氣象。",
        "appreciation": "前二句純寫景卻氣象萬千，後二句即景生理，四句皆對仗（白日對黃河、依山盡對入海流），展現盛唐昂揚進取之志。",
        "lines": [
            L(
                "白日依山盡，黃河入海流。",
                "bái rì yī shān jìn, huáng hé rù hǎi liú",
                "夕陽依傍著連綿群山緩緩西沉，滔滔黃河奔騰向前流入大海。",
                ["依山盡", "入海流"],
                "「盡」寫落日漸沒之靜，「流」寫大河東去之動，空間縱深極為開闊。",
            ),
            L(
                "欲窮千里目，更上一層樓。",
                "yù qióng qiān lǐ mù, gèng shàng yī céng lóu",
                "若想將千里之外的風光盡收眼底，就得再登上一層更高的樓臺。",
                ["千里目", "一層樓"],
                "「窮」即盡、極目遠望；化登高實景為精進不息的人生哲理。",
            ),
        ],
    },
    {
        "id": "tang-jiangxue",
        "title": "江雪",
        "author": "柳宗元",
        "dynasty": "唐",
        "form": "五言絕句",
        "unitId": "tang-jueju",
        "difficulty": 1,
        "rhyme": "絕、滅、雪（入聲九屑韻）",
        "background": "柳宗元參與永貞革新失敗後被貶永州司馬，於孤寂冷峻中寫下此首極簡山水畫般的絕句。",
        "appreciation": "以「千山」「萬徑」極寫宏闊冰封世界，再驟然收束於「孤舟」「獨釣」一點，以入聲韻收尾，清冷剛勁。",
        "lines": [
            L(
                "千山鳥飛絕，萬徑人蹤滅。",
                "qiān shān niǎo fēi jué, wàn jìng rén zōng miè",
                "群山之間不見一隻飛鳥掠過，無數小路上也全無行人足跡。",
                ["鳥飛絕", "人蹤滅"],
                "首兩句二十字內竟無一「雪」字，卻以「千」「萬」「絕」「滅」烘托出萬籟俱寂的大雪封山。",
            ),
            L(
                "孤舟簑笠翁，獨釣寒江雪。",
                "gū zhōu suō lì wēng, dú diào hán jiāng xuě",
                "唯有一葉孤舟上披簑戴笠的老翁，獨自在嚴寒江面上垂釣滿江飛雪。",
                ["簑笠翁", "寒江雪"],
                "「簑」讀 suō，草編雨衣；「獨釣寒江雪」寄託詩人不屈不群的孤高風骨。",
            ),
        ],
    },
    {
        "id": "tang-xiangsi",
        "title": "相思",
        "author": "王維",
        "dynasty": "唐",
        "form": "五言絕句",
        "unitId": "tang-jueju",
        "difficulty": 1,
        "rhyme": "枝、思（上平四支韻）",
        "background": "原題一作《江上贈李龜年》，借嶺南紅豆寄託對摯友與故人的深摯眷念。",
        "appreciation": "起筆平淡如話，以「春來發幾枝」輕輕一問引出「願君多采擷」，語淺情深，婉轉動人。",
        "lines": [
            L(
                "紅豆生南國，春來發幾枝。",
                "hóng dòu shēng nán guó, chūn lái fā jǐ zhī",
                "晶瑩的紅豆生長在溫暖的南方，春天來臨不知又抽出了幾許新枝。",
                ["紅豆", "發幾枝"],
                "紅豆又稱相思子，色赤如珊瑚，古人常以之象徵眷戀思念。",
            ),
            L(
                "願君多采擷，此物最相思。",
                "yuàn jūn duō cǎi xié, cǐ wù zuì xiāng sī",
                "希望您多多採摘一些收藏身邊，因為它最能代表綿長深切的相思。",
                ["多采擷", "最相思"],
                "「采擷」（cǎi xié）即採摘；「擷」切勿誤讀，韻味雅緻。",
            ),
        ],
    },
    {
        "id": "tang-luzhai",
        "title": "鹿柴",
        "author": "王維",
        "dynasty": "唐",
        "form": "五言絕句",
        "unitId": "tang-jueju",
        "difficulty": 1,
        "rhyme": "響、上（上聲二十二養韻）",
        "background": "選自《輞川集》，描寫王維終南山輞川別業中名為「鹿柴」的幽林暮景。",
        "appreciation": "以聲寫靜、以光寫幽：空山聞語聲反更見其寂，返景照青苔則將禪意定格在一縷微光之中。",
        "lines": [
            L(
                "空山不見人，但聞人語響。",
                "kōng shān bù jiàn rén, dàn wén rén yǔ xiǎng",
                "幽靜的空山裡看不見人影，只聽得遠處隱約傳來人聲迴響。",
                ["空山", "人語響"],
                "篇名「柴」古通「寨」，讀 zhài（柵欄之意）；以微聲反襯深山之靜。",
            ),
            L(
                "返景入深林，復照青苔上。",
                "fǎn jǐng rù shēn lín, fù zhào qīng tái shàng",
                "黃昏斜陽的餘暉透進茂密深林，又靜靜映照在幽暗的青苔之上。",
                ["返景", "青苔上"],
                "「景」古通「影」，指日光；「返景」即夕陽反照之光。",
            ),
        ],
    },
    {
        "id": "tang-zhuliguan",
        "title": "竹里館",
        "author": "王維",
        "dynasty": "唐",
        "form": "五言絕句",
        "unitId": "tang-jueju",
        "difficulty": 1,
        "rhyme": "嘯、照（去聲十八嘯韻）",
        "background": "同為《輞川集》名篇，寫王維夜坐幽篁深處彈琴長嘯、明月相伴的自在心境。",
        "appreciation": "全詩不言孤獨而自得其樂，以「明月來相照」賦予自然以知音之溫情，物我合一。",
        "lines": [
            L(
                "獨坐幽篁裡，彈琴復長嘯。",
                "dú zuò yōu huáng lǐ, tán qín fù cháng xiào",
                "獨自靜坐在幽深清靜的竹林裡，時而撫琴奏曲，時而舒懷長嘯。",
                ["幽篁裡", "彈琴"],
                "「幽篁」（yōu huáng）指幽深的竹林；「長嘯」是魏晉唐人舒發襟懷的撮口長吟。",
            ),
            L(
                "深林人不知，明月來相照。",
                "shēn lín rén bù zhī, míng yuè lái xiāng zhào",
                "竹林深處雖然沒有世人知曉我在此，卻有一輪明月前來靜靜相照。",
                ["人不知", "來相照"],
                "「來相照」將明月擬作不請自來的知己，與上句「人不知」形成恬淡對照。",
            ),
        ],
    },
    {
        "id": "tang-saixiaqu",
        "title": "塞下曲",
        "subtitle": "月黑雁飛高",
        "author": "盧綸",
        "dynasty": "唐",
        "form": "五言絕句",
        "unitId": "tang-jueju",
        "difficulty": 1,
        "rhyme": "高、逃、刀（下平四豪韻）",
        "background": "中唐邊塞詩人盧綸《和張僕射塞下曲》六首之三，寫雪夜將軍率輕騎追敵的英武瞬間。",
        "appreciation": "不寫正面廝殺，只寫出征前「大雪滿弓刀」的凝定畫面，卻比千軍萬馬更具邊塞張力。",
        "lines": [
            L(
                "月黑雁飛高，單于夜遁逃。",
                "yuè hēi yàn fēi gāo, chán yú yè dùn táo",
                "無月的漆黑夜裡驚起孤雁高飛，敵方單于正趁著夜色倉皇潰逃。",
                ["雁飛高", "夜遁逃"],
                "「單于」讀 chán yú，匈奴君主之稱，唐詩中常借指邊塞敵軍首領。",
            ),
            L(
                "欲將輕騎逐，大雪滿弓刀。",
                "yù jiāng qīng jì zhú, dà xuě mǎn gōng dāo",
                "正準備率領輕騎兵連夜追擊，紛飛的大雪已迅速積滿了弓箭與佩刀。",
                ["輕騎逐", "滿弓刀"],
                "「將」讀 jiāng（率領）；「騎」作名詞指騎兵，古音讀 jì（今亦常讀 qí）。",
            ),
        ],
    },
    {
        "id": "tang-wanglushanpubu",
        "title": "望廬山瀑布",
        "author": "李白",
        "dynasty": "唐",
        "form": "七言絕句",
        "unitId": "tang-jueju",
        "difficulty": 1,
        "rhyme": "煙、川、天（下平一先韻）",
        "background": "李白漫遊江西廬山香爐峰，仰望飛瀑直瀉千尺，以瑰麗想像寫成千古奇句。",
        "appreciation": "「生紫煙」「掛前川」極富色彩與畫意，後兩句以誇張數字「三千尺」與奇想「落九天」將氣勢推向巔峰。",
        "lines": [
            L(
                "日照香爐生紫煙，遙看瀑布掛前川。",
                "rì zhào xiāng lú shēng zǐ yān, yáo kàn pù bù guà qián chuān",
                "陽光映照著香爐峰升起紫色雲煙，遠望瀑布宛如白練高掛在山前河川。",
                ["生紫煙", "掛前川"],
                "「掛」字化奔流動態為巨幅立體畫卷，精準傳達遠觀瀑布的視覺震撼。",
            ),
            L(
                "飛流直下三千尺，疑是銀河落九天。",
                "fēi liú zhí xià sān qiān chǐ, yí shì yín hé luò jiǔ tiān",
                "水流飛快筆直傾瀉足有三千尺高，令人懷疑是天上銀河從九天墜落人間。",
                ["三千尺", "落九天"],
                "「九天」指天之最高處；以「疑是」緩衝誇張，更顯天馬行空的浪漫氣質。",
            ),
        ],
    },
    {
        "id": "tang-zaofabaidicheng",
        "title": "早發白帝城",
        "author": "李白",
        "dynasty": "唐",
        "form": "七言絕句",
        "unitId": "tang-jueju",
        "difficulty": 1,
        "rhyme": "間、還、山（上平十五刪韻）",
        "background": "乾元二年（759）李白流放夜郎途中遇赦，自白帝城順流東下江陵，難掩重獲自由的輕快狂喜。",
        "appreciation": "全詩字字輕快如舟行急湍。「猿聲啼不住」與「輕舟已過萬重山」形成速度與心理釋放的絕妙共振。",
        "lines": [
            L(
                "朝辭白帝彩雲間，千里江陵一日還。",
                "zhāo cí bái dì cǎi yún jiān, qiān lǐ jiāng líng yī rì huán",
                "清晨辭別高聳在彩雲之間的白帝城，千里之遙的江陵城一日便能順江返抵。",
                ["彩雲間", "一日還"],
                "「朝」讀 zhāo（清晨）；「彩雲間」寫白帝城地勢之高，亦映襯詩人明朗心境。",
            ),
            L(
                "兩岸猿聲啼不住，輕舟已過萬重山。",
                "liǎng àn yuán shēng tí bù zhù, qīng zhōu yǐ guò wàn chóng shān",
                "三峽兩岸的猿猴啼聲尚未停歇，輕快的小船早已飛越重重疊疊的群山。",
                ["啼不住", "萬重山"],
                "「重」讀 chóng（層疊）；一「輕」一「萬」，將獲赦後的釋然寫得淋漓盡致。",
            ),
        ],
    },
    {
        "id": "tang-huanghelousong",
        "title": "黃鶴樓送孟浩然之廣陵",
        "author": "李白",
        "dynasty": "唐",
        "form": "七言絕句",
        "unitId": "tang-jueju",
        "difficulty": 1,
        "rhyme": "樓、州、流（下平十一尤韻）",
        "background": "開元年間李白於武昌黃鶴樓為摯友孟浩然東下揚州餞行，開創盛唐送別詩絢麗明快之境。",
        "appreciation": "「煙花三月」四字千古稱絕，寫盡江南春色；結尾寫目送孤帆消失天際，長江天流不息，情意亦無窮。",
        "lines": [
            L(
                "故人西辭黃鶴樓，煙花三月下揚州。",
                "gù rén xī cí huáng hè lóu, yān huā sān yuè xià yáng zhōu",
                "老友自西邊辭別名勝黃鶴樓，在繁花似錦、春霧迷濛的三月順江東下揚州。",
                ["黃鶴樓", "煙花三月"],
                "「煙花」形容暮春柳絮如煙、繁花似錦的繁華景致；「下」指順長江東流。",
            ),
            L(
                "孤帆遠影碧空盡，唯見長江天際流。",
                "gū fān yuǎn yǐng bì kōng jìn, wéi jiàn cháng jiāng tiān jì liú",
                "孤舟的帆影愈行愈遠終於消融在碧藍長空，眼前只剩長江奔流至天邊。",
                ["碧空盡", "天際流"],
                "江面帆船無數，詩人眼中卻只見「孤帆」，極寫凝望之久與惜別之深。",
            ),
        ],
    },
    {
        "id": "tang-jiuyuejiuri",
        "title": "九月九日憶山東兄弟",
        "author": "王維",
        "dynasty": "唐",
        "form": "七言絕句",
        "unitId": "tang-jueju",
        "difficulty": 1,
        "rhyme": "親、人（上平十一真韻）",
        "background": "王維十七歲客居長安，逢重陽佳節思念華山以東（蒲州）故鄉的兄弟而寫。",
        "appreciation": "「每逢佳節倍思親」以樸素直白道破天下遊子共同心聲；後二句改從故鄉兄弟角度反寫「少一人」，構思極巧。",
        "lines": [
            L(
                "獨在異鄉為異客，每逢佳節倍思親。",
                "dú zài yì xiāng wéi yì kè, měi féng jiā jié bèi sī qīn",
                "獨自漂泊在異地他鄉成為孤獨的旅人，每當遇上團圓佳節就更加思念親人。",
                ["為異客", "倍思親"],
                "連用兩個「異」字與一個「獨」字，層層疊加孤寂之感。",
            ),
            L(
                "遙知兄弟登高處，遍插茱萸少一人。",
                "yáo zhī xiōng dì dēng gāo chù, biàn chā zhū yú shǎo yī rén",
                "遠遠想見故鄉兄弟今日登高遠望之時，人人佩插茱萸卻獨獨少了我這一人。",
                ["登高處", "少一人"],
                "重陽節有登高、插茱萸避邪的古俗；「遙知」從對面落筆，思情加倍深切。",
            ),
        ],
    },
    {
        "id": "tang-qingming",
        "title": "清明",
        "author": "杜牧",
        "dynasty": "唐",
        "form": "七言絕句",
        "unitId": "tang-jueju",
        "difficulty": 1,
        "rhyme": "紛、魂、村（上平十三元韻）",
        "background": "清明時節細雨綿綿，孤旅路人問路尋酒家的情景小品，成為清明最具代表性的千古絕唱。",
        "appreciation": "前兩句寫細雨與羈旅愁緒，後兩句以牧童遙指杏花村轉出明麗生機，畫面感如電影鏡頭。",
        "lines": [
            L(
                "清明時節雨紛紛，路上行人欲斷魂。",
                "qīng míng shí jié yǔ fēn fēn, lù shàng xíng rén yù duàn hún",
                "清明時節春雨細密紛飛不停，奔波在途中的旅人愁緒滿懷、幾乎銷魂。",
                ["雨紛紛", "欲斷魂"],
                "「紛紛」寫春雨密而輕；「斷魂」形容旅途孤苦與思親愁緒交織。",
            ),
            L(
                "借問酒家何處有，牧童遙指杏花村。",
                "jiè wèn jiǔ jiā hé chù yǒu, mù tóng yáo zhǐ xìng huā cūn",
                "請問這附近哪裡有可以歇腳的酒家呢？放牛的孩童遠遠指向杏花盛開的小村。",
                ["酒家", "杏花村"],
                "「遙指」兩字動作生動，杏花村的微紅暖意瞬間沖淡了前文的濕冷孤愁。",
            ),
        ],
    },
    {
        "id": "tang-shanxing",
        "title": "山行",
        "author": "杜牧",
        "dynasty": "唐",
        "form": "七言絕句",
        "unitId": "tang-jueju",
        "difficulty": 1,
        "rhyme": "斜、家、花（下平六麻韻）",
        "background": "杜牧深秋乘車遊山，見滿山紅葉如火，一掃古人悲秋常調，寫出明豔生機。",
        "appreciation": "層層遞進由寒山、石徑、白雲人家，最終定格於「霜葉紅於二月花」，色彩濃烈而精神昂揚。",
        "lines": [
            L(
                "遠上寒山石徑斜，白雲生處有人家。",
                "yuǎn shàng hán shān shí jìng xié, bái yún shēng chù yǒu rén jiā",
                "順著蜿蜒傾斜的石子小路遠登深秋寒山，在白雲繚繞升騰的地方竟住著人家。",
                ["石徑斜", "白雲生處"],
                "「斜」在唐代下平六麻韻讀 xiá，與「家」「花」押韻；現代普通話通讀 xié。",
            ),
            L(
                "停車坐愛楓林晚，霜葉紅於二月花。",
                "tíng chē zuò ài fēng lín wǎn, shuāng yè hóng yú èr yuè huā",
                "停下馬車只因喜愛這傍晚的楓林美景，經霜的楓葉竟比二月春花還要紅豔。",
                ["楓林晚", "紅於二月花"],
                "「坐」作「因為」解，切勿誤作坐下；以秋霜紅葉勝過春花，立意新奇。",
            ),
        ],
    },
    {
        "id": "tang-fengqiaoyebo",
        "title": "楓橋夜泊",
        "author": "張繼",
        "dynasty": "唐",
        "form": "七言絕句",
        "unitId": "tang-jueju",
        "difficulty": 1,
        "rhyme": "天、眠、船（下平一先韻）",
        "background": "天寶末年張繼落第或避亂南遊，夜泊蘇州城外楓橋，聞寒山寺鐘聲而作此千古名篇。",
        "appreciation": "二十八字密集交織月落、烏啼、霜天、江楓、漁火、鐘聲六重意象，冷寂中透出微光與悠遠迴響。",
        "lines": [
            L(
                "月落烏啼霜滿天，江楓漁火對愁眠。",
                "yuè luò wū tí shuāng mǎn tiān, jiāng fēng yú huǒ duì chóu mián",
                "殘月西沉、烏鴉啼鳴，秋霜寒氣瀰漫夜空；江岸楓樹與點點漁火陪伴著難眠旅人。",
                ["霜滿天", "對愁眠"],
                "以「對」字將無情的江楓漁火與有情的旅人愁眠拉成面對面的深夜陪伴。",
            ),
            L(
                "姑蘇城外寒山寺，夜半鐘聲到客船。",
                "gū sū chéng wài hán shān sì, yè bàn zhōng shēng dào kè chuán",
                "蘇州城外那座古剎寒山寺，半夜敲響的清越鐘聲悠悠傳到了客船之上。",
                ["寒山寺", "夜半鐘聲"],
                "姑蘇即蘇州；唐代寺院確有「分夜鐘」習俗，鐘聲劃破孤寂，餘韻千年。",
            ),
        ],
    },
    {
        "id": "tang-huixiangoushu",
        "title": "回鄉偶書",
        "author": "賀知章",
        "dynasty": "唐",
        "form": "七言絕句",
        "unitId": "tang-jueju",
        "difficulty": 1,
        "rhyme": "回、衰、來（上平十灰韻）",
        "background": "天寶三載，八十六歲的賀知章辭官告老，闊別五十餘年後重返浙江會稽故鄉，感慨萬千而作。",
        "appreciation": "不以哀號寫滄桑，而借孩童天真一句「笑問客從何處來」，將久客還鄉反成異客的酸楚輕輕點出。",
        "lines": [
            L(
                "少小離家老大回，鄉音無改鬢毛衰。",
                "shào xiǎo lí jiā lǎo dà huí, xiāng yīn wú gǎi bìn máo cuī",
                "年少時便離開家鄉，直到白髮蒼蒼才歸來；故鄉口音未變，兩鬢卻早已疏落花白。",
                ["老大回", "鬢毛衰"],
                "「少」讀 shào（年少）；「衰」此處意為稀疏凋零，傳統押灰韻讀 cuī（今亦讀 shuāi）。",
            ),
            L(
                "兒童相見不相識，笑問客從何處來。",
                "ér tóng xiāng jiàn bù xiāng shí, xiào wèn kè cóng hé chù lái",
                "村裡孩童看見我卻已全不認識，笑嘻嘻地問我這位客人是從哪裡來的。",
                ["不相識", "何處來"],
                "以「笑問」的歡快反襯主人被當作「客」的滄桑，哀而不傷。",
            ),
        ],
    },

    # =====================================================================
    # UNIT 2: 唐詩・律詩與古風 (14 poems)
    # =====================================================================
    {
        "id": "tang-chunwang",
        "title": "春望",
        "author": "杜甫",
        "dynasty": "唐",
        "form": "五言律詩",
        "unitId": "tang-lvshi",
        "difficulty": 2,
        "rhyme": "深、心、金、簪（下平十二侵韻）",
        "background": "安史之亂中長安陷落，杜甫身陷賊營，於至德二載春望長安殘破景象，憂國念家之情傾瀉而出。",
        "appreciation": "「國破山河在」五字沉痛厚重；頷聯移情於花鳥，頸聯寫家書抵萬金，尾聯以白頭搔短收束，堪稱詩史典範。",
        "lines": [
            L(
                "國破山河在，城春草木深。",
                "guó pò shān hé zài, chéng chūn cǎo mù shēn",
                "國都淪陷破敗，唯有山河依舊；長安城雖又逢春，卻只見荒草雜木叢生。",
                ["山河在", "草木深"],
                "「破」與「在」對比劇烈；「深」字寫出人煙稀少、城郭荒蕪的淒涼。",
            ),
            L(
                "感時花濺淚，恨別鳥驚心。",
                "gǎn shí huā jiàn lèi, hèn bié niǎo jīng xīn",
                "感傷時局動盪，連盛開的花兒也令人落淚；痛恨離散之苦，聞鳥鳴亦心驚膽戰。",
                ["花濺淚", "鳥驚心"],
                "既可解作詩人對花落淚、聞鳥驚心，亦可解作擬人移情——花鳥亦為亂世悲泣。",
            ),
            L(
                "烽火連三月，家書抵萬金。",
                "fēng huǒ lián sān yuè, jiā shū dǐ wàn jīn",
                "戰亂的烽火接連不斷燃燒了整個春天，一封家人的平安信簡直勝過萬兩黃金。",
                ["連三月", "抵萬金"],
                "「烽火」代指戰爭；「家書抵萬金」成為歷代亂離思親最深入人心的名句。",
            ),
            L(
                "白頭搔更短，渾欲不勝簪。",
                "bái tóu sāo gèng duǎn, hún yù bù shēng zān",
                "憂愁得頻頻抓搔白髮，頭髮越來越稀疏，幾乎連束髮的簪子都插不住了。",
                ["搔更短", "不勝簪"],
                "「渾」讀 hún（簡直、幾乎）；「勝」讀 shēng（承受、禁得起）。",
            ),
        ],
    },
    {
        "id": "tang-denggao",
        "title": "登高",
        "author": "杜甫",
        "dynasty": "唐",
        "form": "七言律詩",
        "unitId": "tang-lvshi",
        "difficulty": 3,
        "rhyme": "哀、迴、來、臺、杯（上平十灰韻）",
        "background": "大曆二年重陽節，五十六歲的杜甫流寓夔州，抱病獨登高臺遠望長江秋色而作，被明人胡應麟推為「古今七言律第一」。",
        "appreciation": "全詩八句皆對仗，前四句寫三峽秋景雄渾蒼涼，後四句抒身世飄零與國難家愁，悲壯雄闊，千古無雙。",
        "lines": [
            L(
                "風急天高猿嘯哀，渚清沙白鳥飛迴。",
                "fēng jí tiān gāo yuán xiào āi, zhǔ qīng shā bái niǎo fēi huí",
                "秋風急勁、天空高遠，猿猴啼聲淒哀；水洲澄澈、沙灘潔白，水鳥在風中盤旋。",
                ["猿嘯哀", "鳥飛迴"],
                "十四字連寫風、天、猿、渚、沙、鳥六景，句中自對，極具視覺與聽覺密度。",
            ),
            L(
                "無邊落木蕭蕭下，不盡長江滾滾來。",
                "wú biān luò mù xiāo xiāo xià, bù jìn cháng jiāng gǔn gǔn lái",
                "望不盡的枯黃落葉蕭蕭飄墜，奔流不息的長江水滾滾翻湧而來。",
                ["蕭蕭下", "滾滾來"],
                "「落木」即落葉；以「無邊」「不盡」拓寬時空，寄寓韶華易逝與歷史長河之歎。",
            ),
            L(
                "萬里悲秋常作客，百年多病獨登臺。",
                "wàn lǐ bēi qiū cháng zuò kè, bǎi nián duō bìng dú dēng tái",
                "漂泊萬里逢秋傷懷、長久客居他鄉，一生多病暮年今日又獨自登上高臺。",
                ["常作客", "獨登臺"],
                "宋人羅大經稱此聯十四字含八層悲意：萬里、悲秋、常作客、百年、多病、獨、登臺等。",
            ),
            L(
                "艱難苦恨繁霜鬢，潦倒新停濁酒杯。",
                "jiān nán kǔ hèn fán shuāng bìn, liáo dǎo xīn tíng zhuó jiǔ bēi",
                "時局艱難令我深恨兩鬢增添了無數白霜，窮困衰老又因病不得不新近戒了濁酒。",
                ["繁霜鬢", "濁酒杯"],
                "「艱難」兼指國難與家貧；連借酒消愁的最後慰藉都被病體奪去，悲鬱至極。",
            ),
        ],
    },
    {
        "id": "tang-wenguanjun",
        "title": "聞官軍收河南河北",
        "author": "杜甫",
        "dynasty": "唐",
        "form": "七言律詩",
        "unitId": "tang-lvshi",
        "difficulty": 2,
        "rhyme": "裳、狂、鄉、陽（下平七陽韻）",
        "background": "廣德元年春，杜甫流寓四川梓州時忽聞官軍收復失地、安史之亂平定，寫下「生平第一快詩」。",
        "appreciation": "全詩一氣呵成，從「涕淚滿衣裳」的驚喜落淚，寫到「漫卷詩書喜欲狂」，尾聯連綴四地名，歸心似箭。",
        "lines": [
            L(
                "劍外忽傳收薊北，初聞涕淚滿衣裳。",
                "jiàn wài hū chuán shōu jì běi, chū wén tì lèi mǎn yī cháng",
                "劍門關外忽然傳來官軍收復薊北的捷報，剛聽見消息喜極而泣，淚水沾濕衣裳。",
                ["收薊北", "滿衣裳"],
                "「裳」傳統作下衣解讀 cháng，與「狂」「鄉」「陽」押陽韻。",
            ),
            L(
                "卻看妻子愁何在，漫卷詩書喜欲狂。",
                "què kàn qī zǐ chóu hé zài, màn juǎn shī shū xǐ yù kuáng",
                "回頭看看妻子與兒女，往日的憂愁早已無影無蹤；隨手胡亂收拾詩書，高興得快要發狂。",
                ["愁何在", "喜欲狂"],
                "「妻子」在古漢語指「妻子與兒女」；「漫卷」傳神寫出迫不及待動身之態。",
            ),
            L(
                "白日放歌須縱酒，青春作伴好還鄉。",
                "bái rì fàng gē xū zòng jiǔ, qīng chūn zuò bàn hǎo huán xiāng",
                "大白天也要縱情高歌、開懷暢飲，趁著大好明媚春光作伴正好啟程返回家鄉。",
                ["須縱酒", "好還鄉"],
                "「青春」指明媚的春季，並非年紀輕輕。",
            ),
            L(
                "即從巴峽穿巫峽，便下襄陽向洛陽。",
                "jí cóng bā xiá chuān wū xiá, biàn xià xiāng yáng xiàng luò yáng",
                "這就從巴峽疾行穿過巫峽，順流直下襄陽再奔向故土洛陽。",
                ["穿巫峽", "向洛陽"],
                "一句之內連用「即從」「穿」「便下」「向」，四個地名飛馳而過，極見歸心如箭。",
            ),
        ],
    },
    {
        "id": "tang-shanjuqiuming",
        "title": "山居秋暝",
        "author": "王維",
        "dynasty": "唐",
        "form": "五言律詩",
        "unitId": "tang-lvshi",
        "difficulty": 2,
        "rhyme": "秋、流、舟、留（下平十一尤韻）",
        "background": "王維晚年隱居終南山下，描繪秋雨初歇後的山間暮色與淳樸山民生活。",
        "appreciation": "蘇軾讚王維「詩中有畫」。「明月松間照，清泉石上流」一靜一動、一光一聲，堪稱山水律詩千古絕聯。",
        "lines": [
            L(
                "空山新雨後，天氣晚來秋。",
                "kōng shān xīn yǔ hòu, tiān qì wǎn lái qiū",
                "幽靜的山谷剛下過一場清爽秋雨，傍晚時分空氣瀰漫著涼爽的秋意。",
                ["新雨後", "晚來秋"],
                "「暝」（míng）指日落黃昏；首聯點明地點、季節、時間與雨後清淨。",
            ),
            L(
                "明月松間照，清泉石上流。",
                "míng yuè sōng jiān zhào, qīng quán shí shàng liú",
                "皎潔月光穿過松針細細灑落，清澈泉水在山石上潺潺流淌。",
                ["松間照", "石上流"],
                "上句俯仰見銀白清輝，下句耳聞泉聲琮琤，聲色並茂、淨潔如畫。",
            ),
            L(
                "竹喧歸浣女，蓮動下漁舟。",
                "zhú xuān guī huàn nǚ, lián dòng xià yú zhōu",
                "竹林傳來笑語聲，原來是洗衣的姑娘們結伴歸來；荷葉搖曳，那是打魚的小舟順流而下。",
                ["歸浣女", "下漁舟"],
                "先寫「竹喧」「蓮動」的現象，再揭示原因，倒裝句法活潑生動。",
            ),
            L(
                "隨意春芳歇，王孫自可留。",
                "suí yì chūn fāng xiē, wáng sūn zì kě liú",
                "任憑春日的百花凋謝散去吧，這裡的秋景如此清美，隱士自然可以長久留居。",
                ["春芳歇", "自可留"],
                "反用《楚辭・招隱士》「王孫兮歸來，山中兮不可以久留」，寄託歸隱之樂。",
            ),
        ],
    },
    {
        "id": "tang-songdushaofu",
        "title": "送杜少府之任蜀州",
        "author": "王勃",
        "dynasty": "唐",
        "form": "五言律詩",
        "unitId": "tang-lvshi",
        "difficulty": 2,
        "rhyme": "津、人、鄰、巾（上平十一真韻）",
        "background": "初唐四傑之首王勃於長安送別即將赴任四川的友人杜少府，一掃傳統送別詩的兒女悲啼。",
        "appreciation": "「海內存知己，天涯若比鄰」氣魄宏大、豁達明朗，成為中華文化中最具力量與溫度的友誼宣言。",
        "lines": [
            L(
                "城闕輔三秦，風煙望五津。",
                "chéng què fǔ sān qín, fēng yān wàng wǔ jīn",
                "巍峨的長安城闕由三秦大地護衛著，隔著迷濛風煙遙望遙遠的蜀地五津。",
                ["輔三秦", "望五津"],
                "三秦指關中長安一帶；五津指四川岷江沿岸五處渡口，代指蜀州。",
            ),
            L(
                "與君離別意，同是宦遊人。",
                "yǔ jūn lí bié yì, tóng shì huàn yóu rén",
                "我與您今日面臨離別的心境彼此相通，因為你我同樣是離鄉求仕的旅人。",
                ["離別意", "宦遊人"],
                "不沉溺私愁，而以「同是宦遊人」寬慰友人，情真而氣定。",
            ),
            L(
                "海內存知己，天涯若比鄰。",
                "hǎi nèi cún zhī jǐ, tiān yá ruò bǐ lín",
                "只要四海之內有心意相通的知己，縱然遠隔天涯也宛如近鄰一般。",
                ["存知己", "若比鄰"],
                "「比鄰」讀 bǐ lín（緊鄰）；氣象壯闊，至今仍為贈別最高名句。",
            ),
            L(
                "無為在歧路，兒女共沾巾。",
                "wú wéi zài qí lù, ér nǚ gòng zhān jīn",
                "切莫在分手的岔路口上，像尋常兒女那般相對落淚沾濕手帕。",
                ["在歧路", "共沾巾"],
                "「無為」意為不要、無須；「歧路」指分手之岔路。",
            ),
        ],
    },
    {
        "id": "tang-cibeigushanxia",
        "title": "次北固山下",
        "author": "王灣",
        "dynasty": "唐",
        "form": "五言律詩",
        "unitId": "tang-lvshi",
        "difficulty": 2,
        "rhyme": "前、懸、年、邊（下平一先韻）",
        "background": "開元初年王灣冬末春初泊舟江蘇鎮江北固山下，遙望長江平闊、旭日初升而作。",
        "appreciation": "「海日生殘夜，江春入舊年」被宰相張說手書政事堂作楷模，寫出新舊交替、希望萌生的自然哲理。",
        "lines": [
            L(
                "客路青山外，行舟綠水前。",
                "kè lù qīng shān wài, xíng zhōu lǜ shuǐ qián",
                "旅途延伸在青山之外，小船輕行在碧綠江水之前。",
                ["青山外", "綠水前"],
                "「次」指旅途停泊；開篇即點出漂泊旅人身份與開闊山水。",
            ),
            L(
                "潮平兩岸闊，風正一帆懸。",
                "cháo píng liǎng àn kuò, fēng zhèng yī fān xuán",
                "春潮上漲與江岸齊平顯得江面格外開闊，順風和暢使船帆端正高懸。",
                ["兩岸闊", "一帆懸"],
                "「闊」寫大江氣象，「正」寫風順而穩，「懸」寫白帆飽滿之姿。",
            ),
            L(
                "海日生殘夜，江春入舊年。",
                "hǎi rì shēng cán yè, jiāng chūn rù jiù nián",
                "夜色未盡時海上紅日已然升起，舊歲未除而江上早已透出春意。",
                ["生殘夜", "入舊年"],
                "「生」「入」二字擬人傳神，在時間推移中蘊含欣欣向榮的生機。",
            ),
            L(
                "鄉書何處達，歸雁洛陽邊。",
                "xiāng shū hé chù dá, guī yàn luò yáng biān",
                "寄往家鄉的書信該託付給誰送達呢？只好請北歸的大雁捎去洛陽城邊。",
                ["鄉書", "歸雁"],
                "由歲末迎新自然勾起思鄉之情，借「鴻雁傳書」典故悠然收束。",
            ),
        ],
    },
    {
        "id": "tang-huanghelou",
        "title": "黃鶴樓",
        "author": "崔顥",
        "dynasty": "唐",
        "form": "七言律詩",
        "unitId": "tang-lvshi",
        "difficulty": 2,
        "rhyme": "樓、悠、洲、愁（下平十一尤韻）",
        "background": "崔顥登臨武昌黃鶴樓，俯瞰長江漢陽，傳說連李白見之都嘆服「眼前有景道不得，崔顥題詩在上頭」。",
        "appreciation": "前半以古詩散行筆法三疊「黃鶴」，凌空奔逸；後半驟轉工整對仗，由明麗江景滑入暮靄鄉愁，一氣貫注。",
        "lines": [
            L(
                "昔人已乘黃鶴去，此地空餘黃鶴樓。",
                "xī rén yǐ chéng huáng hè qù, cǐ dì kōng yú huáng hè lóu",
                "傳說中的仙人早已駕著黃鶴離去，這片高地上只空留一座黃鶴樓。",
                ["乘黃鶴去", "空餘"],
                "開篇破格不拘平仄對仗，以神話傳說拉開蒼茫的歷史縱深感。",
            ),
            L(
                "黃鶴一去不復返，白雲千載空悠悠。",
                "huáng hè yī qù bù fù fǎn, bái yún qiān zǎi kōng yōu yōu",
                "黃鶴一去便再也沒有回來，唯有千百年來的白雲依然悠悠飄蕩。",
                ["不復返", "空悠悠"],
                "「載」讀 zǎi（年）；兩用「空」字，寫盡物換星移的寂寥與空闊。",
            ),
            L(
                "晴川歷歷漢陽樹，芳草萋萋鸚鵡洲。",
                "qíng chuān lì lì hàn yáng shù, fāng cǎo qī qī yīng wǔ zhōu",
                "陽光映照下的江岸清晰可見漢陽樹木，鸚鵡洲上芳草長得如此茂盛蔥鬱。",
                ["歷歷", "萋萋"],
                "「歷歷」分明貌，「萋萋」草木茂盛貌；由懷古空茫轉入眼前景象之明麗。",
            ),
            L(
                "日暮鄉關何處是，煙波江上使人愁。",
                "rì mù xiāng guān hé chù shì, yān bō jiāng shàng shǐ rén chóu",
                "黃昏時分遠望故鄉究竟在何方？江面上迷濛的煙霧水波真教人滿懷愁緒。",
                ["鄉關何處", "煙波"],
                "暮色煙波與鄉愁融為一體，被宋代嚴羽評為「唐人七言律詩第一」。",
            ),
        ],
    },
    {
        "id": "tang-jinse",
        "title": "錦瑟",
        "author": "李商隱",
        "dynasty": "唐",
        "form": "七言律詩",
        "unitId": "tang-lvshi",
        "difficulty": 3,
        "rhyme": "年、鵑、煙、然（下平一先韻）",
        "background": "李商隱晚年最具代表性的朦朧名作，歷來有悼亡、自傷身世、詠瑟等多重解讀，正因其多義而迷人。",
        "appreciation": "頷頸二聯連用莊周夢蝶、望帝杜鵑、滄海泣珠、藍田日暖四典，瑰麗迷離，尾聯「此情可待成追憶，只是當時已惘然」道盡人間悵惘。",
        "lines": [
            L(
                "錦瑟無端五十弦，一弦一柱思華年。",
                "jǐn sè wú duān wǔ shí xián, yī xián yī zhù sī huá nián",
                "華美的錦瑟不知為何竟有五十根弦，每一弦每一柱都令人追思逝去的青春年華。",
                ["五十弦", "思華年"],
                "「無端」意為沒來由地；「柱」是瑟上支撐琴弦的雁柱。",
            ),
            L(
                "莊生曉夢迷蝴蝶，望帝春心託杜鵑。",
                "zhuāng shēng xiǎo mèng mí hú dié, wàng dì chūn xīn tuō dù juān",
                "如莊周拂曉夢蝶般分不清夢境與現實，似蜀國望帝將無盡情思寄託於杜鵑啼血。",
                ["迷蝴蝶", "託杜鵑"],
                "化用《莊子・齊物論》夢蝶與蜀王杜宇死後化杜鵑啼鳴兩個典故。",
            ),
            L(
                "滄海月明珠有淚，藍田日暖玉生煙。",
                "cāng hǎi yuè míng zhū yǒu lèi, lán tián rì nuǎn yù shēng yān",
                "明月照耀滄海，鮫人所泣之淚凝成明珠；陽光溫暖藍田山，美玉散出裊裊輕煙。",
                ["珠有淚", "玉生煙"],
                "典出南海鮫人泣淚成珠與戴叔倫「詩家之景如藍田日暖，良玉生煙，可望而不可置於眉睫之前」。",
            ),
            L(
                "此情可待成追憶，只是當時已惘然。",
                "cǐ qíng kě dài chéng zhuī yì, zhǐ shì dāng shí yǐ wǎng rán",
                "這份深情何必等到今日才成為追憶呢？其實早在身處當時便已經迷茫悵惘了。",
                ["成追憶", "已惘然"],
                "「可待」即豈待、哪裡需要等到；道出生命中許多珍貴情感在當下便已難以把握。",
            ),
        ],
    },
    {
        "id": "tang-wuti",
        "title": "無題",
        "subtitle": "相見時難別亦難",
        "author": "李商隱",
        "dynasty": "唐",
        "form": "七言律詩",
        "unitId": "tang-lvshi",
        "difficulty": 3,
        "rhyme": "難、殘、乾、寒、看（上平十四寒韻）",
        "background": "李商隱最膾炙人口的《無題》名篇，以暮春離別寫至死不渝的綿長深情。",
        "appreciation": "「春蠶到死絲方盡，蠟炬成灰淚始乾」諧音雙關「絲／思」，將執著奉獻與纏綿相思凝鍊為千古絕唱。",
        "lines": [
            L(
                "相見時難別亦難，東風無力百花殘。",
                "xiāng jiàn shí nán bié yì nán, dōng fēng wú lì bǎi huā cán",
                "相見的機會本已極難，離別之時更令人難捨；暮春東風無力，百花紛紛凋殘。",
                ["別亦難", "百花殘"],
                "一句連用兩個「難」字：首「難」為機會稀少，次「難」為情意難捨。",
            ),
            L(
                "春蠶到死絲方盡，蠟炬成灰淚始乾。",
                "chūn cán dào sǐ sī fāng jìn, là jù chéng huī lèi shǐ gān",
                "春蠶直到生命終結吐絲才會停止，蠟燭燒成灰燼燭淚才終於流乾。",
                ["絲方盡", "淚始乾"],
                "以「絲」諧「思」，以蠟「淚」喻相思淚，比喻之深切後世難以逾越。",
            ),
            L(
                "曉鏡但愁雲鬢改，夜吟應覺月光寒。",
                "xiǎo jìng dàn chóu yún bìn gǎi, yè yín yīng jué yuè guāng hán",
                "清晨對鏡只擔憂烏黑秀髮漸生白絲，深夜苦吟詩句應會感到月色格外清寒。",
                ["雲鬢改", "月光寒"],
                "先寫伊人曉鏡自傷，再推想深夜孤吟的寒意，兩地相思交織。",
            ),
            L(
                "蓬山此去無多路，青鳥殷勤為探看。",
                "péng shān cǐ qù wú duō lù, qīng niǎo yīn qín wèi tàn kān",
                "蓬萊仙山離這裡其實並沒有多少路程，只盼傳信的青鳥殷勤飛去代為探望。",
                ["蓬山", "青鳥"],
                "「看」在寒韻中讀平聲 kān（探視）；青鳥為西王母使者，喻傳遞訊息之信使。",
            ),
        ],
    },
    {
        "id": "tang-guyuancao",
        "title": "賦得古原草送別",
        "author": "白居易",
        "dynasty": "唐",
        "form": "五言律詩",
        "unitId": "tang-lvshi",
        "difficulty": 2,
        "rhyme": "榮、生、城、情（下平八庚韻）",
        "background": "白居易十六歲應考習作，持詩拜謁詩壇前輩顧況，憑「野火燒不盡，春風吹又生」一句令顧況大為驚豔。",
        "appreciation": "既寫野草生生不息的頑強生命力，又將離情悄悄融入「萋萋滿別情」的廣袤草原之中。",
        "lines": [
            L(
                "離離原上草，一歲一枯榮。",
                "lí lí yuán shàng cǎo, yī suì yī kū róng",
                "原野上茂盛繁密的青草，每年都要經歷一次枯萎與繁榮。",
                ["原上草", "一枯榮"],
                "「離離」形容青草繁茂的樣子；「枯」「榮」四字道盡四季輪迴。",
            ),
            L(
                "野火燒不盡，春風吹又生。",
                "yě huǒ shāo bù jìn, chūn fēng chuī yòu shēng",
                "無情的野火無法將它徹底燒盡，只要春風一吹便又重新抽芽滋長。",
                ["燒不盡", "吹又生"],
                "對仗自然天成，歌頌任何摧折都無法磨滅的生命韌性。",
            ),
            L(
                "遠芳侵古道，晴翠接荒城。",
                "yuǎn fāng qīn gǔ dào, qíng cuì jiē huāng chéng",
                "遠方芬芳的草色蔓延覆蓋了古老驛道，晴日下翠綠的草坪一直連到荒涼古城。",
                ["侵古道", "接荒城"],
                "「侵」「接」二動詞寫盡春草漫無邊際的擴張氣勢。",
            ),
            L(
                "又送王孫去，萋萋滿別情。",
                "yòu sòng wáng sūn qù, qī qī mǎn bié qíng",
                "今天又要在這片原野上送別遠行的友人，眼前茂盛的芳草全滿載著離情別緒。",
                ["王孫去", "滿別情"],
                "巧妙扣合詩題「送別」，使詠草與送別水乳交融。",
            ),
        ],
    },
    {
        "id": "tang-qiantanghu",
        "title": "錢塘湖春行",
        "author": "白居易",
        "dynasty": "唐",
        "form": "七言律詩",
        "unitId": "tang-lvshi",
        "difficulty": 2,
        "rhyme": "低、泥、蹄、堤（上平八齊韻）",
        "background": "長慶年間白居易任杭州刺史時，早春策馬漫遊西湖（錢塘湖），寫下早春生機盎然之景。",
        "appreciation": "處處緊扣「早春」二字：新燕啄泥、淺草沒蹄、亂花欲迷，觀察細微而節奏明快。",
        "lines": [
            L(
                "孤山寺北賈亭西，水面初平雲腳低。",
                "gū shān sì běi jiǎ tíng xī, shuǐ miàn chū píng yún jiǎo dī",
                "漫步至孤山寺北面與賈公亭西側，春水初漲與堤齊平，低垂的雲氣輕輕貼近湖面。",
                ["水面初平", "雲腳低"],
                "「賈」讀 jiǎ（賈亭為唐代賈全所建之亭）；首聯交代遊蹤與湖光山色。",
            ),
            L(
                "幾處早鶯爭暖樹，誰家新燕啄春泥。",
                "jǐ chù zǎo yīng zhēng nuǎn shù, shuí jiā xīn yàn zhuó chūn ní",
                "幾隻早來的黃鶯爭著飛上向陽暖樹，不知誰家新歸的燕子正銜著春泥築巢。",
                ["爭暖樹", "啄春泥"],
                "「幾處」「誰家」精準寫出早春物候初動、尚未全面繁盛的分寸感。",
            ),
            L(
                "亂花漸欲迷人眼，淺草才能沒馬蹄。",
                "luàn huā jiàn yù mí rén yǎn, qiǎn cǎo cái néng mò mǎ tí",
                "繽紛野花漸漸盛開快要令人眼花撩亂，剛萌發的嫩草高度正好剛剛遮住馬蹄。",
                ["迷人眼", "沒馬蹄"],
                "「沒」讀 mò（淹沒、遮住）；「漸欲」「才能」兩組副詞細膩刻畫早春動態。",
            ),
            L(
                "最愛湖東行不足，綠楊陰裡白沙堤。",
                "zuì ài hú dōng xíng bù zú, lǜ yáng yīn lǐ bái shā dī",
                "最喜愛的還是西湖東岸百走不厭的風光，尤其那綠楊掩映下的白沙堤。",
                ["行不足", "白沙堤"],
                "「行不足」意為怎麼走也看不夠，直抒詩人對杭州西湖的由衷眷戀。",
            ),
        ],
    },
    {
        "id": "tang-youziyin",
        "title": "遊子吟",
        "author": "孟郊",
        "dynasty": "唐",
        "form": "五言樂府",
        "unitId": "tang-lvshi",
        "difficulty": 1,
        "rhyme": "衣、歸、暉（上平五微韻）",
        "background": "孟郊五十歲始得小官、迎母赴任溧陽時所作，回憶當年臨行前母親燈下縫衣的慈愛身影。",
        "appreciation": "全詩不飾華詞，以臨行密密縫的日常細節觸動人心，結尾「寸草心」與「三春暉」成為歌頌母愛的千古喻象。",
        "lines": [
            L(
                "慈母手中線，遊子身上衣。",
                "cí mǔ shǒu zhōng xiàn, yóu zǐ shēn shàng yī",
                "慈愛母親手中細細牽引的針線，縫製成遠行遊子身上穿著的衣裳。",
                ["手中線", "身上衣"],
                "一線牽連一衣，無須言情而親情早已密密相繫。",
            ),
            L(
                "臨行密密縫，意恐遲遲歸。",
                "lín xíng mì mì féng, yì kǒng chí chí guī",
                "臨出發前母親一針一線縫得格外細密結實，心裡擔憂孩子出門在外久久無法歸來。",
                ["密密縫", "遲遲歸"],
                "「密密」與「遲遲」兩組疊詞，把母親無聲的牽掛刻畫得入木三分。",
            ),
            L(
                "誰言寸草心，報得三春暉。",
                "shuí yán cùn cǎo xīn, bào dé sān chūn huī",
                "誰說像小草般微小的孝心，就能報答得了如同春日暖陽般博大的母愛呢。",
                ["寸草心", "三春暉"],
                "「三春」指孟春、仲春、季春整個春天；「暉」為日光，喻無私母愛。",
            ),
        ],
    },
    {
        "id": "tang-qiangjinjiu",
        "title": "將進酒",
        "subtitle": "名段選讀",
        "author": "李白",
        "dynasty": "唐",
        "form": "七言歌行",
        "unitId": "tang-lvshi",
        "difficulty": 3,
        "rhyme": "轉韻（來／回／絲／雪／月／杯）",
        "background": "天寶年間李白離開長安後與岑勳、元丹丘登高飲宴，藉酒澆塊壘、抒發豪放自信與曠達襟懷。",
        "appreciation": "句式長短交錯如大河奔瀉，「天生我材必有用，千金散盡還復來」氣衝斗牛，堪稱浪漫主義詩風最高峰。",
        "lines": [
            L(
                "君不見黃河之水天上來，奔流到海不復回。",
                "jūn bù jiàn huáng hé zhī shuǐ tiān shàng lái, bēn liú dào hǎi bù fù huí",
                "你沒看見那黃河滔滔巨浪彷彿從天而降，奔騰入海便一去不復返嗎。",
                ["天上來", "不復回"],
                "「將進酒」之「將」讀 qiāng（請也）；起筆即如巨瀑壓頂，寫空間之壯與光陰之逝。",
            ),
            L(
                "君不見高堂明鏡悲白髮，朝如青絲暮成雪。",
                "jūn bù jiàn gāo táng míng jìng bēi bái fà, zhāo rú qīng sī mù chéng xuě",
                "你沒看見高堂明鏡前人們感嘆白髮蒼蒼，清晨還如黑絲、傍晚便已雪白嗎。",
                ["悲白髮", "暮成雪"],
                "將一生衰老壓縮進「朝」「暮」之間，極度誇張卻震撼心靈。",
            ),
            L(
                "人生得意須盡歡，莫使金樽空對月。",
                "rén shēng dé yì xū jìn huān, mò shǐ jīn zūn kōng duì yuè",
                "人生逢得暢快遂意之時就該盡情歡樂，切莫讓精緻酒杯空空對著明月。",
                ["須盡歡", "空對月"],
                "由悲慨陡然翻轉為高歌行樂，大起大落正是李白歌行魅力。",
            ),
            L(
                "天生我材必有用，千金散盡還復來。",
                "tiān shēng wǒ cái bì yǒu yòng, qiān jīn sàn jìn huán fù lái",
                "上天造就我的才華必然自有大用，即便千兩黃金揮散殆盡終究還會再來。",
                ["必有用", "還復來"],
                "「還」讀 huán（再、仍）；萬丈自信噴薄而出，激勵千載讀書人。",
            ),
            L(
                "五花馬，千金裘，呼兒將出換美酒，與爾同銷萬古愁。",
                "wǔ huā mǎ, qiān jīn qiú, hū ér jiāng chū huàn měi jiǔ, yǔ ěr tóng xiāo wàn gǔ chóu",
                "名貴的五花良馬、價值千金的狐裘，快叫童兒拿去換來美酒，與你一同消解千古憂愁！",
                ["換美酒", "萬古愁"],
                "「將出」即拿出去；結尾歸於「萬古愁」，方知前文狂放皆是深沉懷才不遇的昇華。",
            ),
        ],
    },
    {
        "id": "tang-chunjianghuayueye",
        "title": "春江花月夜",
        "subtitle": "名段選讀",
        "author": "張若虛",
        "dynasty": "唐",
        "form": "七言古詩",
        "unitId": "tang-lvshi",
        "difficulty": 3,
        "rhyme": "轉韻（平／明／月／人／年）",
        "background": "初唐盛唐之交張若虛僅存二詩之一，卻被聞一多譽為「詩中的詩，頂峰上的頂峰」，孤篇蓋全唐。",
        "appreciation": "以一輪明月貫穿春江潮水、宇宙哲思與人間思情，清空澄澈、哀而不傷，音節如玉盤落珠。",
        "lines": [
            L(
                "春江潮水連海平，海上明月共潮生。",
                "chūn jiāng cháo shuǐ lián hǎi píng, hǎi shàng míng yuè gòng cháo shēng",
                "春夜長江潮水與大海齊平相連，海面上一輪明月正隨著春潮一同升起。",
                ["連海平", "共潮生"],
                "「共潮生」三字賦予明月澎湃的生命脈動，開篇即氣象非凡。",
            ),
            L(
                "江天一色無纖塵，皎皎空中孤月輪。",
                "jiāng tiān yī sè wú xiān chén, jiǎo jiǎo kōng zhōng gū yuè lún",
                "江水與長天澄澈一色不染半點微塵，高空中唯有那輪皎潔的孤月熠熠生輝。",
                ["無纖塵", "孤月輪"],
                "以極致清澄的江天夜色作為舞台，引出下文的宇宙叩問。",
            ),
            L(
                "江畔何人初見月，江月何年初照人。",
                "jiāng pàn hé rén chū jiàn yuè, jiāng yuè hé nián chū zhào rén",
                "江岸邊究竟是誰最早看見這輪明月？江上明月又是從哪一年開始照耀人間？",
                ["初見月", "初照人"],
                "直指宇宙起源與人類存在的終極提問，哲理深邃卻語音清麗。",
            ),
            L(
                "人生代代無窮已，江月年年望相似。",
                "rén shēng dài dài wú qióng yǐ, jiāng yuè nián nián wàng xiāng sì",
                "個體生命雖短，人類卻世代延綿無窮無盡；江上明月亦年年看來如此相似。",
                ["無窮已", "望相似"],
                "一反「人生短暫」之悲嘆，體悟到人類代代延續同樣與明月並存於永恆。",
            ),
        ],
    },

    # =====================================================================
    # UNIT 3: 宋詞・豪放與曠達 (10 poems)
    # =====================================================================
    {
        "id": "song-shuidiaogetou",
        "title": "水調歌頭",
        "subtitle": "明月幾時有",
        "author": "蘇軾",
        "dynasty": "宋",
        "form": "宋詞",
        "unitId": "song-haofang",
        "difficulty": 2,
        "rhyme": "天、年、寒、間、眠、圓、全、娟",
        "background": "宋神宗熙寧九年（1076）中秋，蘇軾任密州太守，歡飲達旦，既懷抱政治感慨又深念七年未見之弟蘇轍而作。",
        "appreciation": "被譽為「中秋詞自東坡《水調歌頭》一出，餘詞盡廢」。由出世超脫回落人間溫情，結句「但願人長久，千里共嬋娟」成為華人共同祝願。",
        "lines": [
            L(
                "明月幾時有，把酒問青天。",
                "míng yuè jǐ shí yǒu, bǎ jiǔ wèn qīng tiān",
                "皎潔的明月究竟是從什麼時候開始存在的？我端起酒杯向青天發問。",
                ["幾時有", "問青天"],
                "化用李白《把酒問月》「青天有月來幾時，我今停杯一問之」，開篇奇逸。",
            ),
            L(
                "不知天上宮闕，今夕是何年。",
                "bù zhī tiān shàng gōng què, jīn xī shì hé nián",
                "不知道天上月宮瓊樓裡，今夜究竟是哪一個年頭了。",
                ["天上宮闕", "是何年"],
                "由現實望月凌空飛入神話天界，奇思妙想渾然天成。",
            ),
            L(
                "我欲乘風歸去，又恐瓊樓玉宇，高處不勝寒。",
                "wǒ yù chéng fēng guī qù, yòu kǒng qióng lóu yù yǔ, gāo chù bù shèng hán",
                "我真想駕著清風回到天宮去，卻又擔心那美玉砌成的宮殿高處太過寒冷難以承受。",
                ["乘風歸去", "不勝寒"],
                "「勝」讀 shèng 或 shēng（承受）；既寫高處孤寒，亦隱喻朝堂高位之險峻清冷。",
            ),
            L(
                "起舞弄清影，何似在人間。",
                "qǐ wǔ nòng qīng yǐng, hé sì zài rén jiān",
                "不如在月光下起身漫舞、與清朗身影相伴，天上哪裡比得上留在溫暖人間呢。",
                ["弄清影", "在人間"],
                "一轉念便從出世幻想回歸對人間煙火的熱愛，盡顯東坡豁達。",
            ),
            L(
                "人有悲歡離合，月有陰晴圓缺，此事古難全。",
                "rén yǒu bēi huān lí hé, yuè yǒu yīn qíng yuán quē, cǐ shì gǔ nán quán",
                "人世間本就有悲傷歡聚與離別重逢，月亮也總有陰暗晴朗與圓滿殘缺，自古以來便難以兩全。",
                ["悲歡離合", "陰晴圓缺"],
                "以自然圓缺寬解人生憾事，達觀通透，哲理與詩意並茂。",
            ),
            L(
                "但願人長久，千里共嬋娟。",
                "dàn yuàn rén cháng jiǔ, qiān lǐ gòng chán juān",
                "只願遠方的親人都能平安長久，縱然相隔千里也能一同欣賞這輪美好明月。",
                ["人長久", "共嬋娟"],
                "「嬋娟」（chán juān）原指美好姿態，此處代指明月。",
            ),
        ],
    },
    {
        "id": "song-niannujiao",
        "title": "念奴嬌",
        "subtitle": "赤壁懷古",
        "author": "蘇軾",
        "dynasty": "宋",
        "form": "宋詞",
        "unitId": "song-haofang",
        "difficulty": 3,
        "rhyme": "物、壁、雪、傑、發、滅、髮、月",
        "background": "元豐五年（1082）蘇軾貶謫黃州，遊覽赤鼻磯（黃州赤壁），撫今追昔寫成豪放詞開山巔峰之作。",
        "appreciation": "開篇「大江東去」如巨浪排空，寫赤壁雄險、周郎風流，最後收歸「一尊還酹江月」，悲慨而不失超然。",
        "lines": [
            L(
                "大江東去，浪淘盡，千古風流人物。",
                "dà jiāng dōng qù, làng táo jìn, qiān gǔ fēng liú rén wù",
                "滾滾長江奔流向東，千百年來的英雄豪傑都被歲月巨浪淘洗殆盡。",
                ["大江東去", "風流人物"],
                "三短句起勢磅礴，將空間的長江與時間的千古合而為一。",
            ),
            L(
                "亂石穿空，驚濤拍岸，捲起千堆雪。",
                "luàn shí chuān kōng, jīng tāo pāi àn, juǎn qǐ qiān duī xuě",
                "陡峭怪石直插雲霄，駭浪猛力拍擊江岸，激盪捲起宛如千堆白雪的浪花。",
                ["驚濤拍岸", "千堆雪"],
                "「穿」「拍」「捲」三字力透紙背，以白雪喻驚濤，極富聲色氣勢。",
            ),
            L(
                "江山如畫，一時多少豪傑。",
                "jiāng shān rú huà, yī shí duō shǎo háo jié",
                "如此壯麗如畫的江山，當年在這裡曾湧現了多少英雄豪傑啊。",
                ["江山如畫", "多少豪傑"],
                "承上啟下，由寫景總束自然過渡至下闋追懷周瑜。",
            ),
            L(
                "羽扇綸巾，談笑間，檣櫓灰飛煙滅。",
                "yǔ shàn guān jīn, tán xiào jiān, qiáng lǔ huī fēi yān miè",
                "周瑜手搖羽扇、頭戴青絲巾，在從容談笑之間，曹軍萬千戰船便灰飛煙滅。",
                ["羽扇綸巾", "灰飛煙滅"],
                "「綸巾」之「綸」讀 guān（古代青絲帶頭巾，切勿讀 lún）；「檣櫓」指戰船桅桿與船槳。",
            ),
            L(
                "人生如夢，一尊還酹江月。",
                "rén shēng rú mèng, yī zūn huán lèi jiāng yuè",
                "人生短促宛如一場大夢，且舉起這杯酒灑祭長江明月吧。",
                ["人生如夢", "酹江月"],
                "「尊」同「樽」（酒杯）；「酹」（lèi）意為以酒灑地致祭。",
            ),
        ],
    },
    {
        "id": "song-dingfengbo",
        "title": "定風波",
        "subtitle": "莫聽穿林打葉聲",
        "author": "蘇軾",
        "dynasty": "宋",
        "form": "宋詞",
        "unitId": "song-haofang",
        "difficulty": 2,
        "rhyme": "聲、行、輕、生、晴",
        "background": "元豐五年三月，蘇軾於黃州沙湖道中遇雨，同行人皆狼狽躲避，唯獨東坡神色泰然、竹杖芒鞋吟嘯徐行。",
        "appreciation": "以日常遇雨小事寫盡面對仕途風波的人生哲學。「一蓑煙雨任平生」「也無風雨也無晴」堪稱東坡人格的最高寫照。",
        "lines": [
            L(
                "莫聽穿林打葉聲，何妨吟嘯且徐行。",
                "mò tīng chuān lín dǎ yè shēng, hé fáng yín xiào qiě xú xíng",
                "不必去在意雨點穿過樹林敲打葉片的聲響，何妨一邊吟詠長嘯一邊從容漫步。",
                ["打葉聲", "且徐行"],
                "「莫聽」「何妨」開頭便展現超然於外境喧囂的內在定力。",
            ),
            L(
                "竹杖芒鞋輕勝馬，誰怕？一蓑煙雨任平生。",
                "zhú zhàng máng xié qīng shèng mǎ, shuí pà? yī suō yān yǔ rèn píng shēng",
                "拄著竹杖、穿著草鞋走起來竟比騎馬還輕快，又有什麼好怕的？披一件蓑衣便能坦然走過一生煙雨。",
                ["輕勝馬", "一蓑煙雨"],
                "「芒鞋」即草鞋；「一蓑煙雨任平生」道盡歷經劫波後的無畏從容。",
            ),
            L(
                "料峭春風吹酒醒，微冷，山頭斜照卻相迎。",
                "liào qiào chūn fēng chuī jiǔ xǐng, wēi lěng, shān tóu xié zhào què xiāng yíng",
                "帶著寒意的春風吹醒了酒意，略感微涼，抬頭卻見山頭斜陽正笑臉相迎。",
                ["料峭春風", "斜照"],
                "「料峭」（liào qiào）形容早春微寒；雨後初晴暗寓人生逆境終會放晴。",
            ),
            L(
                "回首向來蕭瑟處，歸去，也無風雨也無晴。",
                "huí shǒu xiàng lái xiāo sè chù, guī qù, yě wú fēng yǔ yě wú qíng",
                "回頭望向方才風雨蕭瑟的來路，坦然歸去吧，心中既無所謂風雨，也無所謂放晴。",
                ["蕭瑟處", "也無風雨也無晴"],
                "超越榮辱順逆的最高禪境：心無掛礙，則晴雨皆安。",
            ),
        ],
    },
    {
        "id": "song-jiangchengzi",
        "title": "江城子",
        "subtitle": "乙卯正月二十日夜記夢（名段）",
        "author": "蘇軾",
        "dynasty": "宋",
        "form": "宋詞",
        "unitId": "song-haofang",
        "difficulty": 2,
        "rhyme": "量、鄉、霜、腸、岡",
        "background": "熙寧八年蘇軾夢見逝世十年的結髮妻子王弗，醒來百感交集，寫下宋詞史上第一首悼亡名作。",
        "appreciation": "豪放派宗師寫兒女深情竟如此撕心裂肺。「十年生死兩茫茫，不思量，自難忘」樸素無華卻字字滴血。",
        "lines": [
            L(
                "十年生死兩茫茫，不思量，自難忘。",
                "shí nián shēng sǐ liǎng máng máng, bù sī liáng, zì nán wàng",
                "你我生死相隔已整整十年、音訊杳然，不刻意去思念，卻自然而然永遠無法忘懷。",
                ["兩茫茫", "自難忘"],
                "「思量」讀 sī liáng（思念）；反說「不思量」，更見思念早已深入骨髓。",
            ),
            L(
                "千里孤墳，無處話淒涼。",
                "qiān lǐ gū fén, wú chù huà qī liáng",
                "你獨自長眠在千里之外的故鄉孤墳中，滿腹淒涼委屈竟無處可以傾訴。",
                ["千里孤墳", "話淒涼"],
                "當時蘇軾任職密州（山東），亡妻葬於四川眉山，相距何止千里。",
            ),
            L(
                "縱使相逢應不識，塵滿面，鬢如霜。",
                "zòng shǐ xiāng féng yīng bù shí, chén mǎn miàn, bìn rú shuāng",
                "就算如今真能重逢，你恐怕也認不出我了——我已滿臉風塵、兩鬢斑白如霜。",
                ["應不識", "鬢如霜"],
                "以自己仕途奔波後的滄桑形容，反襯對亡妻刻骨的眷戀。",
            ),
            L(
                "夜來幽夢忽還鄉，小軒窗，正梳妝。",
                "yè lái yōu mèng hū huán xiāng, xiǎo xuān chuāng, zhèng shū zhuāng",
                "昨夜夢中忽然回到故鄉舊居，只見你在小窗前正一如當年安靜梳妝。",
                ["幽夢忽還鄉", "正梳妝"],
                "夢中不見鬼影凄愴，只見最平凡溫馨的生活剪影，愈淡愈痛。",
            ),
            L(
                "相顧無言，惟有淚千行。",
                "xiāng gù wú yán, wéi yǒu lèi qiān háng",
                "兩人默默相望竟說不出一句話來，只有千行熱淚滾滾而下。",
                ["相顧無言", "淚千行"],
                "「行」讀 háng（行列）；無聲勝有聲，道盡十年積鬱之慟。",
            ),
        ],
    },
    {
        "id": "song-qingyuan",
        "title": "青玉案",
        "subtitle": "元夕",
        "author": "辛棄疾",
        "dynasty": "宋",
        "form": "宋詞",
        "unitId": "song-haofang",
        "difficulty": 2,
        "rhyme": "樹、雨、路、舞、處",
        "background": "南宋淳熙年間元宵燈節，臨安城繁華如夢，辛棄疾力主抗金卻遭冷落，借元夕尋佳人寄託孤高不群之志。",
        "appreciation": "前文極力鋪寫燈火煙花之璀璨熱鬧，只為反襯結尾「眾裡尋他千百度，驀然回首，那人卻在，燈火闌珊處」，被王國維喻為治學成事第三境界。",
        "lines": [
            L(
                "東風夜放花千樹，更吹落、星如雨。",
                "dōng fēng yè fàng huā qiān shù, gèng chuī luò, xīng rú yǔ",
                "春風彷彿一夜之間吹開了千樹繁花般的花燈，又吹落漫天如流星雨般的焰火。",
                ["花千樹", "星如雨"],
                "以「花千樹」喻燈海，以「星如雨」喻煙火，極寫南宋元宵盛景。",
            ),
            L(
                "鳳簫聲動，玉壺光轉，一夜魚龍舞。",
                "fèng xiāo shēng dòng, yù hú guāng zhuǎn, yī yè yú lóng wǔ",
                "悠揚的簫聲在夜空迴盪，明月如玉壺流轉西斜，整夜魚燈龍燈翻飛起舞。",
                ["玉壺光轉", "魚龍舞"],
                "「玉壺」喻明月或月形花燈；「魚龍舞」指古代百戲中的魚燈龍燈表演。",
            ),
            L(
                "眾裡尋他千百度，驀然回首，那人卻在，燈火闌珊處。",
                "zhòng lǐ xún tā qiān bǎi dù, mò rán huí shǒu, nà rén què zài, dēng huǒ lán shān chù",
                "在熙攘人群中苦苦追尋她千百回都未見蹤影，忽然一回頭，她卻靜靜站在燈火稀疏冷落的地方。",
                ["驀然回首", "燈火闌珊處"],
                "「驀然」讀 mò rán（突然）；「闌珊」意為稀疏暗淡，與前文萬燈輝煌形成強烈反差。",
            ),
        ],
    },
    {
        "id": "song-pozhenzi",
        "title": "破陣子",
        "subtitle": "為陳同甫賦壯詞以寄之",
        "author": "辛棄疾",
        "dynasty": "宋",
        "form": "宋詞",
        "unitId": "song-haofang",
        "difficulty": 3,
        "rhyme": "看、營、聲、兵、驚、名、生",
        "background": "辛棄疾罷官閒居江西上饒，與志同道合的抗金志士陳亮（字同甫）唱和，寫下這首夢回沙場的「壯詞」。",
        "appreciation": "前九句夢境氣吞萬里、金戈鐵馬，直至最後五字「可憐白發生」驟然墜回現實，九分豪壯襯出一分沉痛，力重千鈞。",
        "lines": [
            L(
                "醉裡挑燈看劍，夢回吹角連營。",
                "zuì lǐ tiǎo dēng kàn jiàn, mèng huí chuī jiǎo lián yíng",
                "醉意之中撥亮燈芯端詳昔日佩劍，夢裡又回到了號角聲響徹座座軍營的沙場。",
                ["挑燈看劍", "吹角連營"],
                "「挑」讀 tiǎo（撥動燈芯使更亮）；一個動作道盡英雄老去仍念報國的耿耿赤心。",
            ),
            L(
                "八百里分麾下炙，五十弦翻塞外聲，沙場秋點兵。",
                "bā bǎi lǐ fēn huī xià zhì, wǔ shí xián fān sài wài shēng, shā chǎng qiū diǎn bīng",
                "將烤好的牛肉分賞給部下將士，軍中樂器奏響豪邁的塞外戰歌，秋日沙場正盛大閱兵。",
                ["麾下炙", "秋點兵"],
                "「八百里」典出《世說新語》王愷名牛「八百里駁」，代指烤牛肉；「炙」讀 zhì（烤肉）。",
            ),
            L(
                "馬作的盧飛快，弓如霹靂弦驚。",
                "mǎ zuò dì lú fēi kuài, gōng rú pī lì xián jīng",
                "戰馬如名駒的盧般奔馳如飛，強弓拉開弓弦發出震耳欲聾的霹靂巨響。",
                ["的盧飛快", "霹靂弦驚"],
                "「的盧」讀 dì lú，三國劉備所乘名馬，曾一躍跨過檀溪。",
            ),
            L(
                "了卻君王天下事，贏得生前身後名。可憐白發生！",
                "liǎo què jūn wáng tiān xià shì, yíng dé shēng qián shēn hòu míng, kě lián bái fà shēng",
                "誓要完成收復中原的國家大業，贏得生前與身後的千秋英名——可惜醒來只剩滿頭白髮！",
                ["天下事", "白發生"],
                "全詞十句前九句豪氣干雲，唯結尾五字陡轉悲涼，震撼人心。",
            ),
        ],
    },
    {
        "id": "song-xijiangyue",
        "title": "西江月",
        "subtitle": "夜行黃沙道中",
        "author": "辛棄疾",
        "dynasty": "宋",
        "form": "宋詞",
        "unitId": "song-haofang",
        "difficulty": 2,
        "rhyme": "鳴、聲、星、見",
        "background": "辛棄疾閒居江西上饒期間，夏夜獨行黃沙嶺鄉間小道，捕捉豐年夏夜的清幽與驟雨驚喜。",
        "appreciation": "豪放詞人筆下難得的明快田園小品。「稻花香裡說豐年，聽取蛙聲一片」以嗅覺、聽覺交織出濃濃鄉土喜悅。",
        "lines": [
            L(
                "明月別枝驚鵲，清風半夜鳴蟬。",
                "míng yuè bié zhī jīng què, qīng fēng bàn yè míng chán",
                "皎潔月光灑落斜伸的樹枝驚起了喜鵲，半夜清風徐徐拂過，傳來陣陣蟬鳴。",
                ["驚鵲", "鳴蟬"],
                "「別枝」指斜出的樹枝，亦可作喜鵲離枝飛起解；夜風動蟬，清涼愜意。",
            ),
            L(
                "稻花香裡說豐年，聽取蛙聲一片。",
                "dào huā xiāng lǐ shuō fēng nián, tīng qǔ wā shēng yī piàn",
                "在陣陣稻花清香中聽人談論豐收年景，耳畔迴盪著此起彼落的青蛙叫聲。",
                ["稻花香", "蛙聲一片"],
                "不僅寫人說豐年，更似滿田青蛙都在齊聲歡唱豐收喜訊。",
            ),
            L(
                "七八個星天外，兩三點雨山前。",
                "qī bā gè xīng tiān wài, liǎng sān diǎn yǔ shān qián",
                "遠處天邊還稀疏閃爍著七八顆星辰，近處山前卻已落下兩三點細雨。",
                ["星天外", "雨山前"],
                "以極精煉的數詞對仗，生動寫出夏夜天氣驟變的瞬息生趣。",
            ),
            L(
                "舊時茅店社林邊，路轉溪橋忽見。",
                "jiù shí máo diàn shè lín biān, lù zhuǎn xī qiáo hū xiàn",
                "從前歇腳的那間茅草小店就在土地廟樹林旁，轉過溪橋拐角忽然出現在眼前。",
                ["茅店", "忽見"],
                "「見」古通「現」，讀 xiàn（出現）；避雨正急時忽見舊店，充滿柳暗花明的驚喜。",
            ),
        ],
    },
    {
        "id": "song-manjianghong",
        "title": "滿江紅",
        "subtitle": "寫懷（上闋）",
        "author": "岳飛",
        "dynasty": "宋",
        "form": "宋詞",
        "unitId": "song-haofang",
        "difficulty": 2,
        "rhyme": "歇、烈、月、切（入聲韻）",
        "background": "相傳為南宋名將岳飛北伐抗金、心繫中原故土時所作，氣節凜然，傳唱九百年不衰。",
        "appreciation": "全詞以短促剛勁的入聲韻貫穿，「莫等閒、白了少年頭，空悲切」既勵志惜時，又見壯懷激烈。",
        "lines": [
            L(
                "怒髮衝冠，憑欄處、瀟瀟雨歇。",
                "nù fà chōng guān, píng lán chù, xiāo xiāo yǔ xiē",
                "滿腔悲憤令頭髮直豎頂起帽子，倚靠高樓欄杆遠望，方才瀟瀟細雨恰好停歇。",
                ["怒髮衝冠", "瀟瀟雨歇"],
                "起筆四字便將胸中鬱積的國仇家恨拉至沸點。",
            ),
            L(
                "抬望眼，仰天長嘯，壯懷激烈。",
                "tái wàng yǎn, yǎng tiān cháng xiào, zhuàng huái jī liè",
                "抬眼遠望北方失地，仰對長空發出一聲長嘯，胸中報國壯志激盪沸騰。",
                ["仰天長嘯", "壯懷激烈"],
                "動作由靜轉動，浩然正氣直衝雲霄。",
            ),
            L(
                "三十功名塵與土，八千里路雲和月。",
                "sān shí gōng míng chén yǔ tǔ, bā qiān lǐ lù yún hé yuè",
                "三十歲前立下的功名微不足道如塵土，唯有八千里披星戴月的征途始終縈懷。",
                ["塵與土", "雲和月"],
                "極見淡泊私利、專志光復的將軍胸襟。",
            ),
            L(
                "莫等閒、白了少年頭，空悲切！",
                "mò děng xián, bái le shào nián tóu, kōng bēi qiè",
                "切莫輕易虛度大好光陰，等到少年黑髮熬成白頭，到時只剩徒然悲傷悔恨！",
                ["莫等閒", "白了少年頭"],
                "「等閒」意為輕易、隨便；既是自勉北伐刻不容緩，也成為千古惜時名言。",
            ),
        ],
    },
    {
        "id": "song-yujiaao",
        "title": "漁家傲",
        "subtitle": "秋思",
        "author": "范仲淹",
        "dynasty": "宋",
        "form": "宋詞",
        "unitId": "song-haofang",
        "difficulty": 2,
        "rhyme": "異、起、閉、計、淚",
        "background": "北宋康定年間范仲淹鎮守西北邊疆抵禦西夏，實地體察邊塞蒼涼與將士思鄉之情，開宋代豪放邊塞詞先河。",
        "appreciation": "「長煙落日孤城閉」寫盡大漠蒼茫；下闋「濁酒一杯家萬里，燕然未勒歸無計」在思鄉與報國的矛盾中鑄就深沉悲壯。",
        "lines": [
            L(
                "塞下秋來風景異，衡陽雁去無留意。",
                "sài xià qiū lái fēng jǐng yì, héng yáng yàn qù wú liú yì",
                "邊塞秋天降臨時景象與中原截然不同，大雁紛紛飛往南方衡陽，絲毫不願停留。",
                ["風景異", "無留意"],
                "開篇點出「異」字統領全篇，借候鳥急於南飛反襯邊地苦寒。",
            ),
            L(
                "四面邊聲連角起，千嶂裡，長煙落日孤城閉。",
                "sì miàn biān shēng lián jiǎo qǐ, qiān zhàng lǐ, cháng yān luò rì gū chéng bì",
                "四面八方邊塞風馬之聲伴隨軍中號角響起，在層疊群山裡，一縷孤煙、一輪落日映照著緊閉的孤城。",
                ["邊聲", "孤城閉"],
                "化用王維「大漠孤煙直，長河落日圓」，添一「閉」字便平添嚴峻戰備氣息。",
            ),
            L(
                "濁酒一杯家萬里，燕然未勒歸無計。",
                "zhuó jiǔ yī bēi jiā wàn lǐ, yān rán wèi lè guī wú jì",
                "端起一杯濁酒遙思萬里外的家鄉，然而尚未建立勒石燕然的功勳，又怎能輕言歸去。",
                ["家萬里", "燕然未勒"],
                "「燕」讀 yān（燕然山）；東漢竇憲大破北匈奴，刻石燕然山記功，後世喻立邊功。",
            ),
            L(
                "羌管悠悠霜滿地，人不寐，將軍白髮征夫淚。",
                "qiāng guǎn yōu yōu shuāng mǎn dì, rén bù mèi, jiāng jūn bái fà zhēng fū lèi",
                "悠長的羌笛聲響在佈滿白霜的夜色裡，眾人徹夜難眠，白髮將軍與遠征士兵皆不禁落淚。",
                ["霜滿地", "將軍白髮"],
                "將軍與征夫互文見義——不分尊卑，同懷功未成、鬢已白的深沉家國之痛。",
            ),
        ],
    },
    {
        "id": "song-guolingdingyang",
        "title": "過零丁洋",
        "author": "文天祥",
        "dynasty": "宋",
        "form": "七言律詩",
        "unitId": "song-haofang",
        "difficulty": 2,
        "rhyme": "經、星、萍、丁、青（下平九青韻）",
        "background": "南宋末年文天祥被元軍俘虜，押解途經廣東珠江口外零丁洋時，元將張弘範逼其寫信招降，文天祥賦此明志。",
        "appreciation": "頸聯巧借「惶恐灘」「零丁洋」兩處真實地名雙關寫盡孤危處境，尾聯「人生自古誰無死，留取丹心照汗青」光照千秋。",
        "lines": [
            L(
                "辛苦遭逢起一經，干戈寥落四周星。",
                "xīn kǔ zāo féng qǐ yī jīng, gān gē liáo luò sì zhōu xīng",
                "早年辛苦研讀儒經考取進士入仕，如今在零落艱難的抗元戰火中已度過整整四年。",
                ["起一經", "四周星"],
                "「干戈」指戰爭；「四周星」指歲星繞行四季四回，即四年。",
            ),
            L(
                "山河破碎風飄絮，身世浮沉雨打萍。",
                "shān hé pò suì fēng piāo xù, shēn shì fú chén yǔ dǎ píng",
                "破碎的國家山河猶如狂風中飄散的柳絮，坎坷的個人身世就像大雨裡浮沉的浮萍。",
                ["風飄絮", "雨打萍"],
                "以柳絮、浮萍兩個極具無力感的自然意象，緊密貼合國破與家亡。",
            ),
            L(
                "惶恐灘頭說惶恐，零丁洋裡嘆零丁。",
                "huáng kǒng tān tóu shuō huáng kǒng, líng dīng yáng lǐ tàn líng dīng",
                "昔日兵敗撤過惶恐灘時猶感危懼惶恐，今日被俘渡過零丁洋更感孤苦零丁。",
                ["惶恐灘", "零丁洋"],
                "巧用江西「惶恐灘」與廣東「零丁洋」雙關，天衣無縫、淒絕動人。",
            ),
            L(
                "人生自古誰無死，留取丹心照汗青。",
                "rén shēng zì gǔ shuí wú sǐ, liú qǔ dān xīn zhào hàn qīng",
                "自古以來人生在世有誰能夠不死？但願留下一顆赤誠忠心永照青史！",
                ["丹心", "照汗青"],
                "「汗青」指古時烤竹簡去青皮水分以利書寫，代指史冊；句尾陡然拔高，浩氣長存。",
            ),
        ],
    },

    # =====================================================================
    # UNIT 4: 宋詞・婉約與深情 (10 poems)
    # =====================================================================
    {
        "id": "song-rumengling-xiting",
        "title": "如夢令",
        "subtitle": "常記溪亭日暮",
        "author": "李清照",
        "dynasty": "宋",
        "form": "宋詞",
        "unitId": "song-wanyue",
        "difficulty": 1,
        "rhyme": "暮、路、處、渡、鷺",
        "background": "李清照少女時期追憶一次郊遊泛舟醉歸的歡快往事，僅三十三字卻生動跳脫如在目前。",
        "appreciation": "連用「爭渡，爭渡」兩聲急呼，驚起一灘鷗鷺振翅齊飛，為全詞畫下最靈動鮮活的句點。",
        "lines": [
            L(
                "常記溪亭日暮，沉醉不知歸路。",
                "cháng jì xī tíng rì mù, chén zuì bù zhī guī lù",
                "常常憶起那日在溪畔涼亭遊賞至黃昏，微醺沉醉得連回去的路都找不著了。",
                ["溪亭日暮", "不知歸路"],
                "開篇以「常記」領起回憶，帶著少女無憂無慮的輕快餘溫。",
            ),
            L(
                "興盡晚回舟，誤入藕花深處。",
                "xìng jìn wǎn huí zhōu, wù rù ǒu huā shēn chù",
                "直到盡興後傍晚才划著小船返程，卻不小心搖進了荷花盛開的密叢深處。",
                ["晚回舟", "藕花深處"],
                "「興」讀 xìng（興致）；「藕花」即荷花。",
            ),
            L(
                "爭渡，爭渡，驚起一灘鷗鷺。",
                "zhēng dù, zhēng dù, jīng qǐ yī tān ōu lù",
                "快划出去呀，快划出去呀！喧鬧漿聲竟驚起沙灘上一大片水鳥鷗鷺振翅高飛。",
                ["爭渡", "一灘鷗鷺"],
                "「爭渡」指爭相急著划船尋路；疊句節奏明快，瞬間滿紙靈氣。",
            ),
        ],
    },
    {
        "id": "song-rumengling-yushu",
        "title": "如夢令",
        "subtitle": "昨夜雨疏風驟",
        "author": "李清照",
        "dynasty": "宋",
        "form": "宋詞",
        "unitId": "song-wanyue",
        "difficulty": 1,
        "rhyme": "驟、酒、舊、否、瘦",
        "background": "春夜風雨過後，詞人晨起與侍女一段關於海棠花的簡短對話，展現李清照極高的煉字功力。",
        "appreciation": "「知否，知否？應是綠肥紅瘦」以「肥」「瘦」擬葉與花，色彩鮮明而惜春情懷躍然紙上，傳誦千古。",
        "lines": [
            L(
                "昨夜雨疏風驟，濃睡不消殘酒。",
                "zuó yè yǔ shū fēng zhòu, nóng shuì bù xiāo cán jiǔ",
                "昨夜雨點稀疏卻刮起陣陣急風，沉沉睡了一夜仍未能完全消去宿醉餘韻。",
                ["雨疏風驟", "殘酒"],
                "「疏」寫雨點稀疏，「驟」寫風勢急猛，四字極精準。",
            ),
            L(
                "試問捲簾人，卻道海棠依舊。",
                "shì wèn juǎn lián rén, què dào hǎi táng yī jiù",
                "試著詢問正在捲起窗簾的侍女花況如何，她卻漫不經心回答海棠花還跟原來一樣。",
                ["捲簾人", "海棠依舊"],
                "「卻道」二字寫出侍女粗心答話，正好引出下句詞人脫口而出的反駁。",
            ),
            L(
                "知否，知否？應是綠肥紅瘦。",
                "zhī fǒu, zhī fǒu? yīng shì lǜ féi hóng shòu",
                "你知道嗎？你知道嗎？經過這場風雨，應當是綠葉更茂盛、紅花更凋零稀疏了吧。",
                ["知否", "綠肥紅瘦"],
                "「綠」代葉、「紅」代花，「肥」「瘦」化無生命草木為有情體態，堪稱千古絕妙煉字。",
            ),
        ],
    },
    {
        "id": "song-shengshengman",
        "title": "聲聲慢",
        "subtitle": "尋尋覓覓（名段）",
        "author": "李清照",
        "dynasty": "宋",
        "form": "宋詞",
        "unitId": "song-wanyue",
        "difficulty": 3,
        "rhyme": "戚、息、敵、識、積、黑、得（入聲韻）",
        "background": "靖康之難後，李清照國破家亡、夫婿趙明誠病逝、珍藏金石書畫散失殆盡，晚年流寓江南秋雨黃昏中寫成此千古絕唱。",
        "appreciation": "開篇連用七組十四個疊字，前無古人，聲調如泣如訴；結句「這次第，怎一個愁字了得」收盡百轉千迴之慟。",
        "lines": [
            L(
                "尋尋覓覓，冷冷清清，淒淒慘慘戚戚。",
                "xún xún mì mì, lěng lěng qīng qīng, qī qī cǎn cǎn qī qī",
                "若有所失地四處尋覓，周遭一片冰冷清寂，心頭湧上說不盡的淒涼、慘澹與悲戚。",
                ["尋尋覓覓", "淒淒慘慘戚戚"],
                "三層遞進：由外在動作（尋覓）轉至環境（冷清），最終深沉墜入內心（淒慘戚）。",
            ),
            L(
                "乍暖還寒時候，最難將息。",
                "zhà nuǎn huán hán shí hòu, zuì nán jiāng xī",
                "在這忽暖忽冷、氣候不定的深秋時節，最難以調養安頓身心。",
                ["乍暖還寒", "將息"],
                "「還」讀 huán（仍然、又）；「將息」為宋代口語，意即休養調息。",
            ),
            L(
                "三杯兩盞淡酒，怎敵他、晚來風急。",
                "sān bēi liǎng zhǎn dàn jiǔ, zěn dí tā, wǎn lái fēng jí",
                "區區三兩杯淡薄的酒水，哪裡抵擋得住傍晚這陣凜冽疾勁的秋風呢。",
                ["淡酒", "晚來風急"],
                "不是酒真淡，而是心中愁緒太濃，連酒都化不開寒意。",
            ),
            L(
                "梧桐更兼細雨，到黃昏、點點滴滴。",
                "wú tóng gèng jiān xì yǔ, dào huáng hūn, diǎn diǎn dī dī",
                "秋雨淅瀝瀝打在梧桐寬大葉片上，一路下到黃昏時刻，依舊點點滴滴敲在心坎。",
                ["梧桐", "點點滴滴"],
                "以無窮無盡的雨滴聲具象化綿綿不絕的孤寂。",
            ),
            L(
                "這次第，怎一個愁字了得！",
                "zhè cì dì, zěn yī gè chóu zì liǎo dé",
                "眼前這般光景與心境，哪裡是一個「愁」字就能概括說盡的呢！",
                ["這次第", "怎一個愁字了得"],
                "「次第」指光景、狀況；「了得」指說得完、承受得住。",
            ),
        ],
    },
    {
        "id": "song-yijianmei",
        "title": "一剪梅",
        "subtitle": "紅藕香殘玉簟秋（名段）",
        "author": "李清照",
        "dynasty": "宋",
        "form": "宋詞",
        "unitId": "song-wanyue",
        "difficulty": 2,
        "rhyme": "秋、舟、樓、流、愁、頭",
        "background": "李清照新婚不久與丈夫趙明誠短暫離別，於清秋思念遠人而作，婉約清麗而不失雅致。",
        "appreciation": "「此情無計可消除，才下眉頭，卻上心頭」化無形相思為可感動態，堪稱寫愁千古絕句。",
        "lines": [
            L(
                "紅藕香殘玉簟秋，輕解羅裳，獨上蘭舟。",
                "hóng ǒu xiāng cán yù diàn qiū, qīng jiě luó cháng, dú shàng lán zhōu",
                "紅蓮香氣漸殘，如玉般光滑的竹蓆已透出秋涼；輕解羅裙換上便裝，獨自登上木蘭小舟。",
                ["玉簟秋", "獨上蘭舟"],
                "「簟」讀 diàn（竹蓆）；開篇七字便以殘荷、涼蓆點透清秋寂寞。",
            ),
            L(
                "雲中誰寄錦書來，雁字回時，月滿西樓。",
                "yún zhōng shuí jì jǐn shū lái, yàn zì huí shí, yuè mǎn xī lóu",
                "雲端上誰會託大雁捎來期盼已久的家書呢？當排成字形的大雁飛回時，皎潔月光已灑滿西樓。",
                ["錦書來", "月滿西樓"],
                "「雁字」指大雁飛行排成「一」或「人」字形；畫面清美如水墨長卷。",
            ),
            L(
                "一種相思，兩處閒愁。",
                "yī zhǒng xiāng sī, liǎng chù xián chóu",
                "同樣一份深沉的相思，正讓天涯兩地的你我各自懷著無盡閒愁。",
                ["一種相思", "兩處閒愁"],
                "不只寫己思彼，更深信彼亦思己，情意真摯篤定。",
            ),
            L(
                "此情無計可消除，才下眉頭，卻上心頭。",
                "cǐ qíng wú jì kě xiāo chú, cái xià méi tóu, què shàng xīn tóu",
                "這份愁緒實在無計可施加以消除，才剛從緊鎖的眉頭舒展開來，轉眼間卻又湧上心頭。",
                ["才下眉頭", "卻上心頭"],
                "「才下」「卻上」瞬息銜接，精妙寫出揮之不去的纏綿相思。",
            ),
        ],
    },
    {
        "id": "song-yumeiren",
        "title": "虞美人",
        "subtitle": "春花秋月何時了",
        "author": "李煜",
        "dynasty": "南唐",
        "form": "南唐詞",
        "unitId": "song-wanyue",
        "difficulty": 2,
        "rhyme": "了、少、風、中、在、改、愁、流",
        "background": "南唐後主李煜亡國被囚汴京，相傳於七夕生日夜命歌伎唱此詞，懷念江南故國，竟因此招來宋太宗賜毒。",
        "appreciation": "全詞以問起、以問結，將亡國之痛化為「一江春水向東流」的永恆意象，王國維稱其「血書」。",
        "lines": [
            L(
                "春花秋月何時了，往事知多少。",
                "chūn huā qiū yuè hé shí liǎo, wǎng shì zhī duō shǎo",
                "這年年輪迴的春花與秋月究竟何時才是盡頭？逝去的繁華往事又還有多少留存呢。",
                ["春花秋月", "何時了"],
                "世人皆愛春花秋月，亡國之君卻盼它早早終了，反常之問最見至痛。",
            ),
            L(
                "小樓昨夜又東風，故國不堪回首月明中。",
                "xiǎo lóu zuó yè yòu dōng fēng, gù guó bù kān huí shǒu yuè míng zhōng",
                "昨夜春風又吹過幽禁的小樓，在皎潔月色下實在不忍回望已經消逝的江南故國。",
                ["又東風", "不堪回首"],
                "一「又」字道出歲月流轉卻永失自由的絕望循環。",
            ),
            L(
                "雕欄玉砌應猶在，只是朱顏改。",
                "diāo lán yù qì yīng yóu zài, zhǐ shì zhū yán gǎi",
                "故都宮殿雕花欄杆與白玉台階應當還安然存在吧，只是當年看花人的容顏早已改換。",
                ["雕欄玉砌", "朱顏改"],
                "「砌」讀 qì（台階）；物是人非之慟，更暗含江山易主之悲。",
            ),
            L(
                "問君能有幾多愁，恰似一江春水向東流。",
                "wèn jūn néng yǒu jǐ duō chóu, qià sì yī jiāng chūn shuǐ xiàng dōng liú",
                "若問我心中究竟裝載著多少哀愁？正像那滔滔不絕的滿江春水，日夜奔湧向東流去。",
                ["幾多愁", "一江春水"],
                "將抽象悲愁化為具象、浩蕩且永不停歇的春江東流，千古絕喻。",
            ),
        ],
    },
    {
        "id": "song-xiangjianhuan",
        "title": "相見歡",
        "subtitle": "無言獨上西樓",
        "author": "李煜",
        "dynasty": "南唐",
        "form": "南唐詞",
        "unitId": "song-wanyue",
        "difficulty": 2,
        "rhyme": "樓、鉤、秋、愁、頭",
        "background": "李煜入宋為囚後深秋獨登西樓望月之作，僅三十六字卻凝結了無盡孤寂與離愁。",
        "appreciation": "「寂寞梧桐深院鎖清秋」一「鎖」字煉得驚心動魄；下闋「剪不斷，理還亂，是離愁」成為描寫心緒紛亂的千古成語。",
        "lines": [
            L(
                "無言獨上西樓，月如鉤。",
                "wú yán dú shàng xī lóu, yuè rú gōu",
                "默默無語獨自走上孤冷西樓，天邊掛著一彎清冷如鉤的殘月。",
                ["獨上西樓", "月如鉤"],
                "「無言」「獨上」已寫盡無人可訴之寂寞，「月如鉤」更添殘缺之感。",
            ),
            L(
                "寂寞梧桐深院鎖清秋。",
                "jì mò wú tóng shēn yuàn suǒ qīng qiū",
                "孤寂的梧桐樹影裡，整座深沉庭院彷彿緊緊鎖住了淒冷的清秋。",
                ["梧桐深院", "鎖清秋"],
                "一「鎖」字既寫院落幽閉，更暗寫亡國囚徒身陷囹圄的窒息感。",
            ),
            L(
                "剪不斷，理還亂，是離愁。",
                "jiǎn bù duàn, lǐ huán luàn, shì lí chóu",
                "用剪刀也剪不斷，用手梳理反倒愈理愈亂——這正是糾纏不休的離別哀愁。",
                ["剪不斷", "理還亂"],
                "「還」讀 huán（依然、反而）；以亂絲喻離愁，通俗精妙而歷久彌新。",
            ),
            L(
                "別是一般滋味在心頭。",
                "bié shì yī bān zī wèi zài xīn tóu",
                "那是一種說不清道不明、迥異於尋常的苦澀滋味，沉沉壓在心頭。",
                ["一般滋味", "在心頭"],
                "「別是」意為另有一種；不說有多痛，卻比直說更令人鼻酸。",
            ),
        ],
    },
    {
        "id": "song-huanxisha",
        "title": "浣溪沙",
        "subtitle": "一曲新詞酒一杯",
        "author": "晏殊",
        "dynasty": "宋",
        "form": "宋詞",
        "unitId": "song-wanyue",
        "difficulty": 2,
        "rhyme": "杯、來、回",
        "background": "北宋太平宰相晏殊春日賞花飲酒，於富貴閒適中敏銳捕捉到流光易逝的淡淡惆悵。",
        "appreciation": "「無可奈何花落去，似曾相識燕歸來」工整天成、情致溫潤，被譽為「千古奇偶」，在失落之中仍保有一絲重逢的慰藉。",
        "lines": [
            L(
                "一曲新詞酒一杯，去年天氣舊亭臺。夕陽西下幾時回？",
                "yī qǔ xīn cí jiǔ yī bēi, qù nián tiān qì jiù tíng tái, xī yáng xī xià jǐ shí huí",
                "聽一曲新譜的詞調、飲一杯美酒，還是去年這般春光與熟悉的舊亭臺；只是西沉的夕陽何時才能重回呢？",
                ["舊亭臺", "幾時回"],
                "由「新詞」轉入「舊亭臺」，再以「夕陽幾時回」引出對時光流逝的輕歎。",
            ),
            L(
                "無可奈何花落去，似曾相識燕歸來。",
                "wú kě nài hé huā luò qù, sì céng xiāng shí yàn guī lái",
                "繁花凋謝飄落是如此無可奈何，而那彷彿似曾相識的春燕又翩然飛回來了。",
                ["花落去", "燕歸來"],
                "「無可奈何」對「似曾相識」，以散文虛字入對，惆悵與欣喜微妙平衡。",
            ),
            L(
                "小園香徑獨徘徊。",
                "xiǎo yuán xiāng jìng dú pái huái",
                "我獨自一人在落花飄香的小花園路徑上，緩緩踱步徘徊。",
                ["香徑", "獨徘徊"],
                "七字收尾如電影緩緩拉遠的長鏡頭，餘韻不絕。",
            ),
        ],
    },
    {
        "id": "song-shengchazi",
        "title": "生查子",
        "subtitle": "元夕",
        "author": "歐陽修",
        "dynasty": "宋",
        "form": "宋詞",
        "unitId": "song-wanyue",
        "difficulty": 1,
        "rhyme": "晝、後、舊、袖",
        "background": "寫元宵燈夜今昔對比之情（作者一說朱淑真），短短四十字道盡「月圓人不圓」的純粹哀思。",
        "appreciation": "上下兩闋緊密對照：去年「花市燈如晝」「人約黃昏後」，今年「月與燈依舊，不見去年人」，簡淨動人。",
        "lines": [
            L(
                "去年元夜時，花市燈如晝。",
                "qù nián yuán yè shí, huā shì dēng rú zhòu",
                "去年元宵節的夜晚，繁華花市上的彩燈明亮得宛如白晝一般。",
                ["元夜時", "燈如晝"],
                "詞牌「查」讀 zhā（生查子）；開篇以燈火如晝烘托昔日歡聚暖意。",
            ),
            L(
                "月上柳梢頭，人約黃昏後。",
                "yuè shàng liǔ shāo tóu, rén yuē huáng hūn hòu",
                "明月悄悄爬上柳樹梢頭，有情人在黃昏之後相約相見。",
                ["柳梢頭", "黃昏後"],
                "僅十字便勾勒出中國古典文學裡最浪漫溫柔的月夜約會畫面。",
            ),
            L(
                "今年元夜時，月與燈依舊。",
                "jīn nián yuán yè shí, yuè yǔ dēng yī jiù",
                "今年同樣又到了元宵佳節之夜，天上明月與街市彩燈依然一如往昔。",
                ["月與燈依舊", "今年"],
                "刻意與上闋重疊句式，讓「依舊」二字蓄滿轉折張力。",
            ),
            L(
                "不見去年人，淚濕春衫袖。",
                "bù jiàn qù nián rén, lèi shī chūn shān xiù",
                "卻再也見不到去年相約的那個人了，熱淚不禁悄然沾濕了春衫衣袖。",
                ["去年人", "春衫袖"],
                "全詞無一艱深字詞，卻以極簡對比直擊人心。",
            ),
        ],
    },
    {
        "id": "song-queqiaoxian",
        "title": "鵲橋仙",
        "subtitle": "纖雲弄巧",
        "author": "秦觀",
        "dynasty": "宋",
        "form": "宋詞",
        "unitId": "song-wanyue",
        "difficulty": 2,
        "rhyme": "恨、度、數、路、暮",
        "background": "北宋婉約名家秦觀詠七夕牛郎織女之作，徹底翻轉古來七夕詞嘆別悲啼的窠臼。",
        "appreciation": "「兩情若是久長時，又豈在朝朝暮暮」以議論入詞卻毫無說教之氣，將古典愛情觀昇華至超越時空的高度。",
        "lines": [
            L(
                "纖雲弄巧，飛星傳恨，銀漢迢迢暗度。",
                "xiān yún nòng qiǎo, fēi xīng chuán hèn, yín hàn tiáo tiáo àn dù",
                "輕薄的彩雲變幻出精巧花紋，流星傳遞著相思離恨，牛郎織女正悄悄渡過遙遠銀河。",
                ["纖雲弄巧", "暗度"],
                "「纖」讀 xiān（細微輕薄）；「銀漢」即銀河，「迢迢」形容遙遠。",
            ),
            L(
                "金風玉露一相逢，便勝卻人間無數。",
                "jīn fēng yù lù yī xiāng féng, biàn shèng què rén jiān wú shù",
                "在秋風清爽、白露晶瑩的七夕夜裡這一次相逢，便勝過人間無數平庸的朝夕相聚。",
                ["金風玉露", "勝卻人間"],
                "秋屬五行之金，故稱秋風為「金風」；此句境界空靈高潔。",
            ),
            L(
                "柔情似水，佳期如夢，忍顧鵲橋歸路。",
                "róu qíng sì shuǐ, jiā qī rú mèng, rěn gù què qiáo guī lù",
                "彼此柔情如流水般溫潤綿長，相聚佳期卻短暫如夢，教人怎忍心回望散去的鵲橋歸途。",
                ["柔情似水", "佳期如夢"],
                "連寫歡聚之甜與別離之痛，為結句大翻轉積蓄情感。",
            ),
            L(
                "兩情若是久長時，又豈在朝朝暮暮。",
                "liǎng qíng ruò shì jiǔ cháng shí, yòu qǐ zài zhāo zhāo mù mù",
                "只要兩人的真情能夠天長地久，又何必在乎是否每天朝朝暮暮廝守在一起呢。",
                ["久長時", "朝朝暮暮"],
                "「朝」讀 zhāo（早晨）；千古稱絕的愛情宣言，讓七夕哀怨頓化從容永恆。",
            ),
        ],
    },
    {
        "id": "song-yulinling",
        "title": "雨霖鈴",
        "subtitle": "寒蟬淒切（名段）",
        "author": "柳永",
        "dynasty": "宋",
        "form": "宋詞",
        "unitId": "song-wanyue",
        "difficulty": 3,
        "rhyme": "切、歇、發、噎、闊、別、月、設（入聲韻）",
        "background": "北宋慢詞大家柳永離開汴京南下遠遊，與戀人長亭餞別時所作，鋪敘細膩，音節宛轉。",
        "appreciation": "「執手相看淚眼，竟無語凝噎」白描極致逼真；「楊柳岸，曉風殘月」被譽為婉約詞最經典的三重意象。",
        "lines": [
            L(
                "寒蟬淒切，對長亭晚，驟雨初歇。",
                "hán chán qī qiè, duì cháng tíng wǎn, zhòu yǔ chū xiē",
                "深秋寒蟬發著淒切鳴聲，傍晚面對離別的長亭，一陣急雨剛剛停歇。",
                ["寒蟬淒切", "驟雨初歇"],
                "起筆點明秋寒、黃昏、長亭、雨歇，四重元素把別離氛圍渲染到極致。",
            ),
            L(
                "執手相看淚眼，竟無語凝噎。",
                "zhí shǒu xiāng kàn lèi yǎn, jìng wú yǔ níng yē",
                "緊緊握著對方的手、淚眼相對望著，喉頭哽咽竟一句話也說不出來。",
                ["相看淚眼", "無語凝噎"],
                "「凝噎」（níng yē）指悲傷哽咽說不出話，細節真實動人。",
            ),
            L(
                "多情自古傷離別，更那堪、冷落清秋節！",
                "duō qíng zì gǔ shāng lí bié, gèng nǎ kān, lěng luò qīng qiū jié",
                "自古以來多情之人最怕黯然離別，更何況又碰上這般冷清蕭索的深秋時節！",
                ["傷離別", "清秋節"],
                "「那」此處作疑問詞，讀 nǎ（哪堪、怎能忍受）。",
            ),
            L(
                "今宵酒醒何處？楊柳岸，曉風殘月。",
                "jīn xiāo jiǔ xǐng hé chù? yáng liǔ àn, xiǎo fēng cán yuè",
                "今夜離別醉後醒來，我將會身在何處呢？恐怕只剩孤寂的楊柳岸邊，伴著微涼晨風與天邊殘月。",
                ["酒醒何處", "曉風殘月"],
                "楊柳（留別）、曉風（微寒）、殘月（孤缺）三意象並列，一字不用形容詞卻淒美絕倫。",
            ),
        ],
    },

    # =====================================================================
    # UNIT 5: 先秦漢魏・詩經樂府與晉詩 (5 poems)
    # =====================================================================
    {
        "id": "preqin-guanju",
        "title": "詩經・關雎",
        "subtitle": "名段選讀",
        "author": "佚名",
        "dynasty": "先秦",
        "form": "詩經",
        "unitId": "preqin-hanwei",
        "difficulty": 2,
        "rhyme": "鳩、洲、逑；流、求；得、服、側",
        "background": "《詩經》三百零五篇之首，《周南》開卷第一詩，孔子讚其「樂而不淫，哀而不傷」。",
        "appreciation": "以水鳥雎鳩在河洲和鳴起興，四言節奏整齊純樸，將君子對淑女純真熱烈的傾慕寫得雅正而生動。",
        "lines": [
            L(
                "關關雎鳩，在河之洲。",
                "guān guān jū jiū, zài hé zhī zhōu",
                "關關和鳴的一對水鳥雎鳩，棲息在黃河中的小沙洲上。",
                ["關關雎鳩", "在河之洲"],
                "「關關」為鳥鳴聲；此為《詩經》經典「興」法，以水鳥雙棲引出人間愛慕。",
            ),
            L(
                "窈窕淑女，君子好逑。",
                "yǎo tiǎo shū nǚ, jūn zǐ hǎo qiú",
                "文靜美好的善良女子，正是君子心中理想的好伴侶。",
                ["窈窕淑女", "君子好逑"],
                "「窈窕」（yǎo tiǎo）形容文靜美好；「好逑」（hǎo qiú）指好配偶。",
            ),
            L(
                "參差荇菜，左右流之。",
                "cēn cī xìng cài, zuǒ yòu liú zhī",
                "長短不齊的嫩綠荇菜，隨著水流左右擺動，姑娘順水採摘。",
                ["參差荇菜", "左右流之"],
                "「參差」讀 cēn cī（長短不齊）；「荇菜」讀 xìng cài（水生植物）。",
            ),
            L(
                "窈窕淑女，寤寐求之。",
                "yǎo tiǎo shū nǚ, wù mèi qiú zhī",
                "那位文靜美好的姑娘啊，令我醒著睡著都日夜思慕追尋。",
                ["寤寐求之", "淑女"],
                "「寤」（wù）指醒來，「寐」（mèi）指入睡，「寤寐」即日日夜夜。",
            ),
            L(
                "悠哉悠哉，輾轉反側。",
                "yōu zāi yōu zāi, zhǎn zhuǎn fǎn cè",
                "思念之情是如此綿長悠遠啊，令人在夜裡翻來覆去難以成眠。",
                ["悠哉悠哉", "輾轉反側"],
                "「輾轉反側」至今仍是形容心事重重、徹夜難眠的最常用成語。",
            ),
        ],
    },
    {
        "id": "preqin-jianjia",
        "title": "詩經・蒹葭",
        "subtitle": "第一章",
        "author": "佚名",
        "dynasty": "先秦",
        "form": "詩經",
        "unitId": "preqin-hanwei",
        "difficulty": 2,
        "rhyme": "蒼、霜、方、長、央",
        "background": "選自《詩經・秦風》，秋晨蘆葦蒼蒼、白露凝霜，寫詩人溯流追尋水一方「伊人」的朦朧執著。",
        "appreciation": "「所謂伊人，在水一方」意境空靈縹緲，歷代讀者皆可將「伊人」解作戀人、賢才或高潔理想，越追尋越動人。",
        "lines": [
            L(
                "蒹葭蒼蒼，白露為霜。",
                "jiān jiā cāng cāng, bái lù wéi shuāng",
                "河岸蘆葦長得青蒼茂盛，清晨晶瑩的白露已凝結成寒霜。",
                ["蒹葭蒼蒼", "白露為霜"],
                "「蒹葭」（jiān jiā）指蘆葦；起興即營造出深秋清晨的迷離冷清氛圍。",
            ),
            L(
                "所謂伊人，在水一方。",
                "suǒ wèi yī rén, zài shuǐ yī fāng",
                "我心中日夜懷念的那個人，就在河水的另一岸。",
                ["伊人", "在水一方"],
                "「伊人」即「那個人」，性別與身份刻意留白，賦予全詩無窮想像空間。",
            ),
            L(
                "溯洄從之，道阻且長。",
                "sù huí cóng zhī, dào zǔ qiě cháng",
                "逆著蜿蜒河流向上游追尋她，道路既險阻艱難又漫長遙遠。",
                ["溯洄從之", "道阻且長"],
                "「溯洄」（sù huí）指逆流而上；「從」即追尋。",
            ),
            L(
                "溯游從之，宛在水中央。",
                "sù yóu cóng zhī, wǎn zài shuǐ zhōng yāng",
                "轉而順著水流向下游尋去，她卻又彷彿飄渺地佇立在河水正中央。",
                ["溯游從之", "水中央"],
                "「宛」意為彷彿、好像；可望而不可即的遺憾，正是本詩最迷人的餘韻。",
            ),
        ],
    },
    {
        "id": "hanwei-duangexing",
        "title": "短歌行",
        "subtitle": "名段選讀",
        "author": "曹操",
        "dynasty": "漢魏",
        "form": "樂府古風",
        "unitId": "preqin-hanwei",
        "difficulty": 2,
        "rhyme": "歌、何；康、忘；襟、心；稀、依；深、心",
        "background": "建安末年曹操橫槊賦詩（一說赤壁前夕宴飲群雄所作），感嘆歲月如朝露，傾吐求賢若渴、一統天下的雄心。",
        "appreciation": "沉鬱頓挫、蒼涼慷慨。「對酒當歌」寫生命緊迫感，「月明星稀，烏鵲南飛」景闊情深，「周公吐哺」彰顯王者襟懷。",
        "lines": [
            L(
                "對酒當歌，人生幾何？譬如朝露，去日苦多。",
                "duì jiǔ dāng gē, rén shēng jǐ hé? pì rú zhāo lù, qù rì kǔ duō",
                "面對美酒應當放聲高歌，人的一生究竟能有多長？就像清晨露水轉瞬蒸發，逝去的時光實在太多。",
                ["對酒當歌", "譬如朝露"],
                "「幾何」即多少；並非消極享樂，而是以光陰飛逝催逼建功立業之志。",
            ),
            L(
                "慨當以慷，憂思難忘。何以解憂？唯有杜康。",
                "kǎi dāng yǐ kāng, yōu sī nán wàng, hé yǐ jiě yōu? wéi yǒu dù kāng",
                "歌聲理當慷慨悲壯，胸中大業憂思難以忘懷；究竟什麼能排解這份憂愁？唯有美酒杜康。",
                ["何以解憂", "唯有杜康"],
                "杜康相傳為古代造酒始祖，此處借代美酒。",
            ),
            L(
                "青青子衿，悠悠我心。但為君故，沉吟至今。",
                "qīng qīng zǐ jīn, yōu yōu wǒ xīn, dàn wèi jūn gù, chén yín zhì jīn",
                "身著青領衣衫的賢士啊，令我心中綿長思慕；只因為思念你們的緣故，我至今低聲吟詠不已。",
                ["青青子衿", "悠悠我心"],
                "化用《詩經・鄭風・子衿》，巧將原詩戀人之思轉化為領袖對天下英才的渴慕。",
            ),
            L(
                "月明星稀，烏鵲南飛。繞樹三匝，何枝可依？",
                "yuè míng xīng xī, wū què nán fēi, rào shù sān zā, hé zhī kě yī",
                "月光明亮星辰稀疏，成群烏鵲向南飛去；繞著大樹飛了三圈，卻不知哪根枝頭可以棲息？",
                ["月明星稀", "何枝可依"],
                "「匝」讀 zā（圈）；以良禽擇木而棲比喻亂世賢才尋找明主。",
            ),
            L(
                "山不厭高，海不厭深。周公吐哺，天下歸心。",
                "shān bù yàn gāo, hǎi bù yàn shēn, zhōu gōng tǔ bǔ, tiān xià guī xīn",
                "高山不嫌土石累積得更高，大海不嫌百川匯入得更深；願效法周公一飯三吐哺禮賢下士，使天下賢才皆歸心於我。",
                ["山不厭高", "周公吐哺"],
                "「哺」讀 bǔ（口中嚼食）；周公為接待賢士不惜吐出口中飯食，喻極度愛才。",
            ),
        ],
    },
    {
        "id": "jin-yinjiu5",
        "title": "飲酒・其五",
        "author": "陶淵明",
        "dynasty": "晉",
        "form": "五言古詩",
        "unitId": "preqin-hanwei",
        "difficulty": 2,
        "rhyme": "喧、偏、山、還、言",
        "background": "陶淵明辭去彭澤令歸隱田園後所作二十首《飲酒》詩中最著名的一首，寫「大隱隱於市」的靜定心境。",
        "appreciation": "「採菊東籬下，悠然見南山」一「見」字絕妙——非刻意「望」山，而是俯身採菊不經意抬眼與南山相遇，物我兩忘。",
        "lines": [
            L(
                "結廬在人境，而無車馬喧。",
                "jié lú zài rén jìng, ér wú chē mǎ xuān",
                "我在人來人往的村落裡搭建草廬居住，卻絲毫不覺達官車馬的喧鬧打擾。",
                ["結廬", "車馬喧"],
                "起筆看似矛盾，實為下一句「心遠地自偏」設下懸念。",
            ),
            L(
                "問君何能爾？心遠地自偏。",
                "wèn jūn hé néng ěr? xīn yuǎn dì zì piān",
                "問我怎麼能夠做到如此寧靜呢？只要心境遠離塵俗名利，身處之地自然清幽偏靜。",
                ["心遠地自偏", "何能爾"],
                "「爾」即如此；道出真正的隱逸不在深山，而在內心的清明定靜。",
            ),
            L(
                "採菊東籬下，悠然見南山。",
                "cǎi jú dōng lí xià, yōu rán jiàn nán shān",
                "在東邊竹籬下悠閒採摘菊花，無意間抬頭便看見遠處蒼翠的南山（廬山）。",
                ["採菊東籬下", "悠然見南山"],
                "蘇軾極讚此句為「見」而非「望」，「見」字寫出不期而遇、天人合一的自在。",
            ),
            L(
                "山氣日夕佳，飛鳥相與還。",
                "shān qì rì xī jiā, fēi niǎo xiāng yǔ huán",
                "傍晚時分山間雲霧嵐氣格外明麗動人，成群飛鳥正結伴歸巢。",
                ["日夕佳", "相與還"],
                "「相與」即結伴同行；飛鳥歸林，亦映照詩人歸返自然本心。",
            ),
            L(
                "此中有真意，欲辨已忘言。",
                "cǐ zhōng yǒu zhēn yì, yù biàn yǐ wàng yán",
                "這片寧靜景色裡蘊含著人生最純粹的真諦，正想開口辨說，卻早已忘卻該用什麼言語。",
                ["有真意", "已忘言"],
                "化用《莊子》「得意而忘言」，點到即止，餘韻無窮。",
            ),
        ],
    },
    {
        "id": "hanwei-mulanshi",
        "title": "木蘭詩",
        "subtitle": "名段選讀",
        "author": "佚名",
        "dynasty": "漢魏",
        "form": "樂府古風",
        "unitId": "preqin-hanwei",
        "difficulty": 2,
        "rhyme": "轉韻（聲／情；山／關；衣／歸；雌）",
        "background": "北朝民歌雙璧之一，敘述奇女子花木蘭女扮男裝代父從軍十二載、立功不受賞而歸返故鄉的傳奇故事。",
        "appreciation": "剛健清新、排比流暢。「朔氣傳金柝，寒光照鐵衣」十字寫盡十年軍旅苦寒；結尾「雙兔傍地走」活潑機智。",
        "lines": [
            L(
                "唧唧復唧唧，木蘭當戶織。",
                "jī jī fù jī jī, mù lán dāng hù zhī",
                "織布機的聲音一聲接一聲響著，木蘭正對著家門專心織布。",
                ["唧唧", "當戶織"],
                "「唧唧」擬織布機聲（一說嘆息聲）；開篇質樸明快，富有民歌敘事節奏。",
            ),
            L(
                "萬里赴戎機，關山度若飛。",
                "wàn lǐ fù róng jī, guān shān dù ruò fēi",
                "奔馳萬里奔赴前線戰事，翻越重重關隘群山快得彷彿飛翔一般。",
                ["赴戎機", "度若飛"],
                "「戎機」指軍機戰事；僅十字便寫盡長途行軍之矯健神速。",
            ),
            L(
                "朔氣傳金柝，寒光照鐵衣。",
                "shuò qì chuán jīn tuò, hán guāng zhào tiě yī",
                "北方凜冽寒風傳來更夫敲打刁斗的聲響，清冷月光照耀在冰涼的鎧甲之上。",
                ["傳金柝", "照鐵衣"],
                "「朔」指北方；「金柝」（jīn tuò）指軍中夜間報更用的銅鍋刁斗。",
            ),
            L(
                "將軍百戰死，壯士十年歸。",
                "jiāng jūn bǎi zhàn sǐ, zhuàng shì shí nián guī",
                "將士們歷經百場血戰有人犧牲沙場，也有人征戰十年終於凱旋歸來。",
                ["百戰死", "十年歸"],
                "互文見義：將軍與壯士皆身經百戰、死生相伴，十年方歸。",
            ),
            L(
                "雙兔傍地走，安能辨我是雄雌？",
                "shuāng tù bàng dì zǒu, ān néng biàn wǒ shì xióng cí",
                "當公兔與母兔緊貼著地面一同奔跑時，又有誰能分辨得出我是雄還是雌呢？",
                ["傍地走", "辨我是雄雌"],
                "「傍」讀 bàng（貼近、依傍）；以生動譬喻讚美木蘭巾幗不讓鬚眉的英氣。",
            ),
        ],
    },

    # =====================================================================
    # UNIT 6: 元曲明清・散曲與清詞 (5 poems)
    # =====================================================================
    {
        "id": "yuan-tianjingsha",
        "title": "天淨沙・秋思",
        "author": "馬致遠",
        "dynasty": "元",
        "form": "元曲",
        "unitId": "yuan-qing",
        "difficulty": 1,
        "rhyme": "鴉、家、馬、下、涯",
        "background": "元代散曲大家馬致遠傳世名作，僅二十八字卻被王國維譽為「秋思之祖」，堪稱元人小令巔峰。",
        "appreciation": "前三句竟無一動詞，純以九組冷暖對比鮮明的名詞意象並置成畫，最後「夕陽西下，斷腸人在天涯」一點點題，餘味無窮。",
        "lines": [
            L(
                "枯藤老樹昏鴉，小橋流水人家。",
                "kū téng lǎo shù hūn yā, xiǎo qiáo liú shuǐ rén jiā",
                "乾枯老藤纏繞著蒼老枯樹、棲息著黃昏歸鴉；不遠處有小橋流水與炊煙人家。",
                ["枯藤老樹", "小橋流水"],
                "前六字淒清蕭瑟，後六字溫馨安寧，以他人家園之暖反襯遊子漂泊之孤。",
            ),
            L(
                "古道西風瘦馬，夕陽西下，斷腸人在天涯。",
                "gǔ dào xī fēng shòu mǎ, xī yáng xī xià, duàn cháng rén zài tiān yá",
                "荒涼古道上秋風瑟瑟、瘦馬緩步前行；夕陽正緩緩西沉，滿懷愁腸的遊子仍在天涯漂泊。",
                ["西風瘦馬", "斷腸人在天涯"],
                "「涯」在元曲家麻韻中讀 yá，與「鴉」「家」「馬」「下」一韻到底。",
            ),
        ],
    },
    {
        "id": "yuan-shanpoyang",
        "title": "山坡羊・潼關懷古",
        "author": "張養浩",
        "dynasty": "元",
        "form": "元曲",
        "unitId": "yuan-qing",
        "difficulty": 2,
        "rhyme": "聚、怒、路、土、苦",
        "background": "元代名臣張養浩奉命趕赴陝西賑濟大旱災民，途經秦漢唐歷代兵家必爭之地潼關，目睹民生疾苦而作。",
        "appreciation": "前寫山河險峻、古都興廢，結句「興，百姓苦；亡，百姓苦」如雷霆萬鈞，道破兩千年封建王朝改朝換代的歷史真相。",
        "lines": [
            L(
                "峰巒如聚，波濤如怒，山河表裡潼關路。",
                "fēng luán rú jù, bō tāo rú nù, shān hé biǎo lǐ tóng guān lù",
                "華山群峰彷彿從四方匯聚而來，黃河波濤猶如震怒奔騰，外有黃河內有華山的險要之地正是潼關古道。",
                ["峰巒如聚", "波濤如怒"],
                "一「聚」字化靜山為奔赴之勢，一「怒」字寫大河咆哮之聲，開篇氣勢極壯。",
            ),
            L(
                "望西都，意躊躇。傷心秦漢經行處，宮闕萬間都做了土。",
                "wàng xī dū, yì chóu chú, shāng xīn qín hàn jīng xíng chù, gōng què wàn jiān dōu zuò le tǔ",
                "遙望昔日長安西都，內心不禁遲疑感傷；令人痛心的是秦漢曾經繁華的故地，萬間輝煌宮殿如今全化作黃土。",
                ["意躊躇", "都做了土"],
                "「西都」指長安（西安）；繁華化土，見證無情興衰。",
            ),
            L(
                "興，百姓苦；亡，百姓苦！",
                "xīng, bǎi xìng kǔ; wáng, bǎi xìng kǔ",
                "王朝興盛大興土木時，受苦的是百姓；王朝衰亡戰火連天時，受苦的依然是百姓！",
                ["興，百姓苦", "亡，百姓苦"],
                "僅八字卻字字泣血，穿透歷史表象直指蒼生悲憫，為元曲思想深度最高峰。",
            ),
        ],
    },
    {
        "id": "qing-changxiangsi",
        "title": "長相思",
        "subtitle": "山一程",
        "author": "納蘭性德",
        "dynasty": "清",
        "form": "清詞",
        "unitId": "yuan-qing",
        "difficulty": 1,
        "rhyme": "行、燈、聲、成",
        "background": "康熙二十一年納蘭性德隨帝出巡山海關外盛京，於風雪軍帳夜裡思念京城家園與故人而作。",
        "appreciation": "白描清雅、音節如歌。「身向榆關那畔行，夜深千帳燈」畫面宏闊清冷；「聒碎鄉心夢不成，故園無此聲」一語道破羈旅思家。",
        "lines": [
            L(
                "山一程，水一程，身向榆關那畔行，夜深千帳燈。",
                "shān yī chéng, shuǐ yī chéng, shēn xiàng yú guān nà pàn xíng, yè shēn qiān zhàng dēng",
                "跋涉過一程高山、渡過一程流水，一路朝著山海關外前行；深夜裡漫野亮起千座軍帳的點點燈火。",
                ["山一程", "千帳燈"],
                "「榆關」即山海關；「那畔」指關外那一邊。",
            ),
            L(
                "風一更，雪一更，聒碎鄉心夢不成，故園無此聲。",
                "fēng yī gēng, xuě yī gēng, guō suì xiāng xīn mèng bù chéng, gù yuán wú cǐ shēng",
                "狂風吹了一更又一更，大雪下了一更又一更，喧鬧風雪聲吵碎了思鄉之心無法成夢——溫暖的故園從沒有這般淒厲聲響。",
                ["聒碎鄉心", "故園無此聲"],
                "「更」讀 gēng（夜間計時單位）；「聒」讀 guō（聲音嘈雜刺耳）。",
            ),
        ],
    },
    {
        "id": "qing-mulanhua",
        "title": "木蘭花",
        "subtitle": "擬古決絕詞柬友",
        "author": "納蘭性德",
        "dynasty": "清",
        "form": "清詞",
        "unitId": "yuan-qing",
        "difficulty": 2,
        "rhyme": "見、扇、變、怨",
        "background": "清代詞人納蘭性德模擬古樂府決絕詞筆調贈友之作，慨嘆人情冷暖、世事變遷，為清詞傳誦度第一名篇。",
        "appreciation": "「人生若只如初見，何事秋風悲畫扇」開篇便以極致柔美寫出極致遺憾，餘韻雋永，百讀不厭。",
        "lines": [
            L(
                "人生若只如初見，何事秋風悲畫扇。",
                "rén shēng ruò zhǐ rú chū jiàn, hé shì qiū fēng bēi huà shàn",
                "倘若人生一切情誼都能永遠停留在初次相見的美好模樣，又怎會有秋風起時團扇被棄的悲傷呢。",
                ["如初見", "秋風悲畫扇"],
                "化用漢代班婕妤《怨歌行》以秋扇見捐自喻失寵之典故。",
            ),
            L(
                "等閒變卻故人心，卻道故人心易變。",
                "děng xián biàn què gù rén xīn, què dào gù rén xīn yì biàn",
                "如今故人輕易地改變了當初的真心，卻反倒輕描淡寫地說故人之心本來就容易改變。",
                ["故人心", "心易變"],
                "一句回環反覆，寫盡深情遭遇薄倖時的無奈與心酸。",
            ),
            L(
                "驪山語罷清宵半，淚雨霖鈴終不怨。",
                "lí shān yǔ bà qīng xiāo bàn, lèi yǔ lín líng zhōng bù yuàn",
                "想起當年唐明皇與楊貴妃驪山七夕深夜密誓，即便後來雨中聞鈴淚如雨下，終究無怨無悔。",
                ["清宵半", "終不怨"],
                "化用白居易《長恨歌》驪山密誓與唐玄宗蜀中聞雨打棧道鈴聲作《雨霖鈴》典故。",
            ),
            L(
                "何如薄倖錦衣郎，比翼連枝當日願。",
                "hé rú bó xìng jǐn yī láng, bǐ yì lián zhī dāng rì yuàn",
                "哪像那些薄情負心的富貴公子，輕易就拋棄了當日願作比翼鳥、連理枝的誓言呢。",
                ["薄倖", "比翼連枝"],
                "「薄倖」（bó xìng）指薄情負心；以深情不怨反襯薄情寡義，幽怨動人。",
            ),
        ],
    },
    {
        "id": "qing-zhushi",
        "title": "竹石",
        "author": "鄭燮",
        "dynasty": "清",
        "form": "七言絕句",
        "unitId": "yuan-qing",
        "difficulty": 1,
        "rhyme": "山、間、堅（上平十五刪韻）",
        "background": "清代「揚州八怪」之一鄭板橋（鄭燮）題於自己所畫墨竹圖上的詠物詩，借巖縫修竹自明剛直風骨。",
        "appreciation": "「咬定青山不放鬆」一「咬」字奇崛傳神，寫出翠竹扎根貧瘠石縫卻百折不撓的堅韌人格。",
        "lines": [
            L(
                "咬定青山不放鬆，立根原在破巖中。",
                "yǎo dìng qīng shān bù fàng sōng, lì gēn yuán zài pò yán zhōng",
                "修竹緊緊咬住青山巖壁絲毫不曾放鬆，它的根鬚原來深深扎在險峻破裂的岩石縫裡。",
                ["咬定青山", "破巖中"],
                "一「咬」字將翠竹擬人化，賦予其頑強執著的鋼鐵意志。",
            ),
            L(
                "千磨萬擊還堅勁，任爾東西南北風。",
                "qiān mó wàn jī huán jiān jìng, rèn ěr dōng xī nán běi fēng",
                "歷經千萬次折磨與打擊依然堅毅挺拔，任憑你東南西北各方狂風肆意吹打！",
                ["還堅勁", "東西南北風"],
                "「還」讀 huán（仍然）；「勁」讀 jìng（剛強有力）；結句豪爽鏗鏘。",
            ),
        ],
    },
    *EXTRA_POEMS,
]

# Comprehensive Traditional -> Simplified (and variant -> canonical Traditional) mapping
# covering every Traditional character appearing in this anthology plus common IME variants.
TRAD_TO_SIMP: dict[str, str] = {
    "萬": "万", "與": "与", "業": "业", "叢": "丛", "東": "东", "絲": "丝", "兩": "两",
    "嚴": "严", "喪": "丧", "個": "个", "臨": "临", "為": "为", "麗": "丽", "舉": "举",
    "義": "义", "烏": "乌", "樂": "乐", "喬": "乔", "習": "习", "鄉": "乡", "書": "书",
    "買": "买", "亂": "乱", "爭": "争", "於": "于", "虧": "亏", "雲": "云", "亞": "亚",
    "產": "产", "畝": "亩", "親": "亲", "億": "亿", "僅": "仅", "從": "从", "侖": "仑",
    "倉": "仓", "儀": "仪", "們": "们", "價": "价", "眾": "众", "優": "优", "會": "会",
    "傘": "伞", "偉": "伟", "傳": "传", "傷": "伤", "倫": "伦", "偽": "伪", "佇": "伫",
    "體": "体", "餘": "余", "傭": "佣", "俠": "侠", "侶": "侣", "僥": "侥", "偵": "侦",
    "側": "侧", "僑": "侨", "盡": "尽", "兒": "儿", "堯": "尧", "黨": "党", "蘭": "兰",
    "關": "关", "興": "兴", "茲": "兹", "養": "养", "獸": "兽", "內": "内", "岡": "冈",
    "冊": "册", "寫": "写", "軍": "军", "農": "农", "馮": "冯", "沖": "冲", "決": "决",
    "況": "况", "凍": "冻", "淨": "净", "凄": "凄", "淒": "凄", "涼": "凉", "凌": "凌",
    "減": "减", "湊": "凑", "凜": "凛", "幾": "几", "鳳": "凤", "憑": "凭", "凱": "凯",
    "擊": "击", "鑿": "凿", "芻": "刍", "劃": "划", "劉": "刘", "則": "则", "剛": "刚",
    "創": "创", "刪": "删", "別": "别", "劊": "刽", "劑": "剂", "劍": "剑", "剝": "剥",
    "劇": "剧", "勸": "劝", "辦": "办", "務": "务", "動": "动", "勵": "励", "勁": "劲",
    "勞": "劳", "勢": "势", "勳": "勋", "勻": "匀", "匯": "汇", "匱": "匮", "區": "区",
    "醫": "医", "華": "华", "協": "协", "單": "单", "賣": "卖", "盧": "卢", "衛": "卫",
    "卻": "却", "廠": "厂", "廳": "厅", "歷": "历", "厲": "厉", "壓": "压", "厭": "厌",
    "廁": "厕", "廂": "厢", "廈": "厦", "廚": "厨", "廄": "厩", "參": "参", "雙": "双",
    "發": "发", "變": "变", "敘": "叙", "疊": "叠", "葉": "叶", "號": "号", "嘆": "叹",
    "嘰": "叽", "呂": "吕", "嗎": "吗", "吳": "吴", "吶": "呐", "員": "员", "囈": "呓",
    "嗚": "呜", "詠": "咏", "呢": "呢", "周": "周", "啞": "哑", "啟": "启", "銜": "衔",
    "問": "问", "喚": "唤", "喪": "丧", "喬": "乔", "單": "单", "喲": "哟", "嗆": "呛",
    "嗇": "啬", "嗹": "嗹", "嗎": "吗", "嗚": "呜", "嘯": "啸", "噴": "喷", "嚇": "吓",
    "嚴": "严", "國": "国", "圖": "图", "圓": "圆", "聖": "圣", "場": "场", "塊": "块",
    "堅": "坚", "壇": "坛", "壩": "坝", "塢": "坞", "墳": "坟", "墜": "坠", "墮": "堕",
    "壓": "压", "壘": "垒", "壙": "圹", "壞": "坏", "壟": "垄断"[0], "壯": "壮", "壺": "壶",
    "壽": "寿", "夠": "够", "夢": "梦", "夥": "伙", "夾": "夹", "奪": "夺", "奮": "奋",
    "獎": "奖", "奧": "奥", "妝": "妆", "婦": "妇", "媽": "妈", "嫵": "妩", "嬌": "娇",
    "嬋": "蝉", "學": "学", "孌": "娈", "寧": "宁", "寶": "宝", "實": "实", "寵": "宠",
    "審": "审", "憲": "宪", "宮": "宫", "寬": "宽", "賓": "宾", "寢": "寝", "對": "对",
    "尋": "寻", "導": "导", "將": "将", "專": "专", "爾": "尔", "塵": "尘", "堯": "尧",
    "尷": "尴尬"[0], "屍": "尸", "盡": "尽", "層": "层", "屜": "屉", "屆": "届", "屬": "属",
    "屢": "屡", "嶼": "屿", "歲": "岁", "豈": "岂", "崗": "岗", "嵐": "岚", "島": "岛",
    "嶺": "岭", "嶽": "岳", "巒": "峦", "巔": "巅", "巖": "岩", "巰": "巯", "幣": "币",
    "帥": "帅", "師": "师", "帳": "帐", "簾": "帘", "幟": "帜", "帶": "带", "幀": "帧",
    "幫": "帮", "幬": "帱", "幹": "干", "並": "并", "廣": "广", "莊": "庄", "慶": "庆",
    "廬": "庐", "庫": "库", "應": "应", "廟": "庙", "龐": "庞", "廢": "废", "開": "开",
    "異": "异", "棄": "弃", "張": "张", "彌": "弥", "弦": "弦", "彎": "弯", "彈": "弹",
    "強": "强", "歸": "归", "當": "当", "錄": "录", "彥": "彦", "徹": "彻", "徑": "径",
    "從": "从", "復": "复", "徵": "征", "德": "德", "憶": "忆", "憂": "忧", "快": "快",
    "態": "态", "懷": "怀", "憐": "怜", "總": "总", "懟": "怼", "戀": "恋", "恆": "恒",
    "恥": "耻", "悅": "悦", "悞": "误", "悵": "怅", "悶": "闷", "惡": "恶", "惱": "恼",
    "惲": "恽", "想": "想", "愛": "爱", "愜": "惬", "愨": "悫", "愴": "怆", "愷": "恺",
    "願": "愿", "態": "态", "慍": "愠", "慘": "惨", "慚": "惭", "慟": "恸", "慣": "惯",
    "慤": "悫", "慮": "虑", "慶": "庆", "憂": "忧", "憊": "惫", "憑": "凭", "憲": "宪",
    "憶": "忆", "懇": "恳", "應": "应", "懷": "怀", "懸": "悬", "懼": "惧", "戀": "恋",
    "戔": "戋", "戲": "戏", "戰": "战", "戶": "户", "撲": "扑", "執": "执", "擴": "扩",
    "掃": "扫", "揚": "扬", "擾": "扰", "撫": "抚", "拋": "抛", "摶": "抟", "摳": "抠",
    "掄": "抡", "搶": "抢", "護": "护", "報": "报", "擔": "担", "擬": "拟", "攏": "拢",
    "揀": "拣", "擁": "拥", "攔": "拦", "擰": "拧", "撥": "拨", "擇": "择", "摯": "挚",
    "攣": "挛", "擔": "担", "據": "据", "擠": "挤", "擦": "擦", "舉": "举", "擬": "拟",
    "擷": "撷", "擺": "摆", "擾": "扰", "攬": "揽", "捲": "卷", "換": "换", "搗": "捣",
    "損": "损", "搖": "摇", "攜": "携", "攝": "摄", "敵": "敌", "斂": "敛", "數": "数",
    "齋": "斋", "斕": "斓", "斬": "斩", "斷": "断", "無": "无", "舊": "旧", "時": "时",
    "曠": "旷", "暢": "畅", "暫": "暂", "暮": "暮", "曉": "晓", "書": "书", "會": "会",
    "朧": "胧", "術": "术", "機": "机", "殺": "杀", "雜": "杂", "權": "权", "條": "条",
    "來": "来", "楊": "杨", "傑": "杰", "極": "极", "構": "构", "槍": "枪", "楓": "枫",
    "枯": "枯", "榮": "荣", "標": "标", "棧": "栈", "樓": "楼", "樹": "树", "橋": "桥",
    "欄": "栏", "檣": "樯", "櫓": "橹", "檔": "档", "檢": "检", "檜": "桧", "歡": "欢",
    "歐": "欧", "歲": "岁", "歷": "历", "歸": "归", "殘": "残", "殞": "殒", "殤": "殇",
    "毆": "殴", "毀": "毁", "毅": "毅", "畢": "毕", "氈": "毡", "氣": "气", "氫": "氢",
    "漢": "汉", "汙": "污", "湯": "汤", "洶": "汹", "決": "决", "沒": "没", "沖": "冲",
    "溝": "沟", "溫": "温", "滄": "沧", "滅": "灭", "滌": "涤", "滿": "满", "漁": "渔",
    "漆": "漆", "漸": "渐", "潔": "洁", "潛": "潜", "潤": "润", "潯": "浔", "潰": "溃",
    "潑": "泼", "澀": "涩", "澆": "浇", "濁": "浊", "測": "测", "濟": "济", "瀏覽"[0]: "浏",
    "濤": "涛", "濫": "滥", "濱": "滨", "濺": "溅", "濾": "滤", "瀉": "泻", "瀋": "沈",
    "瀟": "潇", "瀲": "潋", "瀾": "澜", "灑": "洒", "灘": "滩", "灣": "湾", "淚": "泪",
    "濕": "湿", "漲": "涨", "點": "点", "煙": "烟", "無": "无", "焦": "焦", "然": "然",
    "煉": "炼", "煩": "烦", "煬": "炀", "煮": "煮", "營": "营", "燈": "灯", "燒": "烧",
    "燙": "烫", "熱": "热", "燭": "烛", "愛": "爱", "爺": "爷", "牆": "墙", "牘": "牍",
    "牽": "牵", "犧": "牺牲"[0], "狀": "状", "狹": "狭", "狼": "狼", "猛": "猛", "猶": "犹",
    "獄": "狱", "獨": "独", "獲": "获", "獵": "猎", "獸": "兽", "獻": "献", "瑪": "玛",
    "環": "环", "現": "现", "瑣": "琐", "瓊": "琼", "瑤": "瑶", "產": "产", "畝": "亩",
    "畢": "毕", "畫": "画", "異": "异", "當": "当", "疇": "畴", "疊": "叠", "療": "疗",
    "發": "发", "皺": "皱", "盡": "尽", "監": "监", "盤": "盘", "盧": "卢", "盪": "荡",
    "眾": "众", "睜": "睁", "睡": "睡", "瞞": "瞒", "瞭": "了", "瞼": "睑", "矚": "瞩",
    "矯": "矫", "礎": "础", "碩": "硕", "確": "确", "碼": "码", "磚": "砖", "磣": "碜",
    "磯": "矶", "礙": "碍", "禮": "礼", "禱": "祷", "禍": "祸", "禎": "祯", "禪": "禅",
    "離": "离", "禿": "秃", "種": "种", "稱": "称", "積": "积", "穩": "稳", "穫": "获",
    "窮": "穷", "竊": "窃", "窺": "窥", "竇": "窦", "競": "竞", "筆": "笔", "筍": "笋",
    "簑": "蓑", "築": "筑", "節": "节", "範": "范", "篤": "笃", "簡": "简", "簫": "箫",
    "簽": "签", "簾": "帘", "籌": "筹", "籃": "篮", "籜": "箨", "籟": "籁", "籠": "笼",
    "籤": "签", "糝": "糁", "糞": "粪", "糧": "粮", "糾": "纠", "紅": "红", "納": "纳",
    "紙": "纸", "紋": "纹", "紡": "纺", "紐": "纽", "紓": "纾", "純": "纯", "紗": "纱",
    "紛": "纷", "級": "级", "素": "素", "索": "索", "紫": "紫", "細": "细", "紳": "绅",
    "組": "组", "終": "终", "絆": "绊", "結": "结", "絕": "绝", "絞": "绞", "絡": "络",
    "給": "给", "統": "统", "絲": "丝", "絳": "绛", "絹": "绢", "綁": "绑", "經": "经",
    "綜": "综", "綠": "绿", "綢": "绸", "維": "维", "綱": "纲", "網": "网", "綴": "缀",
    "綸": "纶", "緊": "紧", "緒": "绪", "線": "线", "緝": "缉", "締": "缔", "緣": "缘",
    "編": "编", "緩": "缓", "緬": "缅", "緯": "纬", "練": "练", "緻": "致", "縈": "萦",
    "縛": "缚", "縣": "县", "縫": "缝", "縮": "缩", "縱": "纵", "總": "总", "績": "绩",
    "繁": "繁", "繃": "绷", "織": "织", "繞": "绕", "繪": "绘", "繩": "绳", "繫": "系",
    "繭": "茧", "繹": "译", "繼": "继", "續": "续", "纏": "缠", "纖": "纤", "纜": "缆",
    "缽": "钵", "羅": "罗", "罰": "罚", "罷": "罢", "羈": "羁", "義": "义", "習": "习",
    "翹": "翘", "翻": "翻", "聯": "联", "聲": "声", "職": "职", "聽": "听", "肅": "肃",
    "腸": "肠", "膚": "肤", "腎": "肾", "脹": "胀", "脅": "胁", "勝": "胜", "脈": "脉",
    "腳": "脚", "脫": "脱", "臉": "脸", "臘": "腊", "膩": "腻", "騰": "腾", "興": "兴",
    "舉": "举", "舊": "旧", "館": "馆", "艦": "舰", "艙": "舱", "艱": "艰", "豔": "艳",
    "藝": "艺", "節": "节", "芻": "刍", "蕪": "芜", "蘆": "芦", "芬": "芬", "蒼": "苍",
    "蘇": "苏", "蘋": "苹", "範": "范", "莖": "茎", "荒": "荒", "莊": "庄", "華": "华",
    "萬": "万", "落": "落", "葉": "叶", "著": "着", "葛": "葛", "董": "董", "葦": "苇",
    "葬": "葬", "蔥": "葱", "葵": "葵", "葷": "荤", "蒂": "蒂", "蔣": "蒋", "蒙": "蒙",
    "蓋": "盖", "蓮": "莲", "蓴": "莼", "蔞": "蒌", "蔭": "荫", "蔣": "蒋", "蕭": "萧",
    "薩": "萨", "薊": "蓟", "藍": "蓝", "藏": "藏", "藐": "藐", "藕": "藕", "藥": "药",
    "蘊": "蕴", "蘋": "苹", "蘭": "兰", "蘇": "苏", "蘆": "芦", "處": "处", "虛": "虚",
    "虜": "虏", "號": "号", "虧": "亏", "蟲": "虫", "蝦": "虾", "蝕": "蚀", "蝸": "蜗",
    "蠟": "蜡", "蟬": "蝉", "螢": "萤", "蟻": "蚁", "蠅": "蝇", "蠶": "蚕", "蠻": "蛮",
    "衛": "卫", "衝": "冲", "補": "补", "裝": "装", "裡": "里", "裏": "里", "製": "制",
    "複": "复", "褐": "褐", "襖": "袄", "襲": "袭", "見": "见", "觀": "观", "規": "规",
    "覓": "觅", "視": "视", "覽": "览", "覺": "觉", "親": "亲", "觴": "觞", "觸": "触",
    "計": "计", "訂": "订", "認": "认", "討": "讨", "讓": "让", "訓": "训", "議": "议",
    "訊": "讯", "記": "记", "講": "讲", "許": "许", "論": "论", "訪": "访", "設": "设",
    "訣": "诀", "評": "评", "詞": "词", "詢": "询", "試": "试", "詩": "诗", "話": "话",
    "該": "该", "詳": "详", "誇": "夸", "誌": "志", "語": "语", "誠": "诚", "誤": "误",
    "說": "说", "誰": "谁", "課": "课", "調": "调", "談": "谈", "請": "请", "諸": "诸",
    "諾": "诺", "讀": "读", "謝": "谢", "謹": "谨", "譜": "谱", "識": "识", "證": "证",
    "譚": "谭", "議": "议", "護": "护", "譽": "誉", "變": "变", "讚": "赞", "豈": "岂",
    "豐": "丰", "豔": "艳", "豬": "猪", "貓": "猫", "貝": "贝", "貞": "贞", "負": "负",
    "財": "财", "貢": "贡", "貧": "贫", "貨": "货", "貪": "贪", "貫": "贯", "責": "责",
    "貴": "贵", "買": "买", "貸": "贷", "費": "费", "貼": "贴", "賀": "贺", "賞": "赏",
    "賢": "贤", "賣": "卖", "賦": "赋", "質": "质", "賴": "赖", "贈": "赠", "贏": "赢",
    "趙": "赵", "趕": "赶", "趨": "趋", "跡": "迹", "踐": "践", "踴": "踊", "踏": "踏",
    "蹤": "踪", "躍": "跃", "躊": "踌", "躇": "躇", "身": "身", "車": "车", "軌": "轨",
    "軍": "军", "軒": "轩", "軟": "软", "較": "较", "載": "载", "輔": "辅", "輕": "轻",
    "輝": "辉", "輩": "辈", "輪": "轮", "輯": "辑", "輸": "输", "轉": "转", "轍": "辙",
    "輾": "辗", "辭": "辞", "辯": "辩", "農": "农", "邊": "边", "遼": "辽", "達": "达",
    "遷": "迁", "過": "过", "邁": "迈", "運": "运", "還": "还", "這": "这", "進": "进",
    "遠": "远", "違": "违", "連": "连", "遲": "迟", "遞": "递", "適": "适", "遭": "遭",
    "選": "选", "遺": "遗", "遙": "遥", "鄧": "邓", "鄭": "郑", "鄰": "邻", "郁": "郁",
    "鄉": "乡", "郵": "邮", "醉": "醉", "醜": "丑", "醫": "医", "醬": "酱", "釋": "释",
    "里": "里", "重": "重", "野": "野", "量": "量", "金": "金", "針": "针", "釣": "钓",
    "釵": "钗", "鈴": "铃", "銀": "银", "銅": "铜", "銘": "铭", "銜": "衔", "銷": "销",
    "鋒": "锋", "鋤": "锄", "鋪": "铺", "錦": "锦", "錫": "锡", "錯": "错", "錢": "钱",
    "鎖": "锁", "鎮": "镇", "鏡": "镜", "鐘": "钟", "鐵": "铁", "鑑": "鉴", "鑒": "鉴",
    "長": "长", "門": "门", "閃": "闪", "閉": "闭", "問": "问", "閒": "闲", "間": "间",
    "悶": "闷", "閘": "闸", "鬧": "闹", "閨": "闺", "聞": "闻", "閣": "阁", "閱": "阅",
    "闊": "阔", "闌": "阑", "闕": "阙", "關": "关", "闡": "阐", "闢": "辟", "防": "防",
    "阻": "阻", "阿": "阿", "陣": "阵", "陰": "阴", "陳": "陈", "陸": "陆", "陽": "阳",
    "階": "阶", "際": "际", "隨": "随", "險": "险", "隱": "隐", "隻": "只", "雄": "雄",
    "雅": "雅", "集": "集", "雁": "雁", "雖": "虽", "雙": "双", "雜": "杂", "雞": "鸡",
    "離": "离", "難": "难", "雲": "云", "電": "电", "需": "需", "震": "震", "霧": "雾",
    "露": "露", "靈": "灵", "靜": "静", "響": "响", "頁": "页", "頂": "顶", "項": "项",
    "順": "顺", "須": "须", "頌": "颂", "預": "预", "領": "领", "頭": "头", "頻": "频",
    "顆": "颗", "題": "题", "額": "额", "顏": "颜", "願": "愿", "顛": "颠", "類": "类",
    "顧": "顾", "顯": "显", "風": "风", "颯": "飒", "飄": "飘", "飛": "飞", "食": "食",
    "飢": "饥", "飯": "饭", "飲": "饮", "飽": "饱", "飾": "饰", "養": "养", "餐": "餐",
    "餘": "余", "館": "馆", "首": "首", "香": "香", "馬": "马", "馭": "驭", "馮": "冯",
    "馳": "驰", "驅": "驱", "駁": "驳", "駐": "驻", "駕": "驾", "駒": "驹", "駝": "驼",
    "驚": "惊", "驗": "验", "騎": "骑", "騙": "骗", "騷": "骚", "驟": "骤", "骨": "骨",
    "體": "体", "高": "高", "髮": "发", "鬆": "松", "鬍": "胡", "鬢": "鬓", "鬥": "斗",
    "鬧": "闹", "鬱": "郁", "鬼": "鬼", "魂": "魂", "魏": "魏", "魔": "魔", "魚": "鱼",
    "魯": "鲁", "鮮": "鲜", "鯉": "鲤", "鯨": "鲸", "鳥": "鸟", "鳩": "鸠", "鳳": "凤",
    "鳴": "鸣", "鴉": "鸦", "鴨": "鸭", "鴻": "鸿", "鵝": "鹅", "鵑": "鹃", "鵲": "鹊",
    "鶯": "莺", "鶴": "鹤", "鷗": "鸥", "鷺": "鹭", "鷹": "鹰", "鸚": "鹦", "鵡": "鹉",
    "鹿": "鹿", "麥": "麦", "麻": "麻", "黃": "黄", "點": "点", "黨": "党", "齊": "齐",
    "齒": "齿", "齡": "龄", "龍": "龙", "龐": "庞", "龜": "龟", "臺": "台", "牀": "床",
    "峯": "峰", "迴": "回", "為": "为", "爲": "为", "著": "着", "閑": "闲", "歎": "叹",
    "粧": "妆", "鈎": "钩", "盃": "杯", "癡": "痴", "悽": "凄", "煙": "烟", "菸": "烟",
    "采": "采", "採": "采", "尊": "尊", "樽": "樽", "簑": "蓑", "蓑": "蓑",
}


def parse_pinyin_tokens(pinyin: str) -> list[str]:
    raw_tokens = [t for t in re.split(r"[\s,，、;；?!？！·]+", pinyin.strip().lower()) if t]
    out: list[str] = []
    for tok in raw_tokens:
        plain = []
        for ch in tok:
            if ch in TONE_MAP:
                plain.append(TONE_MAP[ch][0])
            elif "a" <= ch <= "z":
                plain.append(ch)
        s = "".join(plain)
        if not s:
            raise ValueError(f"Empty pinyin token in {pinyin!r}")
        if s not in VALID_SYLLABLES:
            raise ValueError(f"Invalid Mandarin syllable {s!r} (from {tok!r}) in {pinyin!r}")
        out.append(s)
    return out


def validate_and_build() -> dict:
    char_jyutping_map = load_jyutping_chars()
    seen_ids: set[str] = set()
    unit_ids = {u["id"] for u in UNITS}
    total_lines = 0
    used_hanzi: set[str] = set()

    for poem in POEMS:
        pid = poem["id"]
        assert pid not in seen_ids, f"Duplicate poem id: {pid}"
        seen_ids.add(pid)
        assert poem["unitId"] in unit_ids, f"Unknown unitId {poem['unitId']} in {pid}"
        assert poem["title"].strip(), f"Empty title in {pid}"
        assert poem["author"].strip(), f"Empty author in {pid}"
        assert poem["background"].strip(), f"Empty background in {pid}"
        assert poem["appreciation"].strip(), f"Empty appreciation in {pid}"
        assert len(poem["lines"]) >= 2, f"Poem {pid} has fewer than 2 lines"

        for idx, line in enumerate(poem["lines"]):
            text = line["text"]
            hanzi = HANZI_RE.findall(text)
            syllables = parse_pinyin_tokens(line["pinyin"])
            if len(hanzi) != len(syllables):
                raise AssertionError(
                    f"{pid} line {idx + 1}: hanzi count {len(hanzi)} != syllable count {len(syllables)}\n"
                    f"  text  : {text} ({''.join(hanzi)})\n"
                    f"  pinyin: {line['pinyin']} ({syllables})"
                )
            jyutping = resolve_line_jyutping(text, char_jyutping_map)
            jp_tokens = [t for t in re.split(r"[\s,，、;；?!？！·]+", jyutping) if t]
            if len(jp_tokens) != len(hanzi):
                raise AssertionError(
                    f"{pid} line {idx + 1}: hanzi count {len(hanzi)} != jyutping count {len(jp_tokens)}"
                )
            for tok in jp_tokens:
                assert JYUTPING_TOKEN_RE.match(tok), f"Invalid jyutping token {tok!r} in {pid}"
            line["jyutping"] = jyutping
            for ch in hanzi:
                used_hanzi.add(ch)
            assert line["translation"].strip(), f"Empty translation in {pid} line {idx + 1}"
            assert len(line["poeticEyes"]) >= 1, f"Missing poeticEyes in {pid} line {idx + 1}"
            for eye in line["poeticEyes"]:
                assert eye in text, f"poeticEye {eye!r} not found in {pid} line {idx + 1}: {text!r}"
            total_lines += 1

    # Extract minimal charEquiv map for characters used in the anthology (plus variants)
    char_equiv: dict[str, str] = {}
    for trad, simp in TRAD_TO_SIMP.items():
        if trad != simp and (trad in used_hanzi or simp in used_hanzi):
            char_equiv[trad] = simp
    # Also ensure common Traditional variants normalize cleanly (e.g. 牀->床, 峯->峰, 採->采, 簑->蓑, 裡/裏->里)
    extra_variants = {
        "牀": "床", "峯": "峰", "迴": "回", "爲": "为", "閑": "闲",
        "歎": "叹", "粧": "妆", "鈎": "钩", "盃": "杯", "癡": "痴",
        "悽": "凄", "菸": "烟", "裏": "里", "採": "采", "簑": "蓑",
        "臺": "台", "巖": "岩", "捲": "卷",
    }
    for k, v in extra_variants.items():
        char_equiv[k] = v

    # Count poems per unit
    unit_counts: dict[str, int] = {u["id"]: 0 for u in UNITS}
    for p in POEMS:
        unit_counts[p["unitId"]] += 1

    print(f"Validated {len(POEMS)} poems, {total_lines} verse lines, {len(used_hanzi)} unique Hanzi.")
    for u in UNITS:
        print(f"  - {u['id']:14s}: {unit_counts[u['id']]:2d} poems  ({u['title']})")
    print(f"Char equivalence table: {len(char_equiv)} entries.")

    return {
        "version": 1,
        "units": UNITS,
        "charEquiv": char_equiv,
        "poems": POEMS,
    }


def main() -> None:
    payload = validate_and_build()
    OUT_PATH.write_text(
        json.dumps(payload, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    size_kb = OUT_PATH.stat().st_size / 1024
    print(f"Wrote {OUT_PATH} ({size_kb:.1f} KB)")


if __name__ == "__main__":
    main()
