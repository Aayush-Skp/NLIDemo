import { DEMO_LOGINS, DEMO_PASSWORD } from '@/data/seed';
import { oauthClient } from '@/lib/oauth';

export const dynamic = 'force-dynamic';

const ENDPOINTS: Array<{ method: string; path: string; auth: string; what: string }> = [
  { method: 'POST', path: '/api/auth/login', auth: '—', what: '{ email, password } → customer token + profile + policies' },
  { method: 'GET', path: '/api/auth/verify', auth: 'Bearer token', what: 'Is this token valid, and whose is it? (also POST { token })' },
  { method: 'GET', path: '/api/me', auth: 'Bearer token', what: 'Profile and policies with status: active / expiring_soon / expired' },
  { method: 'GET', path: '/oauth/authorize', auth: '— (browser)', what: 'OAuth 2.0 sign-in + consent page (code flow, PKCE S256 required)' },
  { method: 'POST', path: '/api/oauth/token', auth: 'Client secret (Basic)', what: 'authorization_code / refresh_token (rotating) → 10-min access token' },
  { method: 'GET', path: '/api/oauth/userinfo', auth: 'Access token', what: '{ sub: customer ID, name, email } (scope profile)' },
  { method: 'GET', path: '/api/oauth/records', auth: 'Access token', what: 'The signed-in customer’s own policy records (scope policies:read)' },
  { method: 'GET', path: '/.well-known/oauth-authorization-server', auth: '—', what: 'Endpoint metadata (RFC 8414)' },
];

export default function Home() {
  const oauthReady = oauthClient() !== null;
  return (
    <main className="page">
      <h1>NLI Demo Server</h1>
      <p className="lede">
        A stand-in for an insurer’s customer system. It is an OAuth 2.0 provider: customers sign in here, approve what
        Lumjha may read, and Lumjha’s one shared NLI assistant reads each customer’s own policies with their permission.
        Every name and number here is made up.
      </p>

      {!oauthReady && (
        <div className="banner">
          OAuth is off — set <code>NLI_OAUTH_CLIENT_SECRET</code> (24+ characters) in{' '}
          <code>apps/sampleNLI/.env.local</code> and restart, then put the same secret in the Lumjha dashboard.
        </div>
      )}

      <h2>Demo customers</h2>
      <div className="card">
        <table>
          <thead>
            <tr>
              <th>Customer</th>
              <th>Email</th>
              <th>Scenario</th>
            </tr>
          </thead>
          <tbody>
            {DEMO_LOGINS.map((login) => (
              <tr key={login.email}>
                <td>{login.name}</td>
                <td>
                  <code>{login.email}</code>
                </td>
                <td className="muted">{login.scenario}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="muted" style={{ marginBottom: 0 }}>
          Password for all: <code>{DEMO_PASSWORD}</code> · Admin: see <code>NLI_ADMIN_EMAIL</code> /{' '}
          <code>NLI_ADMIN_PASSWORD</code> (defaults <code>admin@nli-demo.local</code> / <code>Admin@1234</code>).
        </p>
      </div>

      <h2>Endpoints</h2>
      <div className="card">
        <table>
          <thead>
            <tr>
              <th>Method</th>
              <th>Path</th>
              <th>Auth</th>
              <th>What it does</th>
            </tr>
          </thead>
          <tbody>
            {ENDPOINTS.map((e) => (
              <tr key={e.method + e.path}>
                <td>
                  <code>{e.method}</code>
                </td>
                <td>
                  <code>{e.path}</code>
                </td>
                <td className="muted">{e.auth}</td>
                <td>{e.what}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2>Try it</h2>
      <pre>{`curl -s -X POST http://localhost:3100/api/auth/login \\
  -H 'Content-Type: application/json' \\
  -d '{"email":"ram.thapa@example.com","password":"${DEMO_PASSWORD}"}'

curl -s http://localhost:3100/api/auth/verify -H 'Authorization: Bearer <accessToken>'`}</pre>
    </main>
  );
}
