import { useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile,
} from 'firebase/auth';
import { get, ref, serverTimestamp, set } from 'firebase/database';
import { Lock, X } from 'lucide-react';
import { TournamentGame, UserAccount } from '../data/nexusData';
import { auth, database, isVerifiedAdminUid } from '../firebase';

interface AuthModalProps {
  isOpen: boolean;
  initialTab?: 'login' | 'signup';
  authReason?: string;
  onClose: () => void;
  onAuthenticate: (user: UserAccount) => void;
}

function mapFirebaseAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code ?? '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email or password.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try logging in instead.';
    case 'auth/weak-password':
      return 'Password should be at least 6 characters.';
    case 'auth/operation-not-allowed':
      return 'Enable Email/Password sign-in in Firebase Console -> Authentication -> Sign-in method.';
    case 'auth/unauthorized-domain':
      return 'Add this domain under Firebase Console -> Authentication -> Settings -> Authorized domains.';
    default:
      return err instanceof Error ? err.message : 'Authentication failed. Please try again.';
  }
}

export function AuthModal({
  isOpen,
  initialTab = 'login',
  authReason,
  onClose,
  onAuthenticate,
}: AuthModalProps) {
  const [tab, setTab] = useState<'login' | 'signup'>(initialTab);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [playerHandle, setPlayerHandle] = useState('');
  const [preferredGame, setPreferredGame] = useState<TournamentGame>('Free Fire');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setTab(initialTab);
    setError('');
  }, [initialTab, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const syncUserProfile = async (
    uid: string,
    emailVal: string,
    displayNameVal: string,
    handleVal: string,
    gameVal: TournamentGame
  ): Promise<UserAccount> => {
    const verifiedAdmin = isVerifiedAdminUid(uid);
    const cleanName = (displayNameVal.trim() || 'Player').slice(0, 80);
    const cleanEmail = emailVal.trim().slice(0, 120);
    const cleanHandle = (handleVal.trim() || 'Player').slice(0, 40);
    const fallbackAccount: UserAccount = {
      id: uid,
      name: cleanName.length >= 2 ? cleanName : 'Player',
      email: cleanEmail,
      playerHandle: cleanHandle.length >= 2 ? cleanHandle : 'Player',
      preferredGame: gameVal,
      role: verifiedAdmin ? 'admin' : 'player',
    };

    const userRef = ref(database, `users/${uid}`);
    const snap = await get(userRef);
    if (snap.exists()) {
      const data = snap.val() as Partial<UserAccount>;
      return {
        id: uid,
        name: data.name || displayNameVal,
        email: data.email || emailVal,
        playerHandle: data.playerHandle || handleVal,
        preferredGame: data.preferredGame || gameVal,
        role: verifiedAdmin ? 'admin' : 'player',
      };
    }

    await set(userRef, {
      ...fallbackAccount,
      updatedAt: serverTimestamp(),
    });

    return fallbackAccount;
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.trim().length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setSubmitting(true);
    try {
      const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
      const rawHandle =
        cred.user.displayName || cleanEmail.split('@')[0] || 'Player';
      const baseHandle = rawHandle.trim().length >= 2 ? rawHandle.trim() : 'Player';
      let account: UserAccount = {
        id: cred.user.uid,
        name: cred.user.displayName || baseHandle,
        email: cred.user.email || cleanEmail,
        playerHandle: baseHandle,
        preferredGame: 'Free Fire',
        role: isVerifiedAdminUid(cred.user.uid) ? 'admin' : 'player',
      };
      try {
        account = await syncUserProfile(
          cred.user.uid,
          cred.user.email || cleanEmail,
          cred.user.displayName || baseHandle,
          baseHandle,
          'Free Fire'
        );
      } catch {
        // Profile sync skipped if RTDB rules are not yet published
      }
      onAuthenticate(account);
      onClose();
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanName = name.trim();
    const cleanHandle = playerHandle.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (cleanName.length < 2 || cleanName.length > 80) {
      setError('Full name must be between 2 and 80 characters.');
      return;
    }
    if (cleanHandle.length < 2 || cleanHandle.length > 40) {
      setError('In-game handle must be between 2 and 40 characters.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || cleanEmail.length > 120) {
      setError('Please enter a valid email address (max 120 characters).');
      return;
    }
    if (password.trim().length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setSubmitting(true);
    try {
      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
      await updateProfile(cred.user, { displayName: cleanHandle });
      let account: UserAccount = {
        id: cred.user.uid,
        name: cleanName,
        email: cleanEmail,
        playerHandle: cleanHandle,
        preferredGame,
        role: isVerifiedAdminUid(cred.user.uid) ? 'admin' : 'player',
      };
      try {
        account = await syncUserProfile(
          cred.user.uid,
          cleanEmail,
          cleanName,
          cleanHandle,
          preferredGame
        );
      } catch {
        // Profile sync skipped if RTDB rules are not yet published
      }
      onAuthenticate(account);
      onClose();
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-md rounded-xl bg-[#0F0C1A] border border-purple-500/35 neon-edge overflow-hidden p-6 sm:p-7 max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <p className="text-xs font-medium text-purple-400">
              Firebase Email &amp; Password Auth
            </p>
            <h2 id="auth-modal-title" className="font-display text-3xl font-bold text-white mt-0.5">
              {tab === 'login' ? 'Sign In to Nexus' : 'Create Player Account'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close authentication modal"
            className="w-10 h-10 rounded-lg bg-[#07060B]/80 border border-white/15 text-zinc-300 hover:text-white hover:border-purple-400 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {authReason && (
          <div className="mb-4 rounded-lg border border-purple-500/35 bg-purple-950/35 px-3.5 py-2.5 text-xs text-purple-200">
            {authReason}
          </div>
        )}

        {/* Segmented Login / Sign Up Switch */}
        <div
          role="tablist"
          aria-label="Authentication mode"
          className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#090710] border border-purple-500/20 mb-5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'login'}
            onClick={() => {
              setTab('login');
              setError('');
            }}
            className={`py-2 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              tab === 'login'
                ? 'bg-purple-600 text-white'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            Log In
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'signup'}
            onClick={() => {
              setTab('signup');
              setError('');
            }}
            className={`py-2 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              tab === 'signup'
                ? 'bg-purple-600 text-white'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            Sign Up
          </button>
        </div>

        {tab === 'login' ? (
          <form onSubmit={handleLoginSubmit} noValidate className="space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-xs font-semibold text-zinc-300 mb-1.5">
                Email Address
              </label>
              <input
                id="login-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="player@nexusgaming.gg"
                className="w-full min-h-[42px] px-3.5 py-2 rounded-lg bg-[#090710] border border-white/15 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-purple-400 focus:ring-2 focus:ring-purple-500/30"
              />
            </div>

            <div>
              <label htmlFor="login-password" className="block text-xs font-semibold text-zinc-300 mb-1.5">
                Password
              </label>
              <input
                id="login-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password (min 6 chars)"
                className="w-full min-h-[42px] px-3.5 py-2 rounded-lg bg-[#090710] border border-white/15 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-purple-400 focus:ring-2 focus:ring-purple-500/30"
              />
            </div>

            {error && (
              <div role="alert" className="rounded-lg border border-rose-500/40 bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-200">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 min-h-[44px] rounded-lg bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white text-sm font-semibold neon-button cursor-pointer"
            >
              <Lock className="w-4 h-4" />
              {submitting ? 'Signing In...' : 'Sign In'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleSignupSubmit} noValidate className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label htmlFor="signup-name" className="block text-xs font-semibold text-zinc-300 mb-1">
                  Full Name
                </label>
                <input
                  id="signup-name"
                  type="text"
                  required
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Aarav Sharma"
                  className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-[#090710] border border-white/15 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-purple-400"
                />
              </div>

              <div>
                <label htmlFor="signup-handle" className="block text-xs font-semibold text-zinc-300 mb-1">
                  In-Game Handle
                </label>
                <input
                  id="signup-handle"
                  type="text"
                  required
                  maxLength={40}
                  value={playerHandle}
                  onChange={(e) => setPlayerHandle(e.target.value)}
                  placeholder="NXS_Vortex"
                  className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-[#090710] border border-white/15 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-purple-400"
                />
              </div>
            </div>

            <div>
              <label htmlFor="signup-email" className="block text-xs font-semibold text-zinc-300 mb-1">
                Email Address
              </label>
              <input
                id="signup-email"
                type="email"
                required
                maxLength={120}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="captain@squad.gg"
                className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-[#090710] border border-white/15 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-purple-400"
              />
            </div>

            <div>
              <label htmlFor="signup-game" className="block text-xs font-semibold text-zinc-300 mb-1">
                Primary Game
              </label>
              <select
                id="signup-game"
                value={preferredGame}
                onChange={(e) => setPreferredGame(e.target.value as TournamentGame)}
                className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-[#090710] border border-white/15 text-sm text-white focus:outline-none focus:border-purple-400"
              >
                <option value="Free Fire">Free Fire</option>
                <option value="BGMI">BGMI</option>
              </select>
            </div>

            <div>
              <label htmlFor="signup-password" className="block text-xs font-semibold text-zinc-300 mb-1">
                Password
              </label>
              <input
                id="signup-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-[#090710] border border-white/15 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-purple-400"
              />
            </div>

            {error && (
              <div role="alert" className="rounded-lg border border-rose-500/40 bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-200">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 min-h-[44px] rounded-lg bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white text-sm font-semibold neon-button cursor-pointer"
            >
              {submitting ? 'Creating Account...' : 'Create Account'}
            </button>
          </form>
        )}

        <p className="mt-5 pt-4 border-t border-white/10 text-xs text-zinc-400 leading-relaxed">
          All tournament registrations and user profiles require a verified Firebase Email &amp; Password session.
        </p>
      </div>
    </div>
  );
}
