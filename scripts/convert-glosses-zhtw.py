#!/usr/bin/env python3
"""Losslessly normalize legacy Simplified Chinese glosses & example translations to zh-TW.

Strict safety guarantee:
  - NEVER modifies target-language headwords, readings, POS tags, or array indices.
  - ONLY converts Chinese gloss / Chinese example-translation columns via local OpenCC s2tw.
  - Asserts 100% headword & row-count invariance before atomic write.
"""
import json
import os
import sys
from typing import List, Tuple

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from vocab_common import DEFAULT_OPENCC_DIR, REPO_ROOT, OpenCCConverter

TARGETS: List[Tuple[str, List[str]]] = [
    ("japanese-vocab.json", ["m", "t"]),
    ("korean-words.json", ["zh", "exzh"]),
    ("spanish-words.json", ["zh", "exzh"]),
]


def main() -> None:
    opencc = OpenCCConverter(DEFAULT_OPENCC_DIR)
    data_dir = os.path.join(REPO_ROOT, "src", "data")

    for filename, col_names in TARGETS:
        path = os.path.join(data_dir, filename)
        with open(path, "r", encoding="utf-8") as fh:
            payload = json.load(fh)

        keys: List[str] = payload["keys"]
        items: List[List] = payload["items"]
        col_indices = [keys.index(c) for c in col_names]
        before_headwords = [row[0] for row in items]

        changed_cells = 0
        for row in items:
            for idx in col_indices:
                val = row[idx]
                if isinstance(val, str) and val:
                    conv = opencc.convert(val)
                    if conv != val:
                        row[idx] = conv
                        changed_cells += 1

        after_headwords = [row[0] for row in items]
        if before_headwords != after_headwords:
            raise RuntimeError(f"Headword invariance violated in {filename}!")

        tmp = path + ".tmp"
        with open(tmp, "w", encoding="utf-8") as fh:
            json.dump(payload, fh, ensure_ascii=False, separators=(",", ":"))
        os.replace(tmp, path)
        print(f"[zh-tw] {filename}: rows={len(items)}, converted_cells={changed_cells} | sample[0]={items[0][:4]}")


if __name__ == "__main__":
    main()
