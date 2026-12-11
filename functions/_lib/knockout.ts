import { importPKCS8, SignJWT } from 'jose';
import {
  FirebaseTokenVerificationUnavailableError,
  InvalidFirebaseTokenError,
  verifyFirebaseIdToken,
} from './firebaseAuth';
import type {
  KnockoutBracket,
  KnockoutMatch,
  PublicKnockoutBracket,
  KnockoutSquad,
  KnockoutSubmission,
  KnockoutRegistration,
} from '../../src/data/knockout';

const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_SCOPE =
  'https://www.googleapis.com/auth/firebase.database https://www.googleapis.com/auth/devstorage.read_write';
const MAX_SQUADS = 256;
const MAX_SCREENSHOT_BYTES = 8 * 1024 * 1024;
const MAX_ACTION_BODY_BYTES = 32 * 1024;
const MAX_TRANSACTION_ATTEMPTS = 5;

export interface KnockoutEnvironment {
  FIREBASE_PROJECT_ID?: string;
  FIREBASE_DATABASE_URL?: string;
  FIREBASE_ADMIN_UID?: string;
  FIREBASE_STORAGE_BUCKET?: string;
  FIREBASE_SERVICE_ACCOUNT_JSON?: string;
}

export interface KnockoutDependencies {
  verifyToken?: typeof verifyFirebaseIdToken;
  fetcher?: typeof fetch;
  getServiceToken?: (environment: KnockoutEnvironment) => Promise<string>;
  now?: () => number;
  random?: () => number;
}

interface ServiceAccount {
  client_email: string;
  private_key: string;
  project_id: string;
}

interface DbRead {
  value: unknown;
  etag: string;
}

interface Change<T> {
  changed: boolean;
  response: T;
}

interface AuthenticatedRequest {
  identity: { uid: string };
  token: string;
}

class KnockoutHttpError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
    this.name = 'KnockoutHttpError';
  }
}

let cachedAccessToken: { token: string; expiresAt: number; serviceAccount: string } | null =
  null;

function jsonResponse(body: unknown, status = 200): Response {
  return Response.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
}

function bearerToken(request: Request): string | null {
  const match = request.headers.get('authorization')?.match(/^Bearer\s+(\S+)$/i);
  return match?.[1] ?? null;
}

function validDatabasePathSegment(value: string): boolean {
  return /^[A-Za-z0-9_-]{1,120}$/.test(value);
}

function readServiceAccount(environment: KnockoutEnvironment): ServiceAccount {
  if (
    !environment.FIREBASE_PROJECT_ID ||
    !environment.FIREBASE_DATABASE_URL ||
    !environment.FIREBASE_ADMIN_UID ||
    !environment.FIREBASE_STORAGE_BUCKET ||
    !environment.FIREBASE_SERVICE_ACCOUNT_JSON
  ) {
    throw new KnockoutHttpError('Knockout tournament service is not configured.', 503);
  }

  let value: unknown;
  try {
    value = JSON.parse(environment.FIREBASE_SERVICE_ACCOUNT_JSON);
  } catch {
    throw new KnockoutHttpError('Knockout service credentials are invalid.', 503);
  }

  if (
    typeof value !== 'object' ||
    value === null ||
    !('client_email' in value) ||
    typeof value.client_email !== 'string' ||
    !('private_key' in value) ||
    typeof value.private_key !== 'string' ||
    !('project_id' in value) ||
    value.project_id !== environment.FIREBASE_PROJECT_ID
  ) {
    throw new KnockoutHttpError('Knockout service credentials are invalid.', 503);
  }

  return value as ServiceAccount;
}

async function serviceAccessToken(
  environment: KnockoutEnvironment,
  fetcher: typeof fetch
): Promise<string> {
  const account = readServiceAccount(environment);
  const now = Date.now();
  if (
    cachedAccessToken &&
    cachedAccessToken.expiresAt > now + 60_000 &&
    cachedAccessToken.serviceAccount === account.client_email
  ) {
    return cachedAccessToken.token;
  }

  let key;
  try {
    key = await importPKCS8(account.private_key.replace(/\\n/g, '\n'), 'RS256');
  } catch {
    throw new KnockoutHttpError('Knockout service credentials are invalid.', 503);
  }

  const assertion = await new SignJWT({ scope: GOOGLE_SCOPE })
    .setProtectedHeader({ alg: 'RS256', typ: 'JWT' })
    .setIssuer(account.client_email)
    .setSubject(account.client_email)
    .setAudience(GOOGLE_TOKEN_URL)
    .setIssuedAt(Math.floor(now / 1000))
    .setExpirationTime(Math.floor(now / 1000) + 3600)
    .sign(key);

  let response: Response;
  try {
    response = await fetcher(GOOGLE_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion,
      }),
    });
  } catch {
    throw new KnockoutHttpError('Knockout storage service is unavailable.', 503);
  }

  if (!response.ok) {
    throw new KnockoutHttpError('Knockout storage service is unavailable.', 503);
  }

  const payload: unknown = await response.json();
  if (
    typeof payload !== 'object' ||
    payload === null ||
    !('access_token' in payload) ||
    typeof payload.access_token !== 'string' ||
    !('expires_in' in payload) ||
    typeof payload.expires_in !== 'number'
  ) {
    throw new KnockoutHttpError('Knockout storage service returned an invalid response.', 503);
  }

  cachedAccessToken = {
    token: payload.access_token,
    expiresAt: now + payload.expires_in * 1000,
    serviceAccount: account.client_email,
  };
  return payload.access_token;
}

function getServiceToken(
  environment: KnockoutEnvironment,
  dependencies: KnockoutDependencies
): Promise<string> {
  return dependencies.getServiceToken
    ? dependencies.getServiceToken(environment)
    : serviceAccessToken(environment, dependencies.fetcher ?? fetch);
}

async function authenticate(
  request: Request,
  environment: KnockoutEnvironment,
  dependencies: KnockoutDependencies
): Promise<AuthenticatedRequest> {
  if (!environment.FIREBASE_PROJECT_ID || !environment.FIREBASE_ADMIN_UID) {
    throw new KnockoutHttpError('Knockout tournament service is not configured.', 503);
  }
  const token = bearerToken(request);
  if (!token) throw new KnockoutHttpError('Firebase sign-in is required.', 401);

  try {
    const verifyToken = dependencies.verifyToken ?? verifyFirebaseIdToken;
    return {
      identity: await verifyToken(token, environment.FIREBASE_PROJECT_ID),
      token,
    };
  } catch (error) {
    if (error instanceof InvalidFirebaseTokenError) {
      throw new KnockoutHttpError(error.message, 401);
    }
    if (error instanceof FirebaseTokenVerificationUnavailableError) {
      throw new KnockoutHttpError(error.message, 503);
    }
    throw error;
  }
}

function requireAdmin(
  identity: AuthenticatedRequest['identity'],
  environment: KnockoutEnvironment
) {
  if (!environment.FIREBASE_ADMIN_UID || identity.uid !== environment.FIREBASE_ADMIN_UID) {
    throw new KnockoutHttpError('Verified admin access is required.', 403);
  }
}

function getDatabaseUrl(environment: KnockoutEnvironment, path: string): URL {
  if (!environment.FIREBASE_DATABASE_URL) {
    throw new KnockoutHttpError('Knockout database is not configured.', 503);
  }
  let base: URL;
  try {
    base = new URL(environment.FIREBASE_DATABASE_URL);
  } catch {
    throw new KnockoutHttpError('Knockout database is not configured.', 503);
  }
  if (
    base.protocol !== 'https:' ||
    !base.hostname.endsWith('firebasedatabase.app') &&
      !base.hostname.endsWith('firebaseio.com')
  ) {
    throw new KnockoutHttpError('Knockout database URL is invalid.', 503);
  }
  base.pathname = `${base.pathname.replace(/\/+$/, '')}/${path
    .split('/')
    .map(encodeURIComponent)
    .join('/')}.json`;
  return base;
}

async function readDatabase(
  environment: KnockoutEnvironment,
  accessToken: string,
  path: string,
  withEtag = false,
  fetcher: typeof fetch = fetch
): Promise<DbRead> {
  const response = await fetcher(getDatabaseUrl(environment, path), {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(withEtag ? { 'X-Firebase-ETag': 'true' } : {}),
    },
  });
  if (!response.ok) {
    throw new KnockoutHttpError(`Knockout database read failed (${response.status}).`, 502);
  }
  let value: unknown;
  try {
    value = await response.json();
  } catch {
    throw new KnockoutHttpError('Knockout database returned invalid data.', 502);
  }
  return { value, etag: response.headers.get('ETag') ?? 'null_etag' };
}

async function writeDatabase(
  environment: KnockoutEnvironment,
  accessToken: string,
  path: string,
  value: unknown,
  etag: string,
  fetcher: typeof fetch = fetch
): Promise<boolean> {
  const response = await fetcher(getDatabaseUrl(environment, path), {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      'If-Match': etag,
    },
    body: JSON.stringify(value),
  });
  if (response.status === 412) return false;
  if (!response.ok) {
    throw new KnockoutHttpError(`Knockout database write failed (${response.status}).`, 502);
  }
  return true;
}

async function transact<T>(
  environment: KnockoutEnvironment,
  accessToken: string,
  tournamentId: string,
  mutate: (bracket: KnockoutBracket | null) => Change<T>,
  fetcher: typeof fetch = fetch
): Promise<T> {
  const path = `knockoutTournaments/${tournamentId}`;
  for (let attempt = 0; attempt < MAX_TRANSACTION_ATTEMPTS; attempt += 1) {
    const current = await readDatabase(environment, accessToken, path, true, fetcher);
    const bracket = isBracket(current.value) ? current.value : null;
    const change = mutate(bracket);
    if (!change.changed) return change.response;
    if (await writeDatabase(environment, accessToken, path, bracket, current.etag, fetcher)) {
      return change.response;
    }
  }
  throw new KnockoutHttpError('Tournament state changed concurrently. Please retry.', 409);
}

function isBracket(value: unknown): value is KnockoutBracket {
  return (
    typeof value === 'object' &&
    value !== null &&
    'tournamentId' in value &&
    'matches' in value &&
    Array.isArray(value.matches) &&
    'rounds' in value &&
    Array.isArray(value.rounds)
  );
}

function roundName(slotCount: number): string {
  if (slotCount === 2) return 'Final';
  if (slotCount === 4) return 'Semifinals';
  if (slotCount === 8) return 'Quarterfinals';
  return `Round of ${slotCount}`;
}

function shuffle<T>(values: T[], random: () => number): T[] {
  const result = [...values];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}

function secureRandom(): number {
  const value = new Uint32Array(1);
  crypto.getRandomValues(value);
  return value[0] / 0x1_0000_0000;
}

function makeSquad(registration: KnockoutRegistration): KnockoutSquad {
  return {
    registrationId: registration.id,
    squadName: registration.squadName,
    squadTag: registration.squadTag,
  };
}

function advanceWinner(bracket: KnockoutBracket, match: KnockoutMatch, winner: KnockoutSquad, now: number) {
  match.winner = winner;
  match.status = 'completed';
  if (!match.nextMatchId || !match.nextSlot) {
    bracket.champion = winner;
    bracket.status = 'complete';
    bracket.completedAt = now;
    return;
  }

  const nextMatch = bracket.matches.find(({ id }) => id === match.nextMatchId);
  if (!nextMatch) throw new KnockoutHttpError('Next-round match is missing.', 409);
  const existing = nextMatch[match.nextSlot];
  if (existing && existing.registrationId !== winner.registrationId) {
    throw new KnockoutHttpError('Winner advancement conflicts with the bracket.', 409);
  }
  nextMatch[match.nextSlot] = winner;
  nextMatch.status =
    nextMatch.participantA && nextMatch.participantB ? 'awaiting_result' : 'upcoming';
}

export function buildKnockoutBracket(
  tournamentId: string,
  tournamentName: string,
  registrations: KnockoutRegistration[],
  now = Date.now(),
  random = secureRandom
): KnockoutBracket {
  if (!validDatabasePathSegment(tournamentId)) {
    throw new KnockoutHttpError('Tournament ID is invalid.', 400);
  }
  const approved = registrations.filter(
    (registration) =>
      registration.status === 'approved' &&
      registration.tournamentId === tournamentId &&
      registration.id &&
      registration.userId &&
      registration.squadName
  );
  if (approved.length < 2) {
    throw new KnockoutHttpError('At least two approved squads are required.', 400);
  }
  if (approved.length > MAX_SQUADS) {
    throw new KnockoutHttpError(`A bracket supports at most ${MAX_SQUADS} squads.`, 400);
  }
  const registrationIds = new Set<string>();
  const captainUids = new Set<string>();
  const squadNames = new Set<string>();
  for (const registration of approved) {
    const squadName = registration.squadName.trim().toLocaleLowerCase();
    if (
      registrationIds.has(registration.id) ||
      captainUids.has(registration.userId) ||
      squadNames.has(squadName)
    ) {
      throw new KnockoutHttpError('Duplicate approved squad registrations were found.', 409);
    }
    registrationIds.add(registration.id);
    captainUids.add(registration.userId);
    squadNames.add(squadName);
  }

  const bracketSize = 2 ** Math.ceil(Math.log2(approved.length));
  const roundsCount = Math.log2(bracketSize);
  const shuffled = shuffle(approved, random);
  const byeCount = bracketSize - shuffled.length;
  const slots: Array<KnockoutSquad | null> = [];
  for (let index = 0; index < byeCount; index += 1) {
    slots.push(makeSquad(shuffled[index]), null);
  }
  slots.push(...shuffled.slice(byeCount).map(makeSquad));
  const rounds: KnockoutBracket['rounds'] = [];
  const matches: KnockoutMatch[] = [];

  for (let round = 1; round <= roundsCount; round += 1) {
    const slotCount = bracketSize / 2 ** (round - 1);
    const matchCount = slotCount / 2;
    const roundMatches: string[] = [];
    for (let position = 0; position < matchCount; position += 1) {
      const id = `r${round}-m${position + 1}`;
      const participantA =
        round === 1 ? slots[position * 2] : null;
      const participantB =
        round === 1 ? slots[position * 2 + 1] : null;
      const nextMatchId = round < roundsCount ? `r${round + 1}-m${Math.floor(position / 2) + 1}` : null;
      const nextSlot =
        nextMatchId === null
          ? null
          : position % 2 === 0
          ? 'participantA'
          : 'participantB';
      const match: KnockoutMatch = {
        id,
        round,
        roundName: roundName(slotCount),
        position: position + 1,
        participantA,
        participantB,
        status:
          round === 1
            ? participantA && participantB
              ? 'awaiting_result'
              : participantA || participantB
              ? 'bye'
              : 'upcoming'
            : 'upcoming',
        winner: null,
        nextMatchId,
        nextSlot,
        currentSubmissionId: null,
        submissions: [],
      };
      matches.push(match);
      roundMatches.push(id);
    }
    rounds.push({ number: round, name: roundName(slotCount), matchIds: roundMatches });
  }

  const bracket: KnockoutBracket = {
    tournamentId,
    tournamentName,
    status: 'draft',
    createdAt: now,
    rounds,
    matches,
    champion: null,
  };
  for (const match of matches.filter((candidate) => candidate.status === 'bye')) {
    const winner = match.participantA ?? match.participantB;
    if (winner) {
      advanceWinner(bracket, match, winner, now);
      match.status = 'bye';
    }
  }
  return bracket;
}

function safePublicBracket(bracket: KnockoutBracket): PublicKnockoutBracket {
  return {
    ...bracket,
    matches: bracket.matches.map(({ submissions: _submissions, ...match }) => match),
  };
}

function validateDecisionBody(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new KnockoutHttpError('A valid action body is required.', 400);
  }
  return value as Record<string, unknown>;
}

async function readActionBody(request: Request): Promise<Record<string, unknown>> {
  const contentLength = Number(request.headers.get('content-length') ?? 0);
  if (contentLength > MAX_ACTION_BODY_BYTES) {
    throw new KnockoutHttpError('Action request is too large.', 413);
  }
  const text = await request.text();
  if (new TextEncoder().encode(text).byteLength > MAX_ACTION_BODY_BYTES) {
    throw new KnockoutHttpError('Action request is too large.', 413);
  }
  try {
    return validateDecisionBody(JSON.parse(text));
  } catch (error) {
    if (error instanceof KnockoutHttpError) throw error;
    throw new KnockoutHttpError('Request body must be valid JSON.', 400);
  }
}

async function getPublicBrackets(
  environment: KnockoutEnvironment,
  accessToken: string,
  fetcher: typeof fetch
) {
  const { value } = await readDatabase(environment, accessToken, 'knockoutTournaments', false, fetcher);
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return [];
  return Object.values(value)
    .filter(isBracket)
    .filter((bracket) => bracket.status !== 'draft')
    .map(safePublicBracket);
}

async function uploadPrivateScreenshot(
  environment: KnockoutEnvironment,
  accessToken: string,
  objectName: string,
  bytes: Uint8Array,
  contentType: string,
  fetcher: typeof fetch
) {
  const bucket = environment.FIREBASE_STORAGE_BUCKET;
  if (!bucket) throw new KnockoutHttpError('Knockout storage is not configured.', 503);
  const url = new URL(`https://storage.googleapis.com/upload/storage/v1/b/${encodeURIComponent(bucket)}/o`);
  url.searchParams.set('uploadType', 'media');
  url.searchParams.set('name', objectName);
  url.searchParams.set('ifGenerationMatch', '0');
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  const response = await fetcher(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': contentType,
      'Cache-Control': 'private, no-store',
    },
    body: buffer,
  });
  if (!response.ok) {
    throw new KnockoutHttpError(`Screenshot storage failed (${response.status}).`, 502);
  }
}

async function deletePrivateScreenshot(
  environment: KnockoutEnvironment,
  accessToken: string,
  objectName: string,
  fetcher: typeof fetch
) {
  const bucket = environment.FIREBASE_STORAGE_BUCKET;
  if (!bucket) return;
  const url = `https://storage.googleapis.com/storage/v1/b/${encodeURIComponent(bucket)}/o/${encodeURIComponent(objectName)}`;
  const response = await fetcher(url, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok && response.status !== 404) {
    console.error('Could not remove an unclaimed knockout screenshot.', response.status);
  }
}

async function boundedBody(request: Request): Promise<Uint8Array> {
  const contentLength = Number(request.headers.get('content-length') ?? 0);
  if (contentLength > MAX_SCREENSHOT_BYTES) {
    throw new KnockoutHttpError('Screenshot must be 8 MB or smaller.', 413);
  }
  if (!request.body) throw new KnockoutHttpError('A screenshot is required.', 400);

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_SCREENSHOT_BYTES) {
      await reader.cancel();
      throw new KnockoutHttpError('Screenshot must be 8 MB or smaller.', 413);
    }
    chunks.push(value);
  }
  if (total === 0) throw new KnockoutHttpError('A screenshot is required.', 400);
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

function imageType(bytes: Uint8Array, contentType: string): { contentType: string; extension: string } {
  const png =
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a;
  const jpeg = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const webp =
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' &&
    String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP';
  if (png && contentType === 'image/png') return { contentType, extension: 'png' };
  if (jpeg && contentType === 'image/jpeg') return { contentType, extension: 'jpg' };
  if (webp && contentType === 'image/webp') return { contentType, extension: 'webp' };
  throw new KnockoutHttpError('Upload a valid PNG, JPEG, or WebP screenshot.', 400);
}

function findMatch(bracket: KnockoutBracket | null, matchId: unknown): KnockoutMatch {
  if (!bracket) throw new KnockoutHttpError('Tournament bracket was not found.', 404);
  if (typeof matchId !== 'string' || !/^[a-z0-9-]{1,32}$/i.test(matchId)) {
    throw new KnockoutHttpError('Match ID is invalid.', 400);
  }
  const match = bracket.matches.find((candidate) => candidate.id === matchId);
  if (!match) throw new KnockoutHttpError('Match was not found.', 404);
  return match;
}

async function submitResult(
  request: Request,
  environment: KnockoutEnvironment,
  tournamentId: string,
  identity: AuthenticatedRequest['identity'],
  accessToken: string,
  dependencies: KnockoutDependencies
) {
  const matchId = request.headers.get('x-match-id');
  const registrationId = request.headers.get('x-registration-id');
  const submissionId = request.headers.get('x-submission-id');
  if (
    typeof submissionId !== 'string' ||
    !/^[A-Za-z0-9_-]{16,80}$/.test(submissionId)
  ) {
    throw new KnockoutHttpError('A valid submission ID is required.', 400);
  }
  const contentType = request.headers.get('content-type')?.toLowerCase() ?? '';
  const bytes = await boundedBody(request);
  const image = imageType(bytes, contentType);
  const objectName = `tournament-results/${tournamentId}/${matchId}/${submissionId}.${image.extension}`;
  const current = await readDatabase(
    environment,
    accessToken,
    `knockoutTournaments/${tournamentId}`,
    false,
    dependencies.fetcher
  );
  const before = isBracket(current.value) ? current.value : null;
  const existingMatch = findMatch(before, matchId);
  const previous = existingMatch.submissions.find(({ id }) => id === submissionId);
  if (previous) {
    if (previous.submittedByUid !== identity.uid) {
      throw new KnockoutHttpError('Submission ID is already in use.', 409);
    }
    return { submissionId, status: previous.status };
  }
  if (before?.status !== 'confirmed') {
    throw new KnockoutHttpError('This tournament bracket is not accepting results.', 409);
  }
  if (!['awaiting_result', 'tie'].includes(existingMatch.status)) {
    throw new KnockoutHttpError('This match is not accepting a result submission.', 409);
  }
  if (typeof registrationId !== 'string') {
    throw new KnockoutHttpError('A participating registration is required.', 400);
  }
  const participant = [existingMatch.participantA, existingMatch.participantB].find(
    (squad) => squad?.registrationId === registrationId
  );
  if (!participant) {
    throw new KnockoutHttpError('Your squad is not participating in this match.', 403);
  }

  const registrationResult = await readDatabase(
    environment,
    accessToken,
    `registrations/${registrationId}`,
    false,
    dependencies.fetcher
  );
  const registration = registrationResult.value as KnockoutRegistration | null;
  if (
    !registration ||
    registration.userId !== identity.uid ||
    registration.status !== 'approved' ||
    registration.tournamentId !== tournamentId
  ) {
    throw new KnockoutHttpError('Only the approved squad captain can submit this result.', 403);
  }

  await uploadPrivateScreenshot(
    environment,
    accessToken,
    objectName,
    bytes,
    image.contentType,
    dependencies.fetcher ?? fetch
  );
  const now = (dependencies.now ?? Date.now)();
  const submission: KnockoutSubmission = {
    id: submissionId,
    registrationId,
    submittedByUid: identity.uid,
    screenshotObject: objectName,
    contentType: image.contentType,
    submittedAt: now,
    status: 'pending',
  };

  try {
    return await transact(
      environment,
      accessToken,
      tournamentId,
      (bracket) => {
        const match = findMatch(bracket, matchId);
        const existingSubmission = match.submissions.find(({ id }) => id === submissionId);
        if (existingSubmission) {
          if (existingSubmission.submittedByUid !== identity.uid) {
            throw new KnockoutHttpError('Submission ID is already in use.', 409);
          }
          return {
            changed: false,
            response: { submissionId, status: existingSubmission.status },
          };
        }
        if (bracket?.status !== 'confirmed') {
          throw new KnockoutHttpError('This tournament bracket is not accepting results.', 409);
        }
        if (!['awaiting_result', 'tie'].includes(match.status)) {
          throw new KnockoutHttpError('This match is not accepting a result submission.', 409);
        }
        if (
          match.submissions.some(({ status }) => status === 'pending') ||
          ![match.participantA, match.participantB].some(
            (squad) => squad?.registrationId === registrationId
          )
        ) {
          throw new KnockoutHttpError('A result is already awaiting review.', 409);
        }
        match.submissions.push(submission);
        match.currentSubmissionId = submissionId;
        match.status = 'under_review';
        return { changed: true, response: { submissionId, status: 'pending' } };
      },
      dependencies.fetcher
    );
  } catch (error) {
    let latestValue: unknown;
    try {
      latestValue = (
        await readDatabase(
          environment,
          accessToken,
          `knockoutTournaments/${tournamentId}`,
          false,
          dependencies.fetcher
        )
      ).value;
    } catch (inspectionError) {
      console.warn(
        'Could not verify whether the result submission committed; leaving its private screenshot intact.',
        inspectionError
      );
      throw error;
    }

    const latestMatch = isBracket(latestValue)
      ? latestValue.matches.find((candidate) => candidate.id === matchId)
      : undefined;
    const committedSubmission = latestMatch?.submissions.find(
      ({ id, submittedByUid }) => id === submissionId && submittedByUid === identity.uid
    );
    if (committedSubmission) {
      return { submissionId, status: committedSubmission.status };
    }
    await deletePrivateScreenshot(
      environment,
      accessToken,
      objectName,
      dependencies.fetcher ?? fetch
    );
    throw error;
  }
}

export function applyKnockoutDecision(
  bracket: KnockoutBracket | null,
  body: Record<string, unknown>,
  identity: AuthenticatedRequest['identity'],
  now: number
): Change<{ status: string; winner?: KnockoutSquad | null }> {
  const matchId = body.matchId;
  const submissionId = body.submissionId;
  const decision = body.decision;
  const winnerRegistrationId = body.winnerRegistrationId;
  const note = typeof body.note === 'string' ? body.note.slice(0, 500) : undefined;
  if (
    decision !== 'approve' &&
    decision !== 'reject' &&
    decision !== 'tie' &&
    decision !== 'tie-break'
  ) {
    throw new KnockoutHttpError('Result decision is invalid.', 400);
  }

  const match = findMatch(bracket, matchId);
  if (decision === 'tie-break') {
    const winner = [match.participantA, match.participantB].find(
      (squad) => squad?.registrationId === winnerRegistrationId
    );
    if (!winner) {
      throw new KnockoutHttpError('Tie-break winner must be a participating squad.', 400);
    }
    if (
      match.status === 'completed' &&
      match.tieBreak?.winnerRegistrationId === winner.registrationId
    ) {
      return { changed: false, response: { status: 'completed', winner } };
    }
    if (match.status !== 'tie') {
      throw new KnockoutHttpError('Only a tied match can receive a tie-break decision.', 409);
    }
    match.tieBreak = {
      winnerRegistrationId: winner.registrationId,
      decidedByUid: identity.uid,
      decidedAt: now,
      ...(note ? { note } : {}),
    };
    advanceWinner(bracket!, match, winner, now);
    return { changed: true, response: { status: 'completed', winner } };
  }

  if (typeof submissionId !== 'string') {
    throw new KnockoutHttpError('Submission ID is required.', 400);
  }
  const submission = match.submissions.find(({ id }) => id === submissionId);
  if (!submission) throw new KnockoutHttpError('Result submission was not found.', 404);
  if (
    decision === 'approve' &&
    match.status === 'completed' &&
    submission.status === 'approved' &&
    match.winner?.registrationId === winnerRegistrationId
  ) {
    return { changed: false, response: { status: 'completed', winner: match.winner } };
  }
  if (
    match.status !== 'under_review' ||
    match.currentSubmissionId !== submissionId ||
    submission.status !== 'pending'
  ) {
    throw new KnockoutHttpError('This result is no longer awaiting review.', 409);
  }

  submission.decidedByUid = identity.uid;
  submission.decidedAt = now;
  submission.decision =
    decision === 'approve'
      ? 'approved'
      : decision === 'reject'
      ? 'rejected'
      : 'tie';
  if (note) submission.decisionNote = note;

  if (decision === 'reject') {
    submission.status = 'rejected';
    match.currentSubmissionId = null;
    match.status = 'awaiting_result';
    return { changed: true, response: { status: 'rejected' } };
  }
  if (decision === 'tie') {
    submission.status = 'tie';
    match.currentSubmissionId = null;
    match.status = 'tie';
    return { changed: true, response: { status: 'tie' } };
  }
  const winner = [match.participantA, match.participantB].find(
    (squad) => squad?.registrationId === winnerRegistrationId
  );
  if (!winner) {
    throw new KnockoutHttpError('Winner must be one of the participating squads.', 400);
  }
  submission.status = 'approved';
  match.currentSubmissionId = null;
  advanceWinner(bracket!, match, winner, now);
  return { changed: true, response: { status: 'approved', winner } };
}

async function reviewResult(
  environment: KnockoutEnvironment,
  tournamentId: string,
  body: Record<string, unknown>,
  identity: AuthenticatedRequest['identity'],
  accessToken: string,
  dependencies: KnockoutDependencies
) {
  const now = (dependencies.now ?? Date.now)();
  return transact<{ status: string; winner?: KnockoutSquad | null }>(
    environment,
    accessToken,
    tournamentId,
    (bracket) => applyKnockoutDecision(bracket, body, identity, now),
    dependencies.fetcher
  );
}

async function createBracket(
  environment: KnockoutEnvironment,
  tournamentId: string,
  accessToken: string,
  dependencies: KnockoutDependencies
) {
  const tournamentResult = await readDatabase(
    environment,
    accessToken,
    `tournaments/${tournamentId}`,
    false,
    dependencies.fetcher
  );
  if (
    typeof tournamentResult.value !== 'object' ||
    tournamentResult.value === null ||
    !('id' in tournamentResult.value) ||
    !('title' in tournamentResult.value) ||
    typeof tournamentResult.value.id !== 'string' ||
    typeof tournamentResult.value.title !== 'string'
  ) {
    throw new KnockoutHttpError('Tournament was not found in Firebase.', 404);
  }
  const registrationsResult = await readDatabase(
    environment,
    accessToken,
    'registrations',
    false,
    dependencies.fetcher
  );
  const registrations =
    typeof registrationsResult.value === 'object' && registrationsResult.value !== null
      ? Object.values(registrationsResult.value as Record<string, KnockoutRegistration>)
      : [];
  const bracket = buildKnockoutBracket(
    tournamentId,
    tournamentResult.value.title,
    registrations,
    (dependencies.now ?? Date.now)(),
    dependencies.random
  );

  return transact(
    environment,
    accessToken,
    tournamentId,
    (existing) => {
      if (existing) throw new KnockoutHttpError('A bracket already exists for this tournament.', 409);
      return { changed: true, response: bracket };
    },
    dependencies.fetcher
  );
}

function errorResponse(error: unknown): Response {
  if (error instanceof KnockoutHttpError) return jsonResponse({ error: error.message }, error.status);
  console.error('Knockout tournament request failed.', error);
  return jsonResponse({ error: 'Knockout tournament request failed.' }, 500);
}

export async function handleKnockoutAction(
  request: Request,
  environment: KnockoutEnvironment,
  tournamentId: unknown,
  dependencies: KnockoutDependencies = {}
): Promise<Response> {
  try {
    if (request.method !== 'POST') {
      return jsonResponse({ error: 'Method not allowed.' }, 405);
    }
    if (typeof tournamentId !== 'string' || !validDatabasePathSegment(tournamentId)) {
      throw new KnockoutHttpError('Tournament ID is invalid.', 400);
    }
    const { identity } = await authenticate(request, environment, dependencies);
    const action = request.headers.get('x-knockout-action');
    if (action === 'submit') {
      const accessToken = await getServiceToken(environment, dependencies);
      const result = await submitResult(
        request,
        environment,
        tournamentId,
        identity,
        accessToken,
        dependencies
      );
      return jsonResponse(result, 201);
    }

    const body = await readActionBody(request);
    requireAdmin(identity, environment);
    const accessToken = await getServiceToken(environment, dependencies);
    if (body.action === 'generate') {
      return jsonResponse(
        await createBracket(environment, tournamentId, accessToken, dependencies),
        201
      );
    }
    if (body.action === 'confirm') {
      const now = (dependencies.now ?? Date.now)();
      const result = await transact(
        environment,
        accessToken,
        tournamentId,
        (bracket) => {
          if (!bracket) throw new KnockoutHttpError('Tournament bracket was not found.', 404);
          if (bracket.status === 'confirmed' || bracket.status === 'complete') {
            return { changed: false, response: bracket };
          }
          bracket.status = 'confirmed';
          bracket.confirmedAt = now;
          return { changed: true, response: bracket };
        },
        dependencies.fetcher
      );
      return jsonResponse(result);
    }
    if (body.action === 'review') {
      const result = await reviewResult(
        environment,
        tournamentId,
        body,
        identity,
        accessToken,
        dependencies
      );
      return jsonResponse(result);
    }
    throw new KnockoutHttpError('Tournament action is invalid.', 400);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function handlePublicKnockoutList(
  environment: KnockoutEnvironment,
  dependencies: KnockoutDependencies = {}
): Promise<Response> {
  try {
    const accessToken = await getServiceToken(environment, dependencies);
    return jsonResponse(
      await getPublicBrackets(environment, accessToken, dependencies.fetcher ?? fetch)
    );
  } catch (error) {
    return errorResponse(error);
  }
}

export async function handleAdminKnockoutList(
  request: Request,
  environment: KnockoutEnvironment,
  dependencies: KnockoutDependencies = {}
): Promise<Response> {
  try {
    const { identity } = await authenticate(request, environment, dependencies);
    requireAdmin(identity, environment);
    const accessToken = await getServiceToken(environment, dependencies);
    const { value } = await readDatabase(
      environment,
      accessToken,
      'knockoutTournaments',
      false,
      dependencies.fetcher
    );
    const brackets =
      typeof value === 'object' && value !== null && !Array.isArray(value)
        ? Object.values(value).filter(isBracket)
        : [];
    return jsonResponse(brackets);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function handleKnockoutScreenshot(
  request: Request,
  environment: KnockoutEnvironment,
  tournamentId: unknown,
  dependencies: KnockoutDependencies = {}
): Promise<Response> {
  try {
    if (typeof tournamentId !== 'string' || !validDatabasePathSegment(tournamentId)) {
      throw new KnockoutHttpError('Tournament ID is invalid.', 400);
    }
    const { identity } = await authenticate(request, environment, dependencies);
    requireAdmin(identity, environment);
    const matchId = new URL(request.url).searchParams.get('matchId');
    const submissionId = new URL(request.url).searchParams.get('submissionId');
    const accessToken = await getServiceToken(environment, dependencies);
    const { value } = await readDatabase(
      environment,
      accessToken,
      `knockoutTournaments/${tournamentId}`,
      false,
      dependencies.fetcher
    );
    const match = findMatch(isBracket(value) ? value : null, matchId);
    const submission = match.submissions.find(({ id }) => id === submissionId);
    if (!submission) throw new KnockoutHttpError('Screenshot was not found.', 404);

    const bucket = environment.FIREBASE_STORAGE_BUCKET;
    if (!bucket) throw new KnockoutHttpError('Knockout storage is not configured.', 503);
    const imageUrl = new URL(
      `https://storage.googleapis.com/storage/v1/b/${encodeURIComponent(bucket)}/o/${encodeURIComponent(submission.screenshotObject)}`
    );
    imageUrl.searchParams.set('alt', 'media');
    const response = await (dependencies.fetcher ?? fetch)(imageUrl, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!response.ok) throw new KnockoutHttpError('Screenshot could not be retrieved.', 502);
    return new Response(response.body, {
      headers: {
        'Cache-Control': 'private, no-store',
        'Content-Type': submission.contentType,
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    if (error instanceof KnockoutHttpError) return errorResponse(error);
    return errorResponse(error);
  }
}
