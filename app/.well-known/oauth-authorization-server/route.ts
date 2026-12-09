import { NextResponse } from 'next/server';
import { SCOPES } from '@/lib/oauth';

/**
 * GET /.well-known/oauth-authorization-server (RFC 8414) — where everything is,
 * so the values for the Lumjha dashboard can be copied from one place.
 */
export async function GET(request: Request) {
  const base = (process.env.NLI_PUBLIC_URL || new URL(request.url).origin).replace(/\/+$/, '');
  return NextResponse.json(
    {
      issuer: base,
      authorization_endpoint: `${base}/oauth/authorize`,
      token_endpoint: `${base}/api/oauth/token`,
      userinfo_endpoint: `${base}/api/oauth/userinfo`,
      records_endpoint: `${base}/api/oauth/records`,
      scopes_supported: Object.keys(SCOPES),
      response_types_supported: ['code'],
      grant_types_supported: ['authorization_code', 'refresh_token'],
      code_challenge_methods_supported: ['S256'],
      token_endpoint_auth_methods_supported: ['client_secret_basic', 'client_secret_post'],
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
