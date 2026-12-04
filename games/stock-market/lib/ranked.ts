/*
 * Ranked mode: one-on-one games, first to $1,000,000, everyone starting with $1,000. Players pick
 * their opponent: one of the computer players below (played by `rankedBots.ts`), or a friend they
 * invite with a room code. Ratings use Elo.
 *
 * The bots' ratings are measured, not set: every pair played 150 games at the ranked settings
 * (taking turns to go first), and a Bradley-Terry fit of all the results, shifted so Paperboy Pete
 * is 800 and rounded to the nearest 10, gives each bot's rating. Each group is the next few bots by
 * rating. Re-measure them whenever a bot's play changes.
 */

export type RankedBotId = "pete" | "dottie" | "gus" | "hank" | "ned" | "rose" | "della" | "vera" | "tess" | "chairman";

/** The Chairman has a group of his own, above the hard bots. */
export type RankedTier = "boss" | "hard" | "medium" | "easy";

export const RANKED_TIERS: { id: RankedTier; label: string }[] = [
  { id: "boss", label: "Boardroom" },
  { id: "hard", label: "Hard" },
  { id: "medium", label: "Medium" },
  { id: "easy", label: "Easy" },
];

export interface RankedBot {
  id: RankedBotId;
  tier: RankedTier;
  name: string;
  /** How the record line refers to them ("against Dr. Lund"). */
  short: string;
  rating: number;
  quote: string;
  /** One line for the list. */
  style: string;
  /** "How they play", on their page. */
  habits: string[];
}

export const RANKED_TARGET = 1_000_000;

/** Rating a new player starts on. */
export const START_RATING = 1000;

/** How far one game moves a rating. */
export const ELO_K = 32;

/** Points won for a win and lost for a loss against an opponent rated `them`: at least 1 either way. */
export function ratingStakes(me: number, them: number): { win: number; lose: number } {
  const expected = 1 / (1 + 10 ** ((them - me) / 400));
  return { win: Math.max(1, Math.round(ELO_K * (1 - expected))), lose: Math.max(1, Math.round(ELO_K * expected)) };
}

// Strongest first.
export const RANKED_BOTS: RankedBot[] = [
  {
    id: "chairman",
    tier: "boss",
    name: "The Chairman",
    short: "the Chairman",
    rating: 1930,
    quote: "I've already seen how this ends.",
    style: "Thinks three rolls ahead",
    habits: [
      "Works out where the next three rolls could take him before every choice",
      "Buys only as much as is worth the risk, and picks the best START square",
      "Plays it safe, unless you're about to win",
    ],
  },
  {
    id: "tess",
    tier: "hard",
    name: "Ticker Tess",
    short: "Tess",
    rating: 1890,
    quote: "Don't mind me. I'm just watching your numbers.",
    style: "Thinks two rolls ahead",
    habits: [
      "Works out where the next two rolls could take her",
      "Buys only as much as is worth the risk",
      "Takes big risks when you're close to winning, and plays it safe otherwise",
    ],
  },
  {
    id: "vera",
    tier: "hard",
    name: "Dr. Vera Lund",
    short: "Dr. Lund",
    rating: 1760,
    quote: "Let me check the odds first.",
    style: "Works out every roll before she rolls",
    habits: [
      "Before each roll, works out where every total could land her",
      "Sells just enough to pay a broker fee she might land on",
      "Skips a meeting that would walk her onto a SELL ALL",
    ],
  },
  {
    id: "della",
    tier: "hard",
    name: "Della the Diver",
    short: "Della",
    rating: 1670,
    quote: "All in. Every single time.",
    style: "All in, but never caught short",
    habits: [
      "Spends all her cash on whatever she lands on",
      "Goes into every shareholders' meeting",
      "Sells just enough before a roll that could cost her a fee, and thinks no further ahead",
    ],
  },
  {
    id: "rose",
    tier: "medium",
    name: "Grandma Rose",
    short: "Rose",
    rating: 1520,
    quote: "Never touch the rainy-day fund, dear.",
    style: "Buys low, sells early, keeps a cushion",
    habits: [
      "Buys more when a stock is cheap",
      "Sells winners once they're well up the board",
      "Always keeps cash back for fees, even when it's not needed",
    ],
  },
  {
    id: "hank",
    tier: "medium",
    name: "Officer Hank",
    short: "Hank",
    rating: 1360,
    quote: "Buy and hold. By the book.",
    style: "Buys everything, sells nothing",
    habits: [
      "Buys as much as he can of whatever he lands on",
      "Never sells unless a fee makes him",
      "Goes into every meeting he can",
    ],
  },
  {
    id: "gus",
    tier: "medium",
    name: "Prospector Gus",
    short: "Gus",
    rating: 1340,
    quote: "Hold out for the big strike.",
    style: "Sells only at the very top",
    habits: [
      "Buys on a hunch, at almost any price",
      "Won't sell until a stock is nearly at the top of the board",
      "Skips half his meetings",
    ],
  },
  {
    id: "dottie",
    tier: "easy",
    name: "Aunt Dottie",
    short: "Dottie",
    rating: 1260,
    quote: "Ooh, I do like that colour.",
    style: "Buys what she likes the look of",
    habits: [
      "Only buys Alcoa, Maytag and Woolworth: she likes the colours",
      "Goes into a meeting only when she remembers to",
      "Keeps most of her money in her purse",
    ],
  },
  {
    id: "ned",
    tier: "easy",
    name: "Nervous Ned",
    short: "Ned",
    rating: 1160,
    quote: "SELL ALL is right there! Sell, sell!",
    style: "Panics whenever SELL ALL is near",
    habits: [
      "Sells everything in a stock if this roll could land him on its SELL ALL",
      "Keeps a big pile of cash, just in case",
      "Sells once a stock is well up the board",
    ],
  },
  {
    id: "pete",
    tier: "easy",
    name: "Paperboy Pete",
    short: "Pete",
    rating: 800,
    quote: "Meetings are boring!",
    style: "Skips most shareholders' meetings",
    habits: [
      "Buys whatever he lands on",
      "Walks past most shareholders' meetings",
      "Never sells unless a fee makes him",
    ],
  },
];
