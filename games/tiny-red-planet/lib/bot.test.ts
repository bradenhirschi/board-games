import { describe, expect, it } from "vitest";
import { botAction } from "./bot";
import {
  actor,
  checkProject,
  checkStandard,
  newGame,
  projectsOf,
  reduce,
  winner,
  type Action,
  type GameState,
} from "./engine";
import { STANDARDS } from "./cards";

function play(s: GameState, other: (s: GameState) => Action, botSeats: number[]) {
  for (let i = 0; i < 600 && s.phase.t !== "gameOver"; i++) {
    const seat = actor(s)!;
    s = reduce(s, botSeats.includes(seat) ? botAction(s)! : other(s));
  }
  return s;
}

/** A player who picks its actions at random (the draft, cities and choices use the bot's code). */
function randomPlayer(seed: number) {
  let r = seed;
  const rand = (n: number) => {
    r = (r * 1103515245 + 12345) % 2147483648;
    return r % n;
  };
  return (s: GameState): Action => {
    const seat = actor(s)!;
    if (s.phase.t !== "actions" || s.pending.length) {
      return botAction({ ...s, settings: { ...s.settings, bots: [true, true] } })!;
    }
    const options: Action[] = [{ t: "pass" }];
    for (const id of projectsOf(s, seat)) if (checkProject(s, seat, id).ok) options.push({ t: "project", id });
    for (const sp of STANDARDS) if (checkStandard(s, seat, sp.id).ok) options.push({ t: "standard", id: sp.id });
    return options[rand(options.length)];
  };
}

describe("bot", () => {
  it("plays whole games against itself on both maps", () => {
    for (let seed = 1; seed <= 6; seed++) {
      const s = play(
        newGame(
          ["A", "B"],
          { map: seed % 2 ? "tharsis" : "elysium", intense: seed % 3 === 0, bots: [true, true] },
          seed,
        ),
        () => {
          throw new Error("no humans");
        },
        [0, 1],
      );
      expect(s.phase.t).toBe("gameOver");
    }
  });

  it("returns nothing on a human's move", () => {
    const s = newGame(["A", "B"], { map: "tharsis", intense: false, bots: [false, true] }, 3);
    expect(botAction(s)).toBeNull();
  });

  it("beats a player who acts at random most of the time", () => {
    let wins = 0;
    const games = 16;
    for (let seed = 1; seed <= games; seed++) {
      const botSeat = seed % 2;
      const bots: [boolean, boolean] = [botSeat === 0, botSeat === 1];
      const s = play(newGame(["A", "B"], { map: "tharsis", intense: false, bots }, seed), randomPlayer(seed), [
        botSeat,
      ]);
      expect(s.phase.t).toBe("gameOver");
      if (winner(s) === botSeat) wins++;
    }
    expect(wins).toBeGreaterThanOrEqual(games * 0.75);
  });
});
