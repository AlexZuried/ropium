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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-3 sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border-2 font-mono shadow-2xl ${
          isDark
            ? 'border-emerald-500/45 bg-[#070d17] text-slate-100'
            : 'border-emerald-700/35 bg-[#f7faf8] text-slate-900'
        }`}
      >
        {/* Header */}
        <div
          className={`flex items-center justify-between gap-3 border-b px-5 py-3.5 ${
            isDark ? 'border-emerald-500/25 bg-[#050a12]' : 'border-emerald-800/20 bg-white'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <ShoppingBag className={`h-5 w-5 ${isDark ? 'text-emerald-400' : 'text-emerald-700'}`} />
            <div>
              <h2 className="font-display text-lg font-black tracking-widest">
                INVENTORY &amp; ARMORY
              </h2>
              <div className="text-[10px] tracking-wider opacity-70">
                EQUIP WEAPONS, BUY GUNS, RESERVE AMMO &amp; TACTICAL GEAR
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div
              className={`rounded-lg border px-3 py-1.5 text-sm font-black font-mono-tabular ${
                isDark
                  ? 'border-emerald-500/40 bg-emerald-950/60 text-emerald-300'
                  : 'border-emerald-700/35 bg-emerald-50 text-emerald-800'
              }`}
            >
              ${cash.toLocaleString()}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close inventory"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-current/20 hover:opacity-80"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
          {/* Tactical Supplies Strip */}
          <div>
            <div className="mb-2 text-[11px] font-bold uppercase tracking-widest opacity-75">
              Tactical Supplies
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div
                className={`flex items-center justify-between gap-3 rounded-lg border p-3 ${
                  isDark
                    ? 'border-sky-500/30 bg-slate-900/75'
                    : 'border-sky-600/25 bg-white'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-sky-500/20 text-sky-400">
                    <Shield className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-xs font-bold tracking-wider">BALLISTIC ARMOR VEST</div>
                    <div className="text-[11px] opacity-75 font-mono-tabular">
                      Armor: {armor} / {maxArmor}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!canBuyArmor}
                  onClick={onBuyArmor}
                  className={`rounded-lg px-3 py-2 text-xs font-black transition-colors whitespace-nowrap ${
                    armor >= maxArmor
                      ? 'border border-current/20 opacity-50 cursor-not-allowed'
                      : canBuyArmor
                        ? 'bg-sky-500 text-slate-950 hover:bg-sky-400'
                        : 'border border-current/20 opacity-45 cursor-not-allowed'
                  }`}
                >
                  {armor >= maxArmor ? 'FULL' : `BUY $${SHOP_PRICES.armorVest}`}
                </button>
              </div>

              <div
                className={`flex items-center justify-between gap-3 rounded-lg border p-3 ${
                  isDark
                    ? 'border-emerald-500/30 bg-slate-900/75'
                    : 'border-emerald-600/25 bg-white'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-400">
                    <Heart className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-xs font-bold tracking-wider">TRAUMA MEDKIT</div>
                    <div className="text-[11px] opacity-75 font-mono-tabular">
                      Health: {health} / {maxHealth}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!canBuyMedkit}
                  onClick={onBuyMedkit}
                  className={`rounded-lg px-3 py-2 text-xs font-black transition-colors whitespace-nowrap ${
                    health >= maxHealth
                      ? 'border border-current/20 opacity-50 cursor-not-allowed'
                      : canBuyMedkit
                        ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                        : 'border border-current/20 opacity-45 cursor-not-allowed'
                  }`}
                >
                  {health >= maxHealth ? 'FULL' : `BUY $${SHOP_PRICES.medkit}`}
                </button>
              </div>
            </div>
          </div>

          {/* Weapons Grid */}
          <div>
            <div className="mb-2 flex items-center justify-between text-[11px] font-bold uppercase tracking-widest opacity-75">
              <span>Weapons Locker</span>
              <span>Keys 1–7 / Tab</span>
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {WEAPON_ORDER.map((id, index) => {
                const spec = WEAPONS[id];
                const owned = ownedWeapons[id] ?? spec.startingOwned;
                const equipped = activeWeapon === id;
                const reserve = reserveAmmo[id] ?? 0;
                const dmgTotal = spec.damage * Math.max(1, spec.pellets);
                const dmgPct = Math.min(100, Math.round((dmgTotal / 145) * 100));
                const rngPct = Math.min(100, Math.round((spec.range / 320) * 100));
                const magPct = spec.isGun ? Math.min(100, Math.round((spec.magSize / 32) * 100)) : 100;
                const canAffordWeapon = cash >= spec.price;
                const canAffordAmmo = cash >= spec.ammoPackPrice;

                return (
                  <div
                    key={id}
                    className={`flex flex-col justify-between gap-3 rounded-xl border p-3.5 transition-colors ${
                      equipped
                        ? isDark
                          ? 'border-emerald-400 bg-emerald-950/35'
                          : 'border-emerald-700 bg-emerald-50/90'
                        : owned
                          ? isDark
                            ? 'border-white/15 bg-slate-900/70'
                            : 'border-slate-300 bg-white'
                          : isDark
                            ? 'border-white/10 bg-slate-950/75 opacity-90'
                            : 'border-slate-200 bg-slate-100/90'
                    }`}
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="rounded border border-current/20 px-1.5 py-0.5 text-[10px] font-bold opacity-70">
                              {index + 1}
                            </span>
                            <span className="font-display text-sm font-black tracking-wider">
                              {spec.fullName}
                            </span>
                          </div>
                          <div className="mt-1 flex items-center gap-2 text-[11px] opacity-80">
                            {spec.isGun ? (
                              <>
                                <Crosshair className="h-3 w-3" />
                                <span className="font-mono-tabular">
                                  {equipped ? `MAG ${ammo}/${spec.magSize}` : `MAG ${spec.magSize}`} · RES {reserve}
                                </span>
                              </>
                            ) : (
                              <span>Grapple Tether · Unlimited Charges</span>
                            )}
                          </div>
                        </div>

                        {equipped ? (
                          <span className="flex items-center gap-1 rounded bg-emerald-500 px-2 py-0.5 text-[10px] font-black text-slate-950">
                            <Check className="h-3 w-3" />
                            EQUIPPED
                          </span>
                        ) : !owned ? (
                          <span className="flex items-center gap-1 rounded border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-400">
                            <Lock className="h-3 w-3" />
                            LOCKED
                          </span>
                        ) : (
                          <span className="rounded border border-current/20 px-2 py-0.5 text-[10px] font-bold opacity-70">
                            OWNED
                          </span>
                        )}
                      </div>

                      {/* Stat bars */}
                      <div className="space-y-1 text-[10px]">
                        <div className="flex items-center gap-2">
                          <span className="w-8 opacity-65">DMG</span>
                          <div className="h-1.5 flex-1 overflow-hidden rounded-sm bg-slate-800/70">
                            <div
                              style={{ width: `${spec.isGun ? dmgPct : 18}%` }}
                              className="h-full bg-rose-400"
                            />
                          </div>
                          <span className="w-8 text-right font-mono-tabular">
                            {spec.isGun ? dmgTotal : '—'}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="w-8 opacity-65">RNG</span>
                          <div className="h-1.5 flex-1 overflow-hidden rounded-sm bg-slate-800/70">
                            <div style={{ width: `${rngPct}%` }} className="h-full bg-amber-400" />
                          </div>
                          <span className="w-8 text-right font-mono-tabular">{spec.range}m</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="w-8 opacity-65">MAG</span>
                          <div className="h-1.5 flex-1 overflow-hidden rounded-sm bg-slate-800/70">
                            <div style={{ width: `${magPct}%` }} className="h-full bg-cyan-400" />
                          </div>
                          <span className="w-8 text-right font-mono-tabular">
                            {spec.isGun ? spec.magSize : 'INF'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Action buttons */}
                    <div className="flex items-center gap-2 pt-1">
                      {owned ? (
                        <>
                          <button
                            type="button"
                            disabled={equipped}
                            onClick={() => onEquip(id)}
                            className={`flex-1 rounded-lg px-3 py-2 text-xs font-black transition-colors ${
                              equipped
                                ? 'border border-emerald-500/40 bg-emerald-500/20 text-emerald-400 cursor-default'
                                : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                            }`}
                          >
                            {equipped ? 'EQUIPPED' : 'EQUIP'}
                          </button>
                          {spec.isGun && (
                            <button
                              type="button"
                              disabled={!canAffordAmmo}
                              onClick={() => onBuyAmmo(id)}
                              className={`flex-1 rounded-lg px-3 py-2 text-xs font-black transition-colors whitespace-nowrap ${
                                canAffordAmmo
                                  ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                                  : 'border border-current/20 opacity-45 cursor-not-allowed'
                              }`}
                            >
                              +{spec.ammoPackSize} AMMO · ${spec.ammoPackPrice}
                            </button>
                          )}
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={!canAffordWeapon}
                          onClick={() => onBuyWeapon(id)}
                          className={`w-full rounded-lg px-3 py-2 text-xs font-black transition-colors ${
                            canAffordWeapon
                              ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                              : 'border border-current/20 opacity-45 cursor-not-allowed'
                          }`}
                        >
                          BUY {spec.label} · ${spec.price.toLocaleString()}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div
          className={`flex items-center justify-between border-t px-5 py-2.5 text-[11px] opacity-80 ${
            isDark ? 'border-emerald-500/20 bg-[#050a12]' : 'border-emerald-800/15 bg-white'
          }`}
        >
          <span>Press I or Tab to toggle Armory · Eliminate targets to earn cash</span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md bg-emerald-500 px-3 py-1 font-black text-slate-950 hover:bg-emerald-400"
          >
            DONE
          </button>
        </div>
      </div>
    </div>
  );
};
