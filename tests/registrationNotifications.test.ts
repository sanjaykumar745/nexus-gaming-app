import assert from 'node:assert/strict';
import test from 'node:test';
import { generateKeyPair, SignJWT } from 'jose';
import {
  InvalidFirebaseTokenError,
  verifyFirebaseIdToken,
} from '../functions/_lib/firebaseAuth';
import {
  NotificationOutbox,
  type OutboxDependencies,
  type OutboxState,
  type OutboxStorage,
  type OutboxStorageTransaction,
} from '../workers/notification-outbox/src/NotificationOutbox';
import {
  validateFirebaseDatabaseUrl,
  FirebaseRealtimeDatabaseError,
} from '../functions/_lib/firebaseRealtimeDatabase';
import {
  AppsScriptDeliveryError,
  signAndSendAppsScriptNotification,
} from '../workers/notification-outbox/src/appsScriptSigner';
import {
  type NotificationOutboxBinding,
} from '../functions/_lib/notificationOutbox';
import { buildRegistrationNotifications } from '../functions/_lib/registrationEmailPayloads';
import {
  handleRegistrationPost,
  type RegistrationEnvironment,
} from '../functions/api/registrations';
import {
  handleAdminNotificationStatus,
  type AdminNotificationEnvironment,
} from '../functions/api/admin/registration-notifications/[registrationId]';
import type { TournamentRegistration } from '../src/data/nexusData';

const userId = 'player-uid-123';
const idempotencyKey = 'registration-request-1234567890';

function registration(
  overrides: Partial<TournamentRegistration> = {}
): TournamentRegistration {
  return {
    id: '-OaBcDeFgHiJkLmNoPqR',
    userId,
    game: 'Free Fire',
    tournamentId: 'free-fire-open',
    tournamentName: 'Free Fire Open Cup',
    captainName: 'Captain',
    captainUid: '123456789',
    captainEmail: 'captain@example.test',
    squadName: 'Nexus Squad',
    squadTag: 'NXS',
    members: [
      { playerName: 'Captain', gameUid: '123456789', role: 'IGL' },
      { playerName: 'Player Two', gameUid: '987654321', role: 'Rusher' },
    ],
    status: 'pending',
    submittedAt: '2026-12-05 06:00',
    playerName: 'Captain',
    email: 'captain@example.test',
    gameDivision: 'Free Fire',
    rosterDetails: 'Captain (123456789 · IGL), Player Two (987654321 · Rusher)',
    ...overrides,
  };
}

class MemoryStorage implements OutboxStorage {
  private readonly values = new Map<string, unknown>();
  private alarmAt: number | null = null;

  async get<T>(key: string): Promise<T | undefined> {
    return this.values.get(key) as T | undefined;
  }

  async put<T>(key: string, value: T): Promise<void> {
    this.values.set(key, structuredClone(value));
  }

  async list<T>(options: { prefix?: string } = {}): Promise<Map<string, T>> {
    const result = new Map<string, T>();
    for (const [key, value] of this.values) {
      if (!options.prefix || key.startsWith(options.prefix)) {
        result.set(key, structuredClone(value) as T);
      }
    }
    return result;
  }

  async transaction<T>(
    callback: (transaction: OutboxStorageTransaction) => Promise<T>
  ): Promise<T> {
    return callback(this);
  }

  async setAlarm(time: number): Promise<void> {
    this.alarmAt = time;
  }

  async getAlarm(): Promise<number | null> {
    return this.alarmAt;
  }
}

function createOutbox(
  deliver?: NonNullable<OutboxDependencies['deliver']>,
  now: () => number = Date.now
): { outbox: NotificationOutbox; storage: MemoryStorage } {
  const storage = new MemoryStorage();
  const state: OutboxState = { storage };
  const environment = {
    APPS_SCRIPT_WEB_APP_URL: 'https://script.google.com/',
    APPS_SCRIPT_HMAC_SECRET: crypto.randomUUID(),
  };
  const outbox = new NotificationOutbox(state, environment, {
    ...(deliver ? { deliver } : {}),
    now,
  });
  return { outbox, storage };
}

function createBinding(
  outbox: NotificationOutbox
): NotificationOutboxBinding<string> {
  return {
    idFromName: () => 'registration-notification-outbox',
    get: () => ({
      fetch: (request) => outbox.fetch(request),
    }),
  };
}

function createDatabaseFetcher(): {
  fetcher: typeof fetch;
  records: Map<string, unknown>;
  writes: string[];
} {
  const records = new Map<string, unknown>();
  const writes: string[] = [];
  const fetcher: typeof fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input.toString());
    const registrationId = decodeURIComponent(
      url.pathname.split('/').at(-1)?.replace(/\.json$/, '') ?? ''
    );
    if (init?.method === 'PUT') {
      if (records.has(registrationId)) {
        return new Response('PERMISSION_DENIED', { status: 401 });
      }
      const body = JSON.parse(String(init.body)) as Record<string, unknown>;
      records.set(registrationId, {
        ...body,
        createdAt: 1_798_000_000_000,
      });
      writes.push(registrationId);
      return Response.json(null);
    }
    return Response.json(records.get(registrationId) ?? null);
  };
  return { fetcher, records, writes };
}

function requestFor(
  entry: TournamentRegistration,
  key = idempotencyKey,
  token = 'valid-token'
): Request {
  return new Request('https://nexus.example/api/registrations', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'Idempotency-Key': key,
    },
    body: JSON.stringify({ registration: entry }),
  });
}

test('Firebase ID-token verifier rejects malformed tokens before fetching certificates', async () => {
  await assert.rejects(
    verifyFirebaseIdToken('not-a-jwt', 'nexus-project'),
    InvalidFirebaseTokenError
  );
});

test('Firebase ID-token verifier validates signature, issuer, audience, and UID', async () => {
  const projectId = 'nexus-project';
  const nowSeconds = Math.floor(Date.now() / 1000);
  const { privateKey, publicKey } = await generateKeyPair('RS256', {
    modulusLength: 2048,
  });
  const token = await new SignJWT({
    email: 'captain@example.test',
    email_verified: true,
    auth_time: nowSeconds,
  })
    .setProtectedHeader({ alg: 'RS256', kid: 'nexus-test-key' })
    .setIssuer(`https://securetoken.google.com/${projectId}`)
    .setAudience(projectId)
    .setSubject(userId)
    .setIssuedAt(nowSeconds)
    .setExpirationTime(nowSeconds + 3600)
    .sign(privateKey);
  const certificateFetcher: typeof fetch = async () =>
    Response.json({ 'nexus-test-key': 'test-certificate' });
  const verifierDependencies = {
    fetcher: certificateFetcher,
    importCertificate: async () => publicKey,
  };

  const identity = await verifyFirebaseIdToken(
    token,
    projectId,
    verifierDependencies
  );
  assert.deepEqual(identity, {
    uid: userId,
    email: 'captain@example.test',
    emailVerified: true,
  });
  await assert.rejects(
    verifyFirebaseIdToken(token, 'wrong-project', verifierDependencies),
    InvalidFirebaseTokenError
  );
});

test('Firebase database URL validation accepts legitimate project URLs', () => {
  assert.equal(
    validateFirebaseDatabaseUrl(
      'https://nexus-project.firebaseio.com',
      'nexus-project'
    ),
    'https://nexus-project.firebaseio.com'
  );
  assert.equal(
    validateFirebaseDatabaseUrl(
      'https://nexus-project-default-rtdb.asia-southeast1.firebasedatabase.app',
      'nexus-project'
    ),
    'https://nexus-project-default-rtdb.asia-southeast1.firebasedatabase.app'
  );
});

test('Firebase database URL validation rejects malicious and malformed URLs', () => {
  const maliciousUrls = [
    'http://nexus-project.firebaseio.com',
    'https://nexus-project.firebaseio.com.evil.example',
    'https://other-project.firebaseio.com',
    'https://nexus-project.firebaseio.com:8443',
    'https://nexus-project.firebaseio.com:443',
    'https://user@nexus-project.firebaseio.com',
    'https://nexus-project.firebaseio.com/path',
    'https://nexus-project.firebaseio.com?x=1',
    'https://nexus-project.firebaseio.com#fragment',
    'https://nexus-project-default-rtdb.evil.example',
    'not-a-url',
  ];

  for (const url of maliciousUrls) {
    assert.throws(
      () => validateFirebaseDatabaseUrl(url, 'nexus-project'),
      FirebaseRealtimeDatabaseError
    );
  }
});

test('registration endpoint rejects unauthenticated requests without side effects', async () => {
  const { outbox } = createOutbox();
  const env: RegistrationEnvironment<string> = {
    FIREBASE_PROJECT_ID: 'nexus-project',
    FIREBASE_DATABASE_URL: 'https://nexus-project-default-rtdb.us-central1.firebasedatabase.app',
    REGISTRATION_ADMIN_EMAIL: 'admin@example.test',
    NOTIFICATION_OUTBOX: createBinding(outbox),
  };
  let verified = false;

  const response = await handleRegistrationPost(
    new Request('https://nexus.example/api/registrations', {
      method: 'POST',
      body: '{}',
    }),
    env,
    {
      verifyToken: async () => {
        verified = true;
        return { uid: userId };
      },
    }
  );

  assert.equal(response.status, 401);
  assert.equal(verified, false);
});

test('registration endpoint validates the Firebase database URL before verifying or using a token', async () => {
  const { outbox } = createOutbox();
  const env: RegistrationEnvironment<string> = {
    FIREBASE_PROJECT_ID: 'nexus-project',
    FIREBASE_DATABASE_URL: 'http://nexus-project.firebaseio.com',
    REGISTRATION_ADMIN_EMAIL: 'admin@example.test',
    NOTIFICATION_OUTBOX: createBinding(outbox),
  };
  let verified = false;
  const response = await handleRegistrationPost(
    requestFor(registration()),
    env,
    {
      verifyToken: async () => {
        verified = true;
        return {
          uid: userId,
          email: 'captain@example.test',
          emailVerified: true,
        };
      },
    }
  );

  assert.equal(response.status, 503);
  assert.equal(verified, false);
});

test('registration endpoint rejects a registration owned by another user', async () => {
  const { outbox } = createOutbox();
  const env: RegistrationEnvironment<string> = {
    FIREBASE_PROJECT_ID: 'nexus-project',
    FIREBASE_DATABASE_URL: 'https://nexus-project-default-rtdb.us-central1.firebasedatabase.app',
    REGISTRATION_ADMIN_EMAIL: 'admin@example.test',
    NOTIFICATION_OUTBOX: createBinding(outbox),
  };
  const response = await handleRegistrationPost(
    requestFor(registration({ userId: 'someone-else' })),
    env,
    { verifyToken: async () => ({ uid: userId }) }
  );

  assert.equal(response.status, 403);
});

test('registration endpoint accepts a matching verified Firebase email', async () => {
  const { outbox } = createOutbox();
  const env: RegistrationEnvironment<string> = {
    FIREBASE_PROJECT_ID: 'nexus-project',
    FIREBASE_DATABASE_URL: 'https://nexus-project-default-rtdb.us-central1.firebasedatabase.app',
    REGISTRATION_ADMIN_EMAIL: 'admin@example.test',
    NOTIFICATION_OUTBOX: createBinding(outbox),
  };
  const database = createDatabaseFetcher();
  const response = await handleRegistrationPost(
    requestFor(registration({ captainEmail: 'Captain@Example.Test', email: 'Captain@Example.Test' })),
    env,
    {
      verifyToken: async () => ({
        uid: userId,
        email: 'captain@example.test',
        emailVerified: true,
      }),
      fetcher: database.fetcher,
    }
  );

  assert.equal(response.status, 201);
  const stored = database.records.get('-OaBcDeFgHiJkLmNoPqR') as Record<string, unknown>;
  assert.equal(stored.captainEmail, 'captain@example.test');
  assert.equal(stored.email, 'captain@example.test');
});

test('registration endpoint rejects a mismatched captain email', async () => {
  const { outbox } = createOutbox();
  const env: RegistrationEnvironment<string> = {
    FIREBASE_PROJECT_ID: 'nexus-project',
    FIREBASE_DATABASE_URL: 'https://nexus-project-default-rtdb.us-central1.firebasedatabase.app',
    REGISTRATION_ADMIN_EMAIL: 'admin@example.test',
    NOTIFICATION_OUTBOX: createBinding(outbox),
  };
  const database = createDatabaseFetcher();
  const response = await handleRegistrationPost(
    requestFor(registration({ captainEmail: 'different@example.test', email: 'different@example.test' })),
    env,
    {
      verifyToken: async () => ({
        uid: userId,
        email: 'captain@example.test',
        emailVerified: true,
      }),
      fetcher: database.fetcher,
    }
  );

  assert.equal(response.status, 403);
  assert.equal(database.writes.length, 0);
});

test('registration endpoint rejects missing and unverified Firebase email claims', async () => {
  const { outbox } = createOutbox();
  const env: RegistrationEnvironment<string> = {
    FIREBASE_PROJECT_ID: 'nexus-project',
    FIREBASE_DATABASE_URL: 'https://nexus-project-default-rtdb.us-central1.firebasedatabase.app',
    REGISTRATION_ADMIN_EMAIL: 'admin@example.test',
    NOTIFICATION_OUTBOX: createBinding(outbox),
  };
  const database = createDatabaseFetcher();

  const missingResponse = await handleRegistrationPost(
    requestFor(registration()),
    env,
    {
      verifyToken: async () => ({ uid: userId }),
      fetcher: database.fetcher,
    }
  );
  const unverifiedResponse = await handleRegistrationPost(
    requestFor(registration(), 'registration-request-1234567891'),
    env,
    {
      verifyToken: async () => ({
        uid: userId,
        email: 'captain@example.test',
        emailVerified: false,
      }),
      fetcher: database.fetcher,
    }
  );

  assert.equal(missingResponse.status, 403);
  assert.equal(unverifiedResponse.status, 403);
  assert.equal(database.writes.length, 0);
});

test('notification status endpoint rejects authenticated non-admin users', async () => {
  const { outbox } = createOutbox();
  const environment: AdminNotificationEnvironment<string> = {
    FIREBASE_PROJECT_ID: 'nexus-project',
    FIREBASE_ADMIN_UID: 'configured-admin-uid',
    NOTIFICATION_OUTBOX: createBinding(outbox),
  };
  const response = await handleAdminNotificationStatus(
    new Request('https://nexus.example/api/admin/registration-notifications/test', {
      headers: { Authorization: 'Bearer valid-token' },
    }),
    environment,
    '-OaBcDeFgHiJkLmNoPqR',
    { verifyToken: async () => ({ uid: userId }) }
  );

  assert.equal(response.status, 403);
});

test('registration submission is durable and duplicate requests reuse the same database ID', async () => {
  const { outbox } = createOutbox();
  const binding = createBinding(outbox);
  const env: RegistrationEnvironment<string> = {
    FIREBASE_PROJECT_ID: 'nexus-project',
    FIREBASE_DATABASE_URL: 'https://nexus-project-default-rtdb.us-central1.firebasedatabase.app',
    REGISTRATION_ADMIN_EMAIL: 'admin@example.test',
    NOTIFICATION_OUTBOX: binding,
  };
  const database = createDatabaseFetcher();
  const dependencies = {
    verifyToken: async () => ({
      uid: userId,
      email: 'captain@example.test',
      emailVerified: true,
    }),
    fetcher: database.fetcher,
  };

  const firstResponse = await handleRegistrationPost(
    requestFor(registration()),
    env,
    dependencies
  );
  const firstBody = (await firstResponse.json()) as { registrationId: string };
  const secondResponse = await handleRegistrationPost(
    requestFor(
      registration({
        id: '-OaBcDeFgHiJkLmNoPqS',
        submittedAt: '2026-12-05 06:01',
      })
    ),
    env,
    dependencies
  );
  const secondBody = (await secondResponse.json()) as { registrationId: string };

  assert.equal(firstResponse.status, 201);
  assert.equal(secondResponse.status, 201);
  assert.equal(firstBody.registrationId, '-OaBcDeFgHiJkLmNoPqR');
  assert.equal(secondBody.registrationId, firstBody.registrationId);
  assert.deepEqual(database.writes, [firstBody.registrationId]);
  const stored = database.records.get(firstBody.registrationId) as Record<string, unknown>;
  assert.equal(stored.status, 'pending');
  assert.equal(stored.captainEmail, 'captain@example.test');
  assert.ok(typeof stored.createdAt === 'number');

  const statusRequest = new Request(
    `https://outbox.internal/status?registrationId=${firstBody.registrationId}`
  );
  const statusResponse = await outbox.fetch(statusRequest);
  const statusBody = (await statusResponse.json()) as {
    notifications: Array<{ status: string; eventId: string }>;
  };
  assert.equal(statusBody.notifications.length, 2);
  assert.ok(statusBody.notifications.every((notification) => notification.status === 'pending'));
  assert.deepEqual(
    statusBody.notifications.map((notification) => notification.eventId).sort(),
    [
      `new-registration-admin:${firstBody.registrationId}`,
      `registration-confirmation:${firstBody.registrationId}`,
    ].sort()
  );
});

test('outbox retries transient email failures and persists sent state', async () => {
  let now = 1_798_000_000_000;
  let deliveryCalls = 0;
  const { outbox } = createOutbox(
    async () => {
      deliveryCalls += 1;
      if (deliveryCalls === 1) {
        throw new AppsScriptDeliveryError('Apps Script returned HTTP 503.', true);
      }
    },
    () => now
  );
  const entry = registration();
  const notifications = buildRegistrationNotifications(entry, 'admin@example.test');
  const binding = createBinding(outbox);
  const reservationResponse = await binding
    .get(binding.idFromName('outbox'))
    .fetch(
      new Request('https://outbox.internal/reserve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          uid: userId,
          idempotencyKey,
          fingerprint: 'a'.repeat(64),
          candidateId: entry.id,
          registration: entry,
          notifications,
        }),
      })
    );
  assert.equal(reservationResponse.status, 200);
  const commitResponse = await binding.get(binding.idFromName('outbox')).fetch(
    new Request('https://outbox.internal/commit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ uid: userId, idempotencyKey }),
    })
  );
  assert.equal(commitResponse.status, 200);

  await outbox.alarm();
  now += 60_001;
  await outbox.alarm();
  const statusResponse = await binding
    .get(binding.idFromName('outbox'))
    .fetch(
      new Request(`https://outbox.internal/status?registrationId=${entry.id}`)
    );
  const status = (await statusResponse.json()) as {
    notifications: Array<{ status: string; attempts: number }>;
  };

  assert.equal(deliveryCalls, 3);
  assert.ok(status.notifications.every((notification) => notification.status === 'sent'));
  assert.equal(status.notifications[0].attempts, 2);
  assert.equal(status.notifications[1].attempts, 1);
});

test('Apps Script requests are HMAC-signed in the body without exposing the secret', async () => {
  const secret = crypto.randomUUID();
  let sentBody = '';
  await signAndSendAppsScriptNotification(
    buildRegistrationNotifications(registration(), 'admin@example.test')[0],
    {
      APPS_SCRIPT_WEB_APP_URL: 'https://script.google.com/',
      APPS_SCRIPT_HMAC_SECRET: secret,
    },
    async (_input, init) => {
      sentBody = String(init?.body);
      return Response.json({
        ok: true,
        eventId: buildRegistrationNotifications(registration(), 'admin@example.test')[0].eventId,
      });
    },
    () => 1_798_000_000_000
  );

  const envelope = JSON.parse(sentBody) as {
    timestamp: string;
    eventId: string;
    payload: string;
    signature: string;
  };
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const canonical = `${envelope.timestamp}\n${envelope.eventId}\n${envelope.payload}`;
  const expected = Array.from(
    new Uint8Array(
      await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(canonical))
    ),
    (byte) => byte.toString(16).padStart(2, '0')
  ).join('');

  assert.equal(envelope.signature, expected);
  assert.equal(sentBody.includes(secret), false);
});
