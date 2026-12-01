import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { after, before, test } from 'node:test';
import WebSocket from 'ws';
import { isValidRoomCode } from '../src/utils/roomCode.ts';

interface RoomPlayer {
  name: string;
  symbol: 'X' | 'O';
  online: boolean;
}

interface RoomState {
  code: string;
  board: Array<'X' | 'O' | null>;
  currentTurn: 'X' | 'O';
  status: 'waiting' | 'playing' | 'finished';
  winner: 'X' | 'O' | 'draw' | null;
  messages: Array<{ text: string; senderName: string; timestamp: number }>;
  players: {
    X: RoomPlayer | null;
    O: RoomPlayer | null;
  };
}

interface ServerEvent {
  type: string;
  room?: RoomState;
  roomCode?: string;
  yourSymbol?: 'X' | 'O';
  resumeToken?: string;
  errorCode?: string;
  message?: string;
}

let serverProcess: ChildProcess;
let socketUrl = '';
const sockets: WebSocket[] = [];

async function findFreePort(): Promise<number> {
  const listener = createServer();
  await new Promise<void>((resolve, reject) => {
    listener.once('error', reject);
    listener.listen(0, '127.0.0.1', resolve);
  });
  const address = listener.address();
  if (!address || typeof address === 'string') {
    throw new Error('Could not allocate a test port.');
  }
  await new Promise<void>((resolve, reject) => {
    listener.close((error) => (error ? reject(error) : resolve()));
  });
  return address.port;
}

async function waitForServer(port: number): Promise<void> {
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    if (serverProcess.exitCode !== null) {
      throw new Error('WebSocket test server exited before becoming ready.');
    }
    try {
      const response = await fetch(`http://127.0.0.1:${port}/api/health`);
      if (response.ok) return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  throw new Error('WebSocket test server did not become ready.');
}

function waitForEvent(
  socket: WebSocket,
  type: string,
  predicate: (event: ServerEvent) => boolean = () => true
): Promise<ServerEvent> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error(`Timed out waiting for ${type}.`));
    }, 3_000);
    const onMessage = (raw: WebSocket.RawData) => {
      const event = JSON.parse(raw.toString()) as ServerEvent;
      if (event.type === type && predicate(event)) {
        cleanup();
        resolve(event);
      }
    };
    const onClose = () => {
      cleanup();
      reject(new Error(`Socket closed while waiting for ${type}.`));
    };
    const cleanup = () => {
      clearTimeout(timer);
      socket.off('message', onMessage);
      socket.off('close', onClose);
    };
    socket.on('message', onMessage);
    socket.on('close', onClose);
  });
}

async function openSocket(): Promise<WebSocket> {
  const socket = new WebSocket(socketUrl);
  sockets.push(socket);
  await new Promise<void>((resolve, reject) => {
    socket.once('open', resolve);
    socket.once('error', reject);
  });
  return socket;
}

function send(socket: WebSocket, payload: Record<string, unknown>) {
  socket.send(JSON.stringify(payload));
}

async function createRoom(socket: WebSocket, playerName: string) {
  const statePromise = waitForEvent(socket, 'room:state');
  send(socket, { type: 'room:create', playerName });
  return statePromise;
}

async function joinRoom(
  socket: WebSocket,
  roomCode: string,
  playerName: string
): Promise<ServerEvent> {
  const statePromise = waitForEvent(socket, 'room:state');
  send(socket, { type: 'room:join', roomCode, playerName });
  return statePromise;
}

async function move(
  playerX: WebSocket,
  playerO: WebSocket,
  socket: WebSocket,
  roomCode: string,
  index: number
): Promise<[ServerEvent, ServerEvent]> {
  const stateX = waitForEvent(playerX, 'room:state');
  const stateO = waitForEvent(playerO, 'room:state');
  send(socket, { type: 'room:move', roomCode, index });
  return Promise.all([stateX, stateO]);
}

before(async () => {
  const port = await findFreePort();
  socketUrl = `ws://127.0.0.1:${port}/ws`;
  serverProcess = spawn(
    process.execPath,
    ['--import', 'tsx', 'server.ts'],
    {
      cwd: process.cwd(),
      env: {
        ...process.env,
        NODE_ENV: 'production',
        PORT: String(port),
      },
      stdio: 'ignore',
    }
  );
  await waitForServer(port);
});

after(async () => {
  for (const socket of sockets) {
    if (socket.readyState !== WebSocket.CLOSED) socket.terminate();
  }
  if (serverProcess.exitCode === null) {
    serverProcess.kill('SIGTERM');
    await once(serverProcess, 'exit');
  }
});

test('room codes must use exactly six generated characters', () => {
  assert.equal(isValidRoomCode('ABCD23'), true);
  assert.equal(isValidRoomCode('ABCDE'), false);
  assert.equal(isValidRoomCode('ABCDEFG'), false);
  assert.equal(isValidRoomCode('ABCO23'), false);
  assert.equal(isValidRoomCode('ABCI23'), false);
});

test('only room players can rematch and a legal rematch still works', async () => {
  const playerX = await openSocket();
  const playerO = await openSocket();
  const outsider = await openSocket();
  const created = await createRoom(playerX, 'Player X');
  const roomCode = created.room?.code;
  assert.ok(roomCode);
  assert.equal(created.yourSymbol, 'X');
  assert.ok(created.resumeToken);

  const joinedX = waitForEvent(playerX, 'room:state');
  const joinedO = joinRoom(playerO, roomCode, 'Player O');
  await Promise.all([joinedX, joinedO]);

  const invalidCode = waitForEvent(outsider, 'room:error');
  send(outsider, { type: 'room:join', roomCode: roomCode.slice(0, 5), playerName: 'Guest' });
  assert.match((await invalidCode).message ?? '', /6-character/);
  const longCode = waitForEvent(outsider, 'room:error');
  send(outsider, { type: 'room:join', roomCode: `${roomCode}A`, playerName: 'Guest' });
  assert.match((await longCode).message ?? '', /6-character/);

  await move(playerX, playerO, playerX, roomCode, 0);
  const unauthorizedRematch = waitForEvent(outsider, 'room:error');
  send(outsider, { type: 'room:rematch', roomCode });
  assert.match((await unauthorizedRematch).message ?? '', /Only players/);

  await move(playerX, playerO, playerO, roomCode, 3);
  await move(playerX, playerO, playerX, roomCode, 1);
  await move(playerX, playerO, playerO, roomCode, 4);
  const [finishedX] = await move(playerX, playerO, playerX, roomCode, 2);
  assert.equal(finishedX.room?.status, 'finished');
  assert.equal(finishedX.room?.winner, 'X');

  const rematchX = waitForEvent(
    playerX,
    'room:state',
    (event) => event.room?.status === 'playing' && event.room.board.every((cell) => cell === null)
  );
  const rematchO = waitForEvent(
    playerO,
    'room:state',
    (event) => event.room?.status === 'playing' && event.room.board.every((cell) => cell === null)
  );
  send(playerX, { type: 'room:rematch', roomCode });
  const [nextRound] = await Promise.all([rematchX, rematchO]);
  assert.equal(nextRound.room?.currentTurn, 'O');
});

test('reconnect resumes the reserved player and replacements receive no prior chat', async () => {
  const playerX = await openSocket();
  const playerO = await openSocket();
  const replacement = await openSocket();
  const created = await createRoom(playerX, 'Player X');
  const roomCode = created.room?.code;
  const resumeToken = created.resumeToken;
  assert.ok(roomCode);
  assert.ok(resumeToken);

  const joinedX = waitForEvent(playerX, 'room:state');
  const joinedO = joinRoom(playerO, roomCode, 'Player O');
  await Promise.all([joinedX, joinedO]);

  const chatX = waitForEvent(playerX, 'chat:message');
  const chatO = waitForEvent(playerO, 'chat:message');
  send(playerX, { type: 'chat:send', roomCode, message: 'private room history' });
  await Promise.all([chatX, chatO]);

  const disconnectedState = waitForEvent(
    playerO,
    'room:state',
    (event) => event.room?.players.X?.online === false
  );
  playerX.terminate();
  const disconnected = await disconnectedState;
  assert.deepEqual(disconnected.room?.messages, []);

  const occupiedRoom = waitForEvent(replacement, 'room:error');
  send(replacement, { type: 'room:join', roomCode, playerName: 'Replacement' });
  assert.match((await occupiedRoom).message ?? '', /reserved players/);

  const resumedSocket = await openSocket();
  const resumedState = waitForEvent(resumedSocket, 'room:state');
  send(resumedSocket, { type: 'room:resume', roomCode, resumeToken });
  const resumed = await resumedState;
  assert.equal(resumed.yourSymbol, 'X');
  assert.notEqual(resumed.resumeToken, resumeToken);
  assert.deepEqual(resumed.room?.messages, []);
  assert.equal(resumed.room?.players.X?.online, true);

  const peerState = waitForEvent(
    playerO,
    'room:state',
    (event) => event.room?.board[0] === 'X'
  );
  send(resumedSocket, { type: 'room:move', roomCode, index: 0 });
  await peerState;

  const leftRoom = waitForEvent(
    playerO,
    'room:state',
    (event) => event.room?.players.X === null
  );
  send(resumedSocket, { type: 'room:leave' });
  await leftRoom;

  const replacementState = joinRoom(replacement, roomCode, 'Replacement');
  const replacementJoined = await replacementState;
  assert.equal(replacementJoined.yourSymbol, 'X');
  assert.deepEqual(replacementJoined.room?.messages, []);
});
