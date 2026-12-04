"use client";

import { useEffect, useId, useState, type ReactNode } from "react";
import BotFace from "./BotFace";
import LocalGame from "./Game";
import { newGame, playerColor, type GameState } from "../lib/engine";
import {
  RANKED_BOTS,
  RANKED_TARGET,
  RANKED_TIERS,
  ratingStakes,
  type RankedBot,
  type RankedBotId,
} from "../lib/ranked";
import {
  finishBotGame,
  newRankedGameId,
  startBotGame,
  watchRating,
  type Rating,
  type RatingChange,
} from "../lib/ratings";
import {
  RoomError,
  findRankedRoom,
  isRoomCode,
  joinRoom,
  normalizeCode,
  openRankedRoom,
  type Room,
} from "../lib/rooms";
import { authErrorMessage, ensureUser } from "@/shared/firebase";

/*
 * Ranked mode: one-on-one games, first to $1,000,000, everyone starting with $1,000.
 * - The Ranked tab on the home screen (`RankedHome`): your rating, the computer opponents in their
 *   groups, and buttons to invite a friend or join one with a code.
 * - A game against a bot (`RankedGame`) runs on this device and settles your rating when it ends.
 * - Friend games are online rooms with `ranked` set (see `OnlineRoom`'s lobby and game).
 */

/** Where a ranked game against a bot autosaves (apart from the "On this device" game). */
export const RANKED_SAVE_KEY = "stock-market:ranked-game";

export function loadRankedGame(): GameState | null {
  try {
    const raw = localStorage.getItem(RANKED_SAVE_KEY);
    const s = raw ? (JSON.parse(raw) as GameState) : null;
    return s && s.version === 3 && s.rankedBot && s.phase.t !== "gameOver" ? s : null;
  } catch {
    return null;
  }
}

function clearRankedGame() {
  try {
    localStorage.removeItem(RANKED_SAVE_KEY);
  } catch {
    /* storage unavailable */
  }
}

const botById = (id: RankedBotId) => RANKED_BOTS.find((b) => b.id === id)!;
const tierLabel = (bot: RankedBot) => RANKED_TIERS.find((t) => t.id === bot.tier)!.label;

/** A player's rating as it changes (null while it loads), and whether it couldn't be loaded. */
function useRatingStatus(uid: string | undefined): { rating: Rating | null; failed: boolean } {
  const [state, setState] = useState<{ uid: string; rating: Rating | null; failed: boolean } | null>(null);
  useEffect(() => {
    if (!uid) return;
    return watchRating(
      uid,
      (r) => setState({ uid, rating: r, failed: false }),
      (e) => {
        console.warn(`[stock-market] couldn't load rating: ${e.message}`);
        setState({ uid, rating: null, failed: true });
      },
    );
  }, [uid]);
  return state && state.uid === uid ? state : { rating: null, failed: false };
}

/** A player's rating as it changes (null while it loads, or if it can't be loaded). */
export function useRating(uid: string | undefined): Rating | null {
  return useRatingStatus(uid).rating;
}

/** "Rating 1204 (+18)", beside the winner at the end of a ranked game. */
export function RatingResult({ change }: { change: RatingChange | null | undefined }) {
  if (change === undefined) return <span className="rk-result muted">Rating…</span>;
  if (change === null) return null;
  const diff = change.after - change.before;
  return (
    <span className="rk-result">
      Rating <b>{change.after}</b>{" "}
      <b className={diff >= 0 ? "up" : "down"}>
        ({diff >= 0 ? "+" : "−"}
        {Math.abs(diff)})
      </b>
    </span>
  );
}

// ---------------------------------------------------------------------------
// The Ranked tab
// ---------------------------------------------------------------------------

/** A bot in the Ranked tab's grid (the Chairman's is a wide one). */
function Tile({
  bot,
  selected,
  playing,
  onPick,
}: {
  bot: RankedBot;
  selected: boolean;
  /** You have an unfinished game against them. */
  playing: boolean;
  onPick: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        className={`rk-tile${selected ? " on" : ""}${bot.tier === "boss" ? " boss" : ""}`}
        onClick={onPick}
      >
        {playing && <span className="rk-tile-badge">In play</span>}
        <BotFace id={bot.id} size={40} />
        <span className="rk-tile-who">
          <b>{bot.name}</b>
          <span>{bot.style}</span>
        </span>
        <span className="rk-tile-rating">{bot.rating}</span>
      </button>
    </li>
  );
}

function Detail({
  bot,
  rating,
  failed,
  busy,
  error,
  onPlay,
  onContinue,
  onBack,
}: {
  bot: RankedBot;
  rating: Rating | null;
  failed: boolean;
  busy: boolean;
  error: string | null;
  onPlay: () => void;
  /** Set when you have an unfinished game against this bot. */
  onContinue?: () => void;
  onBack: () => void;
}) {
  const record = rating?.bots[bot.id];
  const stakes = rating ? ratingStakes(rating.rating, bot.rating) : null;
  return (
    <section className="rk-detail">
      <button type="button" className="link rk-back" onClick={onBack}>
        All opponents
      </button>
      <div className="rk-hero">
        <BotFace id={bot.id} size={112} />
        <div>
          <span className="rk-tier-tag">{tierLabel(bot)}</span>
          <h2>{bot.name}</h2>
          <p className="rk-hero-rating">
            <b>{bot.rating}</b> rating
          </p>
        </div>
      </div>
      <blockquote>“{bot.quote}”</blockquote>
      <h3 className="home-heading">How they play</h3>
      <ul className="rk-habits">
        {bot.habits.map((h) => (
          <li key={h}>{h}</li>
        ))}
      </ul>
      <div className="rk-record">
        <p>
          {record && record.w + record.l > 0 ? (
            <>
              You&apos;ve won <b>{record.w}</b> and lost <b>{record.l}</b> against {bot.short}
            </>
          ) : (
            "You haven't played yet"
          )}
        </p>
        {stakes && (
          <p className="rk-stakes-line">
            Win <b className="up">+{stakes.win}</b> · Lose <b className="down">−{stakes.lose}</b>
          </p>
        )}
      </div>
      {(error || failed) && (
        <p className="hint bad">
          {error ?? "Ranked games aren't available right now: your rating couldn't be loaded."}
        </p>
      )}
      {onContinue ? (
        <button type="button" className="btn btn-primary btn-big" onClick={onContinue}>
          Continue your game
        </button>
      ) : (
        <button type="button" className="btn btn-primary btn-big" disabled={busy || !rating} onClick={onPlay}>
          {busy ? "Starting…" : "Play ranked"}
        </button>
      )}
    </section>
  );
}

type View = { t: "list" } | { t: "bot"; id: RankedBotId };

/** The ranked game to start against `bot`: who goes first is a coin toss. */
function newRankedGame(name: string, bot: RankedBot, id: string): GameState {
  const me = { name, isBot: false };
  // The short name fits the phone's player chips ("Pete", "Dr. Lund", "The Chairman").
  const them = { name: bot.short[0].toUpperCase() + bot.short.slice(1), isBot: true };
  const seats = Math.random() < 0.5 ? [me, them] : [them, me];
  return { ...newGame(seats, RANKED_TARGET, "normal", true), rankedBot: bot.id, rankedGameId: id };
}

/** The Ranked tab: the whole home card (header and tabs included), since it widens on big screens. */
export function RankedHome({
  header,
  tabs,
  uid,
  name,
  onOpenRoom,
  onPlay,
}: {
  header: ReactNode;
  tabs: ReactNode;
  uid: string | undefined;
  name: string;
  onOpenRoom: (code: string) => void;
  onPlay: (game: GameState) => void;
}) {
  const { rating, failed } = useRatingStatus(uid);
  const [view, setView] = useState<View>({ t: "list" });
  const [saved, setSaved] = useState<GameState | null>(null);
  const [joining, setJoining] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const codeId = useId();
  const player = name.trim() || "Player";

  useEffect(() => {
    // The saved game is in storage, which must wait until we're in the browser.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSaved(loadRankedGame());
  }, []);

  // An unfinished ranked game against a friend, to get back into (its code is random, so hard to remember).
  const [friendRoom, setFriendRoom] = useState<Room | null>(null);
  useEffect(() => {
    if (!uid) return;
    let live = true;
    findRankedRoom(uid)
      .then((r) => live && setFriendRoom(r))
      .catch((e: Error) => console.warn(`[stock-market] couldn't look for a ranked room: ${e.message}`));
    return () => {
      live = false;
    };
  }, [uid]);
  const friend = friendRoom?.seats.find((s) => s.uid !== uid)?.name;

  const run = async (task: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await task();
    } catch (e) {
      setError(e instanceof RoomError ? e.message : authErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const invite = () =>
    run(async () => {
      const user = await ensureUser();
      onOpenRoom(await openRankedRoom(user.uid, player));
    });
  const join = () =>
    run(async () => {
      if (!isRoomCode(code)) throw new RoomError("Enter the code your friend sent you.");
      const user = await ensureUser();
      await joinRoom(code, user.uid, player);
      onOpenRoom(code);
    });
  const play = (bot: RankedBot) =>
    run(async () => {
      const user = await ensureUser();
      if (
        saved &&
        !window.confirm(`Start a new game? Your game against ${botById(saved.rankedBot!).name} counts as lost.`)
      )
        return;
      const game = newRankedGame(player, bot, newRankedGameId());
      await startBotGame(user.uid, game);
      clearRankedGame();
      onPlay(game);
    });

  const you = rating?.rating ?? null;
  const selected = view.t === "bot" ? view.id : null;
  const record = rating
    ? rating.games === 0
      ? "No ranked games yet"
      : `${rating.wins} won · ${rating.losses} lost`
    : failed
      ? "Couldn't load your rating"
      : "Loading…";

  return (
    <main className="setup">
      <div className={`setup-card rk rk-view-${view.t}`}>
        <div className="rk-pane-list">
          {header}
          {tabs}
          <div className="rk-me">
            <span className="token token-static" style={{ background: playerColor(0) }}>
              {player[0].toUpperCase()}
            </span>
            <span className="rk-me-who">
              <b>{player}</b>
              {friendRoom ? (
                <button type="button" className="link rk-continue" onClick={() => onOpenRoom(friendRoom.code)}>
                  {friendRoom.status === "playing" && friend
                    ? `Continue vs ${friend} ›`
                    : `Back to room ${friendRoom.code} ›`}
                </button>
              ) : saved ? (
                <button type="button" className="link rk-continue" onClick={() => onPlay(saved)}>
                  Continue vs {botById(saved.rankedBot!).short} ›
                </button>
              ) : (
                <small>{record}</small>
              )}
            </span>
            <span className="rk-me-rating">
              <b>{you ?? (failed ? "—" : "…")}</b>
              <small>Rating</small>
            </span>
          </div>
          {joining ? (
            <form
              className="rk-join"
              onSubmit={(e) => {
                e.preventDefault();
                void join();
              }}
            >
              <input
                id={codeId}
                value={code}
                placeholder="Room code"
                aria-label="Your friend's room code"
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
                autoFocus
                onChange={(e) => setCode(normalizeCode(e.target.value))}
              />
              <button className="btn btn-primary" disabled={busy}>
                {busy ? "Joining…" : "Join"}
              </button>
              <button type="button" className="btn" aria-label="Cancel" onClick={() => setJoining(false)}>
                ✕
              </button>
            </form>
          ) : (
            <div className="rk-friend">
              <button type="button" className="btn" disabled={busy} onClick={() => void invite()}>
                Invite a friend
              </button>
              <button type="button" className="btn" onClick={() => setJoining(true)}>
                Enter a code
              </button>
            </div>
          )}
          {error && view.t === "list" && <p className="hint bad">{error}</p>}
          {RANKED_TIERS.map((tier) => {
            const bots = RANKED_BOTS.filter((b) => b.tier === tier.id);
            return (
              <section key={tier.id} className={`rk-group rk-group-${tier.id}`}>
                <h2 className="rk-tier">
                  <span>{tier.label}</span>
                  <span>{bots.length > 1 ? `${bots.at(-1)!.rating}–${bots[0].rating}` : bots[0].rating}</span>
                </h2>
                <ul className="rk-grid">
                  {bots.map((b) => (
                    <Tile
                      key={b.id}
                      bot={b}
                      selected={b.id === selected}
                      playing={saved?.rankedBot === b.id}
                      onPick={() => setView({ t: "bot", id: b.id })}
                    />
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
        {selected && (
          <div className="rk-pane-side">
            <Detail
              bot={botById(selected)}
              rating={rating}
              failed={failed}
              busy={busy}
              error={error}
              onPlay={() => void play(botById(selected))}
              onContinue={saved?.rankedBot === selected ? () => onPlay(saved) : undefined}
              onBack={() => setView({ t: "list" })}
            />
          </div>
        )}
      </div>
    </main>
  );
}

// ---------------------------------------------------------------------------
// A ranked game against a bot
// ---------------------------------------------------------------------------

export function RankedGame({ initial, uid, onQuit }: { initial: GameState; uid: string; onQuit: () => void }) {
  // undefined while saving the result; null if there was nothing to settle.
  const [change, setChange] = useState<RatingChange | null | undefined>(undefined);
  const [over, setOver] = useState(false);

  const settle = (state: GameState) => {
    setOver(true);
    clearRankedGame();
    finishBotGame(uid, state).then(setChange, (e: Error) => {
      console.warn(`[stock-market] couldn't save the ranked result: ${e.message}`);
      setChange(null);
    });
  };

  return (
    <LocalGame
      initial={initial}
      saveKey={RANKED_SAVE_KEY}
      onGameOver={settle}
      resultNote={over ? <RatingResult change={change} /> : null}
      onQuit={onQuit}
    />
  );
}
