import { addMistake, clearMistake } from "../store.js";
import { checkAnswer, shuffled } from "../text.js";
import { answerInput, backLink, collectButton, el, findLesson, finishPanel, focusSoon, progressBar, replace } from "../ui.js";

export function grammarMode(groups) {
  return {
    path: "grammar",
    title: "Grammar",
    intro: "Complete the sentences by choosing the right option, or by typing it yourself in hard mode. If you get it wrong, we explain the rule. Every sentence comes with its Spanish translation.",
    groups,
    describe: (lesson) => `${lesson.items.length} sentences`,
  };
}

// Some sentences appear in more than one lesson with different answers.
export function grammarId(item) {
  return `${item.text}|${item.answer}`;
}

export function sentence(text, filled) {
  const [before, after] = text.split("___");
  return el(
    "p",
    { class: "prompt", lang: "en" },
    before,
    filled instanceof Node ? filled : el("span", { class: `gap${filled ? " filled" : ""}` }, filled ?? "    "),
    after
  );
}

const collectSentence = (item) => collectButton("grammar", grammarId(item), item);

// A sentence answered wrong goes to the review, and leaves it once right without failing it here.
function rememberSentence(item, right, failedBefore) {
  if (!right) addMistake("grammar", grammarId(item), item);
  else if (!failedBefore) clearMistake("grammar", grammarId(item));
}

// Sentences answered wrong come back at the end of the queue until they are right.
// In hard mode the player types the missing words instead of choosing them. An item is
// { text, answer, wrong, why, es }, plus `answers` when more than one is right and
// `hintLang` when the line under the sentence isn't a Spanish translation.
// `remember(item, right, failedBefore)` keeps the mistakes for the review.
export function runSentences(container, { items, title, hard, key, backHref, backText, nextHref, restart, collect = collectSentence, remember = rememberSentence }) {
  const queue = [...items];
  const failed = new Set();
  let cleared = 0;

  function showItem() {
    if (!queue.length) {
      replace(container, finishPanel({
        key,
        total: items.length,
        failed: failed.size,
        failedRows: [...failed].map((item) => [item.text.replace("___", "…"), item.answer]),
        backHref,
        backText,
        nextHref,
        restart,
      }));
      return;
    }

    const item = queue[0];
    const feedback = el("div", { "aria-live": "polite" });
    const heading = el("div", {});
    const saveButton = collect(item);
    const next = el("button", { class: "button", type: "button", onclick: showItem });
    const actions = el("div", { class: "actions" }, saveButton);

    // Records the answer and shows the rule when it was wrong.
    function settle(right, note) {
      queue.shift();
      remember(item, right, failed.has(item));
      if (right) {
        cleared++;
        feedback.replaceChildren(el(
          "div",
          { class: "feedback right" },
          el("p", {}, el("strong", {}, "Correct!")),
          note === "accent" ? el("p", {}, "Careful with the spelling: ", el("strong", { lang: "en" }, item.answer), ".") : null
        ));
      } else {
        failed.add(item);
        queue.push(item);
        feedback.replaceChildren(el(
          "div",
          { class: "feedback wrong" },
          el("p", {}, el("strong", { lang: "en" }, item.answer)),
          el("p", {}, item.why)
        ));
      }
      next.textContent = queue.length ? "Next" : "Finish";
    }

    const panelBody = [
      el("p", { class: "prompt-label" }, failed.has(item) ? `${title} · Again` : title),
      heading,
      el("p", { class: "translation", lang: item.hintLang ?? "es" }, item.es),
    ];

    if (hard) {
      const input = answerInput({ class: "gap-input", "aria-label": "The missing words" });
      const check = el("button", { class: "button", type: "submit" }, "Check");
      heading.replaceChildren(sentence(item.text, input));
      actions.replaceChildren(...[check, saveButton].filter(Boolean));
      let answered = false;

      replace(
        container,
        progressBar(cleared, items.length),
        el(
          "form",
          {
            class: "panel",
            onsubmit(event) {
              event.preventDefault();
              if (answered) {
                showItem();
                return;
              }
              if (!input.value.trim()) return;
              answered = true;
              input.readOnly = true;
              const result = checkAnswer(input.value, item.answers ?? [item.answer]);
              input.classList.add(result.ok ? "right" : "wrong");
              settle(result.ok, result.note);
              check.textContent = next.textContent;
              focusSoon(check);
            },
          },
          ...panelBody,
          feedback,
          actions
        )
      );
      focusSoon(input);
      return;
    }

    heading.replaceChildren(sentence(item.text));
    function choose(button, option) {
      for (const other of options) {
        other.disabled = true;
        if (other.textContent === item.answer) other.classList.add("right");
      }
      if (option !== item.answer) button.classList.add("wrong");
      settle(option === item.answer);
      heading.replaceChildren(sentence(item.text, item.answer));
      actions.replaceChildren(...[next, saveButton].filter(Boolean));
      focusSoon(next);
    }

    const options = shuffled([item.answer, ...item.wrong]).map((option) => {
      const button = el("button", {
        class: "option",
        type: "button",
        lang: "en",
        onclick: () => choose(button, option),
      }, option);
      return button;
    });

    replace(
      container,
      progressBar(cleared, items.length),
      el(
        "div",
        { class: "panel" },
        ...panelBody,
        el("div", { class: "options" }, ...options),
        feedback,
        actions
      )
    );
  }

  showItem();
}

export function grammarLessonView(mode, groupId, lessonId) {
  const found = findLesson(mode, groupId, lessonId);
  if (!found) return null;
  const { group, lesson, key, backHref, nextHref } = found;
  const container = el("div", {});

  function play(hard) {
    runSentences(container, {
      items: lesson.items,
      title: lesson.title,
      hard,
      key,
      backHref,
      backText: "Back to the lessons",
      nextHref,
      restart: () => play(hard),
    });
  }

  const easy = el("button", { class: "button", type: "button", onclick: () => play(false) }, "Easy mode");
  replace(
    container,
    el(
      "div",
      { class: "panel" },
      el("p", { class: "prompt-label" }, group.title),
      el("h1", {}, lesson.title),
      el("p", { class: "rule" }, lesson.intro),
      el(
        "div",
        { class: "modes" },
        el("div", {}, easy, el("small", {}, "Choose the right option.")),
        el("div", {}, el("button", { class: "button secondary", type: "button", onclick: () => play(true) }, "Hard mode"), el("small", {}, "Type the missing words yourself."))
      )
    )
  );
  focusSoon(easy);

  return el("div", { class: "narrow" }, backLink(backHref, "Back to the lessons"), container);
}
