import type { TournamentRegistration } from '../../src/data/nexusData';
import {
  FirebaseTokenVerificationUnavailableError,
  type FirebaseIdentity,
  InvalidFirebaseTokenError,
  verifyFirebaseIdToken,
} from '../_lib/firebaseAuth';
import {
  ensureRegistrationExists,
  FirebaseRealtimeDatabaseError,
  registrationFingerprint,
  validateFirebaseDatabaseUrl,
} from '../_lib/firebaseRealtimeDatabase';
import {
  buildRegistrationNotifications,
} from '../_lib/registrationEmailPayloads';
import {
  commitRegistrationNotifications,
  NotificationOutboxError,
  reserveRegistrationNotifications,
  type NotificationOutboxEnvironment,
} from '../_lib/notificationOutbox';

export interface RegistrationEnvironment<Id = DurableObjectId>
  extends NotificationOutboxEnvironment<Id> {
  FIREBASE_PROJECT_ID: string;
  FIREBASE_DATABASE_URL: string;
  REGISTRATION_ADMIN_EMAIL: string;
}

type SquadRole = TournamentRegistration['members'][number]['role'];

function isSquadRole(value: string): value is SquadRole {
  return ['IGL', 'Rusher', 'Sniper', 'Support'].includes(value);
}

export interface RegistrationEndpointDependencies {
  verifyToken?: typeof verifyFirebaseIdToken;
  fetcher?: typeof fetch;
}

class RegistrationOwnershipError extends Error {
  constructor() {
    super('Registration user does not match the signed-in account.');
    this.name = 'RegistrationOwnershipError';
  }
}

class VerifiedEmailError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'VerifiedEmailError';
  }
}

function jsonResponse(body: unknown, status: number): Response {
  return Response.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function boundedString(
  value: unknown,
  field: string,
  minimum: number,
  maximum: number
): string {
  if (
    typeof value !== 'string' ||
    value.trim().length < minimum ||
    value.trim().length > maximum
  ) {
    throw new Error(`${field} is invalid.`);
  }
  return value.trim();
}

function optionalBoundedString(
  value: unknown,
  field: string,
  minimum: number,
  maximum: number
): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (
    typeof value !== 'string' ||
    value.trim().length < minimum ||
    value.trim().length > maximum
  ) {
    throw new Error(`${field} is invalid.`);
  }
  return value.trim();
}

function validateRegistration(
  value: unknown,
  uid: string
): TournamentRegistration {
  if (!isRecord(value)) throw new Error('Registration data is required.');

  if (value.userId !== undefined && value.userId !== uid) {
    throw new RegistrationOwnershipError();
  }

  const id = boundedString(value.id, 'Registration ID', 1, 120);
  if (!/^[A-Za-z0-9_-]+$/.test(id)) {
    throw new Error('Registration ID contains invalid characters.');
  }
  const game = boundedString(value.game, 'Game', 1, 40);
  if (game !== 'Free Fire' && game !== 'BGMI') {
    throw new Error('This game cannot be registered through this form.');
  }

  const captainName = boundedString(value.captainName, 'Captain name', 2, 80);
  const captainEmail = boundedString(value.captainEmail, 'Captain email', 5, 120);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(captainEmail)) {
    throw new Error('Captain email is invalid.');
  }

  if (!Array.isArray(value.members) || value.members.length < 2 || value.members.length > 5) {
    throw new Error('Registration must include between two and five squad members.');
  }
  const members = value.members.map((member, index) => {
    if (!isRecord(member)) throw new Error(`Squad member ${index + 1} is invalid.`);
    const role = boundedString(member.role, `Squad member ${index + 1} role`, 1, 16);
    if (!isSquadRole(role)) {
      throw new Error(`Squad member ${index + 1} role is invalid.`);
    }
    return {
      playerName: boundedString(
        member.playerName,
        `Squad member ${index + 1} name`,
        2,
        80
      ),
      gameUid: boundedString(
        member.gameUid,
        `Squad member ${index + 1} game UID`,
        7,
        14
      ),
      role,
    };
  });

  const registration: TournamentRegistration = {
    id,
    userId: uid,
    game,
    tournamentId: boundedString(value.tournamentId, 'Tournament ID', 1, 120),
    tournamentName: boundedString(value.tournamentName, 'Tournament name', 1, 120),
    captainName,
    captainUid: boundedString(value.captainUid, 'Captain game UID', 7, 14),
    captainEmail,
    squadName: boundedString(value.squadName, 'Squad name', 2, 80),
    squadTag: boundedString(value.squadTag, 'Squad tag', 1, 12),
    members,
    status: 'pending',
    submittedAt: boundedString(value.submittedAt, 'Submission time', 1, 40),
    playerName:
      optionalBoundedString(value.playerName, 'Player name', 2, 80) ?? captainName,
    email: optionalBoundedString(value.email, 'Email', 5, 120) ?? captainEmail,
    gameDivision:
      optionalBoundedString(value.gameDivision, 'Game division', 1, 40) ?? game,
    rosterDetails: optionalBoundedString(value.rosterDetails, 'Roster details', 0, 2000),
  };

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(registration.email ?? '')) {
    throw new Error('Registration email is invalid.');
  }
  return registration;
}

function getBearerToken(request: Request): string | null {
  const authorization = request.headers.get('authorization');
  const match = authorization?.match(/^Bearer\s+(\S+)$/i);
  return match?.[1] ?? null;
}

function validateEnvironment<Id>(
  environment: RegistrationEnvironment<Id>
): string | null {
  if (
    !environment.FIREBASE_PROJECT_ID ||
    !environment.FIREBASE_DATABASE_URL ||
    !environment.REGISTRATION_ADMIN_EMAIL ||
    !environment.NOTIFICATION_OUTBOX
  ) {
    return 'Registration notification service is not configured.';
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(environment.REGISTRATION_ADMIN_EMAIL)) {
    return 'Registration notification service has an invalid admin email.';
  }
  try {
    validateFirebaseDatabaseUrl(
      environment.FIREBASE_DATABASE_URL,
      environment.FIREBASE_PROJECT_ID
    );
  } catch (error) {
    return error instanceof Error
      ? error.message
      : 'Firebase Realtime Database URL is invalid.';
  }
  return null;
}

function canonicalEmail(value: string): string {
  return value.trim().toLowerCase();
}

function verifiedRegistrationEmail(
  identity: FirebaseIdentity,
  submittedEmail: string
): string {
  if (!identity.email || identity.emailVerified !== true) {
    throw new VerifiedEmailError(
      'A verified Firebase email is required for registration notifications.'
    );
  }

  const verifiedEmail = canonicalEmail(identity.email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(verifiedEmail)) {
    throw new VerifiedEmailError(
      'The signed-in Firebase account has an invalid email address.'
    );
  }
  if (canonicalEmail(submittedEmail) !== verifiedEmail) {
    throw new VerifiedEmailError(
      'Captain email must match the verified Firebase account email.'
    );
  }
  return verifiedEmail;
}

export async function handleRegistrationPost<Id>(
  request: Request,
  environment: RegistrationEnvironment<Id>,
  dependencies: RegistrationEndpointDependencies = {}
): Promise<Response> {
  const configurationError = validateEnvironment(environment);
  if (configurationError) return jsonResponse({ error: configurationError }, 503);

  const idToken = getBearerToken(request);
  if (!idToken) return jsonResponse({ error: 'Firebase sign-in is required.' }, 401);

  const verifyToken = dependencies.verifyToken ?? verifyFirebaseIdToken;
  let identity: FirebaseIdentity;
  try {
    identity = await verifyToken(idToken, environment.FIREBASE_PROJECT_ID);
  } catch (error) {
    if (error instanceof InvalidFirebaseTokenError) {
      return jsonResponse({ error: error.message }, 401);
    }
    if (error instanceof FirebaseTokenVerificationUnavailableError) {
      return jsonResponse({ error: error.message }, 503);
    }
    throw error;
  }

  const idempotencyKey = request.headers.get('Idempotency-Key')?.trim() ?? '';
  if (!/^[A-Za-z0-9_-]{16,128}$/.test(idempotencyKey)) {
    return jsonResponse({ error: 'A valid idempotency key is required.' }, 400);
  }

  const contentLength = Number(request.headers.get('content-length') ?? 0);
  if (Number.isFinite(contentLength) && contentLength > 65_536) {
    return jsonResponse({ error: 'Registration request is too large.' }, 413);
  }

  let requestBody: unknown;
  try {
    const bodyText = await request.text();
    if (new TextEncoder().encode(bodyText).byteLength > 65_536) {
      return jsonResponse({ error: 'Registration request is too large.' }, 413);
    }
    requestBody = JSON.parse(bodyText);
  } catch {
    return jsonResponse({ error: 'Request body must be valid JSON.' }, 400);
  }
  if (!isRecord(requestBody) || !('registration' in requestBody)) {
    return jsonResponse({ error: 'Registration data is required.' }, 400);
  }

  let registration: TournamentRegistration;
  try {
    registration = validateRegistration(requestBody.registration, identity.uid);
  } catch (error) {
    return jsonResponse(
      { error: error instanceof Error ? error.message : 'Registration data is invalid.' },
      error instanceof RegistrationOwnershipError ? 403 : 400
    );
  }

  try {
    const verifiedEmail = verifiedRegistrationEmail(
      identity,
      registration.captainEmail
    );
    registration.captainEmail = verifiedEmail;
    registration.email = verifiedEmail;
  } catch (error) {
    return jsonResponse(
      { error: error instanceof Error ? error.message : 'A verified email is required.' },
      403
    );
  }

  const fingerprint = await registrationFingerprint(registration);
  const notifications = buildRegistrationNotifications(
    registration,
    environment.REGISTRATION_ADMIN_EMAIL
  );

  try {
    const reservation = await reserveRegistrationNotifications(environment, {
      uid: identity.uid,
      idempotencyKey,
      fingerprint,
      candidateId: registration.id,
      registration,
      notifications,
    });
    registration.id = reservation.registrationId;
    await ensureRegistrationExists(
      environment.FIREBASE_DATABASE_URL,
      idToken,
      registration,
      dependencies.fetcher
    );
    await commitRegistrationNotifications(environment, identity.uid, idempotencyKey);
    return jsonResponse({ registrationId: registration.id, notifications: 'queued' }, 201);
  } catch (error) {
    if (error instanceof FirebaseRealtimeDatabaseError) {
      const status = error.status === 401 || error.status === 403 ? 403 : error.status;
      return jsonResponse({ error: error.message }, status >= 400 && status < 600 ? status : 502);
    }
    if (error instanceof NotificationOutboxError) {
      return jsonResponse({ error: error.message }, error.status);
    }
    throw error;
  }
}

export const onRequestPost: PagesFunction<RegistrationEnvironment> = ({ request, env }) =>
  handleRegistrationPost(request, env);
