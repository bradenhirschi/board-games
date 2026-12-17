import { botMove } from "./bot";
import { CAREERS, START_SQUARES, TRACK, bullSides, salaryOf } from "./board";
import {
  canRoll,
  fmt,
  landingMove,
  mustGoToMarket,
  netWorth,
  posName,
  reducer,
  type Action,
  type GameState,
  type LogEntry,
  type Phase,
  type Player,
  type Pos,
} from "./engine";
import { STOCK_ORDER, lowestPrice, moveMarket } from "./stocks";

/**
 * "Simultaneous turns" (online only): everyone plays each round at the same time, in private.
 *
 * 1. `sell`: before the throw, everyone may sell at the board price (and workers may change
 *    occupation or go to market), then presses Roll. The dice land at once, as in a normal turn:
 *    the token walks, and their copy of the market moves by their own landing only. Every
 *    worker whose numbers it hits is paid, so workers are paid for every throw of the round.
 * 2. Having rolled, a player buys at their own updated price and sells at the lowest price,
 *    then ends their turn, without waiting for the others to roll.
 * 3. `act`: once everyone has rolled (or the sell time runs out), whoever is still trading has
 *    the act stage's time to end their turn.
 * 4. When everyone is done, every player's turn is shown in a fixed order (it rotates by one
 *    seat each round) and their market moves are applied to the real market in that order.
 *
 * Each player's turn runs on a private copy of the game state (`view`) through the normal
 * rules reducer, so every rule (fees, meetings, buying, going broke) works as it does in turns.
 * Like the reducer, everything here is pure apart from the dice, which come from `rollDie`.
 */

export const SELL_SECONDS = 60;
export const ACT_SECONDS = 60;
/** In the round results, the market slider steps through each player's move this fast. */
export const SUMMARY_STEP_MS = 700;

export interface SimulTurn {
  /** This player's copy of themselves for the round. */
  player: Player;
  /** Their copy of the market: the real one, moved only by their own landing. */
  market: number;
  phase: Phase;
  /** Their throw, made (and shown to them) when they pressed Roll. */
  dice: [number, number] | null;
  lastLanding: Pos | null;
  lastMarketDelta: number;
  /** What happened to them this round, newest first. */
  log: LogEntry[];
  rolled: boolean;
  /** Ended their turn (or ran out of time). */
  done: boolean;
  /** Ran out of time in the sell stage: from then on, their turn plays itself. */
  timedOut?: boolean;
  /** Where their token was when they rolled, and every square it has stepped to since. */
  pathFrom: Pos | null;
  path: Pos[];
}

/** One player's box in the end-of-round summary. */
export interface SummaryEntry {
  playerId: number;
  lines: { text: string; tone?: LogEntry["tone"] }[];
  /** Their token before the round. */
  from: Pos | null;
  /** The real market before and after their landing is applied. */
  before: number;
  after: number;
  /** Their throw, and where it took them ("At work" for workers). Missing in older saves. */
  dice?: [number, number] | null;
  where?: string;
}

export interface SimulState {
  stage: "sell" | "act";
  /** Counts from 1. */
  round: number;
  /** Seat that goes first in this round's order. */
  first: number;
  turns: SimulTurn[];
  /** Last round, as the summary shown at the start of this one. */
  summary: SummaryEntry[] | null;
}

/** The order players' turns are shown and applied in this round. */
export function roundOrder(sim: Pick<SimulState, "first">, n: number): number[] {
  return Array.from({ length: n }, (_, k) => (sim.first + k) % n);
}

/** Identifies the stage in progress: it changes whenever a stage's timer should restart. */
export function stageKey(state: GameState): string {
  if (state.phase.t === "gameOver") return "over";
  if (!state.simul) return state.phase.t;
  return `${state.simul.round}:${state.simul.stage}`;
}

/** Milliseconds from the stage starting until its timer runs out. */
export function stageMs(state: GameState): number {
  if (!state.simul) return Infinity;
  return (state.simul.stage === "sell" ? SELL_SECONDS : ACT_SECONDS) * 1000;
}

/** Players still to roll (`sell`) or to end their turn (`act`): the stage ends without them. */
export function waitingOn(state: GameState): number[] {
  const sim = state.simul;
  if (!sim || state.phase.t === "gameOver") return [];
  return sim.turns.flatMap((t, i) => ((sim.stage === "sell" ? t.rolled : t.done) ? [] : [i]));
}

/** Players who haven't ended their turn yet: the round ends without them. */
export function stillPlaying(state: GameState): number[] {
  const sim = state.simul;
  if (!sim || state.phase.t === "gameOver") return [];
  return sim.turns.flatMap((t, i) => (t.done ? [] : [i]));
}

/**
 * Seat `seat`'s private game: the shared state (everyone else as they were at the start of the
 * round) with this player's own copy of themselves, the market, their phase and their log.
 */
export function view(state: GameState, seat: number): GameState {
  const sim = state.simul;
  if (!sim) return state;
  const t = sim.turns[seat];
  return {
    ...state,
    simul: undefined,
    current: seat,
    players: state.players.map((p, i) => (i === seat ? t.player : p)),
    market: t.market,
    phase: t.phase,
    // Their own throw, once they've rolled.
    dice: t.rolled ? t.dice : null,
    lastLanding: t.lastLanding,
    lastMarketDelta: t.lastMarketDelta,
    log: [...t.log, ...state.log],
    nextLogId: state.nextLogId + t.log.length,
    turnLogStart: state.nextLogId,
  };
}

/** Copy a seat's private game back into its turn. */
function absorb(s: GameState, seat: number, v: GameState) {
  const t = s.simul!.turns[seat];
  t.player = v.players[seat];
  t.market = v.market;
  t.lastLanding = v.lastLanding;
  t.lastMarketDelta = v.lastMarketDelta;
  t.log = v.log.filter((e) => e.id >= s.nextLogId);
  // Ending the turn (or going broke) passes play on in the private game: the turn is over.
  if (v.current !== seat) {
    t.done = true;
    t.phase = { t: "preRoll" };
  } else {
    t.phase = v.phase;
  }
  const at = t.player.pos;
  const last = t.path.length ? t.path[t.path.length - 1] : t.pathFrom;
  if (t.rolled && at && JSON.stringify(at) !== JSON.stringify(last)) t.path.push(at);
}

/** Apply one rules action to a seat's private game. False if it isn't allowed. */
function applyTo(s: GameState, seat: number, action: Action): boolean {
  const v = view(s, seat);
  const next = reducer(v, action);
  if (next === v) return false;
  absorb(s, seat, next);
  return true;
}

/** Walk a seat's token until it needs a decision or lands (a timed-out player enters meetings). */
function advance(s: GameState, seat: number) {
  const t = s.simul!.turns[seat];
  for (let guard = 0; guard < 100 && !t.done; guard++) {
    if (t.phase.t === "moving") applyTo(s, seat, { type: "step" });
    else if (t.phase.t === "detour" && t.timedOut) applyTo(s, seat, { type: "detour", enter: true });
    // Out of time at START or the Exchange: the first way offered (keep going around, if that's one).
    else if (t.phase.t === "chooseWay" && t.timedOut) applyTo(s, seat, { type: "chooseWay", way: t.phase.ways[0] });
    else break;
  }
}

function privateLog(s: GameState, seat: number, text: string, tone?: LogEntry["tone"]) {
  const t = s.simul!.turns[seat];
  t.log.unshift({ id: s.nextLogId + t.log.length, playerId: seat, text, ...(tone ? { tone } : {}) });
}

function freshTurn(p: Player, market: number): SimulTurn {
  return {
    player: structuredClone(p),
    market,
    phase: { t: "preRoll" },
    dice: null,
    lastLanding: null,
    lastMarketDelta: 0,
    log: [],
    rolled: false,
    done: false,
    pathFrom: null,
    path: [],
  };
}

// ---------------------------------------------------------------------------
// Decisions
// ---------------------------------------------------------------------------

/** A player's choice in a simultaneous round. "rollDice" throws their (hidden) dice. */
export type SimulDecision = Action | { type: "rollDice" };

/** Actions allowed in each stage (everything else belongs to the shared game or isn't a choice). */
const SELL_ACTIONS = new Set<Action["type"]>(["sell", "setCareer", "goToMarket"]);
const ACT_ACTIONS = new Set<Action["type"]>(["detour", "chooseWay", "buy", "forcedSell", "goBroke", "endTurn"]);

/** Apply `seat`'s decision without moving the round on. False if it isn't allowed now. */
function decide(s: GameState, seat: number, d: SimulDecision, rollDie: () => number): boolean {
  const t = s.simul!.turns[seat];
  if (!t || t.done) return false;
  if (!t.rolled) {
    if (d.type === "rollDice") {
      if (!canRoll(view(s, seat))) return false;
      rollFor(s, seat, [rollDie(), rollDie()]);
      return true;
    }
    return SELL_ACTIONS.has(d.type) && applyTo(s, seat, d);
  }
  if (d.type === "rollDice" || !ACT_ACTIONS.has(d.type)) return false;
  if (!applyTo(s, seat, d)) return false;
  advance(s, seat);
  return true;
}

/** `seat` throws `dice`: their token walks at once, and every worker it hits is paid. */
function rollFor(s: GameState, seat: number, dice: [number, number]) {
  const t = s.simul!.turns[seat];
  t.rolled = true;
  t.dice = dice;
  t.pathFrom = t.player.pos;
  t.path = [];
  applyTo(s, seat, { type: "roll", dice, noSalaries: true });
  // Salaries: a worker is paid for every throw of the round that hits their numbers, whenever
  // it's thrown (their own included, and after they've ended their turn).
  const total = dice[0] + dice[1];
  s.simul!.turns.forEach((other, to) => {
    const w = other.player;
    if (w.status !== "work" || w.career === null) return;
    const career = CAREERS[w.career];
    if (!career.rolls.includes(total)) return;
    const salary = salaryOf(career, s.balancedCareers);
    w.cash += salary;
    const whose = to === seat ? "your" : `${s.players[seat].name}'s`;
    privateLog(s, to, `earns a $${salary} ${career.name} salary (${whose} ${total})`, "money");
  });
  advance(s, seat);
}

/** Everyone is done: apply the market moves in order, merge everyone's turn, start the next round. */
function finishRound(s: GameState) {
  const sim = s.simul!;
  const n = s.players.length;
  const summary: SummaryEntry[] = [];
  const merged: LogEntry[] = [];
  let market = s.market;
  // Bull & Bear: every landing this round moved the market by the trend everyone saw; each corner
  // landed on flips it once the round is over.
  let flips = 0;
  for (const seat of roundOrder(sim, n)) {
    const t = sim.turns[seat];
    const before = market;
    if (t.lastLanding) market = moveMarket(market, landingMove(t.lastLanding, s.trend));
    if (s.trend && t.lastLanding?.kind === "track" && TRACK[t.lastLanding.index].kind === "corner") flips++;
    // Their own log quoted their private market; quote the real one.
    const lines = [...t.log].reverse().map((e) => ({
      ...e,
      text: e.text.replace(/: market (UP|DOWN) (\d+) \(\d+ → \d+\)$/, `: market $1 $2 (${before} → ${market})`),
    }));
    if (t.timedOut) lines.unshift({ id: 0, playerId: seat, text: "ran out of time", tone: "bad" });
    summary.push({
      playerId: seat,
      lines: lines.map((e) => ({ text: e.text, ...(e.tone ? { tone: e.tone } : {}) })),
      from: s.players[seat].pos,
      before,
      after: market,
      dice: t.dice,
      where: t.player.status === "work" ? "At work" : posName(t.player.pos),
    });
    merged.push(...lines);
  }
  if (s.trend && flips > 0) {
    if (flips % 2) s.trend = s.trend === 1 ? -1 : 1;
    const text =
      flips % 2
        ? `The trend flips: the ${bullSides(s.trend)} sides now push the market up`
        : `The trend flips ${flips} times: the ${bullSides(s.trend)} sides still push the market up`;
    merged.push({ id: 0, playerId: null, text });
  }
  s.players = sim.turns.map((t) => t.player);
  s.lastMarketDelta = market - s.market;
  s.market = market;
  s.lastLanding = null;
  s.dice = null;
  s.turn += n;
  for (const e of merged) {
    s.log.unshift({ ...e, id: s.nextLogId++ });
  }
  if (s.log.length > 200) s.log.length = 200;
  s.turnLogStart = s.nextLogId;

  // Winning: worth the target at the start of a round, using the round's final prices. If
  // several are, the richest wins (then the lowest seat).
  const winner = [...s.players]
    .filter((p) => netWorth(p, s.market) >= s.target)
    .sort((a, b) => netWorth(b, s.market) - netWorth(a, s.market) || a.id - b.id)[0];
  s.simul = {
    stage: "sell",
    round: sim.round + 1,
    first: (sim.first + 1) % n,
    turns: s.players.map((p) => freshTurn(p, s.market)),
    summary,
  };
  if (winner) {
    s.phase = { t: "gameOver", winnerId: winner.id, reason: "target" };
    s.log.unshift({
      id: s.nextLogId++,
      playerId: winner.id,
      text: `reaches $${fmt(netWorth(winner, s.market))} and wins!`,
      tone: "money",
    });
  }
}

/** Let the bots play their part of the stage, and move the round on while everyone's done. */
function settle(s: GameState, rollDie: () => number) {
  for (let guard = 0; guard < 4 && s.simul && s.phase.t !== "gameOver"; guard++) {
    const sim = s.simul;
    sim.turns.forEach((t, seat) => {
      if (!t.player.isBot) return;
      for (let k = 0; k < 30 && !t.done; k++) {
        const move = botMove(view(s, seat));
        if (!move || !decide(s, seat, move, rollDie)) {
          // Nothing sensible to do: let the turn play itself.
          autoPlay(s, seat, rollDie);
          break;
        }
      }
    });
    if (sim.stage === "sell") {
      if (waitingOn(s).length > 0) return;
      // Everyone has rolled: whoever is still trading gets the act stage's time.
      sim.stage = "act";
    }
    if (stillPlaying(s).length > 0) return;
    finishRound(s);
    // Only one round per call, even if every seat is a bot.
    if (s.simul.turns.every((t) => t.player.isBot)) return;
  }
}

/** Time ran out for `seat`: roll without selling (sell), or end the turn without trading (act). */
function autoPlay(s: GameState, seat: number, rollDie: () => number) {
  const sim = s.simul!;
  const t = sim.turns[seat];
  if (sim.stage === "sell") {
    if (t.rolled) return;
    t.timedOut = true;
    const p = t.player;
    if (p.status === "work" && p.career === null) applyTo(s, seat, { type: "setCareer", career: 0 });
    if (mustGoToMarket(t.player)) applyTo(s, seat, { type: "goToMarket", start: START_SQUARES[0] });
    if (!decide(s, seat, { type: "rollDice" }, rollDie)) {
      // Can't roll for some reason: sit the round out.
      t.rolled = true;
      t.dice = [rollDie(), rollDie()];
    }
    return;
  }
  for (let guard = 0; guard < 50 && !t.done; guard++) {
    const ph = t.phase;
    const p = t.player;
    if (ph.t === "detour") decide(s, seat, { type: "detour", enter: true }, rollDie);
    else if (ph.t === "chooseWay") decide(s, seat, { type: "chooseWay", way: ph.ways[0] }, rollDie);
    else if (ph.t === "afterRoll") decide(s, seat, { type: "endTurn" }, rollDie);
    else if (ph.t === "raiseCash") {
      // Sell the biggest holding (at the lowest price) first, until the fee is covered.
      const held = STOCK_ORDER.filter((id) => p.shares[id] > 0).sort(
        (a, b) => p.shares[b] * lowestPrice(b) - p.shares[a] * lowestPrice(a),
      );
      const short = ph.owed - p.cash;
      const total = held.reduce((v, id) => v + p.shares[id] * lowestPrice(id), 0);
      if (total < short) decide(s, seat, { type: "goBroke" }, rollDie);
      else {
        const id = held[0];
        const qty = Math.min(p.shares[id], Math.ceil(short / lowestPrice(id)));
        decide(s, seat, { type: "forcedSell", stock: id, qty }, rollDie);
      }
    } else if (ph.t === "moving") advance(s, seat);
    else {
      t.done = true;
      t.phase = { t: "preRoll" };
    }
  }
  if (!t.done) {
    t.done = true;
    t.phase = { t: "preRoll" };
  }
}

// ---------------------------------------------------------------------------
// Entry points (each returns a new state, or null when nothing changed)
// ---------------------------------------------------------------------------

/** Start the first round once occupations are chosen. */
export function beginRounds(state: GameState, rollDie: () => number): GameState | null {
  if (!state.simultaneous || state.simul || state.phase.t !== "preRoll") return null;
  const s = structuredClone(state);
  s.simul = {
    stage: "sell",
    round: 1,
    first: 0,
    turns: s.players.map((p) => freshTurn(p, s.market)),
    summary: null,
  };
  settle(s, rollDie);
  return s;
}

/** `seat` makes a decision in the current round. */
export function simulMove(
  state: GameState,
  seat: number,
  decision: SimulDecision,
  rollDie: () => number,
): GameState | null {
  if (!state.simul || state.phase.t === "gameOver") return null;
  const s = structuredClone(state);
  if (!decide(s, seat, decision, rollDie)) return null;
  settle(s, rollDie);
  return s;
}

/** The stage's time is up: everyone still playing it is played for. */
export function simulTimeout(state: GameState, key: string, rollDie: () => number): GameState | null {
  if (!state.simul || state.phase.t === "gameOver" || stageKey(state) !== key) return null;
  const s = structuredClone(state);
  for (const seat of waitingOn(s)) autoPlay(s, seat, rollDie);
  settle(s, rollDie);
  return s;
}

/** A player leaves mid-game: a bot plays their seat from now on (finishing this stage at once). */
export function simulReplaceWithBot(state: GameState, seat: number, rollDie: () => number): GameState | null {
  const sim = state.simul;
  if (!sim || state.phase.t === "gameOver" || !state.players[seat] || state.players[seat].isBot) return null;
  const s = structuredClone(state);
  s.players[seat].isBot = true;
  s.simul!.turns[seat].player.isBot = true;
  privateLog(s, seat, "left the game. A bot plays for them now.");
  settle(s, rollDie);
  return s;
}
