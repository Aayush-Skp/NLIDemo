'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

/** Header buttons on the admin list: reset demo data, sign out. */
export default function AdminActions() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function post(path: string) {
    setBusy(true);
    try {
      await fetch(path, { method: 'POST' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="row">
      <a className="button primary" href="/admin/customers/new">
        Add customer
      </a>
      <button
        disabled={busy}
        onClick={async () => {
          if (!confirm('Reset every customer back to the demo data? Your edits will be lost.')) return;
          await post('/api/admin/reset');
          router.refresh();
        }}
      >
        Reset demo data
      </button>
      <button
        disabled={busy}
        onClick={async () => {
          await post('/api/admin/logout');
          router.replace('/admin/login');
        }}
      >
        Sign out
      </button>
    </div>
  );
}
