"use client";

import { useEffect, useState } from "react";
import { CARDS, PROJECTS, STANDARDS, TAGS, TOKEN_KINDS, type ProjectId } from "@/games/tiny-red-planet/lib/cards";
import {
  actor,
  available,
  checkProject,
  checkStandard,
  cityHexes,
  citiesOf,
  cubesOnMars,
  heatLevel,
  projectCost,
  projectsOf,
  scores,
  stepHexes,
  tagsOf,
  winner,
  CUBE_COUNTS,
  MAX_CITIES,
  SEAT_COLORS,
  type Action,
  type Cube,
  type GameState,
  type Step,
} from "@/games/tiny-red-planet/lib/engine";
import { CityIcon, CreditIcon, CUBE_LABEL, CubeIcon, TagIcon, TokenIcon } from "./Icons";
import { MAPS } from "@/games/tiny-red-planet/lib/maps";
import { isBot } from "@/games/tiny-red-planet/lib/bot";
import { MarsBoard } from "./MarsBoard";
import Rules from "./Rules";
import { ProjectCard, ProjectRow } from "./ProjectCard";

type Sheet = { t: "project"; id: ProjectId } | { t: "standards" } | { t: "player"; seat: number } | null;

/** The game screen for pass-and-play: whoever must act holds the device. */
export default function TrpGame({
  game,
  onAct,
  onMenu,
  onNewGame,
  recap = [],
  marks = [],
}: {
  game: GameState;
  onAct: (a: Action) => void;
  onMenu: () => void;
  onNewGame: () => void;
  /** What the bot did since a human last acted. */
  recap?: string[];
  /** Hexes the bot changed since a human last acted (ringed on the board). */
  marks?: number[];
}) {
  const [sheet, setSheet] = useState<Sheet>(null);
  const [rules, setRules] = useState(false);
  /** A city picked to move (city step), waiting for its new hex. */
  const [moving, setMoving] = useState<number | null>(null);
  const seat = actor(game);
  const step = game.pending[0] as Step | undefined;
  /** The computer is playing this move: the screen just watches. */
  const botTurn = seat !== null && isBot(game, seat);

  const act = (a: Action) => {
    setSheet(null);
    setMoving(null);
    onAct(a);
  };

  // What the board lets the player tap now.
  let targets: number[] = [];
  let onHex: ((hex: number) => void) | undefined;
  if (botTurn) {
    // Nothing to tap while the bot plays.
  } else if (seat !== null && game.phase.t === "firstCity") {
    targets = cityHexes(game);
    onHex = (hex) => act({ t: "hex", hex });
  } else if (seat !== null && step && (step.t === "place" || step.t === "remove")) {
    targets = stepHexes(game, step);
    onHex = (hex) => act({ t: "hex", hex });
  } else if (seat !== null && step?.t === "city") {
    const mine = citiesOf(game, seat);
    if (moving !== null) targets = [...cityHexes(game, moving), moving];
    else targets = [...(mine.length < MAX_CITIES ? cityHexes(game) : []), ...mine];
    onHex = (hex) => {
      if (moving !== null) {
        if (hex === moving) setMoving(null);
        else act({ t: "hex", hex, from: moving });
      } else if (mine.includes(hex)) setMoving(hex);
      else act({ t: "hex", hex });
    };
  }

  return (
    <div className="trp-game">
      <header className="trp-top">
        <GameMenu game={game} onRules={() => setRules(true)} onLeave={onMenu} />
        <h1 className="trp-top-title">Tiny Red Planet</h1>
        <span className="trp-top-gen">Gen {game.generation}</span>
      </header>

      <div className="trp-players">
        {game.players.map((_, i) => (
          <PlayerChip
            key={i}
            game={game}
            seat={i}
            active={seat === i}
            onClick={() => setSheet({ t: "player", seat: i })}
          />
        ))}
      </div>

      <SupplyBar game={game} />

      <div className="trp-board-wrap">
        <MarsBoard
          game={game}
          targets={targets}
          selected={moving}
          marks={marks}
          onHex={targets.length ? onHex : undefined}
        />
      </div>

      <section className="trp-panel" aria-live="polite">
        {game.phase.t === "gameOver" ? (
          <Results game={game} onNewGame={onNewGame} />
        ) : game.phase.t === "research" ? (
          <Research game={game} seat={seat!} onAct={act} bot={botTurn} recap={recap} />
        ) : botTurn ? (
          <BotPanel game={game} seat={seat!} recap={recap} />
        ) : game.phase.t === "firstCity" ? (
          <Prompt game={game} seat={seat!}>
            Tap a hex for your first city.
            {seat === 0 && " It can't be next to Black's city."}
          </Prompt>
        ) : step ? (
          <StepPanel game={game} seat={seat!} step={step} moving={moving} onAct={act} />
        ) : (
          <Actions game={game} seat={seat!} recap={recap} onOpen={(id) => setSheet({ t: "project", id })} />
        )}
      </section>

      {game.phase.t === "actions" && !step && !botTurn && (
        <footer className="trp-bar">
          <button type="button" className="trp-btn" onClick={() => setSheet({ t: "standards" })}>
            Standard projects
          </button>
          <button type="button" className="trp-btn trp-btn-main" onClick={() => act({ t: "pass" })}>
            Pass
          </button>
        </footer>
      )}

      {rules && <Rules onClose={() => setRules(false)} />}

      {sheet && (
        <div className="trp-sheet-back" onClick={() => setSheet(null)}>
          <div className="trp-sheet" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="trp-sheet-close" aria-label="Close" onClick={() => setSheet(null)}>
              ✕
            </button>
            {sheet.t === "project" && seat !== null && !botTurn && (
              <ProjectSheet game={game} seat={seat} id={sheet.id} onAct={act} />
            )}
            {sheet.t === "standards" && seat !== null && !botTurn && (
              <StandardsSheet game={game} seat={seat} onAct={act} />
            )}
            {sheet.t === "player" && <PlayerSheet game={game} seat={sheet.seat} />}
          </div>
        </div>
      )}
    </div>
  );
}

/** The ☰ button in the top bar, like the other games': the map and Generation, the rules, and leaving. */
function GameMenu({ game, onRules, onLeave }: { game: GameState; onRules: () => void; onLeave: () => void }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="trp-menu">
      <button
        type="button"
        className="trp-menu-button"
        onClick={() => setOpen(!open)}
        aria-label="Menu"
        aria-expanded={open}
        aria-haspopup="menu"
      >
        <svg viewBox="0 0 20 20" width="22" height="22" aria-hidden>
          <path d="M3 5h14M3 10h14M3 15h14" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      </button>
      {open && (
        <>
          <div className="trp-menu-backdrop" onClick={() => setOpen(false)} />
          <div className="trp-menu-panel" role="menu">
            <div className="trp-menu-info">
              <span>
                Map <b>{MAPS[game.settings.map].name}</b>
                {game.settings.intense && " · intense"}
              </span>
              <span>
                Generation <b>{game.generation}</b>
              </span>
            </div>
            <button
              type="button"
              role="menuitem"
              className="trp-menu-item"
              onClick={() => {
                setOpen(false);
                onRules();
              }}
            >
              Rules
            </button>
            <button type="button" role="menuitem" className="trp-menu-item trp-menu-quit" onClick={onLeave}>
              Leave game
              <small>It stays saved on this device.</small>
            </button>
          </div>
        </>
      )}
    </div>
  );
}

function PlayerChip({
  game,
  seat,
  active,
  onClick,
}: {
  game: GameState;
  seat: number;
  active: boolean;
  onClick: () => void;
}) {
  const p = game.players[seat];
  const score = scores(game)[seat].total;
  return (
    <button type="button" className={`trp-chip ${active ? "trp-chip-active" : ""}`} onClick={onClick}>
      <CityIcon seat={seat} size={24} />
      <span className="trp-chip-name">
        {p.name}
        {isBot(game, seat) && <span className="trp-bot-tag">Bot</span>}
        {p.passed && game.phase.t === "actions" && <small> · passed</small>}
      </span>
      <span className="trp-chip-stats">
        <span>
          <CreditIcon n={p.credits} size={24} />
        </span>
        <span>
          <CubeIcon cube="heat" size={18} />
          {p.heat}
        </span>
        {TOKEN_KINDS.flatMap((k) =>
          Array.from({ length: p.tokens[k] }, (_, j) => <TokenIcon key={`${k}${j}`} tag={k} size={18} />),
        )}
        <span className="trp-chip-vp" title="Points if the game ended now">
          {score} VP
        </span>
      </span>
    </button>
  );
}

function SupplyBar({ game }: { game: GameState }) {
  const cubes: Cube[] = ["heat", "greenery", "water"];
  return (
    <div className="trp-supply" aria-label="Supply">
      {cubes.map((c) => (
        <span
          key={c}
          className={available(game, c) ? "" : "trp-out"}
          title={`${CUBE_LABEL[c]} Cubes left in the supply`}
        >
          <CubeIcon cube={c} size={18} />
          {available(game, c)}/{CUBE_COUNTS[c]}
        </span>
      ))}
      <span title="Credits in the supply">
        <CreditIcon size={20} />
        {game.supply.credits}
      </span>
      <span className="trp-supply-tokens" title="Resource Tokens in the supply">
        {TOKEN_KINDS.flatMap((k) =>
          Array.from({ length: game.supply.tokens[k] }, (_, j) => <TokenIcon key={`${k}${j}`} tag={k} size={16} />),
        )}
      </span>
      <span className="trp-supply-level" title="Heat parameter: everyone's Heat Cubes plus Heat Cubes on Mars">
        Heat {heatLevel(game)} · Water {cubesOnMars(game, "water")}
      </span>
    </div>
  );
}

function Prompt({ game, seat, children }: { game: GameState; seat: number; children: React.ReactNode }) {
  return (
    <div className="trp-prompt">
      <p className="trp-prompt-who">
        <CityIcon seat={seat} size={20} /> {game.players[seat].name} <small>({SEAT_COLORS[seat]})</small>
      </p>
      <p className="trp-prompt-text">{children}</p>
    </div>
  );
}

function Research({
  game,
  seat,
  onAct,
  bot,
  recap,
}: {
  game: GameState;
  seat: number;
  onAct: (a: Action) => void;
  /** The bot is choosing: show the card, but nothing to tap. */
  bot: boolean;
  recap: string[];
}) {
  if (game.phase.t !== "research") return null;
  const step = game.phase.step;
  const card = CARDS[game.table[step].card];
  const otherName = game.players[1 - seat].name;
  return (
    <div className="trp-research">
      <Prompt game={game} seat={seat}>
        {bot
          ? `Card ${step + 1} of 3: choosing which end to keep…`
          : `Card ${step + 1} of 3: tap the project you want. The other end goes to ${otherName}.`}
      </Prompt>
      {!bot && <Recap lines={recap} />}
      <div className="trp-research-ends">
        {(["a", "b"] as const).map((end) => (
          <button
            key={end}
            type="button"
            className="trp-research-end"
            disabled={bot}
            onClick={() => onAct({ t: "orient", mine: end })}
          >
            <ProjectCard id={card[end]} />
          </button>
        ))}
      </div>
      {step > 0 && (
        <p className="trp-muted trp-small">
          So far: {game.players[seat].name} has{" "}
          {projectsOf(game, seat)
            .map((id) => PROJECTS[id].name)
            .join(", ")}
          .
        </p>
      )}
    </div>
  );
}

function TagSummary({ game, seat }: { game: GameState; seat: number }) {
  const tags = tagsOf(game, seat);
  return (
    <p className="trp-tags" aria-label="Your tags">
      {TAGS.filter((t) => tags[t]).map((t) => (
        <span key={t}>
          <TagIcon tag={t} size={16} />
          {tags[t]}
        </span>
      ))}
    </p>
  );
}

function Actions({
  game,
  seat,
  recap,
  onOpen,
}: {
  game: GameState;
  seat: number;
  recap: string[];
  onOpen: (id: ProjectId) => void;
}) {
  const last = game.log[game.log.length - 1];
  return (
    <div className="trp-actions">
      <div className="trp-actions-head">
        <p className="trp-prompt-who">
          <CityIcon seat={seat} size={20} />
          <span>
            {game.players[seat].name}
            <small>&apos;s turn</small>
          </span>
        </p>
        <TagSummary game={game} seat={seat} />
      </div>
      {/* Phones: one line per project (tap for the card). Wide screens: the cards themselves. */}
      <div className="trp-rows">
        {projectsOf(game, seat).map((id) => {
          const used = game.players[seat].used.includes(id);
          const c = checkProject(game, seat, id);
          return (
            <ProjectRow
              key={id}
              id={id}
              cost={projectCost(game, seat, id)}
              ready={c.ok}
              status={used ? "Done" : c.ok ? "Ready" : c.why}
              onClick={() => onOpen(id)}
            />
          );
        })}
      </div>
      <div className="trp-cardgrid">
        {projectsOf(game, seat).map((id) => {
          const c = checkProject(game, seat, id);
          const used = game.players[seat].used.includes(id);
          return (
            <button
              key={id}
              type="button"
              className={`trp-cardbtn ${c.ok ? "trp-cardbtn-ready" : ""}`}
              onClick={() => onOpen(id)}
            >
              <ProjectCard id={id} cost={projectCost(game, seat, id)} used={used} />
              <span className="trp-cardbtn-status">{used ? "Done" : c.ok ? "Ready" : c.why}</span>
            </button>
          );
        })}
      </div>
      {recap.length ? <Recap lines={recap} /> : last && <p className="trp-muted trp-small trp-last">{last}</p>}
      <div className="trp-theirs">
        <h2 className="trp-home-heading">{game.players[1 - seat].name}&apos;s projects</h2>
        <div className="trp-cardgrid trp-cardgrid-theirs">
          {projectsOf(game, 1 - seat).map((id) => (
            <ProjectCard key={id} id={id} used={game.players[1 - seat].used.includes(id)} />
          ))}
        </div>
      </div>
    </div>
  );
}

/** What the bot just did (its latest two lines; phones have little room). */
function Recap({ lines }: { lines: string[] }) {
  if (!lines.length) return null;
  return (
    <ul className="trp-recap" aria-label="What the bot did">
      {lines.slice(-2).map((line, i) => (
        <li key={i}>{line}</li>
      ))}
    </ul>
  );
}

/** The bot's move (between its steps): who's playing and what it has done so far. */
function BotPanel({ game, seat, recap }: { game: GameState; seat: number; recap: string[] }) {
  return (
    <div className="trp-step">
      <Prompt game={game} seat={seat}>
        <span className="trp-thinking">Thinking</span>
      </Prompt>
      <Recap lines={recap} />
    </div>
  );
}

function stepText(game: GameState, seat: number, step: Step, moving: number | null): string {
  switch (step.t) {
    case "place": {
      const where: Record<string, string> = {
        land: "an empty land hex",
        water: "an empty water hex",
        south: "an empty hex in the southern row",
        waterNearCity: "an empty water hex next to a city",
        nearCity: "an empty land hex next to a city",
        awayFromCities: "an empty land hex not next to a city",
        nearTwoGreenery: "an empty land hex next to two Greenery Cubes",
        nearWater: "an empty land hex next to a Water Cube",
      };
      const what = `${CUBE_LABEL[step.cube]} Cube`;
      if (step.source === "bonus") return `Bonus: place a ${what} in an empty water hex.`;
      if (step.source === "protectedValley") return `Place a ${what} in an empty water hex.`;
      return `Place a ${what} in ${where[step.where]}.`;
    }
    case "remove":
      return step.optional
        ? "You may return a Greenery Cube from Mars to the supply: tap one, or skip."
        : "Return one of the Greenery Cubes next to your Water Cube to the supply.";
    case "city": {
      if (moving !== null) return "Tap the city's new hex (or the city again to change your mind).";
      return citiesOf(game, seat).length < MAX_CITIES
        ? "Tap an empty hex for a new city, or tap one of your cities to move it."
        : "Tap one of your cities to move it.";
    }
    case "token":
      return "Take a Resource Token.";
    case "ask":
      return step.source === "comet"
        ? "Comet: you have five or more Heat Cubes. Place a Water Cube too?"
        : "Methane from Titan: spend 2 more Credits for another Heat Cube?";
  }
}

function StepPanel({
  game,
  seat,
  step,
  moving,
  onAct,
}: {
  game: GameState;
  seat: number;
  step: Step;
  moving: number | null;
  onAct: (a: Action) => void;
}) {
  return (
    <div className="trp-step">
      <Prompt game={game} seat={seat}>
        {stepText(game, seat, step, moving)}
      </Prompt>
      {step.t === "token" && (
        <div className="trp-choices">
          {TOKEN_KINDS.filter((k) => game.supply.tokens[k]).map((k) => (
            <button key={k} type="button" className="trp-btn" onClick={() => onAct({ t: "token", kind: k })}>
              <TokenIcon tag={k} size={22} /> {k[0].toUpperCase() + k.slice(1)}
            </button>
          ))}
        </div>
      )}
      {step.t === "ask" && (
        <div className="trp-choices">
          <button type="button" className="trp-btn trp-btn-main" onClick={() => onAct({ t: "answer", yes: true })}>
            Yes
          </button>
          <button type="button" className="trp-btn" onClick={() => onAct({ t: "answer", yes: false })}>
            No
          </button>
        </div>
      )}
      {step.t === "remove" && step.optional && (
        <div className="trp-choices">
          <button type="button" className="trp-btn" onClick={() => onAct({ t: "answer", yes: false })}>
            Skip
          </button>
        </div>
      )}
    </div>
  );
}

function ProjectSheet({
  game,
  seat,
  id,
  onAct,
}: {
  game: GameState;
  seat: number;
  id: ProjectId;
  onAct: (a: Action) => void;
}) {
  const c = checkProject(game, seat, id);
  const used = game.players[seat].used.includes(id);
  const cost = projectCost(game, seat, id);
  const spend = c.ok ? Object.entries(c.spend).filter(([, n]) => n) : [];
  return (
    <div className="trp-sheet-body">
      <ProjectCard id={id} cost={cost} used={used} className="trp-card-big" />
      {spend.length > 0 && (
        <p className="trp-small">
          Spends{" "}
          {spend.map(([k, n]) => (
            <span key={k}>
              {n}× <TokenIcon tag={k as (typeof TOKEN_KINDS)[number]} size={16} />{" "}
            </span>
          ))}
          from your Resource Tokens.
        </p>
      )}
      <button
        type="button"
        className="trp-btn trp-btn-main trp-btn-big"
        disabled={!c.ok}
        onClick={() => onAct({ t: "project", id })}
      >
        {c.ok ? `Complete for ${cost} Credit${cost === 1 ? "" : "s"}` : used ? "Done this Generation" : c.why}
      </button>
    </div>
  );
}

function StandardsSheet({ game, seat, onAct }: { game: GameState; seat: number; onAct: (a: Action) => void }) {
  const icon = (id: string) =>
    id === "credit" ? (
      <CreditIcon n={1} size={26} />
    ) : id === "city" ? (
      <CityIcon seat={seat} size={24} />
    ) : (
      <CubeIcon cube={id as Cube} size={24} />
    );
  return (
    <div className="trp-sheet-body">
      <h2 className="trp-sheet-title">Standard Projects</h2>
      <p className="trp-muted trp-small">One per player per Generation.</p>
      <ul className="trp-standards">
        {STANDARDS.map((sp) => {
          const c = checkStandard(game, seat, sp.id);
          return (
            <li key={sp.id}>
              <span className="trp-reqs">
                {sp.cost > 0 && <CreditIcon n={sp.cost} size={26} />}
                {sp.needs.map((t, i) => (
                  <TagIcon key={i} tag={t} size={22} />
                ))}
              </span>
              <span className="trp-standard-name">
                {icon(sp.id)} {sp.name}
              </span>
              <button
                type="button"
                className="trp-btn trp-btn-main"
                disabled={!c.ok}
                onClick={() => onAct({ t: "standard", id: sp.id })}
              >
                {c.ok ? "Do it" : c.why}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function PlayerSheet({ game, seat }: { game: GameState; seat: number }) {
  const p = game.players[seat];
  const sc = scores(game)[seat];
  const ids = projectsOf(game, seat);
  return (
    <div className="trp-sheet-body">
      <h2 className="trp-sheet-title">
        <CityIcon seat={seat} size={24} /> {p.name} ({SEAT_COLORS[seat]})
      </h2>
      <p className="trp-small">
        Points now: {sc.total} (cities {sc.cities}, greenery {sc.greenery}, water {sc.water}, heat {sc.heat})
      </p>
      <TagSummary game={game} seat={seat} />
      {ids.length ? (
        <div className="trp-sheet-cards">
          {ids.map((id) => (
            <ProjectCard key={id} id={id} used={p.used.includes(id)} />
          ))}
        </div>
      ) : (
        <p className="trp-muted">No projects yet this Generation.</p>
      )}
    </div>
  );
}

function Results({ game, onNewGame }: { game: GameState; onNewGame: () => void }) {
  const sc = scores(game);
  const w = winner(game);
  return (
    <div className="trp-results">
      <h2 className="trp-sheet-title">{w === null ? "A tie!" : `${game.players[w].name} wins!`}</h2>
      <table className="trp-score-table">
        <thead>
          <tr>
            <th />
            {game.players.map((p, i) => (
              <th key={i}>
                <CityIcon seat={i} size={18} /> {p.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {(["cities", "greenery", "water", "heat", "total"] as const).map((k) => (
            <tr key={k} className={k === "total" ? "trp-total" : ""}>
              <th>{k[0].toUpperCase() + k.slice(1)}</th>
              <td>{sc[0][k]}</td>
              <td>{sc[1][k]}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <button type="button" className="trp-btn trp-btn-main trp-btn-big" onClick={onNewGame}>
        New game
      </button>
    </div>
  );
}
