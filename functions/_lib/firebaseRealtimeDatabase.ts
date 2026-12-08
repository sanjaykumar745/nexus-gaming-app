import type { TournamentRegistration } from '../../src/data/nexusData';

export class FirebaseRealtimeDatabaseError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
    this.name = 'FirebaseRealtimeDatabaseError';
  }
}

export function validateFirebaseDatabaseUrl(
  databaseUrl: string,
  projectId: string
): string {
  if (!/^[a-z0-9][a-z0-9-]{4,61}[a-z0-9]$/.test(projectId)) {
    throw new FirebaseRealtimeDatabaseError(
      'Firebase project ID is invalid.',
      503
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(databaseUrl);
  } catch {
    throw new FirebaseRealtimeDatabaseError(
      'Firebase Realtime Database URL is invalid.',
      503
    );
  }
  const rawAuthority = databaseUrl.match(/^https:\/\/([^/?#]+)/i)?.[1] ?? '';

  if (
    parsed.protocol !== 'https:' ||
    parsed.username !== '' ||
    parsed.password !== '' ||
    parsed.port !== '' ||
    rawAuthority.includes(':') ||
    parsed.search !== '' ||
    parsed.hash !== '' ||
    parsed.pathname !== '/'
  ) {
    throw new FirebaseRealtimeDatabaseError(
      'Firebase Realtime Database URL is not allowed.',
      503
    );
  }

  const hostname = parsed.hostname.toLowerCase();
  const regionMatch = hostname.match(
    new RegExp(
      `^${escapeRegExp(projectId)}-default-rtdb\\.([a-z0-9-]+)\\.firebasedatabase\\.app$`
    )
  );
  const legitimateRegions = new Set([
    'us-central1',
    'us-east1',
    'us-west1',
    'europe-west1',
    'europe-west4',
    'europe-west6',
    'asia-east1',
    'asia-southeast1',
    'australia-southeast1',
    'northamerica-northeast1',
    'southamerica-east1',
  ]);
  const allowed =
    hostname === `${projectId.toLowerCase()}.firebaseio.com` ||
    (regionMatch !== null && legitimateRegions.has(regionMatch[1]));

  if (!allowed) {
    throw new FirebaseRealtimeDatabaseError(
      'Firebase Realtime Database URL does not match the configured project.',
      503
    );
  }

  return parsed.toString().replace(/\/$/, '');
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function registrationUrl(databaseUrl: string, registrationId: string): string {
  return `${databaseUrl.replace(/\/+$/, '')}/registrations/${encodeURIComponent(
    registrationId
  )}.json`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function stableFields(value: Record<string, unknown>): string {
  return JSON.stringify({
    userId: value.userId,
    game: value.game,
    tournamentId: value.tournamentId,
    tournamentName: value.tournamentName,
    captainName: value.captainName,
    captainUid: value.captainUid,
    captainEmail: value.captainEmail,
    squadName: value.squadName,
    squadTag: value.squadTag,
    members: value.members,
    status: value.status,
    playerName: value.playerName,
    email: value.email,
    gameDivision: value.gameDivision,
    rosterDetails: value.rosterDetails,
  });
}

function registrationCanonicalValue(registration: TournamentRegistration): string {
  return stableFields({
    userId: registration.userId,
    game: registration.game,
    tournamentId: registration.tournamentId,
    tournamentName: registration.tournamentName,
    captainName: registration.captainName,
    captainUid: registration.captainUid,
    captainEmail: registration.captainEmail,
    squadName: registration.squadName,
    squadTag: registration.squadTag,
    members: registration.members,
    status: registration.status,
    playerName: registration.playerName,
    email: registration.email,
    gameDivision: registration.gameDivision,
    rosterDetails: registration.rosterDetails,
  });
}

export async function registrationFingerprint(
  registration: TournamentRegistration
): Promise<string> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(registrationCanonicalValue(registration))
  );
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0')
  ).join('');
}

function matchesRegistration(
  value: unknown,
  registration: TournamentRegistration
): boolean {
  return (
    isRecord(value) &&
    stableFields(value) === registrationCanonicalValue(registration)
  );
}

async function readRegistration(
  url: string,
  idToken: string,
  fetcher: typeof fetch
): Promise<unknown> {
  const response = await fetcher(url, {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (!response.ok) {
    throw new FirebaseRealtimeDatabaseError(
      `Firebase Realtime Database read failed (${response.status}).`,
      response.status
    );
  }
  return response.json();
}

export async function ensureRegistrationExists(
  databaseUrl: string,
  idToken: string,
  registration: TournamentRegistration,
  fetcher: typeof fetch = fetch
): Promise<void> {
  const url = registrationUrl(databaseUrl, registration.id);
  let writeFailure: FirebaseRealtimeDatabaseError;
  try {
    const response = await fetcher(url, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${idToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        ...registration,
        createdAt: { '.sv': 'timestamp' },
      }),
    });
    if (response.ok) return;
    writeFailure = new FirebaseRealtimeDatabaseError(
      response.status === 401 || response.status === 403
        ? 'PERMISSION_DENIED: Firebase Realtime Database denied write permission.'
        : `Firebase Realtime Database write failed (${response.status}).`,
      response.status
    );
  } catch {
    writeFailure = new FirebaseRealtimeDatabaseError(
      'Firebase Realtime Database write could not be confirmed.',
      502
    );
  }

  let existing: unknown;
  try {
    existing = await readRegistration(url, idToken, fetcher);
  } catch {
    throw writeFailure;
  }
  if (existing !== null) {
    if (matchesRegistration(existing, registration)) return;
    throw new FirebaseRealtimeDatabaseError(
      'A different registration already exists at this ID.',
      409
    );
  }
  throw writeFailure;
}
