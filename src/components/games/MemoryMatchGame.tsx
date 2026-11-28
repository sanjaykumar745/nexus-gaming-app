import { useCallback, useEffect, useState } from 'react';
import {
  Cpu,
  Crosshair,
  Crown,
  Flame,
  Gamepad2,
  Gem,
  Rocket,
  RotateCcw,
  Shield,
  Swords,
  Target,
  Trophy,
  Zap,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { soundFx } from '../../utils/soundFx';

type Difficulty = 'easy' | 'medium' | 'hard';

interface MemoryCard {
  uid: number;
  pairId: string;
  label: string;
  Icon: LucideIcon;
  flipped: boolean;
  matched: boolean;
}

const SYMBOL_POOL: Array<{ id: string; label: string; Icon: LucideIcon }> = [
  { id: 'zap', label: 'Surge', Icon: Zap },
  { id: 'shield', label: 'Aegis', Icon: Shield },
  { id: 'trophy', label: 'Cup', Icon: Trophy },
  { id: 'crosshair', label: 'Aim', Icon: Crosshair },
  { id: 'flame', label: 'Blaze', Icon: Flame },
  { id: 'crown', label: 'Crown', Icon: Crown },
  { id: 'gamepad', label: 'Pad', Icon: Gamepad2 },
  { id: 'swords', label: 'Duel', Icon: Swords },
  { id: 'cpu', label: 'Core', Icon: Cpu },
  { id: 'target', label: 'Mark', Icon: Target },
  { id: 'gem', label: 'Crystal', Icon: Gem },
  { id: 'rocket', label: 'Boost', Icon: Rocket },
];

const DIFFICULTY_CONFIG: Record<
  Difficulty,
  { label: string; pairs: number; colsClass: string }
> = {
  easy: { label: 'Easy (4x3)', pairs: 6, colsClass: 'grid-cols-3 sm:grid-cols-4' },
  medium: { label: 'Medium (4x4)', pairs: 8, colsClass: 'grid-cols-4' },
  hard: { label: 'Hard (6x4)', pairs: 12, colsClass: 'grid-cols-4 sm:grid-cols-6' },
};

const MEMORY_BEST_KEY = 'nexus_memory_best_v1';

function buildDeck(difficulty: Difficulty): MemoryCard[] {
  const pairCount = DIFFICULTY_CONFIG[difficulty].pairs;
  const chosen = SYMBOL_POOL.slice(0, pairCount);
  const doubled = [...chosen, ...chosen].map((item, idx) => ({
    uid: idx,
    pairId: item.id,
    label: item.label,
    Icon: item.Icon,
    flipped: false,
    matched: false,
  }));

  // Fisher-Yates shuffle
  for (let i = doubled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [doubled[i], doubled[j]] = [doubled[j], doubled[i]];
  }
  return doubled;
}

function formatTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function MemoryMatchGame() {
  const [difficulty, setDifficulty] = useState<Difficulty>('medium');
  const [cards, setCards] = useState<MemoryCard[]>(() => buildDeck('medium'));
  const [selectedIndices, setSelectedIndices] = useState<number[]>([]);
  const [isChecking, setIsChecking] = useState(false);
  const [moves, setMoves] = useState(0);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [timerActive, setTimerActive] = useState(false);
  const [isVictory, setIsVictory] = useState(false);
  const [bestScores, setBestScores] = useState<Record<Difficulty, number>>(() => {
    try {
      const raw = localStorage.getItem(MEMORY_BEST_KEY);
      return raw ? JSON.parse(raw) : { easy: 0, medium: 0, hard: 0 };
    } catch {
      return { easy: 0, medium: 0, hard: 0 };
    }
  });

  const resetGame = useCallback((nextDiff: Difficulty) => {
    setDifficulty(nextDiff);
    setCards(buildDeck(nextDiff));
    setSelectedIndices([]);
    setIsChecking(false);
    setMoves(0);
    setScore(0);
    setStreak(0);
    setElapsedSec(0);
    setTimerActive(false);
    setIsVictory(false);
  }, []);

  useEffect(() => {
    if (!timerActive || isVictory) return;
    const interval = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [timerActive, isVictory]);

  const handleCardClick = (index: number) => {
    if (isChecking || isVictory) return;
    const target = cards[index];
    if (target.flipped || target.matched) return;

    if (!timerActive) setTimerActive(true);
    soundFx.flip();

    const updatedCards = cards.map((card, idx) =>
      idx === index ? { ...card, flipped: true } : card
    );
    setCards(updatedCards);

    const nextSelected = [...selectedIndices, index];
    setSelectedIndices(nextSelected);

    if (nextSelected.length === 2) {
      setIsChecking(true);
      setMoves((prev) => prev + 1);
      const [firstIdx, secondIdx] = nextSelected;
      const firstCard = updatedCards[firstIdx];
      const secondCard = updatedCards[secondIdx];

      if (firstCard.pairId === secondCard.pairId) {
        soundFx.match();
        const nextStreak = streak + 1;
        setStreak(nextStreak);
        const earned = 100 + (nextStreak - 1) * 40;
        const nextScore = score + earned;
        setScore(nextScore);

        window.setTimeout(() => {
          setCards((prev) => {
            const matchedBoard = prev.map((c, idx) =>
              idx === firstIdx || idx === secondIdx ? { ...c, matched: true } : c
            );
            const allMatched = matchedBoard.every((c) => c.matched);
            if (allMatched) {
              soundFx.win();
              const timeBonus = Math.max(0, 300 - elapsedSec * 3);
              const finalScore = nextScore + timeBonus;
              setScore(finalScore);
              setIsVictory(true);
              setTimerActive(false);
              setBestScores((prevBest) => {
                if (finalScore > (prevBest[difficulty] || 0)) {
                  const updatedBest = { ...prevBest, [difficulty]: finalScore };
                  try {
                    localStorage.setItem(MEMORY_BEST_KEY, JSON.stringify(updatedBest));
                  } catch {
                    // Ignore storage error
                  }
                  return updatedBest;
                }
                return prevBest;
              });
            }
            return matchedBoard;
          });
          setSelectedIndices([]);
          setIsChecking(false);
        }, 280);
      } else {
        setStreak(0);
        window.setTimeout(() => {
          setCards((prev) =>
            prev.map((c, idx) =>
              idx === firstIdx || idx === secondIdx ? { ...c, flipped: false } : c
            )
          );
          setSelectedIndices([]);
          setIsChecking(false);
        }, 680);
      }
    }
  };

  const matchedPairs = cards.filter((c) => c.matched).length / 2;
  const totalPairs = DIFFICULTY_CONFIG[difficulty].pairs;

  return (
    <div className="space-y-6">
      {/* Top Toolbar: Difficulty, HUD Counters & Restart */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-white/10">
        <div
          role="group"
          aria-label="Memory match difficulty"
          className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#090710] border border-purple-500/20 w-fit"
        >
          {(['easy', 'medium', 'hard'] as Difficulty[]).map((diff) => {
            const active = difficulty === diff;
            return (
              <button
                key={diff}
                type="button"
                onClick={() => resetGame(diff)}
                className={`px-3.5 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-purple-600 text-white'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                {DIFFICULTY_CONFIG[diff].label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-4 sm:gap-6">
          <div className="text-xs">
            <span className="text-zinc-400 block">Time</span>
            <span className="font-mono text-base font-semibold text-white tabular-nums">
              {formatTimer(elapsedSec)}
            </span>
          </div>
          <div className="text-xs">
            <span className="text-zinc-400 block">Moves</span>
            <span className="font-mono text-base font-semibold text-white tabular-nums">
              {moves}
            </span>
          </div>
          <div className="text-xs">
            <span className="text-zinc-400 block">Pairs</span>
            <span className="font-mono text-base font-semibold text-purple-300 tabular-nums">
              {matchedPairs}/{totalPairs}
            </span>
          </div>
          <div className="text-xs">
            <span className="text-zinc-400 block">Score</span>
            <span className="font-mono text-base font-semibold text-white tabular-nums">
              {score}
            </span>
          </div>
          <div className="text-xs">
            <span className="text-zinc-400 block">Best</span>
            <span className="font-mono text-base font-semibold text-purple-300 tabular-nums">
              {bestScores[difficulty] || 0}
            </span>
          </div>

          <button
            type="button"
            onClick={() => resetGame(difficulty)}
            className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-lg border border-purple-500/35 bg-[#090710] hover:bg-purple-600/25 text-xs font-semibold text-white transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 text-purple-300" />
            Restart
          </button>
        </div>
      </div>

      {/* Victory Banner or Interactive Card Matrix */}
      {isVictory && (
        <div className="rounded-xl bg-purple-950/35 border border-purple-400/50 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-purple-300">Matrix Cleared</p>
            <h3 className="font-display text-2xl sm:text-3xl font-bold text-white">
              Victory in {moves} Moves ({formatTimer(elapsedSec)})
            </h3>
            <p className="text-sm text-zinc-300 mt-1 font-mono tabular-nums">
              Final Score: {score} pts (includes speed bonus)
            </p>
          </div>
          <button
            type="button"
            onClick={() => resetGame(difficulty)}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-sm font-semibold neon-button whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            Play Again
          </button>
        </div>
      )}

      <div
        role="grid"
        aria-label="Memory match cards"
        className={`grid ${DIFFICULTY_CONFIG[difficulty].colsClass} gap-3 sm:gap-4 max-w-3xl mx-auto`}
      >
        {cards.map((card, index) => {
          const IconComponent = card.Icon;
          const isFaceUp = card.flipped || card.matched;

          return (
            <button
              key={card.uid}
              type="button"
              disabled={isFaceUp || isChecking}
              onClick={() => handleCardClick(index)}
              aria-label={isFaceUp ? `${card.label} card` : `Hidden card ${index + 1}`}
              className={`aspect-square min-h-[72px] rounded-xl border flex flex-col items-center justify-center gap-1.5 transition-all duration-200 select-none ${
                card.matched
                  ? 'bg-purple-600/25 border-purple-400 text-purple-200 shadow-[0_0_20px_-4px_rgba(168,85,247,0.55)]'
                  : isFaceUp
                  ? 'bg-[#171229] border-purple-400/70 text-white'
                  : 'bg-[#090710] border-purple-500/20 hover:border-purple-400/60 hover:-translate-y-0.5 text-purple-400/50 cursor-pointer'
              }`}
            >
              {isFaceUp ? (
                <>
                  <IconComponent className="w-7 h-7 sm:w-8 sm:h-8 text-purple-300" aria-hidden="true" />
                  <span className="text-[11px] font-medium text-zinc-200">
                    {card.label}
                  </span>
                </>
              ) : (
                <span className="font-display text-xl font-bold text-purple-500/45">
                  NX
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
