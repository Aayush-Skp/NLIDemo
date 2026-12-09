'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { GrantSummary } from '@/lib/oauth';
import type { Policy, PremiumFrequency } from '@/lib/types';

export interface EditorCustomer {
  id: string | null;
  fullName: string;
  email: string;
  phone: string;
  dateOfBirth: string;
  address: string;
  branch: string;
  policies: Policy[];
  /** What this customer approved for Lumjha (lib/oauth.ts grants). */
  lumjhaAccess: GrantSummary[];
}

const FREQUENCIES: PremiumFrequency[] = ['monthly', 'quarterly', 'half-yearly', 'yearly', 'single'];

function todayPlus(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function blankPolicy(): Policy {
  return {
    policyNumber: `NLI-NEW-${Math.floor(100000 + Math.random() * 900000)}`,
    planName: 'Endowment Plan',
    sumAssured: 500000,
    premiumAmount: 30000,
    premiumFrequency: 'yearly',
    startDate: todayPlus(0),
    expiryDate: todayPlus(365 * 10),
    nextPremiumDue: todayPlus(365),
    nominee: { name: '', relation: '' },
    notes: '',
  };
}

type Message = { kind: 'ok' | 'error' | 'warn'; text: string } | null;

/** Create or edit one customer and their policies. */
export default function CustomerEditor({ initial }: { initial: EditorCustomer }) {
  const router = useRouter();
  const isNew = initial.id === null;
  const [customer, setCustomer] = useState(initial);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message>(null);

  const set = (field: keyof EditorCustomer) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setCustomer((c) => ({ ...c, [field]: e.target.value }));

  function setPolicy(index: number, change: Partial<Policy>) {
    setCustomer((c) => ({
      ...c,
      policies: c.policies.map((p, i) => (i === index ? { ...p, ...change } : p)),
    }));
  }

  async function request(path: string, method: string, body?: unknown) {
    const res = await fetch(path, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = await res.json().catch(() => ({}));
    if (res.status === 401) {
      router.replace('/admin/login');
      throw new Error('Your admin session ended. Sign in again.');
    }
    if (!res.ok) throw new Error(json.error || `Request failed (${res.status}).`);
    return json;
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const payload = {
        fullName: customer.fullName,
        email: customer.email,
        phone: customer.phone,
        dateOfBirth: customer.dateOfBirth,
        address: customer.address,
        branch: customer.branch,
        policies: customer.policies,
        ...(isNew ? { password } : password ? { newPassword: password } : {}),
      };
      if (isNew) {
        const json = await request('/api/admin/customers', 'POST', payload);
        router.replace(`/admin/customers/${encodeURIComponent(json.data.customer.id)}`);
        return;
      }
      const json = await request(`/api/admin/customers/${encodeURIComponent(initial.id!)}`, 'PUT', payload);
      setCustomer((c) => ({ ...c, lumjhaAccess: json.data.customer.lumjhaAccess }));
      setPassword('');
      setMessage({
        kind: 'ok',
        text: json.data.revoked
          ? 'Saved. The new password signed this customer out of Lumjha.'
          : 'Saved. Lumjha picks the changes up the next time the customer’s app renews its sign-in (within 15 minutes).',
      });
      router.refresh();
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof Error ? err.message : 'Save failed.' });
    } finally {
      setBusy(false);
    }
  }

  async function revokeAccess() {
    if (!confirm(`Withdraw Lumjha’s access for ${customer.fullName}? They will be signed out of the assistant within 15 minutes.`)) return;
    setBusy(true);
    setMessage(null);
    try {
      await request(`/api/admin/customers/${encodeURIComponent(initial.id!)}/revoke`, 'POST');
      setCustomer((c) => ({ ...c, lumjhaAccess: [] }));
      setMessage({ kind: 'ok', text: 'Access withdrawn. Lumjha can no longer read this customer’s records.' });
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof Error ? err.message : 'Revoke failed.' });
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!confirm(`Delete ${customer.fullName}? They will no longer be able to sign in.`)) return;
    setBusy(true);
    try {
      await request(`/api/admin/customers/${encodeURIComponent(initial.id!)}`, 'DELETE');
      router.replace('/admin');
      router.refresh();
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof Error ? err.message : 'Delete failed.' });
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save}>
      {message && <div className={`banner ${message.kind === 'warn' ? '' : message.kind}`}>{message.text}</div>}

      <div className="card">
        <h2 style={{ marginTop: 0 }}>Customer</h2>
        <div className="grid">
          <label>
            Full name
            <input value={customer.fullName} onChange={set('fullName')} required />
          </label>
          <label>
            Email (sign-in)
            <input type="email" value={customer.email} onChange={set('email')} required />
          </label>
          <label>
            {isNew ? 'Password' : 'New password (optional)'}
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={8}
              required={isNew}
              autoComplete="new-password"
            />
          </label>
          <label>
            Phone
            <input value={customer.phone} onChange={set('phone')} />
          </label>
          <label>
            Date of birth
            <input type="date" value={customer.dateOfBirth} onChange={set('dateOfBirth')} />
          </label>
          <label>
            Home branch
            <input value={customer.branch} onChange={set('branch')} />
          </label>
          <label className="full">
            Address
            <input value={customer.address} onChange={set('address')} />
          </label>
        </div>
      </div>

      {customer.policies.map((policy, index) => (
        <div className="card" key={index}>
          <div className="row">
            <h2 style={{ margin: 0 }}>Policy {index + 1}</h2>
            <span className="spacer" />
            <button
              type="button"
              className="danger"
              onClick={() => setCustomer((c) => ({ ...c, policies: c.policies.filter((_, i) => i !== index) }))}
            >
              Remove policy
            </button>
          </div>
          <div className="grid" style={{ marginTop: 12 }}>
            <label>
              Policy number
              <input value={policy.policyNumber} onChange={(e) => setPolicy(index, { policyNumber: e.target.value })} required />
            </label>
            <label>
              Plan
              <input value={policy.planName} onChange={(e) => setPolicy(index, { planName: e.target.value })} required />
            </label>
            <label>
              Sum assured (NPR)
              <input
                type="number"
                min={0}
                value={policy.sumAssured}
                onChange={(e) => setPolicy(index, { sumAssured: Number(e.target.value) })}
                required
              />
            </label>
            <label>
              Premium (NPR)
              <input
                type="number"
                min={0}
                value={policy.premiumAmount}
                onChange={(e) => setPolicy(index, { premiumAmount: Number(e.target.value) })}
                required
              />
            </label>
            <label>
              Premium frequency
              <select
                value={policy.premiumFrequency}
                onChange={(e) => setPolicy(index, { premiumFrequency: e.target.value as PremiumFrequency })}
              >
                {FREQUENCIES.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Start date
              <input type="date" value={policy.startDate} onChange={(e) => setPolicy(index, { startDate: e.target.value })} required />
            </label>
            <label>
              <strong>Expiry date</strong>
              <input type="date" value={policy.expiryDate} onChange={(e) => setPolicy(index, { expiryDate: e.target.value })} required />
            </label>
            <label>
              Next premium due
              <input
                type="date"
                value={policy.nextPremiumDue ?? ''}
                onChange={(e) => setPolicy(index, { nextPremiumDue: e.target.value || null })}
              />
            </label>
            <label>
              Nominee
              <input
                value={policy.nominee.name}
                onChange={(e) => setPolicy(index, { nominee: { ...policy.nominee, name: e.target.value } })}
              />
            </label>
            <label>
              Nominee relation
              <input
                value={policy.nominee.relation}
                onChange={(e) => setPolicy(index, { nominee: { ...policy.nominee, relation: e.target.value } })}
              />
            </label>
            <label className="full">
              Notes (the chatbot can read these)
              <textarea value={policy.notes} onChange={(e) => setPolicy(index, { notes: e.target.value })} />
            </label>
          </div>
        </div>
      ))}

      <div className="row" style={{ marginBottom: 24 }}>
        <button
          type="button"
          onClick={() => setCustomer((c) => ({ ...c, policies: [...c.policies, blankPolicy()] }))}
        >
          Add policy
        </button>
        <span className="spacer" />
        {!isNew && (
          <button type="button" className="danger" onClick={remove} disabled={busy}>
            Delete customer
          </button>
        )}
        <button className="primary" type="submit" disabled={busy}>
          {busy ? 'Saving…' : isNew ? 'Create customer' : 'Save changes'}
        </button>
      </div>

      {!isNew && (
        <div className="card">
          <div className="row">
            <h2 style={{ margin: 0 }}>Lumjha access</h2>
            <span className="spacer" />
            <button type="button" className="danger" onClick={revokeAccess} disabled={busy || !customer.lumjhaAccess.length}>
              Withdraw access
            </button>
          </div>
          {customer.lumjhaAccess.length ? (
            <table>
              <thead>
                <tr>
                  <th>Allowed</th>
                  <th>Last read</th>
                  <th>Can read</th>
                </tr>
              </thead>
              <tbody>
                {customer.lumjhaAccess.map((g) => (
                  <tr key={g.id}>
                    <td>{new Date(g.createdAt).toLocaleString()}</td>
                    <td>{new Date(g.lastUsedAt).toLocaleString()}</td>
                    <td>
                      <code>{g.scope}</code>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="muted" style={{ marginBottom: 0 }}>
              This customer hasn’t signed in to the NLI assistant. When they do, they approve here what Lumjha may
              read, and Lumjha reads it with their permission only.
            </p>
          )}
        </div>
      )}
    </form>
  );
}
