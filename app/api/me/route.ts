import { toPublicCustomer } from '@/lib/db';
import { json, requireCustomer } from '@/lib/http';

/**
 * GET /api/me   Authorization: Bearer <customer token>
 *
 * The signed-in customer's profile and policies, each with a computed status
 * (active / expiring_soon / expired) and days to expiry — what the app reads
 * to decide whether to show the "policy expired" popup.
 */
export async function GET(request: Request) {
  const customer = requireCustomer(request);
  if (customer instanceof Response) return customer;

  const view = toPublicCustomer(customer);
  return json({
    success: true,
    data: {
      customer: view,
      summary: {
        total: view.policies.length,
        expired: view.policies.filter((p) => p.status === 'expired').length,
        expiringSoon: view.policies.filter((p) => p.status === 'expiring_soon').length,
      },
    },
  });
}
