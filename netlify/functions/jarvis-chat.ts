import type { Handler } from '@netlify/functions';
import {
  allowJarvisRequest,
  generateJarvisReply,
  JarvisChatError,
} from '../../src/server/jarvisChat';

const JSON_HEADERS = {
  'Cache-Control': 'no-store',
  'Content-Type': 'application/json; charset=utf-8',
};
const MAX_BODY_BYTES = 32 * 1024;

function respond(statusCode: number, body: Record<string, string>) {
  return {
    statusCode,
    headers: JSON_HEADERS,
    body: JSON.stringify(body),
  };
}

const handler: Handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return {
      ...respond(405, { error: 'Method not allowed.' }),
      headers: { ...JSON_HEADERS, Allow: 'POST' },
    };
  }

  const clientIp = Object.entries(event.headers).find(
    ([name]) => name.toLowerCase() === 'x-nf-client-connection-ip'
  )?.[1];
  if (!allowJarvisRequest(clientIp ?? 'unknown')) {
    return respond(429, { error: 'Too many requests. Please wait a minute and try again.' });
  }

  const rawBody = event.body ?? '';
  let bodyText = rawBody;
  if (event.isBase64Encoded) {
    if (Buffer.byteLength(rawBody, 'base64') > MAX_BODY_BYTES) {
      return respond(413, { error: 'Request is too large.' });
    }
    bodyText = Buffer.from(rawBody, 'base64').toString('utf8');
  } else if (Buffer.byteLength(rawBody, 'utf8') > MAX_BODY_BYTES) {
    return respond(413, { error: 'Request is too large.' });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(bodyText) as unknown;
  } catch {
    return respond(400, { error: 'Request body must be valid JSON.' });
  }

  try {
    const reply = await generateJarvisReply(payload);
    return respond(200, { reply });
  } catch (error) {
    if (error instanceof JarvisChatError) {
      return respond(error.statusCode, { error: error.message });
    }
    console.error(
      'JARVIS Netlify Function failed:',
      error instanceof Error ? error.name : 'UnknownError'
    );
    return respond(500, { error: 'JARVIS could not answer right now. Please try again.' });
  }
};

export { handler };
