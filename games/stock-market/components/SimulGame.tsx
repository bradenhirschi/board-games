"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { mustGoToMarket, type Action, type GameState, type Player } from "@/games/stock-market/lib/engine";
import { kickPlayer, playAgain, serverNow, submitMove, fetchRoom, type Room } from "@/games/stock-market/lib/rooms";
import {
  SUMMARY_STEP_MS,
  simulMove,
  simulTimeout,
  stageKey,
  stageMs,
  stillPlaying,
  view,
  waitingOn,
  type SimulDecision,
  type SummaryEntry,
} from "@/games/stock-market/lib/simultaneous";
import { resolve } from "@/games/stock-market/lib/online";
import { playDice } from "@/games/stock-market/lib/sound";
import { GameView, STEP_MS } from "./Game";
import { Notice, useRemoved } from "./RoomNotice";
import { describeGame, recordGame } from "@/games/stock-market/lib/history";
import { settleFriendGame, type RatingChange } from "@/games/stock-market/lib/ratings";
import { RatingResult } from "./Ranked";

/**
 * An online game with "Simultaneous turns" on: everyone plays each round at once, privately.
 * The rules are in `lib/simultaneous.ts`; this shows this device's player their own turn, runs
 * the stage timers, and plays the end-of-round summary.
 */

const d6 = () => 1 + Math.floor(Math.random() * 6);

/** After a stage's time is up, wait this long (plus a little per seat) before playing for anyone still out. */
const TIMEOUT_GRACE_MS = 1500;

export default function SimulGame({ room, uid, onQuit }: { room: Room; uid: string; onQuit: () => void }) {
  const [known, setKnown] = useState(room);
  const latest = useRef(room);
  const [pending, setPending] = useState(false);
  const [slow, setSlow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  /** Take a newer room (or the same version once its stage start time has arrived from the server). */
  const adopt = useCallback((r: Room) => {
    const cur = latest.current;
    if (r.version < cur.version) return;
    if (r.version === cur.version && (cur.stageStartedAt !== null || r.stageStartedAt === null)) return;
    latest.current = r;
    setKnown(r);
  }, []);
  useEffect(() => adopt(room), [room, adopt]);

  const state = known.state!;
  const sim = state.simul;
  const over = state.phase.t === "gameOver";
  const mySeat = room.seats.findIndex((s) => s.uid === uid);
  const seated = mySeat >= 0;
  const key = stageKey(state);
  const mine = sim && seated ? sim.turns[mySeat] : null;

  // Once the game is won, settle it for this player (once: the key is the room and version): it goes in
  // their history, and a ranked game also settles their rating from the ratings saved when it started.
  const [rankedChange, setRankedChange] = useState<RatingChange | null | undefined>(undefined);
  const recordKey = over && seated ? `${known.code}-${known.version}` : null;
  const recorded = useRef<string | null>(null);
  useEffect(() => {
    if (!recordKey || recorded.current === recordKey) return;
    const game = { state, seat: mySeat, uids: room.seats.map((s) => s.uid), room: known.code };
    if (!room.ranked) {
      recorded.current = recordKey;
      recordGame(uid, recordKey, describeGame(game, "online")).catch((e: Error) =>
        console.warn(`[stock-market] couldn't save the game to your history: ${e.message}`),
      );
      return;
    }
    const ratings = known.rankedRatings;
    const them = room.seats[1 - mySeat]?.uid;
    if (!ratings || !them || ratings[uid] === undefined || ratings[them] === undefined) return;
    recorded.current = recordKey;
    settleFriendGame(uid, recordKey, ratings[uid], ratings[them], game).then(setRankedChange, (e: Error) => {
      console.warn(`[stock-market] couldn't save the ranked result: ${e.message}`);
      setRankedChange(null);
    });
  }, [recordKey, state, mySeat, room.seats, room.ranked, known.code, known.rankedRatings, uid]);

  // The clock, in server time, so every device runs the same timer.
  const [now, setNow] = useState(() => serverNow());
  useEffect(() => {
    const t = setInterval(() => setNow(serverNow()), 250);
    return () => clearInterval(t);
  }, []);

  // When the stage started: from the server, or (until that arrives) when this device first saw it.
  const [seen, setSeen] = useState(() => ({ key, at: serverNow() }));
  if (seen.key !== key) setSeen({ key, at: serverNow() });
  const stageStart = known.stageStartedAt ?? seen.at;
  const deadline = stageStart + stageMs(state);
  const secondsLeft = sim && !over ? Math.max(0, Math.ceil((deadline - now) / 1000)) : null;

  // ---- Saving ---------------------------------------------------------------------------------

  const save = useCallback(
    async (decide: (s: GameState) => GameState | null) => {
      setPending(true);
      setError(null);
      try {
        // Everyone saves to the same room at once; `submitMove` retries a save that loses a race.
        const saved = await submitMove(latest.current.code, null, uid, (s) => {
          const next = decide(s);
          return next ? { state: next, actions: [] } : null;
        });
        if (saved && alive.current) adopt(saved);
        else if (!saved && alive.current) {
          const fresh = await fetchRoom(latest.current.code).catch(() => null);
          if (fresh && alive.current && fresh.status === "playing") adopt(fresh);
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : "Couldn't save your move.");
      } finally {
        if (alive.current) setPending(false);
      }
    },
    [uid, adopt],
  );

  useEffect(() => {
    if (!pending) return;
    const t = setTimeout(() => setSlow(true), 1000);
    return () => {
      clearTimeout(t);
      setSlow(false);
    };
  }, [pending]);

  const send = useCallback(
    (decision: SimulDecision) => {
      if (!seated) return;
      // Before the first round (everyone picking an occupation) the normal rules apply; picking
      // the last occupation starts round 1.
      void save((s) => (s.simul ? simulMove(s, mySeat, decision, d6) : (resolve(s, decision, d6)?.state ?? null)));
    },
    [save, seated, mySeat],
  );

  // Time's up: any seated device plays for whoever is still out (the first save wins; later ones
  // find the stage already over and save nothing).
  const timedOutKey = useRef<string | null>(null);
  const outstanding = waitingOn(state).length > 0;
  const lateBy = now - deadline - TIMEOUT_GRACE_MS - Math.max(0, mySeat) * 400;
  useEffect(() => {
    if (!seated || !sim || over || !outstanding || pending || lateBy < 0 || timedOutKey.current === key) return;
    timedOutKey.current = key;
    void save((s) => simulTimeout(s, key, d6));
  }, [seated, sim, over, outstanding, pending, lateBy, key, save]);

  // ---- This player's own move: dice tumble until the throw is saved, then the token walks -------

  const round = sim?.round ?? 0;
  const [rollClicked, setRollClicked] = useState<number | null>(null);
  const rolled = !!mine?.rolled;
  const tumbling = !!sim && !over && !!mine && !rolled && rollClicked === round;
  const [faces, setFaces] = useState<[number, number]>([1, 1]);
  useEffect(() => {
    if (!tumbling) return;
    const t = setInterval(() => setFaces([d6(), d6()]), 90);
    return () => clearInterval(t);
  }, [tumbling]);

  // Steps of the token's walk shown so far (a reload shows the walk as already done).
  const pathLength = mine && rolled ? mine.path.length : 0;
  const [walk, setWalk] = useState(() => ({ round, shown: pathLength }));
  if (walk.round !== round) setWalk({ round, shown: 0 });
  const walking = walk.round === round && walk.shown < pathLength;
  useEffect(() => {
    if (!walking) return;
    const t = setTimeout(() => setWalk((w) => ({ ...w, shown: w.shown + 1 })), STEP_MS);
    return () => clearTimeout(t);
  }, [walking, walk]);

  // ---- The end-of-round summary -----------------------------------------------------------------

  // Shown when a round starts, until Continue; "Last round" brings it back. The sell timer runs
  // meanwhile, so nobody has to wait for the results.
  const [closed, setClosed] = useState<string | null>(null);
  const summary = sim?.summary ?? null;
  const summaryOn = !!summary && closed !== key && !rolled && !over && !tumbling;
  // The market slider steps through each player's move (a reopened list shows it all at once).
  const shownBoxes = summary
    ? Math.min(summary.length, Math.max(1, Math.floor((now - stageStart) / SUMMARY_STEP_MS) + 1))
    : 0;

  const roll = useCallback(() => {
    if (!sim || !mine || mine.rolled || rollClicked === round || pending) return;
    setRollClicked(round);
    playDice();
    send({ type: "rollDice" });
  }, [sim, mine, rollClicked, round, pending, send]);
  const dispatch = useCallback((a: Action) => send(a), [send]);

  // ---- Kicking ------------------------------------------------------------------------------------

  const isHost = room.hostUid === uid;
  const kick = useCallback(
    async (playerId: number) => {
      setError(null);
      try {
        const saved = await kickPlayer(room.code, uid, playerId);
        if (saved && alive.current) adopt(saved);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Couldn't remove that player.");
      }
    },
    [room.code, uid, adopt],
  );
  const removed = useRemoved(room, uid);
  /** Back to the lobby with everyone (the room shows it as soon as it's saved). */
  const again = async () => {
    setError(null);
    try {
      await playAgain(room.code, uid);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't go back to the lobby.");
    }
  };
  if (removed)
    return <Notice title={`Room ${room.code}`} text="The host removed you from this game." onQuit={onQuit} />;

  // ---- What to show -------------------------------------------------------------------------------

  let display: GameState = sim && seated && !over ? view(state, mySeat) : { ...state, simul: undefined };
  if (summaryOn && summary) display = duringSummary(display, summary, shownBoxes);
  else if (walking && mine) {
    const at = walk.shown === 0 ? mine.pathFrom : mine.path[walk.shown - 1];
    display = {
      ...display,
      players: display.players.map((p, i) => (i === mySeat ? { ...p, pos: at } : p)),
      market: state.market,
      lastMarketDelta: 0,
      lastLanding: null,
      phase: { t: "moving", remaining: pathLength - walk.shown, dir: "cw", skipDetourAt: null, leftLane: null },
    };
  }

  const others = (seats: number[]) => seats.filter((i) => i !== mySeat).map((i) => state.players[i].name);
  // Ended their turn: waiting for the rest of the round.
  const waiting = !!sim && !!mine && !over && mine.done;
  const viewer: Player = seated
    ? display.players[mySeat]
    : (display.players.find((p) => !p.isBot) ?? display.players[0]);
  const choosing = state.phase.t === "chooseCareers";

  return (
    <>
      <GameView
        state={display}
        viewer={viewer}
        isTurn={seated && !over}
        canAct={seated && !pending && !summaryOn && !walking && !waiting && !tumbling}
        rolling={tumbling ? faces : null}
        dispatch={dispatch}
        roll={roll}
        onQuit={onQuit}
        onPlayAgain={seated ? () => void again() : undefined}
        resultNote={room.ranked && seated && over ? <RatingResult change={rankedChange} /> : null}
        kickable={
          isHost && !room.ranked && !over
            ? display.players.filter((p) => room.seats[p.id]?.uid && room.seats[p.id].uid !== uid)
            : undefined
        }
        onKick={isHost ? (id) => void kick(id) : undefined}
        headerExtra={
          <>
            {" "}
            · Room <b>{room.code}</b>
          </>
        }
        waitingNote={seated ? undefined : "You're watching this game."}
        statusNote={slow ? "Saving…" : undefined}
        simul={
          choosing || !sim
            ? undefined
            : {
                heading: summaryOn
                  ? `Round ${sim.round - 1} results`
                  : stageHeading(rolled ? "act" : "sell", mine?.player ?? null),
                // Having rolled early, a player's time to trade only starts counting down once
                // everyone has rolled (the act stage).
                secondsLeft: !seated || (rolled && sim.stage === "sell") ? null : secondsLeft,
                waitingFor: !seated ? [] : waiting ? others(stillPlaying(state)) : null,
                waitingButton: "End turn",
                summary:
                  summaryOn && summary ? (
                    <RoundResults
                      state={state}
                      entries={summary}
                      shown={shownBoxes}
                      onContinue={() => setClosed(key)}
                    />
                  ) : undefined,
                headingEnd:
                  !summaryOn && summary && !rolled && !over && !waiting ? (
                    <button className="link small results-reopen" onClick={() => setClosed(null)}>
                      Last round
                    </button>
                  ) : undefined,
              }
        }
      />
      {error && <div className="toast bad">{error}</div>}
    </>
  );
}

/** The turn card's heading for this stage, by what the player can do in it. */
function stageHeading(stage: "sell" | "act", p: Player | null): string {
  if (p?.status === "work") {
    // Workers only roll; then they wait for the others.
    if (stage === "act") return "At work";
    return mustGoToMarket(p) ? "Time to play the market" : "Roll for salary";
  }
  return stage === "sell" ? "Sell, then roll" : "Buy & sell, then end turn";
}

/**
 * The board while the summary plays: the market as it stands after the boxes shown so far, and
 * the players whose box hasn't come up yet still where they started the round.
 */
function duringSummary(state: GameState, entries: SummaryEntry[], shown: number): GameState {
  const last = entries[shown - 1];
  const later = new Map(entries.slice(shown).map((e) => [e.playerId, e.from]));
  return {
    ...state,
    market: last.after,
    lastMarketDelta: last.after - last.before,
    lastLanding: null,
    dice: null,
    players: state.players.map((p) => (later.has(p.id) ? { ...p, pos: later.get(p.id)! } : p)),
  };
}

/** One line for what else a player did (the throw and landing are on the row already). */
function otherLines(e: SummaryEntry): SummaryEntry["lines"] {
  return e.lines
    .filter((l) => !/^(rolls \d|lands on |starts playing the market)/.test(l.text))
    .map((l) => ({ ...l, text: l.text.replace(/ \(\d+ → \d+\)$/, "") }));
}

/**
 * Last round, every player at once in the round's order: their throw, where it took them and
 * their market move (the slider on the board steps through the moves), plus what else they did.
 * Tap a row for all of it.
 */
function RoundResults({
  state,
  entries,
  shown,
  onContinue,
}: {
  state: GameState;
  entries: SummaryEntry[];
  shown: number;
  onContinue: () => void;
}) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <div className="controls round-results">
      <ol className="results-list">
        {entries.map((e, i) => {
          const p = state.players[e.playerId];
          const delta = e.after - e.before;
          const rest = otherLines(e);
          const expanded = open === e.playerId;
          return (
            <li
              key={e.playerId}
              className={i === shown - 1 && shown < entries.length ? "results-now" : i >= shown ? "results-later" : ""}
            >
              <button
                className="results-row"
                onClick={() => setOpen(expanded ? null : e.playerId)}
                aria-expanded={expanded}
              >
                <span className="token token-static" style={{ background: p.color }}>
                  {p.name.slice(0, 1).toUpperCase()}
                </span>
                <span className="results-text">
                  <span className="results-main">
                    <b style={{ color: p.color }}>{p.name}</b>
                    {e.dice && <> rolled {e.dice[0] + e.dice[1]}</>}
                    {e.where && <> · {e.where}</>}
                  </span>
                  {!expanded && (
                    <span className="results-sub">
                      {rest.length ? rest.map((l) => l.text).join(" · ") : "Nothing else"}
                    </span>
                  )}
                </span>
                <span className={`results-move ${delta > 0 ? "up" : delta < 0 ? "down" : ""}`}>
                  {delta > 0 ? `▲${delta}` : delta < 0 ? `▼${-delta}` : "–"}
                </span>
              </button>
              {expanded && (
                <ul className="results-lines">
                  {e.lines.map((l, k) => (
                    <li key={k} className={l.tone ? `log-${l.tone}` : ""}>
                      {l.text}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ol>
      <button className="btn btn-primary btn-big" onClick={onContinue}>
        Continue
      </button>
    </div>
  );
}
