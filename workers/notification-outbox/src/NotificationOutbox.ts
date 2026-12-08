import type {
  RegistrationNotification,
  RegistrationNotificationType,
} from '../../../functions/_lib/registrationEmailPayloads';
import type {
  RegistrationNotificationStatus,
  RegistrationReservation,
} from '../../../functions/_lib/notificationOutbox';
import {
  AppsScriptDeliveryError,
  signAndSendAppsScriptNotification,
  type AppsScriptEnvironment,
} from './appsScriptSigner';

const MAX_ATTEMPTS = 10;
const MAX_RETRY_AGE_MS = 24 * 60 * 60 * 1000;
const MAX_BATCH_SIZE = 10;

type DeliveryStatus = 'waiting' | 'pending' | 'sent' | 'failed';

interface StoredNotification extends RegistrationNotification {
  status: DeliveryStatus;
  attempts: number;
  createdAt: number;
  nextAttemptAt: number;
  lastAttemptAt?: number;
  sentAt?: number;
  lastError?: string;
}

interface StoredRegistration {
  uid: string;
  idempotencyKey: string;
  fingerprint: string;
  registrationId: string;
  registration: RegistrationReservation['registration'];
  committed: boolean;
  createdAt: number;
  notifications: StoredNotification[];
}

interface IdempotencyRecord {
  registrationId: string;
  fingerprint: string;
}

export interface OutboxStorageTransaction {
  get<T>(key: string): Promise<T | undefined>;
  put<T>(key: string, value: T): Promise<void>;
}

export interface OutboxStorage extends OutboxStorageTransaction {
  list<T>(options?: { prefix?: string }): Promise<Map<string, T>>;
  transaction<T>(
    callback: (transaction: OutboxStorageTransaction) => Promise<T>
  ): Promise<T>;
  setAlarm(time: number): Promise<void>;
  getAlarm(): Promise<number | null>;
}

export interface OutboxState {
  storage: OutboxStorage;
}

interface ReservationResponse {
  registrationId: string;
}

interface OutboxEnvironment extends AppsScriptEnvironment {}

export interface OutboxDependencies {
  deliver?: (
    notification: RegistrationNotification,
    environment: OutboxEnvironment,
    now: () => number
  ) => Promise<void>;
  now?: () => number;
}

class OutboxRequestError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
    this.name = 'OutboxRequestError';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNotificationType(value: unknown): value is RegistrationNotificationType {
  return value === 'registration-confirmation' || value === 'new-registration-admin';
}

function isNotification(value: unknown): value is RegistrationNotification {
  return (
    isRecord(value) &&
    typeof value.eventId === 'string' &&
    typeof value.registrationId === 'string' &&
    isNotificationType(value.type) &&
    typeof value.recipient === 'string' &&
    typeof value.subject === 'string' &&
    typeof value.text === 'string' &&
    typeof value.html === 'string'
  );
}

function isReservation(value: unknown): value is RegistrationReservation {
  if (!isRecord(value) || !isRecord(value.registration) || !Array.isArray(value.notifications)) {
    return false;
  }
  return (
    typeof value.uid === 'string' &&
    value.uid.length > 0 &&
    typeof value.idempotencyKey === 'string' &&
    /^[A-Za-z0-9_-]{16,128}$/.test(value.idempotencyKey) &&
    typeof value.fingerprint === 'string' &&
    value.fingerprint.length === 64 &&
    typeof value.candidateId === 'string' &&
    /^[A-Za-z0-9_-]{1,120}$/.test(value.candidateId) &&
    value.registration.id === value.candidateId &&
    value.registration.userId === value.uid &&
    value.notifications.length === 2 &&
    value.notifications.every(isNotification) &&
    value.notifications.every((notification) => {
      const prefix =
        notification.type === 'registration-confirmation'
          ? 'registration-confirmation'
          : 'new-registration-admin';
      return (
        notification.registrationId === value.candidateId &&
        notification.eventId === `${prefix}:${value.candidateId}`
      );
    }) &&
    new Set(value.notifications.map((notification) => notification.type)).size === 2
  );
}

function response(body: unknown, status = 200): Response {
  return Response.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
}

async function sha256(value: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), (byte) =>
    byte.toString(16).padStart(2, '0')
  ).join('');
}

function statusFor(notification: StoredNotification): RegistrationNotificationStatus {
  return {
    eventId: notification.eventId,
    type: notification.type,
    status: notification.status,
    attempts: notification.attempts,
    createdAt: notification.createdAt,
    ...(notification.lastAttemptAt === undefined
      ? {}
      : { lastAttemptAt: notification.lastAttemptAt }),
    ...(notification.sentAt === undefined ? {} : { sentAt: notification.sentAt }),
    ...(notification.lastError === undefined ? {} : { lastError: notification.lastError }),
  };
}

export class NotificationOutbox {
  private readonly now: () => number;
  private readonly deliver: NonNullable<OutboxDependencies['deliver']>;

  constructor(
    private readonly state: OutboxState,
    private readonly environment: OutboxEnvironment,
    dependencies: OutboxDependencies = {}
  ) {
    this.now = dependencies.now ?? Date.now;
    this.deliver =
      dependencies.deliver ??
      ((notification, env, clock) =>
        signAndSendAppsScriptNotification(notification, env, fetch, clock));
  }

  async fetch(request: Request): Promise<Response> {
    const { pathname, searchParams } = new URL(request.url);
    try {
      if (request.method === 'POST' && pathname === '/reserve') {
        return await this.reserve(request);
      }
      if (request.method === 'POST' && pathname === '/commit') {
        return await this.commit(request);
      }
      if (request.method === 'GET' && pathname === '/status') {
        const registrationId = searchParams.get('registrationId');
        if (!registrationId || !/^[A-Za-z0-9_-]{1,120}$/.test(registrationId)) {
          return response({ error: 'Registration ID is invalid.' }, 400);
        }
        return await this.getStatus(registrationId);
      }
      return response({ error: 'Not found.' }, 404);
    } catch (error) {
      if (error instanceof OutboxRequestError) {
        return response({ error: error.message }, error.status);
      }
      throw error;
    }
  }

  private async reserve(request: Request): Promise<Response> {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return response({ error: 'Request body must be valid JSON.' }, 400);
    }
    if (!isReservation(body)) {
      return response({ error: 'Registration notification reservation is invalid.' }, 400);
    }

    const idempotencyStorageKey = `idempotency:${await sha256(
      `${body.uid}:${body.idempotencyKey}`
    )}`;
    const result: ReservationResponse = await this.state.storage.transaction(async (transaction) => {
      const previous = await transaction.get<IdempotencyRecord>(idempotencyStorageKey);
      if (previous) {
        const existing = await transaction.get<StoredRegistration>(
          `registration:${previous.registrationId}`
        );
        if (!existing) {
          throw new OutboxRequestError('Stored idempotency record is incomplete.', 503);
        }
        if (previous.fingerprint !== body.fingerprint) {
          throw new OutboxRequestError(
            'This idempotency key was already used for different registration data.',
            409
          );
        }
        return { registrationId: previous.registrationId };
      }

      const createdAt = this.now();
      const candidateRecord = await transaction.get<StoredRegistration>(
        `registration:${body.candidateId}`
      );
      if (candidateRecord) {
        throw new OutboxRequestError('Registration ID is already reserved.', 409);
      }
      const record: StoredRegistration = {
        uid: body.uid,
        idempotencyKey: body.idempotencyKey,
        fingerprint: body.fingerprint,
        registrationId: body.candidateId,
        registration: body.registration,
        committed: false,
        createdAt,
        notifications: body.notifications.map((notification) => ({
          ...notification,
          status: 'waiting',
          attempts: 0,
          createdAt,
          nextAttemptAt: 0,
        })),
      };
      await transaction.put(idempotencyStorageKey, {
        registrationId: body.candidateId,
        fingerprint: body.fingerprint,
      } satisfies IdempotencyRecord);
      await transaction.put(`registration:${body.candidateId}`, record);
      return { registrationId: body.candidateId };
    });
    return response(result);
  }

  private async commit(request: Request): Promise<Response> {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return response({ error: 'Request body must be valid JSON.' }, 400);
    }
    if (
      !isRecord(body) ||
      typeof body.uid !== 'string' ||
      typeof body.idempotencyKey !== 'string'
    ) {
      return response({ error: 'Registration notification commit is invalid.' }, 400);
    }
    const idempotencyStorageKey = `idempotency:${await sha256(
      `${body.uid}:${body.idempotencyKey}`
    )}`;
    const registrationId = await this.state.storage.transaction(async (transaction) => {
      const mapping = await transaction.get<IdempotencyRecord>(idempotencyStorageKey);
      if (!mapping) throw new OutboxRequestError('Registration reservation was not found.', 404);
      const recordKey = `registration:${mapping.registrationId}`;
      const record = await transaction.get<StoredRegistration>(recordKey);
      if (!record || record.uid !== body.uid) {
        throw new OutboxRequestError('Registration reservation was not found.', 404);
      }
      if (!record.committed) {
        record.committed = true;
        record.notifications = record.notifications.map((notification) => ({
          ...notification,
          status: notification.status === 'waiting' ? 'pending' : notification.status,
          nextAttemptAt:
            notification.status === 'waiting' ? this.now() : notification.nextAttemptAt,
        }));
        await transaction.put(recordKey, record);
      }
      return record.registrationId;
    });
    await this.ensureAlarm(this.now() + 1000);
    return response({ queued: true, registrationId });
  }

  private async getStatus(registrationId: string): Promise<Response> {
    const record = await this.state.storage.get<StoredRegistration>(
      `registration:${registrationId}`
    );
    if (!record) return response({ error: 'Notification status was not found.' }, 404);
    return response({
      registrationId,
      notifications: record.notifications.map(statusFor),
    });
  }

  async alarm(): Promise<void> {
    const now = this.now();
    const records = await this.state.storage.list<StoredRegistration>({
      prefix: 'registration:',
    });
    let processed = 0;
    let earliestNextAttempt: number | null = null;

    for (const [key, record] of records) {
      if (!record.committed) continue;
      let updated = false;
      for (let index = 0; index < record.notifications.length; index += 1) {
        const notification = record.notifications[index];
        if (notification.status !== 'pending') continue;
        if (notification.nextAttemptAt > now) {
          earliestNextAttempt =
            earliestNextAttempt === null
              ? notification.nextAttemptAt
              : Math.min(earliestNextAttempt, notification.nextAttemptAt);
          continue;
        }

        notification.attempts += 1;
        notification.lastAttemptAt = now;
        updated = true;
        await this.state.storage.put(key, record);

        try {
          await this.deliver(notification, this.environment, this.now);
          notification.status = 'sent';
          notification.sentAt = this.now();
          delete notification.lastError;
        } catch (error) {
          const retryable =
            !(error instanceof AppsScriptDeliveryError) || error.retryable;
          notification.lastError =
            error instanceof Error ? error.message.slice(0, 300) : 'Email delivery failed.';
          if (
            !retryable ||
            notification.attempts >= MAX_ATTEMPTS ||
            this.now() - notification.createdAt >= MAX_RETRY_AGE_MS
          ) {
            notification.status = 'failed';
          } else {
            const delay = Math.min(60_000 * 2 ** (notification.attempts - 1), 60 * 60 * 1000);
            notification.nextAttemptAt = this.now() + delay;
            earliestNextAttempt =
              earliestNextAttempt === null
                ? notification.nextAttemptAt
                : Math.min(earliestNextAttempt, notification.nextAttemptAt);
          }
        }
        await this.state.storage.put(key, record);
        processed += 1;
        if (processed >= MAX_BATCH_SIZE) break;
      }
      if (updated && processed >= MAX_BATCH_SIZE) break;
    }

    if (processed >= MAX_BATCH_SIZE) {
      await this.ensureAlarm(this.now() + 1000);
    } else if (earliestNextAttempt !== null) {
      await this.ensureAlarm(earliestNextAttempt);
    }
  }

  private async ensureAlarm(time: number): Promise<void> {
    const currentAlarm = await this.state.storage.getAlarm();
    if (currentAlarm === null || currentAlarm > time) {
      await this.state.storage.setAlarm(time);
    }
  }
}
