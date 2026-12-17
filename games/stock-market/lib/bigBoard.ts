import { AVENUES, START_SQUARES, TRACK, sideOf, type AvenueSquare, type Dir, type Side } from "./board";
import type { Pos } from "./engine";

/*
 * The Big Board: the classic ring plus two crosstown avenues. Each avenue runs from a START over
 * that side's shareholders' meeting (it doesn't connect to it) to the Exchange in the middle, and
 * on to the opposite START. Players choose their way at START and at the Exchange; everywhere else
 * they keep going the way they're heading. Heading up an avenue from START, toward the Exchange, costs a
 * share of net worth.
 */

/** The Exchange fee, for stepping off START up an avenue toward the Exchange: this share of net worth. */
export const EXCHANGE_FEE_RATE = 0.05;

/** Where a token heads on an avenue: toward the Exchange ("in"), toward START ("out"), or out of the Exchange toward a side. */
export type Ave = "in" | "out" | Side;

/** A way a player can choose at a junction: around the ring, onto the avenue, or out of the Exchange toward a side. */
export type Way = Dir | "in" | Side;

export const SIDES: Side[] = ["top", "right", "bottom", "left"];

/** The START square on each side. */
export function startOf(side: Side): number {
  return START_SQUARES.find((i) => sideOf(i) === side)!;
}

export const isStart = (pos: Pos) => pos.kind === "track" && TRACK[pos.index].kind === "start";

export function avenueSquare(pos: Pos & { kind: "avenue" }): AvenueSquare {
  return AVENUES[pos.side][pos.k];
}

/** The Exchange fee for a player worth `worth`. */
export const exchangeFee = (worth: number) => Math.round(worth * EXCHANGE_FEE_RATE);

/**
 * One step along an avenue (or from a START onto one, or out of the Exchange). Null when the step
 * is on the ring or in a meeting, which the classic rules handle. `from`: the side a token came
 * into the Exchange from. `toll`: the step goes off START up the avenue, which owes the Exchange fee.
 */
export function avenueStep(pos: Pos, ave: Ave | undefined): { pos: Pos; ave: Ave; from?: Side; toll?: true } | null {
  if (pos.kind === "track" && ave === "in" && isStart(pos)) {
    return { pos: { kind: "avenue", side: sideOf(pos.index) as Side, k: 0 }, ave: "in", toll: true };
  }
  if (pos.kind === "avenue") {
    const last = AVENUES[pos.side].length - 1;
    if (ave === "in") {
      return pos.k < last
        ? { pos: { ...pos, k: pos.k + 1 }, ave: "in" }
        : { pos: { kind: "exchange" }, ave: "in", from: pos.side };
    }
    return pos.k > 0
      ? { pos: { ...pos, k: pos.k - 1 }, ave: "out" }
      : { pos: { kind: "track", index: startOf(pos.side) }, ave: "out" };
  }
  if (pos.kind === "exchange" && ave && ave !== "in" && ave !== "out") {
    return { pos: { kind: "avenue", side: ave, k: AVENUES[ave].length - 1 }, ave: "out" };
  }
  return null;
}

/**
 * The ways a player chooses between on this square (empty: no choice here). At the start of a
 * turn START offers all three ways and the Exchange all four; passing through, there's no turning
 * back the way you came.
 */
export function waysAt(pos: Pos, atTurnStart: boolean, dir: Dir, ave: Ave | undefined, from?: Side): Way[] {
  if (isStart(pos)) {
    if (atTurnStart || ave === "out") return atTurnStart ? ["cw", "ccw", "in"] : ["cw", "ccw"];
    return [dir, "in"];
  }
  if (pos.kind === "exchange") return SIDES.filter((s) => atTurnStart || s !== from);
  return [];
}

/** The heading after choosing `way`. */
export function chooseWay(way: Way, dir: Dir): { dir: Dir; ave: Ave | undefined } {
  if (way === "cw" || way === "ccw") return { dir: way, ave: undefined };
  return { dir, ave: way };
}

/**
 * Where choosing `way` takes a token with `steps` to go, walking past meeting entrances, up to the end
 * of the move or the next junction. `toll`: the walk heads up an avenue from START (and owes the Exchange fee).
 */
export function previewWay(
  pos: Pos,
  way: Way,
  dir: Dir,
  steps: number,
  from?: Side,
): { end: Pos; steps: number; junction: boolean; toll: boolean } {
  const { dir: d, ave: ave0 } = chooseWay(way, dir);
  let ave = ave0;
  let at = pos;
  let toll = false;
  for (let first = true; steps > 0; first = false) {
    if (!first && waysAt(at, false, d, ave, from).length) return { end: at, steps, junction: true, toll };
    const next = avenueStep(at, ave);
    if (next) {
      at = next.pos;
      ave = next.ave;
      if (next.from) from = next.from;
      if (next.toll) toll = true;
    } else if (at.kind === "track") {
      at = { kind: "track", index: (at.index + (d === "cw" ? 1 : -1) + TRACK.length) % TRACK.length };
    } else break;
    steps--;
  }
  return { end: at, steps, junction: false, toll };
}

/** The screen arrow for each side's direction out of the Exchange, and into the board from each START. */
export const SIDE_ARROW: Record<Side, string> = { top: "↑", right: "→", bottom: "↓", left: "←" };
export const INWARD_ARROW: Record<Side, string> = { top: "↓", right: "←", bottom: "↑", left: "→" };
