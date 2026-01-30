import { Card, HandCategory, HandEvaluation, HAND_POINTS } from './types';
import { sortCards } from './deck';

/**
 * Count occurrences of each rank in hand
 */
function getRankCounts(cards: Card[]): Map<number, number> {
  const counts = new Map<number, number>();
  for (const card of cards) {
    counts.set(card.rank, (counts.get(card.rank) || 0) + 1);
  }
  return counts;
}

/**
 * Check if all cards are the same suit
 */
function isFlush(cards: Card[]): boolean {
  const suit = cards[0].suit;
  return cards.every(c => c.suit === suit);
}

/**
 * Check if cards form a straight and return the high card rank
 * Returns the high rank if straight, null otherwise
 * Handles A-2-3-4-5 (wheel) where A counts as 1
 */
function getStraightHighRank(cards: Card[]): number | null {
  const ranks = cards.map(c => c.rank).sort((a, b) => b - a);

  // Check normal straight (5 consecutive ranks)
  let isNormalStraight = true;
  for (let i = 0; i < 4; i++) {
    if (ranks[i] - ranks[i + 1] !== 1) {
      isNormalStraight = false;
      break;
    }
  }
  if (isNormalStraight) {
    return ranks[0]; // High card of the straight
  }

  // Check wheel (A-2-3-4-5)
  // Ranks would be [14, 5, 4, 3, 2]
  const wheel = [14, 5, 4, 3, 2];
  if (ranks.length === 5 && ranks.every((r, i) => r === wheel[i])) {
    return 5; // In a wheel, 5 is the high card (A plays low)
  }

  return null;
}

/**
 * Get groups of ranks by count
 * Returns array of [rank, count] sorted by count desc, then rank desc
 */
function getRankGroups(cards: Card[]): [number, number][] {
  const counts = getRankCounts(cards);
  const groups: [number, number][] = Array.from(counts.entries());
  // Sort by count descending, then by rank descending
  groups.sort((a, b) => {
    if (a[1] !== b[1]) return b[1] - a[1];
    return b[0] - a[0];
  });
  return groups;
}

/**
 * Evaluate a poker hand (1-5 cards)
 *
 * Valid hands by card count:
 * 1 card: High Card
 * 2 cards: High Card, One Pair
 * 3 cards: High Card, One Pair, Three of a Kind
 * 4 cards: High Card, One Pair, Two Pair, Three of a Kind, Four of a Kind
 * 5 cards: All hand types
 *
 * @param cards 1-5 cards
 * @returns HandEvaluation with category and tiebreakers
 */
export function evaluateHand(cards: Card[]): HandEvaluation {
  if (cards.length < 1 || cards.length > 5) {
    throw new Error(`Hand must have 1-5 cards, got ${cards.length}`);
  }

  const sorted = sortCards(cards);
  const groups = getRankGroups(sorted);

  // 5-card specific hands
  if (cards.length === 5) {
    const flush = isFlush(sorted);
    const straightHigh = getStraightHighRank(sorted);

    // Straight Flush (including Royal Flush)
    if (flush && straightHigh !== null) {
      return {
        category: HandCategory.STRAIGHT_FLUSH,
        tiebreakers: [straightHigh],
        cards: sorted,
      };
    }

    // Full House
    if (groups[0][1] === 3 && groups[1][1] === 2) {
      return {
        category: HandCategory.FULL_HOUSE,
        tiebreakers: [groups[0][0], groups[1][0]], // trips rank, pair rank
        cards: sorted,
      };
    }

    // Flush
    if (flush) {
      return {
        category: HandCategory.FLUSH,
        tiebreakers: sorted.map(c => c.rank),
        cards: sorted,
      };
    }

    // Straight
    if (straightHigh !== null) {
      return {
        category: HandCategory.STRAIGHT,
        tiebreakers: [straightHigh],
        cards: sorted,
      };
    }
  }

  // Four of a Kind (4-5 cards)
  if (cards.length >= 4 && groups[0][1] === 4) {
    const kickers = groups.slice(1).map(g => g[0]);
    return {
      category: HandCategory.FOUR_OF_A_KIND,
      tiebreakers: [groups[0][0], ...kickers],
      cards: sorted,
    };
  }

  // Three of a Kind (3-5 cards)
  if (cards.length >= 3 && groups[0][1] === 3) {
    const kickers = groups.slice(1).map(g => g[0]);
    return {
      category: HandCategory.THREE_OF_A_KIND,
      tiebreakers: [groups[0][0], ...kickers],
      cards: sorted,
    };
  }

  // Two Pair (4-5 cards)
  if (cards.length >= 4 && groups[0][1] === 2 && groups[1][1] === 2) {
    const highPair = Math.max(groups[0][0], groups[1][0]);
    const lowPair = Math.min(groups[0][0], groups[1][0]);
    const kickers = groups.slice(2).map(g => g[0]);
    return {
      category: HandCategory.TWO_PAIR,
      tiebreakers: [highPair, lowPair, ...kickers],
      cards: sorted,
    };
  }

  // One Pair (2-5 cards)
  if (cards.length >= 2 && groups[0][1] === 2) {
    const kickers = groups.slice(1).map(g => g[0]);
    return {
      category: HandCategory.ONE_PAIR,
      tiebreakers: [groups[0][0], ...kickers],
      cards: sorted,
    };
  }

  // High Card (any count)
  return {
    category: HandCategory.HIGH_CARD,
    tiebreakers: sorted.map(c => c.rank),
    cards: sorted,
  };
}

/**
 * Compare two hand evaluations
 * @returns positive if hand1 wins, negative if hand2 wins, 0 if tie
 */
export function compareHands(hand1: HandEvaluation, hand2: HandEvaluation): number {
  // Compare categories first
  if (hand1.category !== hand2.category) {
    return hand1.category - hand2.category;
  }

  // Same category, compare tiebreakers
  for (let i = 0; i < hand1.tiebreakers.length; i++) {
    if (hand1.tiebreakers[i] !== hand2.tiebreakers[i]) {
      return hand1.tiebreakers[i] - hand2.tiebreakers[i];
    }
  }

  // Completely tied
  return 0;
}

/**
 * Calculate the sum of card face values
 * A=14, K=13, Q=12, J=11, 10-2 = face value
 */
export function sumCardValues(cards: Card[]): number {
  return cards.reduce((sum, card) => sum + card.rank, 0);
}

/**
 * Calculate total points for a hand
 * Points = base hand type points + sum of card face values
 */
export function calculateHandPoints(hand: HandEvaluation): number {
  const basePoints = HAND_POINTS[hand.category];
  const cardSum = sumCardValues(hand.cards);
  return basePoints + cardSum;
}

/**
 * Determine points awarded after comparing two hands
 * Returns [player1Points, player2Points]
 *
 * Rules:
 * - Both players get points every round
 * - Points = base hand type points + sum of card face values
 * - Winner is determined at end of game by total points
 */
export function calculatePoints(hand1: HandEvaluation, hand2: HandEvaluation): [number, number] {
  const points1 = calculateHandPoints(hand1);
  const points2 = calculateHandPoints(hand2);
  return [points1, points2];
}
