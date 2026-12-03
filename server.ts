import 'dotenv/config';
import { randomBytes } from 'node:crypto';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocket, WebSocketServer } from 'ws';
import { isValidRoomCode } from './src/utils/roomCode';
import {
  allowJarvisRequest,
  generateJarvisReply,
  JarvisChatError,
} from './src/server/jarvisChat';
import { approveSquadRegistration } from './src/server/squadApproval';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type PlayerSymbol = 'X' | 'O';
type CellValue = PlayerSymbol | null;
type RoomStatus = 'waiting' | 'playing' | 'finished';

interface RoomPlayer {
  id: string;
  name: string;
  symbol: PlayerSymbol;
  socket: WebSocket | null;
  resumeToken: string;
}

interface RoomChatMessage {
  id: string;
  senderName: string;
  senderSymbol: PlayerSymbol;
  text: string;
  timestamp: number;
}

interface TicTacToeRoom {
  code: string;
  board: CellValue[];
  currentTurn: PlayerSymbol;
  startingTurn: PlayerSymbol;
  status: RoomStatus;
  winner: PlayerSymbol | 'draw' | null;
  winningLine: number[] | null;
  scores: {
    X: number;
    O: number;
    draws: number;
  };
  messages: RoomChatMessage[];
  players: {
    X: RoomPlayer | null;
    O: RoomPlayer | null;
  };
  notice: string | null;
  createdAt: number;
}

const WIN_LINES: number[][] = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

const rooms = new Map<string, TicTacToeRoom>();
const resumeTimers = new Map<string, ReturnType<typeof setTimeout>>();
let nextChatMessageId = 0;
const MAX_CHAT_MESSAGE_LENGTH = 300;
const MAX_ROOM_CHAT_MESSAGES = 50;
const CHAT_RATE_WINDOW_MS = 5_000;
const CHAT_RATE_LIMIT = 5;
const ROOM_RESUME_GRACE_MS = 60_000;

function createResumeToken(): string {
  return randomBytes(32).toString('base64url');
}

function getRoomPlayer(room: TicTacToeRoom, socket: WebSocket): RoomPlayer | null {
  if (room.players.X?.socket === socket) return room.players.X;
  if (room.players.O?.socket === socket) return room.players.O;
  return null;
}

function resumeTimerKey(roomCode: string, symbol: PlayerSymbol): string {
  return `${roomCode}:${symbol}`;
}

function clearResumeTimer(roomCode: string, symbol: PlayerSymbol) {
  const key = resumeTimerKey(roomCode, symbol);
  const timer = resumeTimers.get(key);
  if (timer) clearTimeout(timer);
  resumeTimers.delete(key);
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i += 1) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return rooms.has(code) ? generateRoomCode() : code;
}

function checkWinner(board: CellValue[]): {
  winner: PlayerSymbol | 'draw' | null;
  winningLine: number[] | null;
} {
  for (const line of WIN_LINES) {
    const [a, b, c] = line;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a], winningLine: line };
    }
  }
  if (board.every((cell) => cell !== null)) {
    return { winner: 'draw', winningLine: null };
  }
  return { winner: null, winningLine: null };
}

function serializeRoom(room: TicTacToeRoom) {
  return {
    code: room.code,
    board: room.board,
    currentTurn: room.currentTurn,
    status: room.status,
    winner: room.winner,
    winningLine: room.winningLine,
    scores: room.scores,
    notice: room.notice,
    messages: room.messages,
    players: {
      X: room.players.X
        ? { name: room.players.X.name, symbol: 'X' as const, online: Boolean(room.players.X.socket) }
        : null,
      O: room.players.O
        ? { name: room.players.O.name, symbol: 'O' as const, online: Boolean(room.players.O.socket) }
        : null,
    },
  };
}

function sendJson(socket: WebSocket, payload: unknown) {
  if (socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(payload));
  }
}

function broadcastRoom(room: TicTacToeRoom) {
  const state = serializeRoom(room);
  if (room.players.X?.socket) {
    sendJson(room.players.X.socket, {
      type: 'room:state',
      yourSymbol: 'X',
      room: state,
      resumeToken: room.players.X.resumeToken,
    });
  }
  if (room.players.O?.socket) {
    sendJson(room.players.O.socket, {
      type: 'room:state',
      yourSymbol: 'O',
      room: state,
      resumeToken: room.players.O.resumeToken,
    });
  }
}

function broadcastChatMessage(room: TicTacToeRoom, message: RoomChatMessage) {
  const payload = {
    type: 'chat:message',
    roomCode: room.code,
    chatMessage: message,
  };
  if (room.players.X?.socket) sendJson(room.players.X.socket, payload);
  if (room.players.O?.socket) sendJson(room.players.O.socket, payload);
}

function broadcastTypingState(
  room: TicTacToeRoom,
  sender: RoomPlayer,
  isTyping: boolean
) {
  const recipient =
    sender.symbol === 'X' ? room.players.O : room.players.X;
  if (recipient?.socket) {
    sendJson(recipient.socket, {
      type: 'chat:typing',
      roomCode: room.code,
      playerName: sender.name,
      playerSymbol: sender.symbol,
      isTyping,
    });
  }
}

function scheduleResumeExpiry(roomCode: string, player: RoomPlayer) {
  clearResumeTimer(roomCode, player.symbol);
  const key = resumeTimerKey(roomCode, player.symbol);
  const token = player.resumeToken;
  const timer = setTimeout(() => {
    resumeTimers.delete(key);
    const room = rooms.get(roomCode);
    const currentPlayer = room?.players[player.symbol];
    if (!room || !currentPlayer || currentPlayer.socket || currentPlayer.resumeToken !== token) {
      return;
    }

    room.players[player.symbol] = null;
    room.messages = [];
    room.status = 'waiting';
    room.notice = `Player ${player.symbol}'s reconnect window expired.`;
    if (!room.players.X && !room.players.O) {
      rooms.delete(roomCode);
    } else {
      broadcastRoom(room);
    }
  }, ROOM_RESUME_GRACE_MS);
  resumeTimers.set(key, timer);
}

function leaveSocketFromRooms(socket: WebSocket) {
  for (const [code, room] of rooms.entries()) {
    let changed = false;
    for (const symbol of ['X', 'O'] as const) {
      const player = room.players[symbol];
      if (player?.socket !== socket) continue;

      broadcastTypingState(room, player, false);
      clearResumeTimer(code, symbol);
      room.players[symbol] = null;
      room.messages = [];
      room.notice = `Player ${symbol} left the room.`;
      changed = true;
    }

    if (changed) {
      if (!room.players.X && !room.players.O) {
        rooms.delete(code);
      } else {
        room.status = 'waiting';
        broadcastRoom(room);
      }
    }
  }
}

function suspendSocketFromRooms(socket: WebSocket) {
  for (const [code, room] of rooms.entries()) {
    for (const symbol of ['X', 'O'] as const) {
      const player = room.players[symbol];
      if (player?.socket !== socket) continue;

      broadcastTypingState(room, player, false);
      player.socket = null;
      room.messages = [];
      room.status = 'waiting';
      room.notice = `Player ${symbol} disconnected. Reconnect within one minute.`;
      scheduleResumeExpiry(code, player);
      broadcastRoom(room);
    }
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '32kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', activeRooms: rooms.size });
  });

  app.post('/api/jarvis/chat', async (req, res) => {
    if (!allowJarvisRequest(req.ip ?? 'unknown')) {
      res.status(429).json({ error: 'Too many requests. Please wait a minute and try again.' });
      return;
    }

    try {
      const reply = await generateJarvisReply(req.body);
      res.setHeader('Cache-Control', 'no-store');
      res.json({ reply });
    } catch (error) {
      if (error instanceof JarvisChatError) {
        res.status(error.statusCode).json({ error: error.message });
        return;
      }
      console.error('JARVIS chat request failed.');
      res.status(500).json({ error: 'JARVIS could not answer right now. Please try again.' });
    }
  });

  app.post('/.netlify/functions/approve-registration', async (req, res) => {
    const token = req.header('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1] ?? '';
    const registrationId =
      typeof req.body?.registrationId === 'string' ? req.body.registrationId : '';
    const result = await approveSquadRegistration(registrationId, token);
    res.setHeader('Cache-Control', 'no-store');
    res.status(result.statusCode).json(result.body);
  });

  app.use((error: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (
      typeof error === 'object' &&
      error !== null &&
      'type' in error &&
      error.type === 'entity.too.large'
    ) {
      res.status(413).json({ error: 'Request is too large.' });
      return;
    }
    if (
      typeof error === 'object' &&
      error !== null &&
      'type' in error &&
      error.type === 'entity.parse.failed'
    ) {
      res.status(400).json({ error: 'Request body must be valid JSON.' });
      return;
    }
    next(error);
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (socket) => {
    const clientId = `cli_${Math.random().toString(36).slice(2, 10)}`;
    let chatWindowStartedAt = 0;
    let chatMessageCount = 0;

    socket.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString()) as Record<string, unknown>;
      } catch {
        sendJson(socket, { type: 'room:error', message: 'Invalid message payload.' });
        return;
      }

      const type = String(msg.type ?? '');

      if (type === 'room:create') {
        leaveSocketFromRooms(socket);
        const playerName = String(msg.playerName ?? 'Player X').trim().slice(0, 24) || 'Player X';
        const code = generateRoomCode();
        const room: TicTacToeRoom = {
          code,
          board: Array<CellValue>(9).fill(null),
          currentTurn: 'X',
          startingTurn: 'X',
          status: 'waiting',
          winner: null,
          winningLine: null,
          scores: { X: 0, O: 0, draws: 0 },
          messages: [],
          players: {
            X: {
              id: clientId,
              name: playerName,
              symbol: 'X',
              socket,
              resumeToken: createResumeToken(),
            },
            O: null,
          },
          notice: 'Share the room code with Player 2 to begin.',
          createdAt: Date.now(),
        };
        rooms.set(code, room);
        broadcastRoom(room);
        return;
      }

      if (type === 'room:resume') {
        const roomCode = String(msg.roomCode ?? '').trim().toUpperCase();
        const resumeToken = typeof msg.resumeToken === 'string' ? msg.resumeToken : '';
        const room = rooms.get(roomCode);
        const player =
          room?.players.X?.resumeToken === resumeToken
            ? room.players.X
            : room?.players.O?.resumeToken === resumeToken
            ? room.players.O
            : null;

        if (!room || !player || player.socket) {
          sendJson(socket, {
            type: 'room:error',
            errorCode: 'ROOM_RESUME_FAILED',
            roomCode,
            message: 'Room session expired. Join an available room or create a new one.',
          });
          return;
        }

        leaveSocketFromRooms(socket);
        clearResumeTimer(roomCode, player.symbol);
        player.id = clientId;
        player.socket = socket;
        player.resumeToken = createResumeToken();
        room.status =
          room.players.X?.socket && room.players.O?.socket
            ? room.winner
              ? 'finished'
              : 'playing'
            : 'waiting';
        room.notice = `${player.name} reconnected.`;
        broadcastRoom(room);
        return;
      }

      if (type === 'room:join') {
        const rawCode = String(msg.roomCode ?? '').trim().toUpperCase();
        const playerName = String(msg.playerName ?? 'Player O').trim().slice(0, 24) || 'Player O';
        if (!isValidRoomCode(rawCode)) {
          sendJson(socket, {
            type: 'room:error',
            message: 'Enter a valid 6-character room code.',
          });
          return;
        }
        const room = rooms.get(rawCode);

        if (!room) {
          sendJson(socket, {
            type: 'room:error',
            message: `Room "${rawCode}" was not found. Check the 6-character code.`,
          });
          return;
        }

        if (getRoomPlayer(room, socket)) {
          broadcastRoom(room);
          return;
        }

        const joiningSymbol = !room.players.O ? 'O' : !room.players.X ? 'X' : null;
        if (!joiningSymbol) {
          sendJson(socket, {
            type: 'room:error',
            message: `Room "${rawCode}" already has two active or reserved players.`,
          });
          return;
        }

        leaveSocketFromRooms(socket);
        const newPlayer: RoomPlayer = {
          id: clientId,
          name: playerName,
          symbol: joiningSymbol,
          socket,
          resumeToken: createResumeToken(),
        };
        room.players[joiningSymbol] = newPlayer;
        const otherPlayer = room.players[joiningSymbol === 'X' ? 'O' : 'X'];
        room.status =
          newPlayer.socket && otherPlayer?.socket
            ? room.winner
              ? 'finished'
              : 'playing'
            : 'waiting';
        room.notice = otherPlayer?.socket
          ? `${playerName} joined as ${joiningSymbol}. Match is live!`
          : `Share the room code with Player ${joiningSymbol === 'X' ? 'O' : 'X'} to begin.`;
        broadcastRoom(room);
        return;
      }

      if (type === 'chat:send') {
        const roomCode = String(msg.roomCode ?? '').trim().toUpperCase();
        const room = rooms.get(roomCode);
        const sender = room ? getRoomPlayer(room, socket) : null;

        if (!room || !sender) {
          sendJson(socket, {
            type: 'chat:error',
            message: 'You must be in this room to send a message.',
          });
          return;
        }

        if (typeof msg.message !== 'string') {
          sendJson(socket, {
            type: 'chat:error',
            message: 'Enter a message before sending.',
          });
          return;
        }

        const text = msg.message.trim();
        if (!text || text.length > MAX_CHAT_MESSAGE_LENGTH) {
          sendJson(socket, {
            type: 'chat:error',
            message: `Messages must be 1–${MAX_CHAT_MESSAGE_LENGTH} characters.`,
          });
          return;
        }

        const now = Date.now();
        if (now - chatWindowStartedAt >= CHAT_RATE_WINDOW_MS) {
          chatWindowStartedAt = now;
          chatMessageCount = 0;
        }
        if (chatMessageCount >= CHAT_RATE_LIMIT) {
          sendJson(socket, {
            type: 'chat:error',
            message: 'Chat rate limit reached. Wait a few seconds and try again.',
          });
          return;
        }
        chatMessageCount += 1;

        const chatMessage: RoomChatMessage = {
          id: `${room.code}-${++nextChatMessageId}`,
          senderName: sender.name,
          senderSymbol: sender.symbol,
          text,
          timestamp: now,
        };
        room.messages.push(chatMessage);
        if (room.messages.length > MAX_ROOM_CHAT_MESSAGES) {
          room.messages.shift();
        }
        broadcastChatMessage(room, chatMessage);
        return;
      }

      if (type === 'chat:typing') {
        const roomCode = String(msg.roomCode ?? '').trim().toUpperCase();
        const room = rooms.get(roomCode);
        const sender = room ? getRoomPlayer(room, socket) : null;
        if (!room || !sender || typeof msg.isTyping !== 'boolean') return;

        broadcastTypingState(room, sender, msg.isTyping);
        return;
      }

      if (type === 'room:move') {
        const rawCode = String(msg.roomCode ?? '').trim().toUpperCase();
        const index = Number(msg.index);
        const room = rooms.get(rawCode);

        if (!room) {
          sendJson(socket, { type: 'room:error', message: 'Room session expired.' });
          return;
        }

        if (
          room.status !== 'playing' ||
          !room.players.X?.socket ||
          !room.players.O?.socket
        ) {
          sendJson(socket, { type: 'room:error', message: 'Both players must be connected to play.' });
          return;
        }

        const sender = getRoomPlayer(room, socket);
        const senderSymbol = sender?.symbol ?? null;

        if (!senderSymbol || senderSymbol !== room.currentTurn) {
          sendJson(socket, { type: 'room:error', message: 'Wait for your turn.' });
          return;
        }

        if (!Number.isInteger(index) || index < 0 || index > 8 || room.board[index] !== null) {
          return;
        }

        room.board[index] = senderSymbol;
        room.notice = null;

        const outcome = checkWinner(room.board);
        if (outcome.winner) {
          room.winner = outcome.winner;
          room.winningLine = outcome.winningLine;
          room.status = 'finished';
          if (outcome.winner === 'draw') {
            room.scores.draws += 1;
          } else {
            room.scores[outcome.winner] += 1;
          }
        } else {
          room.currentTurn = senderSymbol === 'X' ? 'O' : 'X';
        }

        broadcastRoom(room);
        return;
      }

      if (type === 'room:rematch') {
        const rawCode = String(msg.roomCode ?? '').trim().toUpperCase();
        const room = rooms.get(rawCode);
        const sender = room ? getRoomPlayer(room, socket) : null;
        if (!room || !sender) {
          sendJson(socket, {
            type: 'room:error',
            message: 'Only players in this room can request a rematch.',
          });
          return;
        }
        if (
          room.status !== 'finished' ||
          !room.players.X?.socket ||
          !room.players.O?.socket
        ) {
          sendJson(socket, {
            type: 'room:error',
            message: 'A rematch is available after the current match ends.',
          });
          return;
        }

        room.board = Array<CellValue>(9).fill(null);
        room.winner = null;
        room.winningLine = null;
        room.startingTurn = room.startingTurn === 'X' ? 'O' : 'X';
        room.currentTurn = room.startingTurn;
        room.status = 'playing';
        room.notice = `New round started — ${room.currentTurn} opens.`;
        broadcastRoom(room);
        return;
      }

      if (type === 'room:leave') {
        leaveSocketFromRooms(socket);
      }
    });

    socket.on('close', () => {
      suspendSocketFromRooms(socket);
    });
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT ?? 3000);
  server.listen(port, '0.0.0.0', () => {
    console.log(`NEXUS GAMING server listening on port ${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
