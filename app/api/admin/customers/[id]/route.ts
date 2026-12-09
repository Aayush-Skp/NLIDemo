import { isAdmin } from '@/lib/admin';
import { findCustomerByEmail, findCustomerById, readDb, toPublicCustomer, updateCustomer, writeDb } from '@/lib/db';
import { error, json, readJson } from '@/lib/http';
import { grantsFor, revokeCustomer } from '@/lib/oauth';
import { hashPassword } from '@/lib/passwords';
import { ValidationError, cleanCustomerFields, cleanEmail, cleanPassword, cleanPolicies } from '@/lib/validate';

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Context) {
  if (!(await isAdmin())) return error('Admin sign-in required.', 401);
  const { id } = await params;
  const customer = findCustomerById(id);
  if (!customer) return error('Customer not found.', 404);
  return json({ success: true, data: { customer: { ...toPublicCustomer(customer), lumjhaAccess: grantsFor(customer.id) } } });
}

/**
 * PUT /api/admin/customers/:id — replace the customer's details and policies.
 *
 * Nothing is pushed anywhere: Lumjha reads the records again with the
 * customer's own access token each time their app renews its sign-in (within
 * 15 minutes while they use it), so a changed expiry date reaches the
 * assistant on its own. A new password withdraws what the customer approved
 * for Lumjha, the same as signing out everywhere.
 */
export async function PUT(request: Request, { params }: Context) {
  if (!(await isAdmin())) return error('Admin sign-in required.', 401);
  const { id } = await params;
  const body = await readJson(request);
  if (!body) return error('Send a JSON body.', 400);

  let saved;
  try {
    const fields = cleanCustomerFields(body);
    const policies = cleanPolicies(body.policies);
    const email = cleanEmail(body.email);
    const other = findCustomerByEmail(email);
    if (other && other.id !== id) return error('Another customer already uses this email.', 409);
    const newPassword =
      typeof body.newPassword === 'string' && body.newPassword ? cleanPassword(body.newPassword) : null;

    saved = updateCustomer(id, (c) => {
      Object.assign(c, fields);
      c.email = email;
      c.policies = policies;
      if (newPassword) c.passwordHash = hashPassword(newPassword);
    });
  } catch (err) {
    if (err instanceof ValidationError) return error(err.message, 400);
    throw err;
  }
  if (!saved) return error('Customer not found.', 404);

  const revoked = typeof body.newPassword === 'string' && body.newPassword ? revokeCustomer(saved.id) : 0;
  const fresh = findCustomerById(id)!;
  return json({ success: true, data: { customer: { ...toPublicCustomer(fresh), lumjhaAccess: grantsFor(fresh.id) }, revoked } });
}

/**
 * DELETE /api/admin/customers/:id — the customer can no longer sign in, and
 * everything they approved for Lumjha is withdrawn with them.
 */
export async function DELETE(_request: Request, { params }: Context) {
  if (!(await isAdmin())) return error('Admin sign-in required.', 401);
  const { id } = await params;
  const db = readDb();
  const before = db.customers.length;
  db.customers = db.customers.filter((c) => c.id !== id);
  if (db.customers.length === before) return error('Customer not found.', 404);
  revokeCustomer(id, db, false);
  writeDb(db);
  return json({ success: true });
}
