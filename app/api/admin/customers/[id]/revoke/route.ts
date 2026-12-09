import { isAdmin } from '@/lib/admin';
import { findCustomerById } from '@/lib/db';
import { error, json } from '@/lib/http';
import { revokeCustomer } from '@/lib/oauth';

type Context = { params: Promise<{ id: string }> };

/**
 * POST /api/admin/customers/:id/revoke — withdraw everything this customer
 * approved for Lumjha. Their access tokens stop working at once; Lumjha signs
 * them out at its next renewal (within 15 minutes).
 */
export async function POST(_request: Request, { params }: Context) {
  if (!(await isAdmin())) return error('Admin sign-in required.', 401);
  const { id } = await params;
  if (!findCustomerById(id)) return error('Customer not found.', 404);
  const revoked = revokeCustomer(id);
  return json({ success: true, data: { revoked } });
}
