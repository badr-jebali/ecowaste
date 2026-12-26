'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { dashboardPathFor, useAuth } from '@/lib/auth';
import { FullScreenLoader } from '@/components/AppShell';
import { Button, Card } from '@/components/ui';
import { Icon } from '@/components/Icon';

export default function HomePage() {
  const { user, loading, logout } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace('/login');
      return;
    }
    if (user.role === 'ADMIN' || user.role === 'OPERATOR') {
      router.replace(dashboardPathFor(user.role));
    }
  }, [loading, user, router]);

  if (loading || !user || user.role === 'ADMIN' || user.role === 'OPERATOR') {
    return <FullScreenLoader label={loading ? 'Restoring your session…' : 'Redirecting…'} />;
  }

  // Signed-in citizens cannot use the web dashboard.
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-16">
      <Card className="w-full max-w-md p-8 text-center">
        <span className="mx-auto mb-5 inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
          <Icon name="leaf" size={26} />
        </span>
        <h1 className="text-xl font-bold text-slate-900">Use the EcoWaste mobile app</h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-500">
          This web dashboard is reserved for administrators and field operators. Citizen accounts report waste and follow their
          reports from the Android app.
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
