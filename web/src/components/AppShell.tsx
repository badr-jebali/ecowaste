'use client';

import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/lib/auth';
import type { Role } from '@/lib/types';
import { Badge, Spinner, cn } from './ui';
import { Icon } from './Icon';
import type { IconName } from './Icon';
import { ROLE_META, fullName, initials } from '@/lib/format';

interface NavItem {
  href: string;
  label: string;
  icon: IconName;
  roles: Role[];
}

const NAV_SECTIONS: { title: string; items: NavItem[] }[] = [
  {
    title: 'Overview',
    items: [
      { href: '/dashboard', label: 'Dashboard', icon: 'dashboard', roles: ['ADMIN'] },
      { href: '/map', label: 'Map', icon: 'map', roles: ['ADMIN', 'OPERATOR'] },
    ],
  },
  {
    title: 'Operations',
    items: [
      { href: '/reports', label: 'Reports', icon: 'reports', roles: ['ADMIN', 'OPERATOR'] },
      { href: '/interventions', label: 'Interventions', icon: 'truck', roles: ['ADMIN', 'OPERATOR'] },
      { href: '/collection-points', label: 'Collection points', icon: 'pin', roles: ['ADMIN'] },
      { href: '/schedules', label: 'Schedules', icon: 'calendar', roles: ['ADMIN'] },
    ],
  },
  {
    title: 'Engagement',
    items: [
      { href: '/campaigns', label: 'Campaigns', icon: 'megaphone', roles: ['ADMIN'] },
      { href: '/categories', label: 'Categories', icon: 'tag', roles: ['ADMIN'] },
      { href: '/objectives', label: 'Objectives & indicators', icon: 'target', roles: ['ADMIN'] },
    ],
  },
  {
    title: 'Administration',
    items: [{ href: '/users', label: 'Users', icon: 'users', roles: ['ADMIN'] }],
  },
];

function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <Link href="/" className="flex items-center gap-3">
      <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-md shadow-emerald-900/20">
        <Icon name="leaf" size={20} />
      </span>
      {!compact && (
        <span className="leading-tight">
          <span className="block text-base font-bold tracking-tight text-white">EcoWaste</span>
          <span className="block text-[11px] font-medium uppercase tracking-[0.14em] text-emerald-200/80">Waste Platform</span>
        </span>
      )}
    </Link>
  );
}

export function FullScreenLoader({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-50">
      <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-lg shadow-emerald-600/30">
        <Icon name="leaf" size={24} />
      </span>
      <div className="flex items-center gap-2 text-sm font-medium text-slate-500">
        <Spinner size={16} />
        {label}
      </div>
    </div>
  );
}

export default function AppShell({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  // Close the mobile drawer whenever the route changes.
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  if (!user) return null;

  const sections = NAV_SECTIONS.map((section) => ({
    title: section.title,
    items: section.items.filter((item) => item.roles.includes(user.role)),
  })).filter((section) => section.items.length > 0);

  const roleMeta = ROLE_META[user.role];

  const sidebarContent = (
    <div className="flex h-full flex-col bg-slate-900 text-slate-300">
      <div className="flex h-16 shrink-0 items-center justify-between px-5">
        <BrandMark />
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
          aria-label="Close navigation"
        >
          <Icon name="x" size={18} />
        </button>
      </div>

      <nav className="ew-scroll flex-1 space-y-6 overflow-y-auto px-3 pb-6 pt-3" aria-label="Main navigation">
        {sections.map((section) => (
          <div key={section.title}>
            <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">{section.title}</p>
            <ul className="space-y-1">
              {section.items.map((item) => {
                const active = isActive(pathname, item.href);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? 'page' : undefined}
                      className={cn(
                        'group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition',
                        active
                          ? 'bg-emerald-500/15 text-white ring-1 ring-inset ring-emerald-400/30'
                          : 'text-slate-400 hover:bg-slate-800/70 hover:text-white',
                      )}
                    >
                      <Icon
                        name={item.icon}
                        size={18}
                        className={cn('shrink-0 transition', active ? 'text-emerald-400' : 'text-slate-500 group-hover:text-slate-300')}
                      />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="shrink-0 border-t border-slate-800 p-4">
        <div className="rounded-xl bg-slate-800/60 p-3">
          <p className="text-xs font-semibold text-slate-200">Waste Management &amp; Sustainable Development</p>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
            Reports, field interventions, schedules and environmental indicators in one place.
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-72 lg:block">{sidebarContent}</aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
          <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-72 max-w-[85vw] shadow-2xl">{sidebarContent}</div>
        </div>
      )}

      <div className="flex min-h-screen flex-col lg:pl-72">
        {/* Top bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-200/80 bg-white/85 px-4 backdrop-blur sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-slate-600 transition hover:bg-slate-100 lg:hidden"
              aria-label="Open navigation"
            >
              <Icon name="menu" size={20} />
            </button>
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white lg:hidden">
              <Icon name="leaf" size={18} />
            </span>
            <div className="hidden min-w-0 lg:block">
              <p className="text-xs font-medium text-slate-400">Waste Management &amp; Sustainable Development</p>
              <p className="truncate text-sm font-semibold text-slate-800">Operations dashboard</p>
            </div>
            <span className="text-sm font-bold text-slate-900 lg:hidden">EcoWaste</span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <div className="flex items-center gap-2.5 rounded-full border border-slate-200 bg-white py-1 pl-1 pr-2 shadow-sm sm:pr-3.5">
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-700">
                {initials(user)}
              </span>
              <span className="hidden min-w-0 leading-tight sm:block">
                <span className="block max-w-[160px] truncate text-sm font-semibold text-slate-800">{fullName(user)}</span>
                <span className="block text-[11px] font-medium text-slate-500">{roleMeta.label}</span>
              </span>
              <span className="sm:hidden">
                <Badge tone={roleMeta.tone}>{roleMeta.label}</Badge>
              </span>
            </div>
            <button
              type="button"
              onClick={logout}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2"
              title="Sign out"
            >
              <Icon name="logout" size={16} />
              <span className="hidden sm:inline">Sign out</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>

        <footer className="mx-auto w-full max-w-[1440px] px-4 pb-6 text-center text-[11px] text-slate-400 sm:px-6 lg:px-8">
          EcoWaste MVP · Map data &copy; OpenStreetMap contributors
        </footer>
      </div>
    </div>
  );
}
