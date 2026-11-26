import { achievementCounts } from "../achievements.js";
import { formatPlayTime } from "../playtime.js";
import { activeProfile, completedBy, profileDetails, refreshOtherProfiles, saveProfileDetails, savedProgress, totalPlayTime } from "../store.js";
import { avatar, backLink, el } from "../ui.js";

function heading(profile) {
  return el("div", { class: "profile-heading" }, avatar(profile), el("h1", {}, profile.name));
}

// `achievementsHref` is only given for the active profile, whose achievements page exists.
function progressPanel({ done, total, achievements, playTime, achievementsHref }) {
  const achievementsText = `Achievements: ${achievements.done} of ${achievements.total}`;
  return el(
    "div",
    { class: "panel profile-progress" },
    el(
      "p",
      {},
      el("strong", {}, `${done}/${total}`),
      " lessons and crosswords done"
    ),
    el(
      "div",
      {
        class: "standing-bar",
        role: "progressbar",
        "aria-label": "Total progress",
        "aria-valuemin": 0,
        "aria-valuemax": total,
        "aria-valuenow": done,
      },
      el("div", { style: `width: ${(done * 100) / total}%` })
    ),
    el("p", {}, achievementsHref ? el("a", { href: achievementsHref }, achievementsText) : achievementsText),
    el(
      "p",
      { title: "Only the time doing exercises counts, not the time with the site open" },
      "Time doing exercises: ",
      el("strong", {}, formatPlayTime(playTime))
    )
  );
}

export function profilePageView(site, { done, total }) {
  const profile = activeProfile();
  const details = profileDetails();
  const save = () => saveProfileDetails({ description: description.value, favoriteWord: favoriteWord.value });
  const description = el("textarea", {
    id: "profile-description",
    rows: 4,
    maxLength: 300,
    value: details.description,
    placeholder: "Tell us something about yourself",
    oninput: save,
  });
  const favoriteWord = el("input", {
    id: "profile-word",
    type: "text",
    maxLength: 40,
    value: details.favoriteWord,
    placeholder: "Your favourite English word",
    autocomplete: "off",
    spellcheck: false,
    oninput: save,
  });

  return el(
    "div",
    { class: "narrow" },
    heading(profile),
    progressPanel({
      done,
      total,
      achievements: achievementCounts(site),
      playTime: totalPlayTime(),
      achievementsHref: "#/achievements",
    }),
    el(
      "div",
      { class: "panel profile-fields" },
      el("label", { htmlFor: "profile-description" }, "Description"),
      description,
      el("label", { htmlFor: "profile-word" }, "Favourite word"),
      favoriteWord,
      el("p", { class: "muted" }, profile.guest
        ? "It saves automatically in this browser."
        : "It saves automatically. The other profile can see it too.")
    )
  );
}

// Another profile, only to look at: it shows what this device last read of it and
// redraws once the latest version arrives.
export function otherProfileView(site, profile) {
  const view = el("div", { class: "narrow" });

  function draw() {
    const saved = savedProgress(profile.id);
    const { lessonKeys, crosswordIds, total } = site.activities;
    const body = saved
      ? [
          progressPanel({
            done: completedBy(profile.id, lessonKeys, crosswordIds),
            total,
            achievements: achievementCounts(site, saved.achievements ?? {}),
            playTime: totalPlayTime(profile.id),
          }),
          el(
            "div",
            { class: "panel profile-fields" },
            el("h2", { class: "profile-field-name" }, "Description"),
            el("p", { class: `profile-value${saved.details.description ? "" : " muted"}` }, saved.details.description || "Nothing written yet."),
            el("h2", { class: "profile-field-name" }, "Favourite word"),
            el("p", { class: `profile-value${saved.details.favoriteWord ? "" : " muted"}`, lang: saved.details.favoriteWord ? "en" : null }, saved.details.favoriteWord || "None chosen yet.")
          ),
        ]
      : [el("p", { class: "lead" }, "There is no data for this profile in this browser yet. It appears once that profile plays here.")];
    view.replaceChildren(backLink("#/", "Back to the start"), heading(profile), ...body);
  }

  draw();
  refreshOtherProfiles().then(() => {
    if (view.isConnected) draw();
  });
  return view;
}
