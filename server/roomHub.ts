import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocket, WebSocketServer } from 'ws';
import { Faction, GAME_CONSTANTS, GameEngine, getMapByIdOrSeed } from '../src/core';
import {
  ClientToServerMessage,
  generateRoomCode,
  normalizeRoomCode,
  ServerToClientMessage,
} from '../src/network/protocol';

interface RoomSession {
  code: string;
  mapId: string;
  players: Partial<Record<Faction, WebSocket>>;
  engine: GameEngine | null;
  tickTimer: ReturnType<typeof setInterval> | null;
  createdAt: number;
}

export class AuthoritativeRoomHub {
  private wss: WebSocketServer;
  private rooms = new Map<string, RoomSession>();
  private clientMembership = new Map<WebSocket, { code: string; role: Faction }>();

  constructor() {
    this.wss = new WebSocketServer({ noServer: true });
    this.wss.on('connection', (ws) => this.handleConnection(ws));
  }

  getActiveRoomCount(): number {
    return this.rooms.size;
  }

  handleUpgrade(req: IncomingMessage, socket: Duplex, head: Buffer): boolean {
    const url = req.url || '';
    if (!url.startsWith('/ws')) return false;
    this.wss.handleUpgrade(req, socket, head, (ws) => {
      this.wss.emit('connection', ws, req);
    });
    return true;
  }

  close(): void {
    for (const room of this.rooms.values()) {
      if (room.tickTimer) clearInterval(room.tickTimer);
    }
    this.rooms.clear();
    this.wss.close();
  }

  private send(ws: WebSocket | undefined, msg: ServerToClientMessage): void {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    ws.send(JSON.stringify(msg));
  }

  private handleConnection(ws: WebSocket): void {
    ws.on('message', (raw) => {
      let msg: ClientToServerMessage;
      try {
        msg = JSON.parse(raw.toString()) as ClientToServerMessage;
      } catch {
        this.send(ws, { type: 'ROOM_ERROR', message: 'Invalid command payload.' });
        return;
      }
      this.handleMessage(ws, msg);
    });

    ws.on('close', () => {
      this.removeClient(ws);
    });
  }

  private handleMessage(ws: WebSocket, msg: ClientToServerMessage): void {
    switch (msg.type) {
      case 'PING': {
        this.send(ws, { type: 'PONG', sentAt: msg.sentAt });
        return;
      }

      case 'CREATE_ROOM': {
        this.removeClient(ws);
        let code = msg.preferredCode ? normalizeRoomCode(msg.preferredCode) : '';
        if (code.length !== 4 || this.rooms.has(code)) {
          do {
            code = generateRoomCode();
          } while (this.rooms.has(code));
        }

        const room: RoomSession = {
          code,
          mapId: msg.mapId || 'iron-corridor',
          players: { P1: ws },
          engine: null,
          tickTimer: null,
          createdAt: Date.now(),
        };
        this.rooms.set(code, room);
        this.clientMembership.set(ws, { code, role: 'P1' });
        this.broadcastLobbyState(room);
        return;
      }

      case 'JOIN_ROOM': {
        this.removeClient(ws);
        const code = normalizeRoomCode(msg.roomCode);
        const room = this.rooms.get(code);
        if (!room) {
          this.send(ws, {
            type: 'ROOM_ERROR',
            message: `Room [${code || '????'}] not found on authoritative server.`,
          });
          return;
        }
        if (room.players.P1 && room.players.P2) {
          this.send(ws, {
            type: 'ROOM_ERROR',
            message: `Room [${code}] already has two commanders connected.`,
          });
          return;
        }

        const assignedRole: Faction = !room.players.P1 ? 'P1' : 'P2';
        room.players[assignedRole] = ws;
        this.clientMembership.set(ws, { code, role: assignedRole });
        this.broadcastLobbyState(room);
        return;
      }

      case 'SELECT_MAP': {
        const info = this.clientMembership.get(ws);
        if (!info) return;
        const room = this.rooms.get(info.code);
        if (!room || info.role !== 'P1') return;
        room.mapId = msg.mapId;
        this.broadcastLobbyState(room);
        return;
      }

      case 'START_MATCH': {
        const info = this.clientMembership.get(ws);
        if (!info) return;
        const room = this.rooms.get(info.code);
        if (!room) return;
        if (!room.players.P1 || !room.players.P2) {
          this.send(ws, {
            type: 'ROOM_ERROR',
            message: 'Waiting for opponent to join before launching match.',
          });
          return;
        }
        if (msg.mapId) {
          room.mapId = msg.mapId;
        }
        this.startAuthoritativeMatch(room);
        return;
      }

      case 'DISPATCH': {
        const info = this.clientMembership.get(ws);
        if (!info) return;
        const room = this.rooms.get(info.code);
        if (!room || !room.engine || room.engine.status !== 'RUNNING') return;
        room.engine.issueCommand({
          actor: info.role,
          sourceIds: msg.sourceIds,
          targetId: msg.targetId,
          ratio: msg.ratio,
        });
        return;
      }

      case 'FORFEIT': {
        const info = this.clientMembership.get(ws);
        if (!info) return;
        const room = this.rooms.get(info.code);
        if (!room || !room.engine || room.engine.status !== 'RUNNING') return;
        room.engine.forfeit(info.role);
        this.broadcastEngineStep(room, room.engine.drainEvents());
        this.stopRoomLoop(room);
        return;
      }
    }
  }

  private broadcastLobbyState(room: RoomSession): void {
    const bothPresent = Boolean(room.players.P1 && room.players.P2);
    const status = room.engine && room.engine.status === 'RUNNING'
      ? 'IN_MATCH'
      : bothPresent
        ? 'READY'
        : 'WAITING';

    for (const role of ['P1', 'P2'] as const) {
      const sock = room.players[role];
      if (sock) {
        this.send(sock, {
          type: 'LOBBY_STATE',
          roomCode: room.code,
          role,
          mapId: room.mapId,
          opponentConnected: bothPresent,
          status,
        });
      }
    }
  }

  private startAuthoritativeMatch(room: RoomSession): void {
    this.stopRoomLoop(room);
    const mapDef = getMapByIdOrSeed(room.mapId);
    room.engine = new GameEngine(mapDef);
    const initialSnap = room.engine.getSnapshot();

    for (const role of ['P1', 'P2'] as const) {
      this.send(room.players[role], {
        type: 'MATCH_STARTED',
        roomCode: room.code,
        role,
        mapId: room.mapId,
        snapshot: initialSnap,
      });
    }

    const intervalMs = Math.round(1000 / GAME_CONSTANTS.TICK_RATE);
    room.tickTimer = setInterval(() => {
      if (!room.engine) return;
      const preEvents = room.engine.drainEvents();
      const tickEvents = room.engine.step();
      const allEvents = [...preEvents, ...tickEvents];
      this.broadcastEngineStep(room, allEvents);

      if (room.engine.status === 'FINISHED') {
        this.stopRoomLoop(room);
      }
    }, intervalMs);
  }

  private broadcastEngineStep(room: RoomSession, events: ReturnType<GameEngine['step']>): void {
    if (!room.engine) return;
    const snapshot = room.engine.getSnapshot();
    const payload: ServerToClientMessage = {
      type: 'STATE_SYNC',
      snapshot,
      events,
    };
    this.send(room.players.P1, payload);
    this.send(room.players.P2, payload);
  }

  private stopRoomLoop(room: RoomSession): void {
    if (room.tickTimer) {
      clearInterval(room.tickTimer);
      room.tickTimer = null;
    }
  }

  private removeClient(ws: WebSocket): void {
    const info = this.clientMembership.get(ws);
    if (!info) return;
    this.clientMembership.delete(ws);

    const room = this.rooms.get(info.code);
    if (!room) return;

    delete room.players[info.role];

    const otherRole: Faction = info.role === 'P1' ? 'P2' : 'P1';
    const otherSock = room.players[otherRole];

    if (!otherSock) {
      this.stopRoomLoop(room);
      this.rooms.delete(room.code);
      return;
    }

    if (room.engine && room.engine.status === 'RUNNING') {
      room.engine.forfeit(info.role);
      this.broadcastEngineStep(room, room.engine.drainEvents());
      this.stopRoomLoop(room);
    }

    // Promote remaining player to P1 host if P1 disconnected in lobby
    if (otherRole === 'P2' && (!room.engine || room.engine.status === 'FINISHED')) {
      room.players.P1 = otherSock;
      delete room.players.P2;
      this.clientMembership.set(otherSock, { code: room.code, role: 'P1' });
    }

    this.send(otherSock, {
      type: 'OPPONENT_LEFT',
      message: 'Opponent disconnected from tactical link.',
    });
    this.broadcastLobbyState(room);
  }
}
