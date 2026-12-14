'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  CalendarDays,
  ShoppingCart,
  Sparkles,
  BookOpen,
  Wallet,
  Settings,
  Sun,
  Moon,
  ExternalLink,
} from 'lucide-react';
import { useTheme } from '../ThemeProvider';

interface NavMeta {
  flaggedItemsCount: number;
  helperUrl: string;
  householdName: string;
  floatBalance: number;
  isLowFloat: boolean;
}

export function OwnerShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [meta, setMeta] = useState<NavMeta>({
    flaggedItemsCount: 0,
    helperUrl: '',
    householdName: 'Meal Planner Buddy',
    floatBalance: 0,
    isLowFloat: false,
  });

  useEffect(() => {
    fetch('/api/household')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data) return;
        if (data.household && data.household.onboardingCompleted === false) {
          router.replace('/onboarding');
          return;
        }
        setMeta({
          flaggedItemsCount: data.flaggedItemsCount || 0,
          helperUrl: data.helperUrl || '',
          householdName: data.household?.name || 'Meal Planner Buddy',
          floatBalance: data.floatSummary?.currentBalanceSgd ?? 0,
          isLowFloat: Boolean(data.floatSummary?.isLow),
        });
      })
      .catch(() => {});
  }, [pathname]);

  const navItems = [
    { href: '/calendar', label: 'Calendar', icon: CalendarDays },
    { href: '/shop', label: 'Shop', icon: ShoppingCart },
    { href: '/sous-chef', label: 'Sous-Chef', icon: Sparkles, highlight: true },
    { href: '/recipes', label: 'Recipes', icon: BookOpen },
    { href: '/budget', label: 'Budget', icon: Wallet, badge: meta.flaggedItemsCount },
  ];

  return (
    <div className="min-h-screen flex flex-col lg:flex-row">
      {/* Desktop Left Navigation Rail */}
      <aside
        className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 border-r px-4 py-5 justify-between"
        style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="space-y-6">
          <div className="flex items-center gap-3 px-2">
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center font-bold text-sm"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
            >
              MB
            </div>
            <div className="min-w-0">
              <div className="font-bold text-sm truncate">Meal Planner Buddy</div>
              <div className="text-xs truncate" style={{ color: 'var(--text-secondary)' }}>
                {meta.householdName}
              </div>
            </div>
          </div>

          <nav className="space-y-1.5">
            {navItems.map((item) => {
              const active = pathname.startsWith(item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors"
                  style={
                    active
                      ? { backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }
                      : item.highlight
                        ? { color: 'var(--accent)' }
                        : { color: 'var(--text-secondary)' }
                  }
                >
                  <span className="flex items-center gap-3">
                    <Icon className="w-4 h-4" />
                    {item.label}
                  </span>
                  {item.badge && item.badge > 0 ? (
                    <span
                      className="text-xs font-semibold px-2 py-0.5 rounded-full tabular-nums"
                      style={{ backgroundColor: 'var(--amber)', color: '#04131c' }}
                    >
                      {item.badge}
                    </span>
                  ) : null}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="space-y-2 pt-4 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
          {meta.helperUrl ? (
            <Link
              href={meta.helperUrl.replace(/^https?:\/\/[^/]+/, '')}
              className="flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium btn-ghost"
            >
              <span>Open Helper Portal</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          ) : null}
          <div className="flex items-center gap-2">
            <Link
              href="/settings"
              className="flex-1 flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium btn-ghost"
              style={
                pathname.startsWith('/settings')
                  ? { borderColor: 'var(--accent)', color: 'var(--accent)' }
                  : undefined
              }
            >
              <Settings className="w-3.5 h-3.5" />
              Settings
            </Link>
            <button
              onClick={toggleTheme}
              title="Toggle Light / Dark mode"
              className="p-2 rounded-xl btn-ghost cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header
        className="lg:hidden sticky top-0 z-30 flex items-center justify-between px-4 py-3 border-b backdrop-blur-md"
        style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-2.5">
          <div
            className="w-7 h-7 rounded-lg flex items-center justify-center font-bold text-xs"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-text)' }}
          >
            MB
          </div>
          <span className="font-bold text-sm tracking-tight">Meal Planner Buddy</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={toggleTheme}
            aria-label="Toggle theme"
            className="p-2 rounded-xl btn-ghost cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          <Link
            href="/settings"
            aria-label="Settings"
            className="p-2 rounded-xl btn-ghost"
            style={pathname.startsWith('/settings') ? { color: 'var(--accent)' } : undefined}
          >
            <Settings className="w-4 h-4" />
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 lg:pl-64 pb-24 lg:pb-10">
        <div className="max-w-6xl mx-auto px-3.5 sm:px-6 py-4 sm:py-6">{children}</div>
      </main>

      {/* Mobile 5-Tab Bottom Bar */}
      <nav
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t px-2 pt-1.5 pb-2.5 flex items-center justify-around"
        style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-subtle)' }}
      >
        {navItems.map((item) => {
          const active = pathname.startsWith(item.href);
          const Icon = item.icon;
          if (item.highlight) {
            return (
              <Link
                key={item.href}
                href={item.href}
                className="flex flex-col items-center -mt-5"
              >
                <span
                  className="w-12 h-12 rounded-2xl flex items-center justify-center shadow-lg"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: 'var(--accent-text)',
                    boxShadow: active ? '0 0 0 3px var(--accent-soft)' : undefined,
                  }}
                >
                  <Icon className="w-5 h-5" />
                </span>
                <span
                  className="text-[10px] font-semibold mt-1"
                  style={{ color: active ? 'var(--accent)' : 'var(--text-secondary)' }}
                >
                  {item.label}
                </span>
              </Link>
            );
          }

          return (
            <Link
              key={item.href}
              href={item.href}
              className="relative flex flex-col items-center py-1 px-2 min-w-[56px]"
              style={{ color: active ? 'var(--accent)' : 'var(--text-secondary)' }}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-medium mt-1">{item.label}</span>
              {item.badge && item.badge > 0 ? (
                <span
                  className="absolute top-0 right-1.5 min-w-[16px] h-4 px-1 rounded-full text-[10px] font-bold flex items-center justify-center tabular-nums"
                  style={{ backgroundColor: 'var(--amber)', color: '#04131c' }}
                >
                  {item.badge}
                </span>
              ) : null}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
