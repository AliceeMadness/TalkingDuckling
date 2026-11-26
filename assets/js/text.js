// Answers are compared without capitals, punctuation or extra spaces. Apostrophes are kept,
// because they matter in English (its, it's), but contractions and full forms are the same
// answer: «didn't» is «did not» and «I'm» is «I am».
const CONTRACTIONS = [
  [/\bwon't\b/g, "will not"],
  [/\bshan't\b/g, "shall not"],
  [/\bcan't\b/g, "cannot"],
  [/\bcannot\b/g, "can not"],
  [/\bain't\b/g, "is not"],
  [/n't\b/g, " not"],
  [/'m\b/g, " am"],
  [/'re\b/g, " are"],
  [/'ve\b/g, " have"],
  [/'ll\b/g, " will"],
];

// Words that may go in front of an answer without changing it: «the dog», «to eat».
const OPTIONAL_START = /^(the|a|an|to) /;

export function clean(text) {
  return text
    .normalize("NFC")
    .toLowerCase()
    .replace(/[‘’`´]/g, "'")
    .replace(/[¿?¡!.,;:«»"“”()]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function expand(text) {
  return CONTRACTIONS.reduce((result, [pattern, full]) => result.replace(pattern, full), text).replace(/\s+/g, " ").trim();
}

// Removes accents, for the Spanish words of some answers.
export function withoutAccents(text) {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").normalize("NFC");
}

// Returns { ok, note } where note is "accent" for a forgivable slip.
export function checkAnswer(input, answers) {
  const given = clean(input);
  if (!given) return { ok: false };
  const options = answers.map(clean);

  if (options.includes(given)) return { ok: true };
  if (options.some((option) => expand(option) === expand(given))) return { ok: true };
  const plain = withoutAccents(expand(given));
  if (options.some((option) => withoutAccents(expand(option)) === plain)) return { ok: true, note: "accent" };
  // «the», «a», «an» or «to» in front, given but not needed or needed but not given.
  const bare = (text) => withoutAccents(expand(text)).replace(OPTIONAL_START, "");
  if (options.some((option) => bare(option) === bare(given))) return { ok: true };
  return { ok: false };
}

// Crossword cells hold a single capital letter from A to Z.
export function gridLetter(text) {
  const letters = withoutAccents(text).toUpperCase().match(/[A-Z]/g);
  return letters ? letters[letters.length - 1] : "";
}

export function shuffled(items) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
