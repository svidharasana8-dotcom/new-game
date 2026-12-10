import React, { useState } from 'react';
import { ArrowUpCircle, Check, Crosshair, Palette, X } from 'lucide-react';
import { WEAPON_FINISHES, WEAPONS } from '../game/data';
import { SaveData } from '../game/types';

interface InventoryModalProps {
  saveData: SaveData;
  onUpdateSave: (next: SaveData) => void;
  onRefillAmmo: () => void;
  onClose: () => void;
}

export const InventoryModal: React.FC<InventoryModalProps> = ({
  saveData,
  onUpdateSave,
  onRefillAmmo,
  onClose,
}) => {
  const initial = WEAPONS.find((w) => w.slot === saveData.activeWeaponSlot) || WEAPONS[0];
  const [selectedId, setSelectedId] = useState(initial.id);

  const spec = WEAPONS.find((w) => w.id === selectedId) || WEAPONS[0];
  const wState = saveData.weapons[spec.id];
  const isEquipped = saveData.activeWeaponSlot === spec.slot;

  const rarityColor =
    spec.rarity === 'Legendary'
      ? 'text-sky-400'
      : spec.rarity === 'Epic'
      ? 'text-purple-400'
      : spec.rarity === 'Rare'
      ? 'text-amber-400'
      : spec.rarity === 'Uncommon'
      ? 'text-emerald-400'
      : 'text-zinc-300';

  const upgradeCost = (wState.upgradeLevel + 1) * 400;

  const handleEquip = () => {
    onUpdateSave({ ...saveData, activeWeaponSlot: spec.slot });
  };

  const handleUpgrade = () => {
    if (wState.upgradeLevel >= 3 || saveData.credits < upgradeCost) return;
    onUpdateSave({
      ...saveData,
      credits: saveData.credits - upgradeCost,
      weapons: {
        ...saveData.weapons,
        [spec.id]: { ...wState, upgradeLevel: wState.upgradeLevel + 1 },
      },
    });
  };

  const handleFinish = (hex: string) => {
    onUpdateSave({
      ...saveData,
      weapons: {
        ...saveData.weapons,
        [spec.id]: { ...wState, finishColor: hex },
      },
    });
  };

  const handleBuyAmmo = () => {
    if (saveData.credits < 150) return;
    onUpdateSave({ ...saveData, credits: saveData.credits - 150 });
    onRefillAmmo();
  };

  return (
    <div className="fixed inset-0 z-40 bg-[#08090c]/95 flex items-center justify-center p-4 md:p-8">
      <div className="w-full max-w-5xl max-h-[90vh] bg-[#101219] border border-white/10 rounded-xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div className="flex items-center gap-3">
            <Crosshair className="w-5 h-5 text-red-500" />
            <h2 className="text-xl font-bold text-white" style={{ fontFamily: 'var(--font-display)' }}>
              Weapon Inventory & Loadout
            </h2>
          </div>
          <div className="flex items-center gap-4">
            <button
              onClick={handleBuyAmmo}
              disabled={saveData.credits < 150}
              className="px-3.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 disabled:opacity-50 text-xs font-medium text-emerald-400 cursor-pointer"
            >
              Refill All Ammo (150 CR)
            </button>
            <span className="font-mono text-sm font-bold text-amber-400 tabular-nums">
              {saveData.credits.toLocaleString()} CR
            </span>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 flex-1 overflow-y-auto">
          {/* Weapon List */}
          <div className="md:col-span-5 border-b md:border-b-0 md:border-r border-white/10 p-4 space-y-2 overflow-y-auto">
            {WEAPONS.map((w) => {
              const st = saveData.weapons[w.id];
              const active = selectedId === w.id;
              const equipped = saveData.activeWeaponSlot === w.slot;
              return (
                <button
                  key={w.id}
                  onClick={() => setSelectedId(w.id)}
                  className={`w-full text-left p-3.5 rounded-lg border transition-colors cursor-pointer ${
                    active
                      ? 'bg-red-950/35 border-red-500/60'
                      : 'bg-[#161923] border-white/5 hover:border-white/20'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-[11px] text-zinc-400">
                        Slot {w.slot} · {w.category} · {w.rarity}
                      </div>
                      <div className="text-sm font-bold text-white mt-0.5">{w.name}</div>
                    </div>
                    <div className="text-right font-mono text-xs">
                      {equipped && <div className="text-emerald-400 font-bold">EQUIPPED</div>}
                      <div className="text-zinc-400">Mk.{st.upgradeLevel + 1}</div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Weapon Details & Customization */}
          <div className="md:col-span-7 p-6 space-y-6 overflow-y-auto">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className={`text-xs font-semibold ${rarityColor}`}>
                  {spec.rarity} {spec.category} · Slot {spec.slot}
                </div>
                <h3 className="text-2xl font-extrabold text-white mt-1" style={{ fontFamily: 'var(--font-display)' }}>
                  {spec.name}
                </h3>
                <p className="text-xs text-zinc-400 mt-1.5 leading-relaxed">{spec.description}</p>
              </div>
              <button
                onClick={handleEquip}
                className={`px-5 py-2.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isEquipped
                    ? 'bg-emerald-700 text-white'
                    : 'bg-red-600 hover:bg-red-500 text-white'
                }`}
              >
                {isEquipped ? (
                  <span className="flex items-center gap-1.5"><Check className="w-3.5 h-3.5" /> Active</span>
                ) : (
                  'Equip Weapon'
                )}
              </button>
            </div>

            {/* Ballistics Stats */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#151822] p-4 rounded-lg border border-white/5">
              <div>
                <div className="text-[11px] text-zinc-400">Damage</div>
                <div className="text-lg font-mono font-bold text-white tabular-nums">
                  {Math.round(spec.damage * (1 + wState.upgradeLevel * 0.15))}
                  {spec.pellets > 1 ? `×${spec.pellets}` : ''}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-zinc-400">Fire Rate</div>
                <div className="text-lg font-mono font-bold text-white tabular-nums">
                  {(spec.fireRate * (1 + wState.upgradeLevel * 0.1)).toFixed(1)}/s
                </div>
              </div>
              <div>
                <div className="text-[11px] text-zinc-400">Magazine</div>
                <div className="text-lg font-mono font-bold text-white tabular-nums">
                  {spec.magSize + wState.upgradeLevel * Math.max(1, Math.round(spec.magSize * 0.2))}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-zinc-400">Effective Range</div>
                <div className="text-lg font-mono font-bold text-white tabular-nums">{spec.range}m</div>
              </div>
            </div>

            {/* Visual Finish */}
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-zinc-300 mb-2.5">
                <Palette className="w-3.5 h-3.5 text-red-400" />
                <span>Receiver Finish</span>
              </div>
              <div className="flex flex-wrap gap-2.5">
                {WEAPON_FINISHES.map((f) => (
                  <button
                    key={f.hex}
                    onClick={() => handleFinish(f.hex)}
                    className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs cursor-pointer ${
                      wState.finishColor === f.hex
                        ? 'border-white bg-zinc-800 text-white'
                        : 'border-white/10 bg-[#151822] text-zinc-300'
                    }`}
                  >
                    <span className="w-3.5 h-3.5 rounded-sm border border-white/20" style={{ backgroundColor: f.hex }} />
                    <span>{f.name}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Upgrade Tier */}
            <div className="flex items-center justify-between p-4 bg-[#151822] border border-white/10 rounded-lg">
              <div>
                <div className="flex items-center gap-2 text-sm font-bold text-white">
                  <ArrowUpCircle className="w-4 h-4 text-amber-400" />
                  <span>Weapon Upgrade · Tier {wState.upgradeLevel} / 3</span>
                </div>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Increases damage (+15%), fire rate (+10%), and magazine capacity.
                </p>
              </div>
              <button
                onClick={handleUpgrade}
                disabled={wState.upgradeLevel >= 3 || saveData.credits < upgradeCost}
                className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:bg-zinc-800 disabled:text-zinc-500 text-black text-xs font-bold whitespace-nowrap cursor-pointer"
              >
                {wState.upgradeLevel >= 3 ? 'MAXED' : `Upgrade (${upgradeCost} CR)`}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
