import type { Handler } from '@netlify/functions';
import { approveSquadRegistration } from '../../src/server/squadApproval';

const JSON_HEADERS = {
  'Cache-Control': 'no-store',
  'Content-Type': 'application/json; charset=utf-8',
};

const handler: Handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      headers: { ...JSON_HEADERS, Allow: 'POST' },
      body: JSON.stringify({ error: 'Method not allowed.' }),
    };
  }

  let body: unknown;
  try {
    body = JSON.parse(event.body ?? '');
  } catch {
    return {
      statusCode: 400,
      headers: JSON_HEADERS,
      body: JSON.stringify({ error: 'Request body must be valid JSON.' }),
    };
  }

  const registrationId =
    typeof body === 'object' && body !== null && 'registrationId' in body
      ? (body as { registrationId?: unknown }).registrationId
      : undefined;
  if (typeof registrationId !== 'string') {
    return {
      statusCode: 400,
      headers: JSON_HEADERS,
      body: JSON.stringify({ error: 'A registration ID is required.' }),
    };
  }

  const authorization = Object.entries(event.headers).find(
    ([name]) => name.toLowerCase() === 'authorization'
  )?.[1];
  const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1] ?? '';
  const result = await approveSquadRegistration(registrationId, token);
  return {
    statusCode: result.statusCode,
    headers: JSON_HEADERS,
    body: JSON.stringify(result.body),
  };
};

export { handler };
