#!/usr/bin/env python3
"""Generate the Duck Tiles word list, data/ducktiles/*.txt, from the ENABLE word list.

    python tools/ducktiles_words.py path/to/enable1.txt

ENABLE (Enhanced North American Benchmark Lexicon) is in the public domain. One copy is at
https://raw.githubusercontent.com/dolph/dictionary/master/enable1.txt

Words of 2 to 15 letters are kept. They are split by their first two letters, so the game
only downloads the files of the words it has to check.
"""
import re
import sys
from collections import defaultdict
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "data" / "ducktiles"
VALID = re.compile(r"^[a-z]{2,15}$")


def main(source):
    files = defaultdict(set)
    for line in open(source, encoding="utf-8"):
        word = line.strip().lower()
        if VALID.match(word):
            files[word[:2]].add(word)
    OUT.mkdir(parents=True, exist_ok=True)
    for name, words in files.items():
        (OUT / f"{name}.txt").write_text("\n".join(sorted(words)) + "\n", encoding="utf-8", newline="\n")
    print(f"{sum(len(words) for words in files.values())} words in {len(files)} files")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
