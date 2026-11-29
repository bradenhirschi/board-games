/**
 * The map card's Mars: the globe photo from the printed map (`reference/assets.pdf`) with the 19 hexes drawn
 * over it. Water hexes are tinted blue, Bonus Hexes get a thick ring in their tag's colour, and Resource
 * Token and tag symbols sit in the middle until something covers them. Cubes and cities are drawn on top.
 */

import type { GameState } from "@/games/tiny-red-planet/lib/engine";
import { HEX_CENTERS, MAPS } from "@/games/tiny-red-planet/lib/maps";
import { CityIcon, CubeIcon, TAG_RING, TagIcon } from "./Icons";

/** Hex width in viewBox units (the globe is 1000 across). */
const W = 197;
const R = W / Math.sqrt(3);
const ROW = 1.5 * R;

function hexPoints(r: number) {
  return Array.from({ length: 6 }, (_, k) => {
    const a = (Math.PI / 3) * k + Math.PI / 6;
    return `${(r * Math.cos(a)).toFixed(1)},${(r * Math.sin(a)).toFixed(1)}`;
  }).join(" ");
}
const OUTER = hexPoints(R);
const RING = hexPoints(R - 13);
const GLOW = hexPoints(R - 7);

export function MarsBoard({
  game,
  targets = [],
  marks = [],
  selected,
  onHex,
}: {
  game: GameState;
  /** Hexes the bot just changed (ringed in orange). */
  marks?: number[];
  /** Hexes the player may tap now (highlighted). */
  targets?: number[];
  /** A hex picked first (a city about to move). */
  selected?: number | null;
  onHex?: (hex: number) => void;
}) {
  const map = MAPS[game.settings.map];
  return (
    <svg className="trp-board" viewBox="-500 -500 1000 1000" role="group" aria-label={`Mars: ${map.name}`}>
      <defs>
        <clipPath id="trp-globe">
          <circle r="497" />
        </clipPath>
      </defs>
      <image
        href={`/tiny-red-planet/mars-${map.id}.webp`}
        x="-500"
        y="-500"
        width="1000"
        height="1000"
        preserveAspectRatio="xMidYMid slice"
        clipPath="url(#trp-globe)"
      />
      <text className="trp-board-compass" y="-452" textAnchor="middle">
        NORTH
      </text>
      <text className="trp-board-compass" y="478" textAnchor="middle">
        SOUTH
      </text>
      {map.hexes.map((spec, i) => {
        const { x, y } = HEX_CENTERS[i];
        const h = game.hexes[i];
        const target = targets.includes(i);
        const label =
          `Hex ${i + 1}: ${spec.kind === "water" ? "water" : "land"}` +
          (spec.kind === "land" && spec.bonus ? `, ${spec.bonus} bonus` : "") +
          (h.cube ? `, ${h.cube} cube` : "") +
          (h.city !== null ? `, ${game.players[h.city].name}'s city` : "");
        return (
          <g
            key={i}
            transform={`translate(${x * W} ${y * ROW})`}
            className={`trp-hex ${target ? "trp-hex-target" : ""} ${selected === i ? "trp-hex-selected" : ""}`}
            onClick={onHex ? () => onHex(i) : undefined}
            role={onHex ? "button" : undefined}
            aria-label={label}
            aria-disabled={onHex && !target ? true : undefined}
          >
            <polygon points={OUTER} className={spec.kind === "water" ? "trp-hex-water" : "trp-hex-land"} />
            {spec.kind === "land" && spec.bonus && (
              <polygon points={RING} fill="none" stroke={TAG_RING[spec.bonus]} strokeWidth="24" opacity=".92" />
            )}
            {!h.cube && h.city === null && (
              <>
                {spec.kind === "water" && spec.token && <Symbol>{<TagIcon tag={spec.token} size={70} />}</Symbol>}
                {spec.kind === "land" && spec.bonus && <Symbol>{<TagIcon tag={spec.bonus} size={70} />}</Symbol>}
              </>
            )}
            {h.cube && (
              <Symbol size={96}>
                <CubeIcon cube={h.cube} size={96} />
              </Symbol>
            )}
            {h.city !== null && (
              <Symbol size={104}>
                <CityIcon seat={h.city} size={104} />
              </Symbol>
            )}
            {targets.length > 0 && !target && selected !== i && <polygon points={OUTER} className="trp-hex-dim" />}
            {target && <polygon points={GLOW} className="trp-hex-glow" />}
            {marks.includes(i) && <polygon points={GLOW} className="trp-hex-mark" />}
          </g>
        );
      })}
    </svg>
  );
}

/** An icon (itself an <svg>) centred in a hex. */
function Symbol({ children, size = 70 }: { children: React.ReactNode; size?: number }) {
  return (
    <g transform={`translate(${-size / 2} ${-size / 2})`} style={{ pointerEvents: "none" }}>
      {children}
    </g>
  );
}
