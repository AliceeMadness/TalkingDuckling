// Tricky Spelling: English words that are easy to misspell, such as «necessary» or «receive».
// Rounds of 20 random words; each one is chosen between the right spelling and a common mistake.
import { countEvent } from "../store.js";
import { shuffled } from "../text.js";
import { backLink, el, finishPanel, focusSoon, progressBar, replace } from "../ui.js";

export const SPELLING_TITLE = "Tricky Spelling";
const ROUND_SIZE = 20;

// Words are dealt from a shuffled deck, so no word repeats until all of them have come up.
let deck = [];

function deal(words) {
  const round = [];
  while (round.length < Math.min(ROUND_SIZE, words.length)) {
    if (!deck.length) deck = shuffled(words);
    const word = deck.pop();
    if (!round.includes(word)) round.push(word);
  }
  return round;
}

// Words answered wrong come back at the end of the round until they are right.
function runRound(container, words, restart) {
  const round = deal(words);
  const queue = [...round];
  const failed = new Set();
  let cleared = 0;

  function showWord() {
    if (!queue.length) {
      countEvent("spelling");
      if (!failed.size) countEvent("perfectSpelling");
      replace(container, finishPanel({
        total: round.length,
        failed: failed.size,
        failedRows: [...failed].map((word) => [word.es, word.en]),
        backHref: "#/",
        backText: "Back to the start",
        restart,
      }));
      return;
    }

    const word = queue[0];
    const feedback = el("div", { "aria-live": "polite" });
    const next = el("button", { class: "button", type: "button", onclick: showWord });
    const actions = el("div", { class: "actions" });

    function choose(button, option) {
      queue.shift();
      for (const other of options) {
        other.disabled = true;
        if (other.textContent === word.en) other.classList.add("right");
      }
      if (option === word.en) {
        cleared++;
        feedback.replaceChildren(el("div", { class: "feedback right" }, el("p", {}, el("strong", {}, "Correct! ")), el("p", {}, word.rule)));
      } else {
        button.classList.add("wrong");
        failed.add(word);
        queue.push(word);
        feedback.replaceChildren(el(
          "div",
          { class: "feedback wrong" },
          el("p", {}, "It's spelt ", el("strong", { lang: "en" }, word.en), "."),
          el("p", {}, word.rule)
        ));
      }
      next.textContent = queue.length ? "Next" : "Finish";
      actions.replaceChildren(next);
      focusSoon(next);
    }

    const options = shuffled([word.en, word.trap]).map((option) => {
      const button = el("button", { class: "option", type: "button", lang: "en" }, option);
      button.addEventListener("click", () => choose(button, option));
      return button;
    });

    replace(
      container,
      progressBar(cleared, round.length),
      el(
        "div",
        { class: "panel" },
        el("p", { class: "prompt-label" }, `${failed.has(word) ? "Again · " : ""}${word.group} · Which one is right?`),
        el("p", { class: "prompt", lang: "es" }, word.es),
        el("div", { class: "options" }, ...options),
        feedback,
        actions
      )
    );
    focusSoon(options[0]);
  }

  showWord();
}

export function spellingView(words) {
  const container = el("div", {});
  const start = () => runRound(container, words, start);
  const begin = el("button", { class: "button", type: "button", onclick: start }, "Start");
  const groups = [...new Set(words.map((word) => word.group))];
  replace(container, el(
    "div",
    { class: "panel" },
    el("p", { class: "prompt-label" }, "Which one is right?"),
    el("h1", {}, SPELLING_TITLE),
    el("p", {}, "«Necessary» or «neccessary»? «Receive» or «recieve»? We give you the word in Spanish and you choose how it's spelt in English."),
    el("p", { class: "muted" }, `Rounds of ${ROUND_SIZE} random words out of ${words.length}, in ${groups.length} groups: ${groups.join(", ").toLowerCase()}. What you get wrong comes back at the end until you get it right.`),
    el("div", { class: "actions" }, begin)
  ));
  focusSoon(begin);
  return el("div", { class: "narrow" }, backLink("#/", "Back to the start"), container);
}
