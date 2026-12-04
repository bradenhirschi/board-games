"use client";

import { doc, onSnapshot, runTransaction, serverTimestamp, type DocumentData } from "firebase/firestore";
import { firebase } from "@/shared/firebase";
import type { GameState } from "./engine";
import { describeGame, historyRef, type PlayedGame } from "./history";
import { RANKED_BOTS, START_RATING, ratingStakes, type RankedBotId } from "./ranked";

/**
 * Each player's ranked rating, at stockMarketRatings/{uid}. Only its owner writes it (the security
 * rules check that), so each device settles its own player's games:
 * - against a bot, the game counts as a loss as soon as it starts (`pending`), and is turned into a
 *   win if they win it, so leaving a game you're losing doesn't save your rating;
 * - against a friend, each player's device settles the game once it sees it won, from the ratings
 *   the room saved when the game started (`Room.rankedRatings`).
 * Each also writes the game's record in the player's history (`history.ts`), in the same transaction.
 */

export const RATINGS = "stockMarketRatings";

export interface PendingGame {
  /** Matches the game saved on the device (`GameState.rankedGameId`). */
  id: string;
  bot: RankedBotId;
  /** Points a win adds and a loss takes away, worked out when the game started. */
  win: number;
  lose: number;
}

export interface Rating {
  rating: number;
  games: number;
  wins: number;
  losses: number;
  /** Wins and losses against each bot. */
  bots: Partial<Record<RankedBotId, { w: number; l: number }>>;
  /** A bot game in progress (already counted as a loss). */
  pending: PendingGame | null;
  /** The last friend game settled ("CODE-version", also its history record's id), so it only counts once. */
  lastFriendGame: string | null;
}

export const NEW_RATING: Rating = {
  rating: START_RATING,
  games: 0,
  wins: 0,
  losses: 0,
  bots: {},
  pending: null,
  lastFriendGame: null,
};

/** A rating's change after a game. */
export interface RatingChange {
  before: number;
  after: number;
}

const ratingRef = (uid: string) => doc(firebase().db, RATINGS, uid);

function parseRating(data: DocumentData | undefined): Rating {
  if (!data) return NEW_RATING;
  return {
    rating: typeof data.rating === "number" ? data.rating : START_RATING,
    games: data.games ?? 0,
    wins: data.wins ?? 0,
    losses: data.losses ?? 0,
    bots: data.bots ?? {},
    pending: data.pending ?? null,
    lastFriendGame: data.lastFriendGame ?? null,
  };
}

/** Save a whole rating (the rules want every write to carry the server time). */
const toDoc = (r: Rating) => ({ ...r, updatedAt: serverTimestamp() });

/** Follow a player's rating; a player who has never played ranked gets the starting one. */
export function watchRating(uid: string, onRating: (r: Rating) => void, onError: (e: Error) => void): () => void {
  return onSnapshot(
    ratingRef(uid),
    (snap) => onRating(parseRating(snap.data())),
    (e) => onError(e),
  );
}

const botRating = (id: RankedBotId) => RANKED_BOTS.find((b) => b.id === id)!.rating;

/** A new ranked game's id (`GameState.rankedGameId`, and its history record's). */
export const newRankedGameId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

/** The human's seat in a ranked game against a bot. */
const humanSeat = (state: GameState) => state.players.findIndex((p) => !p.isBot);

/**
 * Start a ranked game against a bot (`state` is the new game, with `rankedBot` and `rankedGameId`):
 * it counts as a loss until it's won. A game left unfinished before it is marked abandoned.
 */
export async function startBotGame(uid: string, state: GameState): Promise<void> {
  const bot = state.rankedBot!;
  const id = state.rankedGameId!;
  await runTransaction(firebase().db, async (tx) => {
    const r = parseRating((await tx.get(ratingRef(uid))).data());
    const left = r.pending ? await tx.get(historyRef(uid, r.pending.id)) : null;
    const { win, lose } = ratingStakes(r.rating, botRating(bot));
    const record = r.bots[bot] ?? { w: 0, l: 0 };
    tx.set(
      ratingRef(uid),
      toDoc({
        ...r,
        rating: r.rating - lose,
        games: r.games + 1,
        losses: r.losses + 1,
        bots: { ...r.bots, [bot]: { w: record.w, l: record.l + 1 } },
        pending: { id, bot, win, lose },
      }),
    );
    if (left?.exists()) tx.update(left.ref, { result: "abandoned", endedAt: serverTimestamp() });
    tx.set(historyRef(uid, id), {
      ...describeGame({ state, seat: humanSeat(state) }, "ranked-bot", { before: r.rating, after: r.rating - lose }),
      startedAt: serverTimestamp(),
      endedAt: null,
    });
  });
}

/**
 * Settle a ranked game against a bot once it's over (`state` is how it ended): a win takes back the
 * loss and adds the win. Null if it was already settled.
 */
export async function finishBotGame(uid: string, state: GameState): Promise<RatingChange | null> {
  const id = state.rankedGameId ?? "";
  const won = state.phase.t === "gameOver" && state.phase.winnerId === humanSeat(state);
  return runTransaction(firebase().db, async (tx) => {
    const r = parseRating((await tx.get(ratingRef(uid))).data());
    const p = r.pending;
    if (!p || p.id !== id) return null;
    const before = r.rating + p.lose;
    const after = won ? before + p.win : r.rating;
    if (!won) {
      tx.set(ratingRef(uid), toDoc({ ...r, pending: null }));
    } else {
      const record = r.bots[p.bot] ?? { w: 0, l: 1 };
      tx.set(
        ratingRef(uid),
        toDoc({
          ...r,
          rating: after,
          wins: r.wins + 1,
          losses: Math.max(0, r.losses - 1),
          bots: { ...r.bots, [p.bot]: { w: record.w + 1, l: Math.max(0, record.l - 1) } },
          pending: null,
        }),
      );
    }
    tx.set(
      historyRef(uid, id),
      {
        ...describeGame({ state, seat: humanSeat(state) }, "ranked-bot", { before, after }),
        endedAt: serverTimestamp(),
      },
      { merge: true },
    );
    return { before, after };
  });
}

/**
 * Settle a friend game (once per `key`), from both players' ratings when it started, and record it
 * (`game` is how it ended, for this player). Null if this game was already settled.
 */
export async function settleFriendGame(
  uid: string,
  key: string,
  mine: number,
  theirs: number,
  game: PlayedGame,
): Promise<RatingChange | null> {
  const won = game.state.phase.t === "gameOver" && game.state.phase.winnerId === game.seat;
  return runTransaction(firebase().db, async (tx) => {
    const r = parseRating((await tx.get(ratingRef(uid))).data());
    if (r.lastFriendGame === key) return null;
    const { win, lose } = ratingStakes(mine, theirs);
    const after = r.rating + (won ? win : -lose);
    tx.set(
      ratingRef(uid),
      toDoc({
        ...r,
        rating: after,
        games: r.games + 1,
        wins: r.wins + (won ? 1 : 0),
        losses: r.losses + (won ? 0 : 1),
        lastFriendGame: key,
      }),
    );
    tx.set(historyRef(uid, key), {
      ...describeGame(game, "ranked-friend", { before: r.rating, after }),
      startedAt: null,
      endedAt: serverTimestamp(),
    });
    return { before: r.rating, after };
  });
}
