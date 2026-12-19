import React from 'react';
import {
  Check,
  Crosshair,
  Heart,
  Lock,
  Shield,
  ShoppingBag,
  X,
} from 'lucide-react';
import {
  SHOP_PRICES,
  WEAPON_ORDER,
  WEAPONS,
  type WeaponId,
} from '../game/gameConfig';

interface InventoryModalProps {
  open: boolean;
  isDark: boolean;
  cash: number;
  health: number;
  maxHealth: number;
  armor: number;
  maxArmor: number;
  activeWeapon: WeaponId;
  ownedWeapons: Record<WeaponId, boolean>;
  ammo: number;
  reserveAmmo: Record<WeaponId, number>;
  onEquip: (id: WeaponId) => void;
  onBuyWeapon: (id: WeaponId) => void;
  onBuyAmmo: (id: WeaponId) => void;
  onBuyArmor: () => void;
  onBuyMedkit: () => void;
  onClose: () => void;
}

export const InventoryModal: React.FC<InventoryModalProps> = ({
  open,
  isDark,
  cash,
  health,
  maxHealth,
  armor,
  maxArmor,
  activeWeapon,
  ownedWeapons,
  ammo,
  reserveAmmo,
  onEquip,
  onBuyWeapon,
  onBuyAmmo,
  onBuyArmor,
  onBuyMedkit,
  onClose,
}) => {
  if (!open) return null;

  const canBuyArmor = armor < maxArmor && cash >= SHOP_PRICES.armorVest;
  const canBuyMedkit = health < maxHealth && cash >= SHOP_PRICES.medkit;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Inventory and Armory"
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/85 p-0 sm:items-center sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`flex max-h-[94dvh] w-full max-w-4xl flex-col overflow-hidden rounded-t-2xl border-t-2 shadow-2xl sm:max-h-[90vh] sm:rounded-2xl sm:border ${
          isDark
            ? 'border-emerald-500/40 bg-[#070d17] text-slate-100'
            : 'border-emerald-700/30 bg-[#f6f9f7] text-slate-900'
        }`}
      >
        <div className="flex justify-center pt-2 sm:hidden">
          <div className={`h-1 w-10 rounded-full ${isDark ? 'bg-slate-700' : 'bg-slate-300'}`} />
        </div>

        {/* Sticky Header */}
        <div
          className={`flex items-center justify-between gap-3 border-b px-4 py-3 sm:px-5 ${
            isDark ? 'border-slate-800 bg-[#050a12]' : 'border-slate-200 bg-white'
          }`}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <ShoppingBag className={`h-5 w-5 shrink-0 ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`} />
            <div className="min-w-0">
              <h2 className="font-display text-lg font-bold tracking-wide truncate">
                Armory &amp; Inventory
              </h2>
              <div className="text-xs opacity-70 truncate">
                Weapons, reserve ammo and supplies
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            <span className="text-base font-bold text-emerald-500 tabular-nums">
              ${cash.toLocaleString()}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close inventory"
              className={`flex h-11 w-11 items-center justify-center rounded-xl border transition-colors ${
                isDark
                  ? 'border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800'
                  : 'border-slate-300 bg-slate-100 text-slate-800 hover:bg-slate-200'
              }`}
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-5">
          {/* Supplies */}
          <div>
            <div className="mb-2 text-xs font-semibold opacity-75">Supplies</div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div
                className={`flex items-center justify-between gap-3 rounded-xl border p-3 ${
                  isDark ? 'border-slate-800 bg-slate-900/85' : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-sky-500/15 text-sky-400">
                    <Shield className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold truncate">Armor Vest</div>
                    <div className="text-xs opacity-70 tabular-nums">
                      {armor} / {maxArmor}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!canBuyArmor}
                  onClick={onBuyArmor}
                  className={`min-h-[44px] shrink-0 rounded-xl px-4 text-xs font-bold transition-colors whitespace-nowrap ${
                    canBuyArmor
                      ? 'bg-sky-500 text-slate-950 hover:bg-sky-400'
                      : 'border border-current/20 opacity-45 cursor-not-allowed'
                  }`}
                >
                  {armor >= maxArmor ? 'Full' : `Buy $${SHOP_PRICES.armorVest}`}
                </button>
              </div>

              <div
                className={`flex items-center justify-between gap-3 rounded-xl border p-3 ${
                  isDark ? 'border-slate-800 bg-slate-900/85' : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
                    <Heart className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold truncate">Medkit</div>
                    <div className="text-xs opacity-70 tabular-nums">
                      {health} / {maxHealth}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!canBuyMedkit}
                  onClick={onBuyMedkit}
                  className={`min-h-[44px] shrink-0 rounded-xl px-4 text-xs font-bold transition-colors whitespace-nowrap ${
                    canBuyMedkit
                      ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                      : 'border border-current/20 opacity-45 cursor-not-allowed'
                  }`}
                >
                  {health >= maxHealth ? 'Full' : `Buy $${SHOP_PRICES.medkit}`}
                </button>
              </div>
            </div>
          </div>

          {/* Weapons Grid */}
          <div>
            <div className="mb-2 flex items-center justify-between text-xs font-semibold opacity-75">
              <span>Weapons Locker</span>
              <span className="hidden sm:inline">Keys 1–7</span>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {WEAPON_ORDER.map((id) => {
                const spec = WEAPONS[id];
                const owned = ownedWeapons[id] ?? spec.startingOwned;
                const equipped = activeWeapon === id;
                const reserve = reserveAmmo[id] ?? 0;
                const dmgTotal = spec.damage * Math.max(1, spec.pellets);
                const dmgPct = Math.min(100, Math.round((dmgTotal / 145) * 100));
                const rngPct = Math.min(100, Math.round((spec.range / 320) * 100));
                const canAffordWeapon = cash >= spec.price;
                const canAffordAmmo = cash >= spec.ammoPackPrice;

                return (
                  <div
                    key={id}
                    className={`flex flex-col justify-between gap-3 rounded-xl border p-3.5 transition-colors ${
                      equipped
                        ? isDark
                          ? 'border-emerald-400 bg-emerald-950/35'
                          : 'border-emerald-700 bg-emerald-50'
                        : isDark
                          ? 'border-slate-800 bg-slate-900/80'
                          : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-display text-sm font-bold truncate">
                            {spec.fullName}
                          </div>
                          <div className="mt-0.5 flex items-center gap-1.5 text-xs opacity-75 tabular-nums">
                            {spec.isGun ? (
                              <>
                                <Crosshair className="h-3.5 w-3.5 shrink-0" />
                                <span>
                                  {equipped ? `${ammo}/${spec.magSize}` : `${spec.magSize}`} mag · {reserve} reserve
                                </span>
                              </>
                            ) : (
                              <span>Grapple tether · Unlimited</span>
                            )}
                          </div>
                        </div>

                        <span
                          className={`shrink-0 flex items-center gap-1 text-xs font-semibold ${
                            equipped
                              ? 'text-emerald-500'
                              : !owned
                                ? 'text-amber-500'
                                : 'opacity-65'
                          }`}
                        >
                          {equipped ? (
                            <>
                              <Check className="h-3.5 w-3.5" />
                              Equipped
                            </>
                          ) : !owned ? (
                            <>
                              <Lock className="h-3 w-3" />
                              Locked
                            </>
                          ) : (
                            'Owned'
                          )}
                        </span>
                      </div>

                      <div className="space-y-1 text-[11px] tabular-nums">
                        <div className="flex items-center gap-2">
                          <span className="w-8 opacity-65">Dmg</span>
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800/60">
                            <div
                              style={{ width: `${spec.isGun ? dmgPct : 18}%` }}
                              className="h-full bg-rose-400"
                            />
                          </div>
                          <span className="w-8 text-right">{spec.isGun ? dmgTotal : '—'}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="w-8 opacity-65">Rng</span>
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800/60">
                            <div style={{ width: `${rngPct}%` }} className="h-full bg-amber-400" />
                          </div>
                          <span className="w-8 text-right">{spec.range}m</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {owned ? (
                        <>
                          <button
                            type="button"
                            disabled={equipped}
                            onClick={() => onEquip(id)}
                            className={`min-h-[44px] flex-1 rounded-xl px-3 text-xs font-bold transition-colors whitespace-nowrap ${
                              equipped
                                ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-500 cursor-default'
                                : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                            }`}
                          >
                            {equipped ? 'Equipped' : 'Equip'}
                          </button>
                          {spec.isGun && (
                            <button
                              type="button"
                              disabled={!canAffordAmmo}
                              onClick={() => onBuyAmmo(id)}
                              className={`min-h-[44px] flex-1 rounded-xl px-3 text-xs font-bold transition-colors whitespace-nowrap ${
                                canAffordAmmo
                                  ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                                  : 'border border-current/20 opacity-45 cursor-not-allowed'
                              }`}
                            >
                              +{spec.ammoPackSize} · ${spec.ammoPackPrice}
                            </button>
                          )}
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={!canAffordWeapon}
                          onClick={() => onBuyWeapon(id)}
                          className={`min-h-[44px] w-full rounded-xl px-3 text-xs font-bold transition-colors whitespace-nowrap ${
                            canAffordWeapon
                              ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                              : 'border border-current/20 opacity-45 cursor-not-allowed'
                          }`}
                        >
                          Buy {spec.label} · ${spec.price.toLocaleString()}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Bottom Sticky Bar */}
        <div
          className={`flex items-center justify-between gap-3 border-t px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:px-5 ${
            isDark ? 'border-slate-800 bg-[#050a12]' : 'border-slate-200 bg-white'
          }`}
        >
          <span className="text-xs opacity-75">Eliminate targets to earn cash</span>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-xl bg-emerald-500 px-6 text-xs font-bold text-slate-950 hover:bg-emerald-400"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
