import { Card, Suit, RankValue } from './types';

const SUITS: Suit[] = ['S', 'H', 'D', 'C'];
const RANKS: RankValue[] = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];

// Rank display mapping
const RANK_DISPLAY: Record<RankValue, string> = {
  2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9', 10: '10',
  11: 'J', 12: 'Q', 13: 'K', 14: 'A',
};

// Suit display mapping (using Unicode symbols)
const SUIT_DISPLAY: Record<Suit, string> = {
  'S': '♠', 'H': '♥', 'D': '♦', 'C': '♣',
};

/**
 * Convert card to display string (e.g., "A♠", "10♥")
 */
export function cardToString(card: Card): string {
  return `${RANK_DISPLAY[card.rank]}${SUIT_DISPLAY[card.suit]}`;
}

/**
 * Convert card to short code (e.g., "AS", "10H")
 */
export function cardToCode(card: Card): string {
  return `${RANK_DISPLAY[card.rank]}${card.suit}`;
}

/**
 * Parse short code to card
 */
export function codeToCard(code: string): Card {
  const suit = code.slice(-1) as Suit;
  const rankStr = code.slice(0, -1);
  let rank: RankValue;

  if (rankStr === 'A') rank = 14;
  else if (rankStr === 'K') rank = 13;
  else if (rankStr === 'Q') rank = 12;
  else if (rankStr === 'J') rank = 11;
  else rank = parseInt(rankStr, 10) as RankValue;

  return { rank, suit };
}

/**
 * Create a fresh 52-card deck
 */
export function createDeck(): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({ rank, suit });
    }
  }
  return deck;
}

/**
 * Seeded random number generator (Mulberry32)
 * Returns a function that generates random numbers between 0 and 1
 */
export function createSeededRNG(seed: number): () => number {
  return function() {
    let t = seed += 0x6D2B79F5;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

/**
 * Shuffle array in place using Fisher-Yates algorithm
 * @param array Array to shuffle
 * @param rng Random function (default: Math.random)
 */
export function shuffle<T>(array: T[], rng: () => number = Math.random): T[] {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
  return array;
}

/**
 * Create and shuffle a new deck
 * @param seed Optional seed for deterministic shuffling
 */
export function createShuffledDeck(seed?: number): Card[] {
  const deck = createDeck();
  const rng = seed !== undefined ? createSeededRNG(seed) : Math.random;
  return shuffle(deck, rng);
}

/**
 * Draw cards from deck (mutates deck)
 * @param deck The deck to draw from
 * @param count Number of cards to draw
 * @returns Array of drawn cards
 * @throws Error if not enough cards in deck
 */
export function drawCards(deck: Card[], count: number): Card[] {
  if (deck.length < count) {
    throw new Error(`Not enough cards in deck. Requested: ${count}, Available: ${deck.length}`);
  }
  return deck.splice(0, count);
}

/**
 * Compare two cards for sorting (by rank, then suit)
 */
export function compareCards(a: Card, b: Card): number {
  if (a.rank !== b.rank) {
    return b.rank - a.rank; // Higher rank first
  }
  return a.suit.localeCompare(b.suit);
}

/**
 * Sort cards by rank (descending) then suit
 */
export function sortCards(cards: Card[]): Card[] {
  return [...cards].sort(compareCards);
}

/**
 * Check if two cards are equal
 */
export function cardsEqual(a: Card, b: Card): boolean {
  return a.rank === b.rank && a.suit === b.suit;
}

/**
 * Check if a card is in an array
 */
export function cardInArray(card: Card, array: Card[]): boolean {
  return array.some(c => cardsEqual(c, card));
}
