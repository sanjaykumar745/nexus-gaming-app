import { decodeProtectedHeader, errors, importX509, jwtVerify } from 'jose';

const FIREBASE_CERTIFICATES_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

interface CertificateCache {
  certificates: Record<string, string>;
  expiresAt: number;
}

export interface FirebaseTokenVerifierDependencies {
  fetcher?: typeof fetch;
  importCertificate?: (certificate: string) => Promise<CryptoKey>;
}

export interface FirebaseIdentity {
  uid: string;
  email?: string;
  emailVerified?: boolean;
}

export class InvalidFirebaseTokenError extends Error {
  constructor() {
    super('The Firebase ID token is invalid or expired.');
    this.name = 'InvalidFirebaseTokenError';
  }
}

export class FirebaseTokenVerificationUnavailableError extends Error {
  constructor() {
    super('Firebase token verification is temporarily unavailable.');
    this.name = 'FirebaseTokenVerificationUnavailableError';
  }
}

let certificateCache: CertificateCache | undefined;

function isCertificateMap(value: unknown): value is Record<string, string> {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    Object.values(value).every((certificate) => typeof certificate === 'string')
  );
}

async function loadCertificates(
  forceRefresh = false,
  fetcher: typeof fetch = fetch
): Promise<Record<string, string>> {
  if (!forceRefresh && certificateCache && certificateCache.expiresAt > Date.now()) {
    return certificateCache.certificates;
  }

  let response: Response;
  try {
    response = await fetcher(FIREBASE_CERTIFICATES_URL, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new FirebaseTokenVerificationUnavailableError();
  }

  if (!response.ok) {
    throw new FirebaseTokenVerificationUnavailableError();
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new FirebaseTokenVerificationUnavailableError();
  }

  if (!isCertificateMap(body) || Object.keys(body).length === 0) {
    throw new FirebaseTokenVerificationUnavailableError();
  }

  const maxAgeMatch = response.headers.get('cache-control')?.match(/max-age=(\d+)/i);
  const maxAgeSeconds = maxAgeMatch ? Number(maxAgeMatch[1]) : 300;
  certificateCache = {
    certificates: body,
    expiresAt: Date.now() + Math.min(3600, Math.max(60, maxAgeSeconds)) * 1000,
  };
  return body;
}

export async function verifyFirebaseIdToken(
  token: string,
  projectId: string,
  dependencies: FirebaseTokenVerifierDependencies = {}
): Promise<FirebaseIdentity> {
  if (!token || token.length > 8192 || !projectId) {
    throw new InvalidFirebaseTokenError();
  }

  let kid: string;
  try {
    const header = decodeProtectedHeader(token);
    if (header.alg !== 'RS256' || typeof header.kid !== 'string') {
      throw new InvalidFirebaseTokenError();
    }
    kid = header.kid;
  } catch (error) {
    if (error instanceof InvalidFirebaseTokenError) throw error;
    if (error instanceof errors.JOSEError || error instanceof TypeError) {
      throw new InvalidFirebaseTokenError();
    }
    throw error;
  }

  const certificateFetcher = dependencies.fetcher ?? fetch;
  let certificates = await loadCertificates(false, certificateFetcher);
  if (!certificates[kid]) {
    certificates = await loadCertificates(true, certificateFetcher);
  }
  const certificate = certificates[kid];
  if (!certificate) {
    throw new InvalidFirebaseTokenError();
  }

  let publicKey: CryptoKey;
  try {
    publicKey = dependencies.importCertificate
      ? await dependencies.importCertificate(certificate)
      : await importX509(certificate, 'RS256');
  } catch {
    throw new FirebaseTokenVerificationUnavailableError();
  }

  let payload: Awaited<ReturnType<typeof jwtVerify>>['payload'];
  try {
    ({ payload } = await jwtVerify(token, publicKey, {
      algorithms: ['RS256'],
      audience: projectId,
      issuer: `https://securetoken.google.com/${projectId}`,
    }));
  } catch (error) {
    if (error instanceof errors.JOSEError || error instanceof TypeError) {
      throw new InvalidFirebaseTokenError();
    }
    throw error;
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  if (
    typeof payload.sub !== 'string' ||
    payload.sub.length === 0 ||
    payload.sub.length > 128 ||
    typeof payload.exp !== 'number' ||
    typeof payload.iat !== 'number' ||
    payload.iat > nowSeconds + 300
  ) {
    throw new InvalidFirebaseTokenError();
  }

  return {
    uid: payload.sub,
    ...(typeof payload.email === 'string' ? { email: payload.email } : {}),
    ...(typeof payload.email_verified === 'boolean'
      ? { emailVerified: payload.email_verified }
      : {}),
  };
}
