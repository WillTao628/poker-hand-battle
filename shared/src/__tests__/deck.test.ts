import { describe, it, expect } from 'vitest';
import {
  createDeck,
  createShuffledDeck,
  createSeededRNG,
  drawCards,
  cardToString,
  cardToCode,
  codeToCard,
} from '../deck';

describe('createDeck', () => {
  it('should create 52 unique cards', () => {
    const deck = createDeck();
    expect(deck.length).toBe(52);

    // Check uniqueness
    const codes = deck.map(c => cardToCode(c));
    const unique = new Set(codes);
    expect(unique.size).toBe(52);
  });

  it('should contain all suits and ranks', () => {
    const deck = createDeck();
    const suits = new Set(deck.map(c => c.suit));
    const ranks = new Set(deck.map(c => c.rank));

    expect(suits.size).toBe(4);
    expect(ranks.size).toBe(13);
    expect(Array.from(suits).sort()).toEqual(['C', 'D', 'H', 'S']);
    expect(Math.min(...ranks)).toBe(2);
    expect(Math.max(...ranks)).toBe(14);
  });
});

describe('createSeededRNG', () => {
  it('should produce deterministic results', () => {
    const rng1 = createSeededRNG(12345);
    const rng2 = createSeededRNG(12345);

    const values1 = [rng1(), rng1(), rng1()];
    const values2 = [rng2(), rng2(), rng2()];

    expect(values1).toEqual(values2);
  });

  it('should produce different results for different seeds', () => {
    const rng1 = createSeededRNG(12345);
    const rng2 = createSeededRNG(54321);

    expect(rng1()).not.toBe(rng2());
  });
});

describe('createShuffledDeck', () => {
  it('should be deterministic with seed', () => {
    const deck1 = createShuffledDeck(42);
    const deck2 = createShuffledDeck(42);

    expect(deck1).toEqual(deck2);
  });

  it('should produce different order with different seeds', () => {
    const deck1 = createShuffledDeck(1);
    const deck2 = createShuffledDeck(2);

    // Very unlikely to be same
    expect(cardToCode(deck1[0])).not.toBe(cardToCode(deck2[0]));
  });
});

describe('drawCards', () => {
  it('should remove cards from deck', () => {
    const deck = createDeck();
    const initialLength = deck.length;
    const drawn = drawCards(deck, 5);

    expect(drawn.length).toBe(5);
    expect(deck.length).toBe(initialLength - 5);
  });

  it('should draw from top of deck', () => {
    const deck = createDeck();
    const topCards = [deck[0], deck[1], deck[2]];
    const drawn = drawCards(deck, 3);

    expect(drawn).toEqual(topCards);
  });

  it('should throw when not enough cards', () => {
    const deck = createDeck();
    expect(() => drawCards(deck, 53)).toThrow();
  });
});

describe('card conversions', () => {
  it('should convert card to display string', () => {
    expect(cardToString({ rank: 14, suit: 'S' })).toBe('A♠');
    expect(cardToString({ rank: 10, suit: 'H' })).toBe('10♥');
    expect(cardToString({ rank: 11, suit: 'D' })).toBe('J♦');
  });

  it('should convert card to code', () => {
    expect(cardToCode({ rank: 14, suit: 'S' })).toBe('AS');
    expect(cardToCode({ rank: 10, suit: 'H' })).toBe('10H');
  });

  it('should parse code to card', () => {
    expect(codeToCard('AS')).toEqual({ rank: 14, suit: 'S' });
    expect(codeToCard('10H')).toEqual({ rank: 10, suit: 'H' });
    expect(codeToCard('2C')).toEqual({ rank: 2, suit: 'C' });
  });
});
