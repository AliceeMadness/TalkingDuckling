import { addEarnedAchievements, activeProfile, bestScore, collectionSize, crosswordState, earnedAchievements, eventCount, playDays, totalPlayTime } from "./store.js";
import { el } from "./ui.js";

const TOAST_MS = 5000;
// Matches toast-out in styles.css: the next toast waits until this one has faded away.
const TOAST_FADE_MS = 400;
const TOAST_GAP_MS = 250;
const HOUR_MS = 3600000;

const keyOf = (mode, group, lesson) => `${mode.path}/${group.id}/${lesson.id}`;

// The lessons of a mode, optionally only those of some groups.
function lessonKeys(mode, keep = () => true) {
  return mode.groups.filter(keep).flatMap((group) => group.lessons.map((lesson) => keyOf(mode, group, lesson)));
}

// A share of a list counts as reached only if the list has something in it.
function reachedShare(done, total, percent) {
  return total > 0 && done * 100 >= percent * total;
}

function doneLessons(keys) {
  return keys.filter((key) => bestScore(key) !== undefined).length;
}

function donePuzzles(puzzles) {
  return puzzles.filter((puzzle) => crosswordState(puzzle.id).done).length;
}

function lessonGoal(id, title, description, keys, percent = 100) {
  return { id, title, description, reached: () => reachedShare(doneLessons(keys), keys.length, percent) };
}

function puzzleGoal(id, title, description, puzzles, percent = 100) {
  return { id, title, description, reached: () => reachedShare(donePuzzles(puzzles), puzzles.length, percent) };
}

// Anything counted, reached once `value()` gets to `target`.
function countGoal(id, title, description, value, target) {
  return { id, title, description, reached: () => value() >= target };
}

// The longest run of days played one after another.
function longestStreak() {
  const days = playDays().map((day) => Date.parse(`${day}T00:00:00Z`) / 86400000).sort((a, b) => a - b);
  let best = 0;
  let run = 0;
  days.forEach((day, index) => {
    run = index > 0 && day - days[index - 1] === 1 ? run + 1 : 1;
    best = Math.max(best, run);
  });
  return best;
}

export function buildAchievements(site) {
  const { vocabulary, verbs, grammar, crosswords } = site;
  const isPhrasal = (group) => group.lessons.some((lesson) => lesson.items);
  const vocabularyKeys = lessonKeys(vocabulary);
  const phrasalKeys = lessonKeys(verbs, isPhrasal);
  const formKeys = lessonKeys(verbs, (group) => !isPhrasal(group));
  const grammarKeys = lessonKeys(grammar);
  const allKeys = [...vocabularyKeys, ...phrasalKeys, ...formKeys, ...grammarKeys];
  const total = allKeys.length + crosswords.length;
  const atLevel = (mode, level, keep = () => true) => lessonKeys(mode, (group) => group.level === level && keep(group));
  const overall = (id, title, percent) => ({
    id,
    title,
    description: `Complete ${percent}% of the whole app.`,
    reached: () => reachedShare(doneLessons(allKeys) + donePuzzles(crosswords), total, percent),
  });
  const puzzlesOf = (level) => crosswords.filter((puzzle) => puzzle.level === level);
  const perfect = (keys) => keys.filter((key) => bestScore(key) === 100).length;
  const streak = (id, title, days) => countGoal(id, title, `Do exercises ${days} days in a row.`, longestStreak, days);
  const daysPlayed = (id, title, days) => countGoal(id, title, `Do exercises on ${days} different days.`, () => playDays().length, days);
  const hours = (id, title, count) => countGoal(id, title, `Do exercises for ${count} ${count === 1 ? "hour" : "hours"} in total.`, () => totalPlayTime() / HOUR_MS, count);
  const lessonsDone = (id, title, count) => countGoal(id, title, `Complete ${count} ${count === 1 ? "lesson" : "lessons"} of vocabulary, verbs or grammar.`, () => doneLessons(allKeys), count);
  const lessonsPerfect = (id, title, count) => countGoal(id, title, `Score 100% in ${count} ${count === 1 ? "lesson" : "lessons"}.`, () => perfect(allKeys), count);
  const allPerfect = (id, title, what, keys) => ({ id, title, description: `Score 100% in every ${what} lesson.`, reached: () => keys.length > 0 && perfect(keys) === keys.length });

  return [
    {
      title: "Vocabulary",
      items: [
        lessonGoal("vocabulary-1", "Vocabulary apprentice", "Complete every beginner vocabulary lesson.", atLevel(vocabulary, 1)),
        lessonGoal("vocabulary-2", "Word collector", "Complete every intermediate vocabulary lesson.", atLevel(vocabulary, 2)),
        lessonGoal("vocabulary-3", "Word wizard", "Complete every advanced vocabulary lesson.", atLevel(vocabulary, 3)),
        lessonGoal("vocabulary-4", "Walking dictionary", "Complete every expert vocabulary lesson.", atLevel(vocabulary, 4)),
        lessonGoal("vocabulary-25", "I know a few words", "Complete 25% of the vocabulary.", vocabularyKeys, 25),
        lessonGoal("vocabulary-50", "Half a dictionary", "Complete 50% of the vocabulary.", vocabularyKeys, 50),
        lessonGoal("vocabulary-75", "I thought it ended here", "Complete 75% of the vocabulary.", vocabularyKeys, 75),
        lessonGoal("vocabulary-100", "First name Vocabulary, surname English", "Complete all the vocabulary.", vocabularyKeys),
      ],
    },
    {
      title: "Phrasal verbs",
      items: [
        lessonGoal("phrasal-1", "Getting up and going out", "Complete every beginner phrasal verb lesson.", atLevel(verbs, 1, isPhrasal)),
        lessonGoal("phrasal-2", "Carrying on", "Complete every intermediate phrasal verb lesson.", atLevel(verbs, 2, isPhrasal)),
        lessonGoal("phrasal-3", "Standing out", "Complete every advanced phrasal verb lesson.", atLevel(verbs, 3, isPhrasal)),
        lessonGoal("phrasal-4", "Living up to it", "Complete every expert phrasal verb lesson.", atLevel(verbs, 4, isPhrasal)),
        lessonGoal("phrasal-25", "Don't give up!", "Complete 25% of the phrasal verbs.", phrasalKeys, 25),
        lessonGoal("phrasal-50", "Halfway through", "Complete 50% of the phrasal verbs.", phrasalKeys, 50),
        lessonGoal("phrasal-75", "THERE'S MORE?!", "Complete 75% of the phrasal verbs.", phrasalKeys, 75),
        lessonGoal("phrasal-100", "I figured it all out", "Complete all the phrasal verbs.", phrasalKeys),
      ],
    },
    {
      title: "Verb forms",
      items: [
        lessonGoal("forms-1", "Walked, talked, played", "Complete every beginner verb forms lesson.", atLevel(verbs, 1, (group) => !isPhrasal(group))),
        lessonGoal("forms-2", "Stopping, stopped", "Complete every intermediate verb forms lesson.", atLevel(verbs, 2, (group) => !isPhrasal(group))),
        lessonGoal("forms-3", "Sang, sung, swum", "Complete every advanced verb forms lesson.", atLevel(verbs, 3, (group) => !isPhrasal(group))),
        lessonGoal("forms-4", "Arisen and awoken", "Complete every expert verb forms lesson.", atLevel(verbs, 4, (group) => !isPhrasal(group))),
        lessonGoal("forms-100", "Irregular, but mine", "Complete all the verb forms.", formKeys),
      ],
    },
    {
      title: "Grammar",
      items: [
        lessonGoal("grammar-1", "Grammar apprentice", "Complete every beginner grammar lesson.", atLevel(grammar, 1)),
        lessonGoal("grammar-2", "Grammar connoisseur", "Complete every intermediate grammar lesson.", atLevel(grammar, 2)),
        lessonGoal("grammar-3", "Grammar sage", "Complete every advanced grammar lesson.", atLevel(grammar, 3)),
        lessonGoal("grammar-4", "Never have I seen such grammar", "Complete every expert grammar lesson.", atLevel(grammar, 4)),
        lessonGoal("grammar-50", "Half the rules, all the fun", "Complete 50% of the grammar.", grammarKeys, 50),
        lessonGoal("grammar-100", "Grammar royalty", "Complete all the grammar.", grammarKeys),
      ],
    },
    {
      title: "Crosswords",
      items: [
        puzzleGoal("crosswords-1", "Crossword apprentice", "Solve every easy crossword.", puzzlesOf(1)),
        puzzleGoal("crosswords-2", "Crossword connoisseur", "Solve every medium crossword.", puzzlesOf(2)),
        puzzleGoal("crosswords-3", "Crossword sage", "Solve every hard crossword.", puzzlesOf(3)),
        puzzleGoal("crosswords-50", "I like crosswords", "Solve 50% of the crosswords.", crosswords, 50),
        puzzleGoal("crosswords-100", "Crossword royalty", "Solve every crossword, and ask for more.", crosswords),
      ],
    },
    {
      title: "My collection",
      items: [
        countGoal("collection-1", "I like this word", "Add something to your collection.", collectionSize, 1),
        countGoal("collection-10", "Into the notebook", "Have 10 things in your collection.", collectionSize, 10),
        countGoal("collection-50", "Collecting words like stamps", "Have 50 things in your collection.", collectionSize, 50),
        countGoal("collection-100", "I really didn't know that one", "Have 100 things in your collection.", collectionSize, 100),
        countGoal("collection-250", "My collection has a collection", "Have 250 things in your collection.", collectionSize, 250),
      ],
    },
    {
      title: "Keeping it up",
      items: [
        streak("streak-2", "I'm back!", 2),
        streak("streak-3", "This is serious", 3),
        streak("streak-7", "A whole week", 7),
        streak("streak-14", "Two weeks without missing a day", 14),
        streak("streak-30", "A month without skipping a day", 30),
        streak("streak-100", "A hundred days in a row: this is an addiction", 100),
        daysPlayed("days-10", "Ten days of English", 10),
        daysPlayed("days-50", "Fifty days and counting", 50),
        daysPlayed("days-100", "A hundred duckling days", 100),
        daysPlayed("days-365", "A year of English", 365),
      ],
    },
    {
      title: "Play time",
      items: [
        hours("hours-1", "Just a little hour", 1),
        hours("hours-5", "I've been here a while", 5),
        hours("hours-10", "Ten hours of quacking", 10),
        hours("hours-24", "A whole day speaking English", 24),
        hours("hours-50", "This is practically a master's degree", 50),
        hours("hours-100", "A hundred hours: you are the duckling now", 100),
        countGoal("night", "Night owl duckling", "Do exercises between midnight and five in the morning.", () => eventCount("night"), 1),
        countGoal("early-morning", "The early bird catches the worm", "Do exercises between five and seven in the morning.", () => eventCount("earlyMorning"), 1),
      ],
    },
    {
      title: "Lessons",
      items: [
        lessonsDone("lessons-1", "The first step", 1),
        lessonsDone("lessons-10", "Warming up", 10),
        lessonsDone("lessons-50", "Nothing can stop me now", 50),
        lessonsDone("lessons-100", "A hundred lessons and rising", 100),
        lessonsDone("lessons-250", "This is a marathon", 250),
        lessonsDone("lessons-300", "Three hundred and still quacking", 300),
      ],
    },
    {
      title: "At 100%",
      items: [
        lessonsPerfect("perfect-1", "My first 100%", 1),
        lessonsPerfect("perfect-10", "Ten out of ten", 10),
        lessonsPerfect("perfect-25", "Not a single mistake", 25),
        lessonsPerfect("perfect-50", "Perfectionist", 50),
        lessonsPerfect("perfect-100", "A hundred times perfect", 100),
        lessonsPerfect("perfect-250", "This is an obsession", 250),
        allPerfect("perfect-vocabulary", "Dictionary with legs", "vocabulary", vocabularyKeys),
        allPerfect("perfect-phrasal", "I look up to myself", "phrasal verb", phrasalKeys),
        allPerfect("perfect-forms", "I conjugate in my sleep", "verb forms", formKeys),
        allPerfect("perfect-grammar", "Not a comma out of place", "grammar", grammarKeys),
      ],
    },
    {
      title: "Exam and Tricky Spelling",
      items: [
        countGoal("exam-1", "I didn't forget anything... I think", "Finish a «Don't forget what you've learnt» exam.", () => eventCount("exams"), 1),
        countGoal("exam-10", "Exam after exam", "Finish 10 exams.", () => eventCount("exams"), 10),
        countGoal("exam-perfect", "Memory like an elephant", "Get every question of an exam right at the first try.", () => eventCount("perfectExams"), 1),
        countGoal("spelling-1", "Spell it out", "Finish a round of Tricky Spelling.", () => eventCount("spelling"), 1),
        countGoal("spelling-10", "Necessary with one c", "Finish 10 rounds of Tricky Spelling.", () => eventCount("spelling"), 10),
        countGoal("spelling-50", "Human spellchecker", "Finish 50 rounds of Tricky Spelling.", () => eventCount("spelling"), 50),
        countGoal("spelling-perfect", "Not a letter out of place", "Get all 20 words of a Tricky Spelling round right at the first try.", () => eventCount("perfectSpelling"), 1),
        countGoal("spelling-perfect-10", "Spelling bee champion", "Finish 10 perfect rounds of Tricky Spelling.", () => eventCount("perfectSpelling"), 10),
      ],
    },
    {
      title: "The whole app",
      items: [
        overall("total-25", "The best in my house (not counting the dog)", 25),
        overall("total-50", "I think I could live in London now", 50),
        overall("total-75", "English is mine", 75),
        overall("total-100", "I can call myself an English speaker", 100),
      ],
    },
    {
      title: "Epic achievement",
      items: [
        {
          id: "epic",
          epic: true,
          title: "When is English 2 coming out??",
          description: "Score 100% in every lesson and solve every crossword.",
          reached: () => allKeys.every((key) => bestScore(key) === 100) && donePuzzles(crosswords) === crosswords.length,
        },
      ],
    },
  ];
}

// Toasts ------------------------------------------------------------------------

const queue = [];
let showing = false;

function showNextToast() {
  const achievement = queue.shift();
  if (!achievement) {
    showing = false;
    return;
  }
  showing = true;
  let timer = null;
  let closing = false;
  const toast = el(
    "button",
    {
      class: "achievement-toast",
      type: "button",
      "aria-label": `Close: ${achievement.title}`,
      onclick: close,
    },
    el("span", { class: "achievement-toast-label" }, achievement.epic ? "Epic achievement" : "Achievement unlocked"),
    el("strong", {}, achievement.title),
    el("span", {}, achievement.description)
  );

  function close() {
    if (closing) return;
    closing = true;
    clearTimeout(timer);
    toast.classList.add("leaving");
    setTimeout(() => {
      toast.remove();
      setTimeout(showNextToast, TOAST_GAP_MS);
    }, TOAST_FADE_MS);
  }

  document.getElementById("achievement-toasts").append(toast);
  timer = setTimeout(close, TOAST_MS);
}

function announce(achievements) {
  queue.push(...achievements);
  if (!showing) showNextToast();
}

// Achievements stay earned for good, even if adding lessons later lowers a percentage.
// The first check of a profile records what it had already reached, without announcing it.
export function checkAchievements(site) {
  if (!activeProfile()) return;
  const all = site.achievements.flatMap((group) => group.items);
  const earned = earnedAchievements();
  const fresh = all.filter((achievement) => !earned?.[achievement.id] && achievement.reached());
  if (earned === null) {
    addEarnedAchievements(fresh.map((achievement) => achievement.id));
  } else if (fresh.length) {
    addEarnedAchievements(fresh.map((achievement) => achievement.id));
    announce(fresh);
  }
}

// `earned` defaults to the active profile's, and can be another profile's to show it.
export function achievementCounts(site, earned = earnedAchievements() ?? {}) {
  const all = site.achievements.flatMap((group) => group.items);
  return { done: all.filter((achievement) => earned[achievement.id]).length, total: all.length };
}

export function achievementsView(site) {
  const earned = earnedAchievements() ?? {};
  const { done, total } = achievementCounts(site);
  return el(
    "div",
    {},
    el("h1", {}, "Achievements"),
    el("p", { class: "lead" }, `You have ${done} of ${total} achievements.`),
    ...site.achievements.map((group) => el(
      "section",
      { class: "achievement-section" },
      el("h2", {}, group.title),
      el(
        "ul",
        { class: "achievement-list" },
        ...group.items.map((achievement) => el(
          "li",
          { class: `achievement${earned[achievement.id] ? " earned" : ""}${achievement.epic ? " epic" : ""}` },
          el("strong", {}, achievement.title),
          el("span", {}, achievement.description)
        ))
      )
    ))
  );
}
