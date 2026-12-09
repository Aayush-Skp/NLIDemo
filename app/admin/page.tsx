import Link from 'next/link';
import { requireAdminPage } from '@/lib/admin';
import { readDb, toPublicCustomer } from '@/lib/db';
import { grantsFor } from '@/lib/oauth';
import AdminActions from './AdminActions';

export const dynamic = 'force-dynamic';

const STATUS_LABEL = { active: 'Active', expiring_soon: 'Expiring soon', expired: 'Expired' } as const;

export default async function AdminHome() {
  await requireAdminPage();
  const customers = readDb().customers;

  return (
    <main className="page">
      <div className="row">
        <div>
          <h1>Customers</h1>
          <p className="lede">Edit details and policy dates. Lumjha reads them again with the customer’s permission each time their app renews its sign-in.</p>
        </div>
        <span className="spacer" />
        <AdminActions />
      </div>

      <div className="card">
        <table>
          <thead>
            <tr>
              <th>Customer</th>
              <th>Policies</th>
              <th>Lumjha access</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {customers.map((customer) => {
              const view = toPublicCustomer(customer);
              return (
                <tr key={customer.id}>
                  <td>
                    <strong>{customer.fullName}</strong>
                    <div className="muted">
                      {customer.id} · {customer.email}
                    </div>
                  </td>
                  <td>
                    {view.policies.length === 0 && <span className="muted">None</span>}
                    {view.policies.map((p) => (
                      <div key={p.policyNumber} className="row">
                        <span className={`badge ${p.status}`}>{STATUS_LABEL[p.status]}</span>
                        <span>
                          {p.planName} <span className="muted">· expires {p.expiryDate}</span>
                        </span>
                      </div>
                    ))}
                  </td>
                  <td>
                    {(() => {
                      const grants = grantsFor(customer.id);
                      if (!grants.length) return <span className="badge muted">Not signed in</span>;
                      return (
                        <>
                          <span className="badge active">Allowed</span>
                          <div className="muted">last read {new Date(grants[0].lastUsedAt).toLocaleString()}</div>
                        </>
                      );
                    })()}
                  </td>
                  <td>
                    <Link className="button" href={`/admin/customers/${encodeURIComponent(customer.id)}`}>
                      Edit
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </main>
  );
}
