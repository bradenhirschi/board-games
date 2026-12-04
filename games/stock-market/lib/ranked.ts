/*
 * Ranked mode (in progress; the screen at /stock-market/ranked is a preview with sample data).
 * Ranked games are one on one, first to $1,000,000, everyone starting with $1,000. Players pick
 * their opponent: one of the computer players below, or a friend they invite with a room code.
 * Ratings use Elo. The bots' ratings are placeholders until each bot is built and they've played
 * each other enough to measure them.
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

/** Points won for a win and lost for a loss against an opponent rated `them`. */
export function ratingStakes(me: number, them: number): { win: number; lose: number } {
  const expected = 1 / (1 + 10 ** ((them - me) / 400));
  return { win: Math.round(ELO_K * (1 - expected)), lose: Math.round(ELO_K * expected) };
}

// Strongest first.
export const RANKED_BOTS: RankedBot[] = [
  {
    id: "chairman",
    tier: "boss",
    name: "The Chairman",
    short: "the Chairman",
    rating: 1450,
    quote: "I've already seen how this ends.",
    style: "Plays out hundreds of futures",
    habits: [
      "Plays every option out to the end, hundreds of times, before choosing",
      "Knows exactly how far ahead or behind you are, and how much risk that calls for",
      "The best we can build",
    ],
  },
  {
    id: "tess",
    tier: "hard",
    name: "Ticker Tess",
    short: "Tess",
    rating: 1400,
    quote: "Don't mind me. I'm just watching your numbers.",
    style: "Plays the odds, and plays you",
    habits: [
      "Works out every roll's odds, like Dr. Lund",
      "Takes big risks when you're close to winning",
      "Plays it safe when she's ahead",
    ],
  },
  {
    id: "vera",
    tier: "hard",
    name: "Dr. Vera Lund",
    short: "Dr. Lund",
    rating: 1350,
    quote: "Let me check the odds first.",
    style: "Works out every roll before she rolls",
    habits: [
      "Before each roll, checks where every total could land her",
      "Sells just enough to pay a broker fee she might land on",
      "Skips a meeting that would walk her onto a SELL ALL",
    ],
  },
  {
    id: "della",
    tier: "hard",
    name: "Della the Diver",
    short: "Della",
    rating: 1275,
    quote: "All in. Every single time.",
    style: "All in, but never caught short",
    habits: [
      "Spends all her cash on whatever she lands on",
      "Raises cash before a roll that could hit a broker fee",
      "Doesn't think much further ahead than that",
    ],
  },
  {
    id: "rose",
    tier: "medium",
    name: "Grandma Rose",
    short: "Rose",
    rating: 1200,
    quote: "Never touch the rainy-day fund, dear.",
    style: "Buys low, sells early, keeps a cushion",
    habits: [
      "Buys more when a stock is cheap",
      "Sells winners once they're well up the board",
      "Always keeps cash back for fees, even when it's not needed",
    ],
  },
  {
    id: "ned",
    tier: "medium",
    name: "Nervous Ned",
    short: "Ned",
    rating: 1150,
    quote: "SELL ALL is right there! Sell, sell!",
    style: "Panics whenever SELL ALL is near",
    habits: [
      "Sells everything in a stock if its SELL ALL is in reach",
      "Keeps a big pile of cash, just in case",
      "Rarely holds a stock long enough to see a meeting",
    ],
  },
  {
    id: "hank",
    tier: "medium",
    name: "Officer Hank",
    short: "Hank",
    rating: 1100,
    quote: "Buy and hold. By the book.",
    style: "Buys everything, never sells",
    habits: [
      "Buys as much as he can of whatever he lands on",
      "Never sells, not even to pay a fee",
      "Goes into every meeting he can",
    ],
  },
  {
    id: "gus",
    tier: "easy",
    name: "Prospector Gus",
    short: "Gus",
    rating: 1000,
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
    rating: 900,
    quote: "Ooh, I do like that colour.",
    style: "Buys what she likes the look of",
    habits: [
      "Picks stocks by how pretty the square is",
      "Goes into a meeting only when she remembers to",
      "Keeps most of her money in her purse",
    ],
  },
  {
    id: "pete",
    tier: "easy",
    name: "Paperboy Pete",
    short: "Pete",
    rating: 800,
    quote: "Meetings are boring!",
    style: "Never goes to a shareholders' meeting",
    habits: ["Buys whatever he lands on", "Walks straight past every shareholders' meeting", "Never sells"],
  },
];
