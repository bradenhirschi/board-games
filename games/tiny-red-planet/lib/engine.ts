/**
 * Tiny Red Planet's rules: a pure reducer over a serialisable `GameState`, like the other games' engines.
 * No clocks and no `Math.random`: the deck is shuffled by a seeded generator kept in the state, so the same
 * actions from the same state always give the same result.
 *
 * Two players: seat 0 is White (starts odd Generations), seat 1 is Black (starts even ones). Each
 * Generation: Research (deal three cards, each player turns them), Action (take turns: a Project, a
 * Standard Project, or pass), Income. Settled readings of the rulebook are in the README.
 */

import {
  CARDS,
  PROJECTS,
  STANDARDS,
  TAGS,
  TOKEN_KINDS,
  type ProjectId,
  type StandardId,
  type Tag,
  type TokenKind,
} from "./cards";
import { CENTER_ROW, HEX_COUNT, MAPS, NEIGHBORS, SOUTH_ROW, rowOf, type MapId, type MarsMap } from "./maps";

export const SEAT_COLORS = ["White", "Black"] as const;
export const TOTAL_CREDITS = 10;
export const START_CREDITS = 5;
/** Credits above this are lost at the end of income ("Martian taxes are severe"). */
export const CREDIT_CAP = 5;
export const MAX_CITIES = 2;
export const CUBE_COUNTS = { heat: 11, greenery: 7, water: 4 } as const;
export const TOKEN_COUNTS: Record<TokenKind, number> = { nature: 2, production: 1, science: 1 };

export type Cube = "heat" | "greenery" | "water";
export type Tokens = Record<TokenKind, number>;

export type Player = {
  name: string;
  credits: number;
  /** Heat Cubes in this player's own supply (1 point each). */
  heat: number;
  tokens: Tokens;
  /** Projects used this Generation. */
  used: ProjectId[];
  usedStandard: StandardId | null;
  passed: boolean;
};

export type Hex = { cube: Cube | null; city: number | null };

/** Where a cube may go (each is also limited to unoccupied hexes). */
export type Where =
  | "land"
  | "water"
  | "south"
  | "waterNearCity"
  | "nearCity"
  | "awayFromCities"
  | "nearTwoGreenery"
  | "nearWater";

export type Source = ProjectId | "standard" | "bonus";

/** A choice the acting player still has to make to finish their action. */
export type Step =
  | { t: "place"; cube: Cube; where: Where; source: Source }
  /** Place a new city or move one of yours. */
  | { t: "city"; source: "standard" | "researchOutpost" }
  | { t: "token"; source: ProjectId }
  /** Return a Greenery Cube from one of these hexes to the supply. */
  | { t: "remove"; among: number[]; optional: boolean; source: ProjectId }
  /** A yes/no option on a card. */
  | { t: "ask"; source: "comet" | "methaneFromTitan" };

export type Phase =
  /** Deal the Generation's cards one by one: the start player turns the 1st and 3rd, the other the 2nd. */
  | { t: "research"; step: number }
  /** Before the first Action Phase: Black places a city, then White. */
  | { t: "firstCity"; seat: number }
  | { t: "actions" }
  | { t: "gameOver" };

export type Settings = {
  map: MapId;
  /** The rulebook's optional "more intense" setup: the 4th Greenery brings a Heat Cube, the 8th Heat Cube a Water Cube. */
  intense: boolean;
  /** Which seats the computer plays (missing in games saved before bots existed: nobody). */
  bots?: [boolean, boolean];
};

export type GameState = {
  settings: Settings;
  players: [Player, Player];
  hexes: Hex[];
  supply: {
    credits: number;
    /** Cubes left in the supply (in the intense setup, not counting the attached ones below). */
    heat: number;
    greenery: number;
    water: number;
    tokens: Tokens;
    /** Intense setup: a Heat Cube still riding with the 4th Greenery Cube. */
    attachedHeat: boolean;
    /** Intense setup: a Water Cube still riding with the 8th Heat Cube. */
    attachedWater: boolean;
  };
  /** Credits sitting on used Project cards (back to the supply when the Generation ends). */
  onCards: number;
  deck: number[];
  discard: number[];
  /** This Generation's cards: `a` is the seat the card's top end (`CARDS[card].a`) faces. */
  table: { card: number; a: number | null }[];
  generation: number;
  /** The Generation's start player. */
  start: number;
  /** Whose action it is. */
  turn: number;
  phase: Phase;
  /** Choices left in the action being taken. */
  pending: Step[];
  log: string[];
  /** Lines ever added to the log (the log keeps only the latest), so the UI can tell what's new. */
  logCount?: number;
  rng: number;
};

export type Action =
  /** Research: turn the dealt card so this end (the card's `a` or `b` project) faces the chooser. */
  | { t: "orient"; mine: "a" | "b" }
  /** Choose a hex: for a first city, a cube, a city (with `from` to move one), or a Greenery to return. */
  | { t: "hex"; hex: number; from?: number }
  | { t: "project"; id: ProjectId }
  | { t: "standard"; id: StandardId }
  | { t: "pass" }
  | { t: "token"; kind: TokenKind }
  /** Answer an optional step (an `ask`, or an optional `remove`). */
  | { t: "answer"; yes: boolean };

export class RuleError extends Error {}

// ---------------------------------------------------------------------------------------------------
// Randomness (seeded, kept in the state)

function next(rng: number): [number, number] {
  const a = (rng + 0x6d2b79f5) >>> 0;
  let t = a;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, a];
}

function shuffle<T>(items: T[], rng: number): [T[], number] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    let r: number;
    [r, rng] = next(rng);
    const j = Math.floor(r * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return [out, rng];
}

// ---------------------------------------------------------------------------------------------------
// Setup

export function newGame(names: [string, string], settings: Settings, seed: number): GameState {
  const [deck, rng] = shuffle(
    CARDS.map((_, i) => i),
    seed >>> 0,
  );
  const player = (name: string): Player => ({
    name,
    credits: START_CREDITS,
    heat: 0,
    tokens: { nature: 0, production: 0, science: 0 },
    used: [],
    usedStandard: null,
    passed: false,
  });
  const s: GameState = {
    settings,
    players: [player(names[0]), player(names[1])],
    hexes: Array.from({ length: HEX_COUNT }, () => ({ cube: null, city: null })),
    supply: {
      credits: TOTAL_CREDITS - 2 * START_CREDITS,
      heat: CUBE_COUNTS.heat - (settings.intense ? 1 : 0),
      greenery: CUBE_COUNTS.greenery,
      water: CUBE_COUNTS.water - (settings.intense ? 1 : 0),
      tokens: { ...TOKEN_COUNTS },
      attachedHeat: settings.intense,
      attachedWater: settings.intense,
    },
    onCards: 0,
    deck,
    discard: [],
    table: [],
    generation: 1,
    start: 0,
    turn: 0,
    phase: { t: "research", step: 0 },
    pending: [],
    log: [],
    rng,
  };
  deal(s);
  return s;
}

/** Turn over the next Project card (reshuffling the discard pile when the deck is empty). */
function deal(s: GameState) {
  if (!s.deck.length) {
    [s.deck, s.rng] = shuffle(s.discard, s.rng);
    s.discard = [];
  }
  s.table.push({ card: s.deck.shift()!, a: null });
}

// ---------------------------------------------------------------------------------------------------
// Reading the state

export const other = (seat: number) => 1 - seat;
export const mapOf = (s: GameState): MarsMap => MAPS[s.settings.map];
export const isWater = (s: GameState, hex: number) => mapOf(s).hexes[hex].kind === "water";
export const unoccupied = (s: GameState, hex: number) => !s.hexes[hex].cube && s.hexes[hex].city === null;

/** The seat who must act now, or null when the game is over. */
export function actor(s: GameState): number | null {
  const p = s.phase;
  if (p.t === "gameOver") return null;
  if (p.t === "research") return p.step === 1 ? other(s.start) : s.start;
  if (p.t === "firstCity") return p.seat;
  return s.turn;
}

/** The projects facing a player this Generation. */
export function projectsOf(s: GameState, seat: number): ProjectId[] {
  return s.table.flatMap(({ card, a }) => (a === null ? [] : [a === seat ? CARDS[card].a : CARDS[card].b]));
}

export function citiesOf(s: GameState, seat: number): number[] {
  return s.hexes.flatMap((h, i) => (h.city === seat ? [i] : []));
}

const zeroTags = (): Record<Tag, number> => ({ energy: 0, production: 0, nature: 0, science: 0, space: 0 });

/** Tags printed on the ends of the player's Project cards. */
export function cardTags(s: GameState, seat: number): Record<Tag, number> {
  const out = zeroTags();
  for (const id of projectsOf(s, seat)) for (const t of PROJECTS[id].tags) out[t]++;
  return out;
}

/** Tags a player has (cards plus cities on Bonus Hexes), not counting Resource Tokens. */
export function tagsOf(s: GameState, seat: number): Record<Tag, number> {
  const out = cardTags(s, seat);
  for (const hex of citiesOf(s, seat)) {
    const spec = mapOf(s).hexes[hex];
    if (spec.kind === "land" && spec.bonus) out[spec.bonus]++;
  }
  return out;
}

export function cubesOnMars(s: GameState, cube: Cube): number {
  return s.hexes.filter((h) => h.cube === cube).length;
}

/** The Heat parameter: both players' Heat Cubes plus Heat Cubes on Mars. */
export function heatLevel(s: GameState): number {
  return s.players[0].heat + s.players[1].heat + cubesOnMars(s, "heat");
}

/** Cubes of a kind left to take. */
export function available(s: GameState, cube: Cube): number {
  const sup = s.supply;
  if (cube === "heat") return sup.heat + (sup.attachedHeat ? 1 : 0);
  if (cube === "water") return sup.water + (sup.attachedWater ? 1 : 0);
  return sup.greenery;
}

function adjacentCity(s: GameState, hex: number): boolean {
  return NEIGHBORS[hex].some((n) => s.hexes[n].city !== null);
}

export function adjacentCubes(s: GameState, hex: number, cube: Cube): number {
  return NEIGHBORS[hex].filter((n) => s.hexes[n].cube === cube).length;
}

/** The hexes a cube may be placed in. */
export function legalHexes(s: GameState, where: Where): number[] {
  const out: number[] = [];
  for (let i = 0; i < HEX_COUNT; i++) {
    if (!unoccupied(s, i)) continue;
    const water = isWater(s, i);
    let ok: boolean;
    switch (where) {
      case "land":
        ok = !water;
        break;
      case "water":
        ok = water;
        break;
      case "south":
        ok = rowOf(i) === SOUTH_ROW;
        break;
      case "waterNearCity":
        ok = water && adjacentCity(s, i);
        break;
      case "nearCity":
        ok = !water && adjacentCity(s, i);
        break;
      case "awayFromCities":
        ok = !water && !adjacentCity(s, i);
        break;
      case "nearTwoGreenery":
        ok = !water && adjacentCubes(s, i, "greenery") >= 2;
        break;
      case "nearWater":
        ok = !water && adjacentCubes(s, i, "water") >= 1;
        break;
    }
    if (ok) out.push(i);
  }
  return out;
}

/** Hexes a city may go in (moving the city in `from`, if given): empty land, next to no other city. */
export function cityHexes(s: GameState, from?: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < HEX_COUNT; i++) {
    if (i === from || !unoccupied(s, i) || isWater(s, i)) continue;
    if (NEIGHBORS[i].some((n) => n !== from && s.hexes[n].city !== null)) continue;
    out.push(i);
  }
  return out;
}

/** Can this player place a new city or move one of theirs somewhere? */
function canDoCity(s: GameState, seat: number): boolean {
  const mine = citiesOf(s, seat);
  if (mine.length < MAX_CITIES && cityHexes(s).length) return true;
  return mine.some((c) => cityHexes(s, c).length > 0);
}

/** The cube a project places, and where (for projects whose main effect places one). */
const PLACES: Partial<Record<ProjectId, { cube: Cube; where: Where }>> = {
  lavaFlows: { cube: "heat", where: "land" },
  iceCapMelting: { cube: "water", where: "south" },
  artificialLake: { cube: "water", where: "waterNearCity" },
  waterFromEuropa: { cube: "water", where: "water" },
  iceAsteroid: { cube: "water", where: "water" },
  aquiferPumping: { cube: "water", where: "water" },
  subterraneanReservoir: { cube: "water", where: "water" },
  grass: { cube: "greenery", where: "nearCity" },
  lichen: { cube: "greenery", where: "awayFromCities" },
  trees: { cube: "greenery", where: "nearTwoGreenery" },
  algae: { cube: "greenery", where: "nearWater" },
  moss: { cube: "greenery", where: "land" },
  bushes: { cube: "greenery", where: "land" },
  protectedValley: { cube: "greenery", where: "water" },
  insects: { cube: "greenery", where: "land" },
};

/** Projects whose main effect is gaining a Heat Cube. */
const GAINS_HEAT: ProjectId[] = [
  "powerGrid",
  "solarPower",
  "fusionPower",
  "ghgFactories",
  "geothermalPower",
  "windmills",
  "greatDam",
  "nuclearPower",
  "comet",
  "methaneFromTitan",
  "asteroid",
];

/** What a project costs this player right now (after its own discount, never below 1). */
export function projectCost(s: GameState, seat: number, id: ProjectId): number {
  const tags = tagsOf(s, seat);
  const mine = citiesOf(s, seat);
  let off = 0;
  switch (id) {
    case "solarPower":
      off = s.hexes.filter((h, i) => h.city !== null && rowOf(i) === CENTER_ROW).length;
      break;
    case "waterFromEuropa":
      off = Math.max(0, tags.space - 1);
      break;
    case "ghgFactories":
      off = Math.max(0, tags.production - 2);
      break;
    case "geothermalPower":
      off = Math.floor(s.players[seat].heat / 2);
      break;
    case "windmills":
      off = new Set(mine.flatMap((c) => NEIGHBORS[c].filter((n) => unoccupied(s, n)))).size;
      break;
    case "greatDam":
      off = Math.max(0, cubesOnMars(s, "water") - 2);
      break;
    case "nuclearPower":
      off = tags.energy;
      break;
    case "bushes":
      off = new Set(mine.flatMap((c) => NEIGHBORS[c].filter((n) => s.hexes[n].cube === "greenery"))).size;
      break;
    case "subterraneanReservoir":
      off = Math.max(0, tags.nature - 1);
      break;
  }
  return Math.max(1, PROJECTS[id].cost - off);
}

/** The Heat a project needs right now (Insects: 2 less for each Science Tag beyond one). */
export function heatNeeded(s: GameState, seat: number, id: ProjectId): number {
  const need = PROJECTS[id].heat ?? 0;
  if (id !== "insects") return need;
  return Math.max(0, need - 2 * Math.max(0, tagsOf(s, seat).science - 1));
}

/** Resource Tokens a player must spend to cover the tags they lack, or null if they can't. */
export function tokensToSpend(s: GameState, seat: number, needs: Tag[]): Partial<Tokens> | null {
  const have = tagsOf(s, seat);
  const want = zeroTags();
  for (const t of needs) want[t]++;
  const spend: Partial<Tokens> = {};
  for (const t of TAGS) {
    const short = want[t] - have[t];
    if (short <= 0) continue;
    if (!(TOKEN_KINDS as readonly string[]).includes(t)) return null;
    const kind = t as TokenKind;
    if (s.players[seat].tokens[kind] < short) return null;
    spend[kind] = short;
  }
  return spend;
}

export type Check = { ok: true; cost: number; spend: Partial<Tokens> } | { ok: false; why: string };

function canAct(s: GameState, seat: number): string | null {
  if (s.phase.t !== "actions" || s.pending.length) return "Not now";
  if (s.turn !== seat) return "Not your turn";
  if (s.players[seat].passed) return "You passed";
  return null;
}

/** Can this player activate this project now? */
export function checkProject(s: GameState, seat: number, id: ProjectId): Check {
  const busy = canAct(s, seat);
  if (busy) return { ok: false, why: busy };
  const p = PROJECTS[id];
  if (!projectsOf(s, seat).includes(id)) return { ok: false, why: "Not your project" };
  if (s.players[seat].used.includes(id)) return { ok: false, why: "Used this Generation" };
  const spend = tokensToSpend(s, seat, p.needs);
  if (!spend) return { ok: false, why: "Missing tags" };
  if (heatLevel(s) < heatNeeded(s, seat, id)) return { ok: false, why: `Needs Heat ${heatNeeded(s, seat, id)}` };
  if (cubesOnMars(s, "water") < (p.water ?? 0)) return { ok: false, why: `Needs Water ${p.water}` };
  const cost = projectCost(s, seat, id);
  if (s.players[seat].credits < cost) return { ok: false, why: `Costs ${cost}` };
  const place = PLACES[id];
  if (place) {
    if (!available(s, place.cube)) return { ok: false, why: `No ${cubeName(place.cube)} left` };
    if (!legalHexes(s, place.where).length) return { ok: false, why: "Nowhere to place" };
  }
  if (GAINS_HEAT.includes(id) && !available(s, "heat")) return { ok: false, why: "No Heat left" };
  if (id === "researchOutpost" && !canDoCity(s, seat)) return { ok: false, why: "Nowhere for a city" };
  return { ok: true, cost, spend };
}

/** Can this player do this Standard Project now? */
export function checkStandard(s: GameState, seat: number, id: StandardId): Check {
  const busy = canAct(s, seat);
  if (busy) return { ok: false, why: busy };
  if (s.players[seat].usedStandard) return { ok: false, why: "One per Generation" };
  const sp = STANDARDS.find((x) => x.id === id)!;
  const spend = tokensToSpend(s, seat, sp.needs);
  if (!spend) return { ok: false, why: "Missing tags" };
  if (s.players[seat].credits < sp.cost) return { ok: false, why: `Costs ${sp.cost}` };
  if (id === "credit" && !s.supply.credits) return { ok: false, why: "Supply empty" };
  if (id === "city" && !canDoCity(s, seat)) return { ok: false, why: "Nowhere for a city" };
  if (id === "water" || id === "greenery") {
    if (!available(s, id)) return { ok: false, why: `No ${cubeName(id)} left` };
    if (!legalHexes(s, id === "water" ? "water" : "land").length) return { ok: false, why: "Nowhere to place" };
  }
  if (id === "heat" && !available(s, "heat")) return { ok: false, why: "No Heat left" };
  return { ok: true, cost: sp.cost, spend };
}

export function cubeName(cube: Cube): string {
  return cube === "heat" ? "Heat" : cube === "water" ? "Water" : "Greenery";
}

/** Hexes the current step lets the player tap. */
export function stepHexes(s: GameState, step: Step): number[] {
  if (step.t === "place") return legalHexes(s, step.where);
  if (step.t === "remove") return step.among.filter((h) => s.hexes[h].cube === "greenery");
  if (step.t === "city") {
    const seat = s.turn;
    const mine = citiesOf(s, seat);
    const spots = new Set<number>(mine.length < MAX_CITIES ? cityHexes(s) : []);
    for (const c of mine) for (const h of cityHexes(s, c)) spots.add(h);
    return [...spots];
  }
  return [];
}

/** Has the game reached its end condition (checked after income)? */
export function endReached(s: GameState): boolean {
  const out = (["heat", "greenery", "water"] as Cube[]).filter((c) => !available(s, c)).length;
  return out >= 2 || !s.hexes.some((_, i) => unoccupied(s, i));
}

// ---------------------------------------------------------------------------------------------------
// Scoring

export type Score = { cities: number; greenery: number; water: number; heat: number; total: number };

export function scores(s: GameState): [Score, Score] {
  const out: [Score, Score] = [0, 1].map((seat) => {
    let cities = 0;
    for (const c of citiesOf(s, seat)) cities += adjacentCubes(s, c, "greenery") - adjacentCubes(s, c, "heat");
    return { cities, greenery: 0, water: 0, heat: s.players[seat].heat, total: 0 };
  }) as [Score, Score];
  s.hexes.forEach((h, i) => {
    if (h.cube !== "greenery" && h.cube !== "water") return;
    const owners = new Set(NEIGHBORS[i].map((n) => s.hexes[n].city).filter((c) => c !== null));
    if (owners.size === 1) out[[...owners][0]!][h.cube]++;
  });
  for (const sc of out) sc.total = sc.cities + sc.greenery + sc.water + sc.heat;
  return out;
}

/** The winning seat, or null for a tie that the tie-breakers (cities, greenery, water, heat) can't settle. */
export function winner(s: GameState): number | null {
  const [a, b] = scores(s);
  for (const k of ["total", "cities", "greenery", "water", "heat"] as const) {
    if (a[k] !== b[k]) return a[k] > b[k] ? 0 : 1;
  }
  return null;
}

// ---------------------------------------------------------------------------------------------------
// Doing things

function say(s: GameState, line: string) {
  s.log.push(line);
  s.logCount = (s.logCount ?? 0) + 1;
  if (s.log.length > 60) s.log.splice(0, s.log.length - 60);
}

const nameOf = (s: GameState, seat: number) => s.players[seat].name;

/** Credits from the supply (as many as there are). */
function gainCredits(s: GameState, seat: number, n: number): number {
  const got = Math.min(n, s.supply.credits);
  s.supply.credits -= got;
  s.players[seat].credits += got;
  return got;
}

function gainToken(s: GameState, seat: number, kind: TokenKind): boolean {
  if (!s.supply.tokens[kind]) return false;
  s.supply.tokens[kind]--;
  s.players[seat].tokens[kind]++;
  return true;
}

/** Take a cube from the supply (the intense setup's attached cubes go last). */
function takeCube(s: GameState, cube: Cube) {
  const sup = s.supply;
  if (cube === "greenery") sup.greenery--;
  else if (sup[cube] > 0) sup[cube]--;
  else if (cube === "heat") sup.attachedHeat = false;
  else sup.attachedWater = false;
}

function gainHeat(s: GameState, seat: number) {
  if (!available(s, "heat")) return;
  takeCube(s, "heat");
  s.players[seat].heat++;
  say(s, `${nameOf(s, seat)} gained a Heat Cube.`);
  // Intense setup: the 8th Heat Cube taken brings the Water Cube riding with it.
  if (s.supply.attachedWater && s.supply.heat === CUBE_COUNTS.heat - 1 - 8) {
    s.supply.attachedWater = false;
    s.supply.water++;
    s.pending.push({ t: "place", cube: "water", where: "water", source: "bonus" });
  }
}

function placeCube(s: GameState, seat: number, hex: number, cube: Cube, source: Source) {
  takeCube(s, cube);
  s.hexes[hex].cube = cube;
  say(s, `${nameOf(s, seat)} placed a ${cubeName(cube)} Cube.`);
  const spec = mapOf(s).hexes[hex];
  if (spec.kind === "water" && spec.token && gainToken(s, seat, spec.token)) {
    say(s, `${nameOf(s, seat)} gained a ${spec.token} Resource Token.`);
  }
  if (cube === "water") {
    const n = adjacentCubes(s, hex, "water");
    if (n) say(s, `${nameOf(s, seat)} gained ${gainCredits(s, seat, n)} Credit(s) for neighbouring Water.`);
  }
  // Intense setup: the 4th Greenery Cube brings the Heat Cube riding with it.
  if (cube === "greenery" && s.supply.attachedHeat && s.supply.greenery === CUBE_COUNTS.greenery - 4) {
    s.supply.attachedHeat = false;
    s.players[seat].heat++;
    say(s, `${nameOf(s, seat)} gained the bonus Heat Cube.`);
  }
  // Card effects that depend on where the cube went.
  if (source === "moss") {
    const n = adjacentCubes(s, hex, "water");
    if (n) say(s, `${nameOf(s, seat)} gained ${gainCredits(s, seat, n)} Credit(s) from Moss.`);
  }
  if (source === "aquiferPumping" && !adjacentCubes(s, hex, "water")) {
    say(s, `${nameOf(s, seat)} gained ${gainCredits(s, seat, 2)} Credit(s) from Aquifer Pumping.`);
  }
  if (source === "iceAsteroid") {
    const among = NEIGHBORS[hex].filter((n) => s.hexes[n].cube === "greenery");
    if (among.length) s.pending.unshift({ t: "remove", among, optional: false, source });
  }
}

function payFor(s: GameState, seat: number, cost: number, spend: Partial<Tokens>, onCard: boolean) {
  const p = s.players[seat];
  p.credits -= cost;
  if (onCard) {
    s.onCards++;
    s.supply.credits += cost - 1;
  } else s.supply.credits += cost;
  for (const k of TOKEN_KINDS) {
    const n = spend[k] ?? 0;
    p.tokens[k] -= n;
    s.supply.tokens[k] += n;
  }
}

function startProject(s: GameState, seat: number, id: ProjectId) {
  const place = PLACES[id];
  if (place) s.pending.push({ t: "place", ...place, source: id });
  if (GAINS_HEAT.includes(id)) gainHeat(s, seat);
  switch (id) {
    case "powerGrid": {
      const n = s.hexes.filter((h) => h.city !== null).length;
      say(s, `${nameOf(s, seat)} gained ${gainCredits(s, seat, n)} Credit(s) from Power Grid.`);
      break;
    }
    case "asteroidMining": {
      const t = cardTags(s, seat);
      say(s, `${nameOf(s, seat)} gained ${gainCredits(s, seat, t.production + t.space)} Credit(s).`);
      break;
    }
    case "fusionPower":
      s.pending.push({ t: "token", source: id });
      break;
    case "researchOutpost":
      s.pending.push({ t: "city", source: id });
      break;
    case "comet":
      if (
        s.players[seat].heat >= 5 &&
        available(s, "water") &&
        legalHexes(s, "water").length &&
        !s.pending.some((x) => x.t === "place")
      ) {
        s.pending.push({ t: "ask", source: id });
      }
      break;
    case "methaneFromTitan":
      if (s.players[seat].credits >= 2 && tagsOf(s, seat).space >= 2 && available(s, "heat")) {
        s.pending.push({ t: "ask", source: id });
      }
      break;
    case "asteroid": {
      const among = s.hexes.flatMap((h, i) => (h.cube === "greenery" ? [i] : []));
      if (among.length) s.pending.push({ t: "remove", among, optional: true, source: id });
      break;
    }
  }
}

/** Drop steps that can't be done (nothing to place, nowhere to put it, no tokens left), then end the
 * action if nothing is left. */
function settle(s: GameState) {
  while (s.pending.length) {
    const step = s.pending[0];
    let skip = false;
    if (step.t === "place") skip = !available(s, step.cube) || !legalHexes(s, step.where).length;
    if (step.t === "token") skip = TOKEN_KINDS.every((k) => !s.supply.tokens[k]);
    if (step.t === "remove") skip = !stepHexes(s, step).length;
    if (step.t === "city") skip = !stepHexes(s, step).length;
    if (!skip) return;
    s.pending.shift();
  }
  endAction(s);
}

function endAction(s: GameState) {
  if (s.phase.t !== "actions") return;
  const [a, b] = s.players;
  if (a.passed && b.passed) return endGeneration(s);
  if (!s.players[other(s.turn)].passed) s.turn = other(s.turn);
}

function endGeneration(s: GameState) {
  s.supply.credits += s.onCards;
  s.onCards = 0;
  s.discard.push(...s.table.map((t) => t.card));
  s.table = [];
  say(s, `Generation ${s.generation} is over: income.`);
  for (const seat of [s.start, other(s.start)]) {
    const p = s.players[seat];
    const mine = citiesOf(s, seat);
    const income = mine.length + mine.reduce((n, c) => n + adjacentCubes(s, c, "water"), 0);
    const got = gainCredits(s, seat, income);
    const lost = Math.max(0, p.credits - CREDIT_CAP);
    p.credits -= lost;
    s.supply.credits += lost;
    say(s, `${p.name} collected ${got} Credit(s)${lost ? ` and paid ${lost} in taxes` : ""}.`);
    p.used = [];
    p.usedStandard = null;
    p.passed = false;
  }
  if (endReached(s)) {
    s.phase = { t: "gameOver" };
    const w = winner(s);
    say(s, w === null ? "The game is a tie." : `${nameOf(s, w)} wins!`);
    return;
  }
  s.generation++;
  s.start = other(s.start);
  s.turn = s.start;
  s.phase = { t: "research", step: 0 };
  deal(s);
}

/** Apply an action. Throws a RuleError if it isn't allowed. */
export function reduce(state: GameState, action: Action): GameState {
  const s = structuredClone(state);
  const seat = actor(s);
  if (seat === null) throw new RuleError("The game is over");
  const phase = s.phase;

  if (phase.t === "research") {
    if (action.t !== "orient") throw new RuleError("Turn the card first");
    const slot = s.table[phase.step];
    slot.a = action.mine === "a" ? seat : other(seat);
    say(s, `${nameOf(s, seat)} took ${PROJECTS[CARDS[slot.card][action.mine]].name}.`);
    if (phase.step < 2) {
      s.phase = { t: "research", step: phase.step + 1 };
      deal(s);
    } else if (s.generation === 1 && !s.hexes.some((h) => h.city !== null)) {
      s.phase = { t: "firstCity", seat: 1 };
    } else {
      s.phase = { t: "actions" };
      s.turn = s.start;
    }
    return s;
  }

  if (phase.t === "firstCity") {
    if (action.t !== "hex" || !cityHexes(s).includes(action.hex)) throw new RuleError("Pick an empty land hex");
    s.hexes[action.hex].city = seat;
    say(s, `${nameOf(s, seat)} founded their first city.`);
    if (seat === 1) s.phase = { t: "firstCity", seat: 0 };
    else {
      s.phase = { t: "actions" };
      s.turn = s.start;
    }
    return s;
  }

  // Finishing an action already under way.
  if (s.pending.length) {
    const step = s.pending[0];
    if (step.t === "place" || step.t === "remove") {
      if (action.t === "answer" && step.t === "remove" && step.optional && !action.yes) {
        s.pending.shift();
      } else {
        if (action.t !== "hex" || !stepHexes(s, step).includes(action.hex)) throw new RuleError("Pick a hex");
        s.pending.shift();
        if (step.t === "place") placeCube(s, seat, action.hex, step.cube, step.source);
        else {
          s.hexes[action.hex].cube = null;
          s.supply.greenery++;
          say(s, `${nameOf(s, seat)} returned a Greenery Cube to the supply.`);
        }
      }
    } else if (step.t === "city") {
      if (action.t !== "hex") throw new RuleError("Pick a hex");
      const mine = citiesOf(s, seat);
      const from = action.from;
      if (from !== undefined) {
        if (!mine.includes(from) || !cityHexes(s, from).includes(action.hex)) throw new RuleError("Can't move there");
        s.hexes[from].city = null;
      } else if (mine.length >= MAX_CITIES || !cityHexes(s).includes(action.hex)) {
        throw new RuleError("Can't build there");
      }
      s.hexes[action.hex].city = seat;
      s.pending.shift();
      say(s, `${nameOf(s, seat)} ${from === undefined ? "built" : "moved"} a city.`);
      if (step.source === "researchOutpost" && !NEIGHBORS[action.hex].some((n) => s.hexes[n].cube)) {
        s.pending.unshift({ t: "token", source: "researchOutpost" });
      }
    } else if (step.t === "token") {
      if (action.t !== "token" || !gainToken(s, seat, action.kind)) throw new RuleError("Pick an available token");
      s.pending.shift();
      say(s, `${nameOf(s, seat)} gained a ${action.kind} Resource Token.`);
    } else if (step.t === "ask") {
      if (action.t !== "answer") throw new RuleError("Answer yes or no");
      s.pending.shift();
      if (action.yes && step.source === "comet") {
        s.pending.unshift({ t: "place", cube: "water", where: "water", source: "comet" });
      } else if (action.yes && step.source === "methaneFromTitan") {
        s.players[seat].credits -= 2;
        s.supply.credits += 2;
        gainHeat(s, seat);
      }
    }
    settle(s);
    return s;
  }

  switch (action.t) {
    case "pass":
      if (canAct(s, seat)) throw new RuleError(canAct(s, seat)!);
      s.players[seat].passed = true;
      say(s, `${nameOf(s, seat)} passed.`);
      endAction(s);
      return s;
    case "project": {
      const c = checkProject(s, seat, action.id);
      if (!c.ok) throw new RuleError(c.why);
      payFor(s, seat, c.cost, c.spend, true);
      s.players[seat].used.push(action.id);
      say(s, `${nameOf(s, seat)} completed ${PROJECTS[action.id].name}.`);
      startProject(s, seat, action.id);
      settle(s);
      return s;
    }
    case "standard": {
      const c = checkStandard(s, seat, action.id);
      if (!c.ok) throw new RuleError(c.why);
      payFor(s, seat, c.cost, c.spend, false);
      s.players[seat].usedStandard = action.id;
      say(s, `${nameOf(s, seat)} did a Standard Project: ${STANDARDS.find((x) => x.id === action.id)!.name}.`);
      if (action.id === "credit") gainCredits(s, seat, 1);
      if (action.id === "city") s.pending.push({ t: "city", source: "standard" });
      if (action.id === "water") s.pending.push({ t: "place", cube: "water", where: "water", source: "standard" });
      if (action.id === "greenery") s.pending.push({ t: "place", cube: "greenery", where: "land", source: "standard" });
      if (action.id === "heat") gainHeat(s, seat);
      settle(s);
      return s;
    }
    default:
      throw new RuleError("Not now");
  }
}
