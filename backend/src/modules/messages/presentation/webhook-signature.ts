import { createHmac, timingSafeEqual } from 'node:crypto';

const SIGNATURE_PATTERN = /^sha256=([0-9a-f]{64})$/i;

/**
 * Verifies `X-Signature: sha256=<hex HMAC-SHA256 of the raw body>`.
 * Constant-time comparison, so the check leaks no timing information about the secret.
 */
export function isValidWebhookSignature(
  rawBody: Buffer,
  header: string | undefined,
  secret: string,
): boolean {
  const match = header ? SIGNATURE_PATTERN.exec(header.trim()) : null;
  if (!match?.[1]) {
    return false;
  }
  const expected = createHmac('sha256', secret).update(rawBody).digest();
  const provided = Buffer.from(match[1], 'hex');
  return provided.length === expected.length && timingSafeEqual(provided, expected);
}

export function signWebhookBody(rawBody: string | Buffer, secret: string): string {
  return `sha256=${createHmac('sha256', secret).update(rawBody).digest('hex')}`;
}
