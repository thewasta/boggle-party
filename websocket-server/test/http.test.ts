import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { after, before, describe, it } from 'node:test';
import { createHttpServer } from '../src/http.js';
import { createWebSocketServer } from '../src/websocket.js';

// Characterization tests for the internal HTTP API (Next.js → WebSocket).
// They pin the observable contract across dependency upgrades (express, zod).

let server: Server;
let baseUrl: string;

before(async () => {
  createWebSocketServer(0); // initializes the Socket.io instance used by the API
  server = createHttpServer().listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

function postEmit(body: unknown, contentType = 'application/json') {
  return fetch(`${baseUrl}/emit`, {
    method: 'POST',
    headers: { 'content-type': contentType },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

describe('GET /health', () => {
  it('reports a healthy server with room and client counts', async () => {
    const res = await fetch(`${baseUrl}/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, 'healthy');
    assert.equal(typeof body.rooms, 'number');
    assert.equal(body.clients, 0);
    assert.equal(typeof body.timestamp, 'number');
  });
});

describe('POST /emit', () => {
  it('emits a valid event and reports delivery count', async () => {
    const res = await postEmit({
      channel: 'game-ABC123',
      event: 'player-left',
      data: { playerId: 'p1', playerName: 'Ana', totalPlayers: 1 },
    });
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { success: true, deliveredTo: 0 });
  });

  it('rejects a body missing required fields with 400 and issue details', async () => {
    const res = await postEmit({ event: 'player-left' });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.success, false);
    assert.equal(body.error, 'Invalid request body');
    assert.ok(Array.isArray(body.details));
    assert.ok(body.details.some((issue: { path: unknown[] }) => issue.path[0] === 'channel'));
  });

  it('rejects a request without a JSON body with 400', async () => {
    const res = await postEmit('not json', 'text/plain');
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.success, false);
    assert.equal(body.error, 'Invalid request body');
  });

  it('rejects malformed JSON with 400', async () => {
    const res = await postEmit('{"channel":', 'application/json');
    assert.equal(res.status, 400);
  });

  it('rejects event data that does not match the event schema', async () => {
    const res = await postEmit({
      channel: 'game-ABC123',
      event: 'player-left',
      data: { playerId: 'p1' },
    });
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), {
      success: false,
      error: 'Event data validation failed',
    });
  });

  it('accepts and coerces date fields in player payloads', async () => {
    const res = await postEmit({
      channel: 'game-ABC123',
      event: 'player-joined',
      data: {
        player: {
          id: 'p1',
          name: 'Ana',
          avatar: '🎮',
          isHost: true,
          score: 0,
          foundWords: [],
          createdAt: '2026-12-23T10:00:00.000Z',
        },
        totalPlayers: 1,
      },
    });
    assert.equal(res.status, 200);
  });

  it('still emits unknown event types', async () => {
    const res = await postEmit({ channel: 'game-ABC123', event: 'custom-event', data: {} });
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { success: true, deliveredTo: 0 });
  });
});
