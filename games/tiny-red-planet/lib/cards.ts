/**
 * The 14 Project cards, copied from the printed cards (`reference/assets.pdf`).
 *
 * Each card has a project at each end. `a` is the end printed upside down at the top of the card (in the
 * PDF), `b` the one printed the right way up. In the Research Phase a player turns each card so one end
 * faces them and the other faces their opponent; a player can use only the projects facing them, and gets
 * the two tags printed on those ends.
 */

export const TAGS = ["energy", "production", "nature", "science", "space"] as const;
export type Tag = (typeof TAGS)[number];

/** Resource tokens stand in for a tag when spent. There are none for Energy or Space. */
export const TOKEN_KINDS = ["nature", "production", "science"] as const;
export type TokenKind = (typeof TOKEN_KINDS)[number];

/** The card's colour: the parameter it works on (grey cards do something else). */
export type ProjectColor = "heat" | "greenery" | "water" | "grey";

export type ProjectId =
  | "powerGrid"
  | "iceCapMelting"
  | "solarPower"
  | "artificialLake"
  | "lavaFlows"
  | "waterFromEuropa"
  | "fusionPower"
  | "iceAsteroid"
  | "ghgFactories"
  | "asteroidMining"
  | "geothermalPower"
  | "grass"
  | "windmills"
  | "researchOutpost"
  | "greatDam"
  | "lichen"
  | "nuclearPower"
  | "trees"
  | "comet"
  | "algae"
  | "aquiferPumping"
  | "moss"
  | "methaneFromTitan"
  | "bushes"
  | "asteroid"
  | "protectedValley"
  | "subterraneanReservoir"
  | "insects";

export type Project = {
  id: ProjectId;
  name: string;
  color: ProjectColor;
  /** The printed cost in Credits. */
  cost: number;
  /** The cost has a `*`: the card's effect can lower it (never below 1). */
  costStar?: boolean;
  /** Tags needed (not used up; a Resource Token can stand in for a missing one, and is used up). */
  needs: Tag[];
  /** Parameter cubes needed: Heat counts both players' Heat Cubes plus Heat Cubes on Mars; Water and
   * Greenery count cubes on Mars. */
  heat?: number;
  water?: number;
  /** The Heat requirement has a `*` (Insects lowers it). */
  heatStar?: boolean;
  /** The two tags printed on this end of the card, which its holder gets for the Generation. */
  tags: [Tag, Tag];
  /** The card's text, as printed. */
  text: string;
};

export const PROJECTS: Record<ProjectId, Project> = {
  powerGrid: {
    id: "powerGrid",
    name: "Power Grid",
    color: "heat",
    cost: 5,
    needs: ["production", "energy"],
    tags: ["science", "nature"],
    text: "Gain 1 Heat Cube. Gain 1 Credit for each city on Mars.",
  },
  iceCapMelting: {
    id: "iceCapMelting",
    name: "Ice Cap Melting",
    color: "water",
    cost: 3,
    needs: ["energy", "energy"],
    heat: 5,
    tags: ["production", "nature"],
    text: "Place 1 Water Cube. It must be placed in any unoccupied hex on the southern row.",
  },
  solarPower: {
    id: "solarPower",
    name: "Solar Power",
    color: "heat",
    cost: 3,
    costStar: true,
    needs: ["science", "production"],
    tags: ["nature", "energy"],
    text: "Reduce the cost by 1 Credit for each city on the center row. Gain 1 Heat Cube.",
  },
  artificialLake: {
    id: "artificialLake",
    name: "Artificial Lake",
    color: "water",
    cost: 2,
    needs: ["production", "production"],
    heat: 4,
    tags: ["nature", "nature"],
    text: "Place 1 Water Cube. It must be placed on a water hex adjacent to a city.",
  },
  lavaFlows: {
    id: "lavaFlows",
    name: "Lava Flows",
    color: "heat",
    cost: 2,
    needs: ["nature", "energy", "energy"],
    tags: ["science", "production"],
    text: "Place 1 Heat Cube in an unoccupied hex not reserved for water.",
  },
  waterFromEuropa: {
    id: "waterFromEuropa",
    name: "Water from Europa",
    color: "water",
    cost: 3,
    costStar: true,
    needs: ["energy", "space"],
    tags: ["production", "nature"],
    text: "Reduce the cost by 1 Credit for each additional Space Tag beyond one. Place 1 Water Cube.",
  },
  fusionPower: {
    id: "fusionPower",
    name: "Fusion Power",
    color: "heat",
    cost: 2,
    needs: ["science", "science"],
    tags: ["nature", "production"],
    text: "Gain 1 Heat Cube and gain 1 available Resource Token of your choice.",
  },
  iceAsteroid: {
    id: "iceAsteroid",
    name: "Ice Asteroid",
    color: "water",
    cost: 3,
    needs: ["space", "space"],
    tags: ["energy", "production"],
    text:
      "Place 1 Water Cube. If this cube is placed onto a hex adjacent to one or more Greenery Cubes, " +
      "return 1 of those Greenery Cubes to the supply.",
  },
  ghgFactories: {
    id: "ghgFactories",
    name: "GHG Factories",
    color: "heat",
    cost: 3,
    costStar: true,
    needs: ["production", "production"],
    tags: ["science", "energy"],
    text: "Reduce the cost by 1 Credit for each Production Tag you have beyond two (minimum cost of 1). Gain 1 Heat Cube.",
  },
  asteroidMining: {
    id: "asteroidMining",
    name: "Asteroid Mining",
    color: "grey",
    cost: 1,
    needs: ["space"],
    tags: ["energy", "nature"],
    text: "Gain 1 Credit for each Production and/or Space Tag you have on your Project Cards.",
  },
  geothermalPower: {
    id: "geothermalPower",
    name: "Geothermal Power",
    color: "heat",
    cost: 3,
    costStar: true,
    needs: ["nature", "production", "production"],
    tags: ["space", "science"],
    text: "Reduce the cost by 1 Credit for every two Heat Cubes you have (minimum cost of 1). Gain 1 Heat Cube.",
  },
  grass: {
    id: "grass",
    name: "Grass",
    color: "greenery",
    cost: 2,
    needs: ["nature", "nature", "nature"],
    heat: 3,
    tags: ["energy", "production"],
    text: "Place 1 Greenery Cube. It must be placed in a hex adjacent to a city.",
  },
  windmills: {
    id: "windmills",
    name: "Windmills",
    color: "heat",
    cost: 4,
    costStar: true,
    needs: ["energy", "energy"],
    tags: ["nature", "nature"],
    text:
      "Reduce the cost by 1 Credit for each unoccupied hex adjacent to one of your cities (minimum cost of 1). " +
      "Gain 1 Heat Cube.",
  },
  researchOutpost: {
    id: "researchOutpost",
    name: "Research Outpost",
    color: "grey",
    cost: 1,
    needs: ["production", "science"],
    tags: ["energy", "space"],
    text:
      "Place or Relocate one of your cities. If its new hex is not adjacent to any other hexes with cubes, " +
      "gain 1 available Resource Token of your choice.",
  },
  greatDam: {
    id: "greatDam",
    name: "Great Dam",
    color: "heat",
    cost: 3,
    costStar: true,
    needs: ["production", "nature"],
    water: 2,
    tags: ["science", "energy"],
    text: "Reduce the cost by 1 Credit for each Water Cube on Mars beyond two. Gain 1 Heat Cube.",
  },
  lichen: {
    id: "lichen",
    name: "Lichen",
    color: "greenery",
    cost: 2,
    needs: ["nature", "nature"],
    heat: 2,
    tags: ["production", "production"],
    text: "Place 1 Greenery Cube. It cannot be placed adjacent to a city.",
  },
  nuclearPower: {
    id: "nuclearPower",
    name: "Nuclear Power",
    color: "heat",
    cost: 3,
    costStar: true,
    needs: ["science", "production"],
    tags: ["space", "nature"],
    text: "Reduce the cost by 1 Credit for each Energy Tag you have (minimum cost of 1). Gain 1 Heat Cube.",
  },
  trees: {
    id: "trees",
    name: "Trees",
    color: "greenery",
    cost: 2,
    needs: ["nature", "science"],
    heat: 5,
    tags: ["space", "space"],
    text: "Place 1 Greenery Cube. It must be placed on a hex adjacent to two other Greenery Cubes.",
  },
  comet: {
    id: "comet",
    name: "Comet",
    color: "heat",
    cost: 3,
    needs: ["energy", "space"],
    tags: ["nature", "nature"],
    text: "Gain 1 Heat Cube. You may also place 1 Water Cube if you now have five or more Heat Cubes.",
  },
  algae: {
    id: "algae",
    name: "Algae",
    color: "greenery",
    cost: 2,
    needs: ["energy", "nature"],
    water: 2,
    tags: ["science", "science"],
    text: "Place 1 Greenery Cube. It must be placed on a hex adjacent to at least one Water Cube.",
  },
  aquiferPumping: {
    id: "aquiferPumping",
    name: "Aquifer Pumping",
    color: "water",
    cost: 4,
    needs: ["energy", "nature"],
    tags: ["space", "production"],
    text: "Place 1 Water Cube. Gain 2 Credits if this Water Cube was NOT placed on a hex adjacent to any other Water Cube.",
  },
  moss: {
    id: "moss",
    name: "Moss",
    color: "greenery",
    cost: 4,
    needs: ["nature", "nature"],
    water: 1,
    tags: ["production", "production"],
    text: "Place 1 Greenery Cube. Gain 1 Credit for each Water Cube adjacent to the placed Greenery Cube.",
  },
  methaneFromTitan: {
    id: "methaneFromTitan",
    name: "Methane from Titan",
    color: "heat",
    cost: 2,
    needs: ["production", "space"],
    tags: ["nature", "energy"],
    text: "Gain 1 Heat Cube. If you spend an additional 2 Credits and have an additional Space Tag, you may gain an additional Heat Cube.",
  },
  bushes: {
    id: "bushes",
    name: "Bushes",
    color: "greenery",
    cost: 5,
    costStar: true,
    needs: ["nature"],
    heat: 4,
    tags: ["energy", "energy"],
    text:
      "Reduce the cost by 1 Credit for every Greenery Cube in a hex adjacent to one of your cities " +
      "(minimum cost of 1). Place 1 Greenery Cube.",
  },
  asteroid: {
    id: "asteroid",
    name: "Asteroid",
    color: "heat",
    cost: 4,
    needs: ["energy", "space"],
    tags: ["production", "production"],
    text: "Gain 1 Heat Cube. You may return 1 Greenery Cube from any Mars hex to the supply.",
  },
  protectedValley: {
    id: "protectedValley",
    name: "Protected Valley",
    color: "greenery",
    cost: 4,
    needs: ["nature", "nature"],
    heat: 2,
    tags: ["energy", "energy"],
    text: "Place 1 Greenery Cube. It must be placed in a space reserved for a Water Cube.",
  },
  subterraneanReservoir: {
    id: "subterraneanReservoir",
    name: "Subterranean Reservoir",
    color: "water",
    cost: 3,
    costStar: true,
    needs: ["nature", "science"],
    tags: ["energy", "energy"],
    text:
      "Reduce the cost by 1 Credit for each additional Nature Tag you have beyond one (minimum cost of 1). " +
      "Place 1 Water Cube.",
  },
  insects: {
    id: "insects",
    name: "Insects",
    color: "greenery",
    cost: 2,
    needs: ["nature", "science"],
    heat: 6,
    heatStar: true,
    tags: ["production", "space"],
    text:
      "Reduce the Heat Parameter requirement by 2 for each additional Science Tag you have beyond one. " +
      "Place 1 Greenery Cube.",
  },
};

/** The 14 cards: [top end, bottom end], in the order they appear in `reference/assets.pdf`. */
export const CARDS: { a: ProjectId; b: ProjectId }[] = [
  { a: "powerGrid", b: "iceCapMelting" },
  { a: "solarPower", b: "artificialLake" },
  { a: "lavaFlows", b: "waterFromEuropa" },
  { a: "fusionPower", b: "iceAsteroid" },
  { a: "ghgFactories", b: "asteroidMining" },
  { a: "geothermalPower", b: "grass" },
  { a: "windmills", b: "researchOutpost" },
  { a: "greatDam", b: "lichen" },
  { a: "nuclearPower", b: "trees" },
  { a: "comet", b: "algae" },
  { a: "aquiferPumping", b: "moss" },
  { a: "methaneFromTitan", b: "bushes" },
  { a: "asteroid", b: "protectedValley" },
  { a: "subterraneanReservoir", b: "insects" },
];

/** The Standard Projects printed on every map card. Each player may do one per Generation. */
export type StandardId = "credit" | "city" | "water" | "greenery" | "heat";
export type Standard = { id: StandardId; name: string; cost: number; needs: Tag[] };
export const STANDARDS: Standard[] = [
  { id: "credit", name: "Gain 1 Credit", cost: 0, needs: [] },
  { id: "city", name: "Place or relocate a city", cost: 2, needs: ["production", "space"] },
  { id: "water", name: "Place 1 Water Cube", cost: 3, needs: ["science", "space"] },
  { id: "greenery", name: "Place 1 Greenery Cube", cost: 3, needs: ["production", "nature", "nature"] },
  { id: "heat", name: "Gain 1 Heat Cube", cost: 3, needs: ["energy", "science"] },
];
