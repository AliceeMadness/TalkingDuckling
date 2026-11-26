// Duck Tiles: a word board game played by turns between the profiles. Without the online
// database, games are played on one device, passing it from one player to the other: each
// player's tiles stay hidden until they ask to see them. The rules are in ../ducktiles/rules.js.
import { unknownWords } from "../ducktiles/dictionary.js";
import { deleteLocalGame, GameChanged, listGames, readGame, sharedGames, writeGame } from "../ducktiles/games.js";
import {
  BLANK, CENTER, LETTERS, PREMIUM, PREMIUM_LABELS, SIZE, activePlayers, canSwap, currentPlayer, evaluate,
  newGame, passMove, playMove, RACK_SIZE, resignMove, shuffled, SWAP_MIN, swapMove, value,
} from "../ducktiles/rules.js";
import { activeProfile, PROFILES } from "../store.js";
import { avatar, backLink, el, focusSoon, replace } from "../ui.js";

export const DUCK_TILES_TITLE = "Duck Tiles";
const POLL_MS = 8000;
const FINISHED_SHOWN = 10;
const MAX_RIVALS = 3;

const profileOf = (id) => PROFILES.find((profile) => profile.id === id) ?? { id, name: id, color: "#ddd", duck: "assets/img/duckling.svg" };
const nameOf = (id) => profileOf(id).name;
const isMine = (game, me) => game.players.includes(me);
// Tells the menu to count the waiting games again after a move.
export const GAMES_CHANGED = "ducktiles-changed";
const announceChange = () => window.dispatchEvent(new Event(GAMES_CHANGED));
const myTurn = (game, me) => !game.over && currentPlayer(game) === me;

// How many games are waiting for the active profile, for the menu.
export async function gamesWaiting() {
  const me = activeProfile();
  if (!me || me.guest) return 0;
  const games = await listGames();
  return games.filter((game) => isMine(game, me.id) && myTurn(game, me.id)).length;
}

function unavailable() {
  if (!activeProfile()?.guest) return null;
  return el(
    "div",
    { class: "narrow" },
    el("h1", {}, DUCK_TILES_TITLE),
    el("p", { class: "lead" }, "Games are played between profiles. Choose yours to challenge the others."),
    el("a", { class: "button", href: "#/switch-profile" }, "Choose a profile")
  );
}

// `me` is the profile looking at the list or the game.
function statusOf(game, me) {
  if (game.over) {
    const winners = game.winners ?? [];
    if (winners.includes(me)) return winners.length > 1 ? "Finished: it's a draw!" : "Finished: you won!";
    return `Finished: ${winners.map(nameOf).join(" and ")} won`;
  }
  if (game.resigned.includes(me)) return "You resigned from this game";
  return myTurn(game, me) ? "It's your turn!" : `Waiting for ${nameOf(currentPlayer(game))}`;
}

function scoreList(game, me) {
  return el(
    "ul",
    { class: "pb-scores" },
    ...game.players.map((player) => el(
      "li",
      {
        class: [
          !game.over && currentPlayer(game) === player ? "turn" : "",
          game.resigned.includes(player) ? "resigned" : "",
          player === me ? "me" : "",
        ].filter(Boolean).join(" ") || null,
      },
      avatar(profileOf(player)),
      el("span", { class: "pb-name" }, nameOf(player)),
      el("strong", {}, String(game.scores[player]))
    ))
  );
}

function rulesText() {
  return `Make English words on the board, taking turns. Squares marked L×2 and L×3 multiply a letter, and W×2 and W×3 the whole word. Each player has ${RACK_SIZE} tiles, and using 7 or more in one move earns 50 extra points.`;
}

// List ------------------------------------------------------------------------

export function duckTilesListView() {
  const blocked = unavailable();
  if (blocked) return blocked;
  const me = activeProfile().id;
  const list = el("div", {}, el("p", { class: "loading" }, "Loading games…"));

  listGames().then((games) => {
    const mine = games.filter((game) => isMine(game, me)).sort((a, b) => b.updatedAt - a.updatedAt);
    const waiting = mine.filter((game) => myTurn(game, me));
    const others = mine.filter((game) => !game.over && !myTurn(game, me));
    const finished = mine.filter((game) => game.over).slice(0, FINISHED_SHOWN);
    const card = (game) => el(
      "a",
      { class: `pb-game-card${myTurn(game, me) ? " your-turn" : ""}`, href: `#/duck-tiles/${game.id}` },
      el("span", { class: "pb-status" }, statusOf(game, me)),
      scoreList(game, me)
    );
    const section = (title, items, empty) => el(
      "section",
      { class: "pb-section" },
      el("h2", {}, title),
      items.length ? el("div", { class: "pb-game-grid" }, ...items.map(card)) : el("p", { class: "muted" }, empty)
    );
    replace(
      list,
      section("Your turn", waiting, "No game is waiting for you."),
      section(sharedGames ? "Waiting for the others" : "The other player's turn", others, "None."),
      finished.length ? section("Finished", finished, "") : null
    );
  }).catch((error) => {
    console.error(error);
    replace(list, el("p", { class: "feedback wrong" }, "The games couldn't be loaded."));
  });

  return el(
    "div",
    { class: "palabreiro" },
    el("h1", {}, DUCK_TILES_TITLE),
    el("p", { class: "lead" }, rulesText()),
    sharedGames ? null : el("p", { class: "muted" }, "For now, games are played on this device: when it's the other player's turn, pass them the phone or the computer."),
    el("div", { class: "actions" }, el("a", { class: "button", href: "#/duck-tiles/new" }, "New game")),
    list
  );
}

// New game ----------------------------------------------------------------------

export function duckTilesNewView() {
  const blocked = unavailable();
  if (blocked) return blocked;
  const me = activeProfile().id;
  const chosen = new Set();
  const error = el("p", { class: "feedback wrong", hidden: true, "aria-live": "polite" });
  const start = el("button", { class: "button", type: "submit", disabled: true }, "Start the game");

  const options = PROFILES.filter((profile) => profile.id !== me).map((profile) => {
    const button = el("button", {
      class: "profile-option",
      type: "button",
      "aria-pressed": "false",
      onclick() {
        if (chosen.has(profile.id)) chosen.delete(profile.id);
        else chosen.add(profile.id);
        button.setAttribute("aria-pressed", String(chosen.has(profile.id)));
        button.classList.toggle("chosen", chosen.has(profile.id));
        start.disabled = chosen.size === 0;
        // Up to four players: once three rivals are chosen, the others wait.
        for (const option of options) {
          option.disabled = chosen.size >= MAX_RIVALS && option.getAttribute("aria-pressed") !== "true";
        }
      },
    }, avatar(profile), profile.name);
    return button;
  });

  async function create(event) {
    event.preventDefault();
    if (!chosen.size) return;
    start.disabled = true;
    const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    try {
      await writeGame(newGame(id, [me, ...chosen]), null);
      announceChange();
      location.hash = `#/duck-tiles/${id}`;
    } catch (failure) {
      console.error(failure);
      error.textContent = "The game couldn't be created.";
      error.hidden = false;
      start.disabled = false;
    }
  }

  return el(
    "div",
    { class: "narrow" },
    backLink("#/duck-tiles", "Back to the games"),
    el(
      "form",
      { class: "panel", onsubmit: create },
      el("h1", {}, "New game"),
      el("p", {}, `Choose who you're playing against. The order of the turns is drawn at random.`),
      el("div", { class: "profile-grid" }, ...options),
      error,
      el("div", { class: "actions" }, start)
    )
  );
}

// Game ------------------------------------------------------------------------------

function describeMove(move) {
  const who = nameOf(move.player);
  if (move.kind === "play") {
    const bonus = move.bonus ? ` (including ${move.bonus} for using 7 tiles or more)` : "";
    return `${who}: ${move.words.map((word) => word.toUpperCase()).join(", ")} · +${move.score}${bonus}`;
  }
  if (move.kind === "swap") return `${who} swapped ${move.count} ${move.count === 1 ? "tile" : "tiles"}`;
  if (move.kind === "resign") return `${who} resigned`;
  return `${who} passed`;
}

function tileFace(tile, extraClass = "") {
  const blank = tile === BLANK || tile !== tile.toLowerCase();
  return el(
    "span",
    { class: `pb-tile${blank ? " blank" : ""}${extraClass}` },
    el("span", { class: "pb-letter" }, tile === BLANK ? "" : tile.toUpperCase()),
    el("span", { class: "pb-points" }, tile === BLANK || blank ? "" : String(value(tile)))
  );
}

export function duckTilesGameView(gameId) {
  const blocked = unavailable();
  if (blocked) return blocked;
  const viewer = activeProfile().id;
  const root = el("div", { class: "palabreiro" }, backLink("#/duck-tiles", "Back to the games"));
  const body = el("div", {}, el("p", { class: "loading" }, "Loading the game…"));
  root.append(body);

  let game = null;
  let version = null;
  let me = viewer;          // who is playing now: on a shared device, whoever's turn it is
  let revealed = sharedGames; // on a shared device, the tiles stay hidden until their owner asks
  let rack = [];            // this player's tiles in the order shown, which they can shuffle
  let pending = [];         // [{ index, slot, tile }]: tiles put on the board this turn
  let selected = null;      // the rack slot chosen to place next
  let swapping = null;      // a Set of rack slots while choosing tiles to swap
  let choosingBlank = null; // the board square waiting for the blank's letter
  let busy = false;
  let message = null;

  function resetTurn() {
    const before = me;
    me = !sharedGames && !game.over && game.players.includes(viewer) ? currentPlayer(game) : viewer;
    if (!sharedGames && me !== before) revealed = false;
    rack = [...(game.racks[me] ?? [])];
    pending = [];
    selected = null;
    swapping = null;
    choosingBlank = null;
  }

  async function load() {
    const found = await readGame(gameId);
    if (!found) {
      replace(body, el("p", { class: "lead" }, "This game doesn't exist."));
      return false;
    }
    ({ game, version } = found);
    me = null;
    resetTurn();
    return true;
  }

  // Reads the game again, applies a move made by this player and saves it, unless someone
  // saved the game in between.
  async function act(move) {
    if (busy) return;
    busy = true;
    message = null;
    draw();
    try {
      const latest = await readGame(gameId);
      if (latest.version !== version || latest.game.over || currentPlayer(latest.game) !== me) throw new GameChanged();
      move(latest.game);
      version = await writeGame(latest.game, latest.version);
      game = latest.game;
      announceChange();
      resetTurn();
    } catch (error) {
      if (error instanceof GameChanged) {
        await load();
        message = { kind: "wrong", text: "The game changed while you were playing. This is the new version." };
      } else {
        console.error(error);
        message = { kind: "wrong", text: "The move couldn't be saved. Please try again." };
      }
    }
    busy = false;
    draw();
  }

  async function submitPlay() {
    const placed = pending.map(({ index, tile }) => ({ index, tile }));
    const result = evaluate(game.board, placed);
    if (result.error) return;
    busy = true;
    message = { kind: "note", text: "Checking the words in the dictionary…" };
    draw();
    let unknown;
    try {
      unknown = await unknownWords(result.words.map((word) => word.word));
    } catch (error) {
      console.error(error);
      busy = false;
      message = { kind: "wrong", text: "The dictionary couldn't be downloaded. Check your connection." };
      draw();
      return;
    }
    busy = false;
    if (unknown.length) {
      message = {
        kind: "wrong",
        text: `${unknown.length === 1 ? "This word isn't" : "These words aren't"} in the dictionary: ${unknown.map((word) => word.toUpperCase()).join(", ")}.`,
      };
      draw();
      return;
    }
    await act((latest) => playMove(latest, me, placed, evaluate(latest.board, placed)));
  }

  function placeAt(index, tile) {
    pending.push({ index, slot: selected, tile });
    selected = null;
    choosingBlank = null;
    draw();
  }

  // Tiles can be dragged with a mouse or a finger: the tile follows the pointer and lands on
  // the square under it. A press that doesn't move is a tap, handled by the click handlers.
  let drag = null;
  let justDragged = false;

  function squareAt(x, y) {
    return document.elementFromPoint(x, y)?.closest(".pb-square") ?? null;
  }

  function startDrag(event, source) {
    if (busy || swapping || !revealed || !myTurn(game, me) || event.button > 0) return;
    drag = { source, x: event.clientX, y: event.clientY, ghost: null, over: null };
    window.addEventListener("pointermove", moveDrag, { passive: false });
    window.addEventListener("pointerup", endDrag);
    window.addEventListener("pointercancel", stopDrag);
  }

  function moveDrag(event) {
    if (!drag) return;
    if (!drag.ghost) {
      if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 6) return;
      drag.ghost = el("div", { class: "pb-ghost", "aria-hidden": "true" }, tileFace(drag.source.tile));
      document.body.append(drag.ghost);
      choosingBlank = null;
    }
    event.preventDefault();
    drag.ghost.style.left = `${event.clientX}px`;
    drag.ghost.style.top = `${event.clientY}px`;
    const over = squareAt(event.clientX, event.clientY);
    if (over !== drag.over) {
      drag.over?.classList.remove("drop");
      over?.classList.add("drop");
      drag.over = over;
    }
  }

  function stopDrag() {
    window.removeEventListener("pointermove", moveDrag);
    window.removeEventListener("pointerup", endDrag);
    window.removeEventListener("pointercancel", stopDrag);
    drag?.ghost?.remove();
    drag?.over?.classList.remove("drop");
    const current = drag;
    drag = null;
    return current;
  }

  function endDrag(event) {
    const current = stopDrag();
    if (!current?.ghost) return;
    justDragged = true;
    setTimeout(() => { justDragged = false; }, 0);
    const square = squareAt(event.clientX, event.clientY);
    const index = square ? Number(square.dataset.index) : null;
    const free = index !== null && game.board[index] === "." && !pending.some((tile) => tile.index === index);
    const { source } = current;
    if (source.pending) {
      // A tile already put down this turn moves to another square, or back to the rack.
      if (free) source.pending.index = index;
      else if (!square) pending.splice(pending.indexOf(source.pending), 1);
      draw();
      return;
    }
    if (!free) return;
    selected = source.slot;
    if (rack[selected] === BLANK) {
      choosingBlank = index;
      draw();
      return;
    }
    placeAt(index, rack[selected]);
  }

  function clickSquare(index) {
    if (justDragged || busy || !revealed || !myTurn(game, me)) return;
    const own = pending.findIndex((tile) => tile.index === index);
    if (own >= 0) {
      pending.splice(own, 1);
      choosingBlank = null;
      draw();
      return;
    }
    if (game.board[index] !== "." || selected === null || swapping) return;
    if (rack[selected] === BLANK) {
      choosingBlank = index;
      draw();
      return;
    }
    placeAt(index, rack[selected]);
  }

  function clickRack(slot) {
    if (justDragged || busy) return;
    if (swapping) {
      if (swapping.has(slot)) swapping.delete(slot);
      else swapping.add(slot);
    } else {
      selected = selected === slot ? null : slot;
      choosingBlank = null;
    }
    draw();
  }

  // On a shared device, the next player has to take the device before seeing their tiles.
  function handOver() {
    const show = el("button", { class: "button", type: "button", onclick() { revealed = true; draw(); } }, `I'm ${nameOf(me)}: show my tiles`);
    focusSoon(show);
    return el(
      "div",
      { class: "panel pb-handover" },
      avatar(profileOf(me)),
      el("p", { class: "prompt" }, `${nameOf(me)}'s turn`),
      el("p", { class: "muted" }, `Pass the device to ${nameOf(me)}. The tiles stay hidden until then.`),
      el("div", { class: "actions" }, show)
    );
  }

  function draw() {
    const turn = myTurn(game, me);
    const playing = game.players.includes(me) && !game.resigned.includes(me);
    const hidden = playing && !game.over && !revealed;
    const used = new Set(pending.map((tile) => tile.slot));
    const preview = pending.length ? evaluate(game.board, pending.map(({ index, tile }) => ({ index, tile }))) : null;

    const squares = [];
    for (let index = 0; index < SIZE * SIZE; index++) {
      const placedTile = game.board[index] !== "." ? game.board[index] : null;
      const mine = pending.find((tile) => tile.index === index);
      const premium = PREMIUM[index];
      const label = placedTile || mine?.tile
        ? (placedTile ?? mine.tile).toUpperCase()
        : premium ? PREMIUM_LABELS[premium] : "empty";
      squares.push(el(
        "button",
        {
          type: "button",
          class: [
            "pb-square",
            premium ? `pb-${premium}` : "",
            index === CENTER ? "pb-center" : "",
            mine ? "pending" : "",
            choosingBlank === index ? "choosing" : "",
          ].filter(Boolean).join(" "),
          "aria-label": `Row ${Math.floor(index / SIZE) + 1}, column ${(index % SIZE) + 1}: ${label}`,
          "data-index": index,
          onclick: () => clickSquare(index),
          onpointerdown: mine ? (event) => startDrag(event, { pending: mine, tile: mine.tile }) : null,
        },
        placedTile ? tileFace(placedTile)
          : mine ? tileFace(mine.tile, " pending")
            : premium ? el("span", { class: "pb-premium" }, index === CENTER ? "★" : PREMIUM_LABELS[premium]) : null
      ));
    }

    const rackTiles = rack.map((tile, slot) => (used.has(slot) ? null : el(
      "button",
      {
        type: "button",
        class: `pb-rack-tile${selected === slot ? " selected" : ""}${swapping?.has(slot) ? " swap" : ""}`,
        "aria-label": tile === BLANK ? "Blank tile" : `Letter ${tile.toUpperCase()}, ${value(tile)} points`,
        "aria-pressed": String(selected === slot || Boolean(swapping?.has(slot))),
        disabled: game.over || game.resigned.includes(me),
        onclick: () => clickRack(slot),
        onpointerdown: (event) => startDrag(event, { slot, tile }),
      },
      tileFace(tile)
    ))).filter(Boolean);

    const blankPicker = choosingBlank !== null ? el(
      "div",
      { class: "panel pb-blank-picker" },
      el("p", {}, "Which letter is the blank tile? It's worth 0 points."),
      el("div", { class: "pb-letters" }, ...LETTERS.map((letter) => el("button", {
        type: "button",
        class: "button secondary",
        onclick: () => placeAt(choosingBlank, letter.toUpperCase()),
      }, letter.toUpperCase()))),
      el("button", { type: "button", class: "button secondary", onclick() { choosingBlank = null; draw(); } }, "Cancel")
    ) : null;

    let actions = null;
    if (turn && playing && !hidden) {
      if (swapping) {
        actions = el(
          "div",
          { class: "actions" },
          el("button", {
            type: "button",
            class: "button",
            disabled: busy || swapping.size === 0,
            onclick: () => {
              const tiles = [...swapping].map((slot) => rack[slot]);
              act((latest) => swapMove(latest, me, tiles));
            },
          }, `Swap ${swapping.size} ${swapping.size === 1 ? "tile" : "tiles"}`),
          el("button", { type: "button", class: "button secondary", onclick() { swapping = null; draw(); } }, "Cancel")
        );
      } else {
        actions = el(
          "div",
          { class: "actions" },
          el("button", { type: "button", class: "button", disabled: busy || !preview || Boolean(preview.error), onclick: submitPlay }, "Play"),
          pending.length ? el("button", { type: "button", class: "button secondary", onclick() { pending = []; draw(); } }, "Take back") : null,
          el("button", {
            type: "button",
            class: "button secondary",
            disabled: busy || !canSwap(game),
            title: canSwap(game) ? null : `You can only swap while at least ${SWAP_MIN} tiles are left in the bag`,
            onclick() { pending = []; selected = null; swapping = new Set(); draw(); },
          }, "Swap tiles"),
          el("button", {
            type: "button",
            class: "button secondary",
            disabled: busy,
            onclick() { if (confirm("Pass your turn without playing?")) act((latest) => passMove(latest, me)); },
          }, "Pass")
        );
      }
    }

    const previewLine = preview
      ? el("p", { class: preview.error ? "pb-preview wrong" : "pb-preview" }, preview.error ?? `This move: ${preview.score} points${preview.bonus ? ` (with ${preview.bonus} for using 7 tiles or more)` : ""}`)
      : null;

    const result = game.over ? el(
      "div",
      { class: "panel finish success" },
      el("p", { class: "prompt" }, statusOf(game, viewer)),
      el(
        "div",
        { class: "actions" },
        el("a", { class: "button", href: "#/duck-tiles/new" }, "New game"),
        sharedGames ? null : el("button", {
          type: "button",
          class: "button secondary",
          onclick() {
            if (!confirm("Delete this finished game from this device?")) return;
            deleteLocalGame(game.id);
            announceChange();
            location.hash = "#/duck-tiles";
          },
        }, "Delete game")
      )
    ) : null;

    replace(
      body,
      el(
        "div",
        { class: "pb-header" },
        el("h1", {}, DUCK_TILES_TITLE),
        el("p", { class: `pb-status${turn ? " your-turn" : ""}` }, game.over || sharedGames ? statusOf(game, me) : `${nameOf(currentPlayer(game))}'s turn`),
        scoreList(game, me),
        el("p", { class: "muted" }, `${game.bag.length} ${game.bag.length === 1 ? "tile" : "tiles"} left in the bag.`)
      ),
      result,
      el("div", { class: "pb-board", role: "grid", "aria-label": "Board" }, ...squares),
      hidden ? handOver() : null,
      blankPicker,
      !playing || hidden ? null : el(
        "div",
        { class: "pb-rack-row" },
        el("div", { class: "pb-rack", "aria-label": `${nameOf(me)}'s tiles` }, ...rackTiles),
        el("button", {
          type: "button",
          class: "button secondary pb-shuffle",
          title: "Shuffle the tiles",
          onclick() {
            const order = shuffled(rack.map((_, slot) => slot).filter((slot) => !used.has(slot)));
            const kept = rack.map((tile, slot) => (used.has(slot) ? tile : null));
            const free = order.map((slot) => rack[slot]);
            rack = kept.map((tile) => tile ?? free.shift());
            selected = null;
            draw();
          },
        }, "Shuffle")
      ),
      turn && !swapping && !hidden ? el("p", { class: "muted pb-help" }, "Drag the tiles onto the board, or tap a tile and then a square. To take one back, drag it back or tap it.") : null,
      swapping ? el("p", { class: "muted pb-help" }, "Choose the tiles you want to swap. You lose your turn.") : null,
      previewLine,
      message ? el("p", { class: `feedback ${message.kind === "wrong" ? "wrong" : "right"}`, "aria-live": "polite" }, message.text) : null,
      actions,
      el(
        "details",
        { class: "pb-moves", open: true },
        el("summary", {}, "Latest moves"),
        game.moves.length
          ? el("ol", { reversed: true }, ...game.moves.slice(-12).reverse().map((move) => el("li", {}, describeMove(move))))
          : el("p", { class: "muted" }, "Nobody has played yet.")
      ),
      !game.over && playing && !hidden && activePlayers(game).length > 1 ? el("button", {
        type: "button",
        class: "button secondary pb-resign",
        disabled: busy,
        onclick() {
          if (confirm(`Are you sure ${sharedGames ? "you want" : `${nameOf(me)} wants`} to resign from this game?`)) {
            if (myTurn(game, me)) act((latest) => resignMove(latest, me));
            else resignOutOfTurn();
          }
        },
      }, "Resign") : null
    );
  }

  // Resigning doesn't wait for the turn, so it saves the game whoever's turn it is.
  async function resignOutOfTurn() {
    busy = true;
    draw();
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const latest = await readGame(gameId);
        resignMove(latest.game, me);
        version = await writeGame(latest.game, latest.version);
        game = latest.game;
        announceChange();
        break;
      } catch (error) {
        if (!(error instanceof GameChanged)) {
          console.error(error);
          message = { kind: "wrong", text: "It couldn't be saved." };
          break;
        }
      }
    }
    busy = false;
    resetTurn();
    draw();
  }

  // With the online database, while it is someone else's turn, the game is read again every few seconds.
  const poll = sharedGames ? setInterval(async () => {
    if (!root.isConnected) {
      clearInterval(poll);
      return;
    }
    if (busy || drag || !game || document.visibilityState !== "visible" || (myTurn(game, me) && pending.length)) return;
    try {
      const latest = await readGame(gameId);
      if (latest && latest.version !== version) {
        ({ game, version } = latest);
        resetTurn();
        draw();
      }
    } catch (error) {
      console.warn("Could not read the game", error);
    }
  }, POLL_MS) : null;

  load().then((found) => {
    if (found) {
      if (!game.players.includes(viewer)) message = { kind: "note", text: "You're watching a game between other profiles." };
      draw();
      focusSoon(body.querySelector(".pb-rack-tile") ?? body.querySelector(".pb-handover button") ?? body);
    }
  }).catch((error) => {
    console.error(error);
    replace(body, el("p", { class: "feedback wrong" }, "The game couldn't be loaded."));
  });

  return root;
}
