import type { BotMove } from "./bot";
import {
  LANES,
  LANE_LENGTH,
  START_SQUARES,
  TRACK,
  directionFor,
  entranceStock,
  exitDirection,
  laneAtEntrance,
  laneSplit,
  step,
  type Dir,
} from "./board";
import {
  BROKER_FEE_PER_SHARE,
  START_FEE,
  mustGoToMarket,
  totalShares,
  type GameState,
  type Holdings,
  type Player,
  type Pos,
} from "./engine";
import { STOCKS, STOCK_ORDER, lowestPrice, moveMarket, priceAt, type StockId } from "./stocks";

/*
 * The "hard" computer player. It plays from a simple value model: a share is worth more than its
 * price, because shareholders' meetings multiply shares and nothing multiplies cash. From that:
 * - it spends all its cash on every stock it lands on (unless the price is far above average);
 * - before each roll it works out where each of the 11 dice totals would land it, and sells only
 *   what that says is worth selling, usually just enough to pay a broker fee it might land on;
 * - at a meeting entrance it compares going in with walking past, and picks the better landing.
 * In simulated two-player games it beats the normal bot about 7 times in 10.
 */

/**
 * How much more than its price a share is worth to the bot, from how often its meeting can be
 * reached, how much it pays, and what landing on its SELL ALL square costs. General Mills and
 * J. I. Case have the meetings passed most often, with the richest splits.
 */
const PREMIUM: Record<StockId, number> = {
  GMILLS: 0.48,
  CASE: 0.4,
  WOOL: 0.3,
  ISHOE: 0.24,
  AMMO: 0.22,
  MAYTAG: 0.2,
  ALCOA: 0.2,
  WPUB: 0.14,
};

/** Prices drift back toward the middle of the board: count this much of the gap to the average price. */
const REVERSION = 0.3;

/** Going broke loses everything and sends the player back to work: worse than ending up with nothing. */
const BROKE = -0.25;

const AVERAGE_PRICE = Object.fromEntries(
  STOCK_ORDER.map((id) => [id, STOCKS[id].ladder.reduce((a, b) => a + b, 0) / STOCKS[id].ladder.length]),
) as Record<StockId, number>;

const chance = (total: number) => (6 - Math.abs(total - 7)) / 36;

interface Wallet {
  cash: number;
  shares: Holdings;
}

/** What one share is worth to the bot at this market level. */
function shareValue(id: StockId, market: number): number {
  const price = priceAt(id, market);
  return (price + REVERSION * (AVERAGE_PRICE[id] - price)) * (1 + PREMIUM[id]);
}

function worth(w: Wallet, market: number): number {
  return STOCK_ORDER.reduce((v, id) => v + w.shares[id] * shareValue(id, market), w.cash);
}

/** Holdings in the order the bot would rather give them up at the lowest board price. */
function sellOrder(shares: Holdings, market: number): StockId[] {
  return STOCK_ORDER.filter((id) => shares[id] > 0).sort(
    (a, b) => shareValue(a, market) / lowestPrice(a) - shareValue(b, market) / lowestPrice(b),
  );
}

/** Pay a fee from `w`, selling at the lowest board price if the cash is short. False: it goes broke. */
function payFee(w: Wallet, fee: number, market: number): boolean {
  for (const id of sellOrder(w.shares, market)) {
    if (w.cash >= fee) break;
    const qty = Math.min(w.shares[id], Math.ceil((fee - w.cash) / lowestPrice(id)));
    w.shares[id] -= qty;
    w.cash += qty * lowestPrice(id);
  }
  if (w.cash < fee) return false;
  w.cash -= fee;
  return true;
}

/** What the wallet is worth to the bot after landing on `pos`: splits, fees, SELL ALL, the market move and the chance to buy. */
function landingValue(start: Wallet, startMarket: number, pos: Pos): number {
  const w: Wallet = { cash: start.cash, shares: { ...start.shares } };
  if (pos.kind === "lane") {
    const id = entranceStock(LANES[pos.lane].entries[pos.from]);
    if (id) w.shares[id] *= 1 + laneSplit(pos.lane, pos.from, pos.p);
    return worth(w, startMarket);
  }
  const sq = TRACK[pos.index];
  const market = sq.kind === "start" ? startMarket : moveMarket(startMarket, sq.move);
  let fee = 0;
  let bargain = 0;
  switch (sq.kind) {
    case "start":
      fee = START_FEE;
      break;
    case "corner":
      fee = BROKER_FEE_PER_SHARE * STOCK_ORDER.reduce((n, id) => n + w.shares[id], 0);
      break;
    case "sellAll":
      w.cash += w.shares[sq.stock] * lowestPrice(sq.stock);
      w.shares[sq.stock] = 0;
      break;
    case "stock": {
      w.cash += w.shares[sq.stock] * sq.dividend;
      const price = priceAt(sq.stock, market);
      const affordable = Math.floor(w.cash / price);
      bargain =
        (sq.limitOne ? Math.min(1, affordable) : affordable) * Math.max(0, shareValue(sq.stock, market) - price);
      break;
    }
  }
  if (!payFee(w, fee, market)) return BROKE * worth(start, startMarket);
  return worth(w, market) + bargain;
}

/**
 * The best landing value with `steps` still to walk, choosing at each meeting entrance whether to go
 * in. Mirrors the engine's walk: no straight turn back into the meeting just left, and a skipped
 * entrance isn't offered again on the same step.
 */
function bestWalk(
  w: Wallet,
  market: number,
  pos: Pos,
  steps: number,
  dir: Dir,
  leftLane: number | null,
  skipAt: number | null,
): number {
  for (; steps > 0; steps--) {
    if (pos.kind === "track") {
      const entry = laneAtEntrance(pos.index);
      const stock = entranceStock(pos.index);
      if (entry && stock && w.shares[stock] > 0 && entry.lane !== leftLane && skipAt !== pos.index) {
        const inside: Pos = { kind: "lane", lane: entry.lane, from: entry.from, p: 0 };
        return Math.max(
          bestWalk(w, market, inside, steps - 1, dir, null, null),
          bestWalk(w, market, pos, steps, dir, null, pos.index),
        );
      }
      pos = { kind: "track", index: step(pos.index, dir) };
    } else if (pos.p < LANE_LENGTH - 1) {
      pos = { ...pos, p: pos.p + 1 };
    } else {
      dir = exitDirection(pos.lane, pos.from);
      leftLane = pos.lane;
      pos = { kind: "track", index: LANES[pos.lane].entries[1 - pos.from] };
    }
    skipAt = null;
  }
  return landingValue(w, market, pos);
}

/** Expected value to the bot of rolling from `pos` with this wallet. */
function rollValue(w: Wallet, market: number, pos: Pos): number {
  let total = 0;
  for (let t = 2; t <= 12; t++) {
    const dir: Dir = pos.kind === "track" ? directionFor(pos.index, t) : "cw";
    total += chance(t) * bestWalk(w, market, pos, t, dir, null, null);
  }
  return total;
}

/**
 * The sale before the roll that most improves the roll's expected value, if any. For each holding it
 * tries selling it all, or just enough to pay a broker fee or START fee (each share sold also lowers
 * the broker fee). One sale per call; the next call sees the new cash.
 */
function bestSale(p: Player, market: number): { stock: StockId; qty: number } | null {
  const pos = p.pos!;
  let best = rollValue(p, market, pos) + 0.01;
  let choice: { stock: StockId; qty: number } | null = null;
  const fee = BROKER_FEE_PER_SHARE * totalShares(p);
  for (const id of STOCK_ORDER) {
    const held = p.shares[id];
    if (held === 0) continue;
    const price = priceAt(id, market);
    const cover = [Math.ceil((fee - p.cash) / (price + BROKER_FEE_PER_SHARE)), Math.ceil((START_FEE - p.cash) / price)];
    for (const qty of new Set([held, ...cover.filter((q) => q > 0 && q < held)])) {
      const v = rollValue({ cash: p.cash + qty * price, shares: { ...p.shares, [id]: held - qty } }, market, pos);
      if (v > best) {
        best = v;
        choice = { stock: id, qty };
      }
    }
  }
  return choice;
}

export function hardBotMove(state: GameState): BotMove | null {
  const ph = state.phase;
  const p = state.players[state.current];
  const market = state.market;

  switch (ph.t) {
    case "preRoll": {
      if (p.status === "work") {
        if (mustGoToMarket(p))
          return { type: "goToMarket", start: START_SQUARES[Math.floor(Math.random() * START_SQUARES.length)] };
        // Doctor and Deep Sea Diver pay the most per throw on average.
        if (p.career === null) return { type: "setCareer", career: Math.random() < 0.5 ? 2 : 3 };
        return { type: "rollDice" };
      }
      if (!p.pos) return null;
      const sale = bestSale(p, market);
      return sale ? { type: "sell", ...sale } : { type: "rollDice" };
    }
    case "detour": {
      const entry = laneAtEntrance(ph.at);
      if (!entry || !p.pos) return { type: "detour", enter: true };
      const inside: Pos = { kind: "lane", lane: entry.lane, from: entry.from, p: 0 };
      const enter = bestWalk(p, market, inside, ph.remaining - 1, ph.dir, null, null);
      const skip = bestWalk(p, market, p.pos, ph.remaining, ph.dir, null, ph.at);
      return { type: "detour", enter: enter >= skip };
    }
    case "afterRoll": {
      const offer = ph.buy;
      if (!offer || offer.max === 0 || shareValue(offer.stock, market) <= offer.price) return { type: "endTurn" };
      return { type: "buy", qty: offer.max };
    }
    case "raiseCash": {
      const order = sellOrder(p.shares, market);
      const raisable = order.reduce((cash, id) => cash + p.shares[id] * lowestPrice(id), p.cash);
      if (raisable < ph.owed) return { type: "goBroke" };
      const id = order[0];
      return {
        type: "forcedSell",
        stock: id,
        qty: Math.min(p.shares[id], Math.ceil((ph.owed - p.cash) / lowestPrice(id))),
      };
    }
    default:
      return null;
  }
}
