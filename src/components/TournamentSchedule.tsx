import { useMemo, useState } from 'react';
import { ArrowRight, Calendar, Clock, Eye, MapPin, Trophy, Users } from 'lucide-react';
import { TournamentGame, TournamentMatch, TournamentRegistration } from '../data/nexusData';

interface TournamentScheduleProps {
  matches: TournamentMatch[];
  registrations: TournamentRegistration[];
  onRegisterMatch: (game: TournamentGame, tournamentId: string) => void;
  onViewDetails: (match: TournamentMatch, filledSlots: number) => void;
}

type ScheduleFilter = 'All' | 'Free Fire' | 'BGMI' | 'Valorant';
const SCHEDULE_TABS: ScheduleFilter[] = ['All', 'Free Fire', 'BGMI', 'Valorant'];

export function TournamentSchedule({
  matches,
  registrations,
  onRegisterMatch,
  onViewDetails,
}: TournamentScheduleProps) {
  const [filter, setFilter] = useState<ScheduleFilter>('All');

  const filteredMatches = useMemo(() => {
    if (filter === 'All') return matches;
    return matches.filter((m) => m.game === filter);
  }, [matches, filter]);

  const getDynamicRegisteredCount = (match: TournamentMatch) => {
    const userAdded = registrations.filter(
      (reg) =>
        reg.tournamentId === match.id &&
        reg.status !== 'rejected' &&
        !reg.id.startsWith('REG-840')
    ).length;
    return Math.min(match.maxSquads, (match.registeredSquads || 0) + userAdded);
  };

  return (
    <section
      id="schedule"
      data-soundfx="tournament"
      className="py-20 lg:py-24 border-b border-purple-500/15 bg-[#07060B]"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10">
          <div>
            <p className="text-sm font-medium text-purple-400 mb-2">
              05. Tournament Schedule
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white [text-wrap:balance]">
              Upcoming Matches &amp; Qualifier Brackets
            </h2>
          </div>

          <div
            role="group"
            aria-label="Filter tournament schedule by game"
            className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#100D1B] border border-purple-500/20 w-fit"
          >
            {SCHEDULE_TABS.map((tab) => {
              const active = filter === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFilter(tab)}
                  className={`px-3.5 py-1.5 min-h-[34px] rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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

        {filteredMatches.length === 0 ? (
          <div className="rounded-xl bg-[#100D1B] border border-purple-500/20 p-8 text-center text-sm text-zinc-400">
            No {filter === 'All' ? '' : `${filter} `}tournaments are scheduled right now. Check back soon for the next qualifier drop.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredMatches.map((match) => {
              const filled = getDynamicRegisteredCount(match);
              const slotsLeft = Math.max(0, match.maxSquads - filled);
              const fillPct = Math.min(
                100,
                Math.round((filled / Math.max(1, match.maxSquads)) * 100)
              );
              const targetGame: TournamentGame =
                match.game === 'BGMI' ? 'BGMI' : 'Free Fire';
              const isClosed =
                match.status === 'Closed' ||
                match.status === 'Completed' ||
                slotsLeft === 0;

              return (
                <article
                  key={match.id}
                  className="flex flex-col justify-between rounded-xl bg-[#100D1B] border border-purple-500/20 p-6 neon-edge-hover"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs text-zinc-400 mb-3">
                      <span className="font-semibold text-purple-300">{match.game}</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{match.mode}</span>
                      <span
                        className={`ml-auto font-mono shrink-0 ${
                          match.status === 'Closed' || match.status === 'Completed'
                            ? 'text-rose-300'
                            : 'text-zinc-200'
                        }`}
                      >
                        {match.status}
                      </span>
                    </div>

                    <h3 className="font-display text-2xl font-bold text-white leading-snug">
                      {match.title}
                    </h3>

                    <div className="mt-4 space-y-2.5 text-sm text-zinc-300">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <Calendar className="w-4 h-4 text-purple-400 shrink-0" aria-hidden="true" />
                        <span className="font-mono text-xs sm:text-sm tabular-nums">{match.date}</span>
                        <span aria-hidden="true" className="text-zinc-600">·</span>
                        <Clock className="w-4 h-4 text-purple-400 shrink-0" aria-hidden="true" />
                        <span className="font-mono text-xs sm:text-sm tabular-nums">{match.time}</span>
                      </div>

                      <div className="flex items-center gap-2.5">
                        <MapPin className="w-4 h-4 text-purple-400 shrink-0" aria-hidden="true" />
                        <span>Map: {match.map}</span>
                      </div>

                      <div className="flex items-center gap-2.5">
                        <Trophy className="w-4 h-4 text-purple-400 shrink-0" aria-hidden="true" />
                        <span className="font-mono tabular-nums text-white font-semibold">
                          {match.prizePool}
                        </span>
                        <span className="text-xs text-zinc-400">({match.entryFee})</span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-6 pt-4 border-t border-white/10 space-y-4">
                    <div>
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className="inline-flex items-center gap-1.5 text-zinc-400">
                          <Users className="w-3.5 h-3.5 text-purple-400" aria-hidden="true" />
                          Squad Slots
                        </span>
                        <span className="font-mono tabular-nums text-zinc-200">
                          {filled}/{match.maxSquads} ({slotsLeft} left)
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-purple-500 transition-all duration-300"
                          style={{ width: `${fillPct}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <button
                        type="button"
                        onClick={() => onViewDetails(match, filled)}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 min-h-[42px] rounded-lg border border-purple-500/35 bg-[#151026] hover:bg-purple-600/25 text-purple-200 hover:text-white text-sm font-semibold whitespace-nowrap cursor-pointer transition-colors"
                      >
                        <Eye className="w-4 h-4" />
                        Details
                      </button>
                      <button
                        type="button"
                        disabled={isClosed}
                        onClick={() => onRegisterMatch(targetGame, match.id)}
                        className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] rounded-lg bg-purple-600 hover:bg-purple-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold neon-button whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
                      >
                        {isClosed
                          ? match.status === 'Completed'
                            ? 'Completed'
                            : 'Closed'
                          : match.game === 'Valorant'
                          ? 'Register Inquiry'
                          : `Register ${match.game}`}
                        {!isClosed && <ArrowRight className="w-4 h-4" />}
                      </button>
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
