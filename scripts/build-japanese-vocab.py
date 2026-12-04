#!/usr/bin/env python3
"""Regenerate src/data/japanese-vocab.json from the source JLPT workbook.

Usage:
    python3 scripts/build-japanese-vocab.py <path-to-xlsx>

The workbook is not committed (it is a 3.6 MB third-party derivative), so pass
its path explicitly. Requires `openpyxl`.

Output format (columnar, to keep the JSON small):

    {
      "units": [{ "id", "title", "subtitle", "from", "count" }],
      "keys":  ["w","k","r","m","p","e","t","a"],
      "items": [[headword, kana, romaji, gloss, pos, example, translation, alt], ...]
    }

The romaji column is derived deterministically from the kana reading — see
`kana_to_romaji` below. It is the *typing target*; the kana remains the
authoritative reading.
"""
import json
import os
import re
import sys

import openpyxl

# ---------------------------------------------------------------- kana tables
BASE = {
    'あ': 'a', 'い': 'i', 'う': 'u', 'え': 'e', 'お': 'o',
    'か': 'ka', 'き': 'ki', 'く': 'ku', 'け': 'ke', 'こ': 'ko',
    'さ': 'sa', 'し': 'shi', 'す': 'su', 'せ': 'se', 'そ': 'so',
    'た': 'ta', 'ち': 'chi', 'つ': 'tsu', 'て': 'te', 'と': 'to',
    'な': 'na', 'に': 'ni', 'ぬ': 'nu', 'ね': 'ne', 'の': 'no',
    'は': 'ha', 'ひ': 'hi', 'ふ': 'fu', 'へ': 'he', 'ほ': 'ho',
    'ま': 'ma', 'み': 'mi', 'む': 'mu', 'め': 'me', 'も': 'mo',
    'や': 'ya', 'ゆ': 'yu', 'よ': 'yo',
    'ら': 'ra', 'り': 'ri', 'る': 'ru', 'れ': 're', 'ろ': 'ro',
    'わ': 'wa', 'ゐ': 'i', 'ゑ': 'e', 'を': 'wo', 'ん': 'n',
    'が': 'ga', 'ぎ': 'gi', 'ぐ': 'gu', 'げ': 'ge', 'ご': 'go',
    'ざ': 'za', 'じ': 'ji', 'ず': 'zu', 'ぜ': 'ze', 'ぞ': 'zo',
    'だ': 'da', 'ぢ': 'ji', 'づ': 'zu', 'で': 'de', 'ど': 'do',
    'ば': 'ba', 'び': 'bi', 'ぶ': 'bu', 'べ': 'be', 'ぼ': 'bo',
    'ぱ': 'pa', 'ぴ': 'pi', 'ぷ': 'pu', 'ぺ': 'pe', 'ぽ': 'po',
    'ぁ': 'a', 'ぃ': 'i', 'ぅ': 'u', 'ぇ': 'e', 'ぉ': 'o',
    'ゔ': 'vu', 'ゎ': 'wa',
}
# youon: base char + small ya/yu/yo
YOUON_BASE = {
    'き': 'ky', 'ぎ': 'gy', 'し': 'sh', 'じ': 'j', 'ち': 'ch',
    'に': 'ny', 'ひ': 'hy', 'び': 'by', 'ぴ': 'py', 'み': 'my',
    'り': 'ry', 'て': 't', 'で': 'd', 'ふ': 'f', 'ゔ': 'v',
    'す': 's', 'ず': 'z',
}
SMALL_Y = {'ゃ': 'a', 'ゅ': 'u', 'ょ': 'o'}
# Kana vowels (NOT romaji letters) — ん takes nn before these.
KANA_VOWELS = set('あいうえおぁぃぅぇぉ')
KANA_Y = set('やゆよゃゅょ')
# Romaji vowel letters — long-vowel mark repeats the previous one.
ROMAJI_VOWELS = set('aiueo')


def kata_to_hira(s: str) -> str:
    out = []
    for ch in s:
        cp = ord(ch)
        if 0x30A1 <= cp <= 0x30F6:
            out.append(chr(cp - 0x60))
        else:
            out.append(ch)
    return ''.join(out)


def kana_to_romaji(kana: str) -> str:
    """Deterministic Hepburn-ish romaji for a kana string (typing target)."""
    s = kata_to_hira(kana.strip())
    out = []
    i = 0
    n = len(s)
    while i < n:
        ch = s[i]
        nxt = s[i + 1] if i + 1 < n else ''

        # っ — geminate the following consonant
        if ch == 'っ':
            rest = s[i + 1:]
            if not rest:
                out.append('xtu')
                i += 1
                continue
            r = kana_to_romaji(rest)
            if r.startswith('ch'):
                out.append('t')
            elif r:
                out.append(r[0])
            i += 1
            continue

        # ー — long vowel: repeat previous vowel
        if ch == 'ー':
            prev = ''.join(out)
            if prev and prev[-1] in ROMAJI_VOWELS:
                out.append(prev[-1])
            i += 1
            continue

        # ん — n before consonant/end; before や/ゆ/よ keep a single n so the
        # shared romaji engine can accept konya / konnya / kon'ya alike.
        if ch == 'ん':
            if nxt and nxt in KANA_Y:
                out.append('n')
            elif nxt and nxt in KANA_VOWELS:
                out.append('nn')
            else:
                out.append('n')
            i += 1
            continue

        # youon: base + small ya/yu/yo
        if nxt in SMALL_Y and ch in YOUON_BASE:
            out.append(YOUON_BASE[ch] + SMALL_Y[nxt])
            i += 2
            continue

        if ch in BASE:
            out.append(BASE[ch])
            i += 1
            continue

        # unknown (kanji / punctuation inside kana field) — skip
        i += 1
    return ''.join(out)


UNIT_ORDER = ['N5', 'N4', 'N3', 'N2', 'N1', '补充（未分级）']
UNIT_ID = {
    'N5': 'n5', 'N4': 'n4', 'N3': 'n3', 'N2': 'n2', 'N1': 'n1',
    '补充（未分级）': 'extra',
}
UNIT_META = {
    'n5': ('JLPT N5', '入門 674 詞 · 日常最基本詞彙'),
    'n4': ('JLPT N4', '初級 630 詞 · 生活場景擴充'),
    'n3': ('JLPT N3', '中級 1,659 詞 · 抽象表達與複合詞'),
    'n2': ('JLPT N2', '中高級 1,778 詞 · 書面語與新聞詞彙'),
    'n1': ('JLPT N1', '高級 3,070 詞 · 慣用與低頻書面詞'),
    'extra': ('補充（未分級）', '2,500 詞 JMdict 常用詞 · 非官方分級'),
}

KEYS = ['w', 'k', 'r', 'm', 'p', 'e', 't', 'a']


def main() -> None:
    if len(sys.argv) < 2:
        sys.exit('usage: build-japanese-vocab.py <xlsx>')
    src = sys.argv[1]
    here = os.path.dirname(os.path.abspath(__file__))
    out = os.path.join(here, '..', 'src', 'data', 'japanese-vocab.json')

    wb = openpyxl.load_workbook(src, read_only=True, data_only=True)
    ws = wb['总词表']
    rows = [r for idx, r in enumerate(ws.iter_rows(values_only=True)) if idx > 0 and r[2]]

    buckets = {u: [] for u in UNIT_ORDER}
    for r in rows:
        lv = str(r[1])
        buckets[lv if lv in buckets else '补充（未分级）'].append(r)

    items = []
    units = []
    cursor = 0
    for lv in UNIT_ORDER:
        group = buckets[lv]
        uid = UNIT_ID[lv]
        title, subtitle = UNIT_META[uid]
        start = cursor
        for r in group:
            form = str(r[2]).strip()
            kana = str(r[3]).strip()
            alt = str(r[12]).strip() if r[12] else ''
            items.append([
                form,
                kana,
                kana_to_romaji(kana),
                str(r[4]).strip() if r[4] else '',
                str(r[5]).strip() if r[5] else '',
                str(r[6]).strip() if r[6] else '',
                str(r[7]).strip() if r[7] else '',
                alt if alt and alt != form else '',
            ])
            cursor += 1
        units.append({
            'id': uid, 'title': title, 'subtitle': subtitle,
            'from': start, 'count': len(group),
        })

    with open(out, 'w', encoding='utf-8') as f:
        json.dump({'units': units, 'keys': KEYS, 'items': items}, f,
                  ensure_ascii=False, separators=(',', ':'))

    print(f'wrote {out}: {len(items)} items, {len(units)} units, {os.path.getsize(out)} bytes')
    empty = sum(1 for it in items if not it[2])
    print('empty romaji:', empty)
    assert empty == 0, 'every kana reading must produce a romaji target'


if __name__ == '__main__':
    main()
