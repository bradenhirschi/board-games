"use client";

import type { CSSProperties, ReactNode } from "react";
import {
  AVENUES,
  CAREERS,
  salaryOf,
  GRID,
  LANES,
  TRACK,
  TRACK_LENGTH,
  arrowFor,
  bullSides,
  gridPos,
  laneCell,
  marketMove,
  sideOf,
  splitValue,
  type Career,
  type Lane,
  type Side,
  type Trend,
} from "@/games/stock-market/lib/board";
import type { Player, Pos } from "@/games/stock-market/lib/engine";
import {
  FALLERS,
  MARKET_MAX,
  MARKET_MIN,
  RISERS,
  STOCKS,
  lowestPrice,
  priceAt,
  pricePosition,
  type StockId,
} from "@/games/stock-market/lib/stocks";
import PriceTracker from "./PriceTracker";
import { Die } from "./Dice";

interface BoardProps {
  players: Player[];
  currentId: number;
  market: number;
  marketDelta: number;
  lastLanding: Pos | null;
  diceTotal: number | null;
  /** When set, START squares are clickable (choosing where to start). */
  onPickStart?: (index: number) => void;
  /** Phones show the dice on the board, under the price tracker. */
  dice?: [number, number] | null;
  rolling?: boolean;
  /** The "Balanced Occupations" salaries are in play. */
  balancedCareers?: boolean;
  /** Big Board: crosstown avenues and the Exchange. */
  bigBoard?: boolean;
  /** Bull & Bear: which half of the ring pushes the market up (set only on that board). */
  trend?: Trend;
}

const at = (row: number, col: number, rowSpan = 1, colSpan = 1): CSSProperties => ({
  gridRow: `${row + 1} / span ${rowSpan}`,
  gridColumn: `${col + 1} / span ${colSpan}`,
});

// Corners are a little larger than regular squares.
const TEMPLATE = `1.45fr repeat(${GRID - 2}, 1fr) 1.45fr`;

/*
 * Inner grid (spans the 11 track-square widths inside the corners). Each meeting lane is
 * two shallow strips (0.55 of a square deep, like the printed board), then a spacer, so
 * the 7 middle tracks still line up with the track squares around them.
 */
const LANE_DEPTH = 0.55;
const SPACER = 2 - 2 * LANE_DEPTH;
const INNER = `${LANE_DEPTH}fr ${LANE_DEPTH}fr ${SPACER}fr repeat(7, 1fr) ${SPACER}fr ${LANE_DEPTH}fr ${LANE_DEPTH}fr`;

/*
 * Outline of the open field inside the track, in inner-grid units (the inner grid is 11
 * track-square widths across). It follows the track's inner edge and steps around the
 * four meeting lanes, which span squares 2–9 and are 2 × LANE_DEPTH deep.
 */
const L = 2 * LANE_DEPTH;
const FIELD_LINE =
  [
    [0, 0],
    [2, 0],
    [2, L],
    [9, L],
    [9, 0],
    [11, 0],
    [11, 2],
    [11 - L, 2],
    [11 - L, 9],
    [11, 9],
    [11, 11],
    [9, 11],
    [9, 11 - L],
    [2, 11 - L],
    [2, 11],
    [0, 11],
    [0, 9],
    [L, 9],
    [L, 2],
    [0, 2],
  ]
    .map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`)
    .join(" ") + " Z";

/** Key for any cell a token can sit on. */
function posKey(pos: Pos): string {
  switch (pos.kind) {
    case "track":
      return `t${pos.index}`;
    case "lane":
      return `l${pos.lane}:${laneCell(pos.from, pos.p)}`;
    case "avenue":
      return `a-${pos.side}-${pos.k}`;
    case "exchange":
      return "x";
  }
}

export default function Board({
  players,
  currentId,
  market,
  marketDelta,
  lastLanding,
  diceTotal,
  onPickStart,
  dice,
  rolling,
  balancedCareers,
  bigBoard,
  trend,
}: BoardProps) {
  const byCell = new Map<string, Player[]>();
  for (const p of players) {
    const key = p.status === "market" && p.pos ? posKey(p.pos) : p.career !== null ? `c${p.career}` : null;
    if (key) byCell.set(key, [...(byCell.get(key) ?? []), p]);
  }
  const tokens = (key: string) => <Tokens players={byCell.get(key) ?? []} currentId={currentId} />;
  const landed = lastLanding ? posKey(lastLanding) : null;

  return (
    <div className="board" style={{ gridTemplateColumns: TEMPLATE, gridTemplateRows: TEMPLATE }}>
      {Array.from({ length: TRACK_LENGTH }, (_, i) => {
        const [r, c] = gridPos(i);
        const pickable = !!onPickStart && TRACK[i].kind === "start";
        return (
          <TrackSquare
            key={i}
            index={i}
            style={at(r, c)}
            landing={landed === `t${i}`}
            onClick={pickable ? () => onPickStart(i) : undefined}
            bigBoard={bigBoard}
            trend={trend}
          >
            {tokens(`t${i}`)}
          </TrackSquare>
        );
      })}

      {/* Everything inside the track lives on its own grid, so the meeting lanes can be
          shallow (like the printed board) while still lining up with the track squares. */}
      <div
        className="board-inner"
        style={{ ...at(1, 1, GRID - 2, GRID - 2), gridTemplateColumns: INNER, gridTemplateRows: INNER }}
      >
        {LANES.map((lane, l) => (
          <MeetingLane
            key={lane.side}
            lane={lane}
            laneIndex={l}
            landed={landed}
            tokens={tokens}
            bridged={bigBoard}
            smallerSplits={trend !== undefined}
          />
        ))}

        {/* The thick black line around the inside of the track, stepping in around each meeting lane. */}
        <svg className="field-line" viewBox="0 0 11 11" preserveAspectRatio="none" aria-hidden>
          <path d={FIELD_LINE} />
        </svg>

        {CAREERS.map((career, i) => (
          <CareerCorner
            key={career.name}
            career={career}
            salary={salaryOf(career, balancedCareers)}
            // Only light up an occupation the throw paid: someone still at work in it.
            active={
              diceTotal !== null &&
              career.rolls.includes(diceTotal) &&
              players.some((p) => p.status === "work" && p.career === i)
            }
          >
            {tokens(`c${i}`)}
          </CareerCorner>
        ))}

        {bigBoard ? (
          <>
            <Avenues tokens={tokens} />
            {QUADRANTS.map((q) => (
              <div key={q.key} className="bb-quad" style={at(...q.at)}>
                {q.stocks.map((id) => (
                  <PriceBar key={id} id={id} market={market} delta={marketDelta} />
                ))}
              </div>
            ))}
          </>
        ) : (
          <div className="board-center" style={at(3, 2, 7, 9)}>
            <div className="logo">STOCK MARKET</div>
            <PriceTracker market={market} delta={marketDelta} />
            {trend && <TrendBadges trend={trend} />}
            <div className="logo logo-flipped" aria-hidden>
              STOCK MARKET
            </div>
            {dice && (
              <div className="board-dice">
                <Die value={dice[0]} rolling={rolling} />
                <Die value={dice[1]} rolling={rolling} />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function moveLabel(move: number) {
  return move > 0 ? `UP ${move}` : `DOWN ${-move}`;
}

/** Bull & Bear: a square's market move, in a pill coloured by its direction. */
function MovePill({ move }: { move: number }) {
  return (
    <span className="mv" aria-label={moveLabel(move)}>
      {move > 0 ? "▲" : "▼"}
      {Math.abs(move)}
    </span>
  );
}

/** Bull & Bear: which half of the ring is pushing the market up, under the price tracker. */
function TrendBadges({ trend }: { trend: Trend }) {
  const badge = (bull: boolean, where: string) => (
    <span className={`trend ${bull ? "trend-bull" : "trend-bear"}`}>
      <span className={`trend-tri ${bull ? "" : "trend-tri-down"}`} aria-hidden />
      <b>{bull ? "BULL" : "BEAR"}</b>
      <small>{where}</small>
    </span>
  );
  return (
    <div className="trend-row" role="note" aria-label={`The ${bullSides(trend)} sides push the market up`}>
      {badge(trend === 1, "BOTTOM & LEFT")}
      <span className="trend-flip">
        <span aria-hidden>⇄</span> corners flip
      </span>
      {badge(trend === -1, "TOP & RIGHT")}
    </div>
  );
}

function TrackSquare({
  index,
  style,
  landing,
  onClick,
  children,
  bigBoard,
  trend,
}: {
  index: number;
  style: CSSProperties;
  landing: boolean;
  onClick?: () => void;
  children: ReactNode;
  bigBoard?: boolean;
  trend?: Trend;
}) {
  const sq = TRACK[index];
  const side = sideOf(index);
  const entry = sq.kind === "stock" && sq.entry ? `sq-entry sq-entry-${side}` : "";
  // Bull & Bear: each square's move (and the stripe on its inner edge) shows which way it pushes.
  const move = sq.kind === "start" ? 0 : marketMove(index, trend);
  const bb = trend && move ? (move > 0 ? "bb-up" : "bb-down") : "";
  const cls = ["sq", `sq-${side}`, entry, bb, landing ? "sq-landing" : "", onClick ? "sq-pickable" : ""].join(" ");
  const moveText = trend ? <MovePill move={move} /> : moveLabel(move);
  const common = {
    "data-index": index,
    onClick,
    role: onClick ? "button" : undefined,
    tabIndex: onClick ? 0 : undefined,
    onKeyDown: onClick ? (e: React.KeyboardEvent) => (e.key === "Enter" || e.key === " ") && onClick() : undefined,
  };

  if (sq.kind === "start") {
    return (
      <div className={`${cls} sq-start`} style={style} {...common} aria-label={onClick ? "Start here" : undefined}>
        <div className="sq-title start-title">START</div>
        <div className="sq-small">{bigBoard ? "AVENUE FEE 5%" : "PAY $100 FEE"}</div>
        {bigBoard ? (
          <div className="start-arrows bb-start-arrows">
            <span>{arrowFor(index, "cw")}</span>
            <span>{INWARD[side as Side]}</span>
            <span>{arrowFor(index, "ccw")}</span>
          </div>
        ) : (
          <div className="start-arrows">
            <span>
              {arrowFor(index, "cw")} <small>ODD</small>
            </span>
            <span>
              <small>EVEN</small> {arrowFor(index, "ccw")}
            </span>
          </div>
        )}
        {children}
      </div>
    );
  }

  if (sq.kind === "corner") {
    return (
      <div className={`${cls} sq-corner ${gridPos(index)[0] === 0 ? "sq-corner-top" : ""}`} style={style} {...common}>
        <div className="corner-pay">PAY</div>
        {trend && <div className="sq-small strong corner-flip">⇄ FLIP BULL/BEAR</div>}
        <div className="sq-small">BROKER FEE $10 / SHARE</div>
        <div className="sq-move">
          <span className="sq-arrow">{arrowFor(index, sq.dir)}</span> {moveText}
        </div>
        {children}
      </div>
    );
  }

  // Company squares (buy or SELL ALL) share one grid, so each row lines up with the squares beside it:
  // label and name from the top, then the note and the move from the bottom.
  const stock = STOCKS[sq.stock];
  const sellAll = sq.kind === "sellAll";
  const note = sellAll ? `AT $${lowestPrice(sq.stock)}/SH` : sq.limitOne ? "LIMIT 1 SHARE" : null;
  return (
    <div
      className={`${cls} sq-co ${sellAll ? "sq-sellall" : ""}`}
      style={{ ...style, backgroundColor: stock.color, color: stock.ink }}
      {...common}
    >
      {sq.kind === "stock" && sq.entry && (
        <div className={`entry-arrow entry-arrow-${side}`} title="Shareholders' meeting entrance">
          <span>SHAREHOLDERS ENTER</span>
        </div>
      )}
      <div className={`sq-small sq-label ${sellAll ? "strong" : ""}`}>
        {sellAll ? "SELL ALL" : `$${sq.dividend} DIV`}
      </div>
      <div className="sq-title">{stock.short}</div>
      {note && <div className="sq-note">{note}</div>}
      <div className="sq-move">
        <span className="sq-arrow">{arrowFor(index, sq.dir)}</span> {moveText}
      </div>
      {children}
    </div>
  );
}

function Tokens({ players, currentId }: { players: Player[]; currentId: number }) {
  if (players.length === 0) return null;
  return (
    <div className={`tokens ${players.length > 3 ? "tokens-crowded" : ""}`}>
      {players.map((p) => (
        <div
          key={p.id}
          className={`token ${p.id === currentId ? "token-current" : ""}`}
          style={{ background: p.color }}
          title={p.name}
        >
          {p.name.slice(0, 1).toUpperCase()}
        </div>
      ))}
    </div>
  );
}

const LANE_BOX: Record<Side, { outer: [number, number]; inner: [number, number]; vertical: boolean }> = {
  // [row, col] of the lane's first cell, for the row nearest the track and the row nearest the center.
  // (Positions on the inner grid.)
  bottom: { outer: [12, 3], inner: [11, 3], vertical: false },
  top: { outer: [0, 3], inner: [1, 3], vertical: false },
  left: { outer: [3, 0], inner: [3, 1], vertical: true },
  right: { outer: [3, 12], inner: [3, 11], vertical: true },
};

function MeetingLane({
  lane,
  laneIndex,
  landed,
  tokens,
  bridged,
  smallerSplits,
}: {
  lane: Lane;
  laneIndex: number;
  landed: string | null;
  tokens: (key: string) => ReactNode;
  /** Big Board: an avenue bridges the middle of the meeting, so the label goes either side of it. */
  bridged?: boolean;
  /** Bull & Bear: every split is one level smaller. */
  smallerSplits?: boolean;
}) {
  const box = LANE_BOX[lane.side];
  const cell = (base: [number, number], offset: number, span = 1) =>
    box.vertical ? at(base[0] + offset, base[1], span, 1) : at(base[0], base[1] + offset, 1, span);
  const [a, b] = lane.entries.map((i) => {
    const sq = TRACK[i];
    return sq.kind === "stock" ? STOCKS[sq.stock].short : "";
  });
  const key = (c: string) => `l${laneIndex}:${c}`;
  const cls = (c: string, extra = "") =>
    `lane-cell ${box.vertical ? "lane-cell-v" : ""} ${extra} ${landed === key(c) ? "sq-landing" : ""}`;
  return (
    <>
      <div className={cls("end0")} style={cell(box.outer, 0)}>
        <span className="lane-text">1 FOR 1</span>
        {tokens(key("end0"))}
      </div>
      {bridged ? (
        <>
          <div
            className={`lane-label bb-lane-label ${box.vertical ? "lane-label-v" : ""}`}
            style={cell(box.outer, 1, 2)}
          >
            <span className="lane-sub">
              {a} <span aria-hidden>{box.vertical ? "↓" : "→"}</span>
            </span>
            <span className="lane-title">MEETING</span>
          </div>
          <div
            className={`lane-label bb-lane-label ${box.vertical ? "lane-label-v" : ""}`}
            style={cell(box.outer, 4, 2)}
          >
            <span className="lane-title">MEETING</span>
            <span className="lane-sub">
              <span aria-hidden>{box.vertical ? "↑" : "←"}</span> {b}
            </span>
          </div>
        </>
      ) : (
        <div className={`lane-label ${box.vertical ? "lane-label-v" : ""}`} style={cell(box.outer, 1, 5)}>
          <span className="lane-sub">
            {a} <span aria-hidden>{box.vertical ? "↓" : "→"}</span>
          </span>
          <span className="lane-title">SHAREHOLDERS&apos; MEETING</span>
          <span className="lane-sub">
            <span aria-hidden>{box.vertical ? "↑" : "←"}</span> {b}
          </span>
        </div>
      )}
      <div className={cls("end1")} style={cell(box.outer, 6)}>
        <span className="lane-text">1 FOR 1</span>
        {tokens(key("end1"))}
      </div>
      {lane.splits.map((n, k) => (
        <div key={k} className={cls(`in${k}`, "lane-split")} style={cell(box.inner, k)}>
          <span className="lane-text">{splitValue(n, smallerSplits)} FOR 1</span>
          {tokens(key(`in${k}`))}
        </div>
      ))}
    </>
  );
}

const CAREER_POS: Record<Career["corner"], [number, number]> = {
  tl: [0, 0],
  tr: [0, 10],
  bl: [10, 0],
  br: [10, 10],
};

function CareerCorner({
  career,
  salary,
  active,
  children,
}: {
  career: Career;
  salary: number;
  active: boolean;
  children: ReactNode;
}) {
  const [r, c] = CAREER_POS[career.corner];
  return (
    <div className={`career ${active ? "career-active" : ""}`} style={at(r, c, 3, 3)}>
      <div className="career-icon">{career.icon}</div>
      <div className="career-name">{career.name.toUpperCase()}</div>
      <div className="career-rule">
        {career.rolls[0]} OR {career.rolls[1]} PAYS
        <br />${salary} SALARY
      </div>
      <div className="career-tokens">{children}</div>
    </div>
  );
}

// ---- Big Board ----

/** The arrow pointing from each side's START into the board, along its avenue. */
const INWARD: Record<Side, string> = { bottom: "↑", top: "↓", left: "→", right: "←" };

/** Inner-grid [row, col] of avenue square `k` (0 = next to START) on each arm; the Exchange is [6, 6]. */
const avenueCell = (side: Side, k: number): [number, number] =>
  side === "top" ? [3 + k, 6] : side === "bottom" ? [9 - k, 6] : side === "left" ? [6, 3 + k] : [6, 9 - k];

/** The bridge from each START over its meeting to the first avenue square. */
const BRIDGE: Record<Side, [number, number, number, number]> = {
  top: [0, 6, 3, 1],
  bottom: [10, 6, 3, 1],
  left: [6, 0, 1, 3],
  right: [6, 10, 1, 3],
};

const SIDES: Side[] = ["top", "right", "bottom", "left"];

function Avenues({ tokens }: { tokens: (key: string) => ReactNode }) {
  return (
    <>
      {SIDES.map((side) => (
        <div
          key={`bridge-${side}`}
          className={`bb-bridge ${side === "top" || side === "bottom" ? "bb-bridge-v" : "bb-bridge-h"}`}
          style={at(...BRIDGE[side])}
          aria-hidden
        />
      ))}
      {SIDES.flatMap((side) =>
        AVENUES[side].map((sq, k) => {
          const stock = STOCKS[sq.stock];
          return (
            <div
              key={`${side}-${k}`}
              className={`sq bb-avenue bb-avenue-${side}`}
              style={{ ...at(...avenueCell(side, k)), backgroundColor: stock.color, color: stock.ink }}
            >
              <div className="bb-av-div">${sq.dividend} DIV</div>
              <div className="bb-av-name">{stock.short}</div>
              <div className="bb-av-move">
                <span className="bb-av-arrow">{INWARD[side]}</span> {moveLabel(sq.move)}
              </div>
              {tokens(`a-${side}-${k}`)}
            </div>
          );
        }),
      )}
      <div className="sq bb-exchange" style={at(6, 6)}>
        <div className="bb-x-title">EXCHANGE</div>
        <div className="bb-x-arrows" aria-hidden>
          ✣
        </div>
        <div className="bb-x-rule">5% OF WORTH TO HEAD IN</div>
        {tokens("x")}
      </div>
    </>
  );
}

/** The four boxes between the avenues: risers above the cross-avenue, fallers below (as on the tracker). */
const QUADRANTS: { key: string; at: [number, number, number, number]; stocks: StockId[] }[] = [
  { key: "tl", at: [3, 2, 3, 4], stocks: RISERS.slice(0, 2) },
  { key: "tr", at: [3, 7, 3, 4], stocks: RISERS.slice(2) },
  { key: "bl", at: [7, 2, 3, 4], stocks: FALLERS.slice(0, 2) },
  { key: "br", at: [7, 7, 3, 4], stocks: FALLERS.slice(2) },
];

/**
 * A stock's price on the Big Board: its name and price on a bar in its colour, filled as far as the
 * price is up its ladder (short = cheap, full = dear), with a green or red arrow when it just moved.
 */
function PriceBar({ id, market, delta }: { id: StockId; market: number; delta: number }) {
  const stock = STOCKS[id];
  const before = Math.max(MARKET_MIN, Math.min(MARKET_MAX, market - delta));
  const change = priceAt(id, market) - priceAt(id, before);
  return (
    <div
      className="bb-bar"
      style={{ "--c": stock.color, "--fill": `${pricePosition(id, market) * 100}%` } as CSSProperties}
      aria-label={`${stock.name} $${priceAt(id, market)}`}
    >
      <span className="bb-bar-name">{stock.short}</span>
      <span className="bb-bar-price">
        {change !== 0 && (
          <span className={`bb-bar-change ${change > 0 ? "up" : "down"}`}>{change > 0 ? "▲" : "▼"}</span>
        )}
        ${priceAt(id, market)}
      </span>
    </div>
  );
}
