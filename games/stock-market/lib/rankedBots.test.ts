import { afterEach, describe, expect, it, vi } from "vitest";
import { botMove } from "./bot";
import { newGame, reducer, type Action, type GameState } from "./engine";
import { RANKED_BOTS, type RankedBotId } from "./ranked";

/** A small seeded generator, so whole-game results don't vary between runs. */
function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A one-on-one game between two ranked bots at the ranked settings (a lower target, to keep it quick). */
function playOut(seats: RankedBotId[], target = 100_000): GameState {
  let s = newGame(
    seats.map((id) => ({ name: id, isBot: true })),
    target,
    "normal",
    true,
  );
  const d6 = () => 1 + Math.floor(Math.random() * 6);
  for (let i = 0; i < 400_000 && s.phase.t !== "gameOver"; i++) {
    if (s.phase.t === "moving") {
      s = reducer(s, { type: "step" });
      continue;
    }
    const m = botMove({ ...s, rankedBot: seats[s.current] });
    if (!m) throw new Error(`${seats[s.current]} stuck in ${s.phase.t}`);
    const a: Action = m.type === "rollDice" ? { type: "roll", dice: [d6(), d6()] } : m;
    const next = reducer(s, a);
    if (next === s) throw new Error(`${seats[s.current]}: illegal ${JSON.stringify(a)} in ${s.phase.t}`);
    s = next;
  }
  return s;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("ranked bots", () => {
  it.each(RANKED_BOTS.map((b) => b.id))(
    "%s plays whole games without getting stuck",
    (id) => {
      vi.spyOn(Math, "random").mockImplementation(seeded(id.length * 31));
      for (const seats of [
        [id, "rose"],
        ["rose", id],
      ] as RankedBotId[][]) {
        expect(playOut(seats).phase.t).toBe("gameOver");
      }
    },
    60_000,
  );

  it("plays the ranked bot named in the game, not the bot level", () => {
    vi.spyOn(Math, "random").mockImplementation(seeded(3));
    // Pete walks past meetings far more often than Hank, who always goes in.
    const entered = (id: RankedBotId) => {
      let yes = 0;
      for (let i = 0; i < 200; i++) {
        const s: GameState = {
          ...newGame(
            [
              { name: id, isBot: true },
              { name: "x", isBot: true },
            ],
            100_000,
            "hard",
            true,
          ),
          rankedBot: id,
        };
        s.phase = { t: "detour", remaining: 3, dir: "cw", stock: "GMILLS", at: 9 };
        const m = botMove(s);
        if (m?.type === "detour" && m.enter) yes++;
      }
      return yes;
    };
    expect(entered("hank")).toBe(200);
    expect(entered("pete")).toBeLessThan(100);
  });
});
