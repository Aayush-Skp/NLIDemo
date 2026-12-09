import Link from 'next/link';
import { requireAdminPage } from '@/lib/admin';
import CustomerEditor from '../CustomerEditor';

export const dynamic = 'force-dynamic';

export default async function NewCustomerPage() {
  await requireAdminPage();
  return (
    <main className="page">
      <p>
        <Link href="/admin">← All customers</Link>
      </p>
      <h1>Add customer</h1>
      <p className="lede">They can sign in on the phone with this email and password.</p>
      <CustomerEditor
        initial={{
          id: null,
          fullName: '',
          email: '',
          phone: '',
          dateOfBirth: '',
          address: '',
          branch: 'Kathmandu Main Branch',
          policies: [],
          lumjhaAccess: [],
        }}
      />
    </main>
  );
}
