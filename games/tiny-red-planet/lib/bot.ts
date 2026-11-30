/**
 * Tiny Red Planet's computer player. `botAction` returns the bot's next action, one at a time, so the UI
 * can show each move. It only uses what's on the table (both players' projects are face up anyway) and
 * never peeks at the deck.
 *
 * How it plays:
 * - Research: takes the end worth more to it than the other end is to its opponent. A project is worth
 *   more if it does more (Greenery and Water beat Heat), costs less, and it can meet the tags and
 *   parameters; a card end's two tags are worth more when they help its other projects.
 * - First city: a land hex with water hexes and empty land around it, preferring Bonus Hexes.
 * - Actions: tries every project and Standard Project it can do, plays each out (choosing hexes the same
 *   way), and takes the one that leaves it furthest ahead by `evaluate`. Passes when nothing helps.
 * - Choices (where to put a cube or city, which token, the yes/no options): whatever `evaluate` likes best.
 */

import { PROJECTS, STANDARDS, TOKEN_KINDS, type ProjectId, type Tag } from "./cards";
import {
  actor,
  adjacentCubes,
  checkProject,
  checkStandard,
  cityHexes,
  citiesOf,
  heatLevel,
  heatNeeded,
  isWater,
  other,
  projectsOf,
  reduce,
  scores,
  stepHexes,
  tokensToSpend,
  unoccupied,
  type Action,
  type GameState,
} from "./engine";
import { MAPS, NEIGHBORS } from "./maps";

export function isBot(s: GameState, seat: number): boolean {
  return !!s.settings.bots?.[seat];
}

/** The bot's next action, or null when it isn't a bot's move. */
export function botAction(s: GameState): Action | null {
  const seat = actor(s);
  if (seat === null || !isBot(s, seat)) return null;
  if (s.phase.t === "research") return { t: "orient", mine: pickEnd(s, seat) };
  if (s.phase.t === "firstCity") return { t: "hex", hex: bestFirstCity(s) };
  if (s.pending.length) return bestChoice(s, seat);
  return bestAction(s, seat);
}

// ---------------------------------------------------------------------------------------------------
// Judging a position

/** How good a position is for `seat`: points now, plus what money, tokens and cities will bring later. */
function worth(s: GameState, seat: number): number {
  const p = s.players[seat];
  const sc = scores(s)[seat].total;
  const mine = citiesOf(s, seat);
  const income = mine.length + mine.reduce((n, c) => n + adjacentCubes(s, c, "water"), 0);
  // Empty land next to only this player's cities: room for Greenery that scores double.
  const room = new Set(
    mine.flatMap((c) =>
      NEIGHBORS[c].filter(
        (n) => unoccupied(s, n) && !isWater(s, n) && !NEIGHBORS[n].some((m) => s.hexes[m].city === other(seat)),
      ),
    ),
  ).size;
  const tokens = TOKEN_KINDS.reduce((n, k) => n + p.tokens[k], 0);
  return sc + 0.3 * Math.min(p.credits, 5) + 0.45 * tokens + 0.5 * income + 0.15 * room + 1.2 * mine.length;
}

/** Positive when `seat` is ahead. */
export function evaluate(s: GameState, seat: number): number {
  return worth(s, seat) - worth(s, other(seat));
}

/** Finish an action quickly (first legal choice each time), to judge the choice that led here. */
function finishQuickly(s: GameState, seat: number): GameState {
  for (let guard = 0; guard < 8 && s.pending.length && actor(s) === seat; guard++) {
    const a = firstChoice(s, seat);
    if (!a) break;
    s = reduce(s, a);
  }
  return s;
}

/** Every way to answer the step the action is waiting on. */
function choices(s: GameState, seat: number): Action[] {
  const step = s.pending[0];
  if (!step) return [];
  switch (step.t) {
    case "place":
      return stepHexes(s, step).map((hex) => ({ t: "hex", hex }));
    case "remove": {
      const out: Action[] = stepHexes(s, step).map((hex) => ({ t: "hex", hex }));
      if (step.optional) out.push({ t: "answer", yes: false });
      return out;
    }
    case "city": {
      const mine = citiesOf(s, seat);
      const out: Action[] = mine.length < 2 ? cityHexes(s).map((hex) => ({ t: "hex", hex })) : [];
      for (const from of mine) for (const hex of cityHexes(s, from)) out.push({ t: "hex", hex, from });
      return out;
    }
    case "token":
      return TOKEN_KINDS.filter((k) => s.supply.tokens[k]).map((kind) => ({ t: "token", kind }));
    case "ask":
      return [
        { t: "answer", yes: true },
        { t: "answer", yes: false },
      ];
  }
}

function firstChoice(s: GameState, seat: number): Action | null {
  return choices(s, seat)[0] ?? null;
}

/** Tags this player's projects ask for (to pick a useful Resource Token). */
function wantedTags(s: GameState, seat: number): Record<Tag, number> {
  const out: Record<Tag, number> = { energy: 0, production: 0, nature: 0, science: 0, space: 0 };
  for (const id of projectsOf(s, seat)) for (const t of PROJECTS[id].needs) out[t]++;
  return out;
}

function bestChoice(s: GameState, seat: number): Action {
  const options = choices(s, seat);
  let best = options[0];
  let bestScore = -Infinity;
  const want = wantedTags(s, seat);
  for (const a of options) {
    let score = evaluate(finishQuickly(reduce(s, a), seat), seat);
    if (a.t === "token") score += 0.05 * want[a.kind];
    if (score > bestScore) {
      bestScore = score;
      best = a;
    }
  }
  return best;
}

/** The action to take: the best project or Standard Project played out, or pass. */
function bestAction(s: GameState, seat: number): Action {
  const now = evaluate(s, seat);
  let best: Action = { t: "pass" };
  let bestGain = 0.05;
  const tryAction = (a: Action) => {
    let after = reduce(s, a);
    // Play the rest of the action out with the bot's own choices.
    for (let guard = 0; guard < 8 && after.pending.length && actor(after) === seat; guard++) {
      after = reduce(after, bestChoice(after, seat));
    }
    const gain = evaluate(after, seat) - now;
    if (gain > bestGain) {
      bestGain = gain;
      best = a;
    }
  };
  for (const id of projectsOf(s, seat)) if (checkProject(s, seat, id).ok) tryAction({ t: "project", id });
  for (const sp of STANDARDS) if (checkStandard(s, seat, sp.id).ok) tryAction({ t: "standard", id: sp.id });
  return best;
}

// ---------------------------------------------------------------------------------------------------
// Research and the first city

/** Rough value of having a project: what it does, less what it costs. */
const DOES: Record<ProjectId, number> = {
  powerGrid: 1.6,
  iceCapMelting: 1.7,
  solarPower: 1.1,
  artificialLake: 1.8,
  lavaFlows: 0.6,
  waterFromEuropa: 1.7,
  fusionPower: 1.5,
  iceAsteroid: 1.3,
  ghgFactories: 1.1,
  asteroidMining: 1.2,
  geothermalPower: 1.1,
  grass: 2.2,
  windmills: 1.1,
  researchOutpost: 1.4,
  greatDam: 1.1,
  lichen: 1.6,
  nuclearPower: 1.1,
  trees: 1.9,
  comet: 1.3,
  algae: 2.0,
  aquiferPumping: 1.9,
  moss: 2.0,
  methaneFromTitan: 1.3,
  bushes: 2.0,
  asteroid: 1.2,
  protectedValley: 1.8,
  subterraneanReservoir: 1.7,
  insects: 2.0,
};

/** How much a set of projects (with their tags) is worth to a player in state `s`. */
function handValue(s: GameState, seat: number): number {
  let v = 0;
  for (const id of projectsOf(s, seat)) {
    const p = PROJECTS[id];
    let feasible = tokensToSpend(s, seat, p.needs) ? 1 : 0.35;
    if (heatLevel(s) < heatNeeded(s, seat, id)) feasible *= 0.6;
    if ((p.water ?? 0) > s.hexes.filter((h) => h.cube === "water").length) feasible *= 0.6;
    v += (DOES[id] - 0.12 * p.cost) * feasible;
  }
  return v;
}

function pickEnd(s: GameState, seat: number): "a" | "b" {
  const value = (mine: "a" | "b") => {
    const after = reduce(s, { t: "orient", mine });
    return handValue(after, seat) - 0.7 * handValue(after, other(seat));
  };
  return value("a") >= value("b") ? "a" : "b";
}

function bestFirstCity(s: GameState): number {
  const map = MAPS[s.settings.map];
  let best = -1;
  let bestScore = -Infinity;
  for (const hex of cityHexes(s)) {
    const spec = map.hexes[hex];
    const n = NEIGHBORS[hex];
    const score =
      1.4 * n.filter((h) => map.hexes[h].kind === "water").length +
      0.8 * n.filter((h) => map.hexes[h].kind === "land").length +
      (spec.kind === "land" && spec.bonus ? 1.2 : 0) +
      0.1 * ((hex * 7) % 5); // a little variety between equal spots
    if (score > bestScore) {
      bestScore = score;
      best = hex;
    }
  }
  return best;
}
