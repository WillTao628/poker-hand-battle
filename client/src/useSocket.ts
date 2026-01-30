import { useEffect, useRef, useState, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import {
  ClientGameState,
  ServerToClientEvents,
  ClientToServerEvents,
  RoundResult,
  PublicPlayerInfo,
} from 'shared';

const SERVER_URL = import.meta.env.VITE_SERVER_URL || 'http://localhost:3001';

interface UseSocketReturn {
  socket: Socket<ServerToClientEvents, ClientToServerEvents> | null;
  connected: boolean;
  gameState: ClientGameState | null;
  playerId: string | null;
  playerName: string | null;
  error: string | null;
  lastRoundResult: RoundResult | null;
  gameOverData: { winnerId: string | null; scores: { id: string; score: number }[] } | null;
  joinGame: (name: string) => Promise<boolean>;
  discard: (indices: number[]) => Promise<boolean>;
  skipDiscard: () => Promise<boolean>;
  selectFive: (indices: number[]) => Promise<boolean>;
  clearError: () => void;
}

export function useSocket(): UseSocketReturn {
  const socketRef = useRef<Socket<ServerToClientEvents, ClientToServerEvents> | null>(null);
  const [connected, setConnected] = useState(false);
  const [gameState, setGameState] = useState<ClientGameState | null>(null);
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [playerName, setPlayerName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastRoundResult, setLastRoundResult] = useState<RoundResult | null>(null);
  const [gameOverData, setGameOverData] = useState<{ winnerId: string | null; scores: { id: string; score: number }[] } | null>(null);

  useEffect(() => {
    const socket = io(SERVER_URL, {
      transports: ['websocket'],
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      console.log('Connected to server');
      setConnected(true);
    });

    socket.on('disconnect', () => {
      console.log('Disconnected from server');
      setConnected(false);
    });

    socket.on('gameState', (state) => {
      console.log('Game state update:', state);
      setGameState(state);
    });

    socket.on('error', (message) => {
      console.error('Server error:', message);
      setError(message);
    });

    socket.on('roundResult', (result) => {
      console.log('Round result:', result);
      setLastRoundResult(result);
    });

    socket.on('gameOver', (winnerId, scores) => {
      console.log('Game over:', winnerId, scores);
      setGameOverData({ winnerId, scores });
    });

    socket.on('playerJoined', (info: PublicPlayerInfo) => {
      console.log('Player joined:', info);
    });

    socket.on('playerLeft', (leftPlayerId) => {
      console.log('Player left:', leftPlayerId);
      setError('Opponent disconnected');
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  const joinGame = useCallback(async (name: string): Promise<boolean> => {
    const socket = socketRef.current;
    if (!socket) return false;

    return new Promise((resolve) => {
      socket.emit('joinGame', name, (success, id, errorMsg) => {
        if (success && id) {
          setPlayerId(id);
          setPlayerName(name);
          resolve(true);
        } else {
          setError(errorMsg || 'Failed to join game');
          resolve(false);
        }
      });
    });
  }, []);

  const discard = useCallback(async (indices: number[]): Promise<boolean> => {
    const socket = socketRef.current;
    if (!socket) return false;

    return new Promise((resolve) => {
      socket.emit('discard', indices, (success, errorMsg) => {
        if (!success) {
          setError(errorMsg || 'Discard failed');
        }
        resolve(success);
      });
    });
  }, []);

  const skipDiscard = useCallback(async (): Promise<boolean> => {
    const socket = socketRef.current;
    if (!socket) return false;

    return new Promise((resolve) => {
      socket.emit('skipDiscard', (success, errorMsg) => {
        if (!success) {
          setError(errorMsg || 'Skip failed');
        }
        resolve(success);
      });
    });
  }, []);

  const selectFive = useCallback(async (indices: number[]): Promise<boolean> => {
    const socket = socketRef.current;
    if (!socket) return false;

    return new Promise((resolve) => {
      socket.emit('selectFive', indices, (success, errorMsg) => {
        if (!success) {
          setError(errorMsg || 'Selection failed');
        }
        resolve(success);
      });
    });
  }, []);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  return {
    socket: socketRef.current,
    connected,
    gameState,
    playerId,
    playerName,
    error,
    lastRoundResult,
    gameOverData,
    joinGame,
    discard,
    skipDiscard,
    selectFive,
    clearError,
  };
}
