import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  LogOut,
  RefreshCw,
  Send,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { soundFx } from '../../utils/soundFx';
import { isValidRoomCode } from '../../utils/roomCode';

type PlayerSymbol = 'X' | 'O';
type CellValue = PlayerSymbol | null;
type GameMode = 'online' | 'local';

interface RoomPlayerInfo {
  name: string;
  symbol: PlayerSymbol;
  online: boolean;
}

interface RoomChatMessage {
  id: string;
  senderName: string;
  senderSymbol: PlayerSymbol;
  text: string;
  timestamp: number;
}

interface OnlineRoomState {
  code: string;
  board: CellValue[];
  currentTurn: PlayerSymbol;
  status: 'waiting' | 'playing' | 'finished';
  winner: PlayerSymbol | 'draw' | null;
  winningLine: number[] | null;
  scores: { X: number; O: number; draws: number };
  notice: string | null;
  messages: RoomChatMessage[];
  players: {
    X: RoomPlayerInfo | null;
    O: RoomPlayerInfo | null;
  };
}

interface TicTacToeGameProps {
  defaultPlayerName?: string;
}

const MAX_CHAT_LENGTH = 300;
const MAX_VISIBLE_CHAT_MESSAGES = 50;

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

function evaluateLocalBoard(board: CellValue[]): {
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

function formatChatTimestamp(timestamp: number): string {
  return new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  }).format(timestamp);
}

export function TicTacToeGame({ defaultPlayerName = 'Player' }: TicTacToeGameProps) {
  const [mode, setMode] = useState<GameMode>('online');

  // Online WebSocket room state
  const wsRef = useRef<WebSocket | null>(null);
  const resumeSessionRef = useRef<{ roomCode: string; token: string } | null>(null);
  const yourSymbolRef = useRef<PlayerSymbol | null>(null);
  const [wsStatus, setWsStatus] = useState<'connecting' | 'connected' | 'disconnected'>('connecting');
  const [playerName, setPlayerName] = useState(defaultPlayerName);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [roomState, setRoomState] = useState<OnlineRoomState | null>(null);
  const [yourSymbol, setYourSymbol] = useState<PlayerSymbol | null>(null);
  const [onlineError, setOnlineError] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [chatDraft, setChatDraft] = useState('');
  const [chatError, setChatError] = useState('');
  const [typingPlayer, setTypingPlayer] = useState<{
    name: string;
    symbol: PlayerSymbol;
  } | null>(null);
  const chatMessagesEndRef = useRef<HTMLDivElement | null>(null);
  const chatTypingTimeoutRef = useRef<number | null>(null);
  const typingIndicatorTimeoutRef = useRef<number | null>(null);
  const isTypingRef = useRef(false);

  // Local 2-player pass-and-play state
  const [localBoard, setLocalBoard] = useState<CellValue[]>(Array(9).fill(null));
  const [localTurn, setLocalTurn] = useState<PlayerSymbol>('X');
  const [localStarting, setLocalStarting] = useState<PlayerSymbol>('X');
  const [localWinner, setLocalWinner] = useState<PlayerSymbol | 'draw' | null>(null);
  const [localWinLine, setLocalWinLine] = useState<number[] | null>(null);
  const [localScores, setLocalScores] = useState({ X: 0, O: 0, draws: 0 });

  const connectSocket = useCallback(() => {
    if (wsRef.current && (wsRef.current.readyState === WebSocket.OPEN || wsRef.current.readyState === WebSocket.CONNECTING)) {
      return;
    }

    setWsStatus('connecting');
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    const socket = new WebSocket(wsUrl);
    wsRef.current = socket;

    socket.onopen = () => {
      setWsStatus('connected');
      setOnlineError('');
      const resumeSession = resumeSessionRef.current;
      if (resumeSession) {
        socket.send(
          JSON.stringify({
            type: 'room:resume',
            roomCode: resumeSession.roomCode,
            resumeToken: resumeSession.token,
          })
        );
      }
    };

    socket.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data as string) as {
          type: string;
          room?: OnlineRoomState;
          yourSymbol?: PlayerSymbol;
          message?: string;
          roomCode?: string;
          chatMessage?: RoomChatMessage;
          playerName?: string;
          playerSymbol?: PlayerSymbol;
          isTyping?: boolean;
          resumeToken?: string;
          errorCode?: string;
        };

        if (data.type === 'room:state' && data.room) {
          if (data.resumeToken) {
            resumeSessionRef.current = {
              roomCode: data.room.code,
              token: data.resumeToken,
            };
          }
          setRoomState((prev) => {
            if (prev && data.room?.winner && !prev.winner) {
              if (data.room.winner === 'draw') {
                soundFx.move();
              } else {
                soundFx.win();
              }
            } else if (prev && data.room) {
              const prevCount = prev.board.filter(Boolean).length;
              const nextCount = data.room.board.filter(Boolean).length;
              if (nextCount > prevCount) soundFx.move();
            }
            return data.room ?? null;
          });
          if (data.yourSymbol) {
            setYourSymbol(data.yourSymbol);
            yourSymbolRef.current = data.yourSymbol;
          }
          setOnlineError('');
        } else if (data.type === 'room:error' && data.message) {
          if (data.errorCode === 'ROOM_RESUME_FAILED') {
            resumeSessionRef.current = null;
            yourSymbolRef.current = null;
            setRoomState(null);
            setYourSymbol(null);
            setChatDraft('');
            setChatError('');
          }
          setOnlineError(data.message);
        } else if (data.type === 'chat:message' && data.chatMessage) {
          const chatMessage = data.chatMessage;
          setRoomState((prev) => {
            if (!prev || prev.code !== data.roomCode) return prev;
            return {
              ...prev,
              messages: [...prev.messages, chatMessage].slice(
                -MAX_VISIBLE_CHAT_MESSAGES
              ),
            };
          });
          setChatError('');
        } else if (
          data.type === 'chat:typing' &&
          data.playerName &&
          data.playerSymbol
        ) {
          if (typingIndicatorTimeoutRef.current !== null) {
            window.clearTimeout(typingIndicatorTimeoutRef.current);
            typingIndicatorTimeoutRef.current = null;
          }

          if (data.isTyping) {
            setTypingPlayer({
              name: data.playerName,
              symbol: data.playerSymbol,
            });
            typingIndicatorTimeoutRef.current = window.setTimeout(() => {
              setTypingPlayer(null);
              typingIndicatorTimeoutRef.current = null;
            }, 2200);
          } else {
            setTypingPlayer(null);
          }
        } else if (data.type === 'chat:error' && data.message) {
          setChatError(data.message);
        }
      } catch {
        // Ignore malformed frame
      }
    };

    socket.onclose = () => {
      setWsStatus('disconnected');
      setTypingPlayer(null);
      isTypingRef.current = false;
      const disconnectedSymbol = yourSymbolRef.current;
      if (disconnectedSymbol) {
        setRoomState((prev) => {
          const player = prev?.players[disconnectedSymbol];
          if (!prev || !player) return prev;
          return {
            ...prev,
            players: {
              ...prev.players,
              [disconnectedSymbol]: { ...player, online: false },
            },
          };
        });
      }
      if (chatTypingTimeoutRef.current !== null) {
        window.clearTimeout(chatTypingTimeoutRef.current);
        chatTypingTimeoutRef.current = null;
      }
      if (typingIndicatorTimeoutRef.current !== null) {
        window.clearTimeout(typingIndicatorTimeoutRef.current);
        typingIndicatorTimeoutRef.current = null;
      }
    };

    socket.onerror = () => {
      setWsStatus('disconnected');
    };
  }, []);

  useEffect(() => {
    if (mode === 'online') {
      connectSocket();
    }
    return () => {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [mode, connectSocket]);

  useEffect(() => {
    if (!roomState) return;
    const reducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;
    chatMessagesEndRef.current?.scrollIntoView({
      behavior: reducedMotion ? 'auto' : 'smooth',
    });
  }, [roomState?.messages.at(-1)?.id, typingPlayer]);

  useEffect(
    () => () => {
      if (chatTypingTimeoutRef.current !== null) {
        window.clearTimeout(chatTypingTimeoutRef.current);
      }
      if (typingIndicatorTimeoutRef.current !== null) {
        window.clearTimeout(typingIndicatorTimeoutRef.current);
      }
    },
    []
  );

  const sendWs = (payload: Record<string, unknown>) => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      setOnlineError('Connection lost. Click Reconnect to restore server sync.');
      return;
    }
    wsRef.current.send(JSON.stringify(payload));
  };

  const sendChatTyping = (isTyping: boolean) => {
    if (!roomState) return;
    sendWs({
      type: 'chat:typing',
      roomCode: roomState.code,
      isTyping,
    });
  };

  const stopChatTyping = () => {
    if (chatTypingTimeoutRef.current !== null) {
      window.clearTimeout(chatTypingTimeoutRef.current);
      chatTypingTimeoutRef.current = null;
    }
    if (isTypingRef.current) sendChatTyping(false);
    isTypingRef.current = false;
  };

  const handleChatDraftChange = (value: string) => {
    setChatDraft(value);
    if (!value.trim()) {
      stopChatTyping();
      return;
    }
    if (!isTypingRef.current) {
      sendChatTyping(true);
      isTypingRef.current = true;
    }
    if (chatTypingTimeoutRef.current !== null) {
      window.clearTimeout(chatTypingTimeoutRef.current);
    }
    chatTypingTimeoutRef.current = window.setTimeout(() => {
      if (isTypingRef.current) sendChatTyping(false);
      isTypingRef.current = false;
      chatTypingTimeoutRef.current = null;
    }, 1200);
  };

  const handleChatSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = chatDraft.trim();
    if (!roomState || !text) return;
    if (text.length > MAX_CHAT_LENGTH) {
      setChatError(`Messages are limited to ${MAX_CHAT_LENGTH} characters.`);
      return;
    }
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      setChatError('Connection lost. Reconnect before sending a message.');
      return;
    }

    stopChatTyping();
    sendWs({
      type: 'chat:send',
      roomCode: roomState.code,
      message: text,
    });
    setChatDraft('');
    setChatError('');
  };

  const handleCreateRoom = () => {
    resumeSessionRef.current = null;
    setOnlineError('');
    sendWs({
      type: 'room:create',
      playerName: playerName.trim() || 'Player X',
    });
  };

  const handleJoinRoom = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = joinCodeInput.trim().toUpperCase();
    if (!isValidRoomCode(cleaned)) {
      setOnlineError('Enter a valid 6-character room code.');
      return;
    }
    resumeSessionRef.current = null;
    setOnlineError('');
    sendWs({
      type: 'room:join',
      roomCode: cleaned,
      playerName: playerName.trim() || 'Player O',
    });
  };

  const handleLeaveRoom = () => {
    stopChatTyping();
    sendWs({ type: 'room:leave' });
    resumeSessionRef.current = null;
    yourSymbolRef.current = null;
    setRoomState(null);
    setYourSymbol(null);
    setJoinCodeInput('');
    setOnlineError('');
    setChatDraft('');
    setChatError('');
    setTypingPlayer(null);
  };

  const handleOnlineCellClick = (index: number) => {
    if (
      wsStatus !== 'connected' ||
      !roomState ||
      roomState.status !== 'playing'
    ) return;
    if (roomState.currentTurn !== yourSymbol) return;
    if (roomState.board[index] !== null) return;
    sendWs({
      type: 'room:move',
      roomCode: roomState.code,
      index,
    });
  };

  const handleCopyCode = async () => {
    if (!roomState) return;
    try {
      await navigator.clipboard.writeText(roomState.code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
      setOnlineError('');
    } catch (error) {
      console.warn('Could not copy the room code:', error);
      setOnlineError('Could not copy the room code. Select and copy it manually.');
    }
  };

  // Local Pass & Play handlers
  const handleLocalCellClick = (index: number) => {
    if (localWinner || localBoard[index] !== null) return;
    const nextBoard = [...localBoard];
    nextBoard[index] = localTurn;
    setLocalBoard(nextBoard);
    soundFx.move();

    const outcome = evaluateLocalBoard(nextBoard);
    if (outcome.winner) {
      setLocalWinner(outcome.winner);
      setLocalWinLine(outcome.winningLine);
      if (outcome.winner === 'draw') {
        setLocalScores((s) => ({ ...s, draws: s.draws + 1 }));
      } else {
        soundFx.win();
        const winKey = outcome.winner;
        setLocalScores((s) => ({ ...s, [winKey]: s[winKey] + 1 }));
      }
    } else {
      setLocalTurn((prev) => (prev === 'X' ? 'O' : 'X'));
    }
  };

  const handleLocalResetRound = () => {
    const nextStarter: PlayerSymbol = localStarting === 'X' ? 'O' : 'X';
    setLocalBoard(Array(9).fill(null));
    setLocalWinner(null);
    setLocalWinLine(null);
    setLocalStarting(nextStarter);
    setLocalTurn(nextStarter);
  };

  const handleLocalResetScores = () => {
    setLocalBoard(Array(9).fill(null));
    setLocalWinner(null);
    setLocalWinLine(null);
    setLocalStarting('X');
    setLocalTurn('X');
    setLocalScores({ X: 0, O: 0, draws: 0 });
  };

  const activeBoard = mode === 'online' ? roomState?.board ?? Array(9).fill(null) : localBoard;
  const activeWinner = mode === 'online' ? roomState?.winner ?? null : localWinner;
  const activeWinLine = mode === 'online' ? roomState?.winningLine ?? null : localWinLine;
  const activeTurn = mode === 'online' ? roomState?.currentTurn ?? 'X' : localTurn;
  const activeScores = mode === 'online' ? roomState?.scores ?? { X: 0, O: 0, draws: 0 } : localScores;

  const isCellDisabled = (index: number) => {
    if (activeBoard[index] !== null || activeWinner !== null) return true;
    if (mode === 'online') {
      if (
        wsStatus !== 'connected' ||
        !roomState ||
        roomState.status !== 'playing'
      ) return true;
      return roomState.currentTurn !== yourSymbol;
    }
    return false;
  };

  return (
    <div className="space-y-6">
      {/* Mode Switcher Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-white/10">
        <div
          role="tablist"
          aria-label="Tic Tac Toe mode"
          className="flex items-center gap-1 p-1 rounded-lg bg-[#090710] border border-purple-500/20 w-fit"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'online'}
            onClick={() => setMode('online')}
            className={`px-3.5 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              mode === 'online'
                ? 'bg-purple-600 text-white'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            Private Room (Online Sync)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'local'}
            onClick={() => setMode('local')}
            className={`px-3.5 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              mode === 'local'
                ? 'bg-purple-600 text-white'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            Pass &amp; Play (2P Local)
          </button>
        </div>

        {mode === 'online' && (
          <div className="flex items-center gap-2 text-xs">
            {wsStatus === 'connected' ? (
              <span className="inline-flex items-center gap-1.5 text-emerald-300 font-medium">
                <Wifi className="w-3.5 h-3.5" aria-hidden="true" />
                Live Room Server Ready
              </span>
            ) : wsStatus === 'connecting' ? (
              <span className="text-zinc-400">Connecting to room server...</span>
            ) : (
              <button
                type="button"
                onClick={connectSocket}
                className="inline-flex items-center gap-1.5 text-amber-300 hover:text-white font-medium cursor-pointer"
              >
                <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />
                Disconnected — Reconnect
              </button>
            )}
          </div>
        )}
      </div>

      {/* Online Lobby Setup when not in a room */}
      {mode === 'online' && !roomState ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-6 rounded-xl bg-[#090710] border border-white/10 p-6 space-y-5">
            <div>
              <h3 className="font-display text-2xl font-bold text-white">
                Create or Join a Private Room
              </h3>
              <p className="mt-1 text-sm text-zinc-400">
                Play synchronized two-player matches across tabs or devices using a private 6-character room code.
              </p>
            </div>

            <div>
              <label htmlFor="ttt-player-name" className="block text-xs font-semibold text-zinc-300 mb-1.5">
                Your Display Name
              </label>
              <input
                id="ttt-player-name"
                type="text"
                maxLength={24}
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                placeholder="Enter your player handle"
                className="w-full min-h-[42px] px-3.5 py-2 rounded-lg bg-[#100D1B] border border-white/15 text-sm text-white focus:outline-none focus:border-purple-400"
              />
            </div>

            <button
              type="button"
              onClick={handleCreateRoom}
              disabled={wsStatus !== 'connected'}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[44px] rounded-lg bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white text-sm font-semibold neon-button cursor-pointer"
            >
              <Users className="w-4 h-4" />
              Create Private Room
            </button>

            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-white/10" />
              <span className="px-3 text-xs text-zinc-500">or join with code</span>
              <div className="flex-grow border-t border-white/10" />
            </div>

            <form onSubmit={handleJoinRoom} className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                maxLength={6}
                value={joinCodeInput}
                onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                placeholder="6-CHAR CODE (e.g. NX7K2P)"
                aria-label="Enter room code"
                className="flex-1 min-h-[44px] px-3.5 py-2 rounded-lg bg-[#100D1B] border border-white/15 text-sm font-mono uppercase tracking-widest text-white placeholder:text-zinc-500 placeholder:tracking-normal focus:outline-none focus:border-purple-400"
              />
              <button
                type="submit"
                disabled={wsStatus !== 'connected'}
                className="px-5 py-2.5 min-h-[44px] rounded-lg border border-purple-500/40 bg-[#151026] hover:bg-purple-600 text-white text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
              >
                Join Room
              </button>
            </form>

            {onlineError && (
              <div role="alert" className="rounded-lg border border-rose-500/40 bg-rose-950/40 px-4 py-2.5 text-xs text-rose-200">
                {onlineError}
              </div>
            )}
          </div>

          <div className="lg:col-span-6 rounded-xl bg-[#090710] border border-white/10 p-6 space-y-4">
            <h4 className="font-display text-xl font-bold text-white">
              How Private Sync Works
            </h4>
            <ul className="space-y-3 text-sm text-zinc-300">
              <li>1. Click <span className="text-white font-semibold">Create Private Room</span> to generate a unique 6-character code.</li>
              <li>2. Open a second browser tab or share the code with a teammate and enter it under <span className="text-white font-semibold">Join Room</span>.</li>
              <li>3. Turns, board marks, win detection, draws, and rematches synchronize live through the WebSocket server.</li>
            </ul>
            <p className="text-xs text-zinc-400 pt-2 border-t border-white/10">
              Want to play immediately on a single device? Switch to <span className="text-purple-300 font-medium">Pass &amp; Play (2P Local)</span> above.
            </p>
          </div>
        </div>
      ) : (
        /* Active Tic Tac Toe Board (Online Room or Local 2P) */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Left: Game Board */}
          <div className="lg:col-span-7 flex flex-col items-center">
            <div className="w-full max-w-[340px] sm:max-w-[380px]">
              {/* Turn / Result Status Banner */}
              <div className="mb-4 rounded-lg bg-[#090710] border border-purple-500/25 px-4 py-3 flex items-center justify-between gap-3">
                {activeWinner ? (
                  <span className="text-sm font-semibold text-white">
                    {activeWinner === 'draw'
                      ? 'Match Result: Draw Game'
                      : mode === 'online'
                      ? activeWinner === yourSymbol
                        ? `Victory! You (${activeWinner}) Won`
                        : `Player ${activeWinner} Wins the Round`
                      : `Player ${activeWinner} Wins!`}
                  </span>
                ) : mode === 'online' && roomState?.status === 'waiting' ? (
                  <span className="text-sm font-medium text-amber-300">
                    Waiting for Player 2 to join...
                  </span>
                ) : (
                  <span className="text-sm font-medium text-zinc-200">
                    {mode === 'online'
                      ? activeTurn === yourSymbol
                        ? `Your Turn (${yourSymbol})`
                        : `Opponent's Turn (${activeTurn})`
                      : `Current Turn: Player ${activeTurn}`}
                  </span>
                )}

                {mode === 'online' && yourSymbol && (
                  <span className="font-mono text-xs text-purple-300 whitespace-nowrap">
                    You: {yourSymbol}
                  </span>
                )}
              </div>

              {/* 3x3 Interactive Grid */}
              <div
                role="grid"
                aria-label="Tic Tac Toe board"
                className="grid grid-cols-3 gap-3 p-3 rounded-xl bg-[#090710] border border-purple-500/30 neon-edge"
              >
                {activeBoard.map((cell, idx) => {
                  const isWinCell = activeWinLine?.includes(idx) ?? false;
                  const disabled = isCellDisabled(idx);
                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={disabled}
                      onClick={() =>
                        mode === 'online'
                          ? handleOnlineCellClick(idx)
                          : handleLocalCellClick(idx)
                      }
                      aria-label={`Row ${Math.floor(idx / 3) + 1} Column ${(idx % 3) + 1}${
                        cell ? ` marked ${cell}` : ' empty'
                      }`}
                      className={`aspect-square min-h-[84px] sm:min-h-[100px] rounded-lg border text-4xl sm:text-5xl font-display font-extrabold flex items-center justify-center transition-all duration-150 ${
                        isWinCell
                          ? 'bg-purple-600/35 border-purple-400 text-white shadow-[0_0_24px_-4px_rgba(168,85,247,0.75)]'
                          : cell === 'X'
                          ? 'bg-[#120E21] border-purple-500/40 text-purple-300'
                          : cell === 'O'
                          ? 'bg-[#120E21] border-fuchsia-500/40 text-fuchsia-300'
                          : disabled
                          ? 'bg-[#0E0B18] border-white/8 text-transparent cursor-not-allowed'
                          : 'bg-[#100D1B] border-white/12 hover:border-purple-400/60 hover:bg-[#171228] cursor-pointer'
                      }`}
                    >
                      {cell}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right: Room Info, Scoreboard & Controls */}
          <div className="lg:col-span-5 space-y-5">
            {mode === 'online' && roomState && (
              <div className="rounded-xl bg-[#090710] border border-purple-500/25 p-5 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs text-zinc-400">Private Room Code</div>
                    <div className="font-mono text-2xl font-bold tracking-widest text-purple-300 mt-0.5">
                      {roomState.code}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-lg border border-purple-500/35 bg-[#141023] hover:bg-purple-600/25 text-xs font-semibold text-white transition-colors cursor-pointer"
                  >
                    {copiedCode ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-300" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-purple-300" />
                        Copy Code
                      </>
                    )}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-3 border-t border-white/10 text-xs">
                  <div>
                    <span className="text-zinc-400 block">Player X</span>
                    <span className="text-white font-semibold">
                      {roomState.players.X?.name ?? 'Waiting...'}
                    </span>
                  </div>
                  <div>
                    <span className="text-zinc-400 block">Player O</span>
                    <span className="text-white font-semibold">
                      {roomState.players.O?.name ?? 'Waiting...'}
                    </span>
                  </div>
                </div>

                {roomState.notice && (
                  <p className="text-xs text-purple-200/80">{roomState.notice}</p>
                )}
              </div>
            )}

            {mode === 'online' && roomState && (
              <section
                className="nexus-room-chat rounded-xl p-4 sm:p-5"
                aria-labelledby="room-chat-title"
              >
                <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h4
                      id="room-chat-title"
                      className="font-display text-xl font-bold text-white"
                    >
                      Room Chat
                    </h4>
                    <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1.5">
                      {(['X', 'O'] as const).map((symbol) => {
                        const player = roomState.players[symbol];
                        const isOnline = Boolean(player?.online);
                        return (
                          <span
                            key={symbol}
                            className="inline-flex max-w-full items-center gap-1.5 text-[10px] text-zinc-400"
                            title={
                              isOnline
                                ? `${player?.name} is online`
                                : player
                                ? `${player.name} is reconnecting`
                                : `Player ${symbol} is offline`
                            }
                          >
                            <span
                              className={`nexus-room-chat__presence-dot ${
                                isOnline ? 'is-online' : 'is-offline'
                              }`}
                              aria-hidden="true"
                            />
                            <span className="max-w-24 truncate">
                              {player?.name ?? `Player ${symbol}`}
                            </span>
                            <span
                              className={
                                isOnline
                                  ? 'text-emerald-300'
                                  : player
                                  ? 'text-amber-300'
                                  : 'text-zinc-600'
                              }
                            >
                              {isOnline ? 'online' : player ? 'reconnecting' : 'offline'}
                            </span>
                          </span>
                        );
                      })}
                    </div>
                  </div>
                  <span className="rounded-full border border-cyan-300/15 bg-cyan-300/5 px-2 py-1 font-mono text-[9px] uppercase tracking-[0.14em] text-cyan-100/60">
                    Temporary
                  </span>
                </div>

                <div
                  className="nexus-room-chat__messages"
                  role="log"
                  aria-label="Room chat messages"
                  aria-live="polite"
                  aria-relevant="additions"
                >
                  {roomState.messages.length === 0 ? (
                    <p className="m-auto px-3 text-center text-xs text-zinc-500">
                      Room chat is ready. Say hello to your opponent.
                    </p>
                  ) : (
                    roomState.messages.map((chatMessage) => {
                      const isOwnMessage = chatMessage.senderSymbol === yourSymbol;
                      return (
                        <article
                          key={chatMessage.id}
                          className={`nexus-room-chat__message ${
                            isOwnMessage ? 'is-own-message' : ''
                          }`}
                        >
                          <div className="mb-1 flex items-center gap-2">
                            <span className="max-w-[65%] truncate text-[10px] font-semibold text-cyan-100">
                              {chatMessage.senderName}
                              <span className="ml-1 text-cyan-200/50">
                                {chatMessage.senderSymbol}
                              </span>
                            </span>
                            <time
                              className="ml-auto shrink-0 font-mono text-[9px] text-zinc-500"
                              dateTime={new Date(chatMessage.timestamp).toISOString()}
                            >
                              {formatChatTimestamp(chatMessage.timestamp)}
                            </time>
                          </div>
                          <p className="whitespace-pre-wrap break-words text-xs leading-relaxed text-slate-100">
                            {chatMessage.text}
                          </p>
                        </article>
                      );
                    })
                  )}
                  {typingPlayer && (
                    <div
                      className="nexus-room-chat__typing"
                      role="status"
                      aria-live="polite"
                    >
                      <span>{typingPlayer.name} is typing</span>
                      <span className="nexus-room-chat__typing-dots" aria-hidden="true">
                        <i />
                        <i />
                        <i />
                      </span>
                    </div>
                  )}
                  <div ref={chatMessagesEndRef} />
                </div>

                <form
                  className="mt-3 flex items-center gap-2"
                  onSubmit={handleChatSubmit}
                >
                  <label className="sr-only" htmlFor="room-chat-message">
                    Message your room
                  </label>
                  <input
                    id="room-chat-message"
                    type="text"
                    maxLength={MAX_CHAT_LENGTH}
                    value={chatDraft}
                    onChange={(event) => handleChatDraftChange(event.target.value)}
                    placeholder="Message your opponent..."
                    autoComplete="off"
                    className="nexus-room-chat__input min-w-0 flex-1 rounded-lg px-3 py-2.5 text-xs text-white placeholder:text-zinc-500"
                  />
                  <button
                    type="submit"
                    disabled={!chatDraft.trim()}
                    className="nexus-room-chat__send inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold text-cyan-50 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">Send</span>
                    <span className="sr-only sm:hidden">Send message</span>
                  </button>
                </form>
                <div className="mt-1 flex min-h-4 items-center justify-between gap-2">
                  {chatError ? (
                    <p className="text-[10px] text-rose-300" role="alert">
                      {chatError}
                    </p>
                  ) : (
                    <span className="text-[9px] text-zinc-600">
                      Messages disappear when the room closes.
                    </span>
                  )}
                  <span className="shrink-0 font-mono text-[9px] tabular-nums text-zinc-600">
                    {chatDraft.length}/{MAX_CHAT_LENGTH}
                  </span>
                </div>
              </section>
            )}

            {/* Scoreboard */}
            <div className="rounded-xl bg-[#090710] border border-white/10 p-5">
              <div className="text-xs font-semibold text-zinc-400 mb-3">
                Match Scoreboard
              </div>
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="rounded-lg bg-[#100D1B] border border-purple-500/20 p-3">
                  <div className="text-xs text-purple-300">Player X</div>
                  <div className="font-mono text-2xl font-bold text-white tabular-nums mt-1">
                    {activeScores.X}
                  </div>
                </div>
                <div className="rounded-lg bg-[#100D1B] border border-white/10 p-3">
                  <div className="text-xs text-zinc-400">Draws</div>
                  <div className="font-mono text-2xl font-bold text-zinc-200 tabular-nums mt-1">
                    {activeScores.draws}
                  </div>
                </div>
                <div className="rounded-lg bg-[#100D1B] border border-fuchsia-500/20 p-3">
                  <div className="text-xs text-fuchsia-300">Player O</div>
                  <div className="font-mono text-2xl font-bold text-white tabular-nums mt-1">
                    {activeScores.O}
                  </div>
                </div>
              </div>
            </div>

            {onlineError && mode === 'online' && (
              <div role="alert" className="rounded-lg border border-rose-500/40 bg-rose-950/40 px-4 py-2.5 text-xs text-rose-200">
                {onlineError}
              </div>
            )}

            {/* Round Action Controls */}
            <div className="flex flex-wrap items-center gap-3">
              {mode === 'online' && roomState ? (
                <>
                  <button
                    type="button"
                    disabled={!roomState.players.X || !roomState.players.O || roomState.status !== 'finished'}
                    onClick={() => sendWs({ type: 'room:rematch', roomCode: roomState.code })}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] rounded-lg bg-purple-600 hover:bg-purple-500 disabled:opacity-45 text-white text-sm font-semibold neon-button cursor-pointer whitespace-nowrap"
                  >
                    <RefreshCw className="w-4 h-4" />
                    Play Again
                  </button>
                  <button
                    type="button"
                    onClick={handleLeaveRoom}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] rounded-lg border border-white/15 hover:border-rose-400/50 text-sm font-medium text-zinc-300 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <LogOut className="w-4 h-4" />
                    Leave Room
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleLocalResetRound}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-sm font-semibold neon-button cursor-pointer whitespace-nowrap"
                  >
                    <RefreshCw className="w-4 h-4" />
                    New Round
                  </button>
                  <button
                    type="button"
                    onClick={handleLocalResetScores}
                    className="inline-flex items-center justify-center px-4 py-2.5 min-h-[42px] rounded-lg border border-white/15 hover:border-white/30 text-sm font-medium text-zinc-300 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Reset Score
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
