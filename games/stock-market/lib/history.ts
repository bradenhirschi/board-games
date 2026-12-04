"use client";

import { doc, runTransaction, serverTimestamp, type DocumentReference } from "firebase/firestore";
import { firebase } from "@/shared/firebase";
import { netWorth, type GameState } from "./engine";

/*
 * Every game's outcome, one record per player, at stockMarketHistory/{uid}/games/{id}, for a game
 * history. Each device writes only its own player's records (the security rules check that):
 * - a ranked game against a bot is written when it starts ("playing", already counted as a loss),
 *   finished when it's won or lost, and marked "abandoned" if another one is started instead (all
 *   in the same transaction as the rating: see `ratings.ts`);
 * - a ranked game against a friend is written when its rating is settled;
 * - an online game is written by each seated player's device once it's won;
 * - a game on this device is written when one person plays against bots (with several people
 *   sharing a device there's no telling which of them is the account's owner).
 */

export const HISTORY = "stockMarketHistory";

export type GameMode = "ranked-bot" | "ranked-friend" | "online" | "local";
export type GameResult = "won" | "lost" | "playing" | "abandoned";

export interface HistoryPlayer {
  name: string;
  /** Their account, for people in online games (null for bots and for people on this device). */
  uid: string | null;
  /** A computer player: which ranked bot, or else its level ("easy", "normal" or "hard"). */
  bot: string | null;
  /** Net worth at the end (while a game is still being played: when it was saved). */
  worth: number;
  /** The player whose record this is. */
  me: boolean;
}

export interface GameRecord {
  mode: GameMode;
  result: GameResult;
  target: number;
  /** The game's turn counter (everyone's turns together). */
  turns: number;
  /** The winner's name (null until someone has won). */
  winner: string | null;
  /** Everyone in the game, in seat order. */
  players: HistoryPlayer[];
  /** Ranked games: the player's rating before and after. */
  rating: { before: number; after: number } | null;
  /** Online games: the room's code. */
  room: string | null;
}

/** A game as one player saw it. */
export interface PlayedGame {
  state: GameState;
  /** The player's seat. */
  seat: number;
  /** Online games: the account in each seat (null for bots). */
  uids?: (string | null)[];
  room?: string;
}

/** The record of `game` for the player in `game.seat`. */
export function describeGame(
  { state, seat, uids, room }: PlayedGame,
  mode: GameMode,
  rating: GameRecord["rating"] = null,
): GameRecord {
  const over = state.phase.t === "gameOver" ? state.phase : null;
  return {
    mode,
    result: over ? (over.winnerId === seat ? "won" : "lost") : "playing",
    target: state.target,
    turns: state.turn,
    winner: over ? (state.players[over.winnerId]?.name ?? null) : null,
    players: state.players.map((p, i) => ({
      name: p.name,
      uid: uids?.[i] ?? null,
      bot: p.isBot ? (state.rankedBot ?? state.botLevel ?? "normal") : null,
      worth: netWorth(p, state.market),
      me: i === seat,
    })),
    rating,
    room: room ?? null,
  };
}

/** A local game's record id: the same every time for the same finished game (FNV-1a of its end). */
export function localGameId(state: GameState): string {
  const text = JSON.stringify([state.players, state.turn, state.market, state.target]);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return `local-${(h >>> 0).toString(36)}`;
}

export const historyRef = (uid: string, id: string): DocumentReference => doc(firebase().db, HISTORY, uid, "games", id);

/** Save a finished game's record, unless it's already saved (so a reload doesn't change it). */
export async function recordGame(uid: string, id: string, record: GameRecord): Promise<void> {
  const ref = historyRef(uid, id);
  await runTransaction(firebase().db, async (tx) => {
    if ((await tx.get(ref)).exists()) return;
    tx.set(ref, { ...record, startedAt: null, endedAt: serverTimestamp() });
  });
}
