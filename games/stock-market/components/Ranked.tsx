"use client";

import { Fragment, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import BotFace from "./BotFace";
import { playerColor } from "../lib/engine";
import { RANKED_BOTS, RANKED_TIERS, ratingStakes, type RankedBot, type RankedBotId } from "../lib/ranked";

/*
 * The ranked screen: pick a computer opponent, or invite a friend to a one-on-one game.
 * PREVIEW: nothing here is wired up yet. Your rating, your records and the friend are sample data,
 * and the play buttons do nothing.
 */

const SAMPLE_YOU = { rating: 1186, games: 18 };
const SAMPLE_RECORDS: Partial<Record<RankedBotId, [number, number]>> = {
  vera: [1, 3],
  della: [2, 2],
  rose: [3, 2],
  ned: [4, 1],
};
const SAMPLE_FRIEND = { name: "Sam", rating: 1240 };
const SAMPLE_CODE = "KQ7MPX";

function tierLabel(bot: RankedBot): string {
  return RANKED_TIERS.find((t) => t.id === bot.tier)!.label;
}

function Row({ bot, selected, onPick }: { bot: RankedBot; selected: boolean; onPick: () => void }) {
  return (
    <li>
      <button
        type="button"
        className={`rk-row${selected ? " on" : ""}${bot.tier === "boss" ? " boss" : ""}`}
        onClick={onPick}
      >
        <BotFace id={bot.id} size={34} />
        <span className="rk-who">
          <b>{bot.name}</b>
          <span>{bot.style}</span>
        </span>
        <span className="rk-rating">{bot.rating}</span>
      </button>
    </li>
  );
}

function Detail({ bot, onBack }: { bot: RankedBot; onBack: () => void }) {
  const record = SAMPLE_RECORDS[bot.id];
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
      <p className="rk-record">
        {record ? (
          <>
            You&apos;ve won <b>{record[0]}</b> and lost <b>{record[1]}</b> against {bot.short}
          </>
        ) : (
          "You haven't played yet"
        )}
      </p>
      <button type="button" className="btn btn-primary btn-big">
        Play ranked
      </button>
    </section>
  );
}

function Invite({
  name,
  joined,
  onJoin,
  onBack,
}: {
  name: string;
  joined: boolean;
  onJoin: () => void;
  onBack: () => void;
}) {
  const { win, lose } = ratingStakes(SAMPLE_YOU.rating, SAMPLE_FRIEND.rating);
  return (
    <section className="rk-invite">
      <button type="button" className="link rk-back" onClick={onBack}>
        Back to Ranked
      </button>
      <h2 className="rk-invite-title">Ranked 1 v 1</h2>
      <p className="muted rk-rules">First to $1,000,000 · everyone starts with $1,000</p>
      <div className="room-code">
        <span className="muted small">Room code</span>
        <b>{SAMPLE_CODE}</b>
      </div>
      <div className="btn-row">
        <button type="button" className="btn btn-primary">
          Share invite
        </button>
        <button type="button" className="btn">
          Copy link
        </button>
      </div>
      <h3 className="lobby-heading">Players</h3>
      <ul className="lobby-seats rk-seats">
        <li>
          <span className="token token-static" style={{ background: playerColor(0) }}>
            {name[0].toUpperCase()}
          </span>
          <span className="lobby-name">
            {name}
            <span className="tag">HOST</span>
            <span className="muted small"> (you)</span>
          </span>
          <span className="rk-rating">{SAMPLE_YOU.rating}</span>
        </li>
        {joined ? (
          <li>
            <span className="token token-static" style={{ background: playerColor(1) }}>
              {SAMPLE_FRIEND.name[0]}
            </span>
            <span className="lobby-name">{SAMPLE_FRIEND.name}</span>
            <span className="rk-rating">{SAMPLE_FRIEND.rating}</span>
          </li>
        ) : (
          // Preview: tap the empty seat to see what it looks like once the friend is in.
          <li className="rk-empty-seat" onClick={onJoin}>
            <span className="token token-static rk-empty-token">?</span>
            <span className="lobby-name muted">Waiting for your friend to join…</span>
          </li>
        )}
      </ul>
      {joined && (
        <p className="rk-stakes">
          Win <b className="up">+{win}</b> · Lose <b className="down">−{lose}</b>
        </p>
      )}
      <button type="button" className="btn btn-primary btn-big" disabled={!joined}>
        {joined ? "Start ranked game" : "Waiting for your friend…"}
      </button>
    </section>
  );
}

type View = { t: "list" } | { t: "bot"; id: RankedBotId } | { t: "invite"; joined: boolean };

export default function Ranked() {
  const router = useRouter();
  const [view, setView] = useState<View>({ t: "list" });
  const [name, setName] = useState("You");
  useEffect(() => {
    // The name typed on the home screen; storage must wait until we're in the browser.
    try {
      const saved = localStorage.getItem("stock-market:name")?.trim();
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (saved) setName(saved);
    } catch {
      /* storage unavailable */
    }
  }, []);
  const toList = () => setView({ t: "list" });
  // Wide screens show a bot's page beside the list all the time: start on the one nearest your rating.
  const selected: RankedBotId = view.t === "bot" ? view.id : "rose";
  const youBelow = RANKED_BOTS.filter((b) => b.rating > SAMPLE_YOU.rating).at(-1)?.id;

  return (
    <main className="setup">
      <div className={`setup-card rk rk-view-${view.t}`}>
        <div className="rk-pane-list">
          <button type="button" className="link" onClick={() => router.push("/stock-market")}>
            Back to home
          </button>
          <div className="rk-title">
            <h1 className="setup-logo">Ranked</h1>
            <span className="rk-you">
              <span className="token token-static" style={{ background: playerColor(0) }}>
                {name[0].toUpperCase()}
              </span>
              <span>
                <b>{SAMPLE_YOU.rating}</b>
                <small>{SAMPLE_YOU.games} games</small>
              </span>
            </span>
          </div>
          <div className="rk-friend">
            <button type="button" className="btn btn-primary" onClick={() => setView({ t: "invite", joined: false })}>
              Invite a friend
            </button>
            <button type="button" className="btn">
              Enter a code
            </button>
          </div>
          {RANKED_TIERS.map((tier) => {
            const bots = RANKED_BOTS.filter((b) => b.tier === tier.id);
            return (
              <Fragment key={tier.id}>
                <h2 className={`rk-tier rk-tier-${tier.id}`}>
                  <span>{tier.label}</span>
                  <span>{bots.length > 1 ? `${bots.at(-1)!.rating}–${bots[0].rating}` : bots[0].rating}</span>
                </h2>
                <ul className="rk-list">
                  {bots.map((b) => (
                    <Fragment key={b.id}>
                      <Row
                        bot={b}
                        selected={view.t !== "invite" && b.id === selected}
                        onPick={() => setView({ t: "bot", id: b.id })}
                      />
                      {b.id === youBelow && (
                        <li className="rk-here">
                          <span>You · {SAMPLE_YOU.rating}</span>
                        </li>
                      )}
                    </Fragment>
                  ))}
                </ul>
              </Fragment>
            );
          })}
        </div>
        <div className="rk-pane-side">
          {view.t === "invite" ? (
            <Invite
              name={name}
              joined={view.joined}
              onJoin={() => setView({ t: "invite", joined: true })}
              onBack={toList}
            />
          ) : (
            <Detail bot={RANKED_BOTS.find((b) => b.id === selected)!} onBack={toList} />
          )}
        </div>
      </div>
    </main>
  );
}
