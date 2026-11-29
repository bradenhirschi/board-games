/**
 * The Mars maps, copied from the printed map cards (`reference/assets.pdf`). Each map has 19 hexes in rows
 * of 3, 4, 5, 4 and 3 (north to south), numbered left to right, top to bottom:
 *
 *        0  1  2
 *      3  4  5  6
 *    7  8  9 10 11
 *     12 13 14 15
 *      16 17 18
 *
 * Hexes are pointy-topped. A hex is land or water (reserved for Water Cubes, light blue). Land hexes can be
 * Bonus Hexes (a tag a city there counts as having). Water hexes can show a Resource Token, gained by
 * whoever places a cube there.
 */

import type { Tag, TokenKind } from "./cards";

export const ROW_LENGTHS = [3, 4, 5, 4, 3] as const;
export const HEX_COUNT = 19;
/** The center row (Solar Power) and the southern row (Ice Cap Melting). */
export const CENTER_ROW = 2;
export const SOUTH_ROW = 4;

export type MapId = "tharsis" | "elysium";

export type HexSpec = { kind: "land"; bonus?: Tag } | { kind: "water"; token?: TokenKind };

export type MarsMap = { id: MapId; name: string; hexes: HexSpec[] };

const L: HexSpec = { kind: "land" };
const W: HexSpec = { kind: "water" };
const bonus = (tag: Tag): HexSpec => ({ kind: "land", bonus: tag });
const water = (token: TokenKind): HexSpec => ({ kind: "water", token });

export const MAPS: Record<MapId, MarsMap> = {
  tharsis: {
    id: "tharsis",
    name: "Tharsis",
    // prettier-ignore
    hexes: [
      bonus("production"), L, water("science"),
      L, L, L, L,
      bonus("nature"), water("nature"), water("nature"), L, bonus("nature"),
      L, L, water("nature"), W,
      bonus("production"), L, bonus("space"),
    ],
  },
  elysium: {
    id: "elysium",
    name: "Elysium",
    // prettier-ignore
    hexes: [
      water("science"), water("production"), L,
      bonus("space"), L, W, bonus("science"),
      L, water("nature"), bonus("nature"), water("nature"), L,
      L, L, L, L,
      bonus("production"), L, bonus("production"),
    ],
  },
};

export const MAP_IDS: MapId[] = ["tharsis", "elysium"];

/** Row and position in the row of each hex. */
export const HEX_ROWS: { row: number; col: number }[] = ROW_LENGTHS.flatMap((len, row) =>
  Array.from({ length: len }, (_, col) => ({ row, col })),
);

/** Centre of each hex in units of hex width (x) and row spacing (y), with hex 9 (the middle) at 0,0. */
export const HEX_CENTERS: { x: number; y: number }[] = HEX_ROWS.map(({ row, col }) => ({
  x: col - (ROW_LENGTHS[row] - 1) / 2,
  y: row - 2,
}));

/** The hexes next to each hex. */
export const NEIGHBORS: number[][] = HEX_CENTERS.map((a, i) =>
  HEX_CENTERS.flatMap((b, j) => {
    if (i === j) return [];
    const dy = Math.abs(a.y - b.y);
    const dx = Math.abs(a.x - b.x);
    return (dy === 0 && dx === 1) || (dy === 1 && dx === 0.5) ? [j] : [];
  }),
);

export function rowOf(hex: number): number {
  return HEX_ROWS[hex].row;
}
