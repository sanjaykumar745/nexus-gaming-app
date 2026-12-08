import {
  FirebaseTokenVerificationUnavailableError,
  InvalidFirebaseTokenError,
  verifyFirebaseIdToken,
} from '../../../_lib/firebaseAuth';
import {
  getRegistrationNotificationStatus,
  NotificationOutboxError,
  type NotificationOutboxEnvironment,
} from '../../../_lib/notificationOutbox';

export interface AdminNotificationEnvironment<Id = DurableObjectId>
  extends NotificationOutboxEnvironment<Id> {
  FIREBASE_PROJECT_ID: string;
  FIREBASE_ADMIN_UID: string;
}

export interface AdminStatusDependencies {
  verifyToken?: typeof verifyFirebaseIdToken;
}

function jsonResponse(body: unknown, status: number): Response {
  return Response.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
}

function getBearerToken(request: Request): string | null {
  const authorization = request.headers.get('authorization');
  const match = authorization?.match(/^Bearer\s+(\S+)$/i);
  return match?.[1] ?? null;
}

export async function handleAdminNotificationStatus<Id>(
  request: Request,
  environment: AdminNotificationEnvironment<Id>,
  registrationId: unknown,
  dependencies: AdminStatusDependencies = {}
): Promise<Response> {
  if (
    !environment.FIREBASE_PROJECT_ID ||
    !environment.FIREBASE_ADMIN_UID ||
    !environment.NOTIFICATION_OUTBOX
  ) {
    return jsonResponse({ error: 'Notification status service is not configured.' }, 503);
  }

  const token = getBearerToken(request);
  if (!token) return jsonResponse({ error: 'Firebase sign-in is required.' }, 401);

  try {
    const verifyToken = dependencies.verifyToken ?? verifyFirebaseIdToken;
    const identity = await verifyToken(token, environment.FIREBASE_PROJECT_ID);
    if (identity.uid !== environment.FIREBASE_ADMIN_UID) {
      return jsonResponse({ error: 'Admin access is required.' }, 403);
    }
  } catch (error) {
    if (error instanceof InvalidFirebaseTokenError) {
      return jsonResponse({ error: error.message }, 401);
    }
    if (error instanceof FirebaseTokenVerificationUnavailableError) {
      return jsonResponse({ error: error.message }, 503);
    }
    throw error;
  }

  if (
    typeof registrationId !== 'string' ||
    !/^[A-Za-z0-9_-]{1,120}$/.test(registrationId)
  ) {
    return jsonResponse({ error: 'Registration ID is invalid.' }, 400);
  }

  try {
    return jsonResponse(
      await getRegistrationNotificationStatus(environment, registrationId),
      200
    );
  } catch (error) {
    if (error instanceof NotificationOutboxError) {
      return jsonResponse({ error: error.message }, error.status);
    }
    throw error;
  }
}

export const onRequestGet: PagesFunction<AdminNotificationEnvironment> = ({
  request,
  env,
  params,
}) => handleAdminNotificationStatus(request, env, params.registrationId);
