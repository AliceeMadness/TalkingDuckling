#!/usr/bin/env python3
"""Validate content/ and generate the data/*.json files the site loads.

Run from anywhere: python tools/build.py
GitHub Pages serves the generated files as they are, so commit data/ too.
"""
import json
import random
import re
import sys
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONTENT = ROOT / "content"
DATA = ROOT / "data"

MAX_WORDS_PER_LESSON = 20
MIN_SENTENCES_PER_PHRASAL = 2
MAX_PHRASALS_PER_LESSON = 8

# The verb forms subsection asks these three forms of every verb, given the infinitive.
FORMS_TENSE = "forms"
TENSES = {FORMS_TENSE: "Verb forms"}
PERSONS = ["-ing form", "past simple", "past participle"]

PHRASAL_SECTION = "Phrasal verbs"
ORDER_SECTION = "Phrasal verbs: word order"
FORMS_SECTION = "Verb forms: -ing, past and participle"


class ContentError(Exception):
    pass


def slug(text):
    text = unicodedata.normalize("NFD", text.lower())
    text = "".join(c for c in text if not unicodedata.combining(c))
    return re.sub(r"[^a-z0-9]+", "-", text).strip("-")


def lines_of(path):
    for number, raw in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        line = raw.strip()
        if line and not line.startswith("//"):
            yield number, line


def lines_in(folder):
    """Every line of every .txt file in a folder of content/, in file name order."""
    for path in sorted((CONTENT / folder).glob("*.txt")):
        for number, line in lines_of(path):
            yield path, number, line


def unique_ids(items, where):
    seen = set()
    for item in items:
        if item["id"] in seen:
            raise ContentError(f"{where}: repeated id {item['id']}")
        seen.add(item["id"])


def check_levels(groups, where):
    levels = [group["level"] for group in groups]
    if levels != sorted(levels):
        raise ContentError(f"{where}: groups must go from the lowest level to the highest")
    if any(level not in (1, 2, 3, 4) for level in levels):
        raise ContentError(f"{where}: levels go from 1 to 4")


def header(line, where):
    """`# Title | level` -> (title, level)."""
    parts = [part.strip() for part in line[2:].split("|")]
    if len(parts) != 2 or not parts[1].isdigit():
        raise ContentError(f"{where}: expected «# Title | level»")
    return parts[0], int(parts[1])


# Vocabulary ------------------------------------------------------------------

def build_vocabulary():
    themes = []
    for path in sorted((CONTENT / "vocabulary").glob("*.txt")):
        for number, line in lines_of(path):
            where = f"{path.name}:{number}"
            if line.startswith("## "):
                themes[-1]["lessons"].append({"id": slug(line[3:]), "title": line[3:], "words": []})
            elif line.startswith("# "):
                title, level = header(line, where)
                themes.append({"id": slug(title), "title": title, "level": level, "lessons": []})
            else:
                if " = " not in line:
                    raise ContentError(f"{where}: missing « = »: {line}")
                es, en = line.split(" = ", 1)
                themes[-1]["lessons"][-1]["words"].append(
                    {"es": es.strip(), "en": [option.strip() for option in en.split(" / ")]}
                )

    check_levels(themes, "vocabulary")
    unique_ids(themes, "vocabulary")
    for theme in themes:
        unique_ids(theme["lessons"], theme["title"])
        for lesson in theme["lessons"]:
            words = lesson["words"]
            if not 5 <= len(words) <= MAX_WORDS_PER_LESSON:
                raise ContentError(f"{lesson['title']}: has {len(words)} words")
            spanish = [word["es"] for word in words]
            if len(set(spanish)) != len(spanish):
                raise ContentError(f"{lesson['title']}: repeated word")
    return themes


# Verbs: phrasal verbs --------------------------------------------------------

def particle_of(phrasal):
    """«get on with» -> «on with»: everything after the verb."""
    parts = phrasal.split(" ", 1)
    if len(parts) != 2:
        raise ContentError(f"«{phrasal}» is not a phrasal verb")
    return parts[1]


def build_phrasal():
    """Each group is a base verb, and each lesson a few of its phrasal verbs, with sentences
    where the gap is the whole phrasal verb in the right form."""
    groups = []
    lesson = None
    for path, number, line in lines_in("verbs/phrasal"):
        where = f"{path.name}:{number}"
        if line.startswith("## "):
            lesson = {"id": slug(line[3:]), "title": line[3:].strip(), "phrasals": [], "items": []}
            groups[-1]["lessons"].append(lesson)
        elif line.startswith("# "):
            title, level = header(line, where)
            groups.append({"id": slug(title), "title": title, "level": level, "lessons": []})
            lesson = None
        elif line.startswith("= "):
            if not lesson or not lesson["items"]:
                raise ContentError(f"{where}: translation without a sentence")
            lesson["items"][-1]["es"] = line[2:].strip()
        elif " | " in line:
            if not lesson or not lesson["phrasals"]:
                raise ContentError(f"{where}: sentence before any phrasal verb")
            parts = [part.strip() for part in line.split(" | ")]
            if len(parts) != 2:
                raise ContentError(f"{where}: expected «Sentence with ___ | answer»")
            text, answer = parts
            if text.count("___") != 1:
                raise ContentError(f"{where}: the sentence needs exactly one gap ___")
            phrasal = lesson["phrasals"][-1]
            if not answer.endswith(" " + particle_of(phrasal["verb"])):
                raise ContentError(f"{where}: «{answer}» should end with «{particle_of(phrasal['verb'])}»")
            lesson["items"].append({"text": text, "answer": answer, "phrasal": phrasal["verb"], "where": where})
        elif " = " in line:
            if lesson is None:
                raise ContentError(f"{where}: phrasal verb outside a lesson")
            verb, meaning = [part.strip() for part in line.split(" = ", 1)]
            # A one-word title is the base verb; longer titles mix verbs.
            base = groups[-1]["title"].lower()
            if " " not in base and not verb.startswith(base + " "):
                raise ContentError(f"{where}: «{verb}» doesn't start with «{groups[-1]['title']}»")
            lesson["phrasals"].append({"verb": verb, "es": meaning})
        else:
            raise ContentError(f"{where}: unexpected line: {line}")

    check_levels(groups, "phrasal verbs")
    unique_ids(groups, "phrasal verbs")
    seen = set()
    for group in groups:
        unique_ids(group["lessons"], group["title"])
        particles = []
        for lesson in group["lessons"]:
            for phrasal in lesson["phrasals"]:
                if phrasal["verb"] in seen:
                    raise ContentError(f"repeated phrasal verb {phrasal['verb']}")
                seen.add(phrasal["verb"])
                particles.append(particle_of(phrasal["verb"]))
        for lesson in group["lessons"]:
            if not 2 <= len(lesson["phrasals"]) <= MAX_PHRASALS_PER_LESSON:
                raise ContentError(f"{group['title']} · {lesson['title']}: has {len(lesson['phrasals'])} phrasal verbs")
            for phrasal in lesson["phrasals"]:
                count = sum(1 for item in lesson["items"] if item["phrasal"] == phrasal["verb"])
                if count < MIN_SENTENCES_PER_PHRASAL:
                    raise ContentError(f"{phrasal['verb']}: has {count} sentences, needs {MIN_SENTENCES_PER_PHRASAL}")
            meanings = {phrasal["verb"]: phrasal["es"] for phrasal in lesson["phrasals"]}
            for item in lesson["items"]:
                if "es" not in item:
                    raise ContentError(f"{item['where']}: missing the translation")
                # The wrong options are the same verb form with other particles of the group.
                particle = particle_of(item["phrasal"])
                form = item["answer"][: -len(particle) - 1]
                others = sorted({p for p in particles if p != particle})
                rng = random.Random(item["text"])
                item["wrong"] = [f"{form} {p}" for p in rng.sample(others, min(2, len(others)))]
                item["why"] = f"{item['phrasal']} = {meanings[item['phrasal']]}"
                del item["where"]
            lesson["intro"] = "Phrasal verbs in this lesson: " + ", ".join(p["verb"] for p in lesson["phrasals"]) + "."
        group["section"] = PHRASAL_SECTION
    return groups


# Verbs: -ing form, past simple and past participle ----------------------------

def build_forms():
    path = CONTENT / "verbs" / "forms.txt"
    groups, verbs = [], {}
    for number, line in lines_of(path):
        where = f"forms.txt:{number}"
        if line.startswith("## "):
            groups[-1]["lessons"].append({
                "id": slug(line[3:]), "title": line[3:].strip(), "intro": groups[-1]["intro"],
                "tense": FORMS_TENSE, "verbs": [],
            })
        elif line.startswith("# "):
            title, level = header(line, where)
            groups.append({"id": slug(title), "title": title, "level": level, "intro": "", "lessons": [], "section": FORMS_SECTION})
        elif line.startswith("> "):
            groups[-1]["intro"] = line[2:].strip()
        else:
            parts = [part.strip() for part in line.split(" | ")]
            if len(parts) != 4 or " = " not in parts[0]:
                raise ContentError(f"{where}: expected «verb = Spanish | -ing | past | participle»")
            infinitive, es = [part.strip() for part in parts[0].split(" = ", 1)]
            if infinitive in verbs:
                raise ContentError(f"{where}: repeated verb {infinitive}")
            if not all(parts[1:]):
                raise ContentError(f"{where}: empty form")
            verbs[infinitive] = {"es": es, "forms": {FORMS_TENSE: parts[1:]}}
            groups[-1]["lessons"][-1]["verbs"].append(infinitive)

    check_levels(groups, "verb forms")
    unique_ids(groups, "verb forms")
    for group in groups:
        unique_ids(group["lessons"], group["title"])
        if not group["intro"]:
            raise ContentError(f"{group['title']}: missing the «> rule» line")
        del group["intro"]
        for lesson in group["lessons"]:
            if not 4 <= len(lesson["verbs"]) <= 12:
                raise ContentError(f"{lesson['title']}: has {len(lesson['verbs'])} verbs")
    return groups, verbs


def build_verbs():
    phrasal = build_phrasal()
    order = read_sentence_lessons("verbs/order", "phrasal verb word order")
    for group in order:
        group["section"] = ORDER_SECTION
    forms, verbs = build_forms()
    themes = phrasal + order + forms
    unique_ids(themes, "verbs")
    return {"tenses": TENSES, "persons": PERSONS, "verbs": verbs, "themes": themes}


# Grammar ---------------------------------------------------------------------

def read_sentence_lessons(folder, label):
    """Groups of fill-the-gap lessons, from every file of a folder in name order."""
    groups = []
    for path, number, line in lines_in(folder):
        where = f"{path.name}:{number}"
        if line.startswith("## "):
            groups[-1]["lessons"].append({"id": slug(line[3:]), "title": line[3:], "intro": "", "items": []})
        elif line.startswith("# "):
            title, level = header(line, where)
            groups.append({"id": slug(title), "title": title, "level": level, "lessons": []})
        elif line.startswith(">"):
            groups[-1]["lessons"][-1]["intro"] = line[1:].strip()
        elif line.startswith("= "):
            groups[-1]["lessons"][-1]["items"][-1]["es"] = line[2:].strip()
        else:
            parts = [part.strip() for part in line.split(" | ")]
            if len(parts) not in (4, 5):
                raise ContentError(f"{where}: expected 2 or 3 options and an explanation")
            sentence, answer, *wrong, why = parts
            if sentence.count("___") != 1:
                raise ContentError(f"{where}: the sentence needs exactly one gap ___")
            # «who / that»: every option is accepted when typed, and the first one is shown.
            answers = [option.strip() for option in answer.split(" / ")]
            answer = answers[0]
            if set(answers) & set(wrong) or len(set(wrong)) != len(wrong) or not all(wrong) or not why:
                raise ContentError(f"{where}: wrong options")
            item = {"text": sentence, "answer": answer, "wrong": wrong, "why": why}
            if len(answers) > 1:
                item["answers"] = answers
            groups[-1]["lessons"][-1]["items"].append(item)
    check_levels(groups, label)
    unique_ids(groups, label)
    for group in groups:
        unique_ids(group["lessons"], group["title"])
        for lesson in group["lessons"]:
            if not lesson["intro"] or len(lesson["items"]) < 5:
                raise ContentError(f"{lesson['title']}: incomplete lesson")
            for item in lesson["items"]:
                if "es" not in item:
                    raise ContentError(f"{item['text']}: missing the translation")
    return groups


def build_grammar():
    return read_sentence_lessons("grammar", "grammar")


# Word of the day -------------------------------------------------------------

# The list opens with this expression on its first day.
FIRST_EXPRESSION = "break a leg"


def build_daily():
    sections = {"Words": [], "Expressions": []}
    current = None
    for number, line in lines_of(CONTENT / "daily.txt"):
        if line.startswith("# "):
            current = sections[line[2:].strip()]
            continue
        parts = [part.strip() for part in line.split(" | ")]
        if len(parts) != 3 or not all(parts):
            raise ContentError(f"daily.txt:{number}: expected «English | definition | Spanish»")
        current.append({"en": parts[0], "def": parts[1], "es": parts[2]})
    for entries in sections.values():
        terms = [entry["en"] for entry in entries]
        repeated = {term for term in terms if terms.count(term) > 1}
        if repeated:
            raise ContentError(f"daily.txt: repeated {sorted(repeated)}")
        # The file is grouped by topic; a fixed shuffle mixes the topics from day to day.
        random.Random("daily").shuffle(entries)
    expressions = sections["Expressions"]
    first = next((entry for entry in expressions if entry["en"] == FIRST_EXPRESSION), None)
    if first is None:
        raise ContentError(f"daily.txt: the first expression is missing, {FIRST_EXPRESSION}")
    expressions.remove(first)
    expressions.insert(0, first)
    return {"words": sections["Words"], "expressions": expressions}


# Tricky spelling -------------------------------------------------------------

def build_spelling():
    """`# Group | rule`, then `Spanish = right | trap`."""
    words, rule, group = [], None, None
    for number, line in lines_of(CONTENT / "spelling.txt"):
        where = f"spelling.txt:{number}"
        if line.startswith("# "):
            parts = [part.strip() for part in line[2:].split(" | ")]
            if len(parts) != 2:
                raise ContentError(f"{where}: expected «# Group | rule»")
            group, rule = parts
            continue
        if rule is None:
            raise ContentError(f"{where}: word before any group")
        if " = " not in line or " | " not in line:
            raise ContentError(f"{where}: expected «Spanish = right | trap»")
        es, rest = line.split(" = ", 1)
        right, trap = [part.strip() for part in rest.split(" | ")]
        if right == trap or not right or not trap:
            raise ContentError(f"{where}: the trap must differ from the right spelling")
        words.append({"es": es.strip(), "en": right, "trap": trap, "group": group, "rule": rule})
    spellings = [word["en"] for word in words]
    repeated = {word for word in spellings if spellings.count(word) > 1}
    if repeated:
        raise ContentError(f"spelling.txt: repeated {sorted(repeated)}")
    return words


# Crosswords ------------------------------------------------------------------

def grid_letters(word):
    """Only the letters A to Z go in the grid."""
    plain = unicodedata.normalize("NFD", word.upper())
    return "".join(char for char in plain if "A" <= char <= "Z")


def can_place(grid, word, row, col, across):
    dr, dc = (0, 1) if across else (1, 0)
    if grid.get((row - dr, col - dc)) or grid.get((row + dr * len(word), col + dc * len(word))):
        return None
    crossings = 0
    for index, letter in enumerate(word):
        cell = (row + dr * index, col + dc * index)
        existing = grid.get(cell)
        if existing:
            if existing != letter:
                return None
            crossings += 1
        elif grid.get((cell[0] + dc, cell[1] + dr)) or grid.get((cell[0] - dc, cell[1] - dr)):
            return None
    return crossings


def layout_once(words, rng, max_size):
    grid, placed = {}, []
    first = words[0]
    for index, letter in enumerate(first):
        grid[(0, index)] = letter
    placed.append((first, 0, 0, True))
    remaining = words[1:]
    rng.shuffle(remaining)
    # Words that do not fit yet get more chances once the grid has grown.
    for _ in range(3):
        left = []
        for word in remaining:
            options = []
            for (row, col), letter in list(grid.items()):
                for index, char in enumerate(word):
                    if char != letter:
                        continue
                    for across in (True, False):
                        start_row = row - (0 if across else index)
                        start_col = col - (index if across else 0)
                        crossings = can_place(grid, word, start_row, start_col, across)
                        if not crossings:
                            continue
                        cells = list(grid) + [
                            (start_row + (0 if across else i), start_col + (i if across else 0))
                            for i in range(len(word))
                        ]
                        rows = [cell[0] for cell in cells]
                        cols = [cell[1] for cell in cells]
                        height = max(rows) - min(rows) + 1
                        width = max(cols) - min(cols) + 1
                        if max(height, width) <= max_size:
                            options.append((crossings * 6 - max(height, width) + rng.random(),
                                            start_row, start_col, across))
            if not options:
                left.append(word)
                continue
            _, row, col, across = max(options)
            for i, letter in enumerate(word):
                grid[(row + (0 if across else i), col + (i if across else 0))] = letter
            placed.append((word, row, col, across))
        remaining = left
        if not remaining:
            break
    return grid, placed, remaining


def layout(words, seed):
    rng = random.Random(seed)
    longest = max(len(word) for word in words)
    best = None
    for max_size in range(max(longest, 9), 22):
        for _ in range(600):
            ordered = sorted(words, key=len, reverse=True)
            grid, placed, missing = layout_once(ordered, rng, max_size)
            if missing:
                continue
            crossings = sum(len(word) for word, *_ in placed) - len(grid)
            score = crossings * 3 - max_size
            if best is None or score > best[0]:
                best = (score, grid, placed)
        if best:
            return best[1], best[2]
    raise ContentError(f"crossword {seed} doesn't fit: try changing a word")


def build_crosswords():
    puzzles = []
    for number, line in lines_of(CONTENT / "crosswords.txt"):
        if line.startswith("# "):
            position, title, level = [part.strip() for part in line[2:].split("|")]
            puzzles.append({"id": f"crossword-{position}", "number": int(position), "title": title, "level": int(level), "clues": {}})
        else:
            if " = " not in line:
                raise ContentError(f"crosswords.txt:{number}: expected «WORD = Clue»")
            word, clue = line.split(" = ", 1)
            letters = grid_letters(word.strip())
            if len(letters) < 2:
                raise ContentError(f"crosswords.txt:{number}: word too short")
            if letters in puzzles[-1]["clues"]:
                raise ContentError(f"crosswords.txt:{number}: repeated word {letters}")
            puzzles[-1]["clues"][letters] = clue.strip()

    numbers = [puzzle["number"] for puzzle in puzzles]
    if len(set(numbers)) != len(numbers):
        raise ContentError("crosswords.txt: repeated crossword number")
    if any(puzzle["level"] not in (1, 2, 3) for puzzle in puzzles):
        raise ContentError("crosswords.txt: the level must be 1, 2 or 3")

    result = []
    for puzzle in puzzles:
        grid, placed = layout(list(puzzle["clues"]), puzzle["number"])
        min_row = min(row for row, _ in grid)
        min_col = min(col for _, col in grid)
        rows = max(row for row, _ in grid) - min_row + 1
        cols = max(col for _, col in grid) - min_col + 1

        starts = sorted({(row - min_row, col - min_col) for _, row, col, _ in placed})
        numbers = {cell: index + 1 for index, cell in enumerate(starts)}
        entries = []
        for word, row, col, across in placed:
            cell = (row - min_row, col - min_col)
            entries.append({
                "number": numbers[cell], "row": cell[0], "col": cell[1],
                "across": across, "answer": word, "clue": puzzle["clues"][word],
            })
        entries.sort(key=lambda entry: (not entry["across"], entry["number"]))
        result.append({
            "id": puzzle["id"], "number": puzzle["number"], "title": puzzle["title"], "level": puzzle["level"],
            "rows": rows, "cols": cols, "entries": entries,
        })
    return result


def check_crossword(puzzle):
    """Every run of two or more letters in the grid must be one of the entries."""
    grid = {}
    expected = set()
    for entry in puzzle["entries"]:
        dr, dc = (0, 1) if entry["across"] else (1, 0)
        for i, letter in enumerate(entry["answer"]):
            cell = (entry["row"] + dr * i, entry["col"] + dc * i)
            if grid.setdefault(cell, letter) != letter:
                raise ContentError(f"{puzzle['id']}: crossing letters disagree at {cell}")
        expected.add((entry["row"], entry["col"], entry["across"]))
    for (row, col) in grid:
        for across, (dr, dc) in ((True, (0, 1)), (False, (1, 0))):
            if (row - dr, col - dc) in grid or (row + dr, col + dc) not in grid:
                continue
            if (row, col, across) not in expected:
                raise ContentError(f"{puzzle['id']}: unexpected word at ({row}, {col})")
    # All the words must be reachable from the first one.
    seen, stack = set(), [next(iter(grid))]
    while stack:
        cell = stack.pop()
        if cell in seen or cell not in grid:
            continue
        seen.add(cell)
        row, col = cell
        stack += [(row + 1, col), (row - 1, col), (row, col + 1), (row, col - 1)]
    if len(seen) != len(grid):
        raise ContentError(f"{puzzle['id']}: the grid is split in two")


# Output ----------------------------------------------------------------------

def write(name, value):
    DATA.mkdir(exist_ok=True)
    text = json.dumps(value, ensure_ascii=False, separators=(",", ":"))
    (DATA / name).write_text(text + "\n", encoding="utf-8", newline="\n")


def main():
    vocabulary = build_vocabulary()
    verbs = build_verbs()
    grammar = build_grammar()
    crosswords = build_crosswords()
    daily = build_daily()
    spelling = build_spelling()
    for puzzle in crosswords:
        check_crossword(puzzle)

    write("vocabulary.json", vocabulary)
    write("verbs.json", verbs)
    write("grammar.json", grammar)
    write("crosswords.json", crosswords)
    write("daily.json", daily)
    write("spelling.json", spelling)

    words = sum(len(lesson["words"]) for theme in vocabulary for lesson in theme["lessons"])
    print(f"Vocabulary: {len(vocabulary)} themes, "
          f"{sum(len(theme['lessons']) for theme in vocabulary)} lessons, {words} words")
    phrasal = [group for group in verbs["themes"] if group["section"] == PHRASAL_SECTION]
    forms = [group for group in verbs["themes"] if group["section"] == FORMS_SECTION]
    print(f"Phrasal verbs: {len(phrasal)} base verbs, "
          f"{sum(len(group['lessons']) for group in phrasal)} lessons, "
          f"{sum(len(lesson['phrasals']) for group in phrasal for lesson in group['lessons'])} phrasal verbs, "
          f"{sum(len(lesson['items']) for group in phrasal for lesson in group['lessons'])} sentences")
    order = [group for group in verbs["themes"] if group["section"] == ORDER_SECTION]
    print(f"Word order: {sum(len(group['lessons']) for group in order)} lessons, "
          f"{sum(len(lesson['items']) for group in order for lesson in group['lessons'])} sentences")
    print(f"Verb forms: {len(forms)} groups, "
          f"{sum(len(group['lessons']) for group in forms)} lessons, {len(verbs['verbs'])} verbs")
    print(f"Grammar: {len(grammar)} groups, "
          f"{sum(len(group['lessons']) for group in grammar)} lessons, "
          f"{sum(len(lesson['items']) for group in grammar for lesson in group['lessons'])} sentences")
    sizes = ", ".join(f"{puzzle['cols']}x{puzzle['rows']}" for puzzle in crosswords)
    print(f"Crosswords: {len(crosswords)} ({sizes})")
    print(f"Word of the day: {len(daily['words'])} words, {len(daily['expressions'])} expressions")
    print(f"Tricky spelling: {len(spelling)} words")


if __name__ == "__main__":
    try:
        main()
    except ContentError as error:
        sys.exit(f"Content error: {error}")
