"use client";

import { useEffect, useState } from "react";
import {
  authErrorMessage,
  ensureUser,
  onlineAvailable,
  signInWithGoogle,
  signOutUser,
  useFirebaseUser,
} from "@/shared/firebase";
import { newGame, reduce, RuleError, SEAT_COLORS, type GameState } from "@/games/tiny-red-planet/lib/engine";
import { MAP_IDS, MAPS, type MapId } from "@/games/tiny-red-planet/lib/maps";
import { CityIcon } from "./Icons";
import TrpGame from "./TrpGame";

const SAVE_KEY = "tiny-red-planet:game";
const TAB_KEY = "tiny-red-planet:home-tab";
/** Bump when the saved state's shape changes, so old saves are dropped instead of breaking. */
const SAVE_VERSION = 1;

type Tab = "online" | "local";

function readKey(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeKey(key: string, value: string | null) {
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch {
    /* storage unavailable */
  }
}

function loadSaved(): GameState | null {
  try {
    const raw = readKey(SAVE_KEY);
    const saved = raw ? (JSON.parse(raw) as { v: number; game: GameState }) : null;
    return saved?.v === SAVE_VERSION && saved.game.phase.t !== "gameOver" ? saved.game : null;
  } catch {
    return null;
  }
}

function save(game: GameState | null) {
  writeKey(SAVE_KEY, game ? JSON.stringify({ v: SAVE_VERSION, game }) : null);
}

/**
 * Tiny Red Planet's home, laid out like every game's (Stock Market's is the standard): header, the
 * Online / On this device tabs, and "New local game", which opens the setup. Only pass-and-play is built
 * so far, so the Online tab says so.
 */
export default function TrpHome() {
  const [game, setGame] = useState<GameState | null>(null);
  const [saved, setSaved] = useState<GameState | null>(null);
  const [setup, setSetup] = useState(false);
  const [tab, setTab] = useState<Tab>("local");
  const user = useFirebaseUser();

  useEffect(() => {
    if (onlineAvailable) void ensureUser().catch(() => {});
    /* eslint-disable react-hooks/set-state-in-effect */
    setSaved(loadSaved());
    const savedTab = readKey(TAB_KEY);
    if (savedTab === "online" || savedTab === "local") setTab(savedTab);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  const pickTab = (t: Tab) => {
    setTab(t);
    writeKey(TAB_KEY, t);
  };

  const start = (names: [string, string], map: MapId, intense: boolean) => {
    // The rulebook: randomly decide who is White (goes first) and who is Black.
    const seats: [string, string] = Math.random() < 0.5 ? names : [names[1], names[0]];
    const g = newGame(seats, { map, intense }, Math.floor(Math.random() * 2 ** 32));
    setGame(g);
    setSetup(false);
    save(g);
  };

  const act = (g: GameState, a: Parameters<typeof reduce>[1]) => {
    try {
      const next = reduce(g, a);
      setGame(next);
      save(next);
    } catch (e) {
      if (!(e instanceof RuleError)) throw e;
      window.alert(e.message);
    }
  };

  const leaveGame = () => {
    setSaved(loadSaved());
    setGame(null);
  };

  if (game)
    return (
      <main className="trp-screen trp-screen-game">
        <TrpGame
          game={game}
          onAct={(a) => act(game, a)}
          onMenu={leaveGame}
          onNewGame={() => {
            save(null);
            setSaved(null);
            setGame(null);
            setSetup(true);
          }}
        />
      </main>
    );

  if (setup)
    return (
      <main className="trp-screen trp-screen-home">
        <Setup onStart={start} onBack={() => setSetup(false)} />
      </main>
    );

  return (
    <main className="trp-screen trp-screen-home">
      <div className="trp-home">
        <header className="trp-home-header">
          <div>
            <h1 className="trp-title">
              Tiny Red
              <br />
              Planet
            </h1>
            <p className="trp-muted">Terraform Mars. For 2 players.</p>
          </div>
          {onlineAvailable && <AccountMenu user={user} />}
        </header>

        <div className="trp-home-tabs" role="group" aria-label="Play mode">
          {(
            [
              ["online", "Online"],
              ["local", "On this device"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={tab === id}
              className={tab === id ? "on" : ""}
              onClick={() => pickTab(id)}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === "online" ? (
          <p className="trp-muted trp-soon">Online play is coming later. For now, play on this device.</p>
        ) : (
          <section className="trp-local-start">
            {saved && (
              <div className="trp-saved">
                <span>Game in progress · {saved.players.map((p) => p.name).join(", ")}</span>
                <button type="button" className="trp-btn trp-btn-main" onClick={() => setGame(saved)}>
                  Continue
                </button>
              </div>
            )}
            <button type="button" className="trp-btn trp-btn-main trp-btn-big" onClick={() => setSetup(true)}>
              New local game
            </button>
          </section>
        )}
      </div>
    </main>
  );
}

function AccountMenu({ user }: { user: ReturnType<typeof useFirebaseUser> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const googleName = user && !user.isAnonymous ? (user.displayName ?? user.email ?? "your Google account") : null;

  const changeAccount = async () => {
    setBusy(true);
    setError(null);
    try {
      if (googleName) {
        await signOutUser();
        await ensureUser();
      } else await signInWithGoogle();
    } catch (e) {
      setError(authErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <details className="trp-account">
      <summary aria-label="Account">
        <svg className="trp-profile-picture" viewBox="0 0 44 44" aria-hidden="true">
          <circle cx="22" cy="17" r="7" />
          <path d="M8.5 37c1.6-7.4 7-11 13.5-11s11.9 3.6 13.5 11" />
        </svg>
      </summary>
      <section className="trp-account-panel" aria-label="Account">
        <h2 className="trp-home-heading">Account</h2>
        <p>
          {googleName ? (
            <>
              Signed in as <b>{googleName}</b>
            </>
          ) : (
            "Playing as guest"
          )}
        </p>
        <button type="button" className="trp-btn" disabled={busy} onClick={() => void changeAccount()}>
          {googleName ? "Sign out" : "Sign in with Google"}
        </button>
        {error && (
          <p className="trp-error" role="alert">
            {error}
          </p>
        )}
      </section>
    </details>
  );
}

/** The "New local game" page: two players on one device, the map, and the optional intense setup. */
function Setup({
  onStart,
  onBack,
}: {
  onStart: (names: [string, string], map: MapId, intense: boolean) => void;
  onBack: () => void;
}) {
  const [names, setNames] = useState<[string, string]>(["Player 1", "Player 2"]);
  const [map, setMap] = useState<MapId>("tharsis");
  const [intense, setIntense] = useState(false);

  return (
    <div className="trp-home">
      <button type="button" className="trp-link trp-back" onClick={onBack}>
        Back to home
      </button>
      <h1 className="trp-home-title">New local game</h1>
      <form
        className="trp-home-form"
        onSubmit={(e) => {
          e.preventDefault();
          onStart([names[0].trim() || "Player 1", names[1].trim() || "Player 2"], map, intense);
        }}
      >
        <ul className="trp-setup-rows">
          {names.map((n, i) => (
            <li key={i}>
              <CityIcon seat={i} size={32} />
              <input
                className="trp-input"
                value={n}
                maxLength={14}
                aria-label={`Player ${i + 1} name`}
                onChange={(e) => setNames((ns) => (i === 0 ? [e.target.value, ns[1]] : [ns[0], e.target.value]))}
              />
            </li>
          ))}
        </ul>
        <p className="trp-muted trp-small">
          Who plays {SEAT_COLORS[0]} (first) and who plays {SEAT_COLORS[1]} is drawn at random.
        </p>

        <div className="trp-field">
          <span className="trp-home-label">Map</span>
          <div className="trp-maps">
            {MAP_IDS.map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={map === id}
                className={`trp-map-pick ${map === id ? "on" : ""}`}
                onClick={() => setMap(id)}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/tiny-red-planet/mars-${id}.webp`} alt="" width={64} height={64} />
                {MAPS[id].name}
              </button>
            ))}
          </div>
        </div>

        <label className="trp-check">
          <input type="checkbox" checked={intense} onChange={(e) => setIntense(e.target.checked)} />
          <span>
            <b>Intense setup</b>
            <small className="trp-muted">
              The 4th Greenery Cube brings a Heat Cube; the 8th Heat Cube lets you place a Water Cube.
            </small>
          </span>
        </label>

        <button type="submit" className="trp-btn trp-btn-main trp-btn-big">
          Start game
        </button>
      </form>
    </div>
  );
}
