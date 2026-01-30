import express from 'express';
import { createServer } from 'http';
import { Server, Socket } from 'socket.io';
import cors from 'cors';
import { GameManager } from './GameManager';
import {
  ServerToClientEvents,
  ClientToServerEvents,
  GamePhase,
} from 'shared';

const PORT = process.env.PORT || 3001;

const app = express();
app.use(cors());

const httpServer = createServer(app);
const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
  cors: {
    origin: process.env.CLIENT_URL || 'http://localhost:5173',
    methods: ['GET', 'POST'],
  },
});

// Game state
let gameManager = new GameManager();
const playerSockets = new Map<string, Socket>();
let timerInterval: NodeJS.Timeout | null = null;

/**
 * Setup timer expired callback for game manager
 */
function setupGameManagerCallbacks(): void {
  gameManager.setTimerExpiredCallback(() => {
    console.log('[Server] Timer expired, broadcasting results');
    broadcastRoundResult();

    const phase = gameManager.getPhase();
    if (phase === GamePhase.GAME_OVER) {
      broadcastGameOver();
    }

    broadcastGameState();
  });
}

// Setup callbacks for initial game manager
setupGameManagerCallbacks();

/**
 * Start the timer update interval (sends time remaining every second)
 */
function startTimerInterval(): void {
  stopTimerInterval();
  timerInterval = setInterval(() => {
    // Only broadcast if game is active and timer is running
    const phase = gameManager.getPhase();
    if (phase === GamePhase.ROUND_DISCARD || phase === GamePhase.ROUND_SELECT_FIVE) {
      broadcastGameState();
    }
  }, 1000);
}

/**
 * Stop the timer update interval
 */
function stopTimerInterval(): void {
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
}

/**
 * Broadcast game state to all connected players
 */
function broadcastGameState(): void {
  for (const [playerId, socket] of playerSockets) {
    const state = gameManager.getClientState(playerId);
    if (state) {
      socket.emit('gameState', state);
    }
  }
}

/**
 * Broadcast round result to all players
 */
function broadcastRoundResult(): void {
  const results = gameManager.getRoundResults();
  const lastResult = results[results.length - 1];
  if (lastResult) {
    for (const socket of playerSockets.values()) {
      socket.emit('roundResult', lastResult);
    }
  }
}

/**
 * Broadcast game over
 */
function broadcastGameOver(): void {
  stopTimerInterval();
  const result = gameManager.getWinner();
  if (result) {
    for (const socket of playerSockets.values()) {
      socket.emit('gameOver', result.winnerId, result.scores);
    }
  }
}

io.on('connection', (socket) => {
  console.log(`Client connected: ${socket.id}`);
  let playerId: string | null = null;

  // Join game
  socket.on('joinGame', (playerName, callback) => {
    // Generate a unique player ID
    playerId = `player_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    const success = gameManager.addPlayer(playerId, playerName);
    if (!success) {
      callback(false, undefined, 'Game is full or already started');
      return;
    }

    playerSockets.set(playerId, socket);
    callback(true, playerId);

    console.log(`Player joined: ${playerName} (${playerId})`);

    // Notify other players
    const opponent = gameManager.getOpponent(playerId);
    if (opponent) {
      const opponentSocket = playerSockets.get(opponent.id);
      if (opponentSocket) {
        opponentSocket.emit('playerJoined', {
          id: playerId,
          name: playerName,
          totalScore: 0,
          ready: false,
          cardsInHand: 0,
          discardsUsed: 0,
          hasLockedIn: false,
        });
      }
    }

    // Start timer interval when game starts (2 players joined)
    if (gameManager.getPhase() !== GamePhase.WAITING_FOR_PLAYERS) {
      startTimerInterval();
    }

    // Broadcast updated state to all
    broadcastGameState();
  });

  // Discard cards
  socket.on('discard', (cardIndices, callback) => {
    if (!playerId) {
      callback(false, 'Not in game');
      return;
    }

    const result = gameManager.discard(playerId, cardIndices);
    callback(result.success, result.error);

    if (result.success) {
      broadcastGameState();
    }
  });

  // Skip discard
  socket.on('skipDiscard', (callback) => {
    if (!playerId) {
      callback(false, 'Not in game');
      return;
    }

    const result = gameManager.skipDiscard(playerId);
    callback(result.success, result.error);

    if (result.success) {
      broadcastGameState();
    }
  });

  // Select five cards
  socket.on('selectFive', (cardIndices, callback) => {
    if (!playerId) {
      callback(false, 'Not in game');
      return;
    }

    const prevPhase = gameManager.getPhase();
    const result = gameManager.selectFive(playerId, cardIndices);
    callback(result.success, result.error);

    if (result.success) {
      const newPhase = gameManager.getPhase();

      // Check if round was resolved
      if (prevPhase === GamePhase.ROUND_SELECT_FIVE &&
          (newPhase === GamePhase.ROUND_DISCARD || newPhase === GamePhase.GAME_OVER)) {
        broadcastRoundResult();
      }

      // Check for game over
      if (newPhase === GamePhase.GAME_OVER) {
        broadcastGameOver();
      }

      broadcastGameState();
    }
  });

  // Disconnect
  socket.on('disconnect', () => {
    console.log(`Client disconnected: ${socket.id}`);

    if (playerId) {
      // Notify opponent
      const opponent = gameManager.getOpponent(playerId);
      if (opponent) {
        const opponentSocket = playerSockets.get(opponent.id);
        if (opponentSocket) {
          opponentSocket.emit('playerLeft', playerId);
        }
      }

      const wasGameInProgress = gameManager.getPhase() !== GamePhase.WAITING_FOR_PLAYERS;

      gameManager.removePlayer(playerId);
      playerSockets.delete(playerId);

      // Reset game manager if a player left during a game (creates fresh decks)
      if (wasGameInProgress) {
        stopTimerInterval();
        gameManager.destroy();
        gameManager = new GameManager();
        setupGameManagerCallbacks();
        broadcastGameState();
      }
    }
  });
});

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ status: 'ok', players: playerSockets.size });
});

// Reset game endpoint (for testing)
app.post('/reset', (req, res) => {
  const seed = req.query.seed ? parseInt(req.query.seed as string, 10) : undefined;
  stopTimerInterval();
  gameManager.destroy();
  gameManager = new GameManager(seed);
  setupGameManagerCallbacks();
  playerSockets.clear();
  res.json({ status: 'reset', seed });
});

httpServer.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
