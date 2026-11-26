// Song Writer: a section still being designed. For now it only says so.
import { talkingDuck } from "../ducks.js";
import { backLink, el } from "../ui.js";

export const SONGWRITER_TITLE = "Song Writer";

export function songWriterView() {
  return el(
    "div",
    { class: "narrow" },
    backLink("#/", "Back to the start"),
    el(
      "div",
      { class: "panel wip" },
      el("span", { class: "wip-badge" }, "Work in progress"),
      el("h1", {}, SONGWRITER_TITLE),
      el("p", { class: "lead" }, "Something musical is being composed here. Come back soon!"),
      talkingDuck()
    )
  );
}
