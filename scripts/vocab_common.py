#!/usr/bin/env python3
"""Shared utilities for Lexicon Press vocabulary expansion build scripts.

Zero third-party dependencies (Python 3 stdlib only):
  - OpenCC s2tw max-match converter + Taiwan terminology fixes
  - Cached HTTP fetcher into .cache/vocab-sources/
  - Strict append-only prefix-lock verifier (guarantees 0..N-1 zero breakage)
  - Compact columnar JSON writer
"""
import json
import os
import urllib.request
from typing import Any, Callable, Dict, Iterable, List, Sequence, Tuple

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE_DIR = os.path.join(REPO_ROOT, ".cache", "vocab-sources")
DEFAULT_OPENCC_DIR = "/home/ubuntu/lingua/data/opencc"

TW_PHRASE_FIXES: List[Tuple[str, str]] = [
    ("信息", "資訊"),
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
    ("借口", "藉口"),
]


class OpenCCConverter:
    """Pure-Python max-match OpenCC s2tw converter (zero external deps)."""

    def __init__(self, opencc_dir: str = DEFAULT_OPENCC_DIR) -> None:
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
        self.chars["里"] = "裡"
        self.chars["台"] = "台"

    @staticmethod
    def _load_table(path: str, target: Dict[str, str]) -> None:
        if not os.path.exists(path):
            return
        with open(path, "r", encoding="utf-8") as fh:
            for line in fh:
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
            return text
        out: List[str] = []
        n = len(text)
        i = 0
        while i < n:
            matched = False
            max_l = min(self.max_phrase_len, n - i)
            for l in range(max_l, 1, -1):
                sub = text[i : i + l]
                if sub in self.phrases:
                    out.append(self.phrases[sub])
                    i += l
                    matched = True
                    break
            if not matched:
                ch = text[i]
                out.append(self.chars.get(ch, ch))
                i += 1
        res = "".join(out)
        if self.tw_variants:
            res = "".join(self.tw_variants.get(ch, ch) for ch in res)
        for src, dst in TW_PHRASE_FIXES:
            if src in res:
                res = res.replace(src, dst)
        return res


def fetch_cached(url: str, filename: str, timeout: int = 120) -> str:
    """Download a file into .cache/vocab-sources/ if not already present."""
    os.makedirs(CACHE_DIR, exist_ok=True)
    dest = os.path.join(CACHE_DIR, filename)
    if os.path.exists(dest) and os.path.getsize(dest) > 0:
        return dest
    tmp = dest + ".part"
    req = urllib.request.Request(
        url,
        headers={"User-Agent": "LexiconPress-VocabBuilder/1.0 (+https://github.com/gmczts/typing-trainer)"},
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp, open(tmp, "wb") as out:
        while True:
            chunk = resp.read(1 << 16)
            if not chunk:
                break
            out.write(chunk)
    os.replace(tmp, dest)
    return dest


def load_existing_rows(json_path: str) -> List[Dict[str, Any]]:
    """Load existing rows from either legacy object-array or columnar JSON."""
    with open(json_path, "r", encoding="utf-8") as fh:
        raw = json.load(fh)
    items = raw.get("items", [])
    if "keys" in raw and isinstance(raw["keys"], list):
        keys = raw["keys"]
        return [
            {k: (row[i] if i < len(row) else "") for i, k in enumerate(keys)}
            for row in items
        ]
    return list(items)


def verify_prefix_lock(
    old_rows: Sequence[Dict[str, Any]],
    new_items: Sequence[Sequence[Any]],
    key_index: int = 0,
    old_key: str = "w",
) -> None:
    """Assert that indices 0..len(old_rows)-1 preserve identical headwords."""
    if len(new_items) < len(old_rows):
        raise ValueError(
            f"Prefix lock failed: new_items ({len(new_items)}) < old_rows ({len(old_rows)})"
        )
    for idx, old_row in enumerate(old_rows):
        expected = old_row[old_key]
        actual = new_items[idx][key_index]
        if actual != expected:
            raise ValueError(
                f"Prefix lock violation at index {idx}: expected {expected!r}, got {actual!r}"
            )


def write_columnar_json(
    out_path: str,
    units: List[Dict[str, Any]],
    keys: List[str],
    items: List[List[Any]],
) -> int:
    """Write compact columnar JSON and return file size in bytes."""
    payload = {
        "units": units,
        "keys": keys,
        "items": items,
    }
    tmp = out_path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(payload, fh, ensure_ascii=False, separators=(",", ":"))
    os.replace(tmp, out_path)
    return os.path.getsize(out_path)
