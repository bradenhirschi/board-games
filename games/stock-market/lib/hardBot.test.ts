import { afterEach, describe, expect, it, vi } from "vitest";
import { botMove } from "./bot";
import { newGame, reducer, type Action, type BotLevel, type GameState, type Pos } from "./engine";

/** Player 0 (a hard bot) playing the market from `pos`. */
function at(pos: Pos, cash: number, shares: Partial<GameState["players"][number]["shares"]>): GameState {
  const s = newGame(
    [
      { name: "Hard", isBot: true },
      { name: "Other", isBot: true },
    ],
    100_000,
    "hard",
    true,
  );
  s.players[0] = { ...s.players[0], status: "market", pos, cash, shares: { ...s.players[0].shares, ...shares } };
  return s;
}

/** A small seeded generator, so whole-game results don't vary between runs. */
function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Play a two-player game between bots of these levels; returns the winner's seat. */
function playOut(levels: BotLevel[]): number {
  let s = newGame(
    levels.map((_, i) => ({ name: `Bot ${i}`, isBot: true })),
    100_000,
    "normal",
  );
  const d6 = () => 1 + Math.floor(Math.random() * 6);
  for (let i = 0; i < 400_000 && s.phase.t !== "gameOver"; i++) {
    if (s.phase.t === "moving") {
      s = reducer(s, { type: "step" });
      continue;
    }
    const m = botMove({ ...s, botLevel: levels[s.current] });
    if (!m) throw new Error(`bot stuck in ${s.phase.t}`);
    const a: Action = m.type === "rollDice" ? { type: "roll", dice: [d6(), d6()] } : m;
    const next = reducer(s, a);
    if (next === s) throw new Error(`illegal move ${JSON.stringify(a)} in ${s.phase.t}`);
    s = next;
  }
  if (s.phase.t !== "gameOver") throw new Error("game didn't finish");
  return s.phase.winnerId;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("hard bot", () => {
  it("sells just enough before a roll that could land on a broker fee it can't pay", () => {
    // From START, a 6 reaches the broker fee corner; $10 a share on 100 shares, with no cash.
    let s = at({ kind: "track", index: 6 }, 0, { CASE: 100 });
    const sale = botMove(s);
    expect(sale).toEqual({ type: "sell", stock: "CASE", qty: 19 });
    s = reducer(s, sale as Action);
    expect(s.players[0].cash).toBeGreaterThanOrEqual(10 * s.players[0].shares.CASE);
    expect(botMove(s)).toEqual({ type: "rollDice" });
  });

  it("keeps its shares when nothing this roll can reach costs it", () => {
    expect(botMove(at({ kind: "track", index: 1 }, 500, { GMILLS: 50 }))).toEqual({ type: "rollDice" });
  });

  it("goes into a meeting it lands inside, but not one it would walk out of onto its own SELL ALL", () => {
    const detour = (dice: [number, number]) => {
      // Standing on the General Mills entrance: the detour is offered on the first step.
      let s = at({ kind: "track", index: 9 }, 500, { GMILLS: 50 });
      s = reducer(s, { type: "roll", dice });
      s = reducer(s, { type: "step" });
      expect(s.phase.t).toBe("detour");
      return botMove(s);
    };
    expect(detour([2, 3])).toEqual({ type: "detour", enter: true }); // lands on a 2 FOR 1
    expect(detour([6, 6])).toEqual({ type: "detour", enter: false }); // 12 steps: through and onto SELL ALL
  });

  it("spends all its cash on a stock it lands on", () => {
    let s = at({ kind: "track", index: 6 }, 1000, {});
    s = reducer(s, { type: "roll", dice: [1, 1] }); // START, even throw: back to Woolworth
    while (s.phase.t === "moving") s = reducer(s, { type: "step" });
    expect(s.phase.t === "afterRoll" && s.phase.buy?.stock).toBe("WOOL");
    const max = s.phase.t === "afterRoll" ? s.phase.buy!.max : 0;
    expect(max).toBeGreaterThan(0);
    expect(botMove(s)).toEqual({ type: "buy", qty: max });
  });

  it("beats the normal bot in most two-player games", () => {
    vi.spyOn(Math, "random").mockImplementation(seeded(7));
    const games = 100;
    let wins = 0;
    for (let g = 0; g < games; g++) {
      const hardSeat = g % 2;
      if (playOut(hardSeat === 0 ? ["hard", "normal"] : ["normal", "hard"]) === hardSeat) wins++;
    }
    console.log(`hard bot beat the normal bot in ${wins} of ${games} games`);
    expect(wins / games).toBeGreaterThan(0.55);
  }, 60_000);
});
