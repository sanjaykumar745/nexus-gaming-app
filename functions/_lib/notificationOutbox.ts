import type { RegistrationNotification } from './registrationEmailPayloads';
import type { TournamentRegistration } from '../../src/data/nexusData';

export interface NotificationOutboxBinding<Id = DurableObjectId> {
  idFromName(name: string): Id;
  get(id: Id): {
    fetch(request: Request): Promise<Response>;
  };
}

export interface NotificationOutboxEnvironment<Id = DurableObjectId> {
  NOTIFICATION_OUTBOX: NotificationOutboxBinding<Id>;
}

export class NotificationOutboxError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
    this.name = 'NotificationOutboxError';
  }
}

export interface RegistrationReservation {
  uid: string;
  idempotencyKey: string;
  fingerprint: string;
  candidateId: string;
  registration: TournamentRegistration;
  notifications: RegistrationNotification[];
}

async function callOutbox<Id>(
  environment: NotificationOutboxEnvironment<Id>,
  path: string,
  method: 'GET' | 'POST',
  body?: unknown
): Promise<unknown> {
  const namespaceId = environment.NOTIFICATION_OUTBOX.idFromName(
    'registration-notification-outbox'
  );
  const stub = environment.NOTIFICATION_OUTBOX.get(namespaceId);
  const url = new URL(path, 'https://notification-outbox.internal');
  const response = await stub.fetch(
    new Request(url, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  );

  let responseBody: unknown;
  try {
    responseBody = await response.json();
  } catch {
    throw new NotificationOutboxError(
      `Notification outbox returned an invalid response (${response.status}).`,
      response.status
    );
  }

  if (!response.ok) {
    const message =
      typeof responseBody === 'object' &&
      responseBody !== null &&
      'error' in responseBody &&
      typeof responseBody.error === 'string'
        ? responseBody.error
        : `Notification outbox request failed (${response.status}).`;
    throw new NotificationOutboxError(message, response.status);
  }
  return responseBody;
}

export function reserveRegistrationNotifications<Id>(
  environment: NotificationOutboxEnvironment<Id>,
  reservation: RegistrationReservation
): Promise<{ registrationId: string }> {
  return callOutbox(environment, '/reserve', 'POST', reservation).then((body) => {
    if (
      typeof body !== 'object' ||
      body === null ||
      !('registrationId' in body) ||
      typeof body.registrationId !== 'string'
    ) {
      throw new NotificationOutboxError('Notification outbox reservation response is invalid.', 502);
    }
    return { registrationId: body.registrationId };
  });
}

export function commitRegistrationNotifications<Id>(
  environment: NotificationOutboxEnvironment<Id>,
  uid: string,
  idempotencyKey: string
): Promise<{ queued: true }> {
  return callOutbox(environment, '/commit', 'POST', { uid, idempotencyKey }).then((body) => {
    if (typeof body !== 'object' || body === null || !('queued' in body) || body.queued !== true) {
      throw new NotificationOutboxError('Notification outbox commit response is invalid.', 502);
    }
    return { queued: true };
  });
}

export function getRegistrationNotificationStatus<Id>(
  environment: NotificationOutboxEnvironment<Id>,
  registrationId: string
): Promise<{ registrationId: string; notifications: RegistrationNotificationStatus[] }> {
  const query = new URLSearchParams({ registrationId });
  return callOutbox(environment, `/status?${query}`, 'GET').then((body) => {
    if (
      typeof body !== 'object' ||
      body === null ||
      !('registrationId' in body) ||
      body.registrationId !== registrationId ||
      !('notifications' in body) ||
      !Array.isArray(body.notifications) ||
      !body.notifications.every(isRegistrationNotificationStatus)
    ) {
      throw new NotificationOutboxError('Notification outbox status response is invalid.', 502);
    }
    return {
      registrationId,
      notifications: body.notifications,
    };
  });
}

export interface RegistrationNotificationStatus {
  eventId: string;
  type: RegistrationNotification['type'];
  status: 'waiting' | 'pending' | 'sent' | 'failed';
  attempts: number;
  createdAt: number;
  lastAttemptAt?: number;
  sentAt?: number;
  lastError?: string;
}

function isRegistrationNotificationStatus(
  value: unknown
): value is RegistrationNotificationStatus {
  if (typeof value !== 'object' || value === null) return false;
  if (
    !('eventId' in value) ||
    typeof value.eventId !== 'string' ||
    !('type' in value) ||
    (value.type !== 'registration-confirmation' && value.type !== 'new-registration-admin') ||
    !('status' in value) ||
    (value.status !== 'waiting' &&
      value.status !== 'pending' &&
      value.status !== 'sent' &&
      value.status !== 'failed') ||
    !('attempts' in value) ||
    typeof value.attempts !== 'number' ||
    !('createdAt' in value) ||
    typeof value.createdAt !== 'number'
  ) {
    return false;
  }
  return true;
}
