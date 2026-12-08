import { useEffect, useState } from 'react';
import { push, ref, serverTimestamp, set } from 'firebase/database';
import { CheckCircle2, Lock, Mail, MapPin, Send, ShieldCheck } from 'lucide-react';
import type {
  RegistrationGame,
  TournamentRegistration as RegistrationRecord,
} from '../data/nexusData';
import { auth, database } from '../firebase';

interface ContactSectionProps {
  selectedDivision: string;
  isAuthenticated: boolean;
  onOpenAuth: () => void;
  onRegistrationConfirmed?: (entry: RegistrationRecord) => void;
}

const DIVISIONS: RegistrationGame[] = [
  'Free Fire',
  'BGMI',
  'Valorant',
  'Apex Legends',
  'General Inquiry',
];

function formatFirebaseWriteError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.toUpperCase().includes('PERMISSION_DENIED')) {
    return 'Registration could not be saved: Firebase Realtime Database denied write permission. Ensure you are signed in with Email & Password and your Realtime Database rules match database.rules.json.';
  }
  return `Registration failed to save to Firebase: ${raw}`;
}

export function ContactSection({
  selectedDivision,
  isAuthenticated,
  onOpenAuth,
  onRegistrationConfirmed,
}: ContactSectionProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [division, setDivision] = useState(selectedDivision || 'Free Fire');
  const [squadTag, setSquadTag] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmedId, setConfirmedId] = useState<string | null>(null);

  useEffect(() => {
    if (selectedDivision && DIVISIONS.some((item) => item === selectedDivision)) {
      setDivision(selectedDivision);
      setConfirmedId(null);
      setError('');
    }
  }, [selectedDivision]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submitting) return;
    setError('');

    const fbUser = auth.currentUser;
    if (!isAuthenticated || !fbUser) {
      setError('Please sign in with Firebase Email & Password before submitting a registration.');
      onOpenAuth();
      return;
    }

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    const trimmedMessage = message.trim();
    const rawTag = squadTag.trim().replace(/^\[|\]$/g, '').toUpperCase();

    if (rawTag.length === 1) {
      setError('Squad Tag must be at least 2 characters (or leave blank for NXS).');
      return;
    }
    const cleanTag = rawTag || 'NXS';

    if (trimmedName.length < 2) {
      setError('Please enter your player name or full name.');
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmedEmail)) {
      setError('Please enter a valid email address so tournament admins can reply.');
      return;
    }

    if (trimmedMessage.length < 10) {
      setError('Please include roster details or a message (at least 10 characters).');
      return;
    }

    const now = new Date();
    const timestamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
      2,
      '0'
    )}-${String(now.getDate()).padStart(2, '0')} ${String(
      now.getHours()
    ).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    const registrationGame =
      DIVISIONS.find((item) => item === division) ?? 'General Inquiry';
    const isTournamentRegistration =
      registrationGame === 'Free Fire' || registrationGame === 'BGMI';

    setSubmitting(true);
    try {
      const registrationsListRef = ref(database, 'registrations');
      const newEntryRef = push(registrationsListRef);
      const recordKey = newEntryRef.key ?? `REG-${Date.now()}`;

      const payload: RegistrationRecord & { createdAt: object } = {
        id: recordKey,
        userId: fbUser.uid,
        playerName: trimmedName,
        email: trimmedEmail,
        gameDivision: division,
        squadTag: cleanTag,
        rosterDetails: trimmedMessage,
        game: registrationGame,
        tournamentId:
          registrationGame === 'Free Fire'
            ? 'ff-bermuda-cup'
            : registrationGame === 'BGMI'
            ? 'bgmi-erangel-league'
            : registrationGame === 'General Inquiry'
            ? 'general-inquiry'
            : `${registrationGame.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-inquiry`,
        tournamentName: isTournamentRegistration
          ? `${registrationGame} Squad Registration`
          : registrationGame,
        captainName: trimmedName,
        captainUid: 'Direct Entry',
        captainEmail: trimmedEmail,
        squadName: `Squad ${cleanTag}`,
        members: [
          {
            playerName: trimmedName,
            gameUid: 'Pending Verification',
            role: 'IGL',
          },
        ],
        status: 'pending',
        submittedAt: timestamp,
        createdAt: serverTimestamp(),
      };

      await set(newEntryRef, payload);

      setConfirmedId(recordKey);
      if (onRegistrationConfirmed) {
        onRegistrationConfirmed(payload);
      }
    } catch (err) {
      setConfirmedId(null);
      setError(formatFirebaseWriteError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = () => {
    setName('');
    setEmail('');
    setSquadTag('');
    setMessage('');
    setError('');
    setConfirmedId(null);
  };

  return (
    <section id="contact" className="py-20 lg:py-24 bg-[#07060B]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          {/* Left Column: Contact Details */}
          <div className="lg:col-span-5">
            <p className="text-sm font-medium text-purple-400 mb-2">
              09. Contact &amp; Support
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white [text-wrap:balance]">
              Register Your Squad or Reach Tournament Ops
            </h2>
            <p className="mt-4 text-sm sm:text-base text-zinc-300 leading-relaxed">
              Submit your roster for upcoming Free Fire Max and BGMI cups, request private scrim lobbies, or contact Nexus Gaming partnerships directly.
            </p>

            <div className="mt-8 space-y-5 border-t border-white/10 pt-6">
              <div className="flex items-start gap-3.5">
                <Mail className="w-5 h-5 text-purple-400 mt-0.5 shrink-0" aria-hidden="true" />
                <div>
                  <div className="text-sm font-semibold text-white">Tournament Desk</div>
                  <div className="text-sm text-zinc-400 mt-0.5">tournaments@nexusgaming.gg</div>
                </div>
              </div>

              <div className="flex items-start gap-3.5">
                <ShieldCheck className="w-5 h-5 text-purple-400 mt-0.5 shrink-0" aria-hidden="true" />
                <div>
                  <div className="text-sm font-semibold text-white">Fair-Play Verification</div>
                  <div className="text-sm text-zinc-400 mt-0.5">
                    Room IDs and anti-cheat check-ins are sent 45 minutes before match start.
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-3.5">
                <MapPin className="w-5 h-5 text-purple-400 mt-0.5 shrink-0" aria-hidden="true" />
                <div>
                  <div className="text-sm font-semibold text-white">Broadcast Studio</div>
                  <div className="text-sm text-zinc-400 mt-0.5">
                    Bengaluru &amp; Singapore Regional Server Hubs
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Validated Form Card */}
          <div className="lg:col-span-7">
            <div className="rounded-xl bg-[#100D1B] border border-purple-500/25 p-6 sm:p-8 neon-edge">
              {!isAuthenticated && !confirmedId && (
                <div className="mb-5 rounded-lg border border-purple-500/35 bg-[#161129] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <Lock className="w-4 h-4 text-purple-400 mt-0.5 shrink-0" aria-hidden="true" />
                    <p className="text-xs sm:text-sm text-zinc-200">
                      Sign in with Firebase Email &amp; Password to attach your verified UID and send a registration.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenAuth}
                    className="px-3.5 py-2 min-h-[38px] rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-xs font-semibold neon-button whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Sign In
                  </button>
                </div>
              )}

              {confirmedId ? (
                <div className="py-8 text-center">
                  <CheckCircle2
                    className="w-12 h-12 text-emerald-400 mx-auto mb-4"
                    aria-hidden="true"
                  />
                  <p className="font-mono text-xs text-purple-300 mb-1">
                    Firebase Record ID: {confirmedId}
                  </p>
                  <h3 className="font-display text-2xl sm:text-3xl font-bold text-white">
                    Registration Successful
                  </h3>
                  <p className="mt-2 text-sm sm:text-base text-zinc-300 max-w-md mx-auto">
                    Thanks, <span className="text-white font-semibold">{name}</span>. Your{' '}
                    <span className="text-purple-300 font-medium">{division}</span> registration has been saved to Firebase Realtime Database for{' '}
                    <span className="text-white">{email}</span>.
                  </p>
                  <button
                    type="button"
                    onClick={handleReset}
                    className="mt-6 px-5 py-2.5 min-h-[42px] rounded-lg border border-purple-500/35 bg-[#161226] hover:bg-purple-600 text-white text-sm font-semibold transition-colors cursor-pointer"
                  >
                    Submit Another Registration
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} noValidate className="space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <div>
                      <label htmlFor="contact-name" className="block text-xs font-semibold text-zinc-300 mb-1.5">
                        Player or Captain Name
                      </label>
                      <input
                        id="contact-name"
                        type="text"
                        required
                        maxLength={80}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g. Aarav Sharma"
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-[#090710] border border-white/15 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-purple-400 focus:ring-2 focus:ring-purple-500/30 transition-colors"
                      />
                    </div>

                    <div>
                      <label htmlFor="contact-email" className="block text-xs font-semibold text-zinc-300 mb-1.5">
                        Email Address
                      </label>
                      <input
                        id="contact-email"
                        type="email"
                        required
                        maxLength={120}
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="captain@squad.gg"
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-[#090710] border border-white/15 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-purple-400 focus:ring-2 focus:ring-purple-500/30 transition-colors"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <div>
                      <label htmlFor="contact-division" className="block text-xs font-semibold text-zinc-300 mb-1.5">
                        Game Division
                      </label>
                      <select
                        id="contact-division"
                        value={division}
                        onChange={(e) => setDivision(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-[#090710] border border-white/15 text-sm text-white focus:outline-none focus:border-purple-400 focus:ring-2 focus:ring-purple-500/30 transition-colors"
                      >
                        {DIVISIONS.map((item) => (
                          <option key={item} value={item}>
                            {item}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="contact-squad" className="block text-xs font-semibold text-zinc-300 mb-1.5">
                        Squad or Clan Tag (Optional)
                      </label>
                      <input
                        id="contact-squad"
                        type="text"
                        maxLength={12}
                        value={squadTag}
                        onChange={(e) => setSquadTag(e.target.value)}
                        placeholder="e.g. [NXS]"
                        className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-[#090710] border border-white/15 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-purple-400 focus:ring-2 focus:ring-purple-500/30 transition-colors"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="contact-message" className="block text-xs font-semibold text-zinc-300 mb-1.5">
                      Roster Details or Message
                    </label>
                    <textarea
                      id="contact-message"
                      rows={4}
                      required
                      maxLength={2000}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Share your 4-player roster handles, preferred match window, or partnership inquiry..."
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#090710] border border-white/15 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-purple-400 focus:ring-2 focus:ring-purple-500/30 transition-colors resize-y"
                    />
                  </div>

                  {error && (
                    <div
                      role="alert"
                      className="rounded-lg border border-rose-500/40 bg-rose-950/40 px-4 py-2.5 text-xs sm:text-sm text-rose-200"
                    >
                      {error}
                    </div>
                  )}

                  <div className="flex items-center justify-end pt-1">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="inline-flex items-center gap-2 px-6 py-3 min-h-[44px] rounded-lg bg-purple-600 hover:bg-purple-500 disabled:opacity-60 text-white text-sm font-semibold neon-button whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
                    >
                      {submitting ? 'Saving Registration...' : 'Send Registration'}
                      <Send className="w-4 h-4" />
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
