import { redirect } from 'next/navigation';
import { AUTHORIZE_PARAMS, SCOPES, checkAuthorizeRequest } from '@/lib/oauth';

export const dynamic = 'force-dynamic';

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const ERRORS: Record<string, string> = {
  invalid_credentials: 'Incorrect email or password.',
  too_many_attempts: 'Too many attempts. Wait a few minutes and try again.',
};

/**
 * GET /oauth/authorize — the page Lumjha sends a customer to. They sign in
 * with their NLI email and password (Lumjha never sees either) and approve
 * what Lumjha may read. The form posts to /api/oauth/authorize.
 *
 * Framing is refused for /oauth/* (next.config.ts), so the page can't be
 * hidden inside another site to collect clicks.
 */
export default async function AuthorizePage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const get = (name: string) => {
    const value = params[name];
    return typeof value === 'string' ? value : null;
  };
  const check = checkAuthorizeRequest(get);

  if (!check.ok && 'redirect' in check) redirect(check.redirect);
  if (!check.ok) {
    return (
      <main className="auth">
        <div className="auth-card">
          <div className="auth-head">
            <BrandMarks />
            <h1>Sign-in didn’t work</h1>
          </div>
          <div className="banner error" role="alert">
            {check.fatal}
          </div>
          <p className="auth-fine">Close this page and try again from the app.</p>
        </div>
      </main>
    );
  }

  const { scope } = check.request;
  const errorText = ERRORS[get('error') || ''];

  return (
    <main className="auth">
      <div className="auth-card">
        <div className="auth-head">
          <BrandMarks />
          <h1>Sign in to NLI</h1>
          <p className="auth-sub">
            <strong>Lumjha</strong> (the NLI assistant in the app) wants to use your NLI account.
          </p>
        </div>

        <section className="auth-scopes" aria-label="What Lumjha can read">
          <p className="auth-scopes-title">If you continue, Lumjha can read:</p>
          <ul>
            {scope.split(' ').map((s) => (
              <li key={s}>
                <CheckIcon />
                <span>{SCOPES[s]}</span>
              </li>
            ))}
          </ul>
          <p className="auth-fine">
            It can’t see your password or change anything. You can withdraw this at any NLI branch.
          </p>
        </section>

        {errorText && (
          <div className="banner error" role="alert">
            {errorText}
          </div>
        )}

        <form className="auth-form" method="post" action="/api/oauth/authorize" autoComplete="on">
          {AUTHORIZE_PARAMS.map((name) => (
            <input key={name} type="hidden" name={name} value={get(name) ?? ''} />
          ))}
          <label>
            Email
            <input name="email" type="email" autoComplete="username" placeholder="you@example.com" required autoFocus />
          </label>
          <label>
            Password
            <input name="password" type="password" autoComplete="current-password" required />
          </label>
          <button className="primary auth-submit" type="submit" name="decision" value="allow">
            Sign in and allow
          </button>
        </form>
        <form className="auth-cancel-form" method="post" action="/api/oauth/authorize">
          {AUTHORIZE_PARAMS.map((name) => (
            <input key={name} type="hidden" name={name} value={get(name) ?? ''} />
          ))}
          <button className="auth-cancel" type="submit" name="decision" value="deny">
            Cancel
          </button>
        </form>
      </div>

      <p className="auth-foot">
        <LockIcon /> Your password goes only to NLI. Lumjha never sees it.
      </p>
    </main>
  );
}

/** NLI ↔ Lumjha marks at the top of the card. */
function BrandMarks() {
  return (
    <div className="auth-marks" aria-hidden="true">
      <span className="auth-mark">NLI</span>
      <span className="auth-mark-link" />
      <span className="auth-mark alt">L</span>
    </div>
  );
}

function CheckIcon() {
  return (
    <svg className="auth-check" viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
      <path d="M5 10.5l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg viewBox="0 0 20 20" width="13" height="13" aria-hidden="true">
      <rect x="4" y="9" width="12" height="8" rx="2" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M7 9V6.5a3 3 0 016 0V9" fill="none" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}
