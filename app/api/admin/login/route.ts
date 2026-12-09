import { NextResponse } from 'next/server';
import { adminSessionCookie, checkAdminLogin } from '@/lib/admin';
import { error, readJson } from '@/lib/http';

export async function POST(request: Request) {
  const body = await readJson<{ email?: unknown; password?: unknown }>(request);
  const email = typeof body?.email === 'string' ? body.email : '';
  const password = typeof body?.password === 'string' ? body.password : '';
  if (!checkAdminLogin(email, password)) return error('Incorrect admin email or password.', 401);

  const response = NextResponse.json({ success: true });
  response.cookies.set(adminSessionCookie(email.trim().toLowerCase()));
  return response;
}
