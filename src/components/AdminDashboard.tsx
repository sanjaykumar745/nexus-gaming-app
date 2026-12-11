import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  Eye,
  Pencil,
  Plus,
  Search,
  Trash2,
  Trophy,
  UploadCloud,
  Users,
  X,
} from 'lucide-react';
import {
  RegistrationStatus,
  TournamentMatch,
  TournamentRegistration,
  TournamentStatus,
  UserAccount,
} from '../data/nexusData';
import type { AdminKnockoutBracket } from '../data/knockout';
import {
  ADMIN_UID,
  auth,
  isAdminUidConfigured,
  isVerifiedAdminUid,
} from '../firebase';

export type AdminTournamentGame = TournamentMatch['game'];

export interface TournamentFormInput {
  title: string;
  game: AdminTournamentGame;
  entryFee: string;
  prizePool: string;
  maxSquads: number;
  date: string;
  time: string;
  status: TournamentStatus;
  mode: string;
  map: string;
}

interface AdminDashboardProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: UserAccount | null;
  firebaseUid: string | null;
  onOpenAuth: () => void;
  registrations: TournamentRegistration[];
  onUpdateStatus: (id: string, status: RegistrationStatus) => Promise<void>;
  onDeleteRegistration: (id: string) => void;
  cloudNotice?: string | null;
  tournaments: TournamentMatch[];
  hasCloudTournaments: boolean;
  tournamentsNotice?: string | null;
  onCreateTournament: (data: TournamentFormInput) => Promise<void>;
  onUpdateTournament: (id: string, data: TournamentFormInput) => Promise<void>;
  onDeleteTournament: (id: string) => Promise<void>;
  onImportStarterTournaments: () => Promise<void>;
  knockoutBrackets: AdminKnockoutBracket[];
  onKnockoutAction: (
    tournamentId: string,
    action: Record<string, unknown>
  ) => Promise<void>;
  onLoadKnockoutScreenshot: (
    tournamentId: string,
    matchId: string,
    submissionId: string
  ) => Promise<Blob>;
}

type AdminTab = 'registrations' | 'tournaments' | 'knockout';
type GameFilter = 'All' | 'Free Fire' | 'BGMI';
type StatusFilter = 'all' | RegistrationStatus;

const TOURNAMENT_STATUSES: TournamentStatus[] = [
  'Open',
  'Filling Fast',
  'Check-In Soon',
  'Closed',
  'Completed',
];

function AnimatedNumber({ value }: { value: number }) {
  const [displayValue, setDisplayValue] = useState(0);
  const currentValue = useRef(0);

  useEffect(() => {
    const startValue = currentValue.current;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      currentValue.current = value;
      setDisplayValue(value);
      return;
    }

    const startTime = performance.now();
    let frameId = 0;
    const animate = (time: number) => {
      const progress = Math.min((time - startTime) / 650, 1);
      const easedProgress = 1 - (1 - progress) ** 3;
      const nextValue = Math.round(
        startValue + (value - startValue) * easedProgress
      );
      currentValue.current = nextValue;
      setDisplayValue(nextValue);
      if (progress < 1) frameId = requestAnimationFrame(animate);
    };

    frameId = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frameId);
  }, [value]);

  return <>{displayValue.toLocaleString()}</>;
}

function defaultModeForGame(game: AdminTournamentGame): string {
  if (game === 'BGMI') return '64-Player Pro Lobby';
  if (game === 'Valorant') return '5v5 Premier Bracket';
  return 'Battle Royale Squads';
}

function defaultMapForGame(game: AdminTournamentGame): string {
  if (game === 'BGMI') return 'Erangel 2.0';
  if (game === 'Valorant') return 'Ascent / Haven';
  return 'Bermuda Remastered';
}

export function AdminDashboard({
  isOpen,
  onClose,
  currentUser,
  firebaseUid,
  onOpenAuth,
  registrations,
  onUpdateStatus,
  onDeleteRegistration,
  cloudNotice,
  tournaments,
  hasCloudTournaments,
  tournamentsNotice,
  onCreateTournament,
  onUpdateTournament,
  onDeleteTournament,
  onImportStarterTournaments,
  knockoutBrackets,
  onKnockoutAction,
  onLoadKnockoutScreenshot,
}: AdminDashboardProps) {
  const isVerifiedAdmin = Boolean(
    currentUser &&
      firebaseUid &&
      auth.currentUser?.uid === firebaseUid &&
      isVerifiedAdminUid(firebaseUid)
  );

  const [activeTab, setActiveTab] = useState<AdminTab>('registrations');

  // Registration filters
  const [searchQuery, setSearchQuery] = useState('');
  const [gameFilter, setGameFilter] = useState<GameFilter>('All');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // Tournament management state
  const [tournamentFormOpen, setTournamentFormOpen] = useState(false);
  const [editingTournamentId, setEditingTournamentId] = useState<string | null>(null);
  const [tTitle, setTTitle] = useState('');
  const [tGame, setTGame] = useState<AdminTournamentGame>('Free Fire');
  const [tEntryFee, setTEntryFee] = useState('Free Entry');
  const [tPrizePool, setTPrizePool] = useState('$15,000');
  const [tMaxSquads, setTMaxSquads] = useState('48');
  const [tDate, setTDate] = useState('');
  const [tTime, setTTime] = useState('19:00 IST');
  const [tStatus, setTStatus] = useState<TournamentStatus>('Open');
  const [tMode, setTMode] = useState(defaultModeForGame('Free Fire'));
  const [tMap, setTMap] = useState(defaultMapForGame('Free Fire'));
  const [tError, setTError] = useState('');
  const [tSubmitting, setTSubmitting] = useState(false);
  const [tSuccess, setTSuccess] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [importingStarter, setImportingStarter] = useState(false);
  const [knockoutError, setKnockoutError] = useState('');
  const [knockoutBusy, setKnockoutBusy] = useState('');
  const [screenshotPreview, setScreenshotPreview] = useState<{
    url: string;
    title: string;
  } | null>(null);

  useEffect(() => {
    return () => {
      if (screenshotPreview) URL.revokeObjectURL(screenshotPreview.url);
    };
  }, [screenshotPreview]);

  const performKnockoutAction = async (
    tournamentId: string,
    key: string,
    action: Record<string, unknown>
  ) => {
    setKnockoutError('');
    setKnockoutBusy(key);
    try {
      await onKnockoutAction(tournamentId, action);
    } catch (error) {
      setKnockoutError(
        error instanceof Error ? error.message : 'Knockout action could not be completed.'
      );
    } finally {
      setKnockoutBusy('');
    }
  };

  const openScreenshotPreview = async (
    tournamentId: string,
    matchId: string,
    submissionId: string,
    title: string
  ) => {
    setKnockoutError('');
    setKnockoutBusy(`screenshot:${submissionId}`);
    try {
      const blob = await onLoadKnockoutScreenshot(tournamentId, matchId, submissionId);
      setScreenshotPreview((previous) => {
        if (previous) URL.revokeObjectURL(previous.url);
        return { url: URL.createObjectURL(blob), title };
      });
    } catch (error) {
      setKnockoutError(
        error instanceof Error ? error.message : 'Could not load the private screenshot.'
      );
    } finally {
      setKnockoutBusy('');
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const counts = useMemo(() => {
    return {
      total: registrations.length,
      pending: registrations.filter((r) => r.status === 'pending').length,
      approved: registrations.filter((r) => r.status === 'approved').length,
      rejected: registrations.filter((r) => r.status === 'rejected').length,
      freeFire: registrations.filter((r) => r.game === 'Free Fire').length,
      bgmi: registrations.filter((r) => r.game === 'BGMI').length,
    };
  }, [registrations]);

  const tournamentCounts = useMemo(() => {
    return {
      total: tournaments.length,
      active: tournaments.filter(
        (t) => t.status === 'Open' || t.status === 'Filling Fast' || t.status === 'Check-In Soon'
      ).length,
      freeFire: tournaments.filter((t) => t.game === 'Free Fire').length,
      bgmiAndVal: tournaments.filter(
        (t) => t.game === 'BGMI' || t.game === 'Valorant'
      ).length,
    };
  }, [tournaments]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return registrations.filter((reg) => {
      if (gameFilter !== 'All' && reg.game !== gameFilter) return false;
      if (statusFilter !== 'all' && reg.status !== statusFilter) return false;
      if (!q) return true;
      return (
        reg.squadName.toLowerCase().includes(q) ||
        reg.squadTag.toLowerCase().includes(q) ||
        reg.captainName.toLowerCase().includes(q) ||
        reg.captainUid.includes(q) ||
        reg.id.toLowerCase().includes(q) ||
        reg.members.some(
          (m) =>
            m.playerName.toLowerCase().includes(q) || m.gameUid.includes(q)
        )
      );
    });
  }, [registrations, gameFilter, statusFilter, searchQuery]);

  if (!isOpen) return null;

  const openCreateTournamentForm = () => {
    setEditingTournamentId(null);
    setTTitle('');
    setTGame('Free Fire');
    setTEntryFee('Free Entry');
    setTPrizePool('$15,000');
    setTMaxSquads('48');
    setTDate('');
    setTTime('19:00 IST');
    setTStatus('Open');
    setTMode(defaultModeForGame('Free Fire'));
    setTMap(defaultMapForGame('Free Fire'));
    setTError('');
    setTSuccess('');
    setTournamentFormOpen(true);
  };

  const openEditTournamentForm = (match: TournamentMatch) => {
    setEditingTournamentId(match.id);
    setTTitle(match.title);
    setTGame(match.game);
    setTEntryFee(match.entryFee);
    setTPrizePool(match.prizePool);
    setTMaxSquads(String(match.maxSquads));
    setTDate(match.date);
    setTTime(match.time);
    setTStatus(match.status);
    setTMode(match.mode || defaultModeForGame(match.game));
    setTMap(match.map || defaultMapForGame(match.game));
    setTError('');
    setTSuccess('');
    setTournamentFormOpen(true);
  };

  const handleTournamentGameChange = (nextGame: AdminTournamentGame) => {
    const prevDefaultMode = defaultModeForGame(tGame);
    const prevDefaultMap = defaultMapForGame(tGame);
    setTGame(nextGame);
    if (!tMode.trim() || tMode === prevDefaultMode) {
      setTMode(defaultModeForGame(nextGame));
    }
    if (!tMap.trim() || tMap === prevDefaultMap) {
      setTMap(defaultMapForGame(nextGame));
    }
  };

  const handleTournamentSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (tSubmitting) return;
    setTError('');
    setTSuccess('');

    const cleanTitle = tTitle.trim();
    const cleanEntryFee = tEntryFee.trim();
    const cleanPrizePool = tPrizePool.trim();
    const parsedMaxSquads = Number.parseInt(tMaxSquads.trim(), 10);
    const cleanDate = tDate.trim();
    const cleanTime = tTime.trim();
    const cleanMode = tMode.trim() || defaultModeForGame(tGame);
    const cleanMap = tMap.trim() || defaultMapForGame(tGame);

    if (cleanTitle.length < 2 || cleanTitle.length > 120) {
      setTError('Tournament name must be between 2 and 120 characters.');
      return;
    }
    if (cleanEntryFee.length < 1 || cleanEntryFee.length > 40) {
      setTError('Please enter an entry fee (e.g. Free Entry or ₹100).');
      return;
    }
    if (cleanPrizePool.length < 1 || cleanPrizePool.length > 40) {
      setTError('Please enter a prize pool (e.g. $15,000 or ₹50,000).');
      return;
    }
    if (!Number.isInteger(parsedMaxSquads) || parsedMaxSquads < 2 || parsedMaxSquads > 500) {
      setTError('Maximum squads must be a whole number between 2 and 500.');
      return;
    }
    if (cleanDate.length < 2 || cleanDate.length > 40) {
      setTError('Please enter a valid tournament date (e.g. Dec 15, 2026).');
      return;
    }
    if (cleanTime.length < 2 || cleanTime.length > 40) {
      setTError('Please enter a start time (e.g. 19:00 IST).');
      return;
    }

    const payload: TournamentFormInput = {
      title: cleanTitle,
      game: tGame,
      entryFee: cleanEntryFee,
      prizePool: cleanPrizePool,
      maxSquads: parsedMaxSquads,
      date: cleanDate,
      time: cleanTime,
      status: tStatus,
      mode: cleanMode.slice(0, 80),
      map: cleanMap.slice(0, 80),
    };

    setTSubmitting(true);
    try {
      if (editingTournamentId) {
        await onUpdateTournament(editingTournamentId, payload);
        setTSuccess(`Updated "${cleanTitle}" in Firebase Realtime Database.`);
      } else {
        await onCreateTournament(payload);
        setTSuccess(`Created "${cleanTitle}" and synced to the public schedule.`);
      }
      setTournamentFormOpen(false);
      setEditingTournamentId(null);
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      if (raw.toUpperCase().includes('PERMISSION_DENIED')) {
        setTError(
          'Firebase Realtime Database denied write permission on /tournaments. Publish the updated database.rules.json in Firebase Console and verify you are signed in with your Admin UID.'
        );
      } else {
        setTError(`Failed to save tournament: ${raw}`);
      }
    } finally {
      setTSubmitting(false);
    }
  };

  const handleConfirmDeleteTournament = async (id: string) => {
    setDeletingId(id);
    setTError('');
    setTSuccess('');
    try {
      await onDeleteTournament(id);
      setConfirmDeleteId(null);
      setTSuccess('Tournament deleted from Firebase Realtime Database.');
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      if (raw.toUpperCase().includes('PERMISSION_DENIED')) {
        setTError(
          'Firebase Realtime Database denied delete permission on /tournaments. Publish the updated database.rules.json in Firebase Console and verify you are signed in with your Admin UID.'
        );
      } else {
        setTError(`Could not delete tournament: ${raw}`);
      }
    } finally {
      setDeletingId(null);
    }
  };

  const handleImportStarter = async () => {
    setImportingStarter(true);
    setTError('');
    setTSuccess('');
    try {
      await onImportStarterTournaments();
      setTSuccess('Imported starter schedule into Firebase Realtime Database.');
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      if (raw.toUpperCase().includes('PERMISSION_DENIED')) {
        setTError(
          'Firebase Realtime Database denied write permission on /tournaments. Publish the updated database.rules.json in Firebase Console and verify you are signed in with your Admin UID.'
        );
      } else {
        setTError(`Could not import starter tournaments: ${raw}`);
      }
    } finally {
      setImportingStarter(false);
    }
  };

  const exportCsv = () => {
    const headers = [
      'ID',
      'Game',
      'Tournament',
      'Squad Tag',
      'Squad Name',
      'Captain',
      'Captain UID',
      'Email',
      'Members',
      'Status',
      'Submitted At',
    ];
    const lines = filteredRows.map((r) =>
      [
        r.id,
        r.game,
        `"${r.tournamentName}"`,
        r.squadTag,
        `"${r.squadName}"`,
        `"${r.captainName}"`,
        r.captainUid,
        r.captainEmail,
        `"${r.members.map((m) => `${m.playerName} (${m.gameUid})`).join('; ')}"`,
        r.status,
        r.submittedAt,
      ].join(',')
    );
    const csvContent = [headers.join(','), ...lines].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'nexus-tournament-registrations.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const statusTextClass = (status: RegistrationStatus) => {
    if (status === 'approved') return 'text-emerald-300';
    if (status === 'rejected') return 'text-rose-300';
    return 'text-amber-300';
  };

  const statusLabel = (status: RegistrationStatus) => {
    if (status === 'approved') return 'Approved';
    if (status === 'rejected') return 'Rejected';
    return 'Pending Review';
  };

  const tournamentStatusClass = (status: TournamentStatus) => {
    if (status === 'Open') return 'text-emerald-300';
    if (status === 'Filling Fast') return 'text-amber-300';
    if (status === 'Check-In Soon') return 'text-purple-300';
    return 'text-rose-300';
  };

  const registrationBreakdown = [
    { label: 'Approved', value: counts.approved, className: 'is-approved' },
    { label: 'Pending', value: counts.pending, className: 'is-pending' },
    { label: 'Rejected', value: counts.rejected, className: 'is-rejected' },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-dashboard-title"
      className="nexus-admin-dashboard fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-6 bg-black/85 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="nexus-admin-dashboard__panel relative w-full max-w-6xl max-h-[92vh] flex flex-col rounded-xl bg-[#0B0912] border border-purple-500/35 neon-edge overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Admin Console Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 px-5 sm:px-6 py-4 border-b border-purple-500/20 bg-[#100D1B]">
          <div>
            <p className="text-xs font-medium text-purple-400">
              NEXUS GAMING / Admin Operations
            </p>
            <h2
              id="admin-dashboard-title"
              className="font-display text-2xl sm:text-3xl font-bold text-white"
            >
              {activeTab === 'registrations'
                ? 'Tournament Registration Manager'
                : activeTab === 'tournaments'
                ? 'Tournament Management'
                : 'Knockout Match Review'}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {isVerifiedAdmin && (
              <div
                role="tablist"
                aria-label="Admin Console Sections"
                className="flex items-center gap-1 p-1 rounded-lg bg-[#090710] border border-purple-500/25"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'registrations'}
                  onClick={() => setActiveTab('registrations')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    activeTab === 'registrations'
                      ? 'bg-purple-600 text-white'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  Registrations
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'tournaments'}
                  onClick={() => setActiveTab('tournaments')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    activeTab === 'tournaments'
                      ? 'bg-purple-600 text-white'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <Trophy className="w-3.5 h-3.5" />
                  Tournaments ({tournaments.length})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'knockout'}
                  onClick={() => setActiveTab('knockout')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    activeTab === 'knockout'
                      ? 'bg-purple-600 text-white'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <Trophy className="w-3.5 h-3.5" />
                  Knockout
                </button>
              </div>
            )}

            {isVerifiedAdmin && activeTab === 'registrations' && (
              <button
                type="button"
                onClick={exportCsv}
                className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[38px] rounded-lg border border-purple-500/30 bg-[#151026] hover:bg-purple-600/30 text-xs font-semibold text-purple-200 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                Export CSV
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close admin dashboard"
              className="w-10 h-10 rounded-lg bg-[#07060B]/80 border border-white/15 text-zinc-300 hover:text-white hover:border-purple-400 flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
          {!isVerifiedAdmin ? (
            <div className="rounded-xl border border-purple-500/25 bg-[#100D1B] p-8 sm:p-10 text-center max-w-xl mx-auto my-8 space-y-4">
              <h3 className="font-display text-2xl sm:text-3xl font-bold text-white">
                Verified Admin UID Required
              </h3>
              <p className="text-sm text-zinc-300 leading-relaxed">
                Admin registration and tournament management is strictly restricted to the verified Firebase Admin UID configured in <span className="font-mono text-purple-300">database.rules.json</span> and <span className="font-mono text-purple-300">src/firebase-config.js</span>.
              </p>
              {firebaseUid && (
                <div className="rounded-lg border border-white/10 bg-[#090710] px-4 py-3 text-left text-xs space-y-1.5">
                  <div className="text-zinc-400">Your authenticated Firebase UID:</div>
                  <div className="font-mono text-purple-300 break-all select-all">
                    {firebaseUid}
                  </div>
                  {!isAdminUidConfigured() && (
                    <p className="text-amber-300 pt-1">
                      Admin UID is currently set to <span className="font-mono">{ADMIN_UID}</span>.
                    </p>
                  )}
                </div>
              )}
              {!firebaseUid && (
                <div className="pt-2 flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenAuth();
                    }}
                    className="px-5 py-2.5 min-h-[42px] rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-sm font-semibold neon-button cursor-pointer"
                  >
                    Sign In with Email &amp; Password
                  </button>
                </div>
              )}
            </div>
          ) : activeTab === 'registrations' ? (
            <>
              {cloudNotice && (
                <div className="rounded-lg border border-amber-500/35 bg-amber-950/30 px-4 py-2.5 text-xs text-amber-200">
                  {cloudNotice}
                </div>
              )}

              {/* 4-Column Tabular KPI Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="nexus-admin-dashboard__stat-card rounded-lg bg-[#100D1B] border border-white/10 p-4">
                  <div className="text-xs text-zinc-400">Total Squads</div>
                  <div className="font-mono text-2xl font-semibold text-white tabular-nums mt-1">
                    <AnimatedNumber value={counts.total} />
                  </div>
                </div>
                <div className="nexus-admin-dashboard__stat-card rounded-lg bg-[#100D1B] border border-white/10 p-4">
                  <div className="text-xs text-zinc-400">Pending Review</div>
                  <div className="font-mono text-2xl font-semibold text-amber-300 tabular-nums mt-1">
                    <AnimatedNumber value={counts.pending} />
                  </div>
                </div>
                <div className="nexus-admin-dashboard__stat-card rounded-lg bg-[#100D1B] border border-white/10 p-4">
                  <div className="text-xs text-zinc-400">Approved Rosters</div>
                  <div className="font-mono text-2xl font-semibold text-emerald-300 tabular-nums mt-1">
                    <AnimatedNumber value={counts.approved} />
                  </div>
                </div>
                <div className="nexus-admin-dashboard__stat-card rounded-lg bg-[#100D1B] border border-white/10 p-4">
                  <div className="text-xs text-zinc-400">Free Fire / BGMI</div>
                  <div className="font-mono text-2xl font-semibold text-purple-300 tabular-nums mt-1">
                    <AnimatedNumber value={counts.freeFire} /> /{' '}
                    <AnimatedNumber value={counts.bgmi} />
                  </div>
                </div>
              </div>

              <section
                className="nexus-admin-dashboard__breakdown rounded-lg border border-cyan-300/15 bg-[#100D1B] p-4 sm:p-5"
                aria-label="Registration status breakdown"
              >
                <div className="mb-3 flex items-center justify-between gap-3">
                  <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-cyan-100/80">
                    Registration Status
                  </h3>
                  <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
                    Live distribution
                  </span>
                </div>
                <div
                  className="nexus-admin-dashboard__breakdown-bar"
                  role="img"
                  aria-label={registrationBreakdown
                    .map(({ label, value }) => `${label}: ${value}`)
                    .join(', ')}
                >
                  {registrationBreakdown.map(({ label, value, className }) => (
                    <span
                      key={label}
                      className={`nexus-admin-dashboard__breakdown-segment ${className}`}
                      style={{
                        width: `${counts.total ? (value / counts.total) * 100 : 0}%`,
                      }}
                    />
                  ))}
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2 text-[10px] sm:text-xs">
                  {registrationBreakdown.map(({ label, value, className }) => (
                    <div key={label} className="flex items-center gap-1.5 text-zinc-400">
                      <span className={`nexus-admin-dashboard__legend-dot ${className}`} aria-hidden="true" />
                      <span>{label}</span>
                      <span className="ml-auto font-mono tabular-nums text-zinc-200">
                        <AnimatedNumber value={value} />
                      </span>
                    </div>
                  ))}
                </div>
              </section>

              {/* Filter & Search Toolbar */}
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="relative flex-1 max-w-md">
                  <Search
                    className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search squad, captain, UID, or ID..."
                    aria-label="Search tournament registrations"
                    className="w-full min-h-[40px] pl-10 pr-3.5 py-2 rounded-lg bg-[#100D1B] border border-purple-500/25 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-purple-400"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div
                    role="group"
                    aria-label="Filter by game"
                    className="flex items-center gap-1 p-1 rounded-lg bg-[#100D1B] border border-white/10"
                  >
                    {(['All', 'Free Fire', 'BGMI'] as GameFilter[]).map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setGameFilter(g)}
                        className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                          gameFilter === g
                            ? 'bg-purple-600 text-white'
                            : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        {g}
                      </button>
                    ))}
                  </div>

                  <div
                    role="group"
                    aria-label="Filter by status"
                    className="flex items-center gap-1 p-1 rounded-lg bg-[#100D1B] border border-white/10"
                  >
                    {(['all', 'pending', 'approved', 'rejected'] as StatusFilter[]).map(
                      (st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setStatusFilter(st)}
                          className={`px-3 py-1.5 rounded-md text-xs font-semibold capitalize transition-colors cursor-pointer ${
                            statusFilter === st
                              ? 'bg-purple-600 text-white'
                              : 'text-zinc-400 hover:text-white'
                          }`}
                        >
                          {st}
                        </button>
                      )
                    )}
                  </div>
                </div>
              </div>

              {/* High-Density Registrations Table */}
              <div className="rounded-xl border border-purple-500/20 bg-[#100D1B] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[760px]">
                    <thead>
                      <tr className="border-b border-white/10 bg-[#141023] text-xs font-semibold text-zinc-400">
                        <th scope="col" className="py-3 px-4">ID</th>
                        <th scope="col" className="py-3 px-4">Squad</th>
                        <th scope="col" className="py-3 px-4">Division &amp; Cup</th>
                        <th scope="col" className="py-3 px-4">Captain &amp; UID</th>
                        <th scope="col" className="py-3 px-4">Status</th>
                        <th scope="col" className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/8 text-sm">
                      {filteredRows.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-10 px-4 text-center text-zinc-400">
                            No registrations match the current filters.
                          </td>
                        </tr>
                      ) : (
                        filteredRows.map((reg) => {
                          const isExpanded = expandedId === reg.id;
                          return (
                            <Fragment key={reg.id}>
                              <tr className="hover:bg-purple-500/10 transition-colors">
                                <td className="py-3 px-4 font-mono text-xs text-zinc-400 tabular-nums whitespace-nowrap">
                                  {reg.id}
                                </td>
                                <td className="py-3 px-4">
                                  <div className="font-semibold text-white">
                                    <span className="font-mono text-purple-300 mr-1.5">
                                      [{reg.squadTag}]
                                    </span>
                                    {reg.squadName}
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedId(isExpanded ? null : reg.id)
                                    }
                                    className="mt-0.5 inline-flex items-center gap-1 text-xs text-purple-300 hover:text-white cursor-pointer"
                                  >
                                    {reg.members.length} Players
                                    {isExpanded ? (
                                      <ChevronUp className="w-3.5 h-3.5" />
                                    ) : (
                                      <ChevronDown className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                </td>
                                <td className="py-3 px-4">
                                  <div className="text-white font-medium">{reg.game}</div>
                                  <div className="text-xs text-zinc-400 truncate max-w-[200px]">
                                    {reg.tournamentName}
                                  </div>
                                </td>
                                <td className="py-3 px-4">
                                  <div className="text-zinc-200">{reg.captainName}</div>
                                  <div className="font-mono text-xs text-zinc-400 tabular-nums">
                                    UID: {reg.captainUid}
                                  </div>
                                </td>
                                <td className="py-3 px-4 whitespace-nowrap">
                                  <span
                                    className={`text-xs font-semibold ${statusTextClass(
                                      reg.status
                                    )}`}
                                  >
                                    {statusLabel(reg.status)}
                                  </span>
                                </td>
                                <td className="py-3 px-4 text-right whitespace-nowrap">
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => onUpdateStatus(reg.id, 'approved')}
                                      title="Approve squad"
                                      aria-label={`Approve ${reg.squadName}`}
                                      className="p-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/25 transition-colors cursor-pointer"
                                    >
                                      <Check className="w-4 h-4" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => onUpdateStatus(reg.id, 'rejected')}
                                      title="Reject squad"
                                      aria-label={`Reject ${reg.squadName}`}
                                      className="p-2 rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-300 hover:bg-amber-500/25 transition-colors cursor-pointer"
                                    >
                                      <X className="w-4 h-4" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => onDeleteRegistration(reg.id)}
                                      title="Delete registration"
                                      aria-label={`Delete ${reg.squadName}`}
                                      className="p-2 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-300 hover:bg-rose-500/25 transition-colors cursor-pointer"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                              {isExpanded && (
                                <tr key={`${reg.id}-roster`} className="bg-[#090710]">
                                  <td colSpan={6} className="px-4 py-4">
                                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400 mb-3">
                                      <span>Captain Contact: {reg.captainEmail}</span>
                                      <span className="font-mono tabular-nums">
                                        Submitted: {reg.submittedAt}
                                      </span>
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                                      {reg.members.map((m, idx) => (
                                        <div
                                          key={`${reg.id}-m-${idx}`}
                                          className="rounded-lg border border-white/10 bg-[#100D1B] p-3"
                                        >
                                          <div className="text-xs text-purple-300 font-medium">
                                            {m.role}
                                          </div>
                                          <div className="text-sm font-semibold text-white mt-0.5">
                                            {m.playerName}
                                          </div>
                                          <div className="font-mono text-xs text-zinc-400 tabular-nums mt-1">
                                            UID: {m.gameUid}
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  </td>
                                </tr>
                              )}
                            </Fragment>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          ) : activeTab === 'tournaments' ? (
            /* TOURNAMENT MANAGEMENT SECTION */
            <>
              {tournamentsNotice && (
                <div className="rounded-lg border border-amber-500/35 bg-amber-950/30 px-4 py-2.5 text-xs text-amber-200">
                  {tournamentsNotice}
                </div>
              )}

              {!hasCloudTournaments && (
                <div className="rounded-lg border border-purple-500/30 bg-[#140F24] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <p className="text-xs sm:text-sm text-zinc-200">
                    Firebase <span className="font-mono text-purple-300">/tournaments</span> is currently empty, so the homepage displays the starter schedule. Create a new tournament or import the starter schedule to manage everything in Firebase.
                  </p>
                  <button
                    type="button"
                    disabled={importingStarter}
                    onClick={handleImportStarter}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[38px] rounded-lg border border-purple-500/40 bg-purple-600/25 hover:bg-purple-600/40 disabled:opacity-50 text-xs font-semibold text-purple-100 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <UploadCloud className="w-4 h-4" />
                    {importingStarter ? 'Importing...' : 'Import Starter Schedule'}
                  </button>
                </div>
              )}

              {/* Tournament KPI Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="rounded-lg bg-[#100D1B] border border-white/10 p-4">
                  <div className="text-xs text-zinc-400">Total Tournaments</div>
                  <div className="font-mono text-2xl font-semibold text-white tabular-nums mt-1">
                    {tournamentCounts.total}
                  </div>
                </div>
                <div className="rounded-lg bg-[#100D1B] border border-white/10 p-4">
                  <div className="text-xs text-zinc-400">Open / Active</div>
                  <div className="font-mono text-2xl font-semibold text-emerald-300 tabular-nums mt-1">
                    {tournamentCounts.active}
                  </div>
                </div>
                <div className="rounded-lg bg-[#100D1B] border border-white/10 p-4">
                  <div className="text-xs text-zinc-400">Free Fire Cups</div>
                  <div className="font-mono text-2xl font-semibold text-purple-300 tabular-nums mt-1">
                    {tournamentCounts.freeFire}
                  </div>
                </div>
                <div className="rounded-lg bg-[#100D1B] border border-white/10 p-4">
                  <div className="text-xs text-zinc-400">BGMI / Valorant</div>
                  <div className="font-mono text-2xl font-semibold text-purple-300 tabular-nums mt-1">
                    {tournamentCounts.bgmiAndVal}
                  </div>
                </div>
              </div>

              {/* Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-lg sm:text-xl font-bold text-white">
                    Live Schedule Manager
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Create, update, or remove Free Fire, BGMI, and Valorant tournaments saved to Firebase Realtime Database.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={
                    tournamentFormOpen
                      ? () => {
                          setTournamentFormOpen(false);
                          setEditingTournamentId(null);
                          setTError('');
                        }
                      : openCreateTournamentForm
                  }
                  className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[40px] rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-xs sm:text-sm font-semibold neon-button whitespace-nowrap cursor-pointer"
                >
                  {tournamentFormOpen ? (
                    <>
                      <X className="w-4 h-4" />
                      Cancel Form
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4" />
                      Create Tournament
                    </>
                  )}
                </button>
              </div>

              {tSuccess && (
                <div
                  role="status"
                  className="rounded-lg border border-emerald-500/40 bg-emerald-950/35 px-4 py-2.5 text-xs sm:text-sm text-emerald-200"
                >
                  {tSuccess}
                </div>
              )}

              {tError && (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-500/40 bg-rose-950/40 px-4 py-2.5 text-xs sm:text-sm text-rose-200"
                >
                  {tError}
                </div>
              )}

              {/* Create / Edit Tournament Form */}
              {tournamentFormOpen && (
                <form
                  onSubmit={handleTournamentSubmit}
                  noValidate
                  className="rounded-xl border border-purple-500/35 bg-[#100D1B] p-5 sm:p-6 space-y-5 neon-edge"
                >
                  <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-3">
                    <h4 className="font-display text-xl font-bold text-white">
                      {editingTournamentId ? 'Edit Tournament' : 'Create New Tournament'}
                    </h4>
                    {editingTournamentId && (
                      <span className="font-mono text-xs text-purple-300">
                        ID: {editingTournamentId}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="sm:col-span-2">
                      <label htmlFor="t-title" className="block text-xs font-semibold text-zinc-300 mb-1.5">
                        Tournament Name
                      </label>
                      <input
                        id="t-title"
                        type="text"
                        required
                        maxLength={120}
                        value={tTitle}
                        onChange={(e) => setTTitle(e.target.value)}
                        placeholder="e.g. Nexus Free Fire Winter Cup"
                        className="w-full min-h-[42px] px-3.5 py-2 rounded-lg bg-[#090710] border border-white/15 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-purple-400"
                      />
                    </div>

                    <div>
                      <label htmlFor="t-game" className="block text-xs font-semibold text-zinc-300 mb-1.5">
                        Game
                      </label>
                      <select
                        id="t-game"
                        value={tGame}
                        onChange={(e) =>
                          handleTournamentGameChange(e.target.value as AdminTournamentGame)
                        }
                        className="w-full min-h-[42px] px-3.5 py-2 rounded-lg bg-[#090710] border border-white/15 text-sm text-white focus:outline-none focus:border-purple-400"
                      >
                        <option value="Free Fire">Free Fire</option>
                        <option value="BGMI">BGMI</option>
                        <option value="Valorant">Valorant</option>
                      </select>
                    </div>

                    <div>
                      <label htmlFor="t-status" className="block text-xs font-semibold text-zinc-300 mb-1.5">
                        Tournament Status
                      </label>
                      <select
                        id="t-status"
                        value={tStatus}
                        onChange={(e) => setTStatus(e.target.value as TournamentStatus)}
                        className="w-full min-h-[42px] px-3.5 py-2 rounded-lg bg-[#090710] border border-white/15 text-sm text-white focus:outline-none focus:border-purple-400"
                      >
                        {TOURNAMENT_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="t-entry-fee" className="block text-xs font-semibold text-zinc-300 mb-1.5">
                        Entry Fee
                      </label>
                      <input
                        id="t-entry-fee"
                        type="text"
                        required
                        maxLength={40}
                        value={tEntryFee}
                        onChange={(e) => setTEntryFee(e.target.value)}
                        placeholder="Free Entry or ₹100"
                        className="w-full min-h-[42px] px-3.5 py-2 rounded-lg bg-[#090710] border border-white/15 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-purple-400"
                      />
                    </div>

                    <div>
                      <label htmlFor="t-prize-pool" className="block text-xs font-semibold text-zinc-300 mb-1.5">
                        Prize Pool
                      </label>
                      <input
                        id="t-prize-pool"
                        type="text"
                        required
                        maxLength={40}
                        value={tPrizePool}
                        onChange={(e) => setTPrizePool(e.target.value)}
                        placeholder="e.g. $15,000"
                        className="w-full min-h-[42px] px-3.5 py-2 rounded-lg bg-[#090710] border border-white/15 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-purple-400"
                      />
                    </div>

                    <div>
                      <label htmlFor="t-max-squads" className="block text-xs font-semibold text-zinc-300 mb-1.5">
                        Maximum Squads
                      </label>
                      <input
                        id="t-max-squads"
                        type="number"
                        min={2}
                        max={500}
                        required
                        value={tMaxSquads}
                        onChange={(e) => setTMaxSquads(e.target.value)}
                        className="w-full min-h-[42px] px-3.5 py-2 rounded-lg bg-[#090710] border border-white/15 text-sm font-mono text-white focus:outline-none focus:border-purple-400"
                      />
                    </div>

                    <div>
                      <label htmlFor="t-date" className="block text-xs font-semibold text-zinc-300 mb-1.5">
                        Date
                      </label>
                      <input
                        id="t-date"
                        type="text"
                        required
                        maxLength={40}
                        value={tDate}
                        onChange={(e) => setTDate(e.target.value)}
                        placeholder="e.g. Dec 15, 2026"
                        className="w-full min-h-[42px] px-3.5 py-2 rounded-lg bg-[#090710] border border-white/15 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-purple-400"
                      />
                    </div>

                    <div>
                      <label htmlFor="t-time" className="block text-xs font-semibold text-zinc-300 mb-1.5">
                        Time
                      </label>
                      <input
                        id="t-time"
                        type="text"
                        required
                        maxLength={40}
                        value={tTime}
                        onChange={(e) => setTTime(e.target.value)}
                        placeholder="e.g. 19:00 IST"
                        className="w-full min-h-[42px] px-3.5 py-2 rounded-lg bg-[#090710] border border-white/15 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-purple-400"
                      />
                    </div>

                    <div>
                      <label htmlFor="t-mode" className="block text-xs font-semibold text-zinc-300 mb-1.5">
                        Format / Mode
                      </label>
                      <input
                        id="t-mode"
                        type="text"
                        maxLength={80}
                        value={tMode}
                        onChange={(e) => setTMode(e.target.value)}
                        placeholder="Battle Royale Squads"
                        className="w-full min-h-[42px] px-3.5 py-2 rounded-lg bg-[#090710] border border-white/15 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-purple-400"
                      />
                    </div>

                    <div>
                      <label htmlFor="t-map" className="block text-xs font-semibold text-zinc-300 mb-1.5">
                        Map
                      </label>
                      <input
                        id="t-map"
                        type="text"
                        maxLength={80}
                        value={tMap}
                        onChange={(e) => setTMap(e.target.value)}
                        placeholder="Bermuda Remastered"
                        className="w-full min-h-[42px] px-3.5 py-2 rounded-lg bg-[#090710] border border-white/15 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-purple-400"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setTournamentFormOpen(false);
                        setEditingTournamentId(null);
                      }}
                      className="px-4 py-2.5 min-h-[42px] rounded-lg border border-white/15 text-xs sm:text-sm font-semibold text-zinc-300 hover:text-white cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={tSubmitting}
                      className="px-5 py-2.5 min-h-[42px] rounded-lg bg-purple-600 hover:bg-purple-500 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold neon-button cursor-pointer"
                    >
                      {tSubmitting
                        ? 'Saving Tournament...'
                        : editingTournamentId
                        ? 'Save Changes'
                        : 'Publish Tournament'}
                    </button>
                  </div>
                </form>
              )}

              {/* Tournaments List (Mobile cards on small screens, Table on desktop) */}
              <div className="rounded-xl border border-purple-500/20 bg-[#100D1B] overflow-hidden">
                {/* Mobile Card List */}
                <div className="md:hidden divide-y divide-white/10">
                  {tournaments.length === 0 ? (
                    <div className="py-10 px-4 text-center text-sm text-zinc-400">
                      No tournaments created yet. Click &ldquo;Create Tournament&rdquo; to publish one.
                    </div>
                  ) : (
                    tournaments.map((match) => (
                      <div key={match.id} className="p-4 space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-purple-300">
                              {match.game}
                            </div>
                            <div className="font-semibold text-white text-sm mt-0.5 break-words">
                              {match.title}
                            </div>
                            <div className="text-xs text-zinc-400 mt-0.5">
                              {match.mode} · {match.map}
                            </div>
                          </div>
                          <span
                            className={`text-xs font-semibold shrink-0 ${tournamentStatusClass(
                              match.status
                            )}`}
                          >
                            {match.status}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-2 text-xs rounded-lg bg-[#090710] border border-white/10 p-3">
                          <div>
                            <div className="text-zinc-500">Schedule</div>
                            <div className="font-mono text-zinc-200 tabular-nums mt-0.5">
                              {match.date} · {match.time}
                            </div>
                          </div>
                          <div>
                            <div className="text-zinc-500">Max Squads</div>
                            <div className="font-mono text-zinc-200 tabular-nums mt-0.5">
                              {match.maxSquads} squads
                            </div>
                          </div>
                          <div>
                            <div className="text-zinc-500">Prize Pool</div>
                            <div className="font-mono font-semibold text-emerald-300 tabular-nums mt-0.5">
                              {match.prizePool}
                            </div>
                          </div>
                          <div>
                            <div className="text-zinc-500">Entry Fee</div>
                            <div className="text-zinc-200 mt-0.5">{match.entryFee}</div>
                          </div>
                        </div>

                        <div className="flex items-center justify-end gap-2">
                          {confirmDeleteId === match.id ? (
                            <>
                              <button
                                type="button"
                                disabled={deletingId === match.id}
                                onClick={() => handleConfirmDeleteTournament(match.id)}
                                className="px-3 py-2 min-h-[38px] rounded-lg border border-rose-500/50 bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white cursor-pointer"
                              >
                                {deletingId === match.id ? 'Deleting...' : 'Confirm Delete'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-3 py-2 min-h-[38px] rounded-lg border border-white/15 text-xs font-semibold text-zinc-300 hover:text-white cursor-pointer"
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditTournamentForm(match)}
                                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg border border-purple-500/30 bg-purple-500/10 text-xs font-semibold text-purple-200 hover:bg-purple-500/25 transition-colors cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(match.id)}
                                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-lg border border-rose-500/30 bg-rose-500/10 text-xs font-semibold text-rose-300 hover:bg-rose-500/25 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Delete
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Desktop Table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[760px]">
                    <thead>
                      <tr className="border-b border-white/10 bg-[#141023] text-xs font-semibold text-zinc-400">
                        <th scope="col" className="py-3 px-4">Tournament</th>
                        <th scope="col" className="py-3 px-4">Game</th>
                        <th scope="col" className="py-3 px-4">Schedule</th>
                        <th scope="col" className="py-3 px-4">Prize / Entry</th>
                        <th scope="col" className="py-3 px-4">Max Squads</th>
                        <th scope="col" className="py-3 px-4">Status</th>
                        <th scope="col" className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/8 text-sm">
                      {tournaments.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-10 px-4 text-center text-zinc-400">
                            No tournaments created yet. Click &ldquo;Create Tournament&rdquo; to publish one.
                          </td>
                        </tr>
                      ) : (
                        tournaments.map((match) => (
                          <tr
                            key={match.id}
                            className="hover:bg-purple-500/10 transition-colors"
                          >
                            <td className="py-3 px-4">
                              <div className="font-semibold text-white">
                                {match.title}
                              </div>
                              <div className="text-xs text-zinc-400">
                                {match.mode} · {match.map}
                              </div>
                            </td>
                            <td className="py-3 px-4 text-purple-300 font-medium whitespace-nowrap">
                              {match.game}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <div className="font-mono text-xs text-zinc-200 tabular-nums">
                                {match.date}
                              </div>
                              <div className="font-mono text-xs text-zinc-400 tabular-nums">
                                {match.time}
                              </div>
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <div className="font-mono text-xs font-semibold text-emerald-300 tabular-nums">
                                {match.prizePool}
                              </div>
                              <div className="text-xs text-zinc-400">
                                {match.entryFee}
                              </div>
                            </td>
                            <td className="py-3 px-4 font-mono text-xs text-zinc-200 tabular-nums whitespace-nowrap">
                              {match.maxSquads} squads
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <span
                                className={`text-xs font-semibold ${tournamentStatusClass(
                                  match.status
                                )}`}
                              >
                                {match.status}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              {confirmDeleteId === match.id ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={deletingId === match.id}
                                    onClick={() => handleConfirmDeleteTournament(match.id)}
                                    className="px-2.5 py-1.5 rounded-lg border border-rose-500/50 bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white cursor-pointer"
                                  >
                                    {deletingId === match.id ? 'Deleting...' : 'Confirm'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="px-2.5 py-1.5 rounded-lg border border-white/15 text-xs font-semibold text-zinc-300 hover:text-white cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => openEditTournamentForm(match)}
                                    title="Edit tournament"
                                    aria-label={`Edit ${match.title}`}
                                    className="p-2 rounded-lg border border-purple-500/30 bg-purple-500/10 text-purple-300 hover:bg-purple-500/25 transition-colors cursor-pointer"
                                  >
                                    <Pencil className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(match.id)}
                                    title="Delete tournament"
                                    aria-label={`Delete ${match.title}`}
                                    className="p-2 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-300 hover:bg-rose-500/25 transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          ) : (
            <section aria-label="Knockout tournament administration" className="space-y-5">
              <div>
                <h3 className="font-display text-xl font-bold text-white">
                  Bracket generation and result review
                </h3>
                <p className="mt-1 text-sm text-zinc-400">
                  Generate draft brackets from approved squads, confirm them to open matches,
                  then verify captain-submitted evidence before advancing winners.
                </p>
              </div>

              {knockoutError && (
                <p role="alert" className="rounded-lg border border-rose-500/35 bg-rose-950/30 p-3 text-sm text-rose-200">
                  {knockoutError}
                </p>
              )}

              {screenshotPreview && (
                <div className="rounded-xl border border-purple-500/30 bg-[#120D1C] p-4">
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <h4 className="font-semibold text-white">{screenshotPreview.title}</h4>
                    <button
                      type="button"
                      onClick={() => setScreenshotPreview(null)}
                      className="rounded-md border border-white/15 px-3 py-1.5 text-xs text-zinc-200 hover:text-white"
                    >
                      Close
                    </button>
                  </div>
                  <img
                    src={screenshotPreview.url}
                    alt={`Private match result evidence: ${screenshotPreview.title}`}
                    className="max-h-[65vh] max-w-full rounded-lg object-contain"
                  />
                </div>
              )}

              {tournaments.map((tournament) => {
                const bracket = knockoutBrackets.find(
                  (entry) => entry.tournamentId === tournament.id
                );
                const busy = knockoutBusy === `bracket:${tournament.id}`;
                return (
                  <article
                    key={tournament.id}
                    className="rounded-xl border border-purple-500/25 bg-[#120D1C] p-4 sm:p-5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h4 className="font-display text-lg font-bold text-white">
                          {tournament.title}
                        </h4>
                        <p className="text-xs text-zinc-400">
                          {bracket
                            ? `${bracket.status} · ${bracket.matches.length} matches`
                            : 'No bracket generated'}
                        </p>
                      </div>
                      {!bracket && hasCloudTournaments && (
                        <button
                          type="button"
                          disabled={knockoutBusy !== ''}
                          onClick={() =>
                            void performKnockoutAction(
                              tournament.id,
                              `bracket:${tournament.id}`,
                              { action: 'generate' }
                            )
                          }
                          className="min-h-10 rounded-lg border border-[#39FF14]/30 bg-[#39FF14]/10 px-4 text-xs font-semibold text-[#39FF14] hover:bg-[#39FF14]/15 disabled:opacity-50"
                        >
                          {busy ? 'Generating...' : 'Generate random bracket'}
                        </button>
                      )}
                      {bracket?.status === 'draft' && (
                        <button
                          type="button"
                          disabled={knockoutBusy !== ''}
                          onClick={() =>
                            void performKnockoutAction(
                              tournament.id,
                              `bracket:${tournament.id}`,
                              { action: 'confirm' }
                            )
                          }
                          className="min-h-10 rounded-lg bg-purple-600 px-4 text-xs font-semibold text-white hover:bg-purple-500 disabled:opacity-50"
                        >
                          {busy ? 'Confirming...' : 'Confirm bracket'}
                        </button>
                      )}
                    </div>

                    {bracket && (
                      <div className="mt-4 space-y-4">
                        {bracket.champion && (
                          <p className="rounded-lg border border-[#39FF14]/30 bg-[#39FF14]/10 p-3 text-sm font-bold text-[#39FF14]">
                            Champion: {bracket.champion.squadName}
                          </p>
                        )}
                        {bracket.rounds.map((round) => (
                          <section key={round.number} aria-label={round.name}>
                            <h5 className="mb-2 text-sm font-semibold text-[#FF3030]">
                              {round.name}
                            </h5>
                            <div className="grid gap-3 lg:grid-cols-2">
                              {round.matchIds.map((matchId) => {
                                const match = bracket.matches.find(
                                  (entry) => entry.id === matchId
                                );
                                if (!match) return null;
                                const pendingSubmission = match.submissions.find(
                                  (submission) =>
                                    submission.id === match.currentSubmissionId &&
                                    submission.status === 'pending'
                                );
                                const makeDecision = (
                                  decision: string,
                                  winnerRegistrationId?: string
                                ) => {
                                  const submissionId =
                                    pendingSubmission?.id ??
                                    [...match.submissions]
                                      .reverse()
                                      .find((submission) => submission.status === 'tie')?.id;
                                  void performKnockoutAction(
                                    bracket.tournamentId,
                                    `${match.id}:${decision}`,
                                    {
                                      action: 'review',
                                      matchId: match.id,
                                      ...(submissionId ? { submissionId } : {}),
                                      decision,
                                      ...(winnerRegistrationId
                                        ? { winnerRegistrationId }
                                        : {}),
                                    }
                                  );
                                };
                                return (
                                  <div
                                    key={match.id}
                                    className="rounded-lg border border-white/10 bg-black/20 p-3"
                                  >
                                    <div className="mb-2 flex items-center justify-between gap-2">
                                      <span className="text-xs font-semibold text-purple-300">
                                        {round.name} · Match {match.position}
                                      </span>
                                      <span className="text-[10px] uppercase text-zinc-400">
                                        {match.status.replace('_', ' ')}
                                      </span>
                                    </div>
                                    {[match.participantA, match.participantB].map((squad) => (
                                      <p
                                        key={squad?.registrationId ?? 'empty-slot'}
                                        className={`border-t border-white/10 py-1.5 text-xs ${
                                          match.winner?.registrationId === squad?.registrationId
                                            ? 'font-semibold text-[#39FF14]'
                                            : 'text-zinc-200'
                                        }`}
                                      >
                                        {squad ? `[${squad.squadTag}] ${squad.squadName}` : 'TBD'}
                                        {match.winner?.registrationId === squad?.registrationId
                                          ? ' · Winner'
                                          : ''}
                                      </p>
                                    ))}

                                    {pendingSubmission && (
                                      <div className="mt-3 space-y-2 border-t border-purple-500/20 pt-3">
                                        <p className="text-xs text-zinc-300">
                                          Screenshot submitted{' '}
                                          {new Date(pendingSubmission.submittedAt).toLocaleString()}
                                        </p>
                                        <button
                                          type="button"
                                          disabled={knockoutBusy !== ''}
                                          onClick={() =>
                                            void openScreenshotPreview(
                                              bracket.tournamentId,
                                              match.id,
                                              pendingSubmission.id,
                                              `${round.name} · Match ${match.position}`
                                            )
                                          }
                                          className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-purple-400/35 px-3 text-xs font-semibold text-purple-200 hover:bg-purple-500/15 disabled:opacity-50"
                                        >
                                          <Eye className="h-4 w-4" aria-hidden="true" />
                                          {knockoutBusy === `screenshot:${pendingSubmission.id}`
                                            ? 'Loading evidence...'
                                            : 'View private screenshot'}
                                        </button>
                                        <div className="flex flex-wrap gap-2">
                                          {[match.participantA, match.participantB]
                                            .filter(
                                              (squad): squad is NonNullable<typeof squad> =>
                                                squad !== null
                                            )
                                            .map((squad) => (
                                              <button
                                                key={squad.registrationId}
                                                type="button"
                                                disabled={knockoutBusy !== ''}
                                                onClick={() =>
                                                  makeDecision('approve', squad.registrationId)
                                                }
                                                className="min-h-9 rounded-lg bg-[#39FF14]/15 px-3 text-xs font-semibold text-[#39FF14] hover:bg-[#39FF14]/25 disabled:opacity-50"
                                              >
                                                Approve {squad.squadName}
                                              </button>
                                            ))}
                                          <button
                                            type="button"
                                            disabled={knockoutBusy !== ''}
                                            onClick={() => makeDecision('tie')}
                                            className="min-h-9 rounded-lg border border-amber-400/30 px-3 text-xs font-semibold text-amber-200 hover:bg-amber-500/10 disabled:opacity-50"
                                          >
                                            Mark tie
                                          </button>
                                          <button
                                            type="button"
                                            disabled={knockoutBusy !== ''}
                                            onClick={() => makeDecision('reject')}
                                            className="min-h-9 rounded-lg border border-rose-400/30 px-3 text-xs font-semibold text-rose-200 hover:bg-rose-500/10 disabled:opacity-50"
                                          >
                                            Reject
                                          </button>
                                        </div>
                                      </div>
                                    )}

                                    {match.status === 'tie' && (
                                      <div className="mt-3 space-y-2 border-t border-amber-500/20 pt-3">
                                        <p className="text-xs text-amber-200">
                                          Tie: request a replay or select an admin-approved tie-break winner.
                                        </p>
                                        <div className="flex flex-wrap gap-2">
                                          {[match.participantA, match.participantB]
                                            .filter(
                                              (squad): squad is NonNullable<typeof squad> =>
                                                squad !== null
                                            )
                                            .map((squad) => (
                                              <button
                                                key={squad.registrationId}
                                                type="button"
                                                disabled={knockoutBusy !== ''}
                                                onClick={() =>
                                                  makeDecision(
                                                    'tie-break',
                                                    squad.registrationId
                                                  )
                                                }
                                                className="min-h-9 rounded-lg border border-amber-400/30 px-3 text-xs font-semibold text-amber-100 hover:bg-amber-500/10 disabled:opacity-50"
                                              >
                                                Tie-break: {squad.squadName}
                                              </button>
                                            ))}
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </section>
                        ))}
                      </div>
                    )}
                  </article>
                );
              })}

              {!hasCloudTournaments && (
                <p className="rounded-lg border border-amber-500/30 bg-amber-950/20 p-3 text-sm text-amber-100">
                  Publish or import tournaments into Firebase before generating a bracket.
                </p>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
