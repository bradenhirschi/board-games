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
  type Side,
  type Trend,
} from "./board";
import { avenueSquare, avenueStep, chooseWay, exchangeFee, waysAt, type Ave, type Way } from "./bigBoard";
import {
  BROKER_FEE_PER_SHARE,
  START_FEE,
  landingMove,
  mustGoToMarket,
  netWorth,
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
 *
 * The same thinking, configured by `Thinking`, also plays the strongest ranked bots: they score
 * outcomes for growth rather than average worth, size their purchases against the next roll, pick
 * their START square, and (the Chairman) look a second roll ahead.
 */

export interface Thinking {
  /** How the bot scores a wallet worth `worth` (to it) after a landing. */
  score: (worth: number) => number;
  /** The score of going broke, given what the wallet was worth before the roll. */
  brokeScore: (before: number) => number;
  /** Rolls to look ahead: 1 scores where this roll lands; each more plays out its next roll from there. */
  depth: number;
  /** Choose the START square (else one at random). */
  pickStart: boolean;
  /** Weigh how many shares to buy against the next roll (else all it can afford). */
  sizeBuys: boolean;
  /** Count the opponent's move of the market between its rolls (else assume the market stays put). */
  watchesRival: boolean;
}

/** The plain hard bot (Dr. Vera Lund in ranked). */
export const HARD: Thinking = {
  score: (worth) => worth,
  brokeScore: (before) => BROKE * before,
  depth: 1,
  pickStart: false,
  sizeBuys: false,
  watchesRival: false,
};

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

/** The chance of throwing `total` with two dice. */
export const chance = (total: number) => (6 - Math.abs(total - 7)) / 36;

interface Wallet {
  cash: number;
  shares: Holdings;
}

/** What one share is worth to the bot at this market level. */
export function shareValue(id: StockId, market: number): number {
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

/** Where the market goes when a player lands on `pos` (`trend`: the Bull & Bear board's). */
function marketAfter(market: number, pos: Pos, trend?: Trend): number {
  return moveMarket(market, landingMove(pos, trend));
}

/** The wallet's worth at board prices (what the Exchange fee is charged on). */
function boardWorth(w: Wallet, market: number): number {
  return STOCK_ORDER.reduce((v, id) => v + w.shares[id] * priceAt(id, market), w.cash);
}

/**
 * The wallet after landing on `pos`: splits, fees, SELL ALL and dividends, the market there, and
 * (Bull & Bear) the trend after it. `bargain` is what buying all it can afford there would add to
 * its worth. Null: it goes broke.
 */
function land(
  start: Wallet,
  startMarket: number,
  pos: Pos,
  toll = 0,
  trend?: Trend,
  big = false,
): { w: Wallet; market: number; bargain: number; trend?: Trend } | null {
  const w: Wallet = { cash: start.cash, shares: { ...start.shares } };
  if (pos.kind === "lane" || pos.kind === "exchange") {
    if (pos.kind === "lane") {
      const id = entranceStock(LANES[pos.lane].entries[pos.from]);
      if (id) w.shares[id] *= 1 + laneSplit(pos.lane, pos.from, pos.p, trend !== undefined);
    }
    return payFee(w, toll, startMarket) ? { w, market: startMarket, bargain: 0, trend } : null;
  }
  const sq = pos.kind === "avenue" ? ({ kind: "stock", ...avenueSquare(pos) } as const) : TRACK[pos.index];
  const market = marketAfter(startMarket, pos, trend);
  let fee = 0;
  let bargain = 0;
  switch (sq.kind) {
    case "start":
      fee = big ? 0 : START_FEE;
      break;
    case "corner":
      fee = BROKER_FEE_PER_SHARE * STOCK_ORDER.reduce((n, id) => n + w.shares[id], 0);
      if (trend) trend = trend === 1 ? -1 : 1;
      break;
    case "sellAll":
      w.cash += w.shares[sq.stock] * lowestPrice(sq.stock);
      w.shares[sq.stock] = 0;
      break;
    case "stock": {
      w.cash += w.shares[sq.stock] * sq.dividend;
      const price = priceAt(sq.stock, market);
      const affordable = Math.floor(w.cash / price);
      const limited = "limitOne" in sq && !!sq.limitOne;
      bargain = (limited ? Math.min(1, affordable) : affordable) * Math.max(0, shareValue(sq.stock, market) - price);
      break;
    }
  }
  if (!payFee(w, fee + toll, market)) return null;
  return { w, market, bargain, trend };
}

/** The bot's score for landing on `pos` (and, at depth 2, the rolls that follow). */
function landingValue(start: Wallet, startMarket: number, pos: Pos, ctx: Context, toll = 0): number {
  const after = land(start, startMarket, pos, toll, ctx.trend, ctx.big);
  if (!after) return ctx.think.brokeScore(worth(start, startMarket));
  if (ctx.depth <= 1) return ctx.think.score(worth(after.w, after.market) + after.bargain);
  // Deeper: buy what it would buy here, let the opponent move the market (if it watches), then roll again.
  const w = after.w;
  if (pos.kind === "track" || pos.kind === "avenue") {
    const sq = pos.kind === "avenue" ? ({ kind: "stock", ...avenueSquare(pos) } as const) : TRACK[pos.index];
    if (sq.kind === "stock" && shareValue(sq.stock, after.market) > priceAt(sq.stock, after.market)) {
      const price = priceAt(sq.stock, after.market);
      const limited = "limitOne" in sq && !!sq.limitOne;
      const qty = limited ? Math.min(1, Math.floor(w.cash / price)) : Math.floor(w.cash / price);
      w.cash -= qty * price;
      w.shares[sq.stock] += qty;
    }
  }
  return nextRollValue(w, after.market, pos, { ...ctx, depth: ctx.depth - 1, trend: after.trend });
}

interface Context {
  think: Thinking;
  depth: number;
  /** Where the opponent stands (for depth 2 and sized buys), or null if they're not on the board. */
  rival: Pos | null;
  /** Playing the Big Board (avenues and the Exchange). */
  big: boolean;
  /** Bull & Bear: the trend (absent on the other boards). */
  trend?: Trend;
}

/** A token mid-move: where it is and which way it's heading (Big Board: on an avenue, and the fees owed). */
interface Walker {
  pos: Pos;
  dir: Dir;
  ave?: Ave;
  from?: Side;
  /** Exchange fees owed so far this move. */
  toll: number;
}

/** The heading a token starts its turn with from `pos` for a throw of `total` (before any choice). */
function startWalker(pos: Pos, total: number): Walker {
  const dir: Dir = pos.kind === "track" ? directionFor(pos.index, total) : "cw";
  return { pos, dir, ave: pos.kind === "avenue" ? "in" : undefined, toll: 0 };
}

/**
 * The best landing value with `steps` still to walk, choosing at each meeting entrance whether to go
 * in, and (Big Board) which way to go at START and the Exchange. Mirrors the engine's walk: no straight
 * turn back into the meeting just left, and a skipped entrance isn't offered again on the same step.
 * `choice`: "start" at the start of a turn (START and the Exchange offer every way), "chosen" when the
 * way from this square has just been picked.
 */
function bestWalk(
  w: Wallet,
  market: number,
  walker: Walker,
  steps: number,
  leftLane: number | null,
  skipAt: number | null,
  ctx: Context,
  choice: "start" | "chosen" | null = null,
): number {
  let { pos, dir, ave, from, toll } = walker;
  for (; steps > 0; steps--) {
    if (ctx.big) {
      const ways = choice === "chosen" ? [] : waysAt(pos, choice === "start", dir, ave, from);
      choice = null;
      if (ways.length) {
        let best = -Infinity;
        for (const way of ways) {
          const h = chooseWay(way, dir);
          const next = { pos, dir: h.dir, ave: h.ave, from, toll };
          best = Math.max(best, bestWalk(w, market, next, steps, leftLane, null, ctx, "chosen"));
        }
        return best;
      }
      const next = avenueStep(pos, ave);
      if (next) {
        pos = next.pos;
        ave = next.ave;
        if (next.from) from = next.from;
        if (next.toll) toll += exchangeFee(boardWorth(w, market));
        skipAt = null;
        continue;
      }
    }
    if (pos.kind === "track") {
      const entry = laneAtEntrance(pos.index);
      const stock = entranceStock(pos.index);
      if (entry && stock && w.shares[stock] > 0 && entry.lane !== leftLane && skipAt !== pos.index) {
        const inside: Pos = { kind: "lane", lane: entry.lane, from: entry.from, p: 0 };
        return Math.max(
          bestWalk(w, market, { pos: inside, dir, toll }, steps - 1, null, null, ctx),
          bestWalk(w, market, { pos, dir, ave, from, toll }, steps, null, pos.index, ctx, "chosen"),
        );
      }
      pos = { kind: "track", index: step(pos.index, dir) };
    } else if (pos.kind === "lane") {
      if (pos.p < LANE_LENGTH - 1) {
        pos = { ...pos, p: pos.p + 1 };
      } else {
        dir = exitDirection(pos.lane, pos.from);
        leftLane = pos.lane;
        pos = { kind: "track", index: LANES[pos.lane].entries[1 - pos.from] };
      }
    }
    skipAt = null;
  }
  return landingValue(w, market, pos, ctx, toll);
}

/**
 * Where `steps` more steps take a player who walks past every meeting entrance (or is already
 * inside). On the Big Board it takes the first way offered at each junction (a rough guess).
 */
export function plainWalk(pos: Pos, steps: number, dir: Dir, big = false): Pos {
  let ave: Ave | undefined = pos.kind === "avenue" ? "in" : undefined;
  let from: Side | undefined;
  let first = true;
  for (; steps > 0; steps--) {
    if (big) {
      const ways = waysAt(pos, first, dir, ave, from);
      first = false;
      if (ways.length) ({ dir, ave } = chooseWay(ways[0], dir));
      const next = avenueStep(pos, ave);
      if (next) {
        ({ pos, ave } = next);
        if (next.from) from = next.from;
        continue;
      }
    }
    if (pos.kind === "track") pos = { kind: "track", index: step(pos.index, dir) };
    else if (pos.kind !== "lane") break;
    else if (pos.p < LANE_LENGTH - 1) pos = { ...pos, p: pos.p + 1 };
    else {
      dir = exitDirection(pos.lane, pos.from);
      pos = { kind: "track", index: LANES[pos.lane].entries[1 - pos.from] };
    }
  }
  return pos;
}

/** The opponent's next roll: where the market could be after it, with the chance of each. */
function rivalMarkets(market: number, rival: Pos | null, big: boolean, trend?: Trend): [number, number][] {
  if (!rival) return [[market, 1]];
  const out: [number, number][] = [];
  for (let t = 2; t <= 12; t++) {
    const dir: Dir = rival.kind === "track" ? directionFor(rival.index, t) : "cw";
    out.push([marketAfter(market, plainWalk(rival, t, dir, big), trend), chance(t)]);
  }
  return out;
}

/** The value of the bot's next roll from `pos`, after the opponent has moved the market. */
function nextRollValue(w: Wallet, market: number, pos: Pos, ctx: Context): number {
  return rivalMarkets(market, ctx.rival, ctx.big, ctx.trend).reduce(
    (v, [m, c]) => v + c * rollValue(w, m, pos, ctx),
    0,
  );
}

/** Expected value to the bot of rolling from `pos` with this wallet. */
function rollValue(w: Wallet, market: number, pos: Pos, ctx: Context): number {
  let total = 0;
  for (let t = 2; t <= 12; t++) {
    total += chance(t) * bestWalk(w, market, startWalker(pos, t), t, null, null, ctx, "start");
  }
  return total;
}

/**
 * The sale before the roll that most improves the roll's expected value, if any. For each holding it
 * tries selling it all, or just enough to pay a broker fee or START fee (each share sold also lowers
 * the broker fee). One sale per call; the next call sees the new cash.
 */
function bestSale(p: Player, market: number, ctx: Context): { stock: StockId; qty: number } | null {
  const pos = p.pos!;
  let best = rollValue(p, market, pos, ctx) + 0.01;
  let choice: { stock: StockId; qty: number } | null = null;
  const fee = BROKER_FEE_PER_SHARE * totalShares(p);
  for (const id of STOCK_ORDER) {
    const held = p.shares[id];
    if (held === 0) continue;
    const price = priceAt(id, market);
    const cover = [
      Math.ceil((fee - p.cash) / (price + BROKER_FEE_PER_SHARE)),
      Math.ceil(((ctx.big ? 0 : START_FEE) - p.cash) / price),
    ];
    for (const qty of new Set([held, ...cover.filter((q) => q > 0 && q < held)])) {
      const v = rollValue({ cash: p.cash + qty * price, shares: { ...p.shares, [id]: held - qty } }, market, pos, ctx);
      if (v > best) {
        best = v;
        choice = { stock: id, qty };
      }
    }
  }
  return choice;
}

/** How many shares to buy: all it can afford, or (sizing buys) the amount that scores best over the next roll. */
function buyQty(p: Player, market: number, stock: StockId, price: number, max: number, ctx: Context): number {
  if (!ctx.think.sizeBuys || max <= 1) return max;
  let best = -Infinity;
  let choice = max;
  for (const qty of new Set([max, Math.floor((max * 3) / 4), Math.floor(max / 2), Math.floor(max / 4), 0])) {
    const w: Wallet = { cash: p.cash - qty * price, shares: { ...p.shares, [stock]: p.shares[stock] + qty } };
    const v = nextRollValue(w, market, p.pos!, { ...ctx, depth: 1 });
    if (v > best + 1e-9) {
      best = v;
      choice = qty;
    }
  }
  return choice;
}

/** The START square whose first roll scores best for this wallet. */
function bestStart(p: Player, market: number, ctx: Context): number {
  let best = -Infinity;
  let choice = START_SQUARES[0];
  for (const index of START_SQUARES) {
    const v = rollValue(p, market, { kind: "track", index }, { ...ctx, depth: 1 });
    if (v > best) {
      best = v;
      choice = index;
    }
  }
  return choice;
}

export function hardBotMove(state: GameState, think: Thinking = HARD): BotMove | null {
  const ph = state.phase;
  const p = state.players[state.current];
  const market = state.market;
  const rival = think.watchesRival
    ? (state.players.find((q) => q.id !== p.id && q.status === "market")?.pos ?? null)
    : null;
  const ctx: Context = { think, depth: think.depth, rival, big: state.board === "big", trend: state.trend };

  switch (ph.t) {
    case "preRoll": {
      if (p.status === "work") {
        if (mustGoToMarket(p))
          return {
            type: "goToMarket",
            start: think.pickStart
              ? bestStart(p, market, ctx)
              : START_SQUARES[Math.floor(Math.random() * START_SQUARES.length)],
          };
        // Doctor and Deep Sea Diver pay the most per throw on average.
        if (p.career === null) return { type: "setCareer", career: Math.random() < 0.5 ? 2 : 3 };
        return { type: "rollDice" };
      }
      if (!p.pos) return null;
      const sale = bestSale(p, market, ctx);
      return sale ? { type: "sell", ...sale } : { type: "rollDice" };
    }
    case "detour": {
      const entry = laneAtEntrance(ph.at);
      if (!entry || !p.pos) return { type: "detour", enter: true };
      const inside: Pos = { kind: "lane", lane: entry.lane, from: entry.from, p: 0 };
      const toll = ph.exchangeFee ?? 0;
      const enter = bestWalk(p, market, { pos: inside, dir: ph.dir, toll }, ph.remaining - 1, null, null, ctx);
      const here: Walker = { pos: p.pos, dir: ph.dir, ave: ph.ave, from: ph.from, toll };
      const skip = bestWalk(p, market, here, ph.remaining, null, ph.at, ctx, "chosen");
      return { type: "detour", enter: enter >= skip };
    }
    case "chooseWay": {
      if (!p.pos) return { type: "chooseWay", way: ph.ways[0] };
      return { type: "chooseWay", way: bestWay(state, ctx) };
    }
    case "afterRoll": {
      const offer = ph.buy;
      if (!offer || offer.bought > 0 || offer.max === 0 || shareValue(offer.stock, market) <= offer.price)
        return { type: "endTurn" };
      const qty = buyQty(p, market, offer.stock, offer.price, offer.max, ctx);
      return qty > 0 ? { type: "buy", qty } : { type: "endTurn" };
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

/** Big Board: the way (at START or the Exchange) whose walk lands best. */
export function bestWay(state: GameState, ctx?: Context): Way {
  const ph = state.phase;
  const p = state.players[state.current];
  if (ph.t !== "chooseWay" || !p.pos) throw new Error("not choosing a way");
  ctx ??= { think: HARD, depth: 1, rival: null, big: true };
  let best = -Infinity;
  let choice = ph.ways[0];
  for (const way of ph.ways) {
    const h = chooseWay(way, ph.dir);
    const walker: Walker = { pos: p.pos, dir: h.dir, ave: h.ave, from: ph.from, toll: ph.exchangeFee ?? 0 };
    const v = bestWalk(p, state.market, walker, ph.remaining, ph.leftLane, null, ctx, "chosen");
    if (v > best) {
      best = v;
      choice = way;
    }
  }
  return choice;
}

/** Net worth at board prices of the player and of their richest opponent (for race-aware scoring). */
export function standings(state: GameState): { me: number; rival: number } {
  const p = state.players[state.current];
  const rival = Math.max(0, ...state.players.filter((q) => q.id !== p.id).map((q) => netWorth(q, state.market)));
  return { me: netWorth(p, state.market), rival };
}
