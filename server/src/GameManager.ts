import {
  GameState,
  GamePhase,
  PlayerState,
  ClientGameState,
  PublicPlayerInfo,
  RoundResult,
  HandEvaluation,
  HandCategory,
  createShuffledDeck,
  drawCards,
  evaluateHand,
  calculatePoints,
  calculateHandPoints,
} from 'shared';

const TOTAL_ROUNDS = 4;
const CARDS_PER_DRAW = 8;
const MAX_DISCARDS_PER_GAME = 3; // Total discards allowed for entire game
const MAX_DISCARD_COUNT = 5; // Max cards per discard action
const CARDS_TO_SELECT = 5;
const ROUND_TIME_LIMIT_MS = 60000; // 1 minute

export class GameManager {
  private state: GameState;
  private seed?: number;
  private roundStartTime: number | null = null;
  private roundTimer: NodeJS.Timeout | null = null;
  private onTimerExpired: (() => void) | null = null;

  constructor(seed?: number) {
    this.seed = seed;
    this.state = {
      phase: GamePhase.WAITING_FOR_PLAYERS,
      round: 0,
      players: [],
      roundResults: [],
    };
  }

  /**
   * Set callback for when round timer expires
   */
  setTimerExpiredCallback(callback: () => void): void {
    this.onTimerExpired = callback;
  }

  /**
   * Add a player to the game
   */
  addPlayer(id: string, name: string): boolean {
    if (this.state.phase !== GamePhase.WAITING_FOR_PLAYERS) {
      return false;
    }
    if (this.state.players.length >= 2) {
      return false;
    }
    if (this.state.players.some(p => p.id === id)) {
      return false;
    }

    const playerSeed = this.seed !== undefined ? this.seed + this.state.players.length : undefined;
    const player: PlayerState = {
      id,
      name,
      deck: createShuffledDeck(playerSeed),
      hand: [],
      discardsUsed: 0,
      selectedFive: null,
      totalScore: 0,
      ready: false,
    };

    this.state.players.push(player);

    // Start the game when 2 players join
    if (this.state.players.length === 2) {
      this.startGame();
    }

    return true;
  }

  /**
   * Remove a player from the game
   */
  removePlayer(id: string): void {
    const index = this.state.players.findIndex(p => p.id === id);
    if (index !== -1) {
      this.state.players.splice(index, 1);
      // If game was in progress or game over, reset to waiting
      if (this.state.phase !== GamePhase.WAITING_FOR_PLAYERS) {
        this.clearTimer();
        this.state.phase = GamePhase.WAITING_FOR_PLAYERS;
        this.state.round = 0;
        this.state.roundResults = [];
      }
    }
  }

  /**
   * Start the game (called when 2 players have joined)
   */
  private startGame(): void {
    this.state.round = 1;
    this.startRound();
  }

  /**
   * Clear the round timer
   */
  private clearTimer(): void {
    if (this.roundTimer) {
      clearTimeout(this.roundTimer);
      this.roundTimer = null;
    }
    this.roundStartTime = null;
  }

  /**
   * Start the round timer
   */
  private startTimer(): void {
    this.clearTimer();
    this.roundStartTime = Date.now();
    this.roundTimer = setTimeout(() => {
      this.handleTimerExpired();
    }, ROUND_TIME_LIMIT_MS);
  }

  /**
   * Handle timer expiration - force resolve round
   */
  private handleTimerExpired(): void {
    console.log(`[GameManager] Round ${this.state.round} timer expired`);
    this.clearTimer();

    // Only handle if we're still in a phase where players need to act
    if (this.state.phase !== GamePhase.ROUND_DISCARD &&
        this.state.phase !== GamePhase.ROUND_SELECT_FIVE) {
      return;
    }

    // Force resolve the round - players without selections get 0 points
    this.forceResolveRound();

    // Notify via callback
    if (this.onTimerExpired) {
      this.onTimerExpired();
    }
  }

  /**
   * Force resolve round when timer expires
   * Players who haven't locked in get 0 points
   */
  private forceResolveRound(): void {
    this.state.phase = GamePhase.ROUND_RESOLVE;

    const [p1, p2] = this.state.players as [PlayerState, PlayerState];

    // Create a "timeout" hand evaluation for players who didn't select
    const createTimeoutHand = (): HandEvaluation => ({
      category: HandCategory.HIGH_CARD,
      tiebreakers: [0],
      cards: [],
    });

    const hand1 = p1.selectedFive ? evaluateHand(p1.selectedFive) : createTimeoutHand();
    const hand2 = p2.selectedFive ? evaluateHand(p2.selectedFive) : createTimeoutHand();

    // Calculate points - players who timed out get 0
    const points1 = p1.selectedFive ? calculateHandPoints(hand1) : 0;
    const points2 = p2.selectedFive ? calculateHandPoints(hand2) : 0;

    // Determine round winner by who scored more points
    let winnerId: string | null = null;
    if (points1 > points2) {
      winnerId = p1.id;
    } else if (points2 > points1) {
      winnerId = p2.id;
    }

    p1.totalScore += points1;
    p2.totalScore += points2;

    const result: RoundResult = {
      round: this.state.round,
      player1Id: p1.id,
      player2Id: p2.id,
      player1Hand: hand1,
      player2Hand: hand2,
      player1Points: points1,
      player2Points: points2,
      winnerId,
    };

    this.state.roundResults.push(result);

    // Remove played cards from hand, keep unplayed cards for next round
    if (p1.selectedFive) {
      p1.hand = p1.hand.filter(card =>
        !p1.selectedFive!.some(selected => selected.rank === card.rank && selected.suit === card.suit)
      );
    }
    if (p2.selectedFive) {
      p2.hand = p2.hand.filter(card =>
        !p2.selectedFive!.some(selected => selected.rank === card.rank && selected.suit === card.suit)
      );
    }
    p1.selectedFive = null;
    p2.selectedFive = null;

    // Check for game over
    if (this.state.round >= TOTAL_ROUNDS) {
      this.state.phase = GamePhase.GAME_OVER;
    } else {
      // Move to next round
      this.state.round++;
      this.startRound();
    }
  }

  /**
   * Start a new round
   */
  private startRound(): void {
    this.state.phase = GamePhase.ROUND_DRAW;

    for (const player of this.state.players) {
      // Note: discardsUsed is NOT reset - it's tracked across the whole game
      player.selectedFive = null;
      player.ready = false;

      // Draw cards to get back to 8 (keeps unplayed cards from previous round)
      const cardsToDraw = CARDS_PER_DRAW - player.hand.length;
      if (cardsToDraw > 0) {
        try {
          const newCards = drawCards(player.deck, cardsToDraw);
          player.hand.push(...newCards);
        } catch (error) {
          console.error(`Player ${player.id} deck exhausted:`, error);
          // Gracefully handle - end game early
          this.state.phase = GamePhase.GAME_OVER;
          return;
        }
      }
    }

    this.state.phase = GamePhase.ROUND_DISCARD;

    // Start the round timer
    this.startTimer();
  }

  /**
   * Get time remaining in seconds (null if no timer active)
   */
  getTimeRemaining(): number | null {
    if (!this.roundStartTime) {
      return null;
    }
    const elapsed = Date.now() - this.roundStartTime;
    const remaining = Math.max(0, Math.ceil((ROUND_TIME_LIMIT_MS - elapsed) / 1000));
    return remaining;
  }

  /**
   * Handle discard action from player
   */
  discard(playerId: string, cardIndices: number[]): { success: boolean; error?: string } {
    const player = this.getPlayer(playerId);
    if (!player) {
      return { success: false, error: 'Player not found' };
    }

    if (this.state.phase !== GamePhase.ROUND_DISCARD) {
      return { success: false, error: 'Not in discard phase' };
    }

    if (player.discardsUsed >= MAX_DISCARDS_PER_GAME) {
      return { success: false, error: 'No more discards available' };
    }

    if (cardIndices.length === 0) {
      return { success: false, error: 'Must discard at least 1 card' };
    }

    if (cardIndices.length > MAX_DISCARD_COUNT) {
      return { success: false, error: `Cannot discard more than ${MAX_DISCARD_COUNT} cards` };
    }

    // Validate indices
    const uniqueIndices = new Set(cardIndices);
    if (uniqueIndices.size !== cardIndices.length) {
      return { success: false, error: 'Duplicate indices' };
    }

    for (const idx of cardIndices) {
      if (idx < 0 || idx >= player.hand.length) {
        return { success: false, error: `Invalid card index: ${idx}` };
      }
    }

    // Remove discarded cards (in reverse order to preserve indices)
    const sortedIndices = [...cardIndices].sort((a, b) => b - a);
    for (const idx of sortedIndices) {
      player.hand.splice(idx, 1);
    }

    // Draw replacements
    try {
      const newCards = drawCards(player.deck, cardIndices.length);
      player.hand.push(...newCards);
    } catch (error) {
      console.error(`Player ${player.id} deck exhausted during redraw:`, error);
      // Allow continuing with fewer cards
    }

    player.discardsUsed++;

    // Check if player should move to select phase
    if (player.discardsUsed >= MAX_DISCARDS_PER_GAME) {
      this.checkMoveToSelectPhase();
    }

    return { success: true };
  }

  /**
   * Skip remaining discards and move to selection
   */
  skipDiscard(playerId: string): { success: boolean; error?: string } {
    const player = this.getPlayer(playerId);
    if (!player) {
      return { success: false, error: 'Player not found' };
    }

    if (this.state.phase !== GamePhase.ROUND_DISCARD) {
      return { success: false, error: 'Not in discard phase' };
    }

    // Mark player as ready (done discarding)
    player.ready = true;

    this.checkMoveToSelectPhase();

    return { success: true };
  }

  /**
   * Check if both players are ready to move to select phase
   */
  private checkMoveToSelectPhase(): void {
    const allReady = this.state.players.every(p => p.ready || p.discardsUsed >= MAX_DISCARDS_PER_GAME);
    if (allReady) {
      this.state.phase = GamePhase.ROUND_SELECT_FIVE;
      for (const player of this.state.players) {
        player.ready = false;
      }
    }
  }

  /**
   * Select 1-5 cards to play
   * Can be called during discard phase (implicitly skips remaining discards) or select phase
   */
  selectFive(playerId: string, cardIndices: number[]): { success: boolean; error?: string } {
    const player = this.getPlayer(playerId);
    if (!player) {
      return { success: false, error: 'Player not found' };
    }

    if (this.state.phase !== GamePhase.ROUND_SELECT_FIVE && this.state.phase !== GamePhase.ROUND_DISCARD) {
      return { success: false, error: 'Not in card selection or discard phase' };
    }

    if (player.selectedFive !== null) {
      return { success: false, error: 'Already selected cards' };
    }

    if (cardIndices.length < 1 || cardIndices.length > CARDS_TO_SELECT) {
      return { success: false, error: `Must select 1-${CARDS_TO_SELECT} cards` };
    }

    // Validate indices
    const uniqueIndices = new Set(cardIndices);
    if (uniqueIndices.size !== cardIndices.length) {
      return { success: false, error: 'Duplicate indices' };
    }

    for (const idx of cardIndices) {
      if (idx < 0 || idx >= player.hand.length) {
        return { success: false, error: `Invalid card index: ${idx}` };
      }
    }

    // Select the cards
    player.selectedFive = cardIndices.map(idx => player.hand[idx]);
    player.ready = true;

    // Check if both players have selected
    this.checkResolveRound();

    return { success: true };
  }

  /**
   * Check if both players have selected and resolve the round
   */
  private checkResolveRound(): void {
    const allSelected = this.state.players.every(p => p.selectedFive !== null);
    if (!allSelected) {
      return;
    }

    // Clear timer since both players finished
    this.clearTimer();

    this.state.phase = GamePhase.ROUND_RESOLVE;

    const [p1, p2] = this.state.players as [PlayerState, PlayerState];
    const hand1 = evaluateHand(p1.selectedFive!);
    const hand2 = evaluateHand(p2.selectedFive!);
    const [points1, points2] = calculatePoints(hand1, hand2);

    p1.totalScore += points1;
    p2.totalScore += points2;

    // Determine round winner by who scored more points
    let winnerId: string | null = null;
    if (points1 > points2) {
      winnerId = p1.id;
    } else if (points2 > points1) {
      winnerId = p2.id;
    }

    const result: RoundResult = {
      round: this.state.round,
      player1Id: p1.id,
      player2Id: p2.id,
      player1Hand: hand1,
      player2Hand: hand2,
      player1Points: points1,
      player2Points: points2,
      winnerId,
    };

    this.state.roundResults.push(result);

    // Remove played cards from hand, keep unplayed cards for next round
    if (p1.selectedFive) {
      p1.hand = p1.hand.filter(card =>
        !p1.selectedFive!.some(selected => selected.rank === card.rank && selected.suit === card.suit)
      );
    }
    if (p2.selectedFive) {
      p2.hand = p2.hand.filter(card =>
        !p2.selectedFive!.some(selected => selected.rank === card.rank && selected.suit === card.suit)
      );
    }

    // Check for game over
    if (this.state.round >= TOTAL_ROUNDS) {
      this.state.phase = GamePhase.GAME_OVER;
    } else {
      // Move to next round
      this.state.round++;
      this.startRound();
    }
  }

  /**
   * Get player by ID
   */
  getPlayer(playerId: string): PlayerState | undefined {
    return this.state.players.find(p => p.id === playerId);
  }

  /**
   * Get the opponent of a player
   */
  getOpponent(playerId: string): PlayerState | undefined {
    return this.state.players.find(p => p.id !== playerId);
  }

  /**
   * Get the current phase
   */
  getPhase(): GamePhase {
    return this.state.phase;
  }

  /**
   * Get the current round
   */
  getRound(): number {
    return this.state.round;
  }

  /**
   * Get the round results
   */
  getRoundResults(): RoundResult[] {
    return this.state.roundResults;
  }

  /**
   * Get client-facing game state for a specific player
   */
  getClientState(playerId: string): ClientGameState | null {
    const player = this.getPlayer(playerId);
    if (!player) {
      return null;
    }

    const opponent = this.getOpponent(playerId);

    return {
      phase: this.state.phase,
      round: this.state.round,
      myHand: player.hand,
      myDiscardsUsed: player.discardsUsed,
      mySelectedFive: player.selectedFive,
      myScore: player.totalScore,
      opponent: opponent ? this.getPublicPlayerInfo(opponent) : null,
      roundResults: this.state.roundResults,
      timeRemaining: this.getTimeRemaining(),
      deckRemaining: [...player.deck], // Copy of remaining deck for tracker
    };
  }

  /**
   * Get public (sanitized) player info
   */
  private getPublicPlayerInfo(player: PlayerState): PublicPlayerInfo {
    return {
      id: player.id,
      name: player.name,
      totalScore: player.totalScore,
      ready: player.ready,
      cardsInHand: player.hand.length,
      discardsUsed: player.discardsUsed,
      hasLockedIn: player.selectedFive !== null,
    };
  }

  /**
   * Get the winner ID (or null for tie)
   */
  getWinner(): { winnerId: string | null; scores: { id: string; score: number }[] } | null {
    if (this.state.phase !== GamePhase.GAME_OVER) {
      return null;
    }

    const [p1, p2] = this.state.players as [PlayerState, PlayerState];
    const scores = [
      { id: p1.id, score: p1.totalScore },
      { id: p2.id, score: p2.totalScore },
    ];

    let winnerId: string | null = null;
    if (p1.totalScore > p2.totalScore) {
      winnerId = p1.id;
    } else if (p2.totalScore > p1.totalScore) {
      winnerId = p2.id;
    }

    return { winnerId, scores };
  }

  /**
   * Get all player IDs
   */
  getPlayerIds(): string[] {
    return this.state.players.map(p => p.id);
  }

  /**
   * Cleanup when game manager is destroyed
   */
  destroy(): void {
    this.clearTimer();
  }
}
