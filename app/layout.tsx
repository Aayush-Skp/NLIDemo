import type { Metadata } from 'next';
import Link from 'next/link';
import './globals.css';

export const metadata: Metadata = {
  title: 'NLI Demo Server',
  description: 'Demo identity and policy server for testing Lumjha’s Client module. Fictional data only.',
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="topbar">
          <Link className="brand" href="/">
            NLI Demo Server <small>fictional data · for Lumjha testing</small>
          </Link>
          <Link href="/admin">Admin panel</Link>
        </header>
        {children}
      </body>
    </html>
  );
}
