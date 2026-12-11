import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import {
  equalTo,
  get,
  onValue,
  orderByChild,
  push,
  query,
  ref,
  remove,
  serverTimestamp,
  set,
  update,
} from 'firebase/database';
import { AdminDashboard, TournamentFormInput } from './components/AdminDashboard';
import { AuthModal } from './components/AuthModal';
import { BattleRoyaleSpotlights } from './components/BattleRoyaleSpotlights';
import { CinematicIntro } from './components/CinematicIntro';
import { ContactSection } from './components/ContactSection';
import { FeaturedGames } from './components/FeaturedGames';
import { Footer } from './components/Footer';
import { GameDetailModal } from './components/GameDetailModal';
import { HeroSection } from './components/HeroSection';
import { LeaderboardSection } from './components/LeaderboardSection';
import { KnockoutBracketSection } from './components/KnockoutBracketSection';
import { Navbar } from './components/Navbar';
import { NewsSection } from './components/NewsSection';
import { PlayGamesSection } from './components/games/PlayGamesSection';
import { TournamentDetailModal } from './components/TournamentDetailModal';
import { TournamentRegistration } from './components/TournamentRegistration';
import { TournamentSchedule } from './components/TournamentSchedule';
import { VoiceAssistant } from './components/VoiceAssistant';
import type { AdminKnockoutBracket, PublicKnockoutBracket } from './data/knockout';
import { soundFx } from './utils/soundFx';
import {
  GameItem,
  RegistrationStatus,
  TournamentGame,
  TournamentMatch,
  TournamentRegistration as RegistrationRecord,
  UPCOMING_MATCHES,
  UserAccount,
} from './data/nexusData';
import {
  auth,
  buildDatabaseErrorInfo,
  database,
  isVerifiedAdminUid,
  OperationType,
} from './firebase';

const HolographicExosuitSection = lazy(() =>
  import('./components/HolographicExosuitSection').then((module) => ({
    default: module.HolographicExosuitSection,
  }))
);

function DeferredHolographicExosuitSection() {
  const [shouldLoad, setShouldLoad] = useState(false);
  const sectionPlaceholder = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const element = sectionPlaceholder.current;
    if (!element) return;
    if (!('IntersectionObserver' in window)) {
      setShouldLoad(true);
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShouldLoad(true);
          observer.disconnect();
        }
      },
      { rootMargin: '500px 0px' }
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const placeholderHeight = 'h-[518px] lg:h-[672px]';

  return (
    <div ref={sectionPlaceholder} className="min-h-[518px] lg:min-h-[672px]">
      {shouldLoad ? (
        <Suspense
          fallback={
            <div
              className={`${placeholderHeight} grid place-items-center font-mono text-xs tracking-[0.2em] text-cyan-200/70`}
              role="status"
            >
              INITIALIZING HOLOGRAM...
            </div>
          }
        >
          <HolographicExosuitSection />
        </Suspense>
      ) : (
        <div aria-hidden="true" className={placeholderHeight} />
      )}
    </div>
  );
}

export default function App() {
  const [selectedGame, setSelectedGame] = useState<GameItem | null>(null);
  const [selectedTournamentDetail, setSelectedTournamentDetail] = useState<{
    match: TournamentMatch;
    filledSlots: number;
  } | null>(null);
  const [contactDivision, setContactDivision] = useState<string>('Free Fire');

  const [registrationGame, setRegistrationGame] = useState<TournamentGame>('Free Fire');
  const [selectedTournamentId, setSelectedTournamentId] = useState<string>('');

  const [registrations, setRegistrations] = useState<RegistrationRecord[]>([]);
  const [cloudTournaments, setCloudTournaments] = useState<TournamentMatch[]>([]);
  const [hasCloudTournaments, setHasCloudTournaments] = useState(false);
  const [tournamentsNotice, setTournamentsNotice] = useState<string | null>(null);

  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);
  const [firebaseUid, setFirebaseUid] = useState<string | null>(null);
  const [cloudNotice, setCloudNotice] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authReason, setAuthReason] = useState<string | undefined>(undefined);
  const [authError, setAuthError] = useState<string | null>(null);
  const [adminOpen, setAdminOpen] = useState(false);
  const [showIntro, setShowIntro] = useState(true);
  const [knockoutBrackets, setKnockoutBrackets] = useState<PublicKnockoutBracket[]>([]);
  const [adminKnockoutBrackets, setAdminKnockoutBrackets] = useState<
    AdminKnockoutBracket[]
  >([]);
  const [knockoutNotice, setKnockoutNotice] = useState<string | null>(null);
  const authStateSequence = useRef(0);

  const refreshKnockoutBrackets = async () => {
    try {
      const response = await fetch('/api/knockout', { cache: 'no-store' });
      if (!response.ok) {
        const result = (await response.json()) as { error?: string };
        throw new Error(result.error ?? 'Could not load tournament brackets.');
      }
      const brackets = (await response.json()) as PublicKnockoutBracket[];
      setKnockoutBrackets(brackets);
      setKnockoutNotice(null);
    } catch (error) {
      setKnockoutNotice(
        error instanceof Error ? error.message : 'Could not load tournament brackets.'
      );
    }
  };

  const refreshAdminKnockoutBrackets = async () => {
    const activeUser = auth.currentUser;
    if (!activeUser || !isVerifiedAdminUid(activeUser.uid)) return;
    const idToken = await activeUser.getIdToken();
    const response = await fetch('/api/knockout/admin', {
      headers: { Authorization: `Bearer ${idToken}` },
      cache: 'no-store',
    });
    const result: unknown = await response.json();
    if (!response.ok) {
      const message =
        typeof result === 'object' &&
        result !== null &&
        'error' in result &&
        typeof result.error === 'string'
          ? result.error
          : 'Could not load admin match results.';
      throw new Error(message);
    }
    setAdminKnockoutBrackets(result as AdminKnockoutBracket[]);
  };

  const handleKnockoutAdminAction = async (
    tournamentId: string,
    action: Record<string, unknown>
  ) => {
    const activeUser = auth.currentUser;
    if (!activeUser || !isVerifiedAdminUid(activeUser.uid)) {
      throw new Error('Verified admin access is required.');
    }
    const idToken = await activeUser.getIdToken();
    const response = await fetch(`/api/knockout/${encodeURIComponent(tournamentId)}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${idToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(action),
    });
    const result: unknown = await response.json();
    if (!response.ok) {
      const message =
        typeof result === 'object' &&
        result !== null &&
        'error' in result &&
        typeof result.error === 'string'
          ? result.error
          : 'The knockout action could not be completed.';
      throw new Error(message);
    }
    await Promise.all([refreshKnockoutBrackets(), refreshAdminKnockoutBrackets()]);
  };

  const loadKnockoutScreenshot = async (
    tournamentId: string,
    matchId: string,
    submissionId: string
  ): Promise<Blob> => {
    const activeUser = auth.currentUser;
    if (!activeUser || !isVerifiedAdminUid(activeUser.uid)) {
      throw new Error('Verified admin access is required.');
    }
    const idToken = await activeUser.getIdToken();
    const queryParams = new URLSearchParams({ matchId, submissionId });
    const response = await fetch(
      `/api/knockout/${encodeURIComponent(tournamentId)}/screenshot?${queryParams}`,
      { headers: { Authorization: `Bearer ${idToken}` }, cache: 'no-store' }
    );
    if (!response.ok) {
      const result = (await response.json()) as { error?: string };
      throw new Error(result.error ?? 'Could not load the private screenshot.');
    }
    return response.blob();
  };

  useEffect(() => {
    void refreshKnockoutBrackets();
    const intervalId = window.setInterval(() => void refreshKnockoutBrackets(), 15_000);
    return () => window.clearInterval(intervalId);
  }, []);

  useEffect(() => {
    if (!adminOpen || !firebaseUid || !isVerifiedAdminUid(firebaseUid)) return;
    void refreshAdminKnockoutBrackets().catch((error: unknown) => {
      setKnockoutNotice(
        error instanceof Error ? error.message : 'Could not load admin match results.'
      );
    });
  }, [adminOpen, firebaseUid]);

  useEffect(() => {
    const findControl = (target: EventTarget | null) => {
      if (!(target instanceof Element)) return null;
      return target.closest(
        'button:not(:disabled), a[href], [role="button"], input[type="submit"]'
      );
    };

    const isSoundControl = (control: Element | null) =>
      control !== null &&
      control.getAttribute('aria-disabled') !== 'true' &&
      !control.closest('.nexus-assistant');

    const unlockForInteraction = (event: MouseEvent) => {
      const control = findControl(event.target);
      if (isSoundControl(control)) soundFx.unlock();
    };

    const playInteractionSound = (event: MouseEvent) => {
      const control = findControl(event.target);
      if (!isSoundControl(control) || !control) return;

      const soundType =
        control.getAttribute('data-soundfx') ??
        control.closest('[data-soundfx]')?.getAttribute('data-soundfx');
      if (soundType === 'off') return;
      if (soundType === 'menu') {
        soundFx.menu();
      } else if (soundType === 'tournament') {
        soundFx.tournament();
      } else {
        soundFx.click();
      }
    };

    document.addEventListener('click', unlockForInteraction, true);
    document.addEventListener('click', playInteractionSound);
    return () => {
      document.removeEventListener('click', unlockForInteraction, true);
      document.removeEventListener('click', playInteractionSound);
    };
  }, []);

  const openAuthModal = (reason?: string) => {
    setAuthReason(reason);
    setAuthModalOpen(true);
  };

  // Public live Firebase Realtime Database listener for upcoming tournaments
  useEffect(() => {
    const tournamentsRef = ref(database, 'tournaments');

    const unsubscribe = onValue(
      tournamentsRef,
      (snapshot) => {
        setTournamentsNotice(null);
        const val = snapshot.val() as Record<string, TournamentMatch> | null;
        if (!val || Object.keys(val).length === 0) {
          setCloudTournaments([]);
          setHasCloudTournaments(false);
          return;
        }

        const list = Object.values(val).sort(
          (a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0)
        );
        setCloudTournaments(list);
        setHasCloudTournaments(true);
      },
      (err) => {
        const info = buildDatabaseErrorInfo(
          err,
          OperationType.LIST,
          'tournaments'
        );
        console.warn('Tournaments sync paused:', info.error);
        setCloudTournaments([]);
        setHasCloudTournaments(false);
        setTournamentsNotice(
          'Realtime Database read on /tournaments is blocked by your current rules. Publish the updated database.rules.json to sync live tournaments.'
        );
      }
    );

    return () => unsubscribe();
  }, []);

  const displayedTournaments = useMemo(() => {
    return hasCloudTournaments ? cloudTournaments : UPCOMING_MATCHES;
  }, [hasCloudTournaments, cloudTournaments]);

  // Sync Firebase Email/Password Authentication session
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      const sequence = ++authStateSequence.current;
      if (!fbUser) {
        setFirebaseUid(null);
        setCurrentUser(null);
        setRegistrations([]);
        setCloudNotice(null);
        return;
      }

      setFirebaseUid(fbUser.uid);
      const verifiedAdmin = isVerifiedAdminUid(fbUser.uid);
      const emailVal = fbUser.email || '';
      const rawHandle =
        fbUser.displayName || emailVal.split('@')[0] || 'Player';
      const baseHandle = rawHandle.trim().length >= 2 ? rawHandle.trim() : 'Player';

      let profile: UserAccount = {
        id: fbUser.uid,
        name: fbUser.displayName || baseHandle,
        email: emailVal,
        playerHandle: baseHandle,
        preferredGame: 'Free Fire',
        role: verifiedAdmin ? 'admin' : 'player',
      };

      try {
        const snap = await get(ref(database, `users/${fbUser.uid}`));
        if (snap.exists()) {
          const data = snap.val() as Partial<UserAccount>;
          profile = {
            ...profile,
            name: data.name || profile.name,
            playerHandle: data.playerHandle || profile.playerHandle,
            preferredGame: data.preferredGame || profile.preferredGame,
            role: verifiedAdmin ? 'admin' : 'player',
          };
        }
      } catch (err) {
        console.warn(
          'Realtime Database user profile lookup skipped:',
          JSON.stringify(
            buildDatabaseErrorInfo(err, OperationType.GET, `users/${fbUser.uid}`)
          )
        );
      }

      if (
        sequence !== authStateSequence.current ||
        auth.currentUser?.uid !== fbUser.uid
      ) {
        return;
      }

      setCurrentUser(profile);
    });

    return () => unsubscribe();
  }, []);

  // Scoped Firebase Realtime Database registrations listener:
  // - Verified Admin UID reads all registrations under /registrations
  // - Authenticated players query ONLY their own registrations (userId === firebaseUid)
  useEffect(() => {
    if (!firebaseUid) {
      setRegistrations([]);
      setCloudNotice(
        'Sign in with Firebase Email & Password to submit registrations and view your entries.'
      );
      return;
    }

    const isAdmin = isVerifiedAdminUid(firebaseUid);
    const registrationsTarget = isAdmin
      ? ref(database, 'registrations')
      : query(
          ref(database, 'registrations'),
          orderByChild('userId'),
          equalTo(firebaseUid)
        );

    const unsubscribe = onValue(
      registrationsTarget,
      (snapshot) => {
        setCloudNotice(null);
        const val = snapshot.val() as Record<string, RegistrationRecord> | null;
        if (!val) {
          setRegistrations([]);
          return;
        }

        const remoteDocs = Object.values(val)
          .filter((doc) => isAdmin || doc.userId === firebaseUid)
          .sort((a, b) =>
            (b.submittedAt || '').localeCompare(a.submittedAt || '')
          );

        setRegistrations(remoteDocs);
      },
      (err) => {
        const info = buildDatabaseErrorInfo(
          err,
          OperationType.LIST,
          'registrations'
        );
        console.warn('Realtime Database read restricted:', info.error);
        setCloudNotice(
          'Realtime Database access denied by Firebase rules. Publish database.rules.json and verify your Admin UID.'
        );
      }
    );

    return () => unsubscribe();
  }, [firebaseUid]);

  const userRegistrations = useMemo(() => {
    if (!firebaseUid) return [];
    return registrations.filter((item) => item.userId === firebaseUid);
  }, [registrations, firebaseUid]);

  const handleRegisterDivision = (division: string, tournamentId = '') => {
    if (division === 'Free Fire' || division === 'BGMI') {
      setRegistrationGame(division);
      setSelectedTournamentId(tournamentId);
      const regEl = document.getElementById('register');
      if (regEl) {
        regEl.scrollIntoView({ behavior: 'smooth' });
        return;
      }
    }

    setContactDivision(division);
    const contactEl = document.getElementById('contact');
    if (contactEl) {
      contactEl.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleHeroRegisterSquad = (
    event: React.MouseEvent<HTMLAnchorElement>
  ) => {
    event.preventDefault();
    const preferredGame = currentUser?.preferredGame;
    setRegistrationGame(
      preferredGame === 'Free Fire' || preferredGame === 'BGMI'
        ? preferredGame
        : registrationGame
    );
    setSelectedTournamentId('');
    document.getElementById('register')?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleScheduleRegister = (game: TournamentGame, tournamentId: string) => {
    const matched = displayedTournaments.find((m) => m.id === tournamentId);
    if (matched && matched.game === 'Valorant') {
      handleRegisterDivision('Valorant');
      return;
    }
    handleRegisterDivision(game, tournamentId);
  };

  const handleAddRegistration = async (
    entry: RegistrationRecord,
    idempotencyKey: string
  ): Promise<RegistrationRecord> => {
    const activeUser = auth.currentUser;
    if (!activeUser) {
      throw new Error('Firebase Email/Password authentication is required before submitting.');
    }
    if (typeof entry.captainEmail !== 'string' || !entry.captainEmail.trim()) {
      throw new Error('A captain email address is required for squad registration.');
    }

    const listRef = ref(database, 'registrations');
    const newEntryRef = push(listRef);
    const confirmedId = newEntryRef.key;
    if (!confirmedId) {
      throw new Error('Firebase could not generate a registration ID.');
    }
    const confirmedEntry: RegistrationRecord = {
      ...entry,
      captainEmail: entry.captainEmail.trim(),
      id: confirmedId,
      userId: activeUser.uid,
      status: 'pending',
    };

    const idToken = await activeUser.getIdToken();
    const response = await fetch('/api/registrations', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${idToken}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': idempotencyKey,
      },
      body: JSON.stringify({ registration: confirmedEntry }),
    });
    let responseBody: unknown;
    try {
      responseBody = await response.json();
    } catch {
      throw new Error(`Registration service returned an invalid response (${response.status}).`);
    }
    if (!response.ok) {
      const message =
        responseBody &&
        typeof responseBody === 'object' &&
        'error' in responseBody &&
        typeof responseBody.error === 'string'
          ? responseBody.error
          : `Registration service returned ${response.status}.`;
      throw new Error(message);
    }
    if (
      !responseBody ||
      typeof responseBody !== 'object' ||
      !('registrationId' in responseBody) ||
      typeof responseBody.registrationId !== 'string'
    ) {
      throw new Error('Registration service returned an invalid registration ID.');
    }
    confirmedEntry.id = responseBody.registrationId;

    setCloudNotice(null);
    setRegistrations((prev) => [
      confirmedEntry,
      ...prev.filter((item) => item.id !== confirmedId),
    ]);
    return confirmedEntry;
  };

  const handleRegistrationConfirmed = (entry: RegistrationRecord) => {
    setCloudNotice(null);
    setRegistrations((prev) => [
      entry,
      ...prev.filter((item) => item.id !== entry.id),
    ]);
  };

  const handleUpdateRegistrationStatus = async (
    id: string,
    status: RegistrationStatus
  ): Promise<void> => {
    const activeUser = auth.currentUser;
    if (!activeUser || !isVerifiedAdminUid(activeUser.uid)) {
      return;
    }

    try {
      if (status === 'approved') {
        const idToken = await activeUser.getIdToken();
        const response = await fetch('/.netlify/functions/approve-registration', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${idToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ registrationId: id }),
        });
        const result = (await response.json()) as {
          error?: string;
          message?: string;
          registrationApproved?: boolean;
        };
        if (result.registrationApproved) {
          setRegistrations((prev) =>
            prev.map((item) => (item.id === id ? { ...item, status: 'approved' } : item))
          );
        }
        if (!response.ok) {
          setCloudNotice(result.error ?? 'Could not approve this squad.');
          return;
        }
        setCloudNotice(null);
        return;
      }

      await update(ref(database, `registrations/${id}`), { status });
      setRegistrations((prev) =>
        prev.map((item) => (item.id === id ? { ...item, status } : item))
      );
      setCloudNotice(null);
    } catch (err) {
      const info = buildDatabaseErrorInfo(
        err,
        OperationType.UPDATE,
        `registrations/${id}`
      );
      console.warn('Registration status update failed:', info.error);
      setCloudNotice(
        status === 'approved'
          ? 'Squad approval could not be completed. Check the backend approval and email configuration.'
          : info.error.toUpperCase().includes('PERMISSION_DENIED')
          ? 'Realtime Database denied updating registration status. Publish database.rules.json and ensure you are signed in with the verified Admin UID.'
          : 'Could not update registration status. Please try again.'
      );
    }
  };

  const handleDeleteRegistration = async (id: string) => {
    const activeUser = auth.currentUser;
    if (!activeUser || !isVerifiedAdminUid(activeUser.uid)) {
      setCloudNotice('Verified Admin authentication is required to delete registrations.');
      return;
    }

    try {
      await remove(ref(database, `registrations/${id}`));
      setRegistrations((prev) => prev.filter((item) => item.id !== id));
      setCloudNotice(null);
    } catch (err) {
      const info = buildDatabaseErrorInfo(
        err,
        OperationType.DELETE,
        `registrations/${id}`
      );
      console.warn('Realtime Database delete failed:', info.error);
      setCloudNotice(
        info.error.toUpperCase().includes('PERMISSION_DENIED')
          ? 'Realtime Database denied deleting registration. Publish database.rules.json and ensure you are signed in with the verified Admin UID.'
          : 'Could not delete this registration. Please try again.'
      );
    }
  };

  // Verified Admin Tournament CRUD in Firebase Realtime Database
  const handleCreateTournament = async (data: TournamentFormInput) => {
    const activeUser = auth.currentUser;
    if (!activeUser || !isVerifiedAdminUid(activeUser.uid)) {
      throw new Error('Verified Admin authentication required.');
    }

    const listRef = ref(database, 'tournaments');
    const newRef = push(listRef);
    const id = newRef.key ?? `TRN-${Date.now()}`;

    await set(newRef, {
      id,
      title: data.title,
      game: data.game,
      entryFee: data.entryFee,
      prizePool: data.prizePool,
      maxSquads: data.maxSquads,
      registeredSquads: 0,
      date: data.date,
      time: data.time,
      status: data.status,
      mode: data.mode,
      map: data.map,
      createdBy: activeUser.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  };

  const handleUpdateTournament = async (id: string, data: TournamentFormInput) => {
    const activeUser = auth.currentUser;
    if (!activeUser || !isVerifiedAdminUid(activeUser.uid)) {
      throw new Error('Verified Admin authentication required.');
    }

    const existing = displayedTournaments.find((t) => t.id === id);

    if (!hasCloudTournaments) {
      const batch: Record<string, object> = {};
      UPCOMING_MATCHES.forEach((match, idx) => {
        if (match.id === id) {
          batch[id] = {
            id,
            title: data.title,
            game: data.game,
            entryFee: data.entryFee,
            prizePool: data.prizePool,
            maxSquads: data.maxSquads,
            registeredSquads: match.registeredSquads ?? 0,
            date: data.date,
            time: data.time,
            status: data.status,
            mode: data.mode,
            map: data.map,
            createdBy: activeUser.uid,
            createdAt: Date.now() - idx * 1000,
            updatedAt: serverTimestamp(),
          };
        } else {
          batch[match.id] = {
            ...match,
            createdBy: activeUser.uid,
            createdAt: Date.now() - idx * 1000,
            updatedAt: serverTimestamp(),
          };
        }
      });
      await update(ref(database, 'tournaments'), batch);
      return;
    }

    await update(ref(database, `tournaments/${id}`), {
      id,
      title: data.title,
      game: data.game,
      entryFee: data.entryFee,
      prizePool: data.prizePool,
      maxSquads: data.maxSquads,
      registeredSquads: existing?.registeredSquads ?? 0,
      date: data.date,
      time: data.time,
      status: data.status,
      mode: data.mode,
      map: data.map,
      updatedAt: serverTimestamp(),
    });
  };

  const handleDeleteTournament = async (id: string) => {
    const activeUser = auth.currentUser;
    if (!activeUser || !isVerifiedAdminUid(activeUser.uid)) {
      throw new Error('Verified Admin authentication required.');
    }

    if (!hasCloudTournaments) {
      const remaining = UPCOMING_MATCHES.filter((match) => match.id !== id);
      if (remaining.length > 0) {
        const batch: Record<string, object> = {};
        remaining.forEach((match, idx) => {
          batch[match.id] = {
            ...match,
            createdBy: activeUser.uid,
            createdAt: Date.now() - idx * 1000,
            updatedAt: serverTimestamp(),
          };
        });
        await update(ref(database, 'tournaments'), batch);
      }
      return;
    }

    await remove(ref(database, `tournaments/${id}`));
  };

  const handleImportStarterTournaments = async () => {
    const activeUser = auth.currentUser;
    if (!activeUser || !isVerifiedAdminUid(activeUser.uid)) {
      throw new Error('Verified Admin authentication required.');
    }

    const batch: Record<string, object> = {};
    UPCOMING_MATCHES.forEach((match, idx) => {
      batch[match.id] = {
        ...match,
        createdBy: activeUser.uid,
        createdAt: Date.now() - idx * 1000,
        updatedAt: serverTimestamp(),
      };
    });

    await update(ref(database, 'tournaments'), batch);
  };

  const handleAuthenticate = (user: UserAccount) => {
    setCurrentUser(user);
    setAuthReason(undefined);
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
    } catch (error) {
      console.error('Firebase sign-out failed.', error);
      setAuthError('Could not sign out. Your session is still active. Please try again.');
      return;
    }

    setAuthError(null);
    setCurrentUser(null);
    setFirebaseUid(null);
    setRegistrations([]);
    setAdminOpen(false);
  };

  const handleOpenAdmin = () => {
    setAdminOpen(true);
  };

  const isAuthenticated = Boolean(firebaseUid && auth.currentUser?.uid === firebaseUid);

  if (showIntro) {
    return <CinematicIntro onComplete={() => setShowIntro(false)} />;
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#050505] text-white">
      <Navbar
        currentUser={currentUser}
        onOpenAuth={() => openAuthModal()}
        onOpenAdmin={handleOpenAdmin}
        onLogout={handleLogout}
      />
      {authError && (
        <div
          className="border-b border-rose-500/30 bg-rose-950/50 px-4 py-3 text-center text-sm text-rose-200"
          role="alert"
        >
          {authError}
        </div>
      )}

      <main className="flex-1">
        <HeroSection onRegisterSquad={handleHeroRegisterSquad} />
        <FeaturedGames onSelectGame={setSelectedGame} />
        <PlayGamesSection playerHandle={currentUser?.playerHandle} />
        <BattleRoyaleSpotlights
          onRegisterDivision={(division) => handleRegisterDivision(division)}
        />
        <TournamentSchedule
          matches={displayedTournaments}
          registrations={registrations}
          onRegisterMatch={handleScheduleRegister}
          onViewDetails={(match, filledSlots) =>
            setSelectedTournamentDetail({ match, filledSlots })
          }
        />
        <KnockoutBracketSection
          tournaments={displayedTournaments}
          brackets={knockoutBrackets}
          registrations={userRegistrations}
          currentUser={currentUser}
          notice={knockoutNotice}
          onRefresh={refreshKnockoutBrackets}
        />
        <TournamentRegistration
          activeGame={registrationGame}
          onChangeGame={setRegistrationGame}
          selectedTournamentId={selectedTournamentId}
          matches={displayedTournaments}
          currentUser={currentUser}
          isAuthenticated={isAuthenticated}
          userRegistrations={userRegistrations}
          onOpenAuth={() =>
            openAuthModal(
              'Sign in with Firebase Email & Password to submit your squad registration.'
            )
          }
          onSubmitRegistration={handleAddRegistration}
          onOpenAdmin={handleOpenAdmin}
        />
        <DeferredHolographicExosuitSection />
        <NewsSection />
        <LeaderboardSection />
        <ContactSection
          selectedDivision={contactDivision}
          isAuthenticated={isAuthenticated}
          onOpenAuth={() =>
            openAuthModal(
              'Sign in with Firebase Email & Password to attach your UID and send a registration.'
            )
          }
          onRegistrationConfirmed={handleRegistrationConfirmed}
        />
      </main>

      <Footer
        onOpenAdmin={handleOpenAdmin}
        onOpenAuth={() => openAuthModal()}
      />

      <GameDetailModal
        game={selectedGame}
        onClose={() => setSelectedGame(null)}
        onRegisterSquad={(division) => handleRegisterDivision(division)}
      />

      <TournamentDetailModal
        tournament={selectedTournamentDetail?.match ?? null}
        filledSlots={selectedTournamentDetail?.filledSlots ?? 0}
        onClose={() => setSelectedTournamentDetail(null)}
        onRegisterSquad={(game, tournamentId) =>
          handleScheduleRegister(game, tournamentId)
        }
      />

      <AuthModal
        isOpen={authModalOpen}
        authReason={authReason}
        onClose={() => {
          setAuthModalOpen(false);
          setAuthReason(undefined);
        }}
        onAuthenticate={handleAuthenticate}
      />

      <AdminDashboard
        isOpen={adminOpen}
        onClose={() => setAdminOpen(false)}
        currentUser={currentUser}
        firebaseUid={firebaseUid}
        onOpenAuth={() => openAuthModal()}
        registrations={registrations}
        onUpdateStatus={handleUpdateRegistrationStatus}
        onDeleteRegistration={handleDeleteRegistration}
        cloudNotice={cloudNotice}
        tournaments={displayedTournaments}
        hasCloudTournaments={hasCloudTournaments}
        tournamentsNotice={tournamentsNotice}
        onCreateTournament={handleCreateTournament}
        onUpdateTournament={handleUpdateTournament}
        onDeleteTournament={handleDeleteTournament}
        onImportStarterTournaments={handleImportStarterTournaments}
        knockoutBrackets={adminKnockoutBrackets}
        onKnockoutAction={handleKnockoutAdminAction}
        onLoadKnockoutScreenshot={loadKnockoutScreenshot}
      />

      <VoiceAssistant />
    </div>
  );
}
