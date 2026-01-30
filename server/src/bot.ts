import { io, Socket } from 'socket.io-client';
import {
  Card,
  ClientGameState,
  GamePhase,
  HandCategory,
  RoundResult,
  ServerToClientEvents,
  ClientToServerEvents,
  evaluateHand,
  cardToString,
  HAND_CATEGORY_NAMES,
} from 'shared';

const SERVER_URL = process.env.SERVER_URL || 'http://localhost:3001';
const BOT_NAME = process.env.BOT_NAME || 'PokerBot';
const BOT_DELAY = parseInt(process.env.BOT_DELAY || '1500', 10); // ms delay for actions

class PokerBot {
  private socket: Socket<ServerToClientEvents, ClientToServerEvents>;
  private playerId: string | null = null;
  private gameState: ClientGameState | null = null;
  private actionInProgress = false;

  constructor() {
    this.socket = io(SERVER_URL, {
      transports: ['websocket'],
    }) as Socket<ServerToClientEvents, ClientToServerEvents>;

    this.setupListeners();
  }

  private setupListeners(): void {
    this.socket.on('connect', () => {
      console.log(`[Bot] Connected to server`);
      this.joinGame();
    });

    this.socket.on('disconnect', () => {
      console.log(`[Bot] Disconnected from server`);
    });

    this.socket.on('gameState', (state: ClientGameState) => {
      this.gameState = state;
      console.log(`[Bot] Game state: ${state.phase}, Round ${state.round}, Hand: ${state.myHand.length} cards`);
      this.handleGameState();
    });

    this.socket.on('roundResult', (result: RoundResult) => {
      const myHand = result.winnerId === this.playerId ? result.player1Hand : result.player2Hand;
      const won = result.winnerId === this.playerId;
      const tied = result.winnerId === null;
      console.log(`[Bot] Round ${result.round} result: ${won ? 'WON' : tied ? 'TIED' : 'LOST'} with ${HAND_CATEGORY_NAMES[myHand.category]}`);
    });

    this.socket.on('gameOver', (winnerId: string | null, scores: { id: string; score: number }[]) => {
      const won = winnerId === this.playerId;
      const tied = winnerId === null;
      const myScore = scores.find((s: { id: string; score: number }) => s.id === this.playerId)?.score || 0;
      const oppScore = scores.find((s: { id: string; score: number }) => s.id !== this.playerId)?.score || 0;
      console.log(`[Bot] Game Over! ${won ? 'I WON!' : tied ? 'TIE!' : 'I lost.'} Score: ${myScore} - ${oppScore}`);

      // Reconnect for another game after a delay
      setTimeout(() => {
        console.log('[Bot] Reconnecting for new game...');
        this.socket.disconnect();
        this.socket.connect();
      }, 5000);
    });

    this.socket.on('error', (message) => {
      console.error(`[Bot] Error: ${message}`);
    });

    this.socket.on('playerLeft', () => {
      console.log('[Bot] Opponent left the game');
    });
  }

  private joinGame(): void {
    this.socket.emit('joinGame', BOT_NAME, (success: boolean, id?: string, error?: string) => {
      if (success && id) {
        this.playerId = id;
        console.log(`[Bot] Joined game as ${BOT_NAME} (${id})`);
      } else {
        console.error(`[Bot] Failed to join: ${error}`);
        // Retry after delay
        setTimeout(() => this.joinGame(), 3000);
      }
    });
  }

  private async handleGameState(): Promise<void> {
    if (!this.gameState || this.actionInProgress) return;

    const { phase } = this.gameState;

    switch (phase) {
      case GamePhase.ROUND_DISCARD:
        await this.handleDiscardPhase();
        break;
      case GamePhase.ROUND_SELECT_FIVE:
        await this.handleSelectPhase();
        break;
    }
  }

  private async delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  private async handleDiscardPhase(): Promise<void> {
    if (!this.gameState || this.gameState.myHand.length === 0) return;
    if (this.actionInProgress) return;

    this.actionInProgress = true;
    await this.delay(BOT_DELAY);

    const hand = this.gameState.myHand;
    const discardsUsed = this.gameState.myDiscardsUsed;

    // Evaluate current best 5-card hand
    const { bestIndices, evaluation } = this.findBestHand(hand);

    const discardsRemaining = 3 - discardsUsed;
    console.log(`[Bot] Current best hand: ${HAND_CATEGORY_NAMES[evaluation.category]} (${evaluation.cards.map(c => cardToString(c)).join(' ')}) - Discards remaining: ${discardsRemaining}`);

    // Decide whether to discard - be more conservative since discards are limited for whole game
    const indicesToDiscard = this.decideDiscards(hand, bestIndices, evaluation, discardsRemaining);

    if (indicesToDiscard.length > 0 && discardsRemaining > 0) {
      console.log(`[Bot] Discarding ${indicesToDiscard.length} cards: ${indicesToDiscard.map(i => cardToString(hand[i])).join(' ')} (${discardsRemaining - 1} discards will remain)`);

      this.socket.emit('discard', indicesToDiscard, (success: boolean, error?: string) => {
        if (!success) {
          console.error(`[Bot] Discard failed: ${error}`);
        }
        this.actionInProgress = false;
      });
    } else {
      // Skip remaining discards
      console.log(`[Bot] Skipping discard (happy with hand or saving discards for later rounds)`);

      this.socket.emit('skipDiscard', (success: boolean, error?: string) => {
        if (!success) {
          console.error(`[Bot] Skip failed: ${error}`);
        }
        this.actionInProgress = false;
      });
    }
  }

  private async handleSelectPhase(): Promise<void> {
    if (!this.gameState || this.gameState.myHand.length === 0) return;
    if (this.gameState.mySelectedFive !== null) return;
    if (this.actionInProgress) return;

    this.actionInProgress = true;
    await this.delay(BOT_DELAY);

    const hand = this.gameState.myHand;
    const { bestIndices, evaluation } = this.findBestHand(hand);

    console.log(`[Bot] Selecting: ${HAND_CATEGORY_NAMES[evaluation.category]} (${bestIndices.map(i => cardToString(hand[i])).join(' ')})`);

    this.socket.emit('selectFive', bestIndices, (success: boolean, error?: string) => {
      if (!success) {
        console.error(`[Bot] Select failed: ${error}`);
      }
      this.actionInProgress = false;
    });
  }

  /**
   * Find the best card combination (1-5 cards) from given cards
   * Prefers 5-card hands as they can form the strongest combinations
   */
  private findBestHand(cards: Card[]): { bestIndices: number[]; evaluation: ReturnType<typeof evaluateHand> } {
    if (cards.length === 0) {
      throw new Error('No cards available');
    }

    let bestEval: ReturnType<typeof evaluateHand> | null = null;
    let bestIndices: number[] = [];

    // Try all combinations from 1 to min(5, cards.length) cards
    // Prioritize 5-card hands, then 4, 3, 2, 1
    const maxCards = Math.min(5, cards.length);

    for (let k = maxCards; k >= 1; k--) {
      const combinations = this.getCombinations(cards.length, k);

      for (const indices of combinations) {
        const selectedCards = indices.map(i => cards[i]);
        const evaluation = evaluateHand(selectedCards);

        if (!bestEval || this.compareEvaluations(evaluation, bestEval) > 0) {
          bestEval = evaluation;
          bestIndices = indices;
        }
      }

      // If we found a good hand (better than high card) at this card count, use it
      // Otherwise, try fewer cards which might form pairs etc.
      if (bestEval && bestEval.category >= HandCategory.ONE_PAIR) {
        break;
      }
    }

    return { bestIndices, evaluation: bestEval! };
  }

  /**
   * Generate all k-combinations of n items
   */
  private getCombinations(n: number, k: number): number[][] {
    const result: number[][] = [];
    const combo: number[] = [];

    const generate = (start: number) => {
      if (combo.length === k) {
        result.push([...combo]);
        return;
      }
      for (let i = start; i < n; i++) {
        combo.push(i);
        generate(i + 1);
        combo.pop();
      }
    };

    generate(0);
    return result;
  }

  /**
   * Compare two hand evaluations
   */
  private compareEvaluations(a: ReturnType<typeof evaluateHand>, b: ReturnType<typeof evaluateHand>): number {
    if (a.category !== b.category) {
      return a.category - b.category;
    }
    for (let i = 0; i < a.tiebreakers.length; i++) {
      if (a.tiebreakers[i] !== b.tiebreakers[i]) {
        return a.tiebreakers[i] - b.tiebreakers[i];
      }
    }
    return 0;
  }

  /**
   * Decide which cards to discard based on current hand evaluation
   * Now considers discardsRemaining since we only have 3 for the whole game
   */
  private decideDiscards(hand: Card[], bestIndices: number[], evaluation: ReturnType<typeof evaluateHand>, discardsRemaining: number): number[] {
    // If no discards remaining, can't discard
    if (discardsRemaining <= 0) {
      return [];
    }

    // If we already have a strong hand (Two Pair or better), don't waste discards
    if (evaluation.category >= HandCategory.TWO_PAIR) {
      return [];
    }

    // Get indices not in the best 5
    const notInBest = hand.map((_, i) => i).filter(i => !bestIndices.includes(i));

    // Be more conservative with discards - only use for weak hands
    switch (evaluation.category) {
      case HandCategory.ONE_PAIR: {
        // Only discard if we have 2+ discards remaining (save some for later rounds)
        if (discardsRemaining < 2) {
          return [];
        }
        // Discard non-pair cards
        const pairRank = evaluation.tiebreakers[0];
        const toDiscard: number[] = [];
        for (let i = 0; i < hand.length; i++) {
          if (hand[i].rank !== pairRank) {
            toDiscard.push(i);
          }
        }
        // Sort by rank (discard lowest first)
        toDiscard.sort((a, b) => hand[a].rank - hand[b].rank);
        return toDiscard.slice(0, 3); // Discard 3 lowest non-pair cards
      }

      case HandCategory.HIGH_CARD: {
        // High card is weak - worth using a discard
        // Check for flush draw (4 of same suit)
        const suitCounts = new Map<string, number[]>();
        hand.forEach((c, i) => {
          const arr = suitCounts.get(c.suit) || [];
          arr.push(i);
          suitCounts.set(c.suit, arr);
        });

        for (const [, indices] of suitCounts) {
          if (indices.length >= 4) {
            // Flush draw - discard non-suited cards
            const toDiscard = hand.map((_, i) => i).filter(i => !indices.includes(i));
            return toDiscard.slice(0, 4);
          }
        }

        // Check for straight draw
        const ranks = hand.map(c => c.rank).sort((a, b) => a - b);
        const uniqueRanks = [...new Set(ranks)];

        // Look for 4 consecutive or near-consecutive
        for (let i = 0; i <= uniqueRanks.length - 4; i++) {
          const span = uniqueRanks[i + 3] - uniqueRanks[i];
          if (span <= 4) {
            // Potential straight draw
            const keepRanks = new Set(uniqueRanks.slice(i, i + 4));
            const toDiscard = hand.map((_, idx) => idx).filter(idx => !keepRanks.has(hand[idx].rank));
            if (toDiscard.length >= 3) {
              return toDiscard.slice(0, 4);
            }
          }
        }

        // No draw - discard lowest cards, keep highest 5
        const sortedIndices = hand.map((_, i) => i).sort((a, b) => hand[b].rank - hand[a].rank);
        return sortedIndices.slice(5); // Discard the 3 lowest
      }

      default:
        return [];
    }
  }
}

// Start the bot
console.log(`[Bot] Starting ${BOT_NAME}...`);
console.log(`[Bot] Connecting to ${SERVER_URL}`);
new PokerBot();
