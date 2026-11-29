/**
 * One end of a Project card, redrawn from the printed cards (`reference/assets.pdf`): the background photo
 * for its colour, the cost and requirements across the top with the name, the text, and the two tags it
 * gives along the bottom. `ProjectRow` is the one-line version used in the player's list on phones.
 */

import { PROJECTS, type ProjectId } from "@/games/tiny-red-planet/lib/cards";
import { CreditIcon, CubeIcon, TagIcon } from "./Icons";

/** The parts of a card's text the printed cards set in bold. */
const BOLD =
  /(Place 1 (?:Water|Greenery|Heat) Cube|Gain 1 (?:Heat Cube|Credit|available Resource Token)|Gain 2 Credits|Reduce|return 1|Place|Relocate|gain 1 available|Resource Token|NOT|place 1 Water Cube|gain an additional Heat Cube|1 Credit|Greenery Cubes)/g;

function CardText({ text }: { text: string }) {
  const parts = text.split(BOLD);
  return <>{parts.map((part, i) => (i % 2 ? <b key={i}>{part}</b> : part))}</>;
}

/** Cost, tags needed and parameter needed, as printed across the top of the card. */
export function Requirements({ id, cost, size = 22 }: { id: ProjectId; cost?: number; size?: number }) {
  const p = PROJECTS[id];
  return (
    <span className="trp-reqs">
      <CreditIcon n={cost ?? p.cost} star={p.costStar && cost === undefined} size={size + 4} />
      {p.needs.map((t, i) => (
        <TagIcon key={i} tag={t} size={size} />
      ))}
      {p.heat !== undefined && (
        <span className="trp-req-param">
          <CubeIcon cube="heat" size={size} />
          <small>
            ×{p.heat}
            {p.heatStar ? "*" : ""}
          </small>
        </span>
      )}
      {p.water !== undefined && (
        <span className="trp-req-param">
          <CubeIcon cube="water" size={size} />
          <small>×{p.water}</small>
        </span>
      )}
    </span>
  );
}

export function ProjectCard({
  id,
  cost,
  used,
  className = "",
}: {
  id: ProjectId;
  /** The cost right now, if different from the printed one. */
  cost?: number;
  used?: boolean;
  className?: string;
}) {
  const p = PROJECTS[id];
  return (
    <article className={`trp-card trp-card-${p.color} ${used ? "trp-card-used" : ""} ${className}`}>
      <header className="trp-card-head">
        <Requirements id={id} />
        <h3 className="trp-card-name">{p.name}</h3>
      </header>
      <p className="trp-card-text">
        <CardText text={p.text} />
      </p>
      {cost !== undefined && cost !== p.cost && <p className="trp-card-now">Costs {cost} now</p>}
      <footer className="trp-card-tags" aria-label="Tags">
        <TagIcon tag={p.tags[0]} size={24} />
        <TagIcon tag={p.tags[1]} size={24} />
      </footer>
      {used && <span className="trp-card-stamp">Done</span>}
    </article>
  );
}

/** A one-line project: colour stripe, cost now, needs, name and whether it can be done. */
export function ProjectRow({
  id,
  cost,
  status,
  ready,
  onClick,
}: {
  id: ProjectId;
  cost: number;
  status: string;
  ready: boolean;
  onClick?: () => void;
}) {
  const p = PROJECTS[id];
  return (
    <button type="button" className={`trp-row trp-row-${p.color} ${ready ? "trp-row-ready" : ""}`} onClick={onClick}>
      <Requirements id={id} cost={cost} size={18} />
      <span className="trp-row-name">{p.name}</span>
      <span className="trp-row-status">{status}</span>
    </button>
  );
}
