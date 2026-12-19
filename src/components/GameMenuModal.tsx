import React, { useEffect, useState } from 'react';
import {
  Check,
  Compass,
  LogOut,
  Map as MapIcon,
  Play,
  RotateCcw,
  Settings,
  ShoppingBag,
  Star,
  Users,
  X,
} from 'lucide-react';
import { CHARACTERS, type CharacterId } from '../game/gameConfig';

export type GameMenuTab = 'menu' | 'characters' | 'travel';

interface FastTravelSpot {
  id: string;
  name: string;
  region: string;
  x: number;
  z: number;
}

const FAST_TRAVEL_SPOTS: FastTravelSpot[] = [
  { id: 'plaza', name: 'San Verano Plaza', region: 'Downtown Core', x: 0, z: 0 },
  { id: 'dustwater', name: 'Dustwater Junction', region: 'Redrock Desert Town', x: 2450, z: -18 },
  { id: 'solar', name: 'Mojave Solar Array', region: 'Redrock Desert', x: 3100, z: -360 },
  { id: 'pinecrest', name: 'Pinecrest Summit', region: 'Sierra Alpine Outpost', x: -320, z: -2420 },
  { id: 'port', name: 'Port Verano Quay', region: 'Harbor Docks', x: 525, z: 390 },
  { id: 'lighthouse', name: 'Lighthouse Cay', region: 'South Ocean Island', x: -2140, z: 5200 },
  { id: 'obsidian', name: 'Obsidian Bandit Camp', region: 'Volcanic Island', x: 4980, z: 4740 },
  { id: 'palm', name: 'Palm Atoll Cabanas', region: 'Tropical Island', x: -4540, z: 2600 },
  { id: 'bastion', name: 'Fort Bastion Radar', region: 'Northeast Island', x: 1900, z: -6760 },
];

interface GameMenuModalProps {
  open: boolean;
  initialTab: GameMenuTab;
  isDark: boolean;
  characterId: CharacterId;
  cash: number;
  kills: number;
  wantedStars: number;
  biomeLabel: string;
  onResume: () => void;
  onSelectCharacter: (id: CharacterId) => void;
  onOpenInventory: () => void;
  onOpenMap: () => void;
  onOpenSettings: () => void;
  onTeleport: (x: number, z: number) => void;
  onRespawn: () => void;
  onExitToMenu: () => void;
  onClose: () => void;
}

export const GameMenuModal: React.FC<GameMenuModalProps> = ({
  open,
  initialTab,
  isDark,
  characterId,
  cash,
  kills,
  wantedStars,
  biomeLabel,
  onResume,
  onSelectCharacter,
  onOpenInventory,
  onOpenMap,
  onOpenSettings,
  onTeleport,
  onRespawn,
  onExitToMenu,
  onClose,
}) => {
  const [tab, setTab] = useState<GameMenuTab>(initialTab);

  useEffect(() => {
    if (open) setTab(initialTab);
  }, [open, initialTab]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Game Menu"
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/85 p-0 sm:items-center sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`flex max-h-[94dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border-t-2 shadow-2xl sm:max-h-[90vh] sm:rounded-2xl sm:border ${
          isDark
            ? 'border-emerald-500/40 bg-[#070d17] text-slate-100'
            : 'border-emerald-700/30 bg-[#f6f9f7] text-slate-900'
        }`}
      >
        {/* Top Mobile Sheet Handle */}
        <div className="flex justify-center pt-2 sm:hidden">
          <div className={`h-1 w-10 rounded-full ${isDark ? 'bg-slate-700' : 'bg-slate-300'}`} />
        </div>

        {/* Header */}
        <div
          className={`flex items-center justify-between gap-3 border-b px-4 py-3 sm:px-5 ${
            isDark ? 'border-slate-800 bg-[#050a12]' : 'border-slate-200 bg-white'
          }`}
        >
          <div className="min-w-0">
            <h2 className="font-display text-lg font-bold tracking-wider truncate">
              Game Menu
            </h2>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs opacity-80 tabular-nums">
              <span className="font-semibold text-emerald-500">${cash.toLocaleString()}</span>
              <span aria-hidden="true">·</span>
              <span>{kills} KOs</span>
              <span aria-hidden="true">·</span>
              <span className="truncate">{biomeLabel}</span>
              {wantedStars > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-0.5 text-amber-400">
                    {Array.from({ length: wantedStars }).map((_, idx) => (
                      <Star key={idx} className="h-3 w-3 fill-amber-400" />
                    ))}
                  </span>
                </>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close game menu"
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border transition-colors ${
              isDark
                ? 'border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800'
                : 'border-slate-300 bg-slate-100 text-slate-800 hover:bg-slate-200'
            }`}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {tab === 'menu' ? (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={onResume}
                className="flex min-h-[52px] items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-bold text-slate-950 transition-colors hover:bg-emerald-400 sm:col-span-2"
              >
                <Play className="h-4 w-4 fill-current" />
                Resume Game
              </button>

              <button
                type="button"
                onClick={() => setTab('characters')}
                className={`flex min-h-[56px] items-center gap-3 rounded-xl border px-4 py-3 text-left transition-colors ${
                  isDark
                    ? 'border-slate-800 bg-slate-900/90 hover:border-emerald-500/60'
                    : 'border-slate-200 bg-white hover:border-emerald-600'
                }`}
              >
                <Users className="h-5 w-5 shrink-0 text-emerald-500" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold">Switch Character</div>
                  <div className="text-xs opacity-70 truncate">Vex, Kira, Brutus or Nova</div>
                </div>
              </button>

              <button
                type="button"
                onClick={onOpenInventory}
                className={`flex min-h-[56px] items-center gap-3 rounded-xl border px-4 py-3 text-left transition-colors ${
                  isDark
                    ? 'border-slate-800 bg-slate-900/90 hover:border-amber-500/60'
                    : 'border-slate-200 bg-white hover:border-amber-600'
                }`}
              >
                <ShoppingBag className="h-5 w-5 shrink-0 text-amber-500" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold">Armory &amp; Shop</div>
                  <div className="text-xs opacity-70 truncate">Guns, ammo, armor and medkits</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setTab('travel')}
                className={`flex min-h-[56px] items-center gap-3 rounded-xl border px-4 py-3 text-left transition-colors ${
                  isDark
                    ? 'border-slate-800 bg-slate-900/90 hover:border-cyan-500/60'
                    : 'border-slate-200 bg-white hover:border-cyan-600'
                }`}
              >
                <Compass className="h-5 w-5 shrink-0 text-cyan-500" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold">Fast Travel</div>
                  <div className="text-xs opacity-70 truncate">Desert, mountains and islands</div>
                </div>
              </button>

              <button
                type="button"
                onClick={onOpenMap}
                className={`flex min-h-[56px] items-center gap-3 rounded-xl border px-4 py-3 text-left transition-colors ${
                  isDark
                    ? 'border-slate-800 bg-slate-900/90 hover:border-sky-500/60'
                    : 'border-slate-200 bg-white hover:border-sky-600'
                }`}
              >
                <MapIcon className="h-5 w-5 shrink-0 text-sky-500" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold">World Atlas</div>
                  <div className="text-xs opacity-70 truncate">24 km interactive city &amp; sea map</div>
                </div>
              </button>

              <button
                type="button"
                onClick={onOpenSettings}
                className={`flex min-h-[56px] items-center gap-3 rounded-xl border px-4 py-3 text-left transition-colors ${
                  isDark
                    ? 'border-slate-800 bg-slate-900/90 hover:border-slate-600'
                    : 'border-slate-200 bg-white hover:border-slate-400'
                }`}
              >
                <Settings className="h-5 w-5 shrink-0 text-slate-400" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold">Settings</div>
                  <div className="text-xs opacity-70 truncate">Controls, sound and theme</div>
                </div>
              </button>

              <button
                type="button"
                onClick={onRespawn}
                className={`flex min-h-[56px] items-center gap-3 rounded-xl border px-4 py-3 text-left transition-colors ${
                  isDark
                    ? 'border-slate-800 bg-slate-900/90 hover:border-sky-500/60'
                    : 'border-slate-200 bg-white hover:border-sky-600'
                }`}
              >
                <RotateCcw className="h-5 w-5 shrink-0 text-sky-500" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold">Respawn at Plaza</div>
                  <div className="text-xs opacity-70 truncate">Clear heat and return downtown</div>
                </div>
              </button>

              <button
                type="button"
                onClick={onExitToMenu}
                className="flex min-h-[52px] items-center justify-center gap-2 rounded-xl border border-rose-500/40 bg-rose-950/35 px-4 py-3 text-sm font-semibold text-rose-300 transition-colors hover:bg-rose-900/45 sm:col-span-2"
              >
                <LogOut className="h-4 w-4 text-rose-400" />
                Exit to Title Screen
              </button>
            </div>
          ) : tab === 'characters' ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {CHARACTERS.map((char) => {
                const active = characterId === char.id;
                const hpPct = Math.round((char.maxHealth / 150) * 100);
                const arPct = Math.round((char.maxArmor / 140) * 100);
                const spdPct = Math.round((char.speedMult / 1.25) * 100);

                return (
                  <button
                    key={char.id}
                    type="button"
                    onClick={() => {
                      onSelectCharacter(char.id);
                      onResume();
                    }}
                    className={`flex min-h-[120px] flex-col gap-2.5 rounded-xl border p-4 text-left transition-colors ${
                      active
                        ? isDark
                          ? 'border-emerald-400 bg-emerald-950/40'
                          : 'border-emerald-700 bg-emerald-50'
                        : isDark
                          ? 'border-slate-800 bg-slate-900/85 hover:border-slate-600'
                          : 'border-slate-200 bg-white hover:border-slate-400'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-3.5 w-3.5 rounded-full border border-white/40"
                          style={{ backgroundColor: char.swatch }}
                        />
                        <span className="font-display text-base font-bold tracking-wide">
                          {char.name}
                        </span>
                      </div>
                      <span className="flex items-center gap-1 text-xs font-semibold text-emerald-500">
                        {active ? (
                          <>
                            <Check className="h-3.5 w-3.5" />
                            Active
                          </>
                        ) : (
                          'Switch'
                        )}
                      </span>
                    </div>

                    <div className="text-xs opacity-80">
                      <span className="font-medium">{char.codename}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{char.perk}</span>
                    </div>

                    <div className="space-y-1.5 text-[11px] tabular-nums">
                      <div className="flex items-center gap-2">
                        <span className="w-8 opacity-65">HP</span>
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800/60">
                          <div style={{ width: `${hpPct}%` }} className="h-full bg-emerald-400" />
                        </div>
                        <span className="w-8 text-right">{char.maxHealth}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="w-8 opacity-65">Arm</span>
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800/60">
                          <div style={{ width: `${arPct}%` }} className="h-full bg-sky-400" />
                        </div>
                        <span className="w-8 text-right">{char.maxArmor}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="w-8 opacity-65">Spd</span>
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800/60">
                          <div style={{ width: `${spdPct}%` }} className="h-full bg-amber-400" />
                        </div>
                        <span className="w-8 text-right">{Math.round(char.speedMult * 100)}%</span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {FAST_TRAVEL_SPOTS.map((spot) => (
                <button
                  key={spot.id}
                  type="button"
                  onClick={() => {
                    onTeleport(spot.x, spot.z);
                    onResume();
                  }}
                  className={`flex min-h-[54px] items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left transition-colors ${
                    isDark
                      ? 'border-slate-800 bg-slate-900/90 hover:border-cyan-500/60'
                      : 'border-slate-200 bg-white hover:border-cyan-600'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold truncate">{spot.name}</div>
                    <div className="text-xs opacity-70 truncate">{spot.region}</div>
                  </div>
                  <Compass className="h-4 w-4 shrink-0 text-cyan-500" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Thumb-Friendly Bottom Tab Bar */}
        <nav
          aria-label="Menu navigation"
          className={`grid grid-cols-3 border-t pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-1 ${
            isDark ? 'border-slate-800 bg-[#050a12]' : 'border-slate-200 bg-white'
          }`}
        >
          <button
            type="button"
            onClick={() => setTab('menu')}
            className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 text-xs font-medium transition-colors ${
              tab === 'menu'
                ? 'text-emerald-500'
                : isDark
                  ? 'text-slate-400 hover:text-slate-200'
                  : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <Play className="h-4 w-4" />
            <span>Menu</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('characters')}
            className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 text-xs font-medium transition-colors ${
              tab === 'characters'
                ? 'text-emerald-500'
                : isDark
                  ? 'text-slate-400 hover:text-slate-200'
                  : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <Users className="h-4 w-4" />
            <span>Characters</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('travel')}
            className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 text-xs font-medium transition-colors ${
              tab === 'travel'
                ? 'text-emerald-500'
                : isDark
                  ? 'text-slate-400 hover:text-slate-200'
                  : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <Compass className="h-4 w-4" />
            <span>Travel</span>
          </button>
        </nav>
      </div>
    </div>
  );
};
