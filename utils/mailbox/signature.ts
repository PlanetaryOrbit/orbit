import crypto from 'crypto';

const SECRET_PREFIX = 'whsec_';
const TOLERANCE_SECONDS = 5 * 60;
const SIGNATURE_PATTERN = /v1,\s*([A-Za-z0-9+/=]+)/g;

export interface WebhookHeaders {
  id: string | undefined;
  timestamp: string | undefined;
  signature: string | undefined;
}

function signingKey(secret: string): Buffer {
  const encoded = secret.startsWith(SECRET_PREFIX) ? secret.slice(SECRET_PREFIX.length) : secret;
  return Buffer.from(encoded, 'base64');
}

function matches(expected: Buffer, candidate: string): boolean {
  const actual = Buffer.from(candidate, 'base64');
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

export function verifyWebhookSignature(
  secret: string,
  headers: WebhookHeaders,
  body: Buffer,
): boolean {
  const { id, timestamp, signature } = headers;
  if (!id || !timestamp || !signature) return false;

  const issuedAt = Number.parseInt(timestamp, 10);
  if (!Number.isFinite(issuedAt)) return false;
  if (Math.abs(Date.now() / 1000 - issuedAt) > TOLERANCE_SECONDS) return false;

  const expected = crypto
    .createHmac('sha256', signingKey(secret))
    .update(`${id}.${timestamp}.`)
    .update(body)
    .digest();

  return Array.from(signature.matchAll(SIGNATURE_PATTERN)).some(([, value]) =>
    matches(expected, value),
  );
}
