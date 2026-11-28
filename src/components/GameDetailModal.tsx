import { useEffect } from 'react';
import { ArrowUpRight, Shield, Trophy, Users, X } from 'lucide-react';
import { GameItem } from '../data/nexusData';
import { ResilientImage } from './ResilientImage';

interface GameDetailModalProps {
  game: GameItem | null;
  onClose: () => void;
  onRegisterSquad: (division: string) => void;
}

export function GameDetailModal({ game, onClose, onRegisterSquad }: GameDetailModalProps) {
  useEffect(() => {
    if (!game) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [game, onClose]);

  if (!game) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="game-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl rounded-xl bg-[#0F0C1A] border border-purple-500/35 neon-edge overflow-hidden max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative aspect-[16/9] bg-[#07060B]">
          <ResilientImage
            src={game.image}
            alt={game.title}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0F0C1A] via-[#0F0C1A]/35 to-transparent" />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close game details"
            className="absolute top-4 right-4 w-10 h-10 rounded-lg bg-[#07060B]/80 border border-white/15 text-zinc-200 hover:text-white hover:border-purple-400 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 sm:p-8 -mt-8 relative">
          <div className="flex flex-wrap items-center gap-2 text-xs text-purple-300 mb-2">
            <span>{game.genre}</span>
            <span aria-hidden="true">·</span>
            <span>{game.platform}</span>
            <span aria-hidden="true">·</span>
            <span>{game.region}</span>
          </div>

          <h3 id="game-modal-title" className="font-display text-3xl sm:text-4xl font-bold text-white">
            {game.title}
          </h3>

          <p className="mt-3 text-sm sm:text-base text-zinc-300 leading-relaxed">
            {game.summary}
          </p>

          <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-4 border-y border-white/10 py-4">
            <div className="flex items-center gap-3">
              <Users className="w-4 h-4 text-purple-400 shrink-0" aria-hidden="true" />
              <div>
                <div className="text-xs text-zinc-400">Active Lobby</div>
                <div className="font-mono text-sm font-semibold text-white tabular-nums">
                  {game.activePlayers}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Trophy className="w-4 h-4 text-purple-400 shrink-0" aria-hidden="true" />
              <div>
                <div className="text-xs text-zinc-400">Active Prize Pool</div>
                <div className="font-mono text-sm font-semibold text-white tabular-nums">
                  {game.prizePool}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Shield className="w-4 h-4 text-purple-400 shrink-0" aria-hidden="true" />
              <div>
                <div className="text-xs text-zinc-400">Community Score</div>
                <div className="font-mono text-sm font-semibold text-white tabular-nums">
                  {game.rating}
                </div>
              </div>
            </div>
          </div>

          <div className="mt-6 space-y-4">
            <div>
              <h4 className="text-xs font-semibold text-zinc-400 mb-2">
                Supported Competitive Modes
              </h4>
              <p className="text-sm text-zinc-200">
                {game.modes.join(' · ')}
              </p>
            </div>

            <div>
              <h4 className="text-xs font-semibold text-zinc-400 mb-1.5">
                Tactical Briefing
              </h4>
              <p className="text-sm text-purple-200/90 leading-relaxed">
                {game.tacticalNote}
              </p>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 min-h-[42px] rounded-lg border border-white/15 text-sm font-medium text-zinc-300 hover:text-white hover:border-white/30 transition-colors cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onRegisterSquad(game.divisionTag);
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[42px] rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-sm font-semibold neon-button cursor-pointer whitespace-nowrap"
            >
              Register Squad
              <ArrowUpRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
