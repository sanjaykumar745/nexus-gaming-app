import { useMemo, useState } from 'react';
import { Bookmark, ChevronRight, Search, X } from 'lucide-react';
import { FEATURED_GAMES, GameGenre, GameItem } from '../data/nexusData';
import { ResilientImage } from './ResilientImage';

interface FeaturedGamesProps {
  onSelectGame: (game: GameItem) => void;
}

const GENRE_FILTERS: GameGenre[] = ['All', 'Battle Royale', 'Tactical FPS', 'Arena Racing'];

export function FeaturedGames({ onSelectGame }: FeaturedGamesProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeGenre, setActiveGenre] = useState<GameGenre>('All');
  const [savedIds, setSavedIds] = useState<string[]>(['free-fire-max', 'bgmi']);

  const filteredGames = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return FEATURED_GAMES.filter((game) => {
      const matchesGenre = activeGenre === 'All' || game.genre === activeGenre;
      if (!matchesGenre) return false;
      if (!query) return true;
      return (
        game.title.toLowerCase().includes(query) ||
        game.genre.toLowerCase().includes(query) ||
        game.platform.toLowerCase().includes(query) ||
        game.modes.some((m) => m.toLowerCase().includes(query))
      );
    });
  }, [searchQuery, activeGenre]);

  const toggleSaved = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setSavedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  return (
    <section id="games" className="py-20 lg:py-24 border-b border-purple-500/15 bg-[#07060B]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header + Search & Filter Toolbar */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10">
          <div>
            <p className="text-sm font-medium text-purple-400 mb-2">
              01. Featured Arenas
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white [text-wrap:balance]">
              Competitive Game Catalog
            </h2>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            {/* Search Games Input */}
            <div className="relative min-w-[260px]">
              <Search
                className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search games, modes, platforms..."
                aria-label="Search games"
                className="w-full min-h-[42px] pl-10 pr-9 py-2 rounded-lg bg-[#100D1B] border border-purple-500/25 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-purple-400 focus:ring-2 focus:ring-purple-500/30 transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search query"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-white transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Segmented Genre Filter Controls */}
            <div
              role="group"
              aria-label="Filter games by genre"
              className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#100D1B] border border-purple-500/20"
            >
              {GENRE_FILTERS.map((genre) => {
                const isActive = activeGenre === genre;
                return (
                  <button
                    key={genre}
                    type="button"
                    onClick={() => setActiveGenre(genre)}
                    className={`px-3 py-1.5 min-h-[34px] text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isActive
                        ? 'bg-purple-600 text-white shadow-sm'
                        : 'text-zinc-400 hover:text-white hover:bg-purple-500/10'
                    }`}
                  >
                    {genre}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Interactive Game Cards Grid */}
        {filteredGames.length === 0 ? (
          <div className="rounded-xl border border-purple-500/20 bg-[#100D1B] p-12 text-center">
            <p className="text-base font-medium text-white mb-2">
              No games match "{searchQuery}"
            </p>
            <p className="text-sm text-zinc-400 mb-5">
              Try clearing your search filter or switching back to all genres.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setActiveGenre('All');
              }}
              className="px-4 py-2 min-h-[40px] rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredGames.map((game) => {
              const isSaved = savedIds.includes(game.id);
              return (
                <article
                  key={game.id}
                  onClick={() => onSelectGame(game)}
                  onKeyDown={(e) => {
                    if (e.target !== e.currentTarget) return;
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectGame(game);
                    }
                  }}
                  tabIndex={0}
                  role="button"
                  aria-label={`Open details for ${game.title}`}
                  className="group relative flex flex-col rounded-xl bg-[#100D1B] border border-purple-500/20 overflow-hidden neon-edge-hover cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
                >
                  {/* Card Visual */}
                  <div className="relative aspect-[4/3] overflow-hidden bg-[#0A0812]">
                    <ResilientImage
                      src={game.image}
                      alt={`${game.title} arena artwork`}
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#100D1B] via-[#100D1B]/25 to-transparent" />
                    <button
                      type="button"
                      onClick={(e) => toggleSaved(game.id, e)}
                      aria-label={isSaved ? `Remove ${game.title} from saved` : `Save ${game.title}`}
                      aria-pressed={isSaved}
                      className={`absolute top-3 right-3 w-10 h-10 rounded-lg flex items-center justify-center border transition-colors cursor-pointer ${
                        isSaved
                          ? 'bg-purple-600/90 border-purple-400 text-white'
                          : 'bg-[#07060B]/75 border-white/15 text-zinc-300 hover:text-white hover:border-purple-400/60'
                      }`}
                    >
                      <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} />
                    </button>
                  </div>

                  {/* Card Body — Unboxed Clean Metadata */}
                  <div className="flex flex-col flex-1 p-5 sm:p-6">
                    <div className="flex items-center gap-2 text-xs text-zinc-400 mb-2">
                      <span className="text-purple-300 font-medium">{game.genre}</span>
                      <span aria-hidden="true">·</span>
                      <span>{game.platform}</span>
                    </div>

                    <h3 className="font-display text-2xl font-bold text-white group-hover:text-purple-300 transition-colors">
                      {game.title}
                    </h3>

                    <p className="mt-2 text-sm text-zinc-300 leading-relaxed line-clamp-2 flex-1">
                      {game.summary}
                    </p>

                    <div className="mt-5 pt-4 border-t border-white/10 flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3 text-xs font-mono tabular-nums text-zinc-300">
                        <span>{game.activePlayers}</span>
                        <span aria-hidden="true" className="text-zinc-600">/</span>
                        <span className="text-purple-300">{game.prizePool}</span>
                      </div>

                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-purple-300 group-hover:text-white transition-colors whitespace-nowrap shrink-0">
                        Inspect
                        <ChevronRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                      </span>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
