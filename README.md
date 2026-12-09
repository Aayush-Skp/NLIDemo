# sampleNLI — demo NLI identity & policy server (OAuth 2.0 provider)

A stand-in for an insurer's customer system (all data fictional), used to test
Lumjha's **Client** module in the mobile app (`messageApi/lumjha_chat`).

All NLI customers chat with **one shared Lumjha assistant**. Each customer signs
in **here**, at NLI, with OAuth 2.0. Lumjha reads that one person's records with
the access they approved, and embeds them **for that person only** inside the
shared agent. A chat can read the records of the customer it belongs to and
nobody else's.

This server is:

1. **an OAuth 2.0 authorization server** (authorization code + PKCE S256) with
   one registered client, Lumjha. The routes are `/oauth/authorize` (sign-in
   and consent page), `/api/oauth/token`, `/api/oauth/userinfo`,
   `/api/oauth/records`, plus metadata at
   `/.well-known/oauth-authorization-server`;
2. **static demo data**: the customers and policies in `data/seed.ts`. Nothing
   is stored (no database, no admin panel), so it runs on Vercel as is.

**Stateless OAuth (demo only).** The authorization code and the refresh token
are signed tokens (`NLI_JWT_SECRET`) that carry what is needed to check them,
so no server keeps state. The trade-offs, fine for testing and not for a real
provider: a code is not strictly single-use within its 5 minutes (PKCE still
makes it useless without Lumjha's verifier); an old refresh token keeps working
until it expires; and access can't be withdrawn here.

## How it fits together

```
Phone app                Lumjha backend :3001                 sampleNLI :3100 (this)
"Continue with NLI" ─▶ GET /api/end-user-auth/<assistant>/start
  (system browser,        state + Lumjha's own PKCE ───────▶ /oauth/authorize
   app PKCE S256)                                             customer signs in HERE
                                                              and approves the scopes
                       /api/end-user-auth/callback ◀──────── code (5 min, single use)
                       POST /api/oauth/token  ──────────────▶ client secret + PKCE verifier
                                              ◀────────────── access (10 min) + refresh (rotating)
                       GET /api/oauth/userinfo ─────────────▶ { sub: NLI-C-1001, name, email }
                       GET /api/oauth/records  ─────────────▶ that customer's policies only
                       embed the records for EndUser <id> only
                       (Qdrant collection …_endusers, end_user = <id>)
  ◀─ ai.lumjha.chat://client-auth?code=…   one-time hand-off code
POST /api/end-user-auth/token  (code + the app's PKCE verifier)
  ◀─ chat token (15 min) + Lumjha refresh token (rotating, secure storage)

Chat:  POST chat-service /sessions + every /chat request carry X-End-User-Token
       → the session is bound to that customer; search = agent knowledge + THEIR records
```

NLI's tokens and client secret never reach the phone. The phone never sees
the password. Lumjha's backend keeps NLI's refresh token sealed (AES-GCM) and
re-reads the records every time the app renews its chat token, so an
expiry-date edit here reaches the assistant within 15 minutes.

### Security properties

| Threat | What stops it |
|---|---|
| Another customer's records in my chat | Records are embedded in a separate collection, tagged with the EndUser id. The only read path filters on the session's EndUser, and the EndUser is bound only from a verified token when the session is created. Normal agent search, site search and the link index never read that collection. |
| A copied session token / session id | Every request to a signed-in chat must also carry that customer's current chat token (`X-End-User-Token`). A session id names a fresh session for anyone else (another customer, anonymous, another agent). Signed-in chats are never reopened from an old token alone. |
| Code interception (another app on the phone claims the scheme) | PKCE at both hops: NLI's code needs Lumjha's verifier, and Lumjha's hand-off code needs the app's verifier. Codes are single-use, last 5 min / 2 min, and are bound to their redirect URI. `state` is checked on both hops. |
| Stolen or replayed refresh token | At Lumjha, refresh tokens rotate in one atomic write, so a token works exactly once. This demo's own NLI refresh tokens are stateless and are not revoked when replaced (a real provider's are). |
| Customer leaves / is blocked | A real provider revokes the grant; Lumjha's next renewal gets `invalid_grant` and signs the customer out on every device, within 15 minutes. This demo can't revoke: remove the customer from `data/seed.ts` and redeploy to see the same sign-out. |
| Open redirect / phishing via this server | An unknown `client_id` or `redirect_uri` is shown on the page, never redirected to. Redirect URIs must match exactly. In dev, a LAN Lumjha is also accepted, on the exact callback path only. |
| Clickjacking, password guessing | `/oauth/*` sends `X-Frame-Options: DENY` and `frame-ancestors 'none'`. Sign-in is rate-limited per IP and email. |
| API keys / teammates reading customers' records | Customer records are hidden from the Injected Knowledge list, `GET /api/feed-data` and MCP, and can't be edited there. The `enduser:` external-id prefix is reserved. |

## Demo logins

Password for all: `Demo@1234` (also listed on http://localhost:3100).

| Customer | Email | Scenario |
|---|---|---|
| Ram Bahadur Thapa | ram.thapa@example.com | one policy, **expired** → popup |
| Sita Sharma | sita.sharma@example.com | one policy expiring within 30 days |
| Hari Prasad Adhikari | hari.adhikari@example.com | one active, one **expired** |
| Gita Gurung | gita.gurung@example.com | all active, no popup |

The data is built in memory from `data/seed.ts`, with dates relative to today
(rebuilt each day), and never saved. To change a customer or a policy, edit
`data/seed.ts` and redeploy.

## Run locally — step by step

Do one thing at a time, so the Mac stays responsive.

1. **Secrets.**
   - Put the same `END_USER_TOKEN_SECRET` (32+ random characters,
     `openssl rand -base64 48`) in `apps/backend/.env` and
     `apps/chat-service/.env`. Restart both.
   - In `apps/sampleNLI/.env.local`, set `NLI_OAUTH_CLIENT_SECRET` (24+
     characters, `openssl rand -base64 32`). `NLI_OAUTH_CLIENT_ID` defaults to
     `lumjha`. `LUMJHA_API_URL` and `LUMJHA_API_KEY` are no longer used.
2. **Start this server:** `pnpm --filter sample-nli dev` → http://localhost:3100.
3. **One NLI assistant** in the dashboard, on the account it should live on.
   Note its subdomain; the app uses `nli` unless told otherwise.
   - **Agent settings → Agent configuration → Customer sign-in (OAuth):**

     | Field | Value |
     |---|---|
     | Provider name | Nepal Life Insurance |
     | Client ID | `lumjha` |
     | Client secret | the `NLI_OAUTH_CLIENT_SECRET` from step 1 |
     | Scopes | `profile policies:read` |
     | Authorization URL | `http://<mac-wifi-ip>:3100/oauth/authorize` (the phone's browser opens it; the "NLI local backend" launch prints it) |
     | Token URL | `http://localhost:3100/api/oauth/token` |
     | Userinfo URL | `http://localhost:3100/api/oauth/userinfo` |
     | Customer records URL | `http://localhost:3100/api/oauth/records` |
     | App redirect URIs | `ai.lumjha.chat://client-auth` |

     Then switch **Customer sign-in** on. The card shows the callback URL to
     register at NLI. Locally there's nothing to register: in dev, this server
     accepts a Lumjha backend on the LAN at `/api/end-user-auth/callback`. In
     production, put that URL in `NLI_OAUTH_REDIRECT_URIS`.
   - **Customer records** on the same card: **Store and search** (default:
     read at sign-in, embedded for that customer only) or **Fetch live, never
     store** (the assistant calls `get_my_records` when a question needs them,
     through the backend to the records URL; nothing is saved, and saved chat
     history masks their details). Switching keeps records already stored.
   - **Knowledge base → Customers** lists everyone who signed in. **Delete**
     forgets their stored records and signs them out everywhere; an open chat
     stops within ~10 seconds. They can sign in again.
   - Instructions for the assistant, for example: *"You are Nepal Life
     Insurance's policy assistant. The person you are talking with has signed
     in; answer questions about their own policies from their records (policy
     numbers, plans, premiums, due and expiry dates, nominees). When a policy
     has expired, say so plainly and give the next step. Never guess amounts or
     dates. Reply in Nepali when they write in Nepali."*
4. **Phone app.** In VS Code, run **Run and Debug → "NLI local backend"**. It
   points the app at the local backend (:3001) and chat-service (:4001), on a
   phone on the same Wi-Fi or the emulator. If the assistant's subdomain isn't
   `nli`, add `--dart-define=NLI_AGENT=<subdomain>` or change it on the NLI
   sign-in screen ("Assistant: …").
5. **Try it.**
   1. Login chooser → **Client sign-in** → **Nepal Life Insurance** →
      **Continue with NLI**.
   2. NLI's page opens in the browser. Sign in as Ram and allow.
   3. Back in the app, the "policy expired" popup shows.
   4. **Chat**: "when does my policy expire?" answers from Ram's records.
   5. Sign out, then sign in as Sita. Asking about Ram's policy finds nothing.
   6. Change Ram's expiry in `data/seed.ts` and redeploy. The assistant has the
      new date after the next renewal (15 min at most), or after signing in
      again.

Check the provider on its own (no phone):

```sh
curl -s localhost:3100/.well-known/oauth-authorization-server
```

## Notes

- **Demo only:** fictional people, a JSON file as the database, one client.
- The customer's stable key is NLI's `sub` (the customer ID). The email is
  kept for display only, because an email can change.
- An agent that requires sign-in refuses an anonymous chat (`SIGN_IN_REQUIRED`).
  Turning **Only signed-in customers can chat** off lets anonymous visitors
  chat as well, with nobody's records. Live voice is off in signed-in chats.
