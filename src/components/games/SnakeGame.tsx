import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import { soundFx } from '../../utils/soundFx';

type GameState = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';
type Direction = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';

interface Point {
  x: number;
  y: number;
}

const GRID_SIZE = 20;
const CANVAS_PX = 400;
const CELL_PX = CANVAS_PX / GRID_SIZE;
const BEST_SCORE_KEY = 'nexus_snake_best_v1';

const OPPOSITE_DIR: Record<Direction, Direction> = {
  UP: 'DOWN',
  DOWN: 'UP',
  LEFT: 'RIGHT',
  RIGHT: 'LEFT',
};

function spawnFood(snake: Point[]): Point {
  const occupied = new Set(snake.map((p) => `${p.x},${p.y}`));
  const available: Point[] = [];
  for (let y = 0; y < GRID_SIZE; y += 1) {
    for (let x = 0; x < GRID_SIZE; x += 1) {
      if (!occupied.has(`${x},${y}`)) {
        available.push({ x, y });
      }
    }
  }
  if (available.length === 0) return { x: 0, y: 0 };
  return available[Math.floor(Math.random() * available.length)];
}

export function SnakeGame() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [level, setLevel] = useState(1);
  const [highScore, setHighScore] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(BEST_SCORE_KEY);
      return saved ? Number(saved) || 0 : 0;
    } catch {
      return 0;
    }
  });

  const snakeRef = useRef<Point[]>([
    { x: 10, y: 10 },
    { x: 9, y: 10 },
    { x: 8, y: 10 },
  ]);
  const directionRef = useRef<Direction>('RIGHT');
  const nextDirectionRef = useRef<Direction>('RIGHT');
  const foodRef = useRef<Point>({ x: 15, y: 10 });
  const scoreRef = useRef(0);

  const drawBoard = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Background obsidian surface
    ctx.fillStyle = '#07060B';
    ctx.fillRect(0, 0, CANVAS_PX, CANVAS_PX);

    // Subtle grid lines
    ctx.strokeStyle = 'rgba(168, 85, 247, 0.08)';
    ctx.lineWidth = 1;
    for (let i = 1; i < GRID_SIZE; i += 1) {
      const pos = i * CELL_PX;
      ctx.beginPath();
      ctx.moveTo(pos, 0);
      ctx.lineTo(pos, CANVAS_PX);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, pos);
      ctx.lineTo(CANVAS_PX, pos);
      ctx.stroke();
    }

    // Energy food orb
    const food = foodRef.current;
    const fx = food.x * CELL_PX + CELL_PX / 2;
    const fy = food.y * CELL_PX + CELL_PX / 2;
    ctx.save();
    ctx.shadowColor = '#E879F9';
    ctx.shadowBlur = 14;
    ctx.fillStyle = '#E879F9';
    ctx.beginPath();
    ctx.arc(fx, fy, CELL_PX * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Snake segments
    const snake = snakeRef.current;
    snake.forEach((seg, idx) => {
      const isHead = idx === 0;
      const x = seg.x * CELL_PX + 1.5;
      const y = seg.y * CELL_PX + 1.5;
      const size = CELL_PX - 3;

      ctx.save();
      if (isHead) {
        ctx.shadowColor = '#A855F7';
        ctx.shadowBlur = 12;
        ctx.fillStyle = '#C084FC';
      } else {
        const fade = Math.max(0.38, 1 - idx / Math.max(10, snake.length + 2));
        ctx.fillStyle = `rgba(147, 51, 234, ${fade.toFixed(2)})`;
      }
      ctx.beginPath();
      ctx.roundRect(x, y, size, size, isHead ? 5 : 4);
      ctx.fill();
      ctx.restore();
    });
  }, []);

  const resetAndStart = useCallback(() => {
    const initialSnake: Point[] = [
      { x: 10, y: 10 },
      { x: 9, y: 10 },
      { x: 8, y: 10 },
    ];
    snakeRef.current = initialSnake;
    directionRef.current = 'RIGHT';
    nextDirectionRef.current = 'RIGHT';
    foodRef.current = spawnFood(initialSnake);
    scoreRef.current = 0;
    setScore(0);
    setLevel(1);
    setGameState('PLAYING');
    drawBoard();
  }, [drawBoard]);

  const queueDirection = useCallback((dir: Direction) => {
    if (OPPOSITE_DIR[directionRef.current] === dir) return;
    nextDirectionRef.current = dir;
  }, []);

  useEffect(() => {
    drawBoard();
  }, [drawBoard]);

  // Keyboard controls
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (gameState !== 'PLAYING' && gameState !== 'PAUSED') return;

      const keyMap: Record<string, Direction> = {
        ArrowUp: 'UP',
        w: 'UP',
        W: 'UP',
        ArrowDown: 'DOWN',
        s: 'DOWN',
        S: 'DOWN',
        ArrowLeft: 'LEFT',
        a: 'LEFT',
        A: 'LEFT',
        ArrowRight: 'RIGHT',
        d: 'RIGHT',
        D: 'RIGHT',
      };

      if (keyMap[e.key]) {
        e.preventDefault();
        if (gameState === 'PLAYING') {
          queueDirection(keyMap[e.key]);
        }
      } else if (e.key === ' ') {
        e.preventDefault();
        setGameState((prev) => (prev === 'PLAYING' ? 'PAUSED' : 'PLAYING'));
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [gameState, queueDirection]);

  // Game loop with progressive speed scaling
  useEffect(() => {
    if (gameState !== 'PLAYING') return;

    const tickMs = Math.max(68, 150 - (level - 1) * 12);
    const timer = window.setInterval(() => {
      const snake = [...snakeRef.current];
      directionRef.current = nextDirectionRef.current;
      const head = snake[0];
      const nextHead: Point = { ...head };

      if (directionRef.current === 'UP') nextHead.y -= 1;
      if (directionRef.current === 'DOWN') nextHead.y += 1;
      if (directionRef.current === 'LEFT') nextHead.x -= 1;
      if (directionRef.current === 'RIGHT') nextHead.x += 1;

      // Wall collision
      if (
        nextHead.x < 0 ||
        nextHead.x >= GRID_SIZE ||
        nextHead.y < 0 ||
        nextHead.y >= GRID_SIZE
      ) {
        soundFx.gameOver();
        setGameState('GAME_OVER');
        return;
      }

      const willEat =
        nextHead.x === foodRef.current.x && nextHead.y === foodRef.current.y;

      const bodyToCheck = willEat ? snake : snake.slice(0, -1);
      if (bodyToCheck.some((seg) => seg.x === nextHead.x && seg.y === nextHead.y)) {
        soundFx.gameOver();
        setGameState('GAME_OVER');
        return;
      }

      const updatedSnake = [nextHead, ...snake];
      if (!willEat) {
        updatedSnake.pop();
      } else {
        soundFx.eat();
        const nextScore = scoreRef.current + 10;
        scoreRef.current = nextScore;
        setScore(nextScore);
        const nextLevel = Math.floor(nextScore / 40) + 1;
        setLevel(nextLevel);
        foodRef.current = spawnFood(updatedSnake);

        setHighScore((prev) => {
          if (nextScore > prev) {
            try {
              localStorage.setItem(BEST_SCORE_KEY, String(nextScore));
            } catch {
              // Ignore storage error
            }
            return nextScore;
          }
          return prev;
        });
      }

      snakeRef.current = updatedSnake;
      drawBoard();
    }, tickMs);

    return () => window.clearInterval(timer);
  }, [gameState, level, drawBoard]);

  const handleTouchStart = (e: React.TouchEvent<HTMLCanvasElement>) => {
    const touch = e.touches[0];
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (!touchStartRef.current || gameState !== 'PLAYING') return;
    const touch = e.changedTouches[0];
    const dx = touch.clientX - touchStartRef.current.x;
    const dy = touch.clientY - touchStartRef.current.y;
    touchStartRef.current = null;

    if (Math.abs(dx) < 18 && Math.abs(dy) < 18) return;
    if (Math.abs(dx) > Math.abs(dy)) {
      queueDirection(dx > 0 ? 'RIGHT' : 'LEFT');
    } else {
      queueDirection(dy > 0 ? 'DOWN' : 'UP');
    }
  };

  const speedLabel = `${(1 + (level - 1) * 0.15).toFixed(2)}x`;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
      {/* Canvas Stage */}
      <div className="lg:col-span-7 flex flex-col items-center">
        <div className="relative w-full max-w-[400px] aspect-square rounded-xl overflow-hidden border border-purple-500/35 neon-edge bg-[#07060B]">
          <canvas
            ref={canvasRef}
            width={CANVAS_PX}
            height={CANVAS_PX}
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            className="w-full h-full block touch-none"
          />

          {gameState === 'TITLE_MENU' && (
            <div className="absolute inset-0 bg-[#07060B]/85 backdrop-blur-xs flex flex-col items-center justify-center p-6 text-center">
              <h3 className="font-display text-3xl font-bold text-white">
                Neon Viper Snake
              </h3>
              <p className="mt-2 text-sm text-zinc-300 max-w-xs">
                Collect energy orbs to grow and increase speed every 40 points. Use Arrow keys, WASD, swipe, or the mobile D-Pad.
              </p>
              <button
                type="button"
                onClick={resetAndStart}
                className="mt-6 inline-flex items-center gap-2 px-6 py-3 min-h-[44px] rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-sm font-semibold neon-button cursor-pointer"
              >
                <Play className="w-4 h-4" />
                Start Snake
              </button>
            </div>
          )}

          {gameState === 'PAUSED' && (
            <div className="absolute inset-0 bg-[#07060B]/80 backdrop-blur-xs flex flex-col items-center justify-center p-6 text-center">
              <h3 className="font-display text-3xl font-bold text-white">Game Paused</h3>
              <button
                type="button"
                onClick={() => setGameState('PLAYING')}
                className="mt-5 inline-flex items-center gap-2 px-6 py-3 min-h-[44px] rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-sm font-semibold neon-button cursor-pointer"
              >
                <Play className="w-4 h-4" />
                Resume
              </button>
            </div>
          )}

          {gameState === 'GAME_OVER' && (
            <div className="absolute inset-0 bg-[#07060B]/88 backdrop-blur-xs flex flex-col items-center justify-center p-6 text-center">
              <p className="text-xs font-medium text-purple-300 mb-1">Run Complete</p>
              <h3 className="font-display text-3xl font-bold text-white">Game Over</h3>
              <p className="mt-2 font-mono text-lg text-white tabular-nums">
                Score: {score} · Level {level}
              </p>
              <button
                type="button"
                onClick={resetAndStart}
                className="mt-6 inline-flex items-center gap-2 px-6 py-3 min-h-[44px] rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-sm font-semibold neon-button cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Play Again
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Right Column: Live HUD & Mobile Touch D-Pad */}
      <div className="lg:col-span-5 space-y-6">
        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-xl bg-[#090710] border border-purple-500/25 p-4">
            <div className="text-xs text-zinc-400">Score</div>
            <div className="font-mono text-2xl font-bold text-white tabular-nums mt-1">
              {score}
            </div>
          </div>
          <div className="rounded-xl bg-[#090710] border border-white/10 p-4">
            <div className="text-xs text-zinc-400">Level / Speed</div>
            <div className="font-mono text-xl font-bold text-purple-300 tabular-nums mt-1">
              L{level} ({speedLabel})
            </div>
          </div>
          <div className="rounded-xl bg-[#090710] border border-white/10 p-4">
            <div className="text-xs text-zinc-400">Best</div>
            <div className="font-mono text-2xl font-bold text-white tabular-nums mt-1">
              {highScore}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {gameState === 'PLAYING' ? (
            <button
              type="button"
              onClick={() => setGameState('PAUSED')}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-lg border border-purple-500/35 bg-[#090710] hover:bg-[#141023] text-sm font-semibold text-white cursor-pointer"
            >
              <Pause className="w-4 h-4 text-purple-300" />
              Pause
            </button>
          ) : (
            <button
              type="button"
              onClick={() =>
                gameState === 'PAUSED' ? setGameState('PLAYING') : resetAndStart()
              }
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-lg bg-purple-600 hover:bg-purple-500 text-sm font-semibold text-white neon-button cursor-pointer"
            >
              <Play className="w-4 h-4" />
              {gameState === 'PAUSED' ? 'Resume' : 'Start Run'}
            </button>
          )}

          <button
            type="button"
            onClick={resetAndStart}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-lg border border-white/15 hover:border-purple-400/50 text-sm font-medium text-zinc-300 hover:text-white transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            Restart
          </button>
        </div>

        {/* Mobile Touch Directional Controls */}
        <div className="rounded-xl bg-[#090710] border border-white/10 p-5">
          <div className="text-xs font-semibold text-zinc-400 mb-3 text-center">
            Touch &amp; Click Controls (or Arrow Keys / WASD)
          </div>
          <div className="grid grid-cols-3 gap-2.5 max-w-[204px] mx-auto">
            <div />
            <button
              type="button"
              onClick={() => queueDirection('UP')}
              aria-label="Move Snake Up"
              className="h-12 rounded-lg bg-[#141023] border border-purple-500/35 hover:bg-purple-600/35 active:bg-purple-600 text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <ArrowUp className="w-5 h-5" />
            </button>
            <div />
            <button
              type="button"
              onClick={() => queueDirection('LEFT')}
              aria-label="Move Snake Left"
              className="h-12 rounded-lg bg-[#141023] border border-purple-500/35 hover:bg-purple-600/35 active:bg-purple-600 text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => queueDirection('DOWN')}
              aria-label="Move Snake Down"
              className="h-12 rounded-lg bg-[#141023] border border-purple-500/35 hover:bg-purple-600/35 active:bg-purple-600 text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <ArrowDown className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => queueDirection('RIGHT')}
              aria-label="Move Snake Right"
              className="h-12 rounded-lg bg-[#141023] border border-purple-500/35 hover:bg-purple-600/35 active:bg-purple-600 text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <ArrowRight className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
