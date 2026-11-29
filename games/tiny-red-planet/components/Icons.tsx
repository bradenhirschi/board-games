/**
 * The printed cards' symbols, redrawn as SVG: the five tags (round), the three cubes (square), Credits (a
 * gold diamond), Resource Tokens and cities. Colours follow `reference/assets.pdf`.
 */

import type { Tag } from "@/games/tiny-red-planet/lib/cards";
import type { Cube } from "@/games/tiny-red-planet/lib/engine";

export const TAG_LABEL: Record<Tag, string> = {
  energy: "Energy",
  production: "Production",
  nature: "Nature",
  science: "Science",
  space: "Space",
};

/** Ring colour of a Bonus Hex for each tag (as on the map cards). */
export const TAG_RING: Record<Tag, string> = {
  energy: "#7d2b93",
  production: "#f08a1c",
  nature: "#2f9a3c",
  science: "#f4f1ea",
  space: "#7a7a7a",
};

const TAG_BG: Record<Tag, string> = {
  energy: "#7d2b93",
  production: "#f08a1c",
  nature: "#1d6a2b",
  science: "#f4f1ea",
  space: "#3b3b3e",
};

function TagGlyph({ tag }: { tag: Tag }) {
  switch (tag) {
    case "energy":
      return (
        <path d="M13.2 3.5 6.8 13.4h4.4l-1.4 7.1 6.6-10.2h-4.5z" fill="#ffe14a" stroke="#4a1458" strokeWidth=".6" />
      );
    case "production":
      return (
        <g>
          <path d="M4.5 18.5V11l4 2.4V11l4 2.4V11l4 2.4V6.5h3v12z" fill="#3b2412" />
          <rect x="7.5" y="15.4" width="1.6" height="1.6" fill="#f08a1c" />
          <rect x="10.8" y="15.4" width="1.6" height="1.6" fill="#f08a1c" />
          <rect x="14.1" y="15.4" width="1.6" height="1.6" fill="#f08a1c" />
        </g>
      );
    case "nature":
      return (
        <g fill="#8fe05a" stroke="#0f4019" strokeWidth=".5">
          <path d="M12 19.5C11 14 11.4 9 12 4.5 12.6 9 13 14 12 19.5z" />
          <path d="M11.4 19.5C8.6 16.5 6.4 12.8 5.2 8.4 8.3 11 10.5 14.5 11.4 19.5z" />
          <path d="M12.6 19.5C15.4 16.5 17.6 12.8 18.8 8.4 15.7 11 13.5 14.5 12.6 19.5z" />
        </g>
      );
    case "science":
      return (
        <g>
          <path
            d="M12 4.2a5.4 5.4 0 0 0-3.3 9.7c.7.6 1 1.3 1 2.1v.9h4.6V16c0-.8.3-1.5 1-2.1A5.4 5.4 0 0 0 12 4.2z"
            fill="#ffd84a"
            stroke="#6b5200"
            strokeWidth=".7"
          />
          <rect x="9.8" y="17.4" width="4.4" height="1.4" rx=".5" fill="#6b6b6b" />
          <rect x="10.3" y="19.1" width="3.4" height="1.2" rx=".5" fill="#6b6b6b" />
        </g>
      );
    case "space":
      return (
        <g>
          <path d="M8.2 16.5 6 20.5l3.4-1.6z" fill="#ffd23a" />
          <path
            d="M18.6 4.2c-3.6.3-6.8 2.5-9 5.8l-2 3.2 3.2 3.2 3.2-2c3.3-2.2 5.5-5.4 5.8-9z"
            fill="#f2f2f2"
            stroke="#c4202a"
            strokeWidth=".9"
          />
          <circle cx="14.5" cy="9.5" r="1.5" fill="#c4202a" />
          <path d="M8.4 11.4 5.2 11.6 4.6 14l3-.3zM12.6 15.6l-.2 3.2-2.4.6.3-3z" fill="#c4202a" />
        </g>
      );
  }
}

/** A round tag symbol. */
export function TagIcon({ tag, size = 22, title }: { tag: Tag; size?: number; title?: string }) {
  return (
    <svg
      className="trp-icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      role="img"
      aria-label={title ?? TAG_LABEL[tag]}
    >
      <circle cx="12" cy="12" r="11.2" fill={TAG_BG[tag]} stroke="#1b1b1b" strokeWidth="1" />
      <TagGlyph tag={tag} />
    </svg>
  );
}

/** A Resource Token: the tag symbol with a darker rim (a token you hold or can gain). */
export function TokenIcon({ tag, size = 22 }: { tag: Tag; size?: number }) {
  return (
    <svg
      className="trp-icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      role="img"
      aria-label={`${TAG_LABEL[tag]} token`}
    >
      <circle cx="12" cy="12" r="11.4" fill="#111" />
      <circle cx="12" cy="12" r="9.6" fill={TAG_BG[tag]} />
      <g transform="translate(2.2 2.2) scale(.82)">
        <TagGlyph tag={tag} />
      </g>
    </svg>
  );
}

const CUBE_BG: Record<Cube, string> = { heat: "#e3262b", water: "#2d7fd6", greenery: "#2f8a35" };
export const CUBE_LABEL: Record<Cube, string> = { heat: "Heat", water: "Water", greenery: "Greenery" };

function CubeGlyph({ cube }: { cube: Cube }) {
  if (cube === "heat")
    return (
      <g fill="#fff" stroke="#7a0d10" strokeWidth=".6">
        <path d="M10.4 4.2a1.6 1.6 0 0 1 3.2 0v9.4a3.4 3.4 0 1 1-3.2 0z" />
        <circle cx="12" cy="16.6" r="1.6" fill="#e3262b" stroke="none" />
        <path d="M12 8v8" stroke="#e3262b" strokeWidth="1.2" />
        <path d="M14.6 6.5h2M14.6 8.5h1.4M14.6 10.5h2" strokeWidth=".9" />
      </g>
    );
  if (cube === "water")
    return (
      <g fill="#bfe5ff" stroke="#0d3f73" strokeWidth=".6">
        <path d="M9 4.5c1.8 2.7 3.4 4.8 3.4 6.9a3.4 3.4 0 0 1-6.8 0c0-2.1 1.6-4.2 3.4-6.9z" />
        <path d="M15.8 9c1.4 2 2.6 3.6 2.6 5.2a2.6 2.6 0 0 1-5.2 0c0-1.6 1.2-3.2 2.6-5.2z" />
        <path d="M11 13.5c1.1 1.6 2 2.8 2 4a2 2 0 0 1-4 0c0-1.2.9-2.4 2-4z" />
      </g>
    );
  return (
    <g fill="#0f3d14" stroke="#9ce07a" strokeWidth=".4">
      <path d="M7.5 5 3.5 13h2.3l-2.3 4h8z" />
      <path d="M16.5 5l-4 8h2.3l-2.3 4h8z" />
      <path d="M12 7.5 8.8 13.6h1.8l-1.8 3.4h6.4l-1.8-3.4h1.8z" />
      <rect x="2.5" y="17" width="19" height="2.2" fill="#0f3d14" stroke="none" />
    </g>
  );
}

/** A square cube symbol (Heat, Water, Greenery). */
export function CubeIcon({ cube, size = 22, title }: { cube: Cube; size?: number; title?: string }) {
  return (
    <svg
      className="trp-icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      role="img"
      aria-label={title ?? `${CUBE_LABEL[cube]} Cube`}
    >
      <rect x=".8" y=".8" width="22.4" height="22.4" rx="2" fill={CUBE_BG[cube]} stroke="#1b1b1b" strokeWidth="1" />
      <CubeGlyph cube={cube} />
    </svg>
  );
}

/** A gold Credit diamond showing an amount (or nothing). */
export function CreditIcon({ n, size = 24, star }: { n?: number | string; size?: number; star?: boolean }) {
  return (
    <svg
      className="trp-icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      role="img"
      aria-label={n === undefined ? "Credit" : `${n} Credits`}
    >
      <rect
        x="4.3"
        y="4.3"
        width="15.4"
        height="15.4"
        rx="2.4"
        transform="rotate(45 12 12)"
        fill="#c99a2e"
        stroke="#5a3d06"
        strokeWidth="1"
      />
      <rect
        x="6.4"
        y="6.4"
        width="11.2"
        height="11.2"
        rx="1.6"
        transform="rotate(45 12 12)"
        fill="none"
        stroke="#f3d27a"
        strokeWidth=".8"
      />
      {n !== undefined && (
        <text
          x="12"
          y="16.2"
          textAnchor="middle"
          className="trp-icon-num"
          fill="#fff8e0"
          stroke="#5a3d06"
          strokeWidth=".6"
          paintOrder="stroke"
        >
          {n}
          {star ? "*" : ""}
        </text>
      )}
    </svg>
  );
}

/** A player's city token: a disc in their colour with a skyline. */
export function CityIcon({ seat, size = 22 }: { seat: number; size?: number }) {
  const fill = seat === 0 ? "#f6f3ec" : "#1c1c1f";
  const ink = seat === 0 ? "#1c1c1f" : "#f6f3ec";
  return (
    <svg
      className="trp-icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      role="img"
      aria-label={seat === 0 ? "White city" : "Black city"}
    >
      <circle cx="12" cy="12" r="11" fill={fill} stroke={ink} strokeWidth="1.2" />
      <path d="M6 17.5V11h2.4V8h2.2v9.5h.8V6h2.4v11.5h.8v-6h3.4v6z" fill={ink} />
      <path d="M5 17.6h14" stroke={ink} strokeWidth="1" />
    </svg>
  );
}
