/**
 * A fixed-window counter in memory — enough for one demo process. Slows down
 * password guessing on the sign-in pages and the token endpoint.
 */
const windows = new Map<string, { count: number; resetAt: number }>();

/** True while [key] is still within [max] hits per [windowMs]. */
export function allow(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  if (windows.size > 10_000) {
    for (const [k, w] of windows) if (w.resetAt <= now) windows.delete(k);
  }
  const current = windows.get(key);
  if (!current || current.resetAt <= now) {
    windows.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  current.count += 1;
  return current.count <= max;
}

/** Best-effort caller address for rate limiting (not for trust decisions). */
export function clientAddress(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  return (forwarded ? forwarded.split(',')[0] : request.headers.get('x-real-ip') || 'local').trim();
}
