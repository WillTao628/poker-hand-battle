import { useState, useEffect, useMemo } from 'react';
import { useSocket } from './useSocket';
import {
  Card,
  GamePhase,
  HAND_CATEGORY_NAMES,
  RoundResult,
  evaluateHand,
} from 'shared';

// Card display component
function CardComponent({
  card,
  selected,
  onClick,
}: {
  card: Card;
  selected: boolean;
  onClick?: () => void;
}) {
  const rankDisplay: Record<number, string> = {
    2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9', 10: '10',
    11: 'J', 12: 'Q', 13: 'K', 14: 'A',
  };

  const suitDisplay: Record<string, string> = {
    S: '♠', H: '♥', D: '♦', C: '♣',
  };

  const isRed = card.suit === 'H' || card.suit === 'D';

  return (
    <div
      className={`card ${isRed ? 'red' : 'black'} ${selected ? 'selected' : ''}`}
      onClick={onClick}
    >
      <span className="rank">{rankDisplay[card.rank]}</span>
      <span className="suit">{suitDisplay[card.suit]}</span>
    </div>
  );
}

// Mini card for results display
function MiniCard({ card }: { card: Card }) {
  const rankDisplay: Record<number, string> = {
    2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9', 10: '10',
    11: 'J', 12: 'Q', 13: 'K', 14: 'A',
  };

  const suitDisplay: Record<string, string> = {
    S: '♠', H: '♥', D: '♦', C: '♣',
  };

  const isRed = card.suit === 'H' || card.suit === 'D';

  return (
    <span style={{ color: isRed ? '#dc3545' : '#1a1a2e', fontWeight: 'bold' }}>
      {rankDisplay[card.rank]}{suitDisplay[card.suit]}
    </span>
  );
}

// Deck Tracker component
function DeckTracker({ deckRemaining }: { deckRemaining: Card[] }) {
  const [isOpen, setIsOpen] = useState(false);

  const rankDisplay: Record<number, string> = {
    2: '2', 3: '3', 4: '4', 5: '5', 6: '6', 7: '7', 8: '8', 9: '9', 10: '10',
    11: 'J', 12: 'Q', 13: 'K', 14: 'A',
  };

  const suits: Array<'S' | 'H' | 'D' | 'C'> = ['S', 'H', 'D', 'C'];
  const ranks: number[] = [14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2];

  const suitSymbols: Record<string, string> = {
    S: '♠', H: '♥', D: '♦', C: '♣',
  };

  const isCardInDeck = (rank: number, suit: string): boolean => {
    return deckRemaining.some(c => c.rank === rank && c.suit === suit);
  };

  const cardsUsed = 52 - deckRemaining.length;

  return (
    <div className="deck-tracker-container">
      <button
        className="deck-tracker-toggle"
        onClick={() => setIsOpen(!isOpen)}
      >
        📊 Deck ({deckRemaining.length}/52)
      </button>

      {isOpen && (
        <div className="deck-tracker-panel">
          <div className="deck-tracker-header">
            <h4>Deck Tracker</h4>
            <span className="deck-stats">
              {deckRemaining.length} remaining / {cardsUsed} used
            </span>
          </div>
          <div className="deck-tracker-grid">
            {suits.map(suit => (
              <div key={suit} className="deck-tracker-suit-row">
                <span className={`suit-label ${suit === 'H' || suit === 'D' ? 'red' : 'black'}`}>
                  {suitSymbols[suit]}
                </span>
                <div className="suit-cards">
                  {ranks.map(rank => {
                    const inDeck = isCardInDeck(rank, suit);
                    const isRed = suit === 'H' || suit === 'D';
                    return (
                      <span
                        key={`${rank}-${suit}`}
                        className={`tracker-card ${inDeck ? 'available' : 'used'} ${isRed ? 'red' : 'black'}`}
                      >
                        {rankDisplay[rank]}
                      </span>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
          <div className="deck-tracker-legend">
            <span className="legend-item"><span className="legend-available">■</span> Available</span>
            <span className="legend-item"><span className="legend-used">■</span> Used</span>
          </div>
        </div>
      )}
    </div>
  );
}

// Lobby component
function Lobby({
  onJoin,
  connecting,
}: {
  onJoin: (name: string) => void;
  connecting: boolean;
}) {
  const [name, setName] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim()) {
      onJoin(name.trim());
    }
  };

  return (
    <div className="lobby">
      <h1>Poker Hand Battle</h1>
      <form onSubmit={handleSubmit}>
        <input
          type="text"
          placeholder="Enter your name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          disabled={connecting}
          autoFocus
        />
        <button type="submit" disabled={!name.trim() || connecting}>
          {connecting ? 'Joining...' : 'Join Game'}
        </button>
      </form>
    </div>
  );
}

// Waiting for opponent
function WaitingRoom() {
  return (
    <div className="lobby">
      <h1>Poker Hand Battle</h1>
      <p className="waiting">Waiting for opponent to join...</p>
    </div>
  );
}

// Round result display
function RoundResultDisplay({
  result,
  myId,
  myName,
  opponentName,
}: {
  result: RoundResult;
  myId: string;
  myName: string;
  opponentName: string;
}) {
  // Determine which player slot I am based on player IDs
  const iAmPlayer1 = result.player1Id === myId;
  const myHand = iAmPlayer1 ? result.player1Hand : result.player2Hand;
  const oppHand = iAmPlayer1 ? result.player2Hand : result.player1Hand;
  const myPoints = iAmPlayer1 ? result.player1Points : result.player2Points;
  const oppPoints = iAmPlayer1 ? result.player2Points : result.player1Points;
  const iWon = result.winnerId === myId;
  const tied = result.winnerId === null;

  return (
    <div className="round-result">
      <h3>Round {result.round} Results</h3>
      <div className="hands-comparison">
        <div className={`hand-display ${iWon ? 'winner' : ''}`}>
          <div className="player-name">{myName} (You)</div>
          <div className="cards" style={{ display: 'flex', gap: '8px', justifyContent: 'center' }}>
            {myHand.cards.map((card, i) => (
              <MiniCard key={i} card={card} />
            ))}
          </div>
          <div className="hand-category">
            {HAND_CATEGORY_NAMES[myHand.category]}
          </div>
          <div className="points">+{myPoints} points</div>
        </div>
        <div className={`hand-display ${!iWon && !tied ? 'winner' : ''}`}>
          <div className="player-name">{opponentName}</div>
          <div className="cards" style={{ display: 'flex', gap: '8px', justifyContent: 'center' }}>
            {oppHand.cards.map((card, i) => (
              <MiniCard key={i} card={card} />
            ))}
          </div>
          <div className="hand-category">
            {HAND_CATEGORY_NAMES[oppHand.category]}
          </div>
          <div className="points">+{oppPoints} points</div>
        </div>
      </div>
    </div>
  );
}

// Main game UI
function GameUI({
  gameState,
  playerId,
  playerName,
  lastRoundResult,
  onDiscard,
  onSelectFive,
}: {
  gameState: NonNullable<ReturnType<typeof useSocket>['gameState']>;
  playerId: string;
  playerName: string;
  lastRoundResult: RoundResult | null;
  onDiscard: (indices: number[]) => Promise<boolean>;
  onSelectFive: (indices: number[]) => Promise<boolean>;
}) {
  const [selectedIndices, setSelectedIndices] = useState<Set<number>>(new Set());
  const [actionInProgress, setActionInProgress] = useState(false);
  const [sortMode, setSortMode] = useState<'none' | 'rank' | 'suit'>('none');

  // Reset selection when phase changes
  useEffect(() => {
    setSelectedIndices(new Set());
  }, [gameState.phase, gameState.round]);

  const isDiscardPhase = gameState.phase === GamePhase.ROUND_DISCARD;
  const isSelectPhase = gameState.phase === GamePhase.ROUND_SELECT_FIVE;
  const hasLockedIn = gameState.mySelectedFive !== null;

  // Create sorted cards with original indices
  const sortedCards = useMemo(() => {
    const cardsWithIndex = gameState.myHand.map((card, index) => ({ card, originalIndex: index }));

    if (sortMode === 'rank') {
      // Sort by rank (high to low), then by suit
      cardsWithIndex.sort((a, b) => {
        if (a.card.rank !== b.card.rank) {
          return b.card.rank - a.card.rank; // High to low
        }
        const suitOrder: Record<string, number> = { H: 0, D: 1, C: 2, S: 3 };
        return suitOrder[a.card.suit] - suitOrder[b.card.suit];
      });
    } else if (sortMode === 'suit') {
      // Sort by suit (Hearts, Diamonds, Clubs, Spades), then by rank
      const suitOrder: Record<string, number> = { H: 0, D: 1, C: 2, S: 3 };
      cardsWithIndex.sort((a, b) => {
        if (a.card.suit !== b.card.suit) {
          return suitOrder[a.card.suit] - suitOrder[b.card.suit];
        }
        return b.card.rank - a.card.rank; // High to low within suit
      });
    }

    return cardsWithIndex;
  }, [gameState.myHand, sortMode]);

  // Evaluate selected hand when 1-5 cards are selected
  const selectedHandPreview = useMemo(() => {
    if (selectedIndices.size < 1 || selectedIndices.size > 5) return null;
    try {
      const selectedCards = Array.from(selectedIndices).map(i => gameState.myHand[i]);
      // Make sure all cards are valid
      if (selectedCards.some(c => !c)) return null;
      const evaluation = evaluateHand(selectedCards);
      return {
        category: evaluation.category,
        categoryName: HAND_CATEGORY_NAMES[evaluation.category],
        cardCount: selectedIndices.size,
      };
    } catch (error) {
      console.error('Error evaluating hand:', error);
      return null;
    }
  }, [selectedIndices, gameState.myHand]);

  const toggleCard = (index: number) => {
    if (actionInProgress || hasLockedIn) return;

    const newSet = new Set(selectedIndices);
    if (newSet.has(index)) {
      newSet.delete(index);
    } else {
      // Enforce max 5 cards selected
      if (newSet.size >= 5) return;
      newSet.add(index);
    }
    setSelectedIndices(newSet);
  };

  const handleDiscard = async () => {
    if (selectedIndices.size === 0) return;
    setActionInProgress(true);
    await onDiscard(Array.from(selectedIndices));
    setSelectedIndices(new Set());
    setActionInProgress(false);
  };

  const handlePlay = async () => {
    if (selectedIndices.size < 1 || selectedIndices.size > 5) return;
    setActionInProgress(true);
    await onSelectFive(Array.from(selectedIndices));
    setActionInProgress(false);
  };

  const getPhaseText = () => {
    switch (gameState.phase) {
      case GamePhase.ROUND_DRAW:
        return 'Drawing cards...';
      case GamePhase.ROUND_DISCARD:
        return 'Select cards to discard, or select 1-5 cards to play';
      case GamePhase.ROUND_SELECT_FIVE:
        return hasLockedIn ? 'Waiting for opponent...' : 'Select 1-5 cards to play';
      case GamePhase.ROUND_RESOLVE:
        return 'Resolving round...';
      default:
        return '';
    }
  };

  const opponentName = gameState.opponent?.name || 'Opponent';

  return (
    <div className="game-container">
      {/* Deck Tracker - positioned on the side */}
      <DeckTracker deckRemaining={gameState.deckRemaining} />

      {/* Header with scores */}
      <div className="header">
        <h2>Round {gameState.round} of 4</h2>
        <div className="scores">
          <div className="score-item">
            <div className="label">{playerName} (You)</div>
            <div className="value">{gameState.myScore}</div>
          </div>
          <div className="score-item">
            <div className="label">{opponentName}</div>
            <div className="value">{gameState.opponent?.totalScore || 0}</div>
          </div>
        </div>
      </div>

      {/* Phase info */}
      <div className="phase-info">
        {getPhaseText()}
        {isDiscardPhase && (
          <div className="discards">
            Discards remaining: {3 - gameState.myDiscardsUsed} / 3 (whole game)
          </div>
        )}
        {gameState.timeRemaining !== null && (
          <div className={`timer ${gameState.timeRemaining <= 10 ? 'timer-warning' : ''} ${gameState.timeRemaining <= 5 ? 'timer-critical' : ''}`}>
            Time: {Math.floor(gameState.timeRemaining / 60)}:{(gameState.timeRemaining % 60).toString().padStart(2, '0')}
          </div>
        )}
      </div>

      {/* Show last round result if available */}
      {lastRoundResult && lastRoundResult.round === gameState.round - 1 && (
        <RoundResultDisplay
          result={lastRoundResult}
          myId={playerId}
          myName={playerName}
          opponentName={opponentName}
        />
      )}

      {/* Cards */}
      {!hasLockedIn && gameState.myHand.length > 0 && (
        <div className="cards-container">
          <h3>Your Hand ({gameState.myHand.length} cards)</h3>
          <div className="cards">
            {sortedCards.map(({ card, originalIndex }) => (
              <CardComponent
                key={`${card.rank}-${card.suit}-${originalIndex}`}
                card={card}
                selected={selectedIndices.has(originalIndex)}
                onClick={() => toggleCard(originalIndex)}
              />
            ))}
          </div>

          {/* Sorting buttons */}
          <div className="sort-buttons">
            <span className="sort-label">Sort by:</span>
            <button
              className={`sort-btn ${sortMode === 'rank' ? 'active' : ''}`}
              onClick={() => setSortMode(sortMode === 'rank' ? 'none' : 'rank')}
            >
              Rank (A→2)
            </button>
            <button
              className={`sort-btn ${sortMode === 'suit' ? 'active' : ''}`}
              onClick={() => setSortMode(sortMode === 'suit' ? 'none' : 'suit')}
            >
              Suit (♥♦♣♠)
            </button>
          </div>

          {/* Hand Preview */}
          {selectedHandPreview && (
            <div className="hand-preview">
              Selected Hand: <span className="hand-preview-category">{selectedHandPreview.categoryName}</span>
            </div>
          )}

          {/* Actions */}
          <div className="actions">
            {(isDiscardPhase || isSelectPhase) && !hasLockedIn && (
              <>
                {isDiscardPhase && gameState.myDiscardsUsed < 3 && (
                  <button
                    className="secondary"
                    onClick={handleDiscard}
                    disabled={selectedIndices.size === 0 || actionInProgress}
                  >
                    Discard ({selectedIndices.size})
                  </button>
                )}
                <button
                  className="primary"
                  onClick={handlePlay}
                  disabled={selectedIndices.size < 1 || selectedIndices.size > 5 || actionInProgress}
                >
                  Play {selectedIndices.size} Card{selectedIndices.size !== 1 ? 's' : ''}
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Locked in display */}
      {hasLockedIn && gameState.mySelectedFive && (
        <div className="cards-container">
          <h3>Your Locked Hand</h3>
          <div className="cards">
            {gameState.mySelectedFive.map((card, index) => (
              <CardComponent
                key={`locked-${card.rank}-${card.suit}-${index}`}
                card={card}
                selected={false}
              />
            ))}
          </div>
        </div>
      )}

      {/* Opponent status */}
      {gameState.opponent && (
        <div className="opponent-status">
          {gameState.opponent.hasLockedIn
            ? `${opponentName} has locked in their hand`
            : `${opponentName}: ${gameState.opponent.cardsInHand} cards, ${gameState.opponent.discardsUsed}/3 discards used`
          }
        </div>
      )}

      {/* Round history */}
      {gameState.roundResults.length > 0 && (
        <div className="round-history">
          <h3>Round History</h3>
          {gameState.roundResults.map((result) => {
            const iAmPlayer1 = result.player1Id === playerId;
            const iWon = result.winnerId === playerId;
            const tied = result.winnerId === null;
            const myPts = iAmPlayer1 ? result.player1Points : result.player2Points;
            const oppPts = iAmPlayer1 ? result.player2Points : result.player1Points;
            return (
              <div key={result.round} className="round-history-item">
                <span>Round {result.round}</span>
                <span>
                  {iWon ? 'Won' : tied ? 'Tied' : 'Lost'} - You: +{myPts}, {opponentName}: +{oppPts}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// Game over screen
function GameOverScreen({
  winnerId,
  scores,
  playerId,
  playerName,
  opponentName,
}: {
  winnerId: string | null;
  scores: { id: string; score: number }[];
  playerId: string;
  playerName: string;
  opponentName: string;
}) {
  const iWinner = winnerId === playerId;
  const isTie = winnerId === null;
  const myScore = scores.find((s) => s.id === playerId)?.score || 0;
  const oppScore = scores.find((s) => s.id !== playerId)?.score || 0;

  const handlePlayAgain = () => {
    window.location.reload();
  };

  return (
    <div className="game-container">
      <div className="game-over">
        <h2>Game Over!</h2>
        <div className="winner-text">
          {isTie
            ? "It's a tie!"
            : iWinner
            ? 'Congratulations, you won!'
            : 'Better luck next time!'}
        </div>
        <div className="final-scores">
          <div className="final-score">
            <div className="name">{playerName} (You)</div>
            <div className="score">{myScore}</div>
          </div>
          <div className="final-score">
            <div className="name">{opponentName}</div>
            <div className="score">{oppScore}</div>
          </div>
        </div>
        <button onClick={handlePlayAgain}>Play Again</button>
      </div>
    </div>
  );
}

// Main App
export default function App() {
  const {
    connected,
    gameState,
    playerId,
    playerName,
    error,
    lastRoundResult,
    gameOverData,
    joinGame,
    discard,
    selectFive,
    clearError,
  } = useSocket();

  const [joining, setJoining] = useState(false);

  const handleJoin = async (name: string) => {
    setJoining(true);
    await joinGame(name);
    setJoining(false);
  };

  // Determine what to show
  const showLobby = !playerId;
  const showWaiting = playerId && gameState?.phase === GamePhase.WAITING_FOR_PLAYERS;
  const showGame =
    playerId &&
    gameState &&
    gameState.phase !== GamePhase.WAITING_FOR_PLAYERS &&
    gameState.phase !== GamePhase.GAME_OVER;
  const showGameOver = gameState?.phase === GamePhase.GAME_OVER && gameOverData;

  return (
    <div className="app">
      {!connected && (
        <div className="error">Connecting to server...</div>
      )}

      {error && (
        <div className="error" onClick={clearError}>
          {error} (click to dismiss)
        </div>
      )}

      {showLobby && connected && (
        <Lobby onJoin={handleJoin} connecting={joining} />
      )}

      {showWaiting && <WaitingRoom />}

      {showGame && playerId && playerName && (
        <GameUI
          gameState={gameState}
          playerId={playerId}
          playerName={playerName}
          lastRoundResult={lastRoundResult}
          onDiscard={discard}
          onSelectFive={selectFive}
        />
      )}

      {showGameOver && playerId && playerName && (
        <GameOverScreen
          winnerId={gameOverData.winnerId}
          scores={gameOverData.scores}
          playerId={playerId}
          playerName={playerName}
          opponentName={gameState?.opponent?.name || 'Opponent'}
        />
      )}
    </div>
  );
}
