import { createServer, Server } from 'node:http';
import { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { AuthoritativeRoomHub } from '../server/roomHub';
import { ServerToClientMessage } from '../src/network/protocol';

describe('Authoritative 1v1 Multiplayer Room Server', () => {
  let httpServer: Server | null = null;
  let hub: AuthoritativeRoomHub | null = null;

  afterEach(async () => {
    hub?.close();
    hub = null;
    if (httpServer) {
      await new Promise<void>((resolve) => httpServer!.close(() => resolve()));
      httpServer = null;
    }
  });

  it('creates a 4-char room, pairs two players, runs authoritative match ticks, and processes dispatches', async () => {
    hub = new AuthoritativeRoomHub();
    httpServer = createServer();
    httpServer.on('upgrade', (req, socket, head) => {
      hub!.handleUpgrade(req, socket, head);
    });

    await new Promise<void>((resolve) => httpServer!.listen(0, '127.0.0.1', () => resolve()));
    const port = (httpServer.address() as AddressInfo).port;
    const wsUrl = `ws://127.0.0.1:${port}/ws`;

    const hostWs = new WebSocket(wsUrl);
    const guestWs = new WebSocket(wsUrl);

    const hostMessages: ServerToClientMessage[] = [];
    const guestMessages: ServerToClientMessage[] = [];

    const waitForMessage = (
      ws: WebSocket,
      bucket: ServerToClientMessage[],
      predicate: (m: ServerToClientMessage) => boolean,
    ) =>
      new Promise<ServerToClientMessage>((resolve, reject) => {
        const existing = bucket.find(predicate);
        if (existing) {
          resolve(existing);
          return;
        }
        const timer = setTimeout(() => reject(new Error('Timed out waiting for WS message')), 3000);
        const handler = (raw: Buffer) => {
          const parsed = JSON.parse(raw.toString()) as ServerToClientMessage;
          if (predicate(parsed)) {
            clearTimeout(timer);
            ws.off('message', handler);
            resolve(parsed);
          }
        };
        ws.on('message', handler);
      });

    hostWs.on('message', (raw) => hostMessages.push(JSON.parse(raw.toString())));
    guestWs.on('message', (raw) => guestMessages.push(JSON.parse(raw.toString())));

    await Promise.all([
      new Promise<void>((r) => hostWs.once('open', () => r())),
      new Promise<void>((r) => guestWs.once('open', () => r())),
    ]);

    // 1. Host creates room
    hostWs.send(JSON.stringify({ type: 'CREATE_ROOM', mapId: 'iron-corridor' }));
    const createdLobby = await waitForMessage(
      hostWs,
      hostMessages,
      (m) => m.type === 'LOBBY_STATE' && m.role === 'P1',
    );
    expect(createdLobby.type).toBe('LOBBY_STATE');
    const roomCode = createdLobby.type === 'LOBBY_STATE' ? createdLobby.roomCode : '';
    expect(roomCode).toHaveLength(4);

    // 2. Guest joins using the 4-character room code
    guestWs.send(JSON.stringify({ type: 'JOIN_ROOM', roomCode }));
    const guestLobby = await waitForMessage(
      guestWs,
      guestMessages,
      (m) => m.type === 'LOBBY_STATE' && m.role === 'P2' && m.opponentConnected,
    );
    expect(guestLobby.type).toBe('LOBBY_STATE');

    // 3. Host starts authoritative match
    hostWs.send(JSON.stringify({ type: 'START_MATCH', mapId: 'iron-corridor' }));
    await Promise.all([
      waitForMessage(hostWs, hostMessages, (m) => m.type === 'MATCH_STARTED'),
      waitForMessage(guestWs, guestMessages, (m) => m.type === 'MATCH_STARTED'),
    ]);

    // 4. Host dispatches troops from P1 HQ (node 0) -> node 2
    hostWs.send(
      JSON.stringify({
        type: 'DISPATCH',
        sourceIds: [0],
        targetId: 2,
        ratio: 0.5,
      }),
    );

    const synced = await waitForMessage(
      guestWs,
      guestMessages,
      (m) => m.type === 'STATE_SYNC' && m.snapshot.packets.length > 0,
    );

    expect(synced.type).toBe('STATE_SYNC');
    if (synced.type === 'STATE_SYNC') {
      expect(synced.snapshot.packets[0].owner).toBe('P1');
      expect(synced.snapshot.packets[0].fromId).toBe(0);
      expect(synced.snapshot.packets[0].toId).toBe(2);
    }

    hostWs.close();
    guestWs.close();
  });
});
