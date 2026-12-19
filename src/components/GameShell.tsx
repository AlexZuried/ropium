import React from 'react';
import {
  Award,
  Backpack,
  Bell,
  Calendar,
  Compass,
  Flag,
  Gamepad2,
  Gift,
  HelpCircle,
  Home,
  LayoutGrid,
  Map as MapIcon,
  Settings,
  ShoppingBag,
  Trophy,
  User,
  Users,
} from 'lucide-react';
import type { AppScreen, PlayerAccount, PlayerProgress } from '../game/playerStore';
import { CurrencyBar, PlayNowButton, ProfileAvatar } from './GameUI';

const PRIMARY_NAV: { id: AppScreen; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'world', label: 'World Atlas', icon: MapIcon },
  { id: 'lobby', label: 'Lobby', icon: Users },
  { id: 'games', label: 'Modes', icon: Gamepad2 },
  { id: 'levels', label: 'Levels', icon: Flag },
  { id: 'missions', label: 'Missions', icon: Compass },
];

const HUB_NAV: { id: AppScreen; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'inventory', label: 'Inventory', icon: Backpack },
  { id: 'shop', label: 'Shop', icon: ShoppingBag },
  { id: 'rewards', label: 'Rewards', icon: Gift },
  { id: 'daily', label: 'Daily', icon: Calendar },
  { id: 'achievements', label: 'Badges', icon: Award },
  { id: 'leaderboard', label: 'Rankings', icon: Trophy },
];

const UTILITY_NAV: { id: AppScreen; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'menu', label: 'All Menu', icon: LayoutGrid },
  { id: 'profile', label: 'Profile', icon: User },
  { id: 'notifications', label: 'Alerts', icon: Bell },
  { id: 'settings', label: 'Settings', icon: Settings },
  { id: 'help', label: 'Help', icon: HelpCircle },
];

const MOBILE_TABS: { id: AppScreen; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'world', label: 'World', icon: MapIcon },
  { id: 'lobby', label: 'Lobby', icon: Users },
  { id: 'shop', label: 'Shop', icon: ShoppingBag },
  { id: 'menu', label: 'Menu', icon: LayoutGrid },
];

export function GameShell({
  activeScreen,
  onNavigate,
  onPlayNow,
  account,
  progress,
  unreadCount,
  pendingRewardsCount,
  children,
}: {
  activeScreen: AppScreen;
  onNavigate: (screen: AppScreen) => void;
  onPlayNow: () => void;
  account: PlayerAccount | null;
  progress: PlayerProgress;
  unreadCount: number;
  pendingRewardsCount: number;
  children: React.ReactNode;
}) {
  const renderNavBtn = (item: {
    id: AppScreen;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }) => {
    const Icon = item.icon;
    const active = activeScreen === item.id;
    const badge =
      item.id === 'notifications' && unreadCount > 0
        ? unreadCount
        : item.id === 'rewards' && pendingRewardsCount > 0
          ? pendingRewardsCount
          : 0;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => onNavigate(item.id)}
        className={`flex h-10 w-full items-center justify-between gap-2 rounded-lg px-3 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          active
            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/80 dark:hover:text-slate-100'
        }`}
      >
        <span className="flex items-center gap-2.5 truncate">
          <Icon className="h-4 w-4 shrink-0" />
          <span>{item.label}</span>
        </span>
        {badge > 0 && (
          <span className="font-mono-tabular text-xs font-semibold text-amber-600 dark:text-amber-400">
            {badge}
          </span>
        )}
      </button>
    );
  };

  return (
    <div className="fixed inset-0 z-30 flex bg-[#f3f6f4] text-slate-900 dark:bg-[#060a12] dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden w-56 shrink-0 flex-col border-r border-slate-200 bg-white dark:border-slate-800/80 dark:bg-[#090f1a] lg:flex">
        <div className="flex h-16 items-center px-5">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="font-display text-xl font-bold tracking-[0.14em] text-slate-900 dark:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            ROPIUM
          </button>
        </div>

        <nav className="flex flex-1 flex-col gap-5 overflow-y-auto px-3 pb-4">
          <div className="space-y-0.5">
            <div className="px-3 pb-1 text-[11px] font-medium text-slate-400 dark:text-slate-500">
              Play
            </div>
            {PRIMARY_NAV.map(renderNavBtn)}
          </div>

          <div className="space-y-0.5">
            <div className="px-3 pb-1 text-[11px] font-medium text-slate-400 dark:text-slate-500">
              Progression
            </div>
            {HUB_NAV.map(renderNavBtn)}
          </div>

          <div className="space-y-0.5">
            <div className="px-3 pb-1 text-[11px] font-medium text-slate-400 dark:text-slate-500">
              Account
            </div>
            {UTILITY_NAV.map(renderNavBtn)}
          </div>
        </nav>

        <div className="border-t border-slate-200 p-3 dark:border-slate-800/80">
          <button
            type="button"
            onClick={() => onNavigate('profile')}
            className="flex w-full items-center gap-2.5 rounded-lg p-2 text-left transition-colors hover:bg-slate-100 dark:hover:bg-slate-800/80 cursor-pointer"
          >
            <ProfileAvatar
              avatarId={account?.avatarId ?? 'visor'}
              name={account?.displayName ?? 'Guest'}
              size="sm"
            />
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                {account?.displayName ?? 'Guest Player'}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Level {progress.level}
              </div>
            </div>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Clean Single-Row Top Header */}
        <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 pt-[env(safe-area-inset-top)] dark:border-slate-800/80 dark:bg-[#090f1a]/95 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="font-display text-lg font-bold tracking-[0.14em] text-slate-900 dark:text-white whitespace-nowrap shrink-0 lg:hidden cursor-pointer"
            >
              ROPIUM
            </button>
            <CurrencyBar cash={progress.cash} gems={progress.gems} level={progress.level} />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('notifications')}
              aria-label="Notifications"
              className="relative flex h-10 w-10 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute right-1.5 top-1.5 font-mono-tabular text-[9px] font-bold text-amber-500">
                  {unreadCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('profile')}
              aria-label="Open player profile"
              className="hidden sm:flex cursor-pointer"
            >
              <ProfileAvatar
                avatarId={account?.avatarId ?? 'visor'}
                name={account?.displayName ?? 'Guest'}
                size="sm"
              />
            </button>
            <PlayNowButton label="Play Now" onClick={onPlayNow} size="sm" />
          </div>
        </header>

        {/* Scrollable Screen Body */}
        <main className="flex-1 overflow-y-auto px-4 pb-24 pt-5 sm:px-6 lg:pb-8">
          <div className="mx-auto w-full max-w-6xl space-y-6">{children}</div>
          <footer className="mx-auto mt-10 flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-5 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <span>ROPIUM Open-World Game · Local device save active</span>
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => onNavigate('help')}
                className="hover:text-slate-900 dark:hover:text-slate-200 cursor-pointer"
              >
                Help &amp; Support
              </button>
              <button
                type="button"
                onClick={() => onNavigate('settings')}
                className="hover:text-slate-900 dark:hover:text-slate-200 cursor-pointer"
              >
                Settings
              </button>
            </div>
          </footer>
        </main>

        {/* Mobile Fixed Bottom Navigation Bar */}
        <nav className="fixed bottom-0 left-0 right-0 z-40 grid grid-cols-5 border-t border-slate-200 bg-white/95 pb-[max(0.25rem,env(safe-area-inset-bottom))] backdrop-blur-md dark:border-slate-800 dark:bg-[#090f1a]/95 lg:hidden">
          {MOBILE_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeScreen === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onNavigate(tab.id)}
                className={`flex h-14 flex-col items-center justify-center gap-1 text-[10px] font-medium transition-colors cursor-pointer ${
                  active
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span className="leading-none">{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
