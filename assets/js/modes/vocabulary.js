import { addMistake, clearMistake } from "../store.js";
import { checkAnswer } from "../text.js";
import { answerInput, backLink, collectButton, el, findLesson, finishPanel, focusSoon, progressBar, replace, wordTable } from "../ui.js";

const NOTES = {
  accent: "Watch the accents.",
};

export function vocabularyMode(themes) {
  return {
    path: "vocabulary",
    title: "Vocabulary",
    intro: "We give you a word in Spanish and you write it in English. Themes go from easiest to hardest, and each lesson has 20 words at most.",
    groups: themes,
    describe: (lesson) => `${lesson.words.length} words`,
  };
}

const collectWord = (word) => collectButton("words", word.es, word.en);
const rememberWord = (word) => ({ kind: "words", id: word.es, value: word.en });

// Words answered wrong come back at the end of the queue until they are right.
// A word is { es, en }, plus `hint` and `lang` when the prompt isn't a Spanish word.
// `remember(word)` says what the review keeps of a word answered wrong: { kind, id, value }.
// It leaves the review once answered right without failing it in the same go.
export function runWords(container, { words, title, key, backHref, backText, nextHref, restart, collect = collectWord, remember = rememberWord }) {
  const queue = [...words];
  const failed = new Map();
  let cleared = 0;

  function showWord() {
    if (!queue.length) {
      replace(container, finishPanel({
        key,
        total: words.length,
        failed: failed.size,
        failedRows: [...failed.values()].map((word) => [word.es, word.en[0]]),
        backHref,
        backText,
        nextHref,
        restart,
      }));
      return;
    }

    const word = queue[0];
    const input = answerInput({ "aria-label": `«${word.es}» in English` });
    const feedback = el("div", { "aria-live": "polite" });
    const check = el("button", { class: "button", type: "submit" }, "Check");

    let answered = false;
    function submit(event) {
      event.preventDefault();
      if (answered) {
        showWord();
        return;
      }
      if (!input.value.trim()) return;
      answered = true;
      input.readOnly = true;
      queue.shift();

      const result = checkAnswer(input.value, word.en);
      const memo = remember(word);
      if (result.ok) {
        cleared++;
        input.classList.add("right");
        if (!failed.has(memo.id)) clearMistake(memo.kind, memo.id);
        feedback.replaceChildren(el(
          "div",
          { class: "feedback right" },
          el("p", {}, el("strong", { lang: "en" }, word.en[0])),
          result.note ? el("p", {}, NOTES[result.note]) : null,
          word.en.length > 1 ? el("p", {}, `Also right: ${word.en.slice(1).join(", ")}`) : null
        ));
      } else {
        queue.push(word);
        failed.set(memo.id, word);
        addMistake(memo.kind, memo.id, memo.value);
        input.classList.add("wrong");
        feedback.replaceChildren(el(
          "div",
          { class: "feedback wrong" },
          el("p", {}, "The answer is:"),
          el("p", {}, el("strong", { lang: "en" }, word.en.join(" / ")))
        ));
      }
      check.textContent = queue.length ? "Next" : "Finish";
    }

    replace(
      container,
      progressBar(cleared, words.length),
      el(
        "form",
        { class: "panel", onsubmit: submit },
        el("p", { class: "prompt-label" }, word.hint ?? title),
        el("p", { class: "prompt", lang: word.lang ?? "es" }, word.es),
        input,
        feedback,
        el("div", { class: "actions" }, check, collect(word))
      )
    );
    focusSoon(input);
  }

  showWord();
}

export function vocabularyLessonView(mode, groupId, lessonId) {
  const found = findLesson(mode, groupId, lessonId);
  if (!found) return null;
  const { group, lesson, key, backHref, nextHref } = found;
  const container = el("div", {});

  function start() {
    runWords(container, {
      words: lesson.words,
      title: "Write it in English",
      key,
      backHref,
      backText: "Back to the lessons",
      nextHref,
      restart: start,
    });
  }

  const begin = el("button", { class: "button", type: "button", onclick: start }, "Start");
  replace(
    container,
    el(
      "div",
      { class: "panel" },
      el("p", { class: "prompt-label" }, group.title),
      el("h1", {}, lesson.title),
      el("div", { class: "actions" }, begin),
      el(
        "details",
        { style: "margin-top: 1rem" },
        el("summary", {}, `See the ${lesson.words.length} words before you start`),
        wordTable(lesson.words.map((word) => [word.es, word.en.join(" / ")]))
      )
    )
  );
  focusSoon(begin);

  return el("div", { class: "narrow" }, backLink(backHref, "Back to the lessons"), container);
}
