import { useMemo, useState } from 'react';
import { ArrowUpDown, Search } from 'lucide-react';
import { LEADERBOARD_PLAYERS, LeaderboardEntry } from '../data/nexusData';

type DivisionFilter = 'All' | 'Free Fire' | 'BGMI' | 'Valorant' | 'Apex Legends';
type SortField = 'points' | 'kdRatio' | 'winRate';

const DIVISION_TABS: DivisionFilter[] = ['All', 'Free Fire', 'BGMI', 'Valorant', 'Apex Legends'];

export function LeaderboardSection() {
  const [division, setDivision] = useState<DivisionFilter>('All');
  const [playerQuery, setPlayerQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortField>('points');
  const [sortAsc, setSortAsc] = useState(false);

  const handleSort = (field: SortField) => {
    if (sortBy === field) {
      setSortAsc((prev) => !prev);
    } else {
      setSortBy(field);
      setSortAsc(false);
    }
  };

  const rows = useMemo(() => {
    const q = playerQuery.trim().toLowerCase();
    const filtered = LEADERBOARD_PLAYERS.filter((player) => {
      const matchesGame = division === 'All' || player.game === division;
      if (!matchesGame) return false;
      if (!q) return true;
      return (
        player.handle.toLowerCase().includes(q) ||
        player.clan.toLowerCase().includes(q) ||
        player.game.toLowerCase().includes(q)
      );
    });

    return [...filtered].sort((a, b) => {
      const diff = a[sortBy] - b[sortBy];
      return sortAsc ? diff : -diff;
    });
  }, [division, playerQuery, sortBy, sortAsc]);

  const formatRank = (index: number, entry: LeaderboardEntry) => {
    const pos = division === 'All' && !playerQuery && !sortAsc && sortBy === 'points'
      ? entry.rank
      : index + 1;
    return pos < 10 ? `0${pos}` : `${pos}`;
  };

  return (
    <section id="leaderboard" className="py-20 lg:py-24 border-b border-purple-500/15 bg-[#090710]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-8">
          <div>
            <p className="text-sm font-medium text-purple-400 mb-2">
              08. Player Leaderboard
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white [text-wrap:balance]">
              Season Standings &amp; Top Competitors
            </h2>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            {/* Player Search */}
            <div className="relative min-w-[220px]">
              <Search
                className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={playerQuery}
                onChange={(e) => setPlayerQuery(e.target.value)}
                placeholder="Find player or clan..."
                aria-label="Search leaderboard players"
                className="w-full min-h-[40px] pl-10 pr-3.5 py-2 rounded-lg bg-[#100D1B] border border-purple-500/25 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-purple-400 focus:ring-2 focus:ring-purple-500/30 transition-colors"
              />
            </div>

            {/* Game Division Filter */}
            <div
              role="group"
              aria-label="Filter leaderboard by game"
              className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#100D1B] border border-purple-500/20"
            >
              {DIVISION_TABS.map((tab) => {
                const active = division === tab;
                return (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setDivision(tab)}
                    className={`px-3 py-1.5 min-h-[34px] rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-purple-600 text-white'
                        : 'text-zinc-400 hover:text-white hover:bg-purple-500/10'
                    }`}
                  >
                    {tab}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Responsive Tabular Standings Table */}
        <div className="rounded-xl border border-purple-500/25 bg-[#100D1B] overflow-hidden neon-edge">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[640px]">
              <thead>
                <tr className="border-b border-white/10 bg-[#141023] text-xs font-semibold text-zinc-400">
                  <th scope="col" className="py-3.5 px-5 w-20">Rank</th>
                  <th scope="col" className="py-3.5 px-5">Player</th>
                  <th scope="col" className="py-3.5 px-5">Division</th>
                  <th scope="col" className="py-3.5 px-5 text-right">Matches</th>
                  <th scope="col" className="py-3.5 px-5 text-right">
                    <button
                      type="button"
                      onClick={() => handleSort('kdRatio')}
                      className="inline-flex items-center gap-1 hover:text-white transition-colors cursor-pointer"
                    >
                      K/D Ratio
                      <ArrowUpDown className="w-3.5 h-3.5 text-purple-400" />
                    </button>
                  </th>
                  <th scope="col" className="py-3.5 px-5 text-right">
                    <button
                      type="button"
                      onClick={() => handleSort('winRate')}
                      className="inline-flex items-center gap-1 hover:text-white transition-colors cursor-pointer"
                    >
                      Win Rate
                      <ArrowUpDown className="w-3.5 h-3.5 text-purple-400" />
                    </button>
                  </th>
                  <th scope="col" className="py-3.5 px-5 text-right">
                    <button
                      type="button"
                      onClick={() => handleSort('points')}
                      className="inline-flex items-center gap-1 hover:text-white transition-colors cursor-pointer"
                    >
                      Season Pts
                      <ArrowUpDown className="w-3.5 h-3.5 text-purple-400" />
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/8 text-sm">
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 px-5 text-center text-zinc-400">
                      No players matched your filter. Try clearing the search box.
                    </td>
                  </tr>
                ) : (
                  rows.map((player, index) => {
                    const rankLabel = formatRank(index, player);
                    const isTopThree = index < 3 && sortBy === 'points' && !sortAsc;
                    return (
                      <tr
                        key={player.handle}
                        className="hover:bg-purple-500/10 transition-colors"
                      >
                        <td className="py-3.5 px-5 font-mono tabular-nums font-semibold">
                          <span
                            className={
                              isTopThree ? 'text-purple-300' : 'text-zinc-400'
                            }
                          >
                            {rankLabel}
                          </span>
                        </td>
                        <td className="py-3.5 px-5">
                          <div className="flex items-center gap-2.5">
                            <span className="font-semibold text-white">
                              {player.handle}
                            </span>
                            <span className="font-mono text-xs text-zinc-400">
                              [{player.clan}]
                            </span>
                          </div>
                        </td>
                        <td className="py-3.5 px-5 text-zinc-300">{player.game}</td>
                        <td className="py-3.5 px-5 text-right font-mono tabular-nums text-zinc-300">
                          {player.matches}
                        </td>
                        <td className="py-3.5 px-5 text-right font-mono tabular-nums text-white">
                          {player.kdRatio.toFixed(2)}
                        </td>
                        <td className="py-3.5 px-5 text-right font-mono tabular-nums text-zinc-200">
                          {player.winRate.toFixed(1)}%
                        </td>
                        <td className="py-3.5 px-5 text-right font-mono tabular-nums font-semibold text-purple-300">
                          {player.points.toLocaleString()}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
}
