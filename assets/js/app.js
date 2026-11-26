import { achievementsView, buildAchievements, checkAchievements } from "./achievements.js";
import { dailyListView, drawDailyPanel } from "./daily.js";
import { showSplash, talkingDuck } from "./ducks.js";
import { crosswordListView, crosswordView } from "./modes/crosswords.js";
import { DUCK_TILES_TITLE, duckTilesGameView, duckTilesListView, duckTilesNewView, GAMES_CHANGED, gamesWaiting } from "./modes/ducktiles.js";
import { EXAM_TITLE, examAvailable, examDue, examView } from "./modes/exam.js";
import { grammarLessonView, grammarMode } from "./modes/grammar.js";
import { otherProfileView, profilePageView } from "./modes/profile.js";
import { SONGWRITER_TITLE, songWriterView } from "./modes/songwriter.js";
import { SPELLING_TITLE, spellingView } from "./modes/spelling.js";
import { verbLessonView, verbsMode } from "./modes/verbs.js";
import { collectionStudyView, collectionView } from "./modes/collection.js";
import { reviewView } from "./modes/review.js";
import { vocabularyLessonView, vocabularyMode } from "./modes/vocabulary.js";
import { startPlayTimer } from "./playtime.js";
import { activeProfile, bestScore, collectionSize, completedBy, crosswordState, isSyncFailing, mistakeCount, PROFILES, pullProgress, refreshOtherProfiles, selectProfile, startSync } from "./store.js";
import { avatar, catalogueView, el } from "./ui.js";

const app = document.getElementById("app");
const progressPanel = document.getElementById("panel-progress");
const dailyPanel = document.getElementById("panel-daily");
const PULL_LIMIT_MS = 4000;

// Relative URLs, because GitHub Pages serves the site under /TalkingDuckling/.
async function fetchJson(name) {
  const response = await fetch(`data/${name}.json`);
  if (!response.ok) throw new Error(`${name}: ${response.status}`);
  return response.json();
}

function countDone(mode, keep = () => true) {
  let done = 0;
  let total = 0;
  for (const group of mode.groups.filter(keep)) {
    for (const lesson of group.lessons) {
      total++;
      if (bestScore(`${mode.path}/${group.id}/${lesson.id}`) !== undefined) done++;
    }
  }
  return { done, total };
}

function lessonKeysOf(mode) {
  return mode.groups.flatMap((group) => group.lessons.map((lesson) => `${mode.path}/${group.id}/${lesson.id}`));
}

// Rounds down, so that 100% only appears when everything is really done.
function percentLabel(done, total) {
  if (done > 0 && done * 100 < total) return "<1%";
  return `${Math.floor((done * 100) / total)}%`;
}

// Returns the function that redraws the bars, so they can follow each saved lesson.
function buildProgressPanel(site) {
  const { lessonKeys, crosswordIds, total } = site.activities;
  const list = el("ul", { class: "standings" });

  function draw() {
    const active = activeProfile();
    list.replaceChildren(...PROFILES.map((profile) => {
      const done = completedBy(profile.id, lessonKeys, crosswordIds);
      const label = done === null ? "—" : percentLabel(done, total);
      return el(
        "li",
        { class: profile === active ? "current" : null },
        el(
          "a",
          {
            class: "standing-name",
            href: profile === active ? "#/profile" : `#/profile/${profile.id}`,
            title: profile === active ? "Your profile" : `See ${profile.name}'s profile`,
          },
          avatar(profile),
          el("span", { class: "standing-profile" }, profile.name),
          el("span", { class: "standing-percent" }, label)
        ),
        el(
          "div",
          {
            class: "standing-bar",
            role: "progressbar",
            "aria-label": `${profile.name}'s progress`,
            "aria-valuemin": 0,
            "aria-valuemax": total,
            "aria-valuenow": done ?? 0,
            title: done === null ? "No data for this profile yet" : `${done} of ${total} done`,
          },
          el("div", { style: `width: ${((done ?? 0) * 100) / total}%` })
        )
      );
    }));
  }

  progressPanel.replaceChildren(el("h2", {}, "Total progress"), list);
  return draw;
}

function homeView(site) {
  const { vocabulary, verbs, grammar, crosswords } = site;
  const card = (href, title, text, count) => el(
    "a",
    { class: "mode-card", href },
    el("h2", {}, title),
    el("p", {}, text),
    el("span", { class: "count" }, count)
  );
  const doneOf = ({ done, total }) => `${done} of ${total} done`;
  const isPhrasal = (group) => group.lessons.some((lesson) => lesson.items);
  const phrasal = countDone(verbs, isPhrasal);
  const forms = countDone(verbs, (group) => !isPhrasal(group));
  const pending = mistakeCount();
  const saved = collectionSize();

  return el(
    "div",
    {},
    el(
      "div",
      { class: "hero" },
      talkingDuck(),
      el(
        "div",
        {},
        el("h1", {}, "Learn English with the duckling"),
        el("p", { class: "lead" }, "Vocabulary, phrasal verbs, grammar and crosswords, from the simplest to the most daring.")
      )
    ),
    el(
      "div",
      { class: "mode-grid" },
      card("#/vocabulary", "Vocabulary", "Write in English the words we give you in Spanish.", doneOf(countDone(vocabulary))),
      card("#/verbs", "Verbs", "Phrasal verbs one base verb at a time, and the -ing form, past and participle of every verb.", `${phrasal.done + forms.done} of ${phrasal.total + forms.total} done`),
      card("#/grammar", "Grammar", "Complete sentences and finally understand tenses, conditionals and everything else.", doneOf(countDone(grammar))),
      card("#/crosswords", "Crosswords", `For the brave: ${crosswords.length} puzzles with new words.`, doneOf({
        done: crosswords.filter((puzzle) => crosswordState(puzzle.id).done).length,
        total: crosswords.length,
      })),
      card("#/spelling", SPELLING_TITLE, "Necessary or neccessary? Receive or recieve? Choose the right spelling.", `${site.spelling.length} words, 20 per round`),
      activeProfile().guest ? null : card("#/duck-tiles", DUCK_TILES_TITLE, "Make English words on the board and challenge the other profile.", "Games by turns"),
      examAvailable(site) ? card("#/exam", EXAM_TITLE, "A random exam of what you've already learnt in vocabulary, verbs and grammar. It's different every time.", "Play as often as you like") : null,
      activeProfile().guest ? null : card("#/collection", "My collection", "The words, verb forms and sentences you saved because you don't know them yet, to study whenever you like.", `${saved} saved`),
      el(
        "a",
        { class: "mode-card wip-card", href: "#/song-writer" },
        el("h2", {}, SONGWRITER_TITLE),
        el("p", {}, "Something musical is on its way."),
        el("span", { class: "count" }, "Work in progress")
      )
    ),
    examDue(site)
      ? el(
          "div",
          { class: "review-banner exam-banner" },
          el("span", {}, el("strong", {}, EXAM_TITLE), el("br"), "A short exam of what you've already learnt in vocabulary, verbs and grammar."),
          el("a", { class: "button", href: "#/exam" }, "Take the exam")
        )
      : null,
    pending
      ? el(
          "div",
          { class: "review-banner" },
          el("span", {}, `You have ${pending} ${pending === 1 ? "mistake" : "mistakes"} to review.`),
          el("a", { class: "button", href: "#/review" }, "Review")
        )
      : null
  );
}

function chooseProfileView(site) {
  const active = activeProfile();

  async function enter(id) {
    selectProfile(id);
    await pullWithLimit();
    refreshPanels(site);
    checkAchievements(site);
    if (location.hash.startsWith("#/switch-profile")) location.hash = "#/";
    else render(site);
  }

  const options = PROFILES.map((profile) => el(
    "button",
    {
      class: `profile-option${profile === active ? " current" : ""}`,
      type: "button",
      onclick: () => enter(profile.id),
    },
    avatar(profile),
    profile.name
  ));

  return el(
    "div",
    { class: "narrow" },
    el("h1", {}, "Who's playing?"),
    el("p", { class: "lead" }, "Each profile keeps its own progress, collection and achievements."),
    el("div", { class: "profile-grid" }, ...options)
  );
}

function closeProfileMenu() {
  document.getElementById("profile-dropdown").hidden = true;
  document.getElementById("profile-chip").setAttribute("aria-expanded", "false");
}

function setUpProfileMenu() {
  const chip = document.getElementById("profile-chip");
  const dropdown = document.getElementById("profile-dropdown");
  chip.addEventListener("click", (event) => {
    event.stopPropagation();
    dropdown.hidden = !dropdown.hidden;
    chip.setAttribute("aria-expanded", String(!dropdown.hidden));
  });
  document.addEventListener("click", closeProfileMenu);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !dropdown.hidden) {
      closeProfileMenu();
      chip.focus();
    }
  });
}

// The menu shows how many Duck Tiles games are waiting for this profile's move.
function updateDuckTilesBadge() {
  const link = document.getElementById("nav-duck-tiles");
  link.hidden = Boolean(activeProfile()?.guest);
  if (!activeProfile()) return;
  gamesWaiting().then((count) => {
    link.textContent = count ? `${DUCK_TILES_TITLE} (${count})` : DUCK_TILES_TITLE;
    link.classList.toggle("has-turns", count > 0);
  }).catch((error) => console.warn("Could not read the games", error));
}

function updateProfileChip() {
  const chip = document.getElementById("profile-chip");
  const profile = activeProfile();
  chip.hidden = !profile;
  document.getElementById("nav-collection").hidden = Boolean(profile?.guest);
  document.getElementById("nav-duck-tiles").hidden = Boolean(profile?.guest);
  chip.replaceChildren(...(profile ? [avatar(profile), profile.name] : []));
  if (profile && isSyncFailing()) {
    chip.append(el("span", {
      class: "sync-warning",
      title: "No connection: progress is saved in this browser and will sync when the connection returns",
    }, "⚠"));
  }
}

// A slow connection must not hold the page back: if the reply comes later, the
// progress is merged then and the page redraws.
function pullWithLimit() {
  return Promise.race([pullProgress(), new Promise((resolve) => setTimeout(resolve, PULL_LIMIT_MS))]);
}

// Lessons in progress, typed searches and games keep their state, so only other pages are redrawn.
function isSafeToRedraw() {
  const parts = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  return parts.length <= 1 && !["review", "exam", "spelling", "duck-tiles", "words-of-the-day", "profile", "switch-profile"].includes(parts[0]);
}

function updatePanels(site) {
  const visible = Boolean(activeProfile());
  progressPanel.hidden = !visible;
  dailyPanel.hidden = !visible;
  if (visible) {
    site.drawProgress();
    drawDailyPanel(dailyPanel, site.daily);
  }
}

function refreshPanels(site) {
  updatePanels(site);
  refreshOtherProfiles().then(() => updatePanels(site));
}

function guestCollectionView() {
  return el(
    "div",
    { class: "narrow" },
    el("h1", {}, "My collection"),
    el("p", { class: "lead" }, "Each profile has its own collection. Choose yours to save the words, verb forms and sentences you don't know."),
    el("a", { class: "button", href: "#/switch-profile" }, "Choose a profile")
  );
}

function notFoundView() {
  return el(
    "div",
    { class: "narrow" },
    el("h1", {}, "We couldn't find this page"),
    el("p", { class: "lead" }, "Maybe the lesson changed its name."),
    el("a", { class: "button", href: "#/" }, "Back to the start")
  );
}

function route(site, parts) {
  const [section, first, second] = parts;
  if (!activeProfile() || section === "switch-profile") return chooseProfileView(site);
  if (!section) return homeView(site);
  if (section === "profile" && first && first !== activeProfile().id) {
    const profile = PROFILES.find((candidate) => candidate.id === first);
    return profile ? otherProfileView(site, profile) : null;
  }
  if (section === "profile") {
    const { lessonKeys, crosswordIds, total } = site.activities;
    return profilePageView(site, { done: completedBy(activeProfile().id, lessonKeys, crosswordIds) ?? 0, total });
  }
  if (section === "achievements") return achievementsView(site);
  if (section === "review") return reviewView();
  if (section === "exam") return examView(site);
  if (section === "spelling") return spellingView(site.spelling);
  if (section === "song-writer") return songWriterView();
  if (section === "duck-tiles" && first === "new") return duckTilesNewView();
  if (section === "duck-tiles") return first ? duckTilesGameView(first) : duckTilesListView();
  if (section === "words-of-the-day") return dailyListView(site.daily);
  if (section === "collection" && activeProfile().guest) return guestCollectionView();
  if (section === "collection") return first ? collectionStudyView(first, second) : collectionView();
  if (section === "vocabulary") {
    return first ? vocabularyLessonView(site.vocabulary, first, second) : catalogueView(site.vocabulary);
  }
  if (section === "verbs") {
    return first ? verbLessonView(site.verbs, site.verbData, first, second) : catalogueView(site.verbs);
  }
  if (section === "grammar") {
    return first ? grammarLessonView(site.grammar, first, second) : catalogueView(site.grammar);
  }
  if (section === "crosswords") {
    return first ? crosswordView(site.crosswords, first) : crosswordListView(site.crosswords);
  }
  return null;
}

function render(site) {
  closeProfileMenu();
  const parts = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  const view = route(site, parts) ?? notFoundView();
  app.replaceChildren(view);
  updateProfileChip();
  updatePanels(site);
  window.scrollTo(0, 0);
  for (const link of document.querySelectorAll(".site-header nav a")) {
    if (link.getAttribute("href") === `#/${parts[0]}`) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  app.focus({ preventScroll: true });
}

async function main() {
  showSplash();
  try {
    const [vocabulary, verbData, grammar, crosswords, daily, spelling] = await Promise.all(
      ["vocabulary", "verbs", "grammar", "crosswords", "daily", "spelling"].map(fetchJson)
    );
    const site = {
      vocabulary: vocabularyMode(vocabulary),
      verbs: verbsMode(verbData),
      verbData,
      grammar: grammarMode(grammar),
      crosswords,
      daily,
      spelling,
    };
    const lessonKeys = [site.vocabulary, site.verbs, site.grammar].flatMap(lessonKeysOf);
    const crosswordIds = crosswords.map((puzzle) => puzzle.id);
    site.activities = { lessonKeys, crosswordIds, total: lessonKeys.length + crosswordIds.length };
    site.achievements = buildAchievements(site);
    site.drawProgress = buildProgressPanel(site);
    setUpProfileMenu();
    window.addEventListener("hashchange", () => {
      render(site);
      updateDuckTilesBadge();
    });
    window.addEventListener(GAMES_CHANGED, updateDuckTilesBadge);
    startPlayTimer();
    startSync({
      onProgressChange() {
        updatePanels(site);
        checkAchievements(site);
        if (isSafeToRedraw()) render(site);
      },
      onSyncChange: updateProfileChip,
      onSaved() {
        updatePanels(site);
        checkAchievements(site);
      },
    });
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible" && activeProfile()) {
        refreshPanels(site);
        updateDuckTilesBadge();
      }
    });
    await pullWithLimit();
    render(site);
    if (activeProfile()) refreshPanels(site);
    updateDuckTilesBadge();
    checkAchievements(site);
  } catch (error) {
    console.error(error);
    app.replaceChildren(el(
      "div",
      { class: "narrow" },
      el("h1", {}, "The content couldn't be loaded"),
      el("p", { class: "lead" }, "Check your connection and reload the page. If you opened the file directly, you need a local server: see the README.")
    ));
  }
}

main();
