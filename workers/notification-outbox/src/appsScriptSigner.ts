import type { RegistrationNotification } from '../../../functions/_lib/registrationEmailPayloads';

export interface AppsScriptEnvironment {
  APPS_SCRIPT_WEB_APP_URL: string;
  APPS_SCRIPT_HMAC_SECRET: string;
}

export class AppsScriptDeliveryError extends Error {
  constructor(
    message: string,
    readonly retryable: boolean
  ) {
    super(message);
    this.name = 'AppsScriptDeliveryError';
  }
}

function toHex(bytes: ArrayBuffer): string {
  return Array.from(new Uint8Array(bytes), (byte) =>
    byte.toString(16).padStart(2, '0')
  ).join('');
}

export async function signAndSendAppsScriptNotification(
  notification: RegistrationNotification,
  environment: AppsScriptEnvironment,
  fetcher: typeof fetch = fetch,
  now: () => number = Date.now
): Promise<void> {
  let endpoint: URL;
  try {
    endpoint = new URL(environment.APPS_SCRIPT_WEB_APP_URL);
  } catch {
    throw new AppsScriptDeliveryError('Apps Script endpoint is not configured correctly.', false);
  }
  if (
    endpoint.protocol !== 'https:' ||
    endpoint.hostname !== 'script.google.com' ||
    !environment.APPS_SCRIPT_HMAC_SECRET
  ) {
    throw new AppsScriptDeliveryError('Apps Script endpoint is not configured correctly.', false);
  }

  const timestamp = Math.floor(now() / 1000).toString();
  const payload = JSON.stringify({
    eventId: notification.eventId,
    registrationId: notification.registrationId,
    type: notification.type,
    recipient: notification.recipient,
    subject: notification.subject,
    text: notification.text,
    html: notification.html,
  });
  const canonical = `${timestamp}\n${notification.eventId}\n${payload}`;
  const signingKey = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(environment.APPS_SCRIPT_HMAC_SECRET),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = toHex(
    await crypto.subtle.sign('HMAC', signingKey, new TextEncoder().encode(canonical))
  );
  const body = JSON.stringify({
    timestamp,
    eventId: notification.eventId,
    payload,
    signature,
  });

  let response: Response;
  try {
    response = await fetcher(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new AppsScriptDeliveryError('Apps Script delivery request failed.', true);
  }

  if (!response.ok) {
    const retryable = response.status === 408 || response.status === 429 || response.status >= 500;
    throw new AppsScriptDeliveryError(
      `Apps Script returned HTTP ${response.status}.`,
      retryable
    );
  }

  let acknowledgement: unknown;
  try {
    acknowledgement = await response.json();
  } catch {
    throw new AppsScriptDeliveryError('Apps Script returned an invalid acknowledgement.', true);
  }
  if (
    typeof acknowledgement !== 'object' ||
    acknowledgement === null ||
    !('ok' in acknowledgement) ||
    acknowledgement.ok !== true ||
    !('eventId' in acknowledgement) ||
    acknowledgement.eventId !== notification.eventId
  ) {
    throw new AppsScriptDeliveryError('Apps Script did not confirm the event.', true);
  }
}
