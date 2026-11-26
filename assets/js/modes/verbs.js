// Verbs: phrasal verbs, one base verb at a time, and the verb forms subsection, where the
// player writes the -ing form, the past simple and the past participle of each infinitive.
import { addMistake, clearMistake } from "../store.js";
import { checkAnswer } from "../text.js";
import { grammarLessonView, runSentences } from "./grammar.js";
import { runWords } from "./vocabulary.js";
import { answerInput, backLink, collectButton, el, findLesson, finishPanel, focusSoon, progressBar, replace, wordTable } from "../ui.js";

export function verbsMode(data) {
  return {
    path: "verbs",
    title: "Verbs",
    intro: "English verbs hardly change, but they love particles. Pick a verb and learn every phrasal verb it makes, using them in real sentences. In «Word order», learn where the object goes: «turn it off», but «look after him». Then, in «Verb forms», practise the -ing form, the past simple and the past participle.",
    groups: data.themes,
    describe: (lesson) => {
      if (lesson.phrasals) return `${lesson.phrasals.length} phrasal verbs`;
      return lesson.items ? `${lesson.items.length} sentences` : `${lesson.verbs.length} verbs`;
    },
  };
}

// A single form, so the player can save just the ones they get wrong.
export function verbFormId(name, tense, index) {
  return `${name}/${tense}/${index}`;
}

// What the collection and the review keep of a form, so it can be studied without the lesson.
export function verbFormValue(data, name, tense, index) {
  const verb = data.verbs[name];
  return { verb: name, es: verb.es, tense: data.tenses[tense], person: data.persons[index], form: verb.forms[tense][index] };
}

// «travelled / traveled»: every spelling is right.
export const formOptions = (form) => form.split(" / ");

export function verbLessonView(mode, data, groupId, lessonId) {
  const found = findLesson(mode, groupId, lessonId);
  if (!found) return null;
  // Word order lessons are sentences with a gap, played as in grammar.
  if (found.lesson.phrasals) return phrasalLessonView(found);
  if (found.lesson.items) return grammarLessonView(mode, groupId, lessonId);
  return formsLessonView(found, data);
}

// Phrasal verbs -------------------------------------------------------------------

function phrasalLessonView({ group, lesson, key, backHref, nextHref }) {
  const container = el("div", {});
  const title = `${group.title} · ${lesson.title}`;
  const common = { key, backHref, backText: "Back to the lessons", nextHref };

  function sentences(hard) {
    runSentences(container, { ...common, items: lesson.items, title, hard, restart: () => sentences(hard) });
  }

  // The meanings in Spanish, to write the phrasal verb.
  function meanings() {
    runWords(container, {
      ...common,
      title: "Which phrasal verb means this?",
      restart: meanings,
      words: lesson.phrasals.map((phrasal) => ({ es: phrasal.es, en: [phrasal.verb] })),
    });
  }

  const easy = el("button", { class: "button", type: "button", onclick: () => sentences(false) }, "Easy mode");
  replace(
    container,
    el(
      "div",
      { class: "panel" },
      el("p", { class: "prompt-label" }, `Phrasal verbs with «${group.title.toLowerCase()}»`),
      el("h1", {}, lesson.title),
      el("p", {}, "Learn them first, then use them in sentences. The Spanish translation under each sentence tells you which one fits."),
      el(
        "details",
        { class: "study", open: true },
        el("summary", {}, `The ${lesson.phrasals.length} phrasal verbs of this lesson`),
        wordTable(lesson.phrasals.map((phrasal) => [el("strong", { lang: "en" }, phrasal.verb), el("span", { lang: "es" }, phrasal.es)]))
      ),
      el(
        "div",
        { class: "modes" },
        el("div", {}, easy, el("small", {}, "Complete the sentences by choosing the right phrasal verb.")),
        el("div", {}, el("button", { class: "button secondary", type: "button", onclick: () => sentences(true) }, "Hard mode"), el("small", {}, "Type the phrasal verb in the right form.")),
        el("div", {}, el("button", { class: "button secondary", type: "button", onclick: meanings }, "Meanings"), el("small", {}, "Write the phrasal verb that means each Spanish word."))
      )
    )
  );
  focusSoon(easy);
  return el("div", { class: "narrow" }, backLink(backHref, "Back to the lessons"), container);
}

// Verb forms ------------------------------------------------------------------------

function formsLessonView({ group, lesson, key, backHref, nextHref }, data) {
  const container = el("div", {});

  function collectForm(name, index) {
    return collectButton("verbs", verbFormId(name, lesson.tense, index), verbFormValue(data, name, lesson.tense, index), { small: true });
  }

  // A form answered wrong goes to the review, and leaves it once right without failing it here.
  const failedForms = new Set();
  function rememberForm(name, index, right) {
    const id = verbFormId(name, lesson.tense, index);
    if (right) {
      if (!failedForms.has(id)) clearMistake("verbs", id);
    } else {
      failedForms.add(id);
      addMistake("verbs", id, verbFormValue(data, name, lesson.tense, index));
    }
  }

  function start() {
    failedForms.clear();
    const queue = [...lesson.verbs];
    // Verbs to show again at the end, and each form missed at the first try, which is what the score counts.
    const failed = new Set();
    const missedForms = new Set();
    const totalForms = lesson.verbs.length * data.persons.length;
    let cleared = 0;

    function showVerb() {
      if (!queue.length) {
        replace(container, finishPanel({
          key,
          total: totalForms,
          failed: missedForms.size,
          failedRows: [...failed].map((name) => [
            `${name} (${data.verbs[name].es})`,
            data.verbs[name].forms[lesson.tense].map((form) => formOptions(form)[0]).join(", "),
          ]),
          backHref,
          backText: "Back to the lessons",
          nextHref,
          restart: start,
        }));
        return;
      }

      const name = queue[0];
      const verb = data.verbs[name];
      const forms = verb.forms[lesson.tense];
      const inputs = forms.map((_, index) => answerInput({
        id: `form-${index}`,
        onkeydown(event) {
          if (event.key === "Enter" && index < forms.length - 1 && !answered) {
            event.preventDefault();
            inputs[index + 1].focus();
          }
        },
      }));
      const rows = el("div", { class: "conjugation" });
      const fixes = forms.map(() => null);
      const collects = forms.map((_, index) => collectForm(name, index));
      function drawRows() {
        rows.replaceChildren(...forms.flatMap((_, index) => [
          el("label", { htmlFor: `form-${index}` }, data.persons[index]),
          inputs[index],
          collects[index],
          fixes[index],
        ]).filter(Boolean));
      }
      drawRows();

      const feedback = el("div", { "aria-live": "polite" });
      const check = el("button", { class: "button", type: "submit" }, "Check");
      const table = wordTable(forms.map((form, index) => [data.persons[index], form]));
      table.hidden = true;
      const hint = el("button", {
        class: "button secondary",
        type: "button",
        onclick() {
          table.hidden = !table.hidden;
          if (!table.hidden) {
            failed.add(name);
            forms.forEach((_, index) => missedForms.add(verbFormId(name, lesson.tense, index)));
          }
        },
      }, "Show the forms");

      let answered = false;
      function submit(event) {
        event.preventDefault();
        if (answered) {
          showVerb();
          return;
        }
        answered = true;
        queue.shift();
        hint.remove();
        table.hidden = true;

        let allRight = true;
        forms.forEach((form, index) => {
          const input = inputs[index];
          const result = checkAnswer(input.value, formOptions(form));
          rememberForm(name, index, result.ok);
          if (!result.ok) missedForms.add(verbFormId(name, lesson.tense, index));
          input.readOnly = true;
          input.classList.add(result.ok ? "right" : "wrong");
          if (!result.ok) {
            allRight = false;
            fixes[index] = el("div", { class: "fix", lang: "en" }, form);
          } else if (formOptions(form).length > 1) {
            fixes[index] = el("div", { class: "fix accent", lang: "en" }, `Both are right: ${form}`);
          }
        });
        drawRows();

        if (allRight) {
          cleared++;
          feedback.replaceChildren(el("div", { class: "feedback right" }, el("p", {}, el("strong", {}, "Well done!"))));
        } else {
          failed.add(name);
          queue.push(name);
          feedback.replaceChildren(el(
            "div",
            { class: "feedback wrong" },
            el("p", {}, "Look at the corrected forms. This verb will come back at the end.")
          ));
        }
        check.textContent = queue.length ? "Next" : "Finish";
        focusSoon(check);
      }

      replace(
        container,
        progressBar(cleared, lesson.verbs.length),
        el(
          "form",
          { class: "panel", onsubmit: submit },
          el("p", { class: "prompt-label" }, `${group.title} · ${lesson.title}`),
          el("p", { class: "prompt" }, el("span", { lang: "en" }, `to ${name}`), el("small", { class: "verb-meaning", lang: "es" }, ` (${verb.es})`)),
          rows,
          table,
          feedback,
          el("div", { class: "actions" }, check, hint)
        )
      );
      focusSoon(inputs[0]);
    }

    showVerb();
  }

  const begin = el("button", { class: "button", type: "button", onclick: start }, "Start");
  replace(
    container,
    el(
      "div",
      { class: "panel" },
      el("p", { class: "prompt-label" }, `Verb forms · ${group.title}`),
      el("h1", {}, lesson.title),
      el("p", { class: "rule" }, lesson.intro),
      el("p", {}, "For each verb, write the -ing form, the past simple and the past participle. A verb with any mistake comes back at the end until you get it right."),
      el(
        "details",
        { class: "study" },
        el("summary", {}, `See the ${lesson.verbs.length} verbs before you start`),
        wordTable(lesson.verbs.map((name) => [`${name} (${data.verbs[name].es})`, data.verbs[name].forms[lesson.tense].join(" · ")]))
      ),
      el("div", { class: "actions" }, begin)
    )
  );
  focusSoon(begin);
  return el("div", { class: "narrow" }, backLink(backHref, "Back to the lessons"), container);
}
