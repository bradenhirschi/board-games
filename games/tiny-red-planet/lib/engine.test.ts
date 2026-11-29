import { describe, expect, it } from "vitest";
import { CARDS, PROJECTS, type ProjectId } from "./cards";
import {
  actor,
  available,
  checkProject,
  checkStandard,
  cityHexes,
  endReached,
  heatLevel,
  newGame,
  projectCost,
  projectsOf,
  reduce,
  scores,
  stepHexes,
  winner,
  TOTAL_CREDITS,
  type Action,
  type GameState,
} from "./engine";
import { MAPS, NEIGHBORS } from "./maps";

const fresh = (intense = false) => newGame(["Ann", "Bob"], { map: "tharsis", intense }, 7);

/** All credits in the game, wherever they are. */
const credits = (s: GameState) => s.supply.credits + s.onCards + s.players[0].credits + s.players[1].credits;

function run(s: GameState, ...actions: Action[]) {
  for (const a of actions) s = reduce(s, a);
  return s;
}

/** A game in its Action Phase with the given projects facing White (seat 0), cities placed. */
function withProjects(mine: ProjectId[], opts: { cities?: [number[], number[]] } = {}): GameState {
  const s = fresh();
  const cardOf = (id: ProjectId) => CARDS.findIndex((c) => c.a === id || c.b === id);
  s.table = mine.map((id) => ({ card: cardOf(id), a: CARDS[cardOf(id)].a === id ? 0 : 1 }));
  const [w, b] = opts.cities ?? [[4], [17]];
  for (const h of w) s.hexes[h].city = 0;
  for (const h of b) s.hexes[h].city = 1;
  s.phase = { t: "actions" };
  s.turn = 0;
  return s;
}

describe("maps", () => {
  it("have 19 hexes with 5 water, 5 bonus and 9 empty land", () => {
    for (const m of Object.values(MAPS)) {
      expect(m.hexes).toHaveLength(19);
      expect(m.hexes.filter((h) => h.kind === "water")).toHaveLength(5);
      expect(m.hexes.filter((h) => h.kind === "land" && h.bonus)).toHaveLength(5);
    }
  });
  it("knows which hexes touch", () => {
    expect(NEIGHBORS[9].sort((a, b) => a - b)).toEqual([4, 5, 8, 10, 13, 14]);
    expect(NEIGHBORS[0].sort((a, b) => a - b)).toEqual([1, 3, 4]);
    expect(NEIGHBORS[18].sort((a, b) => a - b)).toEqual([14, 15, 17]);
    expect(NEIGHBORS[7].sort((a, b) => a - b)).toEqual([3, 8, 12]);
  });
});

describe("setup and research", () => {
  it("deals cards one at a time: start player, other player, start player", () => {
    let s = fresh();
    expect(s.supply.credits).toBe(0);
    expect(actor(s)).toBe(0);
    s = reduce(s, { t: "orient", mine: "a" });
    expect(actor(s)).toBe(1);
    s = reduce(s, { t: "orient", mine: "b" });
    expect(actor(s)).toBe(0);
    s = reduce(s, { t: "orient", mine: "a" });
    expect(projectsOf(s, 0)).toHaveLength(3);
    expect(projectsOf(s, 1)).toHaveLength(3);
    expect(projectsOf(s, 0)[1]).toBe(CARDS[s.table[1].card].a);
    // Black places a city first, then White, not next to it.
    expect(s.phase).toEqual({ t: "firstCity", seat: 1 });
    expect(() => reduce(s, { t: "hex", hex: 9 })).toThrow(); // water
    s = reduce(s, { t: "hex", hex: 10 });
    expect(() => reduce(s, { t: "hex", hex: 10 })).toThrow();
    expect(() => reduce(s, { t: "hex", hex: 5 })).toThrow(); // next to Black
    expect(() => reduce(s, { t: "hex", hex: 2 })).toThrow(); // water
    s = reduce(s, { t: "hex", hex: 0 });
    expect(s.phase.t).toBe("actions");
    expect(actor(s)).toBe(0);
  });
});

describe("actions", () => {
  it("takes turns until both pass, then pays income, taxes and starts the next generation with Black", () => {
    // White's city at 3 touches no water; Black's at 13 touches water hex 14.
    let s = withProjects(["grass", "powerGrid", "lichen"], { cities: [[3], [13]] });
    s.hexes[14].cube = "water";
    s.supply.water--;
    s.supply.credits = 3;
    s.players[0].credits = 1;
    s.players[1].credits = 5;
    s.supply.credits = TOTAL_CREDITS - 6;
    s = run(s, { t: "pass" });
    expect(actor(s)).toBe(1);
    s = run(s, { t: "standard", id: "credit" });
    expect(s.players[1].credits).toBe(6);
    expect(actor(s)).toBe(1); // White passed, so Black keeps going
    s = run(s, { t: "pass" });
    expect(s.generation).toBe(2);
    expect(s.start).toBe(1);
    expect(actor(s)).toBe(1);
    expect(s.players[0].credits).toBe(2); // 1 + 1 city
    expect(s.players[1].credits).toBe(5); // 6 + 2 (city, water) taxed down to 5
    expect(credits(s)).toBe(TOTAL_CREDITS);
    expect(s.discard).toHaveLength(3);
  });

  it("puts one credit on the card and the rest in the supply; each project once a generation", () => {
    let s = withProjects(["grass", "powerGrid"]);
    s.players[0].heat = 3;
    s.players[0].credits = 5;
    s.supply.credits = 0;
    // Power Grid needs Production + Energy: Grass gives Energy and Production.
    const c = checkProject(s, 0, "powerGrid");
    expect(c).toMatchObject({ ok: true, cost: 5 });
    s = reduce(s, { t: "project", id: "powerGrid" });
    expect(s.players[0].credits).toBe(0 + 2); // paid 5, gained 2 for the two cities
    expect(s.onCards).toBe(1);
    expect(s.players[0].heat).toBe(4);
    expect(credits(s)).toBe(TOTAL_CREDITS);
    s.turn = 0;
    expect(checkProject(s, 0, "powerGrid")).toMatchObject({ ok: false, why: "Used this Generation" });
  });

  it("spends Resource Tokens for missing tags", () => {
    let s = withProjects(["grass", "lichen"]);
    // Grass needs Nature×3; the cards give none (Grass: Energy + Production, Lichen: Production×2).
    s.players[0].heat = 3;
    s.players[0].tokens = { nature: 2, production: 0, science: 0 };
    s.supply.tokens = { nature: 0, production: 1, science: 1 };
    expect(checkProject(s, 0, "grass")).toMatchObject({ ok: false, why: "Missing tags" });
    s.hexes[16].city = 0; // a city on a Production bonus hex doesn't help Nature
    s.hexes[4].city = null;
    s.hexes[7].city = 0; // Nature bonus hex
    expect(checkProject(s, 0, "grass")).toMatchObject({ ok: true, spend: { nature: 2 } });
    s = reduce(s, { t: "project", id: "grass" });
    expect(s.players[0].tokens.nature).toBe(0);
    expect(s.supply.tokens.nature).toBe(2);
    // Now place the greenery next to a city.
    const spots = stepHexes(s, s.pending[0]);
    expect(spots).toContain(12);
    expect(spots).not.toContain(1);
    s = reduce(s, { t: "hex", hex: 12 });
    expect(s.hexes[12].cube).toBe("greenery");
    expect(s.pending).toHaveLength(0);
    expect(actor(s)).toBe(1);
  });

  it("checks the Heat parameter across both players and Mars", () => {
    const s = withProjects(["lichen", "nuclearPower"]);
    s.players[0].tokens.nature = 1;
    expect(checkProject(s, 0, "lichen")).toMatchObject({ ok: false });
    s.players[1].heat = 1;
    s.hexes[1].cube = "heat";
    expect(heatLevel(s)).toBe(2);
    // Lichen: Nature×2 (Nuclear Power gives Nature, a token gives the other).
    expect(checkProject(s, 0, "lichen")).toMatchObject({ ok: true });
  });

  it("gives credits for each water cube next to a placed water cube, and the hex's token", () => {
    let s = withProjects(["subterraneanReservoir", "powerGrid", "nuclearPower"]);
    s.hexes[9].cube = "water";
    s.supply.water--;
    s.supply.credits = 3;
    s.players[0].credits = 2;
    s.supply.credits = TOTAL_CREDITS - 2 - s.players[1].credits;
    // Subterranean: Nature + Science (Power Grid gives both). Two Nature tags -> cost 3-1 = 2.
    expect(projectCost(s, 0, "subterraneanReservoir")).toBe(2);
    s = run(s, { t: "project", id: "subterraneanReservoir" }, { t: "hex", hex: 8 });
    expect(s.players[0].credits).toBe(0 + 1);
    expect(s.players[0].tokens.nature).toBe(1);
    expect(credits(s)).toBe(TOTAL_CREDITS);
  });

  it("Ice Cap Melting can put water on land in the southern row", () => {
    const s = withProjects(["iceCapMelting", "windmills"]);
    s.players[1].heat = 5;
    s.players[0].tokens = { nature: 0, production: 0, science: 0 };
    // Windmills gives Nature×2, so the Energy×2 is missing until Bushes (Energy×2) faces White.
    expect(checkProject(s, 0, "iceCapMelting")).toMatchObject({ ok: false, why: "Missing tags" });
    s.table.push({ card: CARDS.findIndex((c) => c.b === "bushes"), a: 1 }); // Bushes: Energy×2
    const t = reduce(s, { t: "project", id: "iceCapMelting" });
    expect(stepHexes(t, t.pending[0]).sort()).toEqual([16, 18]); // 17 holds Black's city
  });

  it("Ice Asteroid returns a neighbouring greenery", () => {
    let s = withProjects(["iceAsteroid", "trees"]); // Trees: Space×2
    s.hexes[10].cube = "greenery";
    s.supply.greenery--;
    s = run(s, { t: "project", id: "iceAsteroid" }, { t: "hex", hex: 9 });
    expect(s.pending[0]).toMatchObject({ t: "remove", among: [10] });
    s = reduce(s, { t: "hex", hex: 10 });
    expect(s.hexes[10].cube).toBeNull();
    expect(s.supply.greenery).toBe(7);
  });

  it("Research Outpost moves a city and gives a token away from cubes", () => {
    let s = withProjects(["researchOutpost", "lavaFlows"]); // Lava Flows: Science + Production
    s = reduce(s, { t: "project", id: "researchOutpost" });
    expect(s.pending[0].t).toBe("city");
    // Black's city is at 17; 12 is free and touches no city.
    s = reduce(s, { t: "hex", hex: 12 });
    expect(s.hexes[12].city).toBe(0);
    expect(s.pending[0].t).toBe("token");
    s = reduce(s, { t: "token", kind: "science" });
    expect(s.players[0].tokens.science).toBe(1);
  });

  it("a city can't be built next to another", () => {
    const s = withProjects([], { cities: [[9], []] });
    expect(cityHexes(s)).not.toContain(4);
    expect(cityHexes(s)).toContain(0);
    expect(cityHexes(s, 9)).toContain(4);
  });

  it("Standard Projects: one per generation, costs go to the supply", () => {
    let s = withProjects(["fusionPower", "researchOutpost", "asteroidMining"]);
    // Tags: Nature+Production, Energy+Space, Energy+Nature. Heat needs Energy + Science.
    s.players[0].tokens.science = 1;
    s.supply.tokens.science = 0;
    s.players[0].credits = 5;
    expect(checkStandard(s, 0, "heat")).toMatchObject({ ok: true, cost: 3, spend: { science: 1 } });
    s = reduce(s, { t: "standard", id: "heat" });
    expect(s.players[0].heat).toBe(1);
    expect(s.supply.credits).toBe(3);
    s.turn = 0;
    expect(checkStandard(s, 0, "credit")).toMatchObject({ ok: false, why: "One per Generation" });
  });

  it("Methane from Titan can buy a second Heat Cube", () => {
    let s = withProjects(["methaneFromTitan", "trees"]); // Trees: Space×2
    s.players[0].tokens.production = 1;
    s.supply.tokens.production = 0;
    s = reduce(s, { t: "project", id: "methaneFromTitan" });
    expect(s.pending[0]).toMatchObject({ t: "ask" });
    s = reduce(s, { t: "answer", yes: true });
    expect(s.players[0].heat).toBe(2);
    expect(s.players[0].credits).toBe(1);
    expect(credits(s)).toBe(TOTAL_CREDITS);
  });

  it("intense setup: the 4th greenery brings a heat cube, the 8th heat a water cube", () => {
    let s = fresh(true);
    expect(available(s, "heat")).toBe(11);
    expect(available(s, "water")).toBe(4);
    s = withProjectsFrom(s, ["insects"]);
    s.supply.greenery = 4; // three placed already
    s.players[0].heat = 6;
    s.players[0].tokens = { nature: 1, production: 0, science: 1 };
    s = run(s, { t: "project", id: "insects" }, { t: "hex", hex: 1 });
    expect(s.players[0].heat).toBe(7);
    expect(s.supply.attachedHeat).toBe(false);
  });

  it("ends after income when two cube types are gone, and scores", () => {
    let s = withProjects([], { cities: [[4], [17]] });
    s.supply.heat = 0;
    s.supply.greenery = 0;
    expect(endReached(s)).toBe(true);
    s.hexes[3].cube = "greenery"; // next to White's city only
    s.hexes[9].cube = "greenery"; // next to White's city only
    s.hexes[13].cube = "heat"; // next to Black's city
    s.hexes[15].cube = "water"; // next to no city
    s.players[1].heat = 4;
    const [w, b] = scores(s);
    expect(w).toMatchObject({ cities: 2, greenery: 2, water: 0, heat: 0, total: 4 });
    expect(b).toMatchObject({ cities: -1, heat: 4, total: 3 });
    expect(winner(s)).toBe(0);
    s = run(s, { t: "pass" }, { t: "pass" });
    expect(s.phase.t).toBe("gameOver");
  });
});

function withProjectsFrom(base: GameState, mine: ProjectId[]): GameState {
  const s = structuredClone(base);
  const cardOf = (id: ProjectId) => CARDS.findIndex((c) => c.a === id || c.b === id);
  s.table = mine.map((id) => ({ card: cardOf(id), a: CARDS[cardOf(id)].a === id ? 0 : 1 }));
  s.hexes[4].city = 0;
  s.hexes[17].city = 1;
  s.phase = { t: "actions" };
  s.turn = 0;
  return s;
}

describe("cards", () => {
  it("every card's projects exist and have two tags", () => {
    expect(CARDS).toHaveLength(14);
    const ids = CARDS.flatMap((c) => [c.a, c.b]);
    expect(new Set(ids).size).toBe(28);
    for (const id of ids) expect(PROJECTS[id].tags).toHaveLength(2);
  });

  it("random games keep the credits and cubes consistent", () => {
    for (let seed = 1; seed <= 40; seed++) {
      let s = newGame(["A", "B"], { map: seed % 2 ? "tharsis" : "elysium", intense: seed % 3 === 0 }, seed);
      let r = seed;
      const rand = (n: number) => {
        r = (r * 1103515245 + 12345) % 2147483648;
        return r % n;
      };
      for (let i = 0; i < 400 && s.phase.t !== "gameOver"; i++) {
        s = reduce(s, randomAction(s, rand));
        expect(credits(s)).toBe(TOTAL_CREDITS);
        const onMap = (c: string) => s.hexes.filter((h) => h.cube === c).length;
        expect(available(s, "greenery") + onMap("greenery")).toBe(7);
        expect(available(s, "water") + onMap("water")).toBe(4);
        expect(available(s, "heat") + onMap("heat") + s.players[0].heat + s.players[1].heat).toBe(11);
      }
      expect(s.phase.t).toBe("gameOver");
    }
  });
});

function randomAction(s: GameState, rand: (n: number) => number): Action {
  const seat = actor(s)!;
  if (s.phase.t === "research") return { t: "orient", mine: rand(2) ? "a" : "b" };
  if (s.phase.t === "firstCity") {
    const spots = cityHexes(s);
    return { t: "hex", hex: spots[rand(spots.length)] };
  }
  const step = s.pending[0];
  if (step) {
    if (step.t === "ask") return { t: "answer", yes: !!rand(2) };
    if (step.t === "token") {
      const kinds = (["nature", "production", "science"] as const).filter((k) => s.supply.tokens[k]);
      return { t: "token", kind: kinds[rand(kinds.length)] };
    }
    if (step.t === "city") {
      const mine = s.hexes.flatMap((h, i) => (h.city === seat ? [i] : []));
      if (mine.length < 2 && cityHexes(s).length) return { t: "hex", hex: cityHexes(s)[0] };
      const from = mine.find((c) => cityHexes(s, c).length)!;
      return { t: "hex", hex: cityHexes(s, from)[0], from };
    }
    const spots = stepHexes(s, step);
    return { t: "hex", hex: spots[rand(spots.length)] };
  }
  const options: Action[] = [];
  for (const id of projectsOf(s, seat)) if (checkProject(s, seat, id).ok) options.push({ t: "project", id });
  for (const id of ["credit", "city", "water", "greenery", "heat"] as const) {
    if (checkStandard(s, seat, id).ok) options.push({ t: "standard", id });
  }
  if (!options.length || rand(6) === 0) return { t: "pass" };
  return options[rand(options.length)];
}
