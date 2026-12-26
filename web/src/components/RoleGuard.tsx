'use client';

import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { dashboardPathFor, useAuth } from '@/lib/auth';
import type { Role } from '@/lib/types';
import { LoadingBlock } from './ui';

/**
 * Client-side role guard. Renders children only when the signed-in user has one of
 * the allowed roles; otherwise redirects (OPERATOR → /interventions, ADMIN → /dashboard).
 */
export function RoleGuard({ allow, children }: { allow: Role[]; children: ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const allowed = Boolean(user && allow.includes(user.role));

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace('/login');
      return;
    }
    if (!allowed) {
      router.replace(user.role === 'CITIZEN' ? '/login' : dashboardPathFor(user.role));
    }
  }, [loading, user, allowed, router]);

  if (loading || !allowed) {
    return <LoadingBlock className="min-h-[50vh]" label={loading ? 'Checking your session…' : 'Redirecting…'} />;
  }
  return <>{children}</>;
}
