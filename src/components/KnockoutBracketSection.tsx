import { useMemo, useState } from 'react';
import { Trophy, UploadCloud } from 'lucide-react';
import type { TournamentMatch, TournamentRegistration, UserAccount } from '../data/nexusData';
import type {
  KnockoutMatch,
  PublicKnockoutBracket,
} from '../data/knockout';
import { auth } from '../firebase';

interface KnockoutBracketSectionProps {
  tournaments: TournamentMatch[];
  brackets: PublicKnockoutBracket[];
  registrations: TournamentRegistration[];
  currentUser: UserAccount | null;
  notice: string | null;
  onRefresh: () => Promise<void>;
}

type PublicMatch = Omit<KnockoutMatch, 'submissions'>;

function matchLabel(match: PublicMatch): string {
  return `Match ${match.position}`;
}

export function KnockoutBracketSection({
  tournaments,
  brackets,
  registrations,
  currentUser,
  notice,
  onRefresh,
}: KnockoutBracketSectionProps) {
  const visibleBrackets = useMemo(
    () => brackets.filter((bracket) => bracket.status !== 'draft'),
    [brackets]
  );
  const [selectedTournamentId, setSelectedTournamentId] = useState('');
  const [uploadingMatch, setUploadingMatch] = useState<string | null>(null);
  const [error, setError] = useState('');
  const selectedBracket =
    visibleBrackets.find((bracket) => bracket.tournamentId === selectedTournamentId) ??
    visibleBrackets[0];
  const selectedTournament = tournaments.find(
    (tournament) => tournament.id === selectedBracket?.tournamentId
  );

  const submitScreenshot = async (match: PublicMatch, file: File | undefined) => {
    if (!file || !selectedBracket || !currentUser) return;
    setError('');
    setUploadingMatch(match.id);
    try {
      const registration = registrations.find(
        (entry) =>
          entry.tournamentId === selectedBracket.tournamentId &&
          entry.status === 'approved' &&
          [match.participantA, match.participantB].some(
            (squad) => squad?.registrationId === entry.id
          )
      );
      if (!registration) throw new Error('An approved participating squad is required.');

      const idToken = await auth.currentUser?.getIdToken();
      if (!idToken) throw new Error('Sign in as the registered squad captain to submit a result.');

      const response = await fetch(
        `/api/knockout/${encodeURIComponent(selectedBracket.tournamentId)}`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${idToken}`,
            'Content-Type': file.type,
            'X-Knockout-Action': 'submit',
            'X-Match-Id': match.id,
            'X-Registration-Id': registration.id,
            'X-Submission-Id': crypto.randomUUID(),
          },
          body: file,
        }
      );
      const result: unknown = await response.json();
      if (!response.ok) {
        const message =
          typeof result === 'object' &&
          result !== null &&
          'error' in result &&
          typeof result.error === 'string'
            ? result.error
            : 'Could not submit the match result.';
        throw new Error(message);
      }
      await onRefresh();
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : 'Could not submit the match result.'
      );
    } finally {
      setUploadingMatch(null);
    }
  };

  return (
    <section
      id="knockout-bracket"
      className="border-b border-purple-500/15 bg-[#050505] py-16 sm:py-20"
      aria-labelledby="knockout-bracket-title"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="mb-2 text-sm font-medium text-purple-300">Tournament Bracket</p>
            <h2
              id="knockout-bracket-title"
              className="font-display text-3xl font-bold text-white sm:text-4xl"
            >
              Knockout Arena
            </h2>
            <p className="mt-2 max-w-2xl text-sm text-zinc-300">
              Follow confirmed matchups, submit match evidence as a participating squad captain,
              and track the path to the championship.
            </p>
          </div>
          {visibleBrackets.length > 0 && (
            <label className="flex flex-col gap-1 text-xs font-medium text-zinc-300">
              Select tournament
              <select
                value={selectedBracket?.tournamentId ?? ''}
                onChange={(event) => setSelectedTournamentId(event.target.value)}
                className="min-h-10 rounded-lg border border-purple-500/35 bg-[#120D1C] px-3 text-sm text-white"
              >
                {visibleBrackets.map((bracket) => (
                  <option key={bracket.tournamentId} value={bracket.tournamentId}>
                    {bracket.tournamentName}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        {notice && (
          <p role="status" className="mb-5 rounded-lg border border-amber-500/30 bg-amber-950/30 p-3 text-sm text-amber-200">
            {notice}
          </p>
        )}
        {error && (
          <p role="alert" className="mb-5 rounded-lg border border-rose-500/30 bg-rose-950/30 p-3 text-sm text-rose-200">
            {error}
          </p>
        )}

        {!selectedBracket ? (
          <div className="rounded-xl border border-purple-500/25 bg-[#120D1C] p-6 text-sm text-zinc-300">
            No confirmed knockout brackets are available yet.
          </div>
        ) : (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-purple-500/30 bg-[#120D1C] p-4">
              <div>
                <h3 className="font-display text-xl font-bold text-white">
                  {selectedTournament?.title ?? selectedBracket.tournamentName}
                </h3>
                <p className="text-xs capitalize text-zinc-400">
                  {selectedBracket.status === 'complete'
                    ? 'Tournament complete'
                    : 'Bracket confirmed'}
                </p>
              </div>
              {selectedBracket.champion && (
                <div className="flex items-center gap-2 rounded-lg border border-[#39FF14]/40 bg-[#39FF14]/10 px-4 py-2 text-[#39FF14]">
                  <Trophy className="h-5 w-5" aria-hidden="true" />
                  <span className="text-sm font-bold">
                    Champion: {selectedBracket.champion.squadName}
                  </span>
                </div>
              )}
            </div>

            {selectedBracket.rounds.map((round) => (
              <section key={round.number} aria-label={round.name}>
                <h3 className="mb-3 font-display text-xl font-semibold text-[#FF3030]">
                  {round.name}
                </h3>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {round.matchIds.map((matchId) => {
                    const match = selectedBracket.matches.find((item) => item.id === matchId);
                    if (!match) return null;
                    const canUpload =
                      Boolean(currentUser) &&
                      ['awaiting_result', 'tie'].includes(match.status) &&
                      [match.participantA, match.participantB].some((squad) =>
                        registrations.some(
                          (entry) =>
                            entry.id === squad?.registrationId &&
                            entry.userId === currentUser?.id &&
                            entry.status === 'approved'
                        )
                      );
                    return (
                      <article
                        key={match.id}
                        className="rounded-xl border border-purple-500/25 bg-[#120D1C] p-4"
                      >
                        <div className="mb-3 flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-purple-300">
                            {matchLabel(match)}
                          </span>
                          <span className="rounded-full border border-white/10 px-2 py-1 text-[10px] uppercase tracking-wide text-zinc-300">
                            {match.status.replace('_', ' ')}
                          </span>
                        </div>
                        {[match.participantA, match.participantB].map((squad, index) => (
                          <div
                            key={squad?.registrationId ?? `empty-${index}`}
                            className={`flex items-center justify-between border-t border-white/10 py-2 text-sm ${
                              match.winner?.registrationId === squad?.registrationId
                                ? 'font-semibold text-[#39FF14]'
                                : 'text-white'
                            }`}
                          >
                            <span>
                              {squad ? `[${squad.squadTag}] ${squad.squadName}` : 'TBD'}
                            </span>
                            {squad &&
                              match.winner?.registrationId === squad.registrationId && (
                                <span className="text-[10px] uppercase">Winner</span>
                              )}
                          </div>
                        ))}
                        {canUpload && (
                          <label className="mt-3 flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg border border-[#39FF14]/30 bg-[#39FF14]/10 px-3 text-xs font-semibold text-[#39FF14] hover:bg-[#39FF14]/15">
                            <UploadCloud className="h-4 w-4" aria-hidden="true" />
                            {uploadingMatch === match.id
                              ? 'Uploading securely...'
                              : match.status === 'tie'
                              ? 'Upload replay evidence'
                              : 'Upload result screenshot'}
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              disabled={uploadingMatch !== null}
                              className="sr-only"
                              onChange={(event) => {
                                void submitScreenshot(match, event.target.files?.[0]);
                                event.currentTarget.value = '';
                              }}
                            />
                          </label>
                        )}
                        {match.status === 'under_review' && (
                          <p className="mt-3 text-xs text-amber-200">
                            Result evidence is waiting for admin verification.
                          </p>
                        )}
                      </article>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
