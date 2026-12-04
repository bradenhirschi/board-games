import type { BotMove } from "./bot";
import { START_SQUARES, TRACK, directionFor, type Dir } from "./board";
import {
  BROKER_FEE_PER_SHARE,
  START_FEE,
  canRoll,
  mustGoToMarket,
  totalShares,
  type GameState,
  type Player,
  type Pos,
} from "./engine";
import { HARD, chance, hardBotMove, plainWalk, standings, type Thinking } from "./hardBot";
import type { RankedBotId } from "./ranked";
import { STOCK_ORDER, lowestPrice, priceAt, pricePosition, type StockId } from "./stocks";

/*
 * The ranked computer players. Each has a personality (see `RANKED_BOTS` in ranked.ts for how the
 * game describes them); their ratings come from playing each other (see ranked.ts).
 * - Pete, Dottie, Gus, Hank, Ned and Rose follow simple habits (`Habits`).
 * - Della buys all she can and covers broker fees before she rolls, nothing more.
 * - Dr. Vera Lund is the hard bot (`hardBot.ts`).
 * - Ticker Tess thinks like Vera, two rolls ahead, and plays for growth: she sizes her buys, picks her
 *   START square, and takes big risks only when her opponent is about to win.
 * - The Chairman thinks like Tess, three rolls ahead.
 * In the round robin that set the ratings (ranked.ts), Tess beat Vera 63 games in 100 and the Chairman
 * beat Tess 58 in 100. Modelling the opponent's move of the market between rolls (`watchesRival`) made
 * the Chairman weaker, so neither uses it. Ned's panic selling makes him the weakest after Pete.
 */

const pick = <T>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];
const NEVER = Infinity;

interface Habits {
  /** Occupations it takes when it has to go back to work. */
  careers: number[];
  /** Sell a holding once its price is this far up its ladder (0 = cheapest, 1 = dearest). */
  sellAt: number;
  /** Fraction of spare cash to spend on `stock`, by how cheap it is on its ladder (0–1). */
  appetite: (r: number, stock: StockId) => number;
  /** Cash kept back: START fee + broker fees on everything held (× this). */
  reserve: number;
  /** Chance of going into a shareholders' meeting it can enter. */
  meetings: number;
  /** Sell everything in a stock whose SELL ALL square this roll could land on. */
  panics?: boolean;
}

// Policeman, Prospector (the occupations that pay least); Doctor, Deep Sea Diver (the most).
const POOR_CAREERS = [0, 1];
const GOOD_CAREERS = [2, 3];

/** Aunt Dottie's favourite colours. */
const DOTTIE_LIKES: StockId[] = ["ALCOA", "MAYTAG", "WOOL"];

const HABITS: Partial<Record<RankedBotId, Habits>> = {
  pete: { careers: POOR_CAREERS, sellAt: NEVER, appetite: () => 0.5, reserve: 0.5, meetings: 0.25 },
  dottie: {
    careers: POOR_CAREERS,
    sellAt: 0.92,
    appetite: (_, id) => (DOTTIE_LIKES.includes(id) ? 0.3 : 0),
    reserve: 1,
    meetings: 0.5,
  },
  gus: {
    careers: POOR_CAREERS,
    sellAt: 0.92,
    appetite: () => 0.15 + Math.random() * 0.5,
    reserve: 0.3,
    meetings: 0.5,
  },
  hank: { careers: GOOD_CAREERS, sellAt: NEVER, appetite: () => 1, reserve: 0, meetings: 1 },
  ned: {
    careers: GOOD_CAREERS,
    sellAt: 0.7,
    appetite: (r) => (r <= 0.5 ? 0.5 : 0.2),
    reserve: 2.5,
    meetings: 1,
    panics: true,
  },
  rose: {
    careers: GOOD_CAREERS,
    sellAt: 0.76,
    appetite: (r) => (r <= 0.3 ? 0.9 : r <= 0.5 ? 0.6 : r <= 0.7 ? 0.3 : 0),
    reserve: 1,
    meetings: 1,
  },
};

/** Where each dice total would take a player from `pos`, walking past meetings, with its chance. */
function reachable(pos: Pos): [Pos, number][] {
  const out: [Pos, number][] = [];
  for (let t = 2; t <= 12; t++) {
    const dir: Dir = pos.kind === "track" ? directionFor(pos.index, t) : "cw";
    out.push([plainWalk(pos, t, dir), chance(t)]);
  }
  return out;
}

function habitMove(state: GameState, h: Habits): BotMove | null {
  const ph = state.phase;
  const p = state.players[state.current];
  switch (ph.t) {
    case "preRoll": {
      if (p.status === "work") {
        if (mustGoToMarket(p)) return { type: "goToMarket", start: pick(START_SQUARES) };
        if (p.career === null) return { type: "setCareer", career: pick(h.careers) };
        return { type: "rollDice" };
      }
      if (h.panics && p.pos) {
        for (const [pos] of reachable(p.pos)) {
          const sq = pos.kind === "track" ? TRACK[pos.index] : null;
          if (sq?.kind === "sellAll" && p.shares[sq.stock] > 0)
            return { type: "sell", stock: sq.stock, qty: p.shares[sq.stock] };
        }
      }
      const dear = STOCK_ORDER.find((id) => p.shares[id] > 0 && pricePosition(id, state.market) >= h.sellAt);
      if (dear) return { type: "sell", stock: dear, qty: p.shares[dear] };
      return canRoll(state) ? { type: "rollDice" } : null;
    }
    case "detour":
      return { type: "detour", enter: Math.random() < h.meetings };
    case "afterRoll": {
      const offer = ph.buy;
      if (!offer || offer.bought > 0 || offer.max === 0) return { type: "endTurn" };
      const reserve = (START_FEE + BROKER_FEE_PER_SHARE * totalShares(p)) * h.reserve;
      const spare = Math.max(0, p.cash - reserve);
      const appetite = h.appetite(pricePosition(offer.stock, state.market), offer.stock);
      const qty = offer.limited
        ? spare >= offer.price && appetite > 0
          ? 1
          : 0
        : Math.min(offer.max, Math.floor((spare * appetite) / offer.price));
      return qty > 0 ? { type: "buy", qty } : { type: "endTurn" };
    }
    case "raiseCash":
      return forcedSale(p, ph.owed);
    default:
      return null;
  }
}

/** Raise what's owed by selling the biggest holding first, or go broke if it can't be raised. */
function forcedSale(p: Player, owed: number): BotMove {
  const held = STOCK_ORDER.filter((id) => p.shares[id] > 0).sort(
    (a, b) => p.shares[b] * lowestPrice(b) - p.shares[a] * lowestPrice(a),
  );
  const raisable = held.reduce((cash, id) => cash + p.shares[id] * lowestPrice(id), p.cash);
  if (raisable < owed) return { type: "goBroke" };
  const id = held[0];
  return { type: "forcedSell", stock: id, qty: Math.min(p.shares[id], Math.ceil((owed - p.cash) / lowestPrice(id))) };
}

/** Della: buys all she can afford, goes into every meeting, and covers any fee this roll could cost. */
function dellaMove(state: GameState): BotMove | null {
  const ph = state.phase;
  const p = state.players[state.current];
  switch (ph.t) {
    case "preRoll": {
      if (p.status === "work") {
        if (mustGoToMarket(p)) return { type: "goToMarket", start: pick(START_SQUARES) };
        if (p.career === null) return { type: "setCareer", career: pick(GOOD_CAREERS) };
        return { type: "rollDice" };
      }
      if (!p.pos) return null;
      // The biggest fee this roll could cost: a broker fee on everything held, or the START fee.
      let fee = 0;
      for (const [pos] of reachable(p.pos)) {
        const sq = pos.kind === "track" ? TRACK[pos.index] : null;
        if (sq?.kind === "corner") fee = Math.max(fee, BROKER_FEE_PER_SHARE * totalShares(p));
        if (sq?.kind === "start") fee = Math.max(fee, START_FEE);
      }
      if (p.cash < fee) {
        // Sell from the biggest holding; each share sold also takes $10 off a broker fee.
        const id = STOCK_ORDER.filter((s) => p.shares[s] > 0).sort(
          (a, b) => p.shares[b] * priceAt(b, state.market) - p.shares[a] * priceAt(a, state.market),
        )[0];
        if (id) {
          const price = priceAt(id, state.market);
          const perShare = fee === START_FEE ? price : price + BROKER_FEE_PER_SHARE;
          const qty = Math.min(p.shares[id], Math.ceil((fee - p.cash) / perShare));
          return { type: "sell", stock: id, qty };
        }
      }
      return canRoll(state) ? { type: "rollDice" } : null;
    }
    case "detour":
      return { type: "detour", enter: true };
    case "afterRoll": {
      const offer = ph.buy;
      return offer && offer.bought === 0 && offer.max > 0 ? { type: "buy", qty: offer.max } : { type: "endTurn" };
    }
    case "raiseCash":
      return forcedSale(p, ph.owed);
    default:
      return null;
  }
}

/** Scoring for growth: a log of worth, so a loss hurts more than the same gain helps. */
const CUSHION = 300;
const growth = (worth: number) => Math.log(Math.max(worth, 0) + CUSHION);

/** How close to the target (as a share of it) an opponent must be before Tess and the Chairman chase. */
const RACE_LATE = 0.6;

/**
 * Tess's and the Chairman's scoring for the state of the race, looking `depth` rolls ahead. Normally
 * they play for growth. When the opponent is close to winning and ahead of them, they need a big
 * swing: they score worth as it is (taking more risk).
 */
function raceThinking(state: GameState, depth: number): Thinking {
  const { me, rival } = standings(state);
  const desperate = rival >= state.target * RACE_LATE && rival > me;
  return {
    score: desperate ? (w) => w : growth,
    brokeScore: desperate ? () => 0 : () => growth(0) - 1,
    depth,
    pickStart: true,
    sizeBuys: true,
    watchesRival: false,
  };
}

export function rankedBotMove(state: GameState, id: RankedBotId): BotMove | null {
  switch (id) {
    case "chairman":
      return hardBotMove(state, raceThinking(state, 3));
    case "tess":
      return hardBotMove(state, raceThinking(state, 2));
    case "vera":
      return hardBotMove(state, HARD);
    case "della":
      return dellaMove(state);
    default:
      return habitMove(state, HABITS[id]!);
  }
}
