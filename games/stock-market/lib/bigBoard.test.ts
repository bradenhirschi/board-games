import { describe, expect, it } from "vitest";
import { botMove } from "./bot";
import { AVENUES, START_SQUARES, TRACK, sideOf } from "./board";
import { EXCHANGE_FEE_RATE, previewWay, startOf } from "./bigBoard";
import { BOT_LEVELS, newGame, reducer, type Action, type GameState, type Pos } from "./engine";
import { moveMarket, priceAt } from "./stocks";

const BOTTOM_START = startOf("bottom");

/** Two players on the Big Board, both already playing the market; player 0 stands on `pos`. */
function bigGame(pos: Pos, cash = 1000): GameState {
  const s = newGame(
    [
      { name: "P1", isBot: false },
      { name: "P2", isBot: false },
    ],
    100_000,
    "normal",
    true,
    false,
    false,
    "big",
  );
  s.players = s.players.map((p, i) => ({
    ...p,
    status: "market",
    pos: i === 0 ? pos : { kind: "track", index: START_SQUARES[1] },
    cash,
  }));
  return s;
}

/** Walk every step; stops at any decision. */
function walk(s: GameState): GameState {
  for (let guard = 0; guard < 100 && s.phase.t === "moving"; guard++) s = reducer(s, { type: "step" });
  return s;
}

const run = (s: GameState, ...actions: Action[]) => walk(actions.reduce((st, a) => walk(reducer(st, a)), s));

describe("Big Board", () => {
  it("is chosen at the start and leaves the classic game as it was", () => {
    expect(bigGame({ kind: "track", index: BOTTOM_START }).board).toBe("big");
    expect(newGame([{ name: "A", isBot: false }]).board).toBeUndefined();
  });

  it("lets a player on START pick any of its three ways after the roll", () => {
    const s = reducer(bigGame({ kind: "track", index: BOTTOM_START }), { type: "roll", dice: [1, 2] });
    expect(s.phase).toMatchObject({ t: "chooseWay", remaining: 3, ways: ["cw", "ccw", "in"] });
    expect(reducer(s, { type: "chooseWay", way: "top" })).toBe(s);
  });

  it("keeps the odd/even rule on the classic board", () => {
    const s = newGame([{ name: "A", isBot: false }], 100_000, "normal", true);
    s.players[0] = { ...s.players[0], status: "market", pos: { kind: "track", index: BOTTOM_START } };
    expect(reducer(s, { type: "roll", dice: [1, 2] }).phase).toMatchObject({ t: "moving", dir: "cw" });
  });

  it("walks up the avenue and lands on a company square there like any other", () => {
    const s = run(
      bigGame({ kind: "track", index: BOTTOM_START }),
      { type: "roll", dice: [1, 1] },
      {
        type: "chooseWay",
        way: "in",
      },
    );
    const sq = AVENUES.bottom[1];
    expect(s.players[0].pos).toEqual({ kind: "avenue", side: "bottom", k: 1 });
    expect(s.market).toBe(moveMarket(25, sq.move));
    // Heading up the avenue from START owes the Exchange fee, even short of the Exchange.
    expect(s.players[0].cash).toBe(1000 - 1000 * EXCHANGE_FEE_RATE);
    expect(s.phase).toMatchObject({
      t: "afterRoll",
      buy: { stock: sq.stock, limited: false },
      fee: { amount: 50, reason: "Exchange fee" },
    });
    if (s.phase.t === "afterRoll") expect(s.phase.buy!.price).toBe(priceAt(sq.stock, s.market));
  });

  it("charges 5% of net worth for heading up the avenue; the Exchange buys nothing and moves no market", () => {
    const s = run(
      bigGame({ kind: "track", index: BOTTOM_START }),
      { type: "roll", dice: [2, 2] },
      {
        type: "chooseWay",
        way: "in",
      },
    );
    expect(s.players[0].pos).toEqual({ kind: "exchange" });
    expect(s.market).toBe(25);
    expect(s.players[0].cash).toBe(1000 - 1000 * EXCHANGE_FEE_RATE);
    expect(s.phase).toMatchObject({ t: "afterRoll", buy: null, fee: { amount: 50, reason: "Exchange fee" } });
  });

  it("charges the fee once for the whole trip, and offers every way out of the Exchange but the way in", () => {
    let s = run(
      bigGame({ kind: "track", index: BOTTOM_START }),
      { type: "roll", dice: [3, 3] },
      {
        type: "chooseWay",
        way: "in",
      },
    );
    expect(s.phase).toMatchObject({ t: "chooseWay", remaining: 2, ways: ["top", "right", "left"], exchangeFee: 50 });
    s = run(s, { type: "chooseWay", way: "top" });
    expect(s.players[0].pos).toEqual({ kind: "avenue", side: "top", k: 1 });
    const sq = AVENUES.top[1];
    expect(s.phase).toMatchObject({ t: "afterRoll", fee: { amount: 50 }, buy: { stock: sq.stock } });
    expect(s.players[0].cash).toBe(950);
  });

  it("charges no START fee: the avenue's is the only fee at START", () => {
    // In from the bottom, straight across, out the top avenue and onto the top START: 4 + 4 = 8 steps.
    let s = run(
      bigGame({ kind: "track", index: BOTTOM_START }),
      { type: "roll", dice: [4, 4] },
      { type: "chooseWay", way: "in" },
    );
    s = run(s, { type: "chooseWay", way: "top" });
    expect(s.players[0].pos).toEqual({ kind: "track", index: startOf("top") });
    expect(s.players[0].cash).toBe(1000 - 50);
    expect(s.phase).toMatchObject({ fee: { amount: 50, reason: "Exchange fee" } });
    // Round the ring onto a START: nothing to pay.
    s = run(bigGame({ kind: "track", index: BOTTOM_START - 2 }), { type: "roll", dice: [1, 1] });
    expect(s.players[0].pos).toEqual({ kind: "track", index: BOTTOM_START });
    expect(s.players[0].cash).toBe(1000);
    expect(s.phase).toMatchObject({ t: "afterRoll", buy: null });
    if (s.phase.t === "afterRoll") expect(s.phase.fee).toBeUndefined();
  });

  it("offers a turn onto the avenue when passing START on the ring, and both ways round coming off it", () => {
    const before = BOTTOM_START - 1; // its arrow points clockwise, onto the bottom START
    expect(TRACK[before]).toMatchObject({ kind: "stock", dir: "cw" });
    let s = run(bigGame({ kind: "track", index: before }), { type: "roll", dice: [1, 2] });
    expect(s.phase).toMatchObject({ t: "chooseWay", ways: ["cw", "in"], remaining: 2 });
    s = run(
      bigGame({ kind: "avenue", side: "bottom", k: 0 }),
      { type: "roll", dice: [1, 1] },
      {
        type: "chooseWay",
        way: "bottom",
      },
    );
    // From the first avenue square, a turn always heads in toward the Exchange.
    expect(s.players[0].pos).toEqual({ kind: "avenue", side: "bottom", k: 2 });
  });

  it("asks again at START when walking back out of an avenue", () => {
    let s = run(bigGame({ kind: "exchange" }), { type: "roll", dice: [3, 3] });
    expect(s.phase).toMatchObject({ t: "chooseWay", ways: ["top", "right", "bottom", "left"] });
    s = run(s, { type: "chooseWay", way: "bottom" });
    expect(s.phase).toMatchObject({ t: "chooseWay", ways: ["cw", "ccw"], remaining: 2 });
    expect(s.players[0].pos).toEqual({ kind: "track", index: BOTTOM_START });
    // Starting a turn in the Exchange charges nothing: only going into it does.
    expect(s.phase.t === "chooseWay" && s.phase.exchangeFee).toBeFalsy();
  });

  it("charges nothing for going into the Exchange from partway up an avenue (the fee was paid at START)", () => {
    const s = run(bigGame({ kind: "avenue", side: "bottom", k: 1 }), { type: "roll", dice: [1, 1] });
    expect(s.players[0].pos).toEqual({ kind: "exchange" });
    expect(s.players[0].cash).toBe(1000);
    expect(s.phase).toMatchObject({ t: "afterRoll", buy: null });
    if (s.phase.t === "afterRoll") expect(s.phase.fee).toBeUndefined();
  });

  it("keeps the offer to buy when a player has to sell to pay the Exchange fee", () => {
    let s = bigGame({ kind: "track", index: BOTTOM_START }, 0);
    s.players[0].shares = { ...s.players[0].shares, GMILLS: 400 };
    s = run(s, { type: "roll", dice: [3, 3] }, { type: "chooseWay", way: "in" }, { type: "chooseWay", way: "top" });
    expect(s.phase).toMatchObject({ t: "raiseCash", buy: { stock: AVENUES.top[1].stock } });
    s = run(s, { type: "forcedSell", stock: "GMILLS", qty: 50 });
    expect(s.phase).toMatchObject({ t: "afterRoll", buy: { stock: AVENUES.top[1].stock } });
  });

  it("previews where each way leads", () => {
    const at: Pos = { kind: "track", index: BOTTOM_START };
    expect(previewWay(at, "in", "cw", 2)).toMatchObject({ end: { kind: "avenue", k: 1 }, toll: true });
    expect(previewWay(at, "in", "cw", 6)).toMatchObject({ end: { kind: "exchange" }, junction: true, toll: true });
    expect(previewWay({ kind: "exchange" }, "top", "cw", 2)).toMatchObject({
      end: { kind: "avenue", side: "top" },
      toll: false,
    });
    expect(previewWay(at, "cw", "cw", 2)).toMatchObject({ toll: false });
    expect(previewWay(at, "cw", "cw", 2)).toMatchObject({ end: { kind: "track", index: BOTTOM_START + 2 } });
    expect(sideOf(BOTTOM_START)).toBe("bottom");
  });

  it("bots of every level finish Big Board games", () => {
    for (const level of BOT_LEVELS) {
      let s = newGame(
        [0, 1, 2].map((i) => ({ name: `Bot ${i}`, isBot: true })),
        25_000,
        level,
        false,
        false,
        false,
        "big",
      );
      let seed = 3;
      const d6 = () => 1 + ((seed = (seed * 16807) % 2147483647) % 6);
      for (let i = 0; i < 200_000 && s.phase.t !== "gameOver"; i++) {
        if (s.phase.t === "moving") {
          s = reducer(s, { type: "step" });
          continue;
        }
        const m = botMove(s);
        if (!m) throw new Error(`${level} bot stuck in ${s.phase.t}`);
        const next = reducer(s, m.type === "rollDice" ? { type: "roll", dice: [d6(), d6()] } : m);
        if (next === s) throw new Error(`${level} bot made an illegal move in ${s.phase.t}`);
        s = next;
      }
      expect(s.phase.t).toBe("gameOver");
    }
  }, 60_000);
});
