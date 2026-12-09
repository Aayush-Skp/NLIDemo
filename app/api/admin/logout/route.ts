import { NextResponse } from 'next/server';
import { ADMIN_COOKIE } from '@/lib/admin';

export async function POST() {
  const response = NextResponse.json({ success: true });
  response.cookies.set({ name: ADMIN_COOKIE, value: '', path: '/', maxAge: 0 });
  return response;
}
