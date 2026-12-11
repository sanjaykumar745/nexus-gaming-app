import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Instagram, Lock, Plus, Shield, Trash2, Users } from 'lucide-react';
import type {
  SquadMember,
  TournamentGame,
  TournamentMatch,
  TournamentRegistration as RegistrationRecord,
  UserAccount,
} from '../data/nexusData';
import { auth } from '../firebase';
import { soundFx } from '../utils/soundFx';

interface TournamentRegistrationProps {
  activeGame: TournamentGame;
  onChangeGame: (game: TournamentGame) => void;
  selectedTournamentId: string;
  matches: TournamentMatch[];
  currentUser: UserAccount | null;
  isAuthenticated: boolean;
  userRegistrations: RegistrationRecord[];
  onOpenAuth: () => void;
  onSubmitRegistration: (
    registration: RegistrationRecord,
    idempotencyKey: string
  ) => Promise<RegistrationRecord>;
  onOpenAdmin: () => void;
}

const DEFAULT_ROLES: SquadMember['role'][] = ['IGL', 'Rusher', 'Sniper', 'Support'];

function buildInitialMembers(captainName = '', captainUid = ''): SquadMember[] {
  return [
    { playerName: captainName, gameUid: captainUid, role: 'IGL' },
    { playerName: '', gameUid: '', role: 'Rusher' },
    { playerName: '', gameUid: '', role: 'Sniper' },
    { playerName: '', gameUid: '', role: 'Support' },
  ];
}

export function TournamentRegistration({
  activeGame,
  onChangeGame,
  selectedTournamentId,
  matches,
  currentUser,
  isAuthenticated,
  userRegistrations,
  onOpenAuth,
  onSubmitRegistration,
  onOpenAdmin,
}: TournamentRegistrationProps) {
  const gameMatches = matches.filter((m) => m.game === activeGame);

  const [tournamentId, setTournamentId] = useState<string>(
    selectedTournamentId || gameMatches[0]?.id || ''
  );
  const [captainName, setCaptainName] = useState(currentUser?.name ?? '');
  const [captainUid, setCaptainUid] = useState('');
  const [captainEmail, setCaptainEmail] = useState(currentUser?.email ?? '');
  const [squadName, setSquadName] = useState('');
  const [squadTag, setSquadTag] = useState('');
  const [members, setMembers] = useState<SquadMember[]>(buildInitialMembers());
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState<RegistrationRecord | null>(null);
  const [showPaymentInstructions, setShowPaymentInstructions] = useState(false);
  const submissionKeyRef = useRef<{ fingerprint: string; key: string } | null>(null);

  useEffect(() => {
    if (receipt) soundFx.success();
  }, [receipt]);

  useEffect(() => {
    const available = matches.filter((m) => m.game === activeGame);
    if (selectedTournamentId && available.some((m) => m.id === selectedTournamentId)) {
      setTournamentId(selectedTournamentId);
    } else if (!available.some((m) => m.id === tournamentId)) {
      setTournamentId(available[0]?.id ?? '');
    }
    setError('');
  }, [activeGame, selectedTournamentId, matches, tournamentId]);

  useEffect(() => {
    if (currentUser) {
      setCaptainName((prev) => {
        const nextName = prev || currentUser.name;
        setMembers((currMembers) =>
          currMembers.map((m, idx) =>
            idx === 0 && !m.playerName ? { ...m, playerName: nextName } : m
          )
        );
        return nextName;
      });
      setCaptainEmail((prev) => prev || currentUser.email);
    }
  }, [currentUser]);

  const handleCaptainChange = (nameVal: string, uidVal: string) => {
    setCaptainName(nameVal);
    setCaptainUid(uidVal);
    setMembers((prev) =>
      prev.map((m, idx) =>
        idx === 0 ? { ...m, playerName: nameVal, gameUid: uidVal } : m
      )
    );
  };

  const updateMember = (
    index: number,
    field: keyof SquadMember,
    value: string
  ) => {
    setMembers((prev) =>
      prev.map((member, idx) =>
        idx === index ? { ...member, [field]: value } : member
      )
    );
  };

  const addMemberSlot = () => {
    if (members.length >= 5 || activeGame === 'Free Fire') return;
    setMembers((prev) => [
      ...prev,
      { playerName: '', gameUid: '', role: 'Support' },
    ]);
  };

  const removeMemberSlot = (index: number) => {
    const minimumMembers = activeGame === 'Free Fire' ? 4 : 2;
    if (members.length <= minimumMembers) return;
    setMembers((prev) => prev.filter((_, idx) => idx !== index));
  };

  const setRegistrationError = (message: string) => {
    setError(message);
    soundFx.error();
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submitting) return;
    setError('');

    const fbUser = auth.currentUser;
    if (!isAuthenticated || !fbUser) {
      setRegistrationError('Please sign in with your Firebase Email & Password account before submitting a tournament registration.');
      onOpenAuth();
      return;
    }

    if (activeGame === 'Free Fire' && members.length !== 4) {
      setRegistrationError('A Free Fire squad must contain exactly 4 players.');
      return;
    }

    const cleanCaptain = captainName.trim();
    const cleanUid = captainUid.trim();
    const cleanEmail = captainEmail.trim();
    const cleanSquad = squadName.trim();
    const cleanTag = squadTag.trim().toUpperCase();

    if (cleanCaptain.length < 2) {
      setRegistrationError('Please enter the Captain player name.');
      return;
    }

    if (!/^\d{7,14}$/.test(cleanUid)) {
      setRegistrationError(
        `Please enter a valid numeric ${activeGame} UID (7 to 14 digits, e.g. ${
          activeGame === 'Free Fire' ? '2049183721' : '5182930412'
        }).`
      );
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setRegistrationError('Please provide a valid captain email address for room ID dispatch.');
      return;
    }

    if (cleanSquad.length < 2) {
      setRegistrationError('Please enter your Squad Name.');
      return;
    }

    if (cleanTag.length < 2 || cleanTag.length > 5) {
      setRegistrationError('Squad Tag must be 2 to 5 characters (e.g. NXS).');
      return;
    }

    const filledMembers = members.map((m, i) =>
      i === 0 ? { ...m, playerName: cleanCaptain, gameUid: cleanUid } : m
    );

    for (let i = 0; i < filledMembers.length; i += 1) {
      const m = filledMembers[i];
      if (m.playerName.trim().length < 2) {
        setRegistrationError(`Please enter Player ${i + 1}'s in-game name.`);
        return;
      }
      if (!/^\d{7,14}$/.test(m.gameUid.trim())) {
        setRegistrationError(`Please enter a valid numeric ${activeGame} UID for Player ${i + 1}.`);
        return;
      }
    }

    const chosenMatch =
      gameMatches.find((m) => m.id === tournamentId) ?? gameMatches[0];

    const now = new Date();
    const timestamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
      2,
      '0'
    )}-${String(now.getDate()).padStart(2, '0')} ${String(
      now.getHours()
    ).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    const newRegistration: RegistrationRecord = {
      id: `REG-${Date.now()}`,
      userId: fbUser.uid,
      game: activeGame,
      tournamentId: chosenMatch?.id ?? `${activeGame.toLowerCase()}-open`,
      tournamentName: chosenMatch?.title ?? `${activeGame} Open Cup`,
      captainName: cleanCaptain,
      captainUid: cleanUid,
      captainEmail: cleanEmail,
      squadName: cleanSquad,
      squadTag: cleanTag,
      members: filledMembers.map((m) => ({
        playerName: m.playerName.trim(),
        gameUid: m.gameUid.trim(),
        role: m.role,
      })),
      status: 'pending',
      submittedAt: timestamp,
      playerName: cleanCaptain,
      email: cleanEmail,
      gameDivision: activeGame,
      rosterDetails: filledMembers
        .map((m) => `${m.playerName.trim()} (${m.gameUid.trim()} · ${m.role})`)
        .join(', '),
    };

    const { id: _id, submittedAt: _submittedAt, ...stableSubmission } = newRegistration;
    const fingerprint = JSON.stringify(stableSubmission);
    if (submissionKeyRef.current?.fingerprint !== fingerprint) {
      submissionKeyRef.current = {
        fingerprint,
        key: crypto.randomUUID(),
      };
    }

    setSubmitting(true);
    try {
      const confirmedRecord = await onSubmitRegistration(
        newRegistration,
        submissionKeyRef.current.key
      );
      submissionKeyRef.current = null;
      setReceipt(confirmedRecord);
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      if (raw.toUpperCase().includes('PERMISSION_DENIED')) {
        setRegistrationError(
          'Registration could not be saved: Firebase Realtime Database denied write permission. Make sure you are signed in and the Realtime Database rules are published.'
        );
      } else {
        setRegistrationError(`Registration submission failed: ${raw}`);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const resetForm = () => {
    submissionKeyRef.current = null;
    setReceipt(null);
    setCaptainUid('');
    setSquadName('');
    setSquadTag('');
    setMembers(buildInitialMembers(captainName, ''));
    setError('');
  };

  const uidExample = activeGame === 'Free Fire' ? '2049183721' : '5182930412';

  return (
    <section
      id="register"
      data-soundfx="tournament"
      className="py-20 lg:py-24 border-b border-purple-500/15 bg-[#090710]"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10">
          <div>
            <p className="text-sm font-medium text-purple-400 mb-2">
              06. Tournament Registration
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white [text-wrap:balance]">
              {activeGame === 'Free Fire'
                ? 'Free Fire Squad Registration'
                : 'BGMI Squad Registration'}
            </h2>
            <p className="mt-2 text-sm sm:text-base text-zinc-300 max-w-2xl">
              Submit your captain credentials, verified {activeGame} numeric UIDs, and full 4-player squad roster. Approved rosters appear directly in the Admin Console and receive lobby credentials prior to check-in.
            </p>
          </div>

          {/* Segmented Switcher between Free Fire & BGMI Forms */}
          <div
            role="tablist"
            aria-label="Select tournament registration form"
            className="flex items-center gap-1 p-1 rounded-lg bg-[#100D1B] border border-purple-500/25 w-fit"
          >
            {(['Free Fire', 'BGMI'] as TournamentGame[]).map((game) => {
              const active = activeGame === game;
              return (
                <button
                  key={game}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    if (game === 'Free Fire') {
                      setMembers((previous) => [
                        ...previous.slice(0, 4),
                        ...buildInitialMembers(captainName, captainUid).slice(
                          previous.length,
                          4
                        ),
                      ]);
                    }
                    onChangeGame(game);
                    setReceipt(null);
                  }}
                  className={`px-4 py-2 min-h-[38px] rounded-md text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-purple-600 text-white shadow-sm'
                      : 'text-zinc-400 hover:text-white hover:bg-purple-500/10'
                  }`}
                >
                  {game} Form
                </button>
              );
            })}
          </div>
        </div>

        {!isAuthenticated && (
          <div className="mb-6 rounded-xl border border-purple-500/35 bg-[#130E22] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <Lock className="w-5 h-5 text-purple-400 mt-0.5 shrink-0" aria-hidden="true" />
              <div>
                <h3 className="text-sm font-semibold text-white">
                  Sign In Required to Register
                </h3>
                <p className="text-xs sm:text-sm text-zinc-300 mt-0.5">
                  Authenticate with Firebase Email &amp; Password to submit your squad and view your own registration status.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-4 py-2.5 min-h-[40px] rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-xs sm:text-sm font-semibold neon-button whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In / Create Account
            </button>
          </div>
        )}

        <div className="rounded-xl bg-[#100D1B] border border-purple-500/25 p-6 sm:p-8 neon-edge">
          {receipt ? (
            <div className="py-8 max-w-xl mx-auto text-center">
              <CheckCircle2
                className="w-12 h-12 text-purple-400 mx-auto mb-4"
                aria-hidden="true"
              />
              <p className="font-mono text-xs text-purple-300 mb-1">
                {receipt.id} · {receipt.game}
              </p>
              <h3 className="font-display text-3xl font-bold text-white">
                Registration Successful
              </h3>
              <p className="mt-3 text-sm sm:text-base text-zinc-300">
                <span className="font-semibold text-white">
                  [{receipt.squadTag}] {receipt.squadName}
                </span>{' '}
                with {receipt.members.length} verified players has been queued for{' '}
                <span className="text-purple-300 font-medium">{receipt.tournamentName}</span>.
              </p>

              <div className="mt-6 rounded-lg bg-[#090710] border border-white/10 p-4 text-left space-y-2 text-xs sm:text-sm">
                {receipt.members.map((member, idx) => (
                  <div
                    key={`${member.gameUid}-${idx}`}
                    className="flex items-center justify-between gap-4 py-1 border-b border-white/5 last:border-b-0"
                  >
                    <span className="text-white font-medium">
                      {idx + 1}. {member.playerName}{' '}
                      <span className="text-zinc-400 font-normal">({member.role})</span>
                    </span>
                    <span className="font-mono tabular-nums text-purple-300">
                      UID: {member.gameUid}
                    </span>
                  </div>
                ))}
              </div>

              <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={resetForm}
                  className="px-5 py-2.5 min-h-[42px] rounded-lg border border-white/15 text-sm font-semibold text-zinc-200 hover:text-white hover:border-white/30 transition-colors cursor-pointer"
                >
                  Register Another Squad
                </button>
                {currentUser?.role === 'admin' && (
                  <button
                    type="button"
                    onClick={onOpenAdmin}
                    className="px-5 py-2.5 min-h-[42px] rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-sm font-semibold neon-button transition-colors cursor-pointer"
                  >
                    View in Admin Dashboard
                  </button>
                )}
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate className="space-y-8">
              {/* Step 1: Tournament & Captain Identity */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                <div>
                  <label
                    htmlFor="reg-tournament"
                    className="block text-xs font-semibold text-zinc-300 mb-1.5"
                  >
                    Select {activeGame} Tournament
                  </label>
                  <select
                    id="reg-tournament"
                    value={tournamentId}
                    onChange={(e) => setTournamentId(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-[#090710] border border-white/15 text-sm text-white focus:outline-none focus:border-purple-400 focus:ring-2 focus:ring-purple-500/30 transition-colors"
                  >
                    {gameMatches.length === 0 ? (
                      <option value="">{activeGame} Open Cup</option>
                    ) : (
                      gameMatches.map((match) => (
                        <option key={match.id} value={match.id}>
                          {match.title} ({match.date})
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="reg-squad-name"
                    className="block text-xs font-semibold text-zinc-300 mb-1.5"
                  >
                    Squad Name
                  </label>
                  <input
                    id="reg-squad-name"
                    type="text"
                    required
                    maxLength={80}
                    value={squadName}
                    onChange={(e) => setSquadName(e.target.value)}
                    placeholder="e.g. Obsidian Phantoms"
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-[#090710] border border-white/15 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-purple-400 focus:ring-2 focus:ring-purple-500/30 transition-colors"
                  />
                </div>

                <div>
                  <label
                    htmlFor="reg-squad-tag"
                    className="block text-xs font-semibold text-zinc-300 mb-1.5"
                  >
                    Clan / Squad Tag (2–5 chars)
                  </label>
                  <input
                    id="reg-squad-tag"
                    type="text"
                    required
                    maxLength={5}
                    value={squadTag}
                    onChange={(e) => setSquadTag(e.target.value.toUpperCase())}
                    placeholder="e.g. NXS"
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-[#090710] border border-white/15 text-sm font-mono uppercase text-white placeholder:text-zinc-500 focus:outline-none focus:border-purple-400 focus:ring-2 focus:ring-purple-500/30 transition-colors"
                  />
                </div>

                <div>
                  <label
                    htmlFor="reg-captain-name"
                    className="block text-xs font-semibold text-zinc-300 mb-1.5"
                  >
                    Captain Player Name
                  </label>
                  <input
                    id="reg-captain-name"
                    type="text"
                    required
                    maxLength={80}
                    value={captainName}
                    onChange={(e) => handleCaptainChange(e.target.value, captainUid)}
                    placeholder="e.g. Aarav Sharma"
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-[#090710] border border-white/15 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-purple-400 focus:ring-2 focus:ring-purple-500/30 transition-colors"
                  />
                </div>

                <div>
                  <label
                    htmlFor="reg-captain-uid"
                    className="block text-xs font-semibold text-zinc-300 mb-1.5"
                  >
                    Captain {activeGame} UID
                  </label>
                  <input
                    id="reg-captain-uid"
                    type="text"
                    inputMode="numeric"
                    required
                    value={captainUid}
                    onChange={(e) =>
                      handleCaptainChange(
                        captainName,
                        e.target.value.replace(/\D/g, '')
                      )
                    }
                    placeholder={`e.g. ${uidExample}`}
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-[#090710] border border-white/15 text-sm font-mono tabular-nums text-white placeholder:text-zinc-500 focus:outline-none focus:border-purple-400 focus:ring-2 focus:ring-purple-500/30 transition-colors"
                  />
                </div>

                <div>
                  <label
                    htmlFor="reg-captain-email"
                    className="block text-xs font-semibold text-zinc-300 mb-1.5"
                  >
                    Captain Email (Approval Updates)
                  </label>
                  <input
                    id="reg-captain-email"
                    type="email"
                    required
                    maxLength={120}
                    value={captainEmail}
                    onChange={(e) => setCaptainEmail(e.target.value)}
                    placeholder="captain@squad.gg"
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-[#090710] border border-white/15 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-purple-400 focus:ring-2 focus:ring-purple-500/30 transition-colors"
                  />
                </div>
              </div>

              {/* Step 2: Squad Team Member Roster */}
              <div className="pt-6 border-t border-white/10">
                <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
                  <div className="flex items-center gap-2.5">
                    <Users className="w-4 h-4 text-purple-400" aria-hidden="true" />
                    <h3 className="font-display text-xl font-bold text-white">
                      Team Member Roster ({members.length} Players)
                    </h3>
                  </div>

                  {members.length < 5 && activeGame !== 'Free Fire' && (
                    <button
                      type="button"
                      onClick={addMemberSlot}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg border border-purple-500/30 bg-[#151026] hover:bg-purple-600/30 text-xs font-semibold text-purple-200 transition-colors cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Substitute
                    </button>
                  )}
                </div>

                <div className="space-y-3">
                  {members.map((member, index) => {
                    const isCaptain = index === 0;
                    const labelPrefix =
                      index === 0
                        ? 'Player 1 (Captain)'
                        : index === 4
                        ? 'Player 5 (Substitute)'
                        : `Player ${index + 1}`;
                    return (
                      <div
                        key={index}
                        className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end rounded-lg bg-[#090710] border border-white/10 p-4"
                      >
                        <div className="sm:col-span-4">
                          <label
                            htmlFor={`member-name-${index}`}
                            className="block text-xs text-zinc-400 mb-1"
                          >
                            {labelPrefix} Name
                          </label>
                          <input
                            id={`member-name-${index}`}
                            type="text"
                            maxLength={80}
                            value={member.playerName}
                            disabled={isCaptain}
                            onChange={(e) =>
                              updateMember(index, 'playerName', e.target.value)
                            }
                            placeholder={
                              isCaptain ? 'Synced with Captain Name' : 'In-game player name'
                            }
                            className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-[#100D1B] border border-white/10 text-sm text-white placeholder:text-zinc-500 disabled:opacity-70 focus:outline-none focus:border-purple-400 transition-colors"
                          />
                        </div>

                        <div className="sm:col-span-4">
                          <label
                            htmlFor={`member-uid-${index}`}
                            className="block text-xs text-zinc-400 mb-1"
                          >
                            {activeGame} UID
                          </label>
                          <input
                            id={`member-uid-${index}`}
                            type="text"
                            inputMode="numeric"
                            value={member.gameUid}
                            disabled={isCaptain}
                            onChange={(e) =>
                              updateMember(
                                index,
                                'gameUid',
                                e.target.value.replace(/\D/g, '')
                              )
                            }
                            placeholder={`e.g. ${uidExample}`}
                            className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-[#100D1B] border border-white/10 text-sm font-mono tabular-nums text-white placeholder:text-zinc-500 disabled:opacity-70 focus:outline-none focus:border-purple-400 transition-colors"
                          />
                        </div>

                        <div className={index >= 2 ? 'sm:col-span-3' : 'sm:col-span-4'}>
                          <label
                            htmlFor={`member-role-${index}`}
                            className="block text-xs text-zinc-400 mb-1"
                          >
                            Squad Role
                          </label>
                          <select
                            id={`member-role-${index}`}
                            value={member.role}
                            onChange={(e) =>
                              updateMember(
                                index,
                                'role',
                                e.target.value as SquadMember['role']
                              )
                            }
                            className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-[#100D1B] border border-white/10 text-sm text-white focus:outline-none focus:border-purple-400 transition-colors"
                          >
                            {DEFAULT_ROLES.map((role) => (
                              <option key={role} value={role}>
                                {role}
                              </option>
                            ))}
                          </select>
                        </div>

                        {index >= 2 &&
                          (activeGame !== 'Free Fire' || members.length > 4) && (
                          <div className="sm:col-span-1 flex justify-end">
                            <button
                              type="button"
                              onClick={() => removeMemberSlot(index)}
                              aria-label={`Remove ${labelPrefix}`}
                              className="w-10 h-10 rounded-lg border border-white/10 text-zinc-400 hover:text-rose-300 hover:border-rose-500/40 flex items-center justify-center transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-500/40 bg-rose-950/40 px-4 py-3 text-xs sm:text-sm text-rose-200"
                >
                  {error}
                </div>
              )}

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2">
                <div className="flex items-center gap-2 text-xs text-zinc-400">
                  <Shield className="w-4 h-4 text-purple-400 shrink-0" aria-hidden="true" />
                  <span>
                    All UIDs are checked against tournament anti-cheat fair-play rules.
                  </span>
                </div>

                <button
                  type="submit"
                  data-soundfx="off"
                  disabled={submitting}
                  className="px-6 py-3 min-h-[46px] rounded-lg bg-purple-600 hover:bg-purple-500 disabled:opacity-60 text-white text-sm font-semibold neon-button whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
                >
                  {submitting
                    ? 'Saving Registration...'
                    : `Submit ${activeGame} Registration`}
                </button>
              </div>
            </form>
          )}
        </div>

        {activeGame === 'Free Fire' && (
          <section
            aria-labelledby="tournament-payment-heading"
            className="mt-8 rounded-xl bg-[#100D1B] border border-purple-500/20 p-6"
          >
            <h3
              id="tournament-payment-heading"
              className="font-display text-xl font-bold text-white"
            >
              Tournament Payment
            </h3>
            <div className="mt-4 rounded-lg border border-purple-500/20 bg-[#090710] p-4">
              <p className="text-sm text-zinc-300">UPI ID</p>
              <p className="mt-1 break-all font-mono text-base font-semibold text-purple-200">
                XXXXXX5560@ybl
              </p>
              <a
                href="upi://pay?pa=9019545560%40ybl"
                className="mt-4 inline-flex min-h-[44px] w-full items-center justify-center rounded-lg bg-purple-600 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-purple-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 sm:w-auto"
              >
                Pay Using UPI
              </a>
            </div>
            <h4
              id="phonepe-qr-heading"
              className="mt-6 font-display text-lg font-bold text-white"
            >
              PhonePe QR
            </h4>
            <div className="mt-4 flex min-h-56 items-center justify-center rounded-lg border border-dashed border-purple-500/30 bg-[#090710] p-4 sm:p-6">
              <img
                src="/images/IMG_20261203_141527.png"
                alt="PhonePe payment QR code"
                className="h-auto max-h-[70vh] w-full max-w-[28rem] object-contain"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowPaymentInstructions((visible) => !visible)}
              aria-expanded={showPaymentInstructions}
              className="mt-4 min-h-[44px] rounded-lg border border-purple-500/40 px-4 py-2 text-sm font-semibold text-purple-200 hover:bg-purple-500/10 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
            >
              Payment Instructions
            </button>
            <a
              href="https://www.instagram.com/sanjaykumarc5560/"
              target="_blank"
              rel="noopener noreferrer"
              className="instagram-contact-button mt-3"
            >
              <Instagram aria-hidden="true" size={18} />
              <span>Message Organiser on Instagram</span>
            </a>
            {showPaymentInstructions && (
              <p className="mt-3 text-sm text-zinc-300" role="status">
                Please contact the tournament organiser for payment instructions. Never share your password, UPI PIN or OTP.
              </p>
            )}
          </section>
        )}

        {isAuthenticated && userRegistrations.length > 0 && (
          <div className="mt-8 rounded-xl bg-[#100D1B] border border-purple-500/20 p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="font-display text-xl font-bold text-white">
                  Your Submitted Registrations
                </h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Read-only status view for your Firebase UID. Only verified admins can modify or remove entries.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {userRegistrations.map((item) => (
                <div
                  key={item.id}
                  className="rounded-lg bg-[#090710] border border-white/10 p-4 flex flex-col justify-between gap-2"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-white">
                        <span className="font-mono text-purple-300 mr-1.5">
                          [{item.squadTag}]
                        </span>
                        {item.squadName}
                      </div>
                      <div className="text-xs text-zinc-400 mt-0.5">
                        {item.gameDivision || item.game} · {item.tournamentName}
                      </div>
                    </div>
                    <span
                      className={`text-xs font-semibold capitalize ${
                        item.status === 'approved'
                          ? 'text-emerald-300'
                          : item.status === 'rejected'
                          ? 'text-rose-300'
                          : 'text-amber-300'
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-zinc-500 font-mono pt-2 border-t border-white/5">
                    <span>ID: {item.id}</span>
                    <span>{item.submittedAt}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
