import React, { useEffect, useState } from 'react';
import {
  Check,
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

export type GameMenuTab = 'menu' | 'characters';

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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border-2 font-mono shadow-2xl ${
          isDark
            ? 'border-emerald-500/45 bg-[#070d17] text-slate-100'
            : 'border-emerald-700/35 bg-[#f7faf8] text-slate-900'
        }`}
      >
        {/* Header */}
        <div
          className={`flex items-center justify-between border-b px-5 py-3.5 ${
            isDark ? 'border-emerald-500/25 bg-[#050a12]' : 'border-emerald-800/20 bg-white'
          }`}
        >
          <div>
            <h2 className="font-display text-lg font-black tracking-[0.18em]">
              ROPIUM // PAUSED
            </h2>
            <div className="mt-0.5 flex flex-wrap items-center gap-3 text-[11px] opacity-80">
              <span className="font-bold text-emerald-400">${cash.toLocaleString()}</span>
              <span>KO: {kills}</span>
              <span>{biomeLabel}</span>
              {wantedStars > 0 && (
                <span className="inline-flex items-center gap-0.5 text-amber-400">
                  {Array.from({ length: wantedStars }).map((_, idx) => (
                    <Star key={idx} className="h-3 w-3 fill-amber-400" />
                  ))}
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close game menu"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-current/20 hover:opacity-80"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-current/15 px-5 pt-3 text-xs font-bold">
          <button
            type="button"
            onClick={() => setTab('menu')}
            className={`border-b-2 px-4 py-2 tracking-wider transition-colors ${
              tab === 'menu'
                ? 'border-emerald-400 text-emerald-400'
                : 'border-transparent opacity-65 hover:opacity-100'
            }`}
          >
            GAME MENU
          </button>
          <button
            type="button"
            onClick={() => setTab('characters')}
            className={`flex items-center gap-1.5 border-b-2 px-4 py-2 tracking-wider transition-colors ${
              tab === 'characters'
                ? 'border-emerald-400 text-emerald-400'
                : 'border-transparent opacity-65 hover:opacity-100'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            SWITCH CHARACTER
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'menu' ? (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={onResume}
                className="flex min-h-[52px] items-center justify-center gap-2 rounded-lg bg-emerald-500 px-4 py-3 text-sm font-black tracking-widest text-slate-950 transition-colors hover:bg-emerald-400 sm:col-span-2"
              >
                <Play className="h-4 w-4 fill-current" />
                RESUME GAME
              </button>

              <button
                type="button"
                onClick={() => setTab('characters')}
                className={`flex min-h-[48px] items-center gap-3 rounded-lg border px-4 py-3 text-left transition-colors ${
                  isDark
                    ? 'border-white/15 bg-slate-900/80 hover:border-emerald-400'
                    : 'border-slate-300 bg-white hover:border-emerald-600'
                }`}
              >
                <Users className="h-5 w-5 text-emerald-400" />
                <div>
                  <div className="text-xs font-black tracking-wider">SWITCH CHARACTER</div>
                  <div className="text-[10px] opacity-70">Swap between VEX, KIRA, BRUTUS &amp; NOVA</div>
                </div>
              </button>

              <button
                type="button"
                onClick={onOpenInventory}
                className={`flex min-h-[48px] items-center gap-3 rounded-lg border px-4 py-3 text-left transition-colors ${
                  isDark
                    ? 'border-white/15 bg-slate-900/80 hover:border-amber-400'
                    : 'border-slate-300 bg-white hover:border-amber-600'
                }`}
              >
                <ShoppingBag className="h-5 w-5 text-amber-400" />
                <div>
                  <div className="text-xs font-black tracking-wider">INVENTORY &amp; SHOP</div>
                  <div className="text-[10px] opacity-70">Guns, reserve ammo, armor &amp; medkits</div>
                </div>
              </button>

              <button
                type="button"
                onClick={onOpenMap}
                className={`flex min-h-[48px] items-center gap-3 rounded-lg border px-4 py-3 text-left transition-colors ${
                  isDark
                    ? 'border-white/15 bg-slate-900/80 hover:border-cyan-400'
                    : 'border-slate-300 bg-white hover:border-cyan-600'
                }`}
              >
                <MapIcon className="h-5 w-5 text-cyan-400" />
                <div>
                  <div className="text-xs font-black tracking-wider">24 KM WORLD ATLAS</div>
                  <div className="text-[10px] opacity-70">Desert, Sierra peaks, city &amp; 5 islands</div>
                </div>
              </button>

              <button
                type="button"
                onClick={onOpenSettings}
                className={`flex min-h-[48px] items-center gap-3 rounded-lg border px-4 py-3 text-left transition-colors ${
                  isDark
                    ? 'border-white/15 bg-slate-900/80 hover:border-white/40'
                    : 'border-slate-300 bg-white hover:border-slate-500'
                }`}
              >
                <Settings className="h-5 w-5 text-slate-400" />
                <div>
                  <div className="text-xs font-black tracking-wider">SETTINGS</div>
                  <div className="text-[10px] opacity-70">Audio, theme, sensitivity &amp; driving mode</div>
                </div>
              </button>

              <button
                type="button"
                onClick={onRespawn}
                className={`flex min-h-[48px] items-center gap-3 rounded-lg border px-4 py-3 text-left transition-colors ${
                  isDark
                    ? 'border-sky-500/35 bg-slate-900/80 hover:border-sky-400'
                    : 'border-sky-500/30 bg-white hover:border-sky-600'
                }`}
              >
                <RotateCcw className="h-5 w-5 text-sky-400" />
                <div>
                  <div className="text-xs font-black tracking-wider">RESPAWN AT CITY</div>
                  <div className="text-[10px] opacity-70">Return to San Verano central plaza</div>
                </div>
              </button>

              <button
                type="button"
                onClick={onExitToMenu}
                className="flex min-h-[48px] items-center gap-3 rounded-lg border border-rose-500/45 bg-rose-950/35 px-4 py-3 text-left text-rose-300 transition-colors hover:bg-rose-900/45"
              >
                <LogOut className="h-5 w-5 text-rose-400" />
                <div>
                  <div className="text-xs font-black tracking-wider">EXIT TO TITLE MENU</div>
                  <div className="text-[10px] opacity-75">Leave active session &amp; switch storyline</div>
                </div>
              </button>
            </div>
          ) : (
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
                    className={`flex flex-col gap-2.5 rounded-xl border-2 p-4 text-left transition-colors ${
                      active
                        ? isDark
                          ? 'border-emerald-400 bg-emerald-950/40'
                          : 'border-emerald-700 bg-emerald-50'
                        : isDark
                          ? 'border-white/15 bg-slate-900/80 hover:border-white/40'
                          : 'border-slate-300 bg-white hover:border-slate-500'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-3.5 w-3.5 rounded-full border border-white/50"
                          style={{ backgroundColor: char.swatch }}
                        />
                        <span className="font-display text-base font-black tracking-widest">
                          {char.name}
                        </span>
                      </div>
                      {active ? (
                        <span className="flex items-center gap-1 rounded bg-emerald-500 px-2 py-0.5 text-[10px] font-black text-slate-950">
                          <Check className="h-3 w-3" />
                          ACTIVE
                        </span>
                      ) : (
                        <span className="text-[10px] font-bold opacity-65">DEPLOY</span>
                      )}
                    </div>

                    <div>
                      <div className="text-[11px] font-bold text-emerald-400">{char.codename}</div>
                      <div className="text-[11px] opacity-80">{char.perk}</div>
                    </div>

                    <div className="space-y-1 text-[10px]">
                      <div className="flex items-center gap-2">
                        <span className="w-8 opacity-65">HP</span>
                        <div className="h-1.5 flex-1 overflow-hidden rounded-sm bg-slate-800/70">
                          <div style={{ width: `${hpPct}%` }} className="h-full bg-emerald-400" />
                        </div>
                        <span className="w-7 text-right font-mono-tabular">{char.maxHealth}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="w-8 opacity-65">ARM</span>
                        <div className="h-1.5 flex-1 overflow-hidden rounded-sm bg-slate-800/70">
                          <div style={{ width: `${arPct}%` }} className="h-full bg-sky-400" />
                        </div>
                        <span className="w-7 text-right font-mono-tabular">{char.maxArmor}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="w-8 opacity-65">SPD</span>
                        <div className="h-1.5 flex-1 overflow-hidden rounded-sm bg-slate-800/70">
                          <div style={{ width: `${spdPct}%` }} className="h-full bg-amber-400" />
                        </div>
                        <span className="w-7 text-right font-mono-tabular">
                          {Math.round(char.speedMult * 100)}%
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          className={`flex items-center justify-between border-t px-5 py-2.5 text-[11px] opacity-75 ${
            isDark ? 'border-emerald-500/20 bg-[#050a12]' : 'border-emerald-800/15 bg-white'
          }`}
        >
          <span>Esc: Game Menu · C: Switch Character · I / Tab: Armory</span>
          <span className="font-bold">24 km × 24 km</span>
        </div>
      </div>
    </div>
  );
};
