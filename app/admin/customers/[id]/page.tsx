import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireAdminPage } from '@/lib/admin';
import { findCustomerById } from '@/lib/db';
import { grantsFor } from '@/lib/oauth';
import CustomerEditor from '../CustomerEditor';

export const dynamic = 'force-dynamic';

export default async function EditCustomerPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminPage();
  const { id } = await params;
  const customer = findCustomerById(decodeURIComponent(id));
  if (!customer) notFound();

  return (
    <main className="page">
      <p>
        <Link href="/admin">← All customers</Link>
      </p>
      <h1>{customer.fullName}</h1>
      <p className="lede">{customer.id}</p>
      <CustomerEditor
        initial={{
          id: customer.id,
          fullName: customer.fullName,
          email: customer.email,
          phone: customer.phone,
          dateOfBirth: customer.dateOfBirth,
          address: customer.address,
          branch: customer.branch,
          policies: customer.policies,
          lumjhaAccess: grantsFor(customer.id),
        }}
      />
    </main>
  );
}
