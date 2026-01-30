import { describe, it, expect } from 'vitest';
import { evaluateHand, compareHands, calculatePoints, sumCardValues, calculateHandPoints } from '../evaluator';
import { codeToCard } from '../deck';
import { HandCategory } from '../types';

// Helper to create hand from codes
function hand(codes: string[]) {
  return codes.map(codeToCard);
}

describe('evaluateHand', () => {
  it('should identify Royal Flush', () => {
    const cards = hand(['AS', 'KS', 'QS', 'JS', '10S']);
    const result = evaluateHand(cards);
    expect(result.category).toBe(HandCategory.STRAIGHT_FLUSH);
    expect(result.tiebreakers).toEqual([14]);
  });

  it('should identify Straight Flush', () => {
    const cards = hand(['9H', '8H', '7H', '6H', '5H']);
    const result = evaluateHand(cards);
    expect(result.category).toBe(HandCategory.STRAIGHT_FLUSH);
    expect(result.tiebreakers).toEqual([9]);
  });

  it('should identify Wheel Straight Flush (A-2-3-4-5)', () => {
    const cards = hand(['AD', '2D', '3D', '4D', '5D']);
    const result = evaluateHand(cards);
    expect(result.category).toBe(HandCategory.STRAIGHT_FLUSH);
    expect(result.tiebreakers).toEqual([5]); // 5 is high in wheel
  });

  it('should identify Four of a Kind', () => {
    const cards = hand(['KS', 'KH', 'KD', 'KC', '3S']);
    const result = evaluateHand(cards);
    expect(result.category).toBe(HandCategory.FOUR_OF_A_KIND);
    expect(result.tiebreakers).toEqual([13, 3]); // quad rank, kicker
  });

  it('should identify Full House', () => {
    const cards = hand(['QS', 'QH', 'QD', '7C', '7S']);
    const result = evaluateHand(cards);
    expect(result.category).toBe(HandCategory.FULL_HOUSE);
    expect(result.tiebreakers).toEqual([12, 7]); // trips, pair
  });

  it('should identify Flush', () => {
    const cards = hand(['AC', 'JC', '8C', '5C', '2C']);
    const result = evaluateHand(cards);
    expect(result.category).toBe(HandCategory.FLUSH);
    expect(result.tiebreakers).toEqual([14, 11, 8, 5, 2]);
  });

  it('should identify Straight', () => {
    const cards = hand(['9S', '8H', '7D', '6C', '5S']);
    const result = evaluateHand(cards);
    expect(result.category).toBe(HandCategory.STRAIGHT);
    expect(result.tiebreakers).toEqual([9]);
  });

  it('should identify Wheel Straight (A-2-3-4-5)', () => {
    const cards = hand(['AS', '2H', '3D', '4C', '5S']);
    const result = evaluateHand(cards);
    expect(result.category).toBe(HandCategory.STRAIGHT);
    expect(result.tiebreakers).toEqual([5]); // 5 is high in wheel
  });

  it('should identify Broadway Straight (10-J-Q-K-A)', () => {
    const cards = hand(['AS', 'KH', 'QD', 'JC', '10S']);
    const result = evaluateHand(cards);
    expect(result.category).toBe(HandCategory.STRAIGHT);
    expect(result.tiebreakers).toEqual([14]);
  });

  it('should identify Three of a Kind', () => {
    const cards = hand(['8S', '8H', '8D', 'KC', '3S']);
    const result = evaluateHand(cards);
    expect(result.category).toBe(HandCategory.THREE_OF_A_KIND);
    expect(result.tiebreakers).toEqual([8, 13, 3]);
  });

  it('should identify Two Pair', () => {
    const cards = hand(['JS', 'JH', '4D', '4C', 'AS']);
    const result = evaluateHand(cards);
    expect(result.category).toBe(HandCategory.TWO_PAIR);
    expect(result.tiebreakers).toEqual([11, 4, 14]); // high pair, low pair, kicker
  });

  it('should identify One Pair', () => {
    const cards = hand(['6S', '6H', 'AD', 'KC', '9S']);
    const result = evaluateHand(cards);
    expect(result.category).toBe(HandCategory.ONE_PAIR);
    expect(result.tiebreakers).toEqual([6, 14, 13, 9]);
  });

  it('should identify High Card', () => {
    const cards = hand(['AS', 'QH', '9D', '5C', '2S']);
    const result = evaluateHand(cards);
    expect(result.category).toBe(HandCategory.HIGH_CARD);
    expect(result.tiebreakers).toEqual([14, 12, 9, 5, 2]);
  });
});

describe('compareHands', () => {
  it('should rank higher category as winner', () => {
    const flush = evaluateHand(hand(['AC', 'JC', '8C', '5C', '2C']));
    const straight = evaluateHand(hand(['9S', '8H', '7D', '6C', '5S']));
    expect(compareHands(flush, straight)).toBeGreaterThan(0);
    expect(compareHands(straight, flush)).toBeLessThan(0);
  });

  it('should compare same category by tiebreakers', () => {
    const highFlush = evaluateHand(hand(['AC', 'KC', '8C', '5C', '2C']));
    const lowFlush = evaluateHand(hand(['QH', 'JH', '8H', '5H', '2H']));
    expect(compareHands(highFlush, lowFlush)).toBeGreaterThan(0);
  });

  it('should identify exact ties', () => {
    const hand1 = evaluateHand(hand(['AS', 'KH', 'QD', 'JC', '10S']));
    const hand2 = evaluateHand(hand(['AH', 'KD', 'QC', 'JS', '10H']));
    expect(compareHands(hand1, hand2)).toBe(0);
  });

  it('should compare pairs by pair rank first', () => {
    const highPair = evaluateHand(hand(['AS', 'AH', '5D', '4C', '3S']));
    const lowPair = evaluateHand(hand(['KS', 'KH', 'QD', 'JC', '10S']));
    expect(compareHands(highPair, lowPair)).toBeGreaterThan(0);
  });

  it('should compare same pairs by kickers', () => {
    const betterKicker = evaluateHand(hand(['AS', 'AH', 'KD', '4C', '3S']));
    const worseKicker = evaluateHand(hand(['AC', 'AD', 'QD', 'JC', '10S']));
    expect(compareHands(betterKicker, worseKicker)).toBeGreaterThan(0);
  });
});

describe('sumCardValues', () => {
  it('should sum card face values', () => {
    const cards = hand(['AS', 'KH', 'QD', 'JC', '10S']);
    // A=14, K=13, Q=12, J=11, 10=10 => 60
    expect(sumCardValues(cards)).toBe(60);
  });

  it('should handle low cards', () => {
    const cards = hand(['2S', '3H', '4D', '5C', '6S']);
    // 2+3+4+5+6 = 20
    expect(sumCardValues(cards)).toBe(20);
  });
});

describe('calculateHandPoints', () => {
  it('should add base category points to card sum', () => {
    // Royal Flush: base 9 + (14+13+12+11+10) = 9 + 60 = 69
    const royalFlush = evaluateHand(hand(['AS', 'KS', 'QS', 'JS', '10S']));
    expect(calculateHandPoints(royalFlush)).toBe(69);
  });

  it('should calculate flush points correctly', () => {
    // Flush: base 6 + (14+11+8+5+2) = 6 + 40 = 46
    const flush = evaluateHand(hand(['AC', 'JC', '8C', '5C', '2C']));
    expect(calculateHandPoints(flush)).toBe(46);
  });

  it('should calculate high card points correctly', () => {
    // High Card: base 1 + (14+12+9+5+2) = 1 + 42 = 43
    const highCard = evaluateHand(hand(['AS', 'QH', '9D', '5C', '2S']));
    expect(calculateHandPoints(highCard)).toBe(43);
  });
});

describe('calculatePoints', () => {
  it('should award both players base + card values', () => {
    // Flush: base 6 + (14+11+8+5+2) = 6 + 40 = 46
    const flush = evaluateHand(hand(['AC', 'JC', '8C', '5C', '2C']));
    // Straight: base 5 + (9+8+7+6+5) = 5 + 35 = 40
    const straight = evaluateHand(hand(['9S', '8H', '7D', '6C', '5S']));
    const [p1, p2] = calculatePoints(flush, straight);
    expect(p1).toBe(46); // Flush: 6 + 40
    expect(p2).toBe(40); // Straight: 5 + 35
  });

  it('should give both players points based on their hands', () => {
    // Pair: base 2 + (14+14+5+4+3) = 2 + 40 = 42
    const pair = evaluateHand(hand(['AS', 'AH', '5D', '4C', '3S']));
    // High Card: base 1 + (13+12+9+5+2) = 1 + 41 = 42
    const highCard = evaluateHand(hand(['KS', 'QH', '9D', '5C', '2S']));
    const [p1, p2] = calculatePoints(pair, highCard);
    expect(p1).toBe(42); // Pair: 2 + 40
    expect(p2).toBe(42); // High Card: 1 + 41
  });

  it('should award same points on exact tie', () => {
    // Straight: base 5 + (14+13+12+11+10) = 5 + 60 = 65
    const hand1 = evaluateHand(hand(['AS', 'KH', 'QD', 'JC', '10S']));
    const hand2 = evaluateHand(hand(['AH', 'KD', 'QC', 'JS', '10H']));
    const [p1, p2] = calculatePoints(hand1, hand2);
    expect(p1).toBe(65); // Straight: 5 + 60
    expect(p2).toBe(65); // Same hand, same points
  });
});
