'use client';

import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { dashboardPathFor, useAuth } from '@/lib/auth';
import { errorMessage } from '@/lib/api';
import { isValidEmail } from '@/lib/format';
import { Alert, Button, Field, Input } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { FullScreenLoader } from '@/components/AppShell';

const DEMO_ACCOUNTS = [
  {
    label: 'Administrator',
    email: 'admin@waste.local',
    password: 'Admin123!',
    hint: 'Full access to every module',
    icon: 'dashboard' as const,
  },
  {
    label: 'Field operator',
    email: 'operator@waste.local',
    password: 'Operator123!',
    hint: 'Interventions, reports & map',
    icon: 'truck' as const,
  },
];

const FEATURES = [
  { icon: 'reports' as const, title: 'Citizen reports', text: 'Review photo reports with GPS coordinates, validate or reject them.' },
  { icon: 'truck' as const, title: 'Field interventions', text: 'Assign operators and follow every intervention from planned to completed.' },
  { icon: 'map' as const, title: 'OpenStreetMap', text: 'Locate reports and collection points on a free, open map.' },
  { icon: 'target' as const, title: 'Environmental indicators', text: 'Track objectives and progress using measured, validated data.' },
];

export default function LoginPage() {
  const { user, loading, login, logout } = useAuth();
  const router = useRouter();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Already signed in with a dashboard role → go to the role home page.
  useEffect(() => {
    if (!loading && user && (user.role === 'ADMIN' || user.role === 'OPERATOR')) {
      router.replace(dashboardPathFor(user.role));
    }
  }, [loading, user, router]);

  const validate = (): boolean => {
    const next: { email?: string; password?: string } = {};
    if (!email.trim()) next.email = 'Email is required.';
    else if (!isValidEmail(email)) next.email = 'Enter a valid email address.';
    if (!password) next.password = 'Password is required.';
    setFieldErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);
    if (!validate()) return;
    setSubmitting(true);
    try {
      const logged = await login(email.trim(), password);
      if (logged.role === 'CITIZEN') {
        setFormError('This web dashboard is for administrators and field operators. Citizen accounts should use the EcoWaste mobile app.');
        logout();
        return;
      }
      router.replace(dashboardPathFor(logged.role));
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const quickFill = (account: (typeof DEMO_ACCOUNTS)[number]) => {
    setEmail(account.email);
    setPassword(account.password);
    setFieldErrors({});
    setFormError(null);
  };

  if (loading) return <FullScreenLoader label="Checking your session…" />;

  if (user && user.role === 'CITIZEN') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-16">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-card">
          <span className="mx-auto mb-5 inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
            <Icon name="leaf" size={26} />
          </span>
          <h1 className="text-xl font-bold text-slate-900">You are signed in as a citizen</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-500">
            The web dashboard is reserved for administrators and field operators. Citizen accounts report waste and track their
            reports in the EcoWaste Android app.
          </p>
          <div className="mt-6">
            <Button variant="secondary" icon="logout" onClick={logout}>
              Sign out
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (user) return <FullScreenLoader label="Redirecting to your workspace…" />;

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Left brand panel (desktop) */}
      <aside className="relative hidden w-[46%] flex-col justify-between overflow-hidden bg-gradient-to-br from-emerald-800 via-emerald-700 to-teal-900 p-12 text-white lg:flex">
        <div className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-emerald-400/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 -left-20 h-96 w-96 rounded-full bg-teal-300/20 blur-3xl" />

        <div className="relative flex items-center gap-3">
          <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/25 backdrop-blur">
            <Icon name="leaf" size={22} />
          </span>
          <div className="leading-tight">
            <p className="text-lg font-bold tracking-tight">EcoWaste</p>
            <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-emerald-200/80">Waste Platform</p>
          </div>
        </div>

        <div className="relative max-w-md">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald-300/90">Waste Management &amp; Sustainable Development</p>
          <h1 className="mt-4 text-4xl font-bold leading-tight tracking-tight">Cleaner cities start with better data.</h1>
          <p className="mt-4 text-sm leading-relaxed text-emerald-100/85">
            One workspace for citizen reports, field interventions, collection schedules, awareness campaigns and environmental
            indicators.
          </p>

          <ul className="mt-9 grid gap-4">
            {FEATURES.map((f) => (
              <li key={f.title} className="flex items-start gap-3">
                <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/10 text-emerald-200 ring-1 ring-white/15">
                  <Icon name={f.icon} size={17} />
                </span>
                <span>
                  <span className="block text-sm font-semibold text-white">{f.title}</span>
                  <span className="block text-xs leading-relaxed text-emerald-100/75">{f.text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-[11px] text-emerald-100/60">EcoWaste MVP · Maps by OpenStreetMap contributors</p>
      </aside>

      {/* Right form panel */}
      <main className="flex flex-1 items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-md shadow-emerald-600/25">
              <Icon name="leaf" size={22} />
            </span>
            <div className="leading-tight">
              <p className="text-lg font-bold tracking-tight text-slate-900">EcoWaste</p>
              <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-slate-400">Waste Platform</p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card sm:p-8">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">Sign in</h2>
            <p className="mt-1.5 text-sm text-slate-500">Access the waste management dashboard with your staff account.</p>

            {formError && (
              <Alert tone="error" className="mt-5" onDismiss={() => setFormError(null)}>
                {formError}
              </Alert>
            )}

            <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
              <Field label="Email address" htmlFor="email" required error={fieldErrors.email}>
                <Input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@waste.local"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: undefined }));
                  }}
                  aria-invalid={fieldErrors.email ? true : undefined}
                  disabled={submitting}
                />
              </Field>

              <Field label="Password" htmlFor="password" required error={fieldErrors.password}>
                <div className="relative">
                  <Input
                    id="password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: undefined }));
                    }}
                    aria-invalid={fieldErrors.password ? true : undefined}
                    disabled={submitting}
                    className="pr-11"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-slate-400 transition hover:text-slate-600"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    tabIndex={-1}
                  >
                    <Icon name="eye" size={17} />
                  </button>
                </div>
              </Field>

              <Button type="submit" size="lg" loading={submitting} className="w-full">
                {submitting ? 'Signing in…' : 'Sign in'}
                {!submitting && <Icon name="arrowRight" size={16} />}
              </Button>
            </form>

            <div className="mt-7 rounded-xl border border-dashed border-emerald-300 bg-emerald-50/60 p-4">
              <div className="flex items-center gap-2">
                <Icon name="info" size={15} className="text-emerald-600" />
                <p className="text-xs font-semibold uppercase tracking-wide text-emerald-800">Demo accounts</p>
              </div>
              <p className="mt-1 text-xs text-emerald-900/70">Click an account to fill in the demo credentials.</p>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {DEMO_ACCOUNTS.map((account) => (
                  <button
                    key={account.email}
                    type="button"
                    onClick={() => quickFill(account)}
                    disabled={submitting}
                    className="group flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-white px-3 py-2.5 text-left shadow-sm transition hover:border-emerald-400 hover:bg-emerald-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 disabled:opacity-60"
                  >
                    <span className="mt-0.5 text-emerald-600">
                      <Icon name={account.icon} size={16} />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-xs font-semibold text-slate-800">{account.label}</span>
                      <span className="block truncate text-[11px] text-slate-500">{account.email}</span>
                    </span>
                  </button>
                ))}
              </div>
              <p className="mt-3 text-[11px] leading-relaxed text-emerald-900/60">
                Citizen accounts use the EcoWaste mobile app and cannot sign in to this dashboard.
              </p>
            </div>
          </div>

          <p className="mt-6 text-center text-xs text-slate-400">
            Waste Management &amp; Sustainable Development MVP
          </p>
        </div>
      </main>
    </div>
  );
}
