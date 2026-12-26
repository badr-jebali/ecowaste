'use client';

import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth';
import AppShell, { FullScreenLoader } from '@/components/AppShell';
import { Button, Card } from '@/components/ui';
import { Icon } from '@/components/Icon';

/**
 * Authenticated layout: shows a loader while the session is restored, redirects
 * anonymous visitors to /login, and wraps the pages in the AppShell.
 */
export default function AppLayout({ children }: { children: ReactNode }) {
  const { user, loading, logout } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) router.replace('/login');
  }, [loading, user, router]);

  if (loading) return <FullScreenLoader label="Restoring your session…" />;

  if (!user) return <FullScreenLoader label="Redirecting to sign in…" />;

  if (user.role === 'CITIZEN') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-16">
        <Card className="w-full max-w-md p-8 text-center">
          <span className="mx-auto mb-5 inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
            <Icon name="leaf" size={26} />
          </span>
          <h1 className="text-xl font-bold text-slate-900">The web dashboard is for staff accounts</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-500">
            You are signed in with a citizen account. Please use the EcoWaste Android app to report waste and follow your
            reports, or sign out to use a staff account.
          </p>
          <div className="mt-6 flex justify-center">
            <Button variant="secondary" icon="logout" onClick={logout}>
              Sign out
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  return <AppShell>{children}</AppShell>;
}
