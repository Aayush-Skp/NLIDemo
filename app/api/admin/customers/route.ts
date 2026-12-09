import { isAdmin } from '@/lib/admin';
import { findCustomerByEmail, insertCustomer, nextCustomerId, readDb, toPublicCustomer } from '@/lib/db';
import { error, json, readJson } from '@/lib/http';
import { grantsFor } from '@/lib/oauth';
import { hashPassword } from '@/lib/passwords';
import type { Customer } from '@/lib/types';
import { ValidationError, cleanCustomerFields, cleanEmail, cleanPassword, cleanPolicies } from '@/lib/validate';

/** GET /api/admin/customers — every customer with computed policy statuses. */
export async function GET() {
  if (!(await isAdmin())) return error('Admin sign-in required.', 401);
  const customers = readDb().customers.map((c) => ({ ...toPublicCustomer(c), lumjhaAccess: grantsFor(c.id) }));
  return json({ success: true, data: { customers } });
}

/** POST /api/admin/customers — add a customer who can then sign in on the phone. */
export async function POST(request: Request) {
  if (!(await isAdmin())) return error('Admin sign-in required.', 401);
  const body = await readJson(request);
  if (!body) return error('Send a JSON body.', 400);

  try {
    const email = cleanEmail(body.email);
    if (findCustomerByEmail(email)) return error('A customer with this email already exists.', 409);
    const now = new Date().toISOString();
    const customer: Customer = {
      id: nextCustomerId(),
      email,
      passwordHash: hashPassword(cleanPassword(body.password)),
      ...cleanCustomerFields(body),
      policies: cleanPolicies(body.policies ?? []),
      createdAt: now,
      updatedAt: now,
    };
    insertCustomer(customer);
    return json({ success: true, data: { customer: toPublicCustomer(customer) } }, 201);
  } catch (err) {
    if (err instanceof ValidationError) return error(err.message, 400);
    throw err;
  }
}
