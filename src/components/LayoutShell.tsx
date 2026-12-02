import React, { useState } from 'react';
import {
  Activity,
  BarChart3,
  Bot,
  Camera,
  Dumbbell,
  Languages,
  LayoutDashboard,
  Lock,
  MoreHorizontal,
  ScanLine,
  Settings,
  Utensils,
  Wallet,
  X,
} from 'lucide-react';
import type { Language, NavSection } from '../types/fitness';
import { DICTIONARY } from '../lib/i18n';

interface LayoutShellProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  language: Language;
  onToggleLanguage: () => void;
  onQuickScanMeal: () => void;
  hasPasscode: boolean;
  onLockSession: () => void;
  userName: string;
  phaseLabel: string;
  children: React.ReactNode;
}

const NAV_ITEMS: { id: NavSection; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', icon: LayoutDashboard },
  { id: 'workout', icon: Dumbbell },
  { id: 'nutrition', icon: Utensils },
  { id: 'meal-planner', icon: Wallet },
  { id: 'transformation', icon: Camera },
  { id: 'analytics', icon: BarChart3 },
  { id: 'coach', icon: Bot },
  { id: 'profile', icon: Settings },
];

const MOBILE_PRIMARY_TABS: NavSection[] = ['dashboard', 'workout', 'nutrition', 'coach'];

export function LayoutShell({
  activeSection,
  onSelectSection,
  language,
  onToggleLanguage,
  onQuickScanMeal,
  hasPasscode,
  onLockSession,
  userName,
  phaseLabel,
  children,
}: LayoutShellProps) {
  const t = DICTIONARY[language];
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);

  return (
    <div
      dir={language === 'fa' ? 'rtl' : 'ltr'}
      className="min-h-screen bg-[#090A0C] text-[#F4F5F7] flex flex-col lg:flex-row"
    >
      {/* Desktop Left/Start Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen bg-[#0E1014] border-e border-[#1E222B]">
        <div className="h-16 px-5 flex items-center justify-between border-b border-[#1E222B]">
          <button
            type="button"
            onClick={() => onSelectSection('dashboard')}
            className="flex items-center gap-2.5 text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A3E635] rounded-md"
          >
            <span className="w-7 h-7 rounded-md bg-[#A3E635] text-[#090A0C] flex items-center justify-center">
              <Activity className="w-4 h-4 stroke-[2.5]" />
            </span>
            <span className="text-lg font-bold tracking-tight text-[#F4F5F7] whitespace-nowrap shrink-0">
              {t.brand}
            </span>
          </button>
          <button
            type="button"
            onClick={onToggleLanguage}
            aria-label={language === 'en' ? 'Switch to Persian' : 'Switch to English'}
            className="px-2.5 py-1.5 text-xs font-medium text-[#A1A8B8] hover:text-[#F4F5F7] hover:bg-[#181B22] rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            {t.common.languageToggle}
          </button>
        </div>

        <nav aria-label="Primary navigation" className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {NAV_ITEMS.map(({ id, icon: Icon }) => {
            const active = activeSection === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectSection(id)}
                aria-current={active ? 'page' : undefined}
                className={`w-full min-h-[42px] px-3 py-2 rounded-lg flex items-center gap-3 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#181C24] text-[#A3E635]'
                    : 'text-[#9DA5B4] hover:text-[#F4F5F7] hover:bg-[#14171E]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{t.nav[id]}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#1E222B] space-y-3">
          <button
            type="button"
            onClick={onQuickScanMeal}
            className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-[#A3E635] hover:bg-[#B4F052] text-[#090A0C] font-semibold text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            <ScanLine className="w-4 h-4 shrink-0" />
            <span>{t.dashboard.scanMeal}</span>
          </button>
          <div className="flex items-center justify-between text-xs text-[#8E95A4] px-1">
            <span className="truncate">{userName}</span>
            {hasPasscode && (
              <button
                type="button"
                onClick={onLockSession}
                aria-label="Lock session"
                className="p-1.5 text-[#8E95A4] hover:text-[#F4F5F7] rounded transition-colors"
              >
                <Lock className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Mobile Compact Sticky Top Bar (52px — within 15% mobile sticky cap with 60px bottom bar) */}
      <header className="lg:hidden sticky top-0 z-30 h-[52px] px-4 bg-[#0E1014]/95 backdrop-blur-md border-b border-[#1E222B] flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onSelectSection('dashboard')}
          className="flex items-center gap-2 whitespace-nowrap shrink-0"
        >
          <span className="w-6 h-6 rounded bg-[#A3E635] text-[#090A0C] flex items-center justify-center">
            <Activity className="w-3.5 h-3.5 stroke-[2.5]" />
          </span>
          <span className="text-base font-bold text-[#F4F5F7]">{t.brand}</span>
        </button>

        <span className="text-xs font-medium text-[#9DA5B4] truncate">
          {t.nav[activeSection]}
        </span>

        <button
          type="button"
          onClick={onToggleLanguage}
          aria-label="Toggle language"
          className="min-h-[36px] px-2.5 text-xs font-medium text-[#D1D6E0] hover:text-[#A3E635] flex items-center gap-1 whitespace-nowrap shrink-0"
        >
          <Languages className="w-3.5 h-3.5" />
          <span>{t.common.languageToggle}</span>
        </button>
      </header>

      {/* Main Content Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Desktop Contextual Header Bar */}
        <header className="hidden lg:flex h-16 px-8 items-center justify-between gap-8 border-b border-[#1E222B] bg-[#090A0C]/90 sticky top-0 z-20 backdrop-blur-md">
          <div className="flex items-center gap-3 min-w-0">
            <h1 className="text-base font-semibold text-[#F4F5F7] truncate">
              {t.nav[activeSection]}
            </h1>
            <span aria-hidden="true" className="text-[#3C4252]">/</span>
            <span className="text-xs text-[#8E95A4] truncate">{phaseLabel}</span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onQuickScanMeal}
              className="px-3.5 py-2 rounded-lg border border-[#262B36] hover:border-[#3A4152] text-xs font-medium text-[#E2E6EE] flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
            >
              <ScanLine className="w-3.5 h-3.5 text-[#A3E635]" />
              <span>{t.dashboard.scanMeal}</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectSection('workout')}
              className="px-4 py-2 rounded-lg bg-[#A3E635] hover:bg-[#B4F052] text-[#090A0C] text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              {t.dashboard.startWorkout}
            </button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-10">
          {children}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation Bar (60px height) */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 h-[60px] bg-[#0E1014]/95 backdrop-blur-md border-t border-[#1E222B] grid grid-cols-5 items-center"
      >
        {MOBILE_PRIMARY_TABS.map((id) => {
          const item = NAV_ITEMS.find((n) => n.id === id)!;
          const Icon = item.icon;
          const active = activeSection === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                setMobileMoreOpen(false);
                onSelectSection(id);
              }}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-1 transition-colors ${
                active ? 'text-[#A3E635]' : 'text-[#8E95A4]'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-medium truncate max-w-[70px]">
                {t.nav[id].split(' ')[0]}
              </span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => setMobileMoreOpen((v) => !v)}
          aria-expanded={mobileMoreOpen}
          className={`min-h-[48px] flex flex-col items-center justify-center gap-1 transition-colors ${
            mobileMoreOpen ||
            !MOBILE_PRIMARY_TABS.includes(activeSection)
              ? 'text-[#A3E635]'
              : 'text-[#8E95A4]'
          }`}
        >
          <MoreHorizontal className="w-5 h-5" />
          <span className="text-[10px] font-medium">{t.common.more}</span>
        </button>
      </nav>

      {/* Mobile Secondary Modules Sheet */}
      {mobileMoreOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex flex-col justify-end bg-black/70 backdrop-blur-xs">
          <div className="bg-[#111318] border-t border-[#232732] rounded-t-2xl p-5 space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-[#1E222B]">
              <span className="text-sm font-semibold text-[#F4F5F7]">{t.common.more}</span>
              <button
                type="button"
                onClick={() => setMobileMoreOpen(false)}
                aria-label={t.common.close}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-[#9DA5B4]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {NAV_ITEMS.filter((n) => !MOBILE_PRIMARY_TABS.includes(n.id)).map(({ id, icon: Icon }) => {
                const active = activeSection === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setMobileMoreOpen(false);
                      onSelectSection(id);
                    }}
                    className={`min-h-[52px] px-3.5 py-3 rounded-xl border text-start flex items-center gap-2.5 text-sm font-medium ${
                      active
                        ? 'bg-[#181C24] border-[#A3E635]/50 text-[#A3E635]'
                        : 'bg-[#14171E] border-[#232732] text-[#E2E6EE]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{t.nav[id]}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
