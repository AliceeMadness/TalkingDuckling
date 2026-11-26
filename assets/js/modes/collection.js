import { collection, removeFromCollection } from "../store.js";
import { shuffled } from "../text.js";
import { backLink, collectButton, el, replace } from "../ui.js";
import { runSentences } from "./grammar.js";
import { runWords } from "./vocabulary.js";
import { formOptions } from "./verbs.js";

const STUDY_SIZE = 20;

function filledSentence(item) {
  return item.text.replace("___", item.answer);
}

// Each section lists its saved items as [Spanish or context, English] and studies them.
const SECTIONS = {
  vocabulary: {
    kind: "words",
    title: "Vocabulary",
    empty: "In the vocabulary lessons, press «Add to my collection» on the words you don't know.",
    row: ({ id, value }) => [el("td", { lang: "es" }, id), el("td", { lang: "en" }, value.join(" / "))],
    studies: [{ path: "vocabulary", label: "Study the vocabulary" }],
  },
  verbs: {
    kind: "verbs",
    title: "Verb forms",
    empty: "In the verb forms lessons, press the «+» next to each form to save only the ones you don't know.",
    row: ({ value }) => [
      el("td", {}, el("span", { lang: "en" }, value.verb), el("small", { class: "muted" }, ` · ${value.person}`)),
      el("td", { lang: "en" }, value.form),
    ],
    studies: [{ path: "verbs", label: "Study the verb forms" }],
  },
  grammar: {
    kind: "grammar",
    title: "Grammar and phrasal verbs",
    empty: "In the grammar and phrasal verb lessons, press «Add to my collection» on the sentences you find hard.",
    row: ({ value }) => [el("td", { lang: "en" }, filledSentence(value)), el("td", { lang: "en" }, value.answer)],
    studies: [
      { path: "grammar/easy", label: "Study in easy mode" },
      { path: "grammar/hard", label: "Study in hard mode", secondary: true },
    ],
  },
};

function section(name, redraw) {
  const { kind, title, empty, row, studies } = SECTIONS[name];
  const saved = collection(kind);
  return el(
    "section",
    { class: "collection-section" },
    el("h2", {}, title, el("small", {}, `${saved.length} saved`)),
    saved.length
      ? el(
          "div",
          {},
          el("div", { class: "actions" }, ...studies.map(({ path, label, secondary }) =>
            el("a", { class: `button${secondary ? " secondary" : ""}`, href: `#/collection/${path}` }, label)
          )),
          el("table", { class: "word-table collection-table" }, el("tbody", {}, ...saved.map((entry) => el(
            "tr",
            {},
            ...row(entry),
            el("td", {}, el("button", {
              class: "remove",
              type: "button",
              title: "Remove from the collection",
              "aria-label": "Remove from the collection",
              onclick() {
                removeFromCollection(kind, entry.id);
                redraw();
              },
            }, "✕"))
          ))))
        )
      : el("p", { class: "muted" }, empty)
  );
}

export function collectionView() {
  const view = el("div", { class: "narrow" });
  function draw() {
    replace(
      view,
      el("h1", {}, "My collection"),
      el("p", { class: "lead" }, `What you save because you don't know it yet. Study it ${STUDY_SIZE} at a time, in random order: it stays here until you remove it.`),
      ...Object.keys(SECTIONS).map((name) => section(name, draw))
    );
  }
  draw();
  return view;
}

// `name` is a section of SECTIONS; grammar also takes "easy" or "hard".
export function collectionStudyView(name, level) {
  const known = SECTIONS[name];
  if (!known || (name === "grammar" ? !["easy", "hard"].includes(level) : level)) return null;
  const container = el("div", {});
  const common = { title: "Study your collection", backHref: "#/collection", backText: "Back to the collection" };

  function start() {
    const picked = shuffled(collection(known.kind)).slice(0, STUDY_SIZE);
    if (!picked.length) {
      location.hash = "#/collection";
      return;
    }
    if (name === "vocabulary") {
      runWords(container, { ...common, restart: start, words: picked.map(({ id, value }) => ({ es: id, en: value })) });
    } else if (name === "verbs") {
      runWords(container, {
        ...common,
        restart: start,
        remember: (word) => ({ kind: "verbs", id: word.id, value: word.value }),
        words: picked.map(({ id, value }) => ({
          id,
          value,
          es: `${value.person} of «${value.verb}»`,
          lang: "en",
          hint: `Verb forms · ${value.es}`,
          en: formOptions(value.form),
        })),
        collect: (word) => collectButton("verbs", word.id, word.value),
      });
    } else {
      runSentences(container, { ...common, restart: start, hard: level === "hard", items: picked.map(({ value }) => value) });
    }
  }

  start();
  return el("div", { class: "narrow" }, backLink("#/collection", "Back to the collection"), container);
}
