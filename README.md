# The Talking Duckling

A free website for Spanish speakers to learn English through short games. It is the English sister of [O Parrulo que Fala](https://github.com/AliceeMadness/OParruloQueFala), which teaches Galician, and works the same way.

Once published, it can be played at https://aliceemadness.github.io/TalkingDuckling/

## What's inside

| Mode | Content | How it works |
|---|---|---|
| **Vocabulary** | 2,019 words in 112 lessons | Type the English word for a Spanish one. Lessons have 20 words at most and go from easiest to hardest, grouped by theme. «The», «a», «an» and «to» in front of an answer are optional. |
| **Verbs: phrasal verbs** | 310 phrasal verbs of 53 base verbs, in 64 lessons, with 621 sentences | Each group is a base verb (get, take, put…) and each lesson a handful of its phrasal verbs. A lesson starts with the list of its phrasal verbs and their Spanish meanings, and has three ways to play: **easy mode** (choose the phrasal verb that completes a sentence), **hard mode** (type it in the right form) and **meanings** (write the phrasal verb for a Spanish meaning). Every sentence shows its Spanish translation. |
| **Verbs: word order** | 56 sentences in 7 lessons | Where the object goes: with a noun, separable verbs take it in the middle or after (*turn off the TV*, *turn the TV off*); a pronoun always goes in the middle (*turn it off*); inseparable and three-word verbs never split (*look after him*, *put up with it*); and some verbs change meaning with or without an object (*they broke up*, *the teacher broke it up*). Played like grammar: choose the right order, or type it. When both orders are right, both are accepted. |
| **Verbs: verb forms** | 259 verbs in 32 lessons | Given the infinitive, type the -ing form, the past simple and the past participle. Lessons are grouped by spelling rule and irregular pattern, from *work → working, worked, worked* to *arise → arising, arose, arisen*. Where British and American spelling differ, both are accepted (*travelled / traveled*). |
| **Grammar** | 840 sentences in 105 lessons | Fill the gap by choosing the answer (easy mode) or typing it (hard mode). Each lesson starts with its rule, and a wrong answer explains it. Every sentence shows its Spanish translation. From «to be» to inversion and cleft sentences. |
| **Crosswords** | 60 crosswords | Clues are Spanish translations in the easy ones and move to English definitions as puzzles get harder. |
| **Tricky Spelling** | 140 words | *Necessary* or *neccessary*? Each round has 20 random words, dealt so none repeats until all have come up. Choose between the right spelling and a common mistake; the tip for that group of words appears after each answer. |
| **Duck Tiles** | 168,551 English words | A word board game for the profiles, played by turns. Each player has 10 tiles and forms words on a 15×15 board, across or down, touching the words already there. L×2 and L×3 multiply a letter, W×2 and W×3 the whole word; placing 7 or more tiles in one move adds 50 points. There are 100 tiles, 2 of them blank. Without the online database, games are played on one device: when it's someone's turn, their tiles stay hidden until they press *show my tiles*. |
| **Review** | Your mistakes | Words, verb forms and sentences you got wrong come back here until you get them right, 20 at a time, oldest first, and you type every answer. |
| **Don't forget what you've learnt** | What you've done | An exam of up to 20 random questions from the lessons already done, mixing vocabulary, verbs and grammar. Nothing asked in the last 6 hours comes up again. It appears once a profile has done 3 lessons, with a reminder every 3 days. |
| **My collection** | What you save | Save what you don't know yet with *Add to my collection* (or the *+* next to a verb form) and study it later, 20 at a time. |
| **Song Writer** | — | Work in progress. |

Every page has two side panels: **Total progress** for each profile, and the **word of the day**, which unlocks a new English word or expression every day from 26 November 2026 (242 words and 60 expressions).

The profile picture at the top right opens a menu with **Profile** (progress, play time, description and favourite word), **Achievements** (84 of them) and **Switch profile**.

The interface is in English. Spanish appears only where an exercise needs it: words to translate, meanings, sentence translations and some crossword clues. The content was written with AI assistance and has not yet been reviewed by a teacher. Corrections are welcome.

## Profiles and progress

There are two profiles, **Antía** and **Alejandro**, chosen with a tap and without a password. For now the site uses no database: each browser keeps the progress of each profile, so progress made on one device doesn't appear on another. The online sync from O Parrulo que Fala is still in the code, switched off, ready for when Firebase is added (see [Adding the online database](#adding-the-online-database)).

## How it's built

Plain HTML, CSS and JavaScript with no framework, so GitHub Pages can serve it as it is. Python is only needed to regenerate the lesson data.

```
index.html            The page that loads the app
assets/js/            The app: one file per game mode in modes/, Duck Tiles rules in ducktiles/
content/              Lessons in plain text: edit these
data/                 JSON generated from content/: do not edit by hand
data/ducktiles/       The Duck Tiles dictionary, split by the first two letters
tools/build.py        Checks content/ and generates data/
tools/ducktiles_words.py  Generates data/ducktiles/ from a word list
firestore.rules       Database rules, for when Firebase is added
```

## Running it locally

You need Python 3. Run this from the folder that **contains** the repository, so the address matches the one on GitHub Pages:

```
python -m http.server 8000 --bind 127.0.0.1
```

Then open http://localhost:8000/TalkingDuckling/

## Editing the lessons

1. Edit the files in `content/`.
2. Regenerate the data. It stops with an error if something is wrong, such as a lesson with more than 20 words or a sentence with no gap:

   ```
   python tools/build.py
   ```

   It needs Python 3.10 or later.
3. Commit both `content/` and `data/`.

| File | Format |
|---|---|
| `content/vocabulary/*.txt` | `# Theme \| level`, then `## Lesson`, then `el perro = dog`. Separate alternative answers with ` / `. |
| `content/verbs/phrasal/*.txt` | `# Base verb \| level`, then `## Lesson`, then `get up = levantarse` followed by at least two sentences: `I ___ at seven. \| get up` and `= Me levanto a las siete.` The answer must end with the particle. The wrong options of the easy mode are made automatically with other particles of the same verb. A group whose title has more than one word mixes verbs. |
| `content/verbs/order/*.txt` | Same format as `content/grammar/*.txt`. Its lessons appear in Verbs, after the phrasal verbs. |
| `content/verbs/forms.txt` | `# Group \| level`, then `> Rule`, then `## Lesson`, then `swim = nadar \| swimming \| swam \| swum`. |
| `content/grammar/*.txt` | `# Group \| level`, `## Lesson`, `> Rule`, then `Sentence with ___ \| right \| wrong \| [wrong] \| Explanation` and `= Spanish translation` on the next line. Several right answers go as `who / that`. |
| `content/crosswords.txt` | `# Number \| Title \| level` (1 easy, 2 medium, 3 hard), then `WORD = Clue`. Never renumber a crossword: the number identifies its saved progress. |
| `content/spelling.txt` | `# Group \| Tip`, then `Spanish = right \| trap`. |
| `content/daily.txt` | Under `# Words` or `# Expressions`: `English \| Definition \| Spanish`. Adding entries changes the shuffled order of the whole list. |

Levels go from 1 to 4 and groups must be in ascending order. Lines starting with `//` are comments. Renaming a lesson changes its address, which resets its saved progress.

Answers are compared without capitals or punctuation, and contractions count as their full form (*didn't* = *did not*), but apostrophes are kept, because *its* and *it's* are different words.

## Duck Tiles word list

`data/ducktiles/*.txt` comes from ENABLE (Enhanced North American Benchmark Lexicon), a public-domain word list used by many word games. To regenerate it, download `enable1.txt` (for example from https://raw.githubusercontent.com/dolph/dictionary/master/enable1.txt) and run:

```
python tools/ducktiles_words.py enable1.txt
```

## Adding a profile

Draw its duck as `assets/img/duck-<id>.svg`, starting from an existing one so it keeps the same look, and add the profile to `PROFILES` in `assets/js/store.js`. If the online database is in use, add it to both lists in `firestore.rules` too.

## Adding the online database

To sync progress between devices and play Duck Tiles from different devices:

1. Create a project at https://console.firebase.google.com (the free Spark plan doesn't need a card).
2. In **Firestore Database**, create a database in production mode.
3. In the **Rules** tab, paste `firestore.rules` and publish.
4. In `assets/js/config.js`, set `SYNC_URL` to `https://firestore.googleapis.com/v1/projects/PROJECT_ID/databases/(default)/documents/profiles`.

Progress already saved in each browser is uploaded and merged the first time each profile opens the site afterwards. Duck Tiles games played locally stay in that browser.

## Publishing

In the repository on GitHub, go to **Settings > Pages** and choose **Deploy from a branch**, branch `main`, folder `/ (root)`. Links use relative paths, so the site works under `/TalkingDuckling/`.

To install it on a phone, open the site and use **Add to Home Screen** (iPhone, Safari) or **Install app** (Android, Chrome). The name and icons come from `manifest.webmanifest`.
