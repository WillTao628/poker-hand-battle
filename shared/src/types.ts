// Card representation
export type Suit = 'S' | 'H' | 'D' | 'C';
export type RankValue = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14;

export interface Card {
  rank: RankValue;
  suit: Suit;
}

// Hand categories in order of strength
export enum HandCategory {
  HIGH_CARD = 1,
  ONE_PAIR = 2,
  TWO_PAIR = 3,
  THREE_OF_A_KIND = 4,
  STRAIGHT = 5,
  FLUSH = 6,
  FULL_HOUSE = 7,
  FOUR_OF_A_KIND = 8,
  STRAIGHT_FLUSH = 9,
}

export const HAND_CATEGORY_NAMES: Record<HandCategory, string> = {
  [HandCategory.HIGH_CARD]: 'High Card',
  [HandCategory.ONE_PAIR]: 'One Pair',
  [HandCategory.TWO_PAIR]: 'Two Pair',
  [HandCategory.THREE_OF_A_KIND]: 'Three of a Kind',
  [HandCategory.STRAIGHT]: 'Straight',
  [HandCategory.FLUSH]: 'Flush',
  [HandCategory.FULL_HOUSE]: 'Full House',
  [HandCategory.FOUR_OF_A_KIND]: 'Four of a Kind',
  [HandCategory.STRAIGHT_FLUSH]: 'Straight Flush',
};

// Points awarded per hand category
// Gap of 100 ensures higher category always beats lower category regardless of card values
export const HAND_POINTS: Record<HandCategory, number> = {
  [HandCategory.HIGH_CARD]: 100,
  [HandCategory.ONE_PAIR]: 200,
  [HandCategory.TWO_PAIR]: 300,
  [HandCategory.THREE_OF_A_KIND]: 400,
  [HandCategory.STRAIGHT]: 500,
  [HandCategory.FLUSH]: 600,
  [HandCategory.FULL_HOUSE]: 700,
  [HandCategory.FOUR_OF_A_KIND]: 800,
  [HandCategory.STRAIGHT_FLUSH]: 900,
};

// Evaluated hand result
export interface HandEvaluation {
  category: HandCategory;
  // Ranks used for tie-breaking, in order of importance
  // e.g., for Two Pair: [higher pair rank, lower pair rank, kicker]
  tiebreakers: number[];
  cards: Card[];
}

// Game state phases
export enum GamePhase {
  WAITING_FOR_PLAYERS = 'WAITING_FOR_PLAYERS',
  ROUND_DRAW = 'ROUND_DRAW',
  ROUND_DISCARD = 'ROUND_DISCARD',
  ROUND_SELECT_FIVE = 'ROUND_SELECT_FIVE',
  ROUND_RESOLVE = 'ROUND_RESOLVE',
  GAME_OVER = 'GAME_OVER',
}

// Player state (server-side)
export interface PlayerState {
  id: string;
  name: string;
  deck: Card[];
  hand: Card[]; // Current 8 cards (or fewer after selections)
  discardsUsed: number; // 0-3
  selectedFive: Card[] | null;
  totalScore: number;
  ready: boolean; // For phase transitions
}

// Game state (server-side)
export interface GameState {
  phase: GamePhase;
  round: number; // 1-4
  players: PlayerState[];
  roundResults: RoundResult[];
}

// Result of a single round
export interface RoundResult {
  round: number;
  player1Id: string;
  player2Id: string;
  player1Hand: HandEvaluation;
  player2Hand: HandEvaluation;
  player1Points: number;
  player2Points: number;
  winnerId: string | null; // null = tie
}

// Client-facing player info (sanitized)
export interface PublicPlayerInfo {
  id: string;
  name: string;
  totalScore: number;
  ready: boolean;
  cardsInHand: number;
  discardsUsed: number;
  hasLockedIn: boolean;
}

// What client sees of game state
export interface ClientGameState {
  phase: GamePhase;
  round: number;
  myHand: Card[];
  myDiscardsUsed: number;
  mySelectedFive: Card[] | null;
  myScore: number;
  opponent: PublicPlayerInfo | null;
  roundResults: RoundResult[];
  timeRemaining: number | null; // Seconds remaining in round, null if no timer
  deckRemaining: Card[]; // Cards still in deck (for deck tracker)
}

// Socket events
export interface ServerToClientEvents {
  gameState: (state: ClientGameState) => void;
  error: (message: string) => void;
  roundResult: (result: RoundResult) => void;
  gameOver: (winnerId: string | null, finalScores: { id: string; score: number }[]) => void;
  playerJoined: (playerInfo: PublicPlayerInfo) => void;
  playerLeft: (playerId: string) => void;
}

export interface ClientToServerEvents {
  joinGame: (playerName: string, callback: (success: boolean, playerId?: string, error?: string) => void) => void;
  discard: (cardIndices: number[], callback: (success: boolean, error?: string) => void) => void;
  skipDiscard: (callback: (success: boolean, error?: string) => void) => void;
  selectFive: (cardIndices: number[], callback: (success: boolean, error?: string) => void) => void;
}
