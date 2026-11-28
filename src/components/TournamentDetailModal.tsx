import { useEffect } from 'react';
import {
  ArrowRight,
  Calendar,
  Clock,
  MapPin,
  ShieldCheck,
  Ticket,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import type { TournamentGame, TournamentMatch } from '../data/nexusData';

interface TournamentDetailModalProps {
  tournament: TournamentMatch | null;
  filledSlots: number;
  onClose: () => void;
  onRegisterSquad: (game: TournamentGame, tournamentId: string) => void;
}

export function TournamentDetailModal({
  tournament,
  filledSlots,
  onClose,
  onRegisterSquad,
}: TournamentDetailModalProps) {
  useEffect(() => {
    if (!tournament) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [tournament, onClose]);

  if (!tournament) return null;

  const isRegistrationClosed =
    tournament.status === 'Closed' ||
    tournament.status === 'Completed' ||
    filledSlots >= tournament.maxSquads;

  const slotsLeft = Math.max(0, tournament.maxSquads - filledSlots);
  const fillPct = Math.min(
    100,
    Math.round((filledSlots / Math.max(1, tournament.maxSquads)) * 100)
  );
  const targetGame: TournamentGame =
    tournament.game === 'BGMI' ? 'BGMI' : 'Free Fire';

  const statusColor =
    tournament.status === 'Open'
      ? 'text-emerald-300 border-emerald-500/35 bg-emerald-500/10'
      : tournament.status === 'Filling Fast'
      ? 'text-amber-300 border-amber-500/35 bg-amber-500/10'
      : tournament.status === 'Check-In Soon'
      ? 'text-purple-300 border-purple-500/35 bg-purple-500/15'
      : 'text-rose-300 border-rose-500/35 bg-rose-500/10';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="tournament-detail-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl rounded-xl bg-[#0F0C1A] border border-purple-500/35 neon-edge overflow-hidden max-h-[90vh] overflow-y-auto p-6 sm:p-8"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5 mb-2">
              <span className="text-xs font-semibold text-purple-300">
                {tournament.game}
              </span>
              <span aria-hidden="true" className="text-zinc-600">
                ·
              </span>
              <span className="text-xs text-zinc-300">{tournament.mode}</span>
              <span
                className={`px-2.5 py-0.5 rounded-md border text-xs font-semibold ${statusColor}`}
              >
                {tournament.status}
              </span>
            </div>
            <h3
              id="tournament-detail-title"
              className="font-display text-2xl sm:text-3xl font-bold text-white"
            >
              {tournament.title}
            </h3>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close tournament details"
            className="w-10 h-10 rounded-lg bg-[#07060B]/80 border border-white/15 text-zinc-200 hover:text-white hover:border-purple-400 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Key Tournament Specs Grid */}
        <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4 border-y border-white/10 py-5">
          <div className="flex items-center gap-3">
            <Calendar className="w-4 h-4 text-purple-400 shrink-0" aria-hidden="true" />
            <div>
              <div className="text-xs text-zinc-400">Match Date</div>
              <div className="font-mono text-sm font-semibold text-white tabular-nums">
                {tournament.date}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Clock className="w-4 h-4 text-purple-400 shrink-0" aria-hidden="true" />
            <div>
              <div className="text-xs text-zinc-400">Check-In &amp; Start Time</div>
              <div className="font-mono text-sm font-semibold text-white tabular-nums">
                {tournament.time}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Trophy className="w-4 h-4 text-purple-400 shrink-0" aria-hidden="true" />
            <div>
              <div className="text-xs text-zinc-400">Prize Pool</div>
              <div className="font-mono text-sm font-semibold text-emerald-300 tabular-nums">
                {tournament.prizePool}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Ticket className="w-4 h-4 text-purple-400 shrink-0" aria-hidden="true" />
            <div>
              <div className="text-xs text-zinc-400">Entry Fee</div>
              <div className="font-mono text-sm font-semibold text-white tabular-nums">
                {tournament.entryFee}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <MapPin className="w-4 h-4 text-purple-400 shrink-0" aria-hidden="true" />
            <div>
              <div className="text-xs text-zinc-400">Battleground Map</div>
              <div className="text-sm font-semibold text-white">
                {tournament.map || 'Official Competitive Rotation'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Users className="w-4 h-4 text-purple-400 shrink-0" aria-hidden="true" />
            <div>
              <div className="text-xs text-zinc-400">Squad Capacity</div>
              <div className="font-mono text-sm font-semibold text-white tabular-nums">
                {filledSlots} / {tournament.maxSquads} squads ({slotsLeft} open)
              </div>
            </div>
          </div>
        </div>

        {/* Slot Progress */}
        <div className="mt-5">
          <div className="flex items-center justify-between text-xs text-zinc-400 mb-1.5">
            <span>Lobby Registration Progress</span>
            <span className="font-mono text-zinc-200 tabular-nums">{fillPct}% filled</span>
          </div>
          <div className="h-2 w-full rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full rounded-full bg-purple-500 transition-all duration-300"
              style={{ width: `${fillPct}%` }}
            />
          </div>
        </div>

        {/* Fair Play & Lobby Briefing */}
        <div className="mt-6 rounded-lg bg-[#090710] border border-purple-500/20 p-4 space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-purple-300">
            <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
            Tournament Rules &amp; Room Credentials
          </div>
          <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
            Captain Email &amp; verified numeric {tournament.game} UIDs for all roster players are required before submission. Custom room IDs and passcodes are dispatched 45 minutes before {tournament.time} to approved squads.
          </p>
        </div>

        <div className="mt-7 flex flex-wrap items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 min-h-[42px] rounded-lg border border-white/15 text-sm font-medium text-zinc-300 hover:text-white hover:border-white/30 transition-colors cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            disabled={isRegistrationClosed}
            onClick={() => {
              onClose();
              onRegisterSquad(targetGame, tournament.id);
            }}
            className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[42px] rounded-lg bg-purple-600 hover:bg-purple-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold neon-button cursor-pointer whitespace-nowrap"
          >
            {isRegistrationClosed
              ? tournament.status === 'Completed'
                ? 'Tournament Completed'
                : 'Registration Closed'
              : tournament.game === 'Valorant'
              ? 'Register Inquiry'
              : `Register ${tournament.game} Squad`}
            {!isRegistrationClosed && <ArrowRight className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </div>
  );
}
