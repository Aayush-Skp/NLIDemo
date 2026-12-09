import { isAdmin } from '@/lib/admin';
import { resetDb } from '@/lib/db';
import { error, json } from '@/lib/http';

/**
 * POST /api/admin/reset — back to the four seeded customers with fresh dates.
 * Their Lumjha agents are found again (by external id) on the next sign-in,
 * so this never creates duplicates.
 */
export async function POST() {
  if (!(await isAdmin())) return error('Admin sign-in required.', 401);
  resetDb();
  return json({ success: true });
}
