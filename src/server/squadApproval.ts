import { applicationDefault, cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getDatabase } from 'firebase-admin/database';

const DEFAULT_PROJECT_ID = 'nexus-gaming-a23f6';
const DEFAULT_DATABASE_URL =
  'https://nexus-gaming-a23f6-default-rtdb.asia-southeast1.firebasedatabase.app';
const ADMIN_UID = process.env.FIREBASE_ADMIN_UID;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface SquadRegistration {
  status?: unknown;
  captainEmail?: unknown;
  email?: unknown;
  squadName?: unknown;
  approvalEmailStatus?: unknown;
  [key: string]: unknown;
}

export function isApprovalEmailClaimable(
  registration: SquadRegistration | null
): registration is SquadRegistration {
  return Boolean(
    registration &&
      registration.status === 'pending' &&
      registration.approvalEmailStatus === undefined
  );
}

interface ApprovalResponse {
  statusCode: number;
  body: { error?: string; message?: string; registrationApproved?: boolean };
}

function getAdminApp() {
  const existingApp = getApps()[0];
  if (existingApp) return existingApp;

  const projectId = process.env.FIREBASE_PROJECT_ID || DEFAULT_PROJECT_ID;
  const databaseURL = process.env.FIREBASE_DATABASE_URL || DEFAULT_DATABASE_URL;
  const serviceAccount = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  const credential = serviceAccount
    ? cert(JSON.parse(serviceAccount))
    : applicationDefault();

  return initializeApp({ credential, projectId, databaseURL });
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    };
    return entities[character];
  });
}

export function buildApprovalEmail(squadName: string) {
  const safeSquadName = escapeHtml(squadName);
  return {
    subject: `Congratulations! ${squadName.replace(/[\r\n]/g, ' ')} has been approved`,
    html: `<p>Congratulations!</p><p>Your squad, <strong>${safeSquadName}</strong>, has been <strong>Approved</strong> for the tournament.</p><p>We look forward to seeing your squad compete. Best of luck!</p>`,
    text: `Congratulations! Your squad, ${squadName}, has been Approved for the tournament. We look forward to seeing your squad compete. Best of luck!`,
  };
}

async function sendApprovalEmail(to: string, squadName: string): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;
  if (!apiKey || !from) {
    throw new Error('Email delivery is not configured on the backend.');
  }

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [to],
      ...buildApprovalEmail(squadName),
    }),
  });

  if (!response.ok) {
    throw new Error(`Email provider returned HTTP ${response.status}.`);
  }
}

function response(
  statusCode: number,
  body: ApprovalResponse['body']
): ApprovalResponse {
  return { statusCode, body };
}

export async function approveSquadRegistration(
  registrationId: string,
  idToken: string
): Promise<ApprovalResponse> {
  if (!registrationId || registrationId.length > 120 || /[.#$\/\[\]]/.test(registrationId)) {
    return response(400, { error: 'Invalid registration ID.' });
  }
  if (!idToken) {
    return response(401, { error: 'Authentication is required.' });
  }
  if (!ADMIN_UID) {
    console.error('Squad approval is unavailable: FIREBASE_ADMIN_UID is not configured.');
    return response(500, { error: 'Squad approval is not configured.' });
  }

  let firebaseApp;
  try {
    firebaseApp = getAdminApp();
  } catch (error) {
    console.error(
      'Squad approval Firebase initialization failed:',
      error instanceof Error ? error.name : 'UnknownError'
    );
    return response(500, { error: 'Squad approval is not configured correctly.' });
  }

  let decodedToken;
  try {
    decodedToken = await getAuth(firebaseApp).verifyIdToken(idToken, true);
  } catch (error) {
    console.error(
      'Squad approval authentication failed:',
      error instanceof Error ? error.name : 'UnknownError'
    );
    return response(401, { error: 'Authentication could not be verified.' });
  }

  if (decodedToken.uid !== ADMIN_UID) {
    return response(403, { error: 'Verified admin access is required.' });
  }

  if (!process.env.RESEND_API_KEY || !process.env.RESEND_FROM_EMAIL) {
    return response(503, { error: 'Squad approval email delivery is not configured.' });
  }

  const registrationsRef = getDatabase(firebaseApp).ref(`registrations/${registrationId}`);
  let transaction;
  try {
    transaction = await registrationsRef.transaction((current: SquadRegistration | null) => {
      if (!isApprovalEmailClaimable(current)) return;

      const captainEmail =
        typeof current.captainEmail === 'string' ? current.captainEmail.trim() : '';
      if (!EMAIL_PATTERN.test(captainEmail)) return;

      return {
        ...current,
        status: 'approved',
        approvalEmailStatus: 'sending',
        approvalEmailAttemptedAt: Date.now(),
      };
    });
  } catch (error) {
    console.error(
      'Squad approval transaction failed:',
      error instanceof Error ? error.name : 'UnknownError'
    );
    return response(500, { error: 'Could not update the registration.' });
  }

  if (!transaction.committed) {
    const current = transaction.snapshot.val() as SquadRegistration | null;
    const captainEmail =
      typeof current?.captainEmail === 'string' ? current.captainEmail.trim() : '';
    if (current?.status === 'pending' && !EMAIL_PATTERN.test(captainEmail)) {
      return response(409, {
        error: 'This registration has no valid captain email address.',
      });
    }
    if (!current) return response(404, { error: 'Registration not found.' });
    return response(200, {
      message: current.approvalEmailStatus !== undefined
        ? 'This registration has already been approved or its email was already attempted.'
        : 'This registration is no longer pending.',
      registrationApproved: current.status === 'approved',
    });
  }

  const approvedRegistration = transaction.snapshot.val() as SquadRegistration;
  const captainEmail = String(approvedRegistration.captainEmail).trim();
  const squadName =
    typeof approvedRegistration.squadName === 'string'
      ? approvedRegistration.squadName
      : 'Your squad';

  try {
    await sendApprovalEmail(captainEmail, squadName);
    await registrationsRef.update({
      approvalEmailStatus: 'sent',
      approvalEmailSentAt: Date.now(),
    });
    return response(200, {
      message: 'Squad approved and the captain has been emailed.',
      registrationApproved: true,
    });
  } catch (error) {
    console.error(
      'Squad approval email delivery failed:',
      error instanceof Error ? error.message : 'UnknownError'
    );
    try {
      await registrationsRef.update({
        approvalEmailStatus: 'failed',
        approvalEmailFailedAt: Date.now(),
      });
    } catch (updateError) {
      console.error(
        'Could not record squad approval email failure:',
        updateError instanceof Error ? updateError.name : 'UnknownError'
      );
    }
    return response(502, {
      error: 'Squad approved, but the confirmation email could not be sent.',
      registrationApproved: true,
    });
  }
}
