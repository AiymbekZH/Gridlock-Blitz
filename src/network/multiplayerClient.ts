import Peer, { DataConnection } from 'peerjs';
import { Faction, GAME_CONSTANTS, GameEngine, GameEvent, GameStateSnapshot, getMapByIdOrSeed } from '../core';
import {
  ClientToServerMessage,
  generateRoomCode,
  normalizeRoomCode,
  ServerToClientMessage,
  TransportKind,
  TransportPreference,
} from './protocol';

const PEER_ID_PREFIX = 'gridlock-blitz-v1-room-';

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:global.stun.twilio.com:3478' },
];

export interface LobbySnapshot {
  roomCode: string;
  role: Faction;
  mapId: string;
  opponentConnected: boolean;
  status: 'CONNECTING' | 'WAITING' | 'READY' | 'IN_MATCH';
  transport: TransportKind;
}

export interface MultiplayerCallbacks {
  onLobbyUpdate: (lobby: LobbySnapshot) => void;
  onMatchStarted: (info: {
    roomCode: string;
    role: Faction;
    mapId: string;
    snapshot: GameStateSnapshot;
    transport: TransportKind;
  }) => void;
  onStateSync: (snapshot: GameStateSnapshot, events: GameEvent[]) => void;
  onOpponentLeft: (message: string) => void;
  onError: (message: string) => void;
  onLatencyUpdate: (rttMs: number) => void;
}

function getDefaultWsUrl(): string | null {
  const envUrl = import.meta.env.VITE_WS_URL as string | undefined;
  if (envUrl && envUrl.trim().length > 0) return envUrl.trim();
  const host = window.location.hostname.toLowerCase();
  // Skip futile WebSocket probes on known pure-static game hosts (itch.io, GitHub Pages, Vercel, Netlify)
  if (
    host.endsWith('.itch.zone') ||
    host.endsWith('.itch.io') ||
    host.endsWith('.github.io') ||
    host.endsWith('.vercel.app') ||
    host.endsWith('.netlify.app') ||
    window.location.protocol === 'file:'
  ) {
    return null;
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws`;
}

export class MultiplayerClient {
  private callbacks: MultiplayerCallbacks;
  private transport: TransportKind | null = null;
  private role: Faction = 'P1';
  private roomCode = '';
  private mapId = 'iron-corridor';

  // WebSocket fields
  private ws: WebSocket | null = null;
  private pingInterval: ReturnType<typeof setInterval> | null = null;

  // WebRTC P2P fields
  private peer: Peer | null = null;
  private p2pConn: DataConnection | null = null;
  private hostEngine: GameEngine | null = null;
  private hostTickTimer: ReturnType<typeof setInterval> | null = null;

  constructor(callbacks: MultiplayerCallbacks) {
    this.callbacks = callbacks;
  }

  disconnect(): void {
    if (this.pingInterval) {
      clearInterval(this.pingInterval);
      this.pingInterval = null;
    }
    if (this.hostTickTimer) {
      clearInterval(this.hostTickTimer);
      this.hostTickTimer = null;
    }
    this.hostEngine = null;

    if (this.ws) {
      this.ws.onclose = null;
      this.ws.onerror = null;
      this.ws.onmessage = null;
      try {
        this.ws.close();
      } catch {
        // Ignore close error
      }
      this.ws = null;
    }

    if (this.p2pConn) {
      try {
        this.p2pConn.close();
      } catch {
        // Ignore
      }
      this.p2pConn = null;
    }

    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // Ignore
      }
      this.peer = null;
    }

    this.transport = null;
  }

  async createRoom(mapId: string, preference: TransportPreference = 'AUTO'): Promise<void> {
    this.disconnect();
    this.mapId = mapId;

    if (preference === 'WS' || preference === 'AUTO') {
      const wsConnected = await this.tryConnectWebSocket();
      if (wsConnected) {
        this.transport = 'WS_SERVER';
        this.sendWs({ type: 'CREATE_ROOM', mapId });
        return;
      }
      if (preference === 'WS') {
        this.callbacks.onError('Authoritative WebSocket server unreachable. Switch transport to AUTO or P2P.');
        return;
      }
    }

    await this.createP2PHostRoom(mapId);
  }

  async joinRoom(rawCode: string, preference: TransportPreference = 'AUTO'): Promise<void> {
    this.disconnect();
    const code = normalizeRoomCode(rawCode);
    if (code.length !== 4) {
      this.callbacks.onError('Enter a valid 4-character tactical room code.');
      return;
    }

    if (preference === 'WS' || preference === 'AUTO') {
      const wsConnected = await this.tryConnectWebSocket(preference === 'AUTO' ? code : undefined);
      if (wsConnected) {
        this.transport = 'WS_SERVER';
        this.sendWs({ type: 'JOIN_ROOM', roomCode: code });
        return;
      }
      if (preference === 'WS') {
        this.callbacks.onError('Authoritative WebSocket server unreachable.');
        return;
      }
    }

    await this.joinP2PGuestRoom(code);
  }

  selectMap(mapId: string): void {
    this.mapId = mapId;
    if (this.transport === 'WS_SERVER') {
      this.sendWs({ type: 'SELECT_MAP', mapId });
    } else if (this.transport === 'WEBRTC_P2P' && this.role === 'P1') {
      this.broadcastP2PLobbyState();
    }
  }

  startMatch(mapId?: string): void {
    if (mapId) this.mapId = mapId;
    if (this.transport === 'WS_SERVER') {
      this.sendWs({ type: 'START_MATCH', mapId: this.mapId });
    } else if (this.transport === 'WEBRTC_P2P') {
      if (this.role === 'P1') {
        this.startP2PHostMatch();
      } else {
        this.sendP2P({ type: 'START_MATCH', mapId: this.mapId });
      }
    }
  }

  sendDispatch(sourceIds: number[], targetId: number, ratio: number): void {
    if (this.transport === 'WS_SERVER') {
      this.sendWs({ type: 'DISPATCH', sourceIds, targetId, ratio });
    } else if (this.transport === 'WEBRTC_P2P') {
      if (this.role === 'P1' && this.hostEngine) {
        this.hostEngine.issueCommand({
          actor: 'P1',
          sourceIds,
          targetId,
          ratio,
        });
      } else {
        this.sendP2P({ type: 'DISPATCH', sourceIds, targetId, ratio });
      }
    }
  }

  forfeit(): void {
    if (this.transport === 'WS_SERVER') {
      this.sendWs({ type: 'FORFEIT' });
    } else if (this.transport === 'WEBRTC_P2P') {
      if (this.role === 'P1' && this.hostEngine) {
        this.hostEngine.forfeit('P1');
        this.syncP2PHostState(this.hostEngine.drainEvents());
        this.stopP2PHostLoop();
      } else {
        this.sendP2P({ type: 'FORFEIT' });
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Authoritative WebSocket Transport
  // ---------------------------------------------------------------------------
  private tryConnectWebSocket(autoFallbackJoinCode?: string): Promise<boolean> {
    const url = getDefaultWsUrl();
    if (!url) return Promise.resolve(false);
    return new Promise((resolve) => {
      let settled = false;
      let ws: WebSocket;
      try {
        ws = new WebSocket(url);
      } catch {
        resolve(false);
        return;
      }

      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          try {
            ws.close();
          } catch {
            // Ignore
          }
          resolve(false);
        }
      }, 1150);

      ws.onopen = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        this.ws = ws;
        this.attachWsHandlers(ws, autoFallbackJoinCode);
        resolve(true);
      };

      ws.onerror = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(false);
      };
    });
  }

  private attachWsHandlers(ws: WebSocket, autoFallbackJoinCode?: string): void {
    let fallbackEligible = Boolean(autoFallbackJoinCode);

    ws.onmessage = (ev) => {
      let msg: ServerToClientMessage;
      try {
        msg = JSON.parse(String(ev.data)) as ServerToClientMessage;
      } catch {
        return;
      }

      // If in AUTO mode and room isn't on local WS server, transparently try global WebRTC P2P!
      if (
        fallbackEligible &&
        autoFallbackJoinCode &&
        msg.type === 'ROOM_ERROR' &&
        msg.message.includes('not found')
      ) {
        fallbackEligible = false;
        void this.joinP2PGuestRoom(autoFallbackJoinCode);
        return;
      }

      fallbackEligible = false;
      this.handleServerMessage(msg, 'WS_SERVER');
    };

    ws.onclose = () => {
      if (this.transport === 'WS_SERVER') {
        this.callbacks.onOpponentLeft('Disconnected from authoritative room server.');
      }
    };

    this.pingInterval = setInterval(() => {
      this.sendWs({ type: 'PING', sentAt: performance.now() });
    }, 2500);
  }

  private sendWs(msg: ClientToServerMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  // ---------------------------------------------------------------------------
  // WebRTC P2P Transport (PeerJS over public signaling + Google STUN)
  // ---------------------------------------------------------------------------
  private createP2PHostRoom(mapId: string, attempt = 0): Promise<void> {
    return new Promise((resolve) => {
      const code = generateRoomCode();
      const peerId = `${PEER_ID_PREFIX}${code}`;
      const peer = new Peer(peerId, { config: { iceServers: ICE_SERVERS } });

      peer.on('open', () => {
        this.peer = peer;
        this.transport = 'WEBRTC_P2P';
        this.role = 'P1';
        this.roomCode = code;
        this.mapId = mapId;

        this.callbacks.onLobbyUpdate({
          roomCode: code,
          role: 'P1',
          mapId,
          opponentConnected: false,
          status: 'WAITING',
          transport: 'WEBRTC_P2P',
        });
        resolve();
      });

      peer.on('connection', (conn) => {
        if (this.p2pConn && this.p2pConn.open) {
          conn.on('open', () => {
            conn.send({
              type: 'ROOM_ERROR',
              message: `Room [${code}] is already full.`,
            } satisfies ServerToClientMessage);
            setTimeout(() => conn.close(), 250);
          });
          return;
        }

        this.p2pConn = conn;
        conn.on('open', () => {
          this.broadcastP2PLobbyState();
        });

        conn.on('data', (raw) => {
          this.handleP2PClientCommand(raw as ClientToServerMessage);
        });

        conn.on('close', () => {
          this.p2pConn = null;
          if (this.hostEngine && this.hostEngine.status === 'RUNNING') {
            this.hostEngine.forfeit('P2');
            this.syncP2PHostState(this.hostEngine.drainEvents());
            this.stopP2PHostLoop();
          }
          this.callbacks.onOpponentLeft('Opponent disconnected from P2P link.');
          this.broadcastP2PLobbyState();
        });
      });

      peer.on('error', (err) => {
        if (err.type === 'unavailable-id' && attempt < 3) {
          peer.destroy();
          void this.createP2PHostRoom(mapId, attempt + 1).then(resolve);
          return;
        }
        this.callbacks.onError(`P2P Signaling Error: ${err.message}`);
        resolve();
      });
    });
  }

  private joinP2PGuestRoom(code: string): Promise<void> {
    return new Promise((resolve) => {
      this.disconnect();
      const peer = new Peer({ config: { iceServers: ICE_SERVERS } });
      let connected = false;

      const timeout = setTimeout(() => {
        if (!connected) {
          this.callbacks.onError(`Could not reach Room [${code}]. Verify the 4-character code.`);
          this.disconnect();
          resolve();
        }
      }, 8500);

      peer.on('open', () => {
        this.peer = peer;
        this.transport = 'WEBRTC_P2P';
        this.role = 'P2';
        this.roomCode = code;

        const conn = peer.connect(`${PEER_ID_PREFIX}${code}`, { reliable: true });
        this.p2pConn = conn;

        conn.on('open', () => {
          connected = true;
          clearTimeout(timeout);
          this.pingInterval = setInterval(() => {
            this.sendP2P({ type: 'PING', sentAt: performance.now() });
          }, 2500);
          resolve();
        });

        conn.on('data', (raw) => {
          this.handleServerMessage(raw as ServerToClientMessage, 'WEBRTC_P2P');
        });

        conn.on('close', () => {
          this.callbacks.onOpponentLeft('Host closed the tactical room.');
        });

        conn.on('error', (err) => {
          clearTimeout(timeout);
          this.callbacks.onError(`P2P Link Error: ${err.message}`);
          resolve();
        });
      });

      peer.on('error', (err) => {
        clearTimeout(timeout);
        if (err.type === 'peer-unavailable') {
          this.callbacks.onError(`Room [${code}] not found or host is offline.`);
        } else {
          this.callbacks.onError(`Network error: ${err.message}`);
        }
        resolve();
      });
    });
  }

  private sendP2P(msg: ClientToServerMessage | ServerToClientMessage): void {
    if (this.p2pConn && this.p2pConn.open) {
      this.p2pConn.send(msg);
    }
  }

  private broadcastP2PLobbyState(): void {
    const connected = Boolean(this.p2pConn && this.p2pConn.open);
    const status =
      this.hostEngine && this.hostEngine.status === 'RUNNING'
        ? 'IN_MATCH'
        : connected
          ? 'READY'
          : 'WAITING';

    this.callbacks.onLobbyUpdate({
      roomCode: this.roomCode,
      role: 'P1',
      mapId: this.mapId,
      opponentConnected: connected,
      status,
      transport: 'WEBRTC_P2P',
    });

    if (connected) {
      this.sendP2P({
        type: 'LOBBY_STATE',
        roomCode: this.roomCode,
        role: 'P2',
        mapId: this.mapId,
        opponentConnected: true,
        status,
      });
    }
  }

  private handleP2PClientCommand(msg: ClientToServerMessage): void {
    switch (msg.type) {
      case 'PING':
        this.sendP2P({ type: 'PONG', sentAt: msg.sentAt });
        break;
      case 'DISPATCH':
        if (this.hostEngine && this.hostEngine.status === 'RUNNING') {
          this.hostEngine.issueCommand({
            actor: 'P2',
            sourceIds: msg.sourceIds,
            targetId: msg.targetId,
            ratio: msg.ratio,
          });
        }
        break;
      case 'START_MATCH':
        if (this.p2pConn && this.p2pConn.open) {
          this.startP2PHostMatch();
        }
        break;
      case 'FORFEIT':
        if (this.hostEngine && this.hostEngine.status === 'RUNNING') {
          this.hostEngine.forfeit('P2');
          this.syncP2PHostState(this.hostEngine.drainEvents());
          this.stopP2PHostLoop();
        }
        break;
    }
  }

  private startP2PHostMatch(): void {
    if (!this.p2pConn || !this.p2pConn.open) {
      this.callbacks.onError('Waiting for opponent connection before starting match.');
      return;
    }

    this.stopP2PHostLoop();
    const mapDef = getMapByIdOrSeed(this.mapId);
    this.hostEngine = new GameEngine(mapDef);
    const snap = this.hostEngine.getSnapshot();

    this.callbacks.onMatchStarted({
      roomCode: this.roomCode,
      role: 'P1',
      mapId: this.mapId,
      snapshot: snap,
      transport: 'WEBRTC_P2P',
    });

    this.sendP2P({
      type: 'MATCH_STARTED',
      roomCode: this.roomCode,
      role: 'P2',
      mapId: this.mapId,
      snapshot: snap,
    });

    const intervalMs = Math.round(1000 / GAME_CONSTANTS.TICK_RATE);
    this.hostTickTimer = setInterval(() => {
      if (!this.hostEngine) return;
      const preEvents = this.hostEngine.drainEvents();
      const tickEvents = this.hostEngine.step();
      const allEvents = [...preEvents, ...tickEvents];
      this.syncP2PHostState(allEvents);

      if (this.hostEngine.status === 'FINISHED') {
        this.stopP2PHostLoop();
      }
    }, intervalMs);
  }

  private syncP2PHostState(events: GameEvent[]): void {
    if (!this.hostEngine) return;
    const snap = this.hostEngine.getSnapshot();
    this.callbacks.onStateSync(snap, events);
    this.sendP2P({
      type: 'STATE_SYNC',
      snapshot: snap,
      events,
    });
  }

  private stopP2PHostLoop(): void {
    if (this.hostTickTimer) {
      clearInterval(this.hostTickTimer);
      this.hostTickTimer = null;
    }
  }

  private handleServerMessage(msg: ServerToClientMessage, transport: TransportKind): void {
    switch (msg.type) {
      case 'PONG': {
        const rtt = Math.max(1, Math.round(performance.now() - msg.sentAt));
        this.callbacks.onLatencyUpdate(rtt);
        break;
      }
      case 'LOBBY_STATE': {
        this.role = msg.role;
        this.roomCode = msg.roomCode;
        this.mapId = msg.mapId;
        this.callbacks.onLobbyUpdate({
          roomCode: msg.roomCode,
          role: msg.role,
          mapId: msg.mapId,
          opponentConnected: msg.opponentConnected,
          status: msg.status,
          transport,
        });
        break;
      }
      case 'MATCH_STARTED': {
        this.role = msg.role;
        this.roomCode = msg.roomCode;
        this.mapId = msg.mapId;
        this.callbacks.onMatchStarted({
          roomCode: msg.roomCode,
          role: msg.role,
          mapId: msg.mapId,
          snapshot: msg.snapshot,
          transport,
        });
        break;
      }
      case 'STATE_SYNC': {
        this.callbacks.onStateSync(msg.snapshot, msg.events);
        break;
      }
      case 'OPPONENT_LEFT': {
        this.callbacks.onOpponentLeft(msg.message);
        break;
      }
      case 'ROOM_ERROR': {
        this.callbacks.onError(msg.message);
        break;
      }
    }
  }
}
