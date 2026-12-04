import { describe, expect, it } from "vitest";
import { newGame, type GameState } from "./engine";
import { describeGame, localGameId } from "./history";

const game = (): GameState => ({
  ...newGame(
    [
      { name: "Amy", isBot: false },
      { name: "Pete", isBot: true },
    ],
    1_000_000,
    "normal",
    true,
  ),
  rankedBot: "pete",
});

describe("game history", () => {
  it("records a game in progress from its player's seat", () => {
    const r = describeGame({ state: game(), seat: 0 }, "ranked-bot", { before: 1000, after: 984 });
    expect(r).toMatchObject({ mode: "ranked-bot", result: "playing", target: 1_000_000, winner: null, room: null });
    expect(r.rating).toEqual({ before: 1000, after: 984 });
    expect(r.players).toEqual([
      { name: "Amy", uid: null, bot: null, worth: 1000, me: true },
      { name: "Pete", uid: null, bot: "pete", worth: 1000, me: false },
    ]);
  });

  it("records who won, and whether it was this player", () => {
    const s: GameState = { ...game(), rankedBot: undefined, phase: { t: "gameOver", winnerId: 1, reason: "target" } };
    s.players = s.players.map((p, i) => (i === 1 ? { ...p, cash: 1_000_500 } : p));
    const online = { state: s, uids: ["amy", null], room: "FAM" };
    const amy = describeGame({ ...online, seat: 0 }, "online");
    expect(amy).toMatchObject({ result: "lost", winner: "Pete", room: "FAM", rating: null });
    expect(amy.players.map((p) => [p.uid, p.bot, p.worth])).toEqual([
      ["amy", null, 1000],
      [null, "normal", 1_000_500],
    ]);
    expect(describeGame({ ...online, seat: 1 }, "online").result).toBe("won");
  });

  it("gives a finished local game the same id every time", () => {
    const s = game();
    expect(localGameId(s)).toBe(localGameId(structuredClone(s)));
    expect(localGameId(s)).not.toBe(localGameId({ ...s, turn: s.turn + 1 }));
  });
});
