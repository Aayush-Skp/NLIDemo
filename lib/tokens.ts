import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Minimal HS256 JWTs on Node's crypto — enough for a demo identity server.
 *
 * Every kind shares one signer and is told apart by `typ`, so a customer token
 * can never be replayed as an OAuth access token, an authorization code as a
 * refresh token, and so on. The OAuth kinds also name their audience (the
 * client). Nothing is stored: this demo keeps no state (lib/oauth.ts).
 */
export type TokenType = 'customer' | 'access' | 'code' | 'refresh';

export interface TokenClaims {
  sub: string;
  typ: TokenType;
  email: string;
  iat: number;
  exp: number;
  iss: string;
  /** OAuth tokens and codes: the client they were issued to. */
  aud?: string;
  /** OAuth tokens and codes: space-separated scopes. */
  scope?: string;
  /** Authorization codes only: the redirect URI they were issued for. */
  ruri?: string;
  /** Authorization codes only: the PKCE S256 challenge to check the verifier against. */
  cch?: string;
}

const ISSUER = 'sample-nli';

function secret(): string {
  const value = process.env.NLI_JWT_SECRET;
  if (value && value.length >= 16) return value;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('NLI_JWT_SECRET must be set (16+ characters) in production.');
  }
  // Dev convenience only: a fixed secret so a restart does not sign everyone out.
  return 'sample-nli-dev-secret-do-not-use-in-production';
}

function b64url(input: Buffer | string): string {
  return Buffer.from(input).toString('base64url');
}

function sign(data: string): string {
  return createHmac('sha256', secret()).update(data).digest('base64url');
}

export function issueToken(
  claims: { sub: string; typ: TokenType; email: string; aud?: string; scope?: string; ruri?: string; cch?: string },
  ttlSeconds: number,
): { token: string; expiresAt: string } {
  const now = Math.floor(Date.now() / 1000);
  const payload: TokenClaims = { ...claims, iat: now, exp: now + ttlSeconds, iss: ISSUER };
  const head = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = b64url(JSON.stringify(payload));
  const token = `${head}.${body}.${sign(`${head}.${body}`)}`;
  return { token, expiresAt: new Date(payload.exp * 1000).toISOString() };
}

/** The claims of a valid, unexpired token of [type], or null. */
export function verifyToken(token: string | null | undefined, type: TokenType): TokenClaims | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [head, body, signature] = parts;

  const expected = Buffer.from(sign(`${head}.${body}`));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;

  try {
    const header = JSON.parse(Buffer.from(head, 'base64url').toString('utf8'));
    if (header?.alg !== 'HS256') return null;
    const claims = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as TokenClaims;
    if (claims.iss !== ISSUER || claims.typ !== type) return null;
    if (typeof claims.exp !== 'number' || claims.exp * 1000 <= Date.now()) return null;
    if (typeof claims.sub !== 'string' || !claims.sub) return null;
    return claims;
  } catch {
    return null;
  }
}

/** Customer token lifetime, from NLI_TOKEN_TTL_HOURS (default 12h). */
export function customerTokenTtlSeconds(): number {
  const hours = Number(process.env.NLI_TOKEN_TTL_HOURS);
  return Math.round((Number.isFinite(hours) && hours > 0 ? hours : 12) * 3600);
}

/** `Authorization: Bearer <token>` → token, or null. */
export function bearerToken(header: string | null): string | null {
  if (!header) return null;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match ? match[1].trim() : null;
}
