import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import type { ShipPlacement } from './types';
import { normalizeRoomCode } from './multiplayer/codes';
import type {
  ActionAck,
  CreateAck,
  JoinAck,
  PublicStats,
  RoomView,
  SubmitBoardPayload,
  TurnTimerPayload,
} from './multiplayer/types';

const SERVER_URL = (import.meta.env.VITE_SERVER_URL as string | undefined) ?? 'http://localhost:4000';
const SESSION_KEY = 'battleship.room';

interface StoredRoom {
  roomCode: string;
  playerId: string;
}

interface ServerToClientEvents {
  room_update: (view: RoomView) => void;
  room_closed: (payload: { message: string }) => void;
  public_stats: (stats: PublicStats) => void;
  turn_timer: (payload: TurnTimerPayload) => void;
}

interface ClientToServerEvents {
  create_room: (ack: (result: CreateAck) => void) => void;
  join_room: (payload: { roomCode: string }, ack: (result: JoinAck) => void) => void;
  reconnect_room: (
    payload: { roomCode: string; playerId: string },
    ack: (result: JoinAck) => void,
  ) => void;
  submit_board: (payload: SubmitBoardPayload, ack: (result: ActionAck) => void) => void;
  fire_shot: (
    payload: { roomCode: string; x: number; y: number },
    ack: (result: ActionAck) => void,
  ) => void;
  leave_room: () => void;
  rematch: (ack: (result: ActionAck) => void) => void;
  get_public_stats: (ack?: (stats: PublicStats) => void) => void;
}

type MultiplayerSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

function readStoredRoom(): StoredRoom | null {
  try {
    const raw = window.sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredRoom>;
    if (typeof parsed.roomCode !== 'string' || typeof parsed.playerId !== 'string') return null;
    return { roomCode: parsed.roomCode, playerId: parsed.playerId };
  } catch {
    return null;
  }
}

function writeStoredRoom(room: StoredRoom | null): void {
  try {
    if (room) window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(room));
    else window.sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // Storage can be unavailable in private modes; reconnecting is best-effort.
  }
}

export function useMultiplayer() {
  const socketRef = useRef<MultiplayerSocket | null>(null);
  const viewRef = useRef<RoomView | null>(null);

  const [view, setView] = useState<RoomView | null>(null);
  const [activeRooms, setActiveRooms] = useState<number>(0);
  const [turnEndsAt, setTurnEndsAt] = useState<number | null>(null);
  const [connected, setConnected] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const updateView = useCallback((next: RoomView | null) => {
    viewRef.current = next;
    setView(next);
    if (!next) setTurnEndsAt(null);
  }, []);

  const clearRoom = useCallback(() => {
    writeStoredRoom(null);
    updateView(null);
    setPending(false);
  }, [updateView]);

  useEffect(() => {
    const socket: MultiplayerSocket = io(SERVER_URL, {
      transports: ['websocket', 'polling'],
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setConnected(true);
      socket.emit('get_public_stats', (stats) => setActiveRooms(stats.activeRooms));

      // A page reload inside the 30s grace window rejoins the same room.
      const stored = readStoredRoom();
      if (!stored) return;
      socket.emit('reconnect_room', stored, (result) => {
        if (!result.success) {
          writeStoredRoom(null);
          updateView(null);
        }
      });
    });

    socket.on('disconnect', () => setConnected(false));

    socket.on('connect_error', () => {
      setConnected(false);
      setError(`Could not reach the game server at ${SERVER_URL}.`);
    });

    socket.on('room_update', (next) => {
      updateView(next);
      // Keep the reconnect identity paired with the current room code.
      const stored = readStoredRoom();
      if (stored) writeStoredRoom({ roomCode: next.code, playerId: stored.playerId });
    });

    socket.on('room_closed', ({ message }) => {
      clearRoom();
      setError(message);
    });

    socket.on('public_stats', (stats) => setActiveRooms(stats.activeRooms));

    socket.on('turn_timer', ({ endsAt }) => setTurnEndsAt(endsAt));

    return () => {
      socket.removeAllListeners();
      socket.disconnect();
      socketRef.current = null;
    };
  }, [clearRoom, updateView]);

  const createRoom = useCallback(() => {
    const socket = socketRef.current;
    if (!socket?.connected || pending) return;
    setPending(true);
    setError(null);
    socket.emit('create_room', (result) => {
      setPending(false);
      if (result.ok && result.roomCode && result.playerId) {
        writeStoredRoom({ roomCode: result.roomCode, playerId: result.playerId });
      } else {
        setError(result.error ?? 'Could not create a room.');
      }
    });
  }, [pending]);

  const joinRoom = useCallback(
    (codeInput: string): boolean => {
      const code = normalizeRoomCode(codeInput);
      if (!code) {
        setError('Enter a valid 5-character room code.');
        return false;
      }

      const socket = socketRef.current;
      if (!socket?.connected) {
        setError('Not connected to the game server.');
        return false;
      }

      setPending(true);
      setError(null);
      socket.emit('join_room', { roomCode: code }, (result) => {
        setPending(false);
        if (result.success && result.roomCode && result.playerId) {
          writeStoredRoom({ roomCode: result.roomCode, playerId: result.playerId });
        } else {
          setError(result.message || 'Could not join that room.');
        }
      });
      return true;
    },
    [],
  );

  const submitBoard = useCallback((ships: ShipPlacement[]) => {
    const socket = socketRef.current;
    if (!socket?.connected || !viewRef.current) return;
    setPending(true);
    socket.emit('submit_board', { ships }, (result) => {
      setPending(false);
      if (!result.ok) setError(result.error ?? 'Those ship positions could not be used.');
      else setError(null);
    });
  }, []);

  const fire = useCallback((row: number, col: number) => {
    const socket = socketRef.current;
    const current = viewRef.current;
    if (!socket?.connected || !current) return;
    if (current.state !== 'PLAYING' || current.turn !== current.you) return;

    setPending(true);
    socket.emit('fire_shot', { roomCode: current.code, x: col, y: row }, (result) => {
      setPending(false);
      if (!result.ok) setError(result.error ?? 'That shot could not be fired.');
      else setError(null);
    });
  }, []);

  const leaveRoom = useCallback(() => {
    const socket = socketRef.current;
    if (socket?.connected) socket.emit('leave_room');
    clearRoom();
    setError(null);
  }, [clearRoom]);

  const rematch = useCallback(() => {
    const socket = socketRef.current;
    if (!socket?.connected) return;
    setPending(true);
    socket.emit('rematch', (result) => {
      setPending(false);
      if (!result.ok) setError(result.error ?? 'Could not start another game.');
    });
  }, []);

  return {
    view,
    turnEndsAt,
    activeRooms,
    connected,
    pending,
    error,
    createRoom,
    joinRoom,
    submitBoard,
    fire,
    leaveRoom,
    rematch,
    dismissError: () => setError(null),
  };
}
