// "Don't forget what you've learnt": an exam of random questions from the vocabulary, verb
// and grammar lessons the profile has already done, with a reminder every few days.
import { celebrate, duckOf } from "../ducks.js";
import { activeProfile, bestScore, countEvent, examSeen, lastExamAt, markExamSeen, mistakeCount, recordExam } from "../store.js";
import { EXAM_FRESH_MS } from "../sync.js";
import { shuffled } from "../text.js";
import { backLink, el, focusSoon, replace, wordTable } from "../ui.js";
import { grammarQuestion, runQuestions, verbQuestion, wordQuestion } from "./questions.js";
import { verbFormId, verbFormValue } from "./verbs.js";

export const EXAM_TITLE = "Don't forget what you've learnt";
const EXAM_SIZE = 20;
const EXAM_EVERY_MS = 3 * 86400000;
const MIN_DONE_LESSONS = 3;
const SUCCESS = 80;

function doneLessons(mode) {
  return mode.groups.flatMap((group) => group.lessons
    .filter((lesson) => bestScore(`${mode.path}/${group.id}/${lesson.id}`) !== undefined)
    .map((lesson) => ({ group, lesson })));
}

function doneCount(site) {
  return [site.vocabulary, site.verbs, site.grammar].reduce((total, mode) => total + doneLessons(mode).length, 0);
}

export function examAvailable(site) {
  return doneCount(site) >= MIN_DONE_LESSONS;
}

// Shown on the home page once enough days have passed since the last finished exam.
export function examDue(site) {
  return examAvailable(site) && Date.now() - lastExamAt() >= EXAM_EVERY_MS;
}

function vocabularyQuestions(site) {
  return doneLessons(site.vocabulary).flatMap(({ lesson }) => lesson.words.map((word) => wordQuestion(word.es, word.en)));
}

function verbQuestions(site) {
  const data = site.verbData;
  // Phrasal verbs are sentences with a gap; verb forms ask one form of a verb.
  return doneLessons(site.verbs).flatMap(({ group, lesson }) => (lesson.items
    ? lesson.items.map((item) => grammarQuestion(item, group.title, "Phrasal verbs"))
    : lesson.verbs.flatMap((name) => data.persons
      .map((_, index) => index)
      .map((index) => verbQuestion(
        verbFormId(name, lesson.tense, index),
        verbFormValue(data, name, lesson.tense, index)
      )))
  ));
}

function grammarQuestions(site) {
  return doneLessons(site.grammar).flatMap(({ lesson }) => lesson.items.map((item) => grammarQuestion(item, lesson.title)));
}

// Takes from each part in turn, so the exam mixes vocabulary, verbs and grammar even
// when one of them has many more lessons done. When few questions are left that haven't
// come up recently, the exam is shorter rather than repeat any.
function pickQuestions(site) {
  const since = Date.now() - EXAM_FRESH_MS;
  const used = new Set(Object.entries(examSeen()).filter(([, at]) => at >= since).map(([key]) => key));
  const fits = (question) => question.keys.every((key) => !used.has(key)) && !used.has(question.family);
  const pools = [vocabularyQuestions(site), verbQuestions(site), grammarQuestions(site)].map(shuffled);
  const picked = [];
  let added = true;
  while (picked.length < EXAM_SIZE && added) {
    added = false;
    for (const pool of pools) {
      if (picked.length >= EXAM_SIZE) break;
      let question = pool.pop();
      while (question && !fits(question)) question = pool.pop();
      if (!question) continue;
      picked.push(question);
      for (const key of [...question.keys, question.family]) if (key) used.add(key);
      added = true;
    }
  }
  return shuffled(picked);
}

function runExam(container, site) {
  const questions = pickQuestions(site);

  if (!questions.length) {
    const home = el("a", { class: "button", href: "#/" }, "Back to the start");
    replace(container, el(
      "div",
      { class: "panel" },
      el("p", { class: "prompt-label" }, "Exam"),
      el("p", { class: "prompt" }, "For now, you've already answered everything you've learnt."),
      el("p", {}, "Do more lessons to get new questions, or come back in a while."),
      el("div", { class: "actions" }, home)
    ));
    focusSoon(home);
    return;
  }

  function finish(failed) {
    recordExam();
    countEvent("exams");
    if (!failed.length) countEvent("perfectExams");
    const right = questions.length - failed.length;
    const percent = Math.round((right * 100) / questions.length);
    const success = percent >= SUCCESS;
    if (success) celebrate(percent === 100);
    const home = el("a", { class: "button", href: "#/" }, "Back to the start");
    replace(container, el(
      "div",
      { class: `panel finish${success ? " success" : ""}` },
      el("img", { class: "finish-duck", src: duckOf(activeProfile()), alt: "" }),
      el("p", { class: "prompt-label" }, "Exam finished"),
      el("p", { class: "prompt" }, `${right} of ${questions.length} right at the first try (${percent}%). ${success ? "You haven't forgotten anything important!" : "A little review would help."}`),
      failed.length ? el("div", {}, el("h2", {}, "To review"), wordTable(failed.map((question) => question.failedRow))) : null,
      failed.length ? el("p", { class: "muted" }, "What you got wrong is now in your review.") : null,
      el(
        "div",
        { class: "actions" },
        home,
        failed.length && mistakeCount() ? el("a", { class: "button secondary", href: "#/review" }, "Review") : null,
        el("button", { class: "button secondary", type: "button", onclick: () => runExam(container, site) }, "Another exam")
      )
    ));
    focusSoon(home);
  }

  runQuestions(container, questions, {
    numbered: true,
    repeat: true,
    onAnswer: (question) => markExamSeen(question.keys, Date.now() - EXAM_FRESH_MS),
    onFinish: finish,
  });
}

export function examView(site) {
  const container = el("div", {});
  if (!examAvailable(site)) {
    replace(
      container,
      el("h1", {}, EXAM_TITLE),
      el("p", { class: "lead" }, `This exam asks about what you have already learnt. Do at least ${MIN_DONE_LESSONS} lessons of vocabulary, verbs or grammar and come back.`),
      el("a", { class: "button", href: "#/" }, "Back to the start")
    );
  } else {
    const begin = el("button", { class: "button", type: "button", onclick: () => runExam(container, site) }, "Start");
    replace(
      container,
      el(
        "div",
        { class: "panel" },
        el("p", { class: "prompt-label" }, "Exam"),
        el("h1", {}, EXAM_TITLE),
        el("p", {}, `Up to ${EXAM_SIZE} random questions from the lessons you have done, in vocabulary, verbs and grammar. It's different every time, and what you get wrong comes back at the end until you get it right.`),
        el("div", { class: "actions" }, begin)
      )
    );
    focusSoon(begin);
  }
  return el("div", { class: "narrow" }, backLink("#/", "Back to the start"), container);
}
