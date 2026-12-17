import { describe, expect, it } from "vitest";
import { botMove } from "./bot";
import { BULL_BEAR_SCALE, TRACK, laneSplit, marketMove } from "./board";
import { BOT_LEVELS, newGame, reducer, type Action, type GameState, type Pos } from "./engine";
import { beginRounds, simulMove } from "./simultaneous";
import { moveMarket } from "./stocks";

const BOTTOM_START = 6;

/** Two players on the Bull & Bear board, both already playing the market; player 0 stands on `pos`. */
function bbGame(pos: Pos, cash = 1000): GameState {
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
    "bullbear",
  );
  s.players = s.players.map((p, i) => ({
    ...p,
    status: "market",
    pos: i === 0 ? pos : { kind: "track", index: 18 },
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

describe("Bull & Bear", () => {
  it("is chosen at the start, with the bottom and left sides bull", () => {
    const s = bbGame({ kind: "track", index: BOTTOM_START });
    expect(s.board).toBe("bullbear");
    expect(s.trend).toBe(1);
    expect(newGame([{ name: "A", isBot: false }]).trend).toBeUndefined();
  });

  it("pushes the market up on the bull half and down on the bear half, three times as far", () => {
    expect(BULL_BEAR_SCALE).toBe(3);
    // Woolworth, bottom side (printed UP 2), and Maytag, top side (printed DOWN 3).
    expect(TRACK[4]).toMatchObject({ kind: "stock", stock: "WOOL", move: 2 });
    expect(marketMove(4, 1)).toBe(6);
    expect(marketMove(4, -1)).toBe(-6);
    expect(TRACK[27]).toMatchObject({ kind: "stock", stock: "MAYTAG", move: -3 });
    expect(marketMove(27, 1)).toBe(-9);
    expect(marketMove(27, -1)).toBe(9);
    // The classic board is untouched.
    expect(marketMove(4)).toBe(2);
    expect(marketMove(27)).toBe(-3);
  });

  it("has the SELL ALL squares by the corners push against their half, and leaves the corners as printed", () => {
    expect(TRACK[1]).toMatchObject({ kind: "sellAll", move: -5 });
    expect(marketMove(1, 1)).toBe(-15);
    expect(TRACK[25]).toMatchObject({ kind: "sellAll", move: -5 });
    expect(marketMove(25, 1)).toBe(15);
    expect(marketMove(0, 1)).toBe(-20);
    expect(marketMove(0, -1)).toBe(-20);
    expect(marketMove(12, 1)).toBe(20);
  });

  it("moves the market by the square's Bull & Bear move on landing", () => {
    // From the bottom START an odd throw goes clockwise: 3 steps to General Mills (printed DOWN 3).
    const s = run(bbGame({ kind: "track", index: BOTTOM_START }), { type: "roll", dice: [1, 2] });
    expect(s.players[0].pos).toEqual({ kind: "track", index: 9 });
    expect(s.market).toBe(25 + 9);
    expect(s.log[0].text).toContain("market UP 9");
  });

  it("flips the trend when someone lands on a corner", () => {
    // An even throw goes counter-clockwise: 6 steps to the bottom-right corner.
    let s = run(bbGame({ kind: "track", index: BOTTOM_START }), { type: "roll", dice: [3, 3] });
    expect(s.players[0].pos).toEqual({ kind: "track", index: 0 });
    expect(s.market).toBe(5);
    expect(s.trend).toBe(-1);
    expect(s.log.some((e) => e.text.includes("the top and right sides now push the market up"))).toBe(true);
    // Now the bottom side pushes the market down.
    s = reducer(s, { type: "endTurn" });
    expect(s.current).toBe(1);
    expect(marketMove(4, s.trend)).toBe(-6);
  });

  it("pays one level less in shareholders' meetings", () => {
    expect(laneSplit(0, 0, 1)).toBe(3);
    expect(laneSplit(0, 0, 1, true)).toBe(2);
    expect(laneSplit(0, 0, 2, true)).toBe(1);
    expect(laneSplit(1, 0, 4, true)).toBe(1); // the left meeting's 1 FOR 1 stays 1 FOR 1
    // Into the General Mills meeting from its entrance: the first split square is a 3 FOR 1, now 2.
    const s0 = bbGame({ kind: "track", index: 9 });
    s0.players[0].shares.GMILLS = 10;
    const s = run(s0, { type: "roll", dice: [1, 1] }, { type: "detour", enter: true });
    expect(s.players[0].pos).toMatchObject({ kind: "lane", lane: 0, p: 1 });
    expect(s.players[0].shares.GMILLS).toBe(30);
  });

  it("in simultaneous turns, moves everyone by the trend they saw and flips it when the round ends", () => {
    const g = newGame(
      [
        { name: "A", isBot: false },
        { name: "B", isBot: false },
      ],
      100_000,
      "normal",
      false,
      false,
      true,
      "bullbear",
    );
    g.phase = { t: "preRoll" };
    g.players.forEach((p, i) => {
      p.career = 2;
      p.status = "market";
      p.cash = 2000;
      p.pos = { kind: "track", index: 6 + 12 * i };
    });
    const die = (...faces: number[]) => {
      let i = 0;
      return () => faces[Math.min(i++, faces.length - 1)];
    };
    let s = beginRounds(g, die(1))!;
    s = simulMove(s, 0, { type: "rollDice" }, die(3, 3))!; // bottom START → the corner (DOWN 20)
    s = simulMove(s, 1, { type: "rollDice" }, die(1, 1))!; // left START → J. I. Case (bull: UP 6)
    expect(s.trend).toBe(1);
    s = simulMove(s, 0, { type: "endTurn" }, die(1))!;
    s = simulMove(s, 1, { type: "endTurn" }, die(1))!;
    expect(s.market).toBe(moveMarket(moveMarket(25, -20), 6));
    expect(s.trend).toBe(-1);
    expect(s.log.some((e) => e.text.startsWith("The trend flips"))).toBe(true);
  });

  it("bots of every level finish Bull & Bear games", () => {
    for (const level of BOT_LEVELS) {
      let s = newGame(
        [0, 1, 2].map((i) => ({ name: `Bot ${i}`, isBot: true })),
        25_000,
        level,
        false,
        false,
        false,
        "bullbear",
      );
      let seed = 5;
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
