import { describe, expect, it } from "vitest";
import { ELO_K, RANKED_BOTS, RANKED_TIERS, ratingStakes } from "./ranked";

describe("ranked", () => {
  it("splits the points evenly between equal ratings", () => {
    expect(ratingStakes(1200, 1200)).toEqual({ win: ELO_K / 2, lose: ELO_K / 2 });
  });

  it("pays more for beating a stronger player than it costs to lose to one", () => {
    expect(ratingStakes(1186, 1240)).toEqual({ win: 18, lose: 14 });
    expect(ratingStakes(1240, 1186)).toEqual({ win: 14, lose: 18 });
  });

  it("lists the bots strongest first, each in a group, with the Chairman alone at the top", () => {
    const ratings = RANKED_BOTS.map((b) => b.rating);
    expect(ratings).toEqual([...ratings].sort((a, b) => b - a));
    expect(new Set(RANKED_BOTS.map((b) => b.id)).size).toBe(10);
    for (const tier of RANKED_TIERS) expect(RANKED_BOTS.some((b) => b.tier === tier.id)).toBe(true);
    expect(RANKED_BOTS.filter((b) => b.tier === "boss").map((b) => b.id)).toEqual(["chairman"]);
    expect(RANKED_BOTS[0].id).toBe("chairman");
  });
});
