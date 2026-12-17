import { Faction, GameEvent, GameStateSnapshot } from '../core';

export type TransportKind = 'WS_SERVER' | 'WEBRTC_P2P';
export type TransportPreference = 'AUTO' | 'WS' | 'P2P';

export type ClientToServerMessage =
  | { type: 'CREATE_ROOM'; mapId: string; preferredCode?: string }
  | { type: 'JOIN_ROOM'; roomCode: string }
  | { type: 'SELECT_MAP'; mapId: string }
  | { type: 'START_MATCH'; mapId?: string }
  | { type: 'DISPATCH'; sourceIds: number[]; targetId: number; ratio: number }
  | { type: 'FORFEIT' }
  | { type: 'PING'; sentAt: number };

export type ServerToClientMessage =
  | {
      type: 'LOBBY_STATE';
      roomCode: string;
      role: Faction;
      mapId: string;
      opponentConnected: boolean;
      status: 'WAITING' | 'READY' | 'IN_MATCH';
    }
  | {
      type: 'MATCH_STARTED';
      roomCode: string;
      role: Faction;
      mapId: string;
      snapshot: GameStateSnapshot;
    }
  | {
      type: 'STATE_SYNC';
      snapshot: GameStateSnapshot;
      events: GameEvent[];
    }
  | {
      type: 'OPPONENT_LEFT';
      message: string;
    }
  | {
      type: 'ROOM_ERROR';
      message: string;
    }
  | {
      type: 'PONG';
      sentAt: number;
    };

const ROOM_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateRoomCode(): string {
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += ROOM_CHARS[Math.floor(Math.random() * ROOM_CHARS.length)];
  }
  return code;
}

export function normalizeRoomCode(input: string): string {
  return input
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 4);
}
