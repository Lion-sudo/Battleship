import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import type { ActionResult, AiKind, GameState, ShipPlacement } from './types';

const SERVER_URL = (import.meta.env.VITE_SERVER_URL as string | undefined) ?? 'http://localhost:4000';

interface ServerToClientEvents {
  'game:update': (state: GameState) => void;
}

interface ClientToServerEvents {
  'game:create': (payload: { aiKind: AiKind }, ack: (result: ActionResult) => void) => void;
  'game:place-fleet': (
    payload: { gameId: string; ships: ShipPlacement[] },
    ack: (result: ActionResult) => void,
  ) => void;
  'game:fire': (
    payload: { gameId: string; row: number; col: number },
    ack: (result: ActionResult) => void,
  ) => void;
  'game:quit': (payload: { gameId: string }) => void;
}

type GameSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

export function useGame() {
  const socketRef = useRef<GameSocket | null>(null);
  const stateRef = useRef<GameState | null>(null);
  // No game is created until the player picks a mode from the main menu.
  const startedRef = useRef(false);
  // The chosen opponent survives "New game" and reconnects.
  const aiKindRef = useRef<AiKind>('random');

  const [state, setState] = useState<GameState | null>(null);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const updateState = useCallback((next: GameState) => {
    stateRef.current = next;
    setState(next);
  }, []);

  const requestGame = useCallback(
    (socket: GameSocket, aiKind: AiKind) => {
      setError(null);
      setPending(true);
      socket.emit('game:create', { aiKind }, (result) => {
        setPending(false);
        if (result.ok && result.state) {
          updateState(result.state);
        } else {
          setError(result.error ?? 'Could not start a new game.');
        }
      });
    },
    [updateState],
  );

  useEffect(() => {
    setConnected(false);
    const socket: GameSocket = io(SERVER_URL, {
      transports: ['websocket', 'polling'],
    });
    socketRef.current = socket;

    // A reconnect starts a fresh server-side game — the previous one is
    // discarded on disconnect. Before the player starts, stay on the menu.
    socket.on('connect', () => {
      setConnected(true);
      setError(null);
      if (startedRef.current) requestGame(socket, aiKindRef.current);
    });

    socket.on('disconnect', () => {
      setConnected(false);
    });

    socket.on('connect_error', () => {
      setConnected(false);
      setError(`Could not reach the game server at ${SERVER_URL}.`);
    });

    socket.on('game:update', (next) => {
      updateState(next);
    });

    return () => {
      socket.removeAllListeners();
      socket.disconnect();
      socketRef.current = null;
    };
  }, [requestGame, updateState]);

  const startGame = useCallback(
    (aiKind: AiKind = 'random') => {
      startedRef.current = true;
      aiKindRef.current = aiKind;
      const socket = socketRef.current;
      if (socket?.connected) requestGame(socket, aiKind);
    },
    [requestGame],
  );

  const newGame = useCallback(() => {
    startedRef.current = true;
    const socket = socketRef.current;
    if (socket) requestGame(socket, aiKindRef.current);
  }, [requestGame]);

  const quitGame = useCallback(() => {
    // Leave the game behind and go back to the menu; the server drops it (and
    // its turn timers) so no further updates arrive.
    startedRef.current = false;
    const socket = socketRef.current;
    const current = stateRef.current;
    stateRef.current = null;
    setState(null);
    setPending(false);
    setError(null);
    if (socket?.connected && current) socket.emit('game:quit', { gameId: current.id });
  }, []);

  const placeFleet = useCallback(
    (ships: ShipPlacement[]) => {
      const socket = socketRef.current;
      const current = stateRef.current;
      if (!socket || !current) return;
      if (current.status !== 'placing') return;

      setPending(true);
      socket.emit('game:place-fleet', { gameId: current.id, ships }, (result) => {
        setPending(false);
        if (result.ok && result.state) {
          updateState(result.state);
          setError(null);
        } else {
          setError(result.error ?? 'Those ship positions could not be used.');
        }
      });
    },
    [updateState],
  );

  const fire = useCallback((row: number, col: number) => {
    const socket = socketRef.current;
    const current = stateRef.current;
    if (!socket || !current) return;
    if (current.status !== 'playing' || current.turn !== 'player') return;

    setPending(true);
    socket.emit('game:fire', { gameId: current.id, row, col }, (result) => {
      setPending(false);
      if (result.ok && result.state) {
        updateState(result.state);
        setError(null);
      } else {
        setError(result.error ?? 'That shot could not be fired.');
      }
    });
  }, [updateState]);

  return {
    state,
    connected,
    error,
    pending,
    startGame,
    newGame,
    quitGame,
    placeFleet,
    fire,
    dismissError: () => setError(null),
  };
}
