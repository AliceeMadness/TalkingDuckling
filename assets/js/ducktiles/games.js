// Duck Tiles games. Without the online database (SYNC_URL empty in config.js), games live in
// this browser's storage and are played by turns on the same device. With the database, each
// game is a document in `games/<id>`, with the whole game as JSON in a `game` field, and every
// write says which version it replaces, so two players can never overwrite each other's moves.
import { SYNC_URL } from "../config.js";

export const sharedGames = Boolean(SYNC_URL);
const GAMES_URL = SYNC_URL.replace(/\/profiles$/, "/games");
const LOCAL_KEY = "talkingduckling.games";

export class GameChanged extends Error {}

// Local games ----------------------------------------------------------------------

function localGames() {
  try {
    return JSON.parse(localStorage.getItem(LOCAL_KEY)) ?? {};
  } catch {
    return {};
  }
}

function saveLocalGames(games) {
  localStorage.setItem(LOCAL_KEY, JSON.stringify(games));
}

// Online games ---------------------------------------------------------------------

function fromDocument(doc) {
  return { game: JSON.parse(doc.fields.game.stringValue), version: doc.updateTime };
}

async function listRemote() {
  const games = [];
  let token = "";
  do {
    const response = await fetch(`${GAMES_URL}?pageSize=300${token ? `&pageToken=${encodeURIComponent(token)}` : ""}`, { cache: "no-store" });
    if (!response.ok) throw new Error(`list ${response.status}`);
    const page = await response.json();
    for (const doc of page.documents ?? []) games.push(fromDocument(doc).game);
    token = page.nextPageToken ?? "";
  } while (token);
  return games;
}

async function readRemote(id) {
  const response = await fetch(`${GAMES_URL}/${encodeURIComponent(id)}`, { cache: "no-store" });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`read ${response.status}`);
  return fromDocument(await response.json());
}

async function writeRemote(game, version) {
  const condition = version
    ? `currentDocument.updateTime=${encodeURIComponent(version)}`
    : "currentDocument.exists=false";
  const response = await fetch(`${GAMES_URL}/${encodeURIComponent(game.id)}?${condition}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fields: { game: { stringValue: JSON.stringify(game) } } }),
  });
  if (response.status === 400 || response.status === 409 || response.status === 412) {
    const text = await response.text();
    if (/FAILED_PRECONDITION|ALREADY_EXISTS|NOT_FOUND/.test(text)) throw new GameChanged();
    throw new Error(`write ${response.status}: ${text}`);
  }
  if (!response.ok) throw new Error(`write ${response.status}`);
  return (await response.json()).updateTime;
}

// The same calls for both ---------------------------------------------------------------

export async function listGames() {
  if (sharedGames) return listRemote();
  return Object.values(localGames()).map((saved) => saved.game);
}

// Returns { game, version }, or null if there is no such game.
export async function readGame(id) {
  if (sharedGames) return readRemote(id);
  const saved = localGames()[id];
  return saved ? structuredClone(saved) : null;
}

// `version` is the one read before the move, or null for a new game. Throws GameChanged if
// the game was saved in between, for example in another tab. Returns the new version.
export async function writeGame(game, version) {
  if (sharedGames) return writeRemote(game, version);
  const games = localGames();
  if ((games[game.id]?.version ?? null) !== version) throw new GameChanged();
  const next = String(Date.now());
  games[game.id] = { game, version: next };
  saveLocalGames(games);
  return next;
}

// Removes a finished local game from this browser.
export function deleteLocalGame(id) {
  const games = localGames();
  delete games[id];
  saveLocalGames(games);
}
