import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import net from 'node:net';
import { findCustomerById, readDb, writeDb } from './db';
import { bearerToken, issueToken, verifyToken } from './tokens';
import type { Customer, Db, OAuthGrant, OAuthStore } from './types';

/**
 * This server as an OAuth 2.0 authorization server (RFC 6749 + PKCE, RFC 7636),
 * with ONE registered client: Lumjha.
 *
 *   1. Lumjha sends the customer's browser to /oauth/authorize. They sign in
 *      HERE (Lumjha never sees the password) and approve what Lumjha may read.
 *   2. We send the browser back to Lumjha's registered callback with a
 *      one-time code (5 minutes, single use, bound to the PKCE challenge).
 *   3. Lumjha redeems it at /api/oauth/token with its client secret and PKCE
 *      verifier, and gets a 10-minute access token plus a refresh token.
 *   4. With the access token it reads /api/oauth/userinfo (who) and
 *      /api/oauth/records (their policies) — nothing else.
 *
 * Refresh tokens rotate on every use. A superseded one coming back means it
 * was copied, so the whole grant is revoked (OAuth 2.0 Security BCP §4.14).
 * Access tokens name their grant, so revoking a grant (admin "Revoke", a
 * password change, deleting the customer) stops them at once, not when they
 * expire.
 */

export const ACCESS_TOKEN_TTL_SECONDS = 10 * 60;
const CODE_TTL_MS = 5 * 60 * 1000;
const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_GRANTS_PER_CUSTOMER = 5;
const MAX_PREVIOUS_HASHES = 20;

/** What a client may ask for. `profile`: name and email. `policies:read`: the policy records. */
export const SCOPES: Record<string, string> = {
  profile: 'Your name and email address',
  'policies:read': 'Your policies: plans, premiums, due and expiry dates, nominees',
};
const DEFAULT_SCOPE = 'profile';

/** The path Lumjha's backend receives the customer on (backend EndUserAuthController). */
const LUMJHA_CALLBACK_PATH = '/api/end-user-auth/callback';

// ── Client registration (environment) ───────────────────────────────────────

export interface OAuthClient {
  clientId: string;
  clientSecret: string;
  redirectUris: string[];
}

/** The registered client, or null when NLI_OAUTH_CLIENT_SECRET is not set (OAuth off). */
export function oauthClient(): OAuthClient | null {
  const clientSecret = (process.env.NLI_OAUTH_CLIENT_SECRET || '').trim();
  if (clientSecret.length < 24) return null;
  return {
    clientId: (process.env.NLI_OAUTH_CLIENT_ID || 'lumjha').trim(),
    clientSecret,
    redirectUris: (process.env.NLI_OAUTH_REDIRECT_URIS || '')
      .split(/[\s,]+/)
      .map((u) => u.trim())
      .filter(Boolean),
  };
}

function isLocalHost(hostname: string): boolean {
  const host = hostname.replace(/^\[|\]$/g, '');
  if (host === 'localhost' || host.endsWith('.local')) return true;
  if (!net.isIP(host)) return false;
  return /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host) || host === '::1';
}

/**
 * Exact match against NLI_OAUTH_REDIRECT_URIS. Outside production, a Lumjha
 * backend on this machine or the local network is accepted too (its address
 * follows the Mac's Wi-Fi IP) — on the exact callback path only.
 */
export function redirectUriAllowed(client: OAuthClient, uri: string): boolean {
  if (client.redirectUris.includes(uri)) return true;
  if (process.env.NODE_ENV === 'production') return false;
  try {
    const u = new URL(uri);
    return (
      (u.protocol === 'http:' || u.protocol === 'https:') &&
      isLocalHost(u.hostname) &&
      u.pathname === LUMJHA_CALLBACK_PATH &&
      !u.search &&
      !u.hash &&
      !u.username &&
      !u.password
    );
  } catch {
    return false;
  }
}

// ── Small helpers ───────────────────────────────────────────────────────────

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');
const randomToken = (bytes = 32) => randomBytes(bytes).toString('base64url');

/** Constant-time comparison of two secrets of any length. */
function sameSecret(a: string, b: string): boolean {
  return timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());
}

const PKCE_CHALLENGE = /^[A-Za-z0-9_-]{43}$/;
const PKCE_VERIFIER = /^[A-Za-z0-9\-._~]{43,128}$/;

function store(db: Db): OAuthStore {
  if (!db.oauth) db.oauth = { codes: [], grants: [] };
  return db.oauth;
}

/** Drop expired codes and grants (and grants of customers who no longer exist). */
function prune(db: Db): OAuthStore {
  const s = store(db);
  const now = Date.now();
  const customers = new Set(db.customers.map((c) => c.id));
  s.codes = s.codes.filter((c) => Date.parse(c.expiresAt) > now);
  s.grants = s.grants.filter((g) => Date.parse(g.expiresAt) > now && customers.has(g.customerId));
  return s;
}

// ── Authorization request (the /oauth/authorize page and its form) ──────────

export interface AuthorizeRequest {
  clientId: string;
  redirectUri: string;
  scope: string;
  state: string;
  codeChallenge: string;
}

export type AuthorizeCheck =
  | { ok: true; request: AuthorizeRequest }
  /** Not safe to redirect (unknown client or redirect URI): show this on the page. */
  | { ok: false; fatal: string }
  /** Tell the client: redirect here. */
  | { ok: false; redirect: string };

export const AUTHORIZE_PARAMS = [
  'response_type',
  'client_id',
  'redirect_uri',
  'scope',
  'state',
  'code_challenge',
  'code_challenge_method',
] as const;

export function redirectWith(redirectUri: string, params: Record<string, string>): string {
  const url = new URL(redirectUri);
  for (const [key, value] of Object.entries(params)) if (value) url.searchParams.set(key, value);
  return url.toString();
}

/**
 * Checks an authorization request in the order RFC 6749 §4.1.2.1 asks: the
 * client and redirect URI first (an error there is shown, never redirected, so
 * this server can't be used as an open redirector), then everything else
 * (reported back to the client's redirect URI).
 */
export function checkAuthorizeRequest(get: (name: string) => string | null | undefined): AuthorizeCheck {
  const client = oauthClient();
  if (!client) return { ok: false, fatal: 'Sign-in with NLI is not set up on this server yet (NLI_OAUTH_CLIENT_SECRET).' };

  const clientId = get('client_id') || '';
  const redirectUri = get('redirect_uri') || '';
  if (!clientId || !sameSecret(clientId, client.clientId)) return { ok: false, fatal: 'Unknown application.' };
  if (!redirectUri || redirectUri.length > 500 || !redirectUriAllowed(client, redirectUri)) {
    return { ok: false, fatal: 'This application asked to come back to an address NLI does not know.' };
  }

  const state = get('state') || '';
  const fail = (error: string, description: string): AuthorizeCheck => ({
    ok: false,
    redirect: redirectWith(redirectUri, { error, error_description: description, state: state.slice(0, 500) }),
  });

  if (get('response_type') !== 'code') return fail('unsupported_response_type', 'Only response_type=code is supported');
  if (!state || state.length > 500) return fail('invalid_request', 'state is required');
  const codeChallenge = get('code_challenge') || '';
  if (get('code_challenge_method') !== 'S256' || !PKCE_CHALLENGE.test(codeChallenge)) {
    return fail('invalid_request', 'PKCE with code_challenge_method=S256 is required');
  }
  const requested = (get('scope') || DEFAULT_SCOPE).split(/\s+/).filter(Boolean);
  if (!requested.length || requested.some((s) => !(s in SCOPES))) return fail('invalid_scope', 'Unknown scope');
  const scope = [...new Set(requested)].join(' ');

  return { ok: true, request: { clientId: client.clientId, redirectUri, scope, state, codeChallenge } };
}

/** The customer approved: a one-time code for the client. */
export function issueAuthorizationCode(request: AuthorizeRequest, customer: Customer): string {
  const code = randomToken();
  const db = readDb();
  prune(db).codes.push({
    codeHash: sha256(code),
    clientId: request.clientId,
    redirectUri: request.redirectUri,
    customerId: customer.id,
    scope: request.scope,
    codeChallenge: request.codeChallenge,
    expiresAt: new Date(Date.now() + CODE_TTL_MS).toISOString(),
  });
  writeDb(db);
  return code;
}

// ── Token endpoint ──────────────────────────────────────────────────────────

export class OAuthError extends Error {
  constructor(
    readonly error: string,
    readonly description: string,
    readonly status = 400,
  ) {
    super(description);
    this.name = 'OAuthError';
  }
}

/**
 * The client's credentials: HTTP Basic (client_secret_basic, the form-encoded
 * id and secret per RFC 6749 §2.3.1) or, failing that, the body
 * (client_secret_post).
 */
export function authenticateClient(authorization: string | null, form: URLSearchParams): OAuthClient {
  const client = oauthClient();
  if (!client) throw new OAuthError('server_error', 'OAuth is not configured on this server', 503);

  let id = '';
  let secret = '';
  const basic = /^Basic\s+(.+)$/i.exec((authorization || '').trim());
  if (basic) {
    const decoded = Buffer.from(basic[1], 'base64').toString('utf8');
    const colon = decoded.indexOf(':');
    try {
      id = decodeURIComponent(decoded.slice(0, Math.max(colon, 0)).replace(/\+/g, ' '));
      secret = decodeURIComponent(decoded.slice(colon + 1).replace(/\+/g, ' '));
    } catch {
      id = secret = '';
    }
  } else {
    id = form.get('client_id') || '';
    secret = form.get('client_secret') || '';
  }
  // Both compared every time, so a wrong id and a wrong secret take the same time.
  const idOk = sameSecret(id, client.clientId);
  const secretOk = sameSecret(secret, client.clientSecret);
  if (!idOk || !secretOk) throw new OAuthError('invalid_client', 'Client authentication failed', 401);
  return client;
}

export interface TokenResponse {
  access_token: string;
  token_type: 'Bearer';
  expires_in: number;
  refresh_token: string;
  scope: string;
}

function accessTokenFor(customer: Customer, grant: OAuthGrant): string {
  return issueToken(
    { sub: customer.id, typ: 'access', email: customer.email, aud: grant.clientId, scope: grant.scope, gid: grant.id },
    ACCESS_TOKEN_TTL_SECONDS,
  ).token;
}

/** grant_type=authorization_code */
export function redeemAuthorizationCode(client: OAuthClient, form: URLSearchParams): TokenResponse {
  const code = form.get('code') || '';
  const redirectUri = form.get('redirect_uri') || '';
  const verifier = form.get('code_verifier') || '';
  if (!code || !redirectUri || !PKCE_VERIFIER.test(verifier)) {
    throw new OAuthError('invalid_request', 'code, redirect_uri and a PKCE code_verifier are required');
  }

  const db = readDb();
  const s = prune(db);
  const index = s.codes.findIndex((c) => c.codeHash === sha256(code));
  const entry = index >= 0 ? s.codes[index] : null;
  // Single use: gone the moment it is presented, whatever happens next.
  if (index >= 0) s.codes.splice(index, 1);
  writeDb(db);

  const challenge = createHash('sha256').update(verifier).digest('base64url');
  if (
    !entry ||
    entry.clientId !== client.clientId ||
    entry.redirectUri !== redirectUri ||
    !sameSecret(challenge, entry.codeChallenge)
  ) {
    throw new OAuthError('invalid_grant', 'The code is invalid, expired or already used');
  }
  const customer = findCustomerById(entry.customerId);
  if (!customer) throw new OAuthError('invalid_grant', 'The customer no longer exists');

  const refreshToken = randomToken();
  const now = new Date();
  const grant: OAuthGrant = {
    id: randomToken(12),
    customerId: customer.id,
    clientId: client.clientId,
    scope: entry.scope,
    refreshHash: sha256(refreshToken),
    previousHashes: [],
    createdAt: now.toISOString(),
    lastUsedAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + REFRESH_TTL_MS).toISOString(),
  };
  const fresh = readDb();
  const grants = prune(fresh).grants;
  grants.push(grant);
  // Keep the newest few per customer: each sign-in on a new phone adds one.
  const mine = grants
    .filter((g) => g.customerId === customer.id && g.clientId === client.clientId)
    .sort((a, b) => a.lastUsedAt.localeCompare(b.lastUsedAt));
  const drop = new Set(mine.slice(0, Math.max(0, mine.length - MAX_GRANTS_PER_CUSTOMER)).map((g) => g.id));
  fresh.oauth!.grants = grants.filter((g) => !drop.has(g.id));
  writeDb(fresh);

  return {
    access_token: accessTokenFor(customer, grant),
    token_type: 'Bearer',
    expires_in: ACCESS_TOKEN_TTL_SECONDS,
    refresh_token: refreshToken,
    scope: grant.scope,
  };
}

/** grant_type=refresh_token — rotates the refresh token; a superseded one revokes the grant. */
export function redeemRefreshToken(client: OAuthClient, form: URLSearchParams): TokenResponse {
  const presented = form.get('refresh_token') || '';
  if (!presented || presented.length > 200) throw new OAuthError('invalid_request', 'refresh_token is required');
  const hash = sha256(presented);

  const db = readDb();
  const s = prune(db);
  const grant = s.grants.find((g) => g.refreshHash === hash && g.clientId === client.clientId);
  if (!grant) {
    const replayed = s.grants.find((g) => g.previousHashes.includes(hash));
    if (replayed) {
      s.grants = s.grants.filter((g) => g.id !== replayed.id);
      writeDb(db);
      console.warn(`[sample-nli] refresh token reuse for ${replayed.customerId}: grant ${replayed.id} revoked`);
    }
    throw new OAuthError('invalid_grant', 'The refresh token is invalid, expired or revoked');
  }
  const customer = findCustomerById(grant.customerId);
  if (!customer) throw new OAuthError('invalid_grant', 'The customer no longer exists');

  // A narrower scope may be asked for, never a wider one (RFC 6749 §6).
  const asked = (form.get('scope') || '').split(/\s+/).filter(Boolean);
  const granted = grant.scope.split(' ');
  if (asked.some((x) => !granted.includes(x))) throw new OAuthError('invalid_scope', 'Scope exceeds the original grant');

  const refreshToken = randomToken();
  const now = new Date();
  grant.previousHashes = [grant.refreshHash, ...grant.previousHashes].slice(0, MAX_PREVIOUS_HASHES);
  grant.refreshHash = sha256(refreshToken);
  grant.lastUsedAt = now.toISOString();
  grant.expiresAt = new Date(now.getTime() + REFRESH_TTL_MS).toISOString();
  writeDb(db);

  return {
    access_token: accessTokenFor(customer, grant),
    token_type: 'Bearer',
    expires_in: ACCESS_TOKEN_TTL_SECONDS,
    refresh_token: refreshToken,
    scope: grant.scope,
  };
}

// ── Resource endpoints ──────────────────────────────────────────────────────

/**
 * The customer behind `Authorization: Bearer <access token>`, when the token
 * is ours, for our client, carries [scope], and its grant still stands.
 */
export function requireAccess(
  request: Request,
  scope?: string,
): { customer: Customer; scope: string } | { status: number; error: string } {
  const client = oauthClient();
  if (!client) return { status: 503, error: 'server_error' };
  const claims = verifyToken(bearerToken(request.headers.get('authorization')), 'access');
  if (!claims || claims.aud !== client.clientId || !claims.gid) return { status: 401, error: 'invalid_token' };
  const db = readDb();
  const grant = prune(db).grants.find((g) => g.id === claims.gid && g.customerId === claims.sub);
  if (!grant) return { status: 401, error: 'invalid_token' };
  const granted = (claims.scope || '').split(' ');
  if (scope && !granted.includes(scope)) return { status: 403, error: 'insufficient_scope' };
  const customer = db.customers.find((c) => c.id === claims.sub);
  if (!customer) return { status: 401, error: 'invalid_token' };
  return { customer, scope: claims.scope || '' };
}

// ── Admin ───────────────────────────────────────────────────────────────────

export interface GrantSummary {
  id: string;
  scope: string;
  createdAt: string;
  lastUsedAt: string;
  expiresAt: string;
}

export function grantsFor(customerId: string): GrantSummary[] {
  const db = readDb();
  return prune(db)
    .grants.filter((g) => g.customerId === customerId)
    .map(({ id, scope, createdAt, lastUsedAt, expiresAt }) => ({ id, scope, createdAt, lastUsedAt, expiresAt }))
    .sort((a, b) => b.lastUsedAt.localeCompare(a.lastUsedAt));
}

/**
 * Revoke everything a customer approved: their codes and grants. Lumjha finds
 * out at its next renewal (within 15 minutes) and signs them out there.
 */
export function revokeCustomer(customerId: string, db: Db = readDb(), save = true): number {
  const s = prune(db);
  const before = s.grants.length;
  s.grants = s.grants.filter((g) => g.customerId !== customerId);
  s.codes = s.codes.filter((c) => c.customerId !== customerId);
  if (save) writeDb(db);
  return before - s.grants.length;
}
