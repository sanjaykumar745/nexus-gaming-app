import { useRef, useState } from 'react';
import { Grid3X3, Play, Sparkles, Volume2, VolumeX, Zap } from 'lucide-react';
import { soundFx } from '../../utils/soundFx';
import { MemoryMatchGame } from './MemoryMatchGame';
import { SnakeGame } from './SnakeGame';
import { TicTacToeGame } from './TicTacToeGame';

export type ArcadeGameId = 'tictactoe' | 'snake' | 'memory';

interface PlayGamesSectionProps {
  playerHandle?: string;
}

const ARCADE_CATALOG: Array<{
  id: ArcadeGameId;
  title: string;
  subtitle: string;
  summary: string;
  meta: string;
  Icon: typeof Grid3X3;
}> = [
  {
    id: 'tictactoe',
    title: 'Tic Tac Toe Arena',
    subtitle: 'Online Private Rooms · 2-Player Sync',
    summary:
      'Create a private room with a 6-character code, invite Player 2, and compete in real-time synchronized rounds or pass-and-play locally.',
    meta: 'Live WebSocket Sync · Scoreboard · Rematch',
    Icon: Grid3X3,
  },
  {
    id: 'snake',
    title: 'Neon Viper Snake',
    subtitle: 'Progressive Speed · Touch & Keyboard',
    summary:
      'Steer through the obsidian grid, collect energy orbs to grow, and survive rising speed levels with full mobile D-Pad and swipe controls.',
    meta: 'High Score · Level Scaling · Mobile D-Pad',
    Icon: Zap,
  },
  {
    id: 'memory',
    title: 'Memory Match Matrix',
    subtitle: '3 Difficulty Tiers · Timed Combo Scoring',
    summary:
      'Flip cards to pair Nexus gaming emblems before time slips away. Build consecutive match streaks across Easy, Medium, and Hard grids.',
    meta: 'Easy / Medium / Hard · Timer · Best Score',
    Icon: Sparkles,
  },
];

export function PlayGamesSection({ playerHandle }: PlayGamesSectionProps) {
  const [activeGame, setActiveGame] = useState<ArcadeGameId>('tictactoe');
  const [muted, setMuted] = useState(false);
  const stageRef = useRef<HTMLDivElement | null>(null);

  const handleLaunchGame = (gameId: ArcadeGameId) => {
    setActiveGame(gameId);
    stageRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  const toggleSound = () => {
    const nextMuted = !muted;
    soundFx.muted = nextMuted;
    setMuted(nextMuted);
  };

  const activeMeta =
    ARCADE_CATALOG.find((g) => g.id === activeGame) ?? ARCADE_CATALOG[0];

  return (
    <section
      id="play-games"
      className="py-20 lg:py-24 border-b border-purple-500/15 bg-[#07060B]"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10">
          <div>
            <p className="text-sm font-medium text-purple-400 mb-2">
              02. Play Games
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white [text-wrap:balance]">
              Nexus Interactive Arcade
            </h2>
            <p className="mt-2 text-sm sm:text-base text-zinc-300 max-w-2xl">
              Jump directly into three playable original games. Challenge a friend in synchronized Tic Tac Toe rooms, chase high scores in Snake, or clear the Memory Match grid.
            </p>
          </div>

          <button
            type="button"
            onClick={toggleSound}
            aria-pressed={muted}
            className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-lg border border-purple-500/30 bg-[#100D1B] hover:border-purple-400 text-xs font-semibold text-zinc-200 transition-colors w-fit whitespace-nowrap cursor-pointer"
          >
            {muted ? (
              <>
                <VolumeX className="w-4 h-4 text-zinc-400" />
                Sound Muted
              </>
            ) : (
              <>
                <Volume2 className="w-4 h-4 text-purple-400" />
                Sound Effects On
              </>
            )}
          </button>
        </div>

        {/* 3 Interactive Game Selector Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-10">
          {ARCADE_CATALOG.map((item) => {
            const IconComp = item.Icon;
            const isSelected = activeGame === item.id;
            return (
              <article
                key={item.id}
                className={`flex flex-col justify-between rounded-xl p-6 border transition-all duration-200 ${
                  isSelected
                    ? 'bg-[#140F24] border-purple-400/70 neon-edge'
                    : 'bg-[#100D1B] border-purple-500/20 neon-edge-hover'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-3 mb-4">
                    <div className="w-11 h-11 rounded-lg bg-purple-600/20 border border-purple-500/35 flex items-center justify-center text-purple-300">
                      <IconComp className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <span className="text-xs font-medium text-purple-300">
                      {isSelected ? 'Loaded in Stage' : 'Ready to Play'}
                    </span>
                  </div>

                  <p className="text-xs text-zinc-400 mb-1">{item.subtitle}</p>
                  <h3 className="font-display text-2xl font-bold text-white">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm text-zinc-300 leading-relaxed">
                    {item.summary}
                  </p>
                </div>

                <div className="mt-6 pt-4 border-t border-white/10 space-y-4">
                  <p className="text-xs text-zinc-400">{item.meta}</p>
                  <button
                    type="button"
                    onClick={() => handleLaunchGame(item.id)}
                    className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] rounded-lg text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      isSelected
                        ? 'bg-purple-500 text-white neon-button'
                        : 'bg-purple-600 hover:bg-purple-500 text-white neon-button'
                    }`}
                  >
                    <Play className="w-4 h-4" />
                    Play {item.title.split(' ')[0] === 'Memory' ? 'Memory Match' : item.title.split(' ')[0] === 'Neon' ? 'Snake' : 'Tic Tac Toe'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>

        {/* Live Interactive Game Stage */}
        <div
          ref={stageRef}
          className="rounded-xl bg-[#100D1B] border border-purple-500/30 p-5 sm:p-8 neon-edge"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 mb-6 border-b border-white/10">
            <div>
              <p className="text-xs font-medium text-purple-400">
                Active Game Stage
              </p>
              <h3 className="font-display text-2xl sm:text-3xl font-bold text-white">
                {activeMeta.title}
              </h3>
            </div>

            {/* Quick Stage Switcher */}
            <div
              role="tablist"
              aria-label="Switch active arcade game"
              className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#090710] border border-purple-500/20 w-fit"
            >
              {ARCADE_CATALOG.map((g) => {
                const active = activeGame === g.id;
                return (
                  <button
                    key={g.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveGame(g.id)}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-purple-600 text-white'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {g.id === 'tictactoe'
                      ? 'Tic Tac Toe'
                      : g.id === 'snake'
                      ? 'Snake'
                      : 'Memory Match'}
                  </button>
                );
              })}
            </div>
          </div>

          {activeGame === 'tictactoe' && (
            <TicTacToeGame defaultPlayerName={playerHandle || 'Player'} />
          )}
          {activeGame === 'snake' && <SnakeGame />}
          {activeGame === 'memory' && <MemoryMatchGame />}
        </div>
      </div>
    </section>
  );
}
