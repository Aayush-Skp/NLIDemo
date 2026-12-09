import { timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { issueToken, verifyToken } from './tokens';

/** Admin panel session: a signed `typ: admin` token in an httpOnly cookie. */
export const ADMIN_COOKIE = 'nli_admin';
const ADMIN_TTL_SECONDS = 8 * 3600;

function adminCredentials(): { email: string; password: string } {
  return {
    email: (process.env.NLI_ADMIN_EMAIL || 'admin@nli-demo.local').trim().toLowerCase(),
    password: process.env.NLI_ADMIN_PASSWORD || 'Admin@1234',
  };
}

function sameText(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function checkAdminLogin(email: string, password: string): boolean {
  const expected = adminCredentials();
  // Evaluate both so a wrong email and a wrong password take the same time.
  const emailOk = sameText(email.trim().toLowerCase(), expected.email);
  const passwordOk = sameText(password, expected.password);
  return emailOk && passwordOk;
}

export function adminSessionCookie(email: string) {
  const { token } = issueToken({ sub: 'admin', typ: 'admin', email }, ADMIN_TTL_SECONDS);
  return {
    name: ADMIN_COOKIE,
    value: token,
    httpOnly: true,
    sameSite: 'lax' as const,
    path: '/',
    maxAge: ADMIN_TTL_SECONDS,
    secure: process.env.NODE_ENV === 'production',
  };
}

/** True when this request carries a valid admin session. */
export async function isAdmin(): Promise<boolean> {
  const store = await cookies();
  return verifyToken(store.get(ADMIN_COOKIE)?.value, 'admin') !== null;
}

/** For admin pages: send a signed-out visitor to the login page. */
export async function requireAdminPage(): Promise<void> {
  if (!(await isAdmin())) redirect('/admin/login');
}
