import React, { useState } from 'react';
import { Bike, Check, Lock, Palette, Wrench, X } from 'lucide-react';
import { MOTORCYCLES, PAINT_SWATCHES } from '../game/data';
import { MotorcycleUpgrades, SaveData } from '../game/types';

interface GarageModalProps {
  saveData: SaveData;
  onUpdateSave: (next: SaveData) => void;
  onClose: () => void;
}

export const GarageModal: React.FC<GarageModalProps> = ({
  saveData,
  onUpdateSave,
  onClose,
}) => {
  const [inspectId, setInspectId] = useState(saveData.selectedBikeId);
  const spec = MOTORCYCLES.find((b) => b.id === inspectId) || MOTORCYCLES[0];
  const isUnlocked = saveData.unlockedBikeIds.includes(spec.id);
  const isEquipped = saveData.selectedBikeId === spec.id;
  const paintColor = saveData.bikeColors[spec.id] || spec.defaultColor;
  const upgrades = saveData.bikeUpgrades[spec.id] || { engine: 0, handling: 0, armor: 0, fuel: 0 };

  const handleUnlockOrEquip = () => {
    if (isUnlocked) {
      onUpdateSave({ ...saveData, selectedBikeId: spec.id });
    } else if (saveData.credits >= spec.price) {
      onUpdateSave({
        ...saveData,
        credits: saveData.credits - spec.price,
        unlockedBikeIds: [...saveData.unlockedBikeIds, spec.id],
        selectedBikeId: spec.id,
      });
    }
  };

  const handlePaint = (hex: string) => {
    onUpdateSave({
      ...saveData,
      bikeColors: { ...saveData.bikeColors, [spec.id]: hex },
    });
  };

  const handleUpgrade = (key: keyof MotorcycleUpgrades) => {
    const level = upgrades[key];
    const cost = (level + 1) * 450;
    if (!isUnlocked || level >= 3 || saveData.credits < cost) return;
    onUpdateSave({
      ...saveData,
      credits: saveData.credits - cost,
      bikeUpgrades: {
        ...saveData.bikeUpgrades,
        [spec.id]: { ...upgrades, [key]: level + 1 },
      },
    });
  };

  const statRows = [
    { label: 'Top Speed', val: `${Math.round(spec.maxSpeed * (1 + upgrades.engine * 0.1))} km/h`, pct: Math.min(100, (spec.maxSpeed / 280) * 100 + upgrades.engine * 5) },
    { label: 'Acceleration', val: `${spec.acceleration + upgrades.engine * 3}`, pct: Math.min(100, spec.acceleration + upgrades.engine * 3) },
    { label: 'Handling', val: `${spec.handling + upgrades.handling * 3}`, pct: Math.min(100, spec.handling + upgrades.handling * 3) },
    { label: 'Durability', val: `${spec.durability + upgrades.armor * 45} HP`, pct: Math.min(100, ((spec.durability + upgrades.armor * 45) / 420) * 100) },
    { label: 'Fuel Tank', val: `${spec.fuelCapacity + upgrades.fuel * 20} L`, pct: Math.min(100, ((spec.fuelCapacity + upgrades.fuel * 20) / 160) * 100) },
  ];

  return (
    <div className="fixed inset-0 z-40 bg-[#08090c]/95 flex items-center justify-center p-4 md:p-8">
      <div className="w-full max-w-5xl max-h-[90vh] bg-[#101219] border border-white/10 rounded-xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div className="flex items-center gap-3">
            <Bike className="w-5 h-5 text-red-500" />
            <h2 className="text-xl font-bold text-white" style={{ fontFamily: 'var(--font-display)' }}>
              Vehicle Garage
            </h2>
          </div>
          <div className="flex items-center gap-5">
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
          {/* Left: 6 Bike Categories */}
          <div className="md:col-span-5 border-b md:border-b-0 md:border-r border-white/10 p-4 space-y-2 overflow-y-auto">
            {MOTORCYCLES.map((b) => {
              const unlocked = saveData.unlockedBikeIds.includes(b.id);
              const equipped = saveData.selectedBikeId === b.id;
              const selected = inspectId === b.id;
              return (
                <button
                  key={b.id}
                  onClick={() => setInspectId(b.id)}
                  className={`w-full text-left p-3.5 rounded-lg border transition-colors cursor-pointer ${
                    selected
                      ? 'bg-red-950/35 border-red-500/60'
                      : 'bg-[#161923] border-white/5 hover:border-white/20'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-xs text-zinc-400">
                        {b.category} Motorcycle
                      </div>
                      <div className="text-sm font-bold text-white mt-0.5">{b.name}</div>
                    </div>
                    <div className="text-xs font-mono">
                      {equipped ? (
                        <span className="text-emerald-400 font-bold">ACTIVE</span>
                      ) : unlocked ? (
                        <span className="text-zinc-400">OWNED</span>
                      ) : (
                        <span className="text-amber-400 font-bold">{b.price} CR</span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right: Specs, Paint & Upgrades */}
          <div className="md:col-span-7 p-6 space-y-6 overflow-y-auto">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="text-xs text-red-400 font-medium">
                  {spec.category} Class · {spec.rimStyle.toUpperCase()} Chassis
                </div>
                <h3 className="text-2xl font-extrabold text-white mt-1" style={{ fontFamily: 'var(--font-display)' }}>
                  {spec.name}
                </h3>
                <p className="text-xs text-zinc-400 mt-1.5 leading-relaxed">{spec.description}</p>
              </div>

              <button
                onClick={handleUnlockOrEquip}
                disabled={!isUnlocked && saveData.credits < spec.price}
                className={`px-5 py-2.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isEquipped
                    ? 'bg-emerald-700 text-white'
                    : isUnlocked
                    ? 'bg-red-600 hover:bg-red-500 text-white'
                    : saveData.credits >= spec.price
                    ? 'bg-amber-500 hover:bg-amber-400 text-black'
                    : 'bg-zinc-800 text-zinc-500 cursor-not-allowed'
                }`}
              >
                {isEquipped ? (
                  <span className="flex items-center gap-1.5"><Check className="w-3.5 h-3.5" /> Equipped</span>
                ) : isUnlocked ? (
                  'Select Motorcycle'
                ) : (
                  <span className="flex items-center gap-1.5"><Lock className="w-3.5 h-3.5" /> Buy ({spec.price} CR)</span>
                )}
              </button>
            </div>

            {/* Performance Bars */}
            <div className="space-y-2.5 bg-[#151822] p-4 rounded-lg border border-white/5">
              {statRows.map((s) => (
                <div key={s.label} className="flex items-center gap-3 text-xs">
                  <span className="w-24 text-zinc-400">{s.label}</span>
                  <div className="flex-1 h-2 bg-zinc-800 rounded-sm overflow-hidden">
                    <div className="h-full bg-red-500" style={{ width: `${s.pct}%` }} />
                  </div>
                  <span className="w-20 text-right font-mono text-zinc-200 tabular-nums">{s.val}</span>
                </div>
              ))}
            </div>

            {/* Paint Customization */}
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-zinc-300 mb-2.5">
                <Palette className="w-3.5 h-3.5 text-red-400" />
                <span>Frame & Fairing Finish</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {PAINT_SWATCHES.map((sw) => (
                  <button
                    key={sw.hex}
                    onClick={() => handlePaint(sw.hex)}
                    title={sw.name}
                    className={`w-8 h-8 rounded-lg border-2 transition-transform cursor-pointer ${
                      paintColor === sw.hex ? 'border-white scale-110' : 'border-white/20'
                    }`}
                    style={{ backgroundColor: sw.hex }}
                  />
                ))}
              </div>
            </div>

            {/* Mechanical Upgrades */}
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-zinc-300 mb-2.5">
                <Wrench className="w-3.5 h-3.5 text-red-400" />
                <span>Performance Upgrades</span>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {(
                  [
                    { key: 'engine', label: 'Engine & Turbo' },
                    { key: 'handling', label: 'Suspension & Tires' },
                    { key: 'armor', label: 'Chassis Armor' },
                    { key: 'fuel', label: 'Extended Tank' },
                  ] as const
                ).map((u) => {
                  const lvl = upgrades[u.key];
                  const cost = (lvl + 1) * 450;
                  const maxed = lvl >= 3;
                  return (
                    <button
                      key={u.key}
                      onClick={() => handleUpgrade(u.key)}
                      disabled={!isUnlocked || maxed || saveData.credits < cost}
                      className="flex items-center justify-between p-3 bg-[#151822] hover:bg-[#1c202e] disabled:opacity-50 border border-white/10 rounded-lg text-left cursor-pointer"
                    >
                      <div>
                        <div className="text-xs font-semibold text-white">{u.label}</div>
                        <div className="text-[11px] font-mono text-zinc-400 mt-0.5">Tier {lvl} / 3</div>
                      </div>
                      <span className="text-xs font-mono font-bold text-amber-400">
                        {maxed ? 'MAX' : `${cost} CR`}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
