import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocket, WebSocketServer } from 'ws';
import {
  allowJarvisRequest,
  generateJarvisReply,
  JarvisChatError,
} from './src/server/jarvisChat';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type PlayerSymbol = 'X' | 'O';
type CellValue = PlayerSymbol | null;
type RoomStatus = 'waiting' | 'playing' | 'finished';

interface RoomPlayer {
  id: string;
  name: string;
  symbol: PlayerSymbol;
  socket: WebSocket;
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
    players: {
      X: room.players.X ? { name: room.players.X.name, symbol: 'X' as const } : null,
      O: room.players.O ? { name: room.players.O.name, symbol: 'O' as const } : null,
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
  if (room.players.X) {
    sendJson(room.players.X.socket, {
      type: 'room:state',
      yourSymbol: 'X',
      room: state,
    });
  }
  if (room.players.O) {
    sendJson(room.players.O.socket, {
      type: 'room:state',
      yourSymbol: 'O',
      room: state,
    });
  }
}

function detachSocketFromRooms(socket: WebSocket) {
  for (const [code, room] of rooms.entries()) {
    let changed = false;
    if (room.players.X?.socket === socket) {
      room.players.X = null;
      room.notice = 'Player X left the room.';
      changed = true;
    }
    if (room.players.O?.socket === socket) {
      room.players.O = null;
      room.notice = 'Player O left the room.';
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
        detachSocketFromRooms(socket);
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
          players: {
            X: { id: clientId, name: playerName, symbol: 'X', socket },
            O: null,
          },
          notice: 'Share the room code with Player 2 to begin.',
          createdAt: Date.now(),
        };
        rooms.set(code, room);
        broadcastRoom(room);
        return;
      }

      if (type === 'room:join') {
        const rawCode = String(msg.roomCode ?? '').trim().toUpperCase();
        const playerName = String(msg.playerName ?? 'Player O').trim().slice(0, 24) || 'Player O';
        const room = rooms.get(rawCode);

        if (!room) {
          sendJson(socket, {
            type: 'room:error',
            message: `Room "${rawCode}" was not found. Check the 6-character code.`,
          });
          return;
        }

        if (room.players.X?.socket === socket || room.players.O?.socket === socket) {
          broadcastRoom(room);
          return;
        }

        detachSocketFromRooms(socket);

        if (!room.players.O) {
          room.players.O = { id: clientId, name: playerName, symbol: 'O', socket };
          room.status = room.players.X ? (room.winner ? 'finished' : 'playing') : 'waiting';
          room.notice = room.players.X
            ? `${playerName} joined as O. Match is live!`
            : 'Waiting for Player X.';
          broadcastRoom(room);
          return;
        }

        if (!room.players.X) {
          room.players.X = { id: clientId, name: playerName, symbol: 'X', socket };
          room.status = room.players.O ? (room.winner ? 'finished' : 'playing') : 'waiting';
          room.notice = `${playerName} joined as X. Match is live!`;
          broadcastRoom(room);
          return;
        }

        sendJson(socket, {
          type: 'room:error',
          message: `Room "${rawCode}" already has two active players.`,
        });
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

        if (room.status !== 'playing' || !room.players.X || !room.players.O) {
          sendJson(socket, { type: 'room:error', message: 'Both players must be connected to play.' });
          return;
        }

        const senderSymbol: PlayerSymbol | null =
          room.players.X.socket === socket
            ? 'X'
            : room.players.O.socket === socket
            ? 'O'
            : null;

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
        if (!room || !room.players.X || !room.players.O) return;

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
        detachSocketFromRooms(socket);
      }
    });

    socket.on('close', () => {
      detachSocketFromRooms(socket);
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

  const PORT = 3000;
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`NEXUS GAMING server listening on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
