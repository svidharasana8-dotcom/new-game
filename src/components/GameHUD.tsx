import React, { useRef } from 'react';
import {
  Bike,
  Crosshair,
  Fuel,
  Heart,
  Map as MapIcon,
  Pause,
  RefreshCw,
  Shield,
  Users,
  Wrench,
} from 'lucide-react';
import { AICompanionState, ControlMode, HUDState, MobileInputState } from '../game/types';

interface GameHUDProps {
  hud: HUDState;
  companionName: string;
  mobileControlsEnabled: boolean;
  onSwapSeats: () => void;
  onToggleMount: () => void;
  onSelectWeapon: (slot: number) => void;
  onReload: () => void;
  onOpenMap: () => void;
  onOpenInventory: () => void;
  onOpenGarage: () => void;
  onOpenPause: () => void;
  onMobileInput: (patch: Partial<MobileInputState>) => void;
}

export const GameHUD: React.FC<GameHUDProps> = ({
  hud,
  companionName,
  mobileControlsEnabled,
  onSwapSeats,
  onToggleMount,
  onSelectWeapon,
  onReload,
  onOpenMap,
  onOpenInventory,
  onOpenGarage,
  onOpenPause,
  onMobileInput,
}) => {
  const lookDragRef = useRef<{ x: number; y: number } | null>(null);
  const joyRef = useRef<{ active: boolean; cx: number; cy: number }>({ active: false, cx: 0, cy: 0 });

  const formatTime = (hours: number) => {
    const h = Math.floor(hours) % 24;
    const m = Math.floor((hours - Math.floor(hours)) * 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  };

  const aiBadgeText = (() => {
    switch (hud.aiState) {
      case AICompanionState.DRIVING:
        return 'AI Driving';
      case AICompanionState.NAVIGATION:
        return 'Navigation Active';
      case AICompanionState.AVOIDANCE:
        return 'Obstacle Avoidance';
      case AICompanionState.EMERGENCY_STOP:
        return 'Emergency Stop';
      case AICompanionState.COMBAT_SUPPORT:
        return 'AI Combat Support';
      case AICompanionState.FOLLOWING:
        return 'Escort On Foot';
      default:
        return 'Player Driving';
    }
  })();

  const roleLabel =
    hud.controlMode === ControlMode.AI_DRIVER_PLAYER_SHOOTER
      ? 'Mode A · AI Driver + Player Shooter'
      : hud.controlMode === ControlMode.PLAYER_DRIVER_AI_SHOOTER
      ? 'Mode B · Player Driver + AI Shooter'
      : 'On Foot · Tactical Exploration';

  const healthPct = Math.max(0, Math.min(100, (hud.health / hud.maxHealth) * 100));
  const armorPct = Math.max(0, Math.min(100, (hud.armor / hud.maxArmor) * 100));
  const fuelPct = Math.max(0, Math.min(100, (hud.fuel / Math.max(1, hud.maxFuel)) * 100));
  const bikeHpPct = Math.max(0, Math.min(100, (hud.bikeHealth / Math.max(1, hud.bikeMaxHealth)) * 100));

  // Minimap radar math (radius 180m mapped to 76px)
  const mapRadiusPx = 72;
  const worldScale = mapRadiusPx / 210;

  return (
    <div className="fixed inset-0 z-20 pointer-events-none overflow-hidden select-none">
      {/* Damage Vignette */}
      {hud.damageFlashTimer > 0 && (
        <div
          className="absolute inset-0 border-[12px] border-red-600/60 transition-opacity"
          style={{ opacity: Math.min(1, hud.damageFlashTimer * 3) }}
        />
      )}

      {/* Center Crosshair */}
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex items-center justify-center">
        <div
          className={`relative transition-transform duration-100 ${
            hud.isAiming ? 'scale-75' : 'scale-100'
          }`}
        >
          <div className="w-5 h-5 rounded-full border border-white/75 flex items-center justify-center">
            <div className="w-1 h-1 rounded-full bg-red-500" />
          </div>
          {hud.hitMarkerTimer > 0 && (
            <svg className="absolute -inset-2 w-9 h-9 text-red-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <line x1="4" y1="4" x2="8" y2="8" />
              <line x1="20" y1="4" x2="16" y2="8" />
              <line x1="4" y1="20" x2="8" y2="16" />
              <line x1="20" y1="20" x2="16" y2="16" />
            </svg>
          )}
        </div>
      </div>

      {/* Top Center Mission / Event Banner */}
      {hud.missionBanner && (
        <div className="absolute top-5 left-1/2 -translate-x-1/2 max-w-md w-[90vw] bg-[#0c0d12]/95 border border-white/15 rounded-lg px-5 py-3 text-center">
          <div
            className={`text-sm font-bold tracking-wide uppercase ${
              hud.missionBanner.type === 'success'
                ? 'text-emerald-400'
                : hud.missionBanner.type === 'danger'
                ? 'text-red-400'
                : 'text-amber-400'
            }`}
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {hud.missionBanner.title}
          </div>
          <div className="text-xs text-zinc-300 mt-0.5">{hud.missionBanner.subtitle}</div>
        </div>
      )}

      {/* Top-Left: Mission Objective, Region & AI Companion Status */}
      <div className="absolute top-4 left-4 flex flex-col gap-2 max-w-xs sm:max-w-sm">
        <div className="bg-[#0c0d12]/90 border border-white/10 rounded-lg px-3.5 py-2.5">
          <div className="flex items-center justify-between gap-3 text-[11px] text-zinc-400">
            <span className="font-semibold text-zinc-200">{hud.currentRegion.name}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{formatTime(hud.timeOfDay)}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-amber-400 tabular-nums">{hud.credits.toLocaleString()} CR</span>
          </div>
          <div className="mt-1.5 text-xs text-white font-medium leading-snug">
            {hud.missionProgressText}
          </div>
          {hud.missionTimerSec !== null && (
            <div className="mt-1 text-xs font-mono font-bold text-red-400 tabular-nums">
              Time Left: {Math.max(0, hud.missionTimerSec).toFixed(1)}s
            </div>
          )}
        </div>

        {/* AI Companion Status Box */}
        <div className="bg-[#0c0d12]/90 border border-white/10 rounded-lg px-3.5 py-2">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="flex items-center gap-1.5 font-semibold text-sky-400">
              <Users className="w-3.5 h-3.5" />
              <span>{companionName}</span>
            </span>
            <span className="font-mono text-zinc-200">{aiBadgeText}</span>
          </div>
          <p className="mt-1 text-[11px] text-zinc-300 leading-snug">{hud.aiDialogue}</p>
        </div>

        {/* Contextual World Prompt */}
        {hud.nearbyPrompt && (
          <div className="bg-emerald-950/90 border border-emerald-500/40 rounded-lg px-3.5 py-1.5 text-xs text-emerald-200 font-medium">
            {hud.nearbyPrompt}
          </div>
        )}
      </div>

      {/* Top-Right: Minimap Radar + Quick Menu Buttons */}
      <div className="absolute top-4 right-4 flex flex-col items-end gap-2">
        <div className="relative w-[156px] h-[156px] rounded-full bg-[#0c0d12]/92 border-2 border-white/15 overflow-hidden">
          {/* Compass N marker */}
          <div className="absolute top-1 left-1/2 -translate-x-1/2 text-[10px] font-mono font-bold text-red-400">
            N
          </div>
          {/* Radar grid rings */}
          <div className="absolute inset-6 rounded-full border border-white/10" />
          <div className="absolute inset-12 rounded-full border border-white/10" />

          {/* Blips */}
          {hud.minimapBlips.map((b, idx) => {
            const dx = (b.x - hud.playerPos.x) * worldScale;
            const dz = (b.z - hud.playerPos.z) * worldScale;
            const dist = Math.hypot(dx, dz);
            const clampedScale = dist > mapRadiusPx - 6 ? (mapRadiusPx - 6) / dist : 1;
            const px = 78 + dx * clampedScale;
            const py = 78 + dz * clampedScale;

            const colorClass =
              b.type === 'enemy'
                ? 'bg-red-500 w-2 h-2'
                : b.type === 'objective'
                ? 'bg-amber-400 w-2.5 h-2.5 ring-2 ring-amber-300/60'
                : b.type === 'waypoint'
                ? 'bg-sky-400 w-2.5 h-2.5'
                : b.type === 'gas'
                ? 'bg-emerald-400 w-1.5 h-1.5'
                : b.type === 'garage'
                ? 'bg-cyan-400 w-1.5 h-1.5'
                : b.type === 'safe'
                ? 'bg-emerald-300 w-2 h-2'
                : 'bg-yellow-300 w-1.5 h-1.5';

            return (
              <div
                key={`${b.type}_${idx}`}
                className={`absolute rounded-full -translate-x-1/2 -translate-y-1/2 ${colorClass}`}
                style={{ left: `${px}px`, top: `${py}px` }}
              />
            );
          })}

          {/* Player Center Arrow */}
          <div
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-3 h-3"
            style={{ transform: `translate(-50%, -50%) rotate(${-hud.playerYaw}rad)` }}
          >
            <div className="w-0 h-0 border-l-[5px] border-l-transparent border-r-[5px] border-r-transparent border-b-[10px] border-b-white" />
          </div>
        </div>

        {/* Quick Toolbar (clickable buttons) */}
        <div className="flex items-center gap-1.5 pointer-events-auto">
          <button
            onClick={onOpenMap}
            title="World Map (M)"
            className="flex items-center gap-1.5 px-2.5 py-1.5 bg-[#0c0d12]/90 hover:bg-[#1a1d28] border border-white/15 rounded-md text-[11px] font-medium text-zinc-200 cursor-pointer"
          >
            <MapIcon className="w-3.5 h-3.5 text-sky-400" />
            <span>Map</span>
          </button>
          <button
            onClick={onOpenGarage}
            title="Garage"
            className="flex items-center gap-1.5 px-2.5 py-1.5 bg-[#0c0d12]/90 hover:bg-[#1a1d28] border border-white/15 rounded-md text-[11px] font-medium text-zinc-200 cursor-pointer"
          >
            <Wrench className="w-3.5 h-3.5 text-amber-400" />
            <span>Garage</span>
          </button>
          <button
            onClick={onOpenInventory}
            title="Inventory (Tab)"
            className="flex items-center gap-1.5 px-2.5 py-1.5 bg-[#0c0d12]/90 hover:bg-[#1a1d28] border border-white/15 rounded-md text-[11px] font-medium text-zinc-200 cursor-pointer"
          >
            <Crosshair className="w-3.5 h-3.5 text-red-400" />
            <span>Arms</span>
          </button>
          <button
            onClick={onOpenPause}
            title="Pause (Esc)"
            className="p-1.5 bg-[#0c0d12]/90 hover:bg-[#1a1d28] border border-white/15 rounded-md text-zinc-200 cursor-pointer"
          >
            <Pause className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Bottom-Left: Health, Armor, Bike Speedometer & Fuel */}
      <div className="absolute bottom-4 left-4 flex flex-col gap-2 w-64 sm:w-72">
        <div className="bg-[#0c0d12]/90 border border-white/10 rounded-lg p-3 space-y-2">
          {/* Speedometer + Role */}
          <div className="flex items-baseline justify-between">
            <div className="flex items-baseline gap-1.5">
              <span
                className="text-3xl font-extrabold text-white tabular-nums leading-none"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {hud.controlMode === ControlMode.ON_FOOT ? 'FOOT' : hud.speedKmh}
              </span>
              {hud.controlMode !== ControlMode.ON_FOOT && (
                <span className="text-[11px] font-mono text-zinc-400">KM/H</span>
              )}
            </div>
            <div className="flex items-center gap-2 text-[11px] font-mono">
              {hud.isDrifting && <span className="text-amber-400 font-bold">DRIFT</span>}
              {hud.isWheelie && <span className="text-red-400 font-bold">WHEELIE</span>}
              {hud.inSafeZone && <span className="text-emerald-400 font-bold">SAFE</span>}
            </div>
          </div>

          {/* Health & Armor Bars */}
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <Heart className="w-3.5 h-3.5 text-red-500 shrink-0" />
              <div className="flex-1 h-2 bg-zinc-800 rounded-sm overflow-hidden">
                <div className="h-full bg-red-500 transition-all duration-100" style={{ width: `${healthPct}%` }} />
              </div>
              <span className="text-[11px] font-mono text-zinc-300 w-8 text-right tabular-nums">{hud.health}</span>
            </div>
            <div className="flex items-center gap-2">
              <Shield className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <div className="flex-1 h-2 bg-zinc-800 rounded-sm overflow-hidden">
                <div className="h-full bg-sky-400 transition-all duration-100" style={{ width: `${armorPct}%` }} />
              </div>
              <span className="text-[11px] font-mono text-zinc-300 w-8 text-right tabular-nums">{hud.armor}</span>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-0.5">
              <div className="flex items-center gap-1.5">
                <Fuel className="w-3 h-3 text-amber-400 shrink-0" />
                <div className="flex-1 h-1.5 bg-zinc-800 rounded-sm overflow-hidden">
                  <div className="h-full bg-amber-400" style={{ width: `${fuelPct}%` }} />
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <Bike className="w-3 h-3 text-zinc-400 shrink-0" />
                <div className="flex-1 h-1.5 bg-zinc-800 rounded-sm overflow-hidden">
                  <div className="h-full bg-emerald-400" style={{ width: `${bikeHpPct}%` }} />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom-Right: Weapon HUD, Role Switch (F) & Dismount (E) */}
      <div className="absolute bottom-4 right-4 flex flex-col items-end gap-2">
        {/* Role Switch Banner & Interactive Buttons */}
        <div className="flex items-center gap-2 pointer-events-auto">
          {hud.controlMode !== ControlMode.ON_FOOT && (
            <button
              onClick={onSwapSeats}
              className="flex items-center gap-2 px-3.5 py-2 bg-red-600 hover:bg-red-500 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${hud.seatSwapProgress > 0 ? 'animate-spin' : ''}`} />
              <span>
                {hud.controlMode === ControlMode.PLAYER_DRIVER_AI_SHOOTER
                  ? 'Let AI Drive (F)'
                  : 'Take Handlebars (F)'}
              </span>
            </button>
          )}
          <button
            onClick={onToggleMount}
            className="flex items-center gap-1.5 px-3 py-2 bg-[#0c0d12]/90 hover:bg-[#1a1d28] border border-white/15 text-zinc-200 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Bike className="w-3.5 h-3.5 text-zinc-300" />
            <span>{hud.controlMode === ControlMode.ON_FOOT ? 'Mount Bike (E)' : 'Exit Bike (E)'}</span>
          </button>
        </div>

        {/* Weapon Readout */}
        <div className="bg-[#0c0d12]/90 border border-white/10 rounded-lg px-4 py-2.5 w-64 sm:w-72">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-[11px] text-zinc-400">{roleLabel}</div>
              <div
                className="text-sm font-bold text-white mt-0.5"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {hud.activeWeapon.name}
              </div>
            </div>
            <div className="text-right font-mono tabular-nums">
              <span className="text-2xl font-bold text-white">{hud.activeWeaponState.ammoInMag}</span>
              <span className="text-xs text-zinc-400"> / {hud.activeWeaponState.reserveAmmo}</span>
            </div>
          </div>

          {hud.isReloading && (
            <div className="mt-1.5 h-1.5 bg-zinc-800 rounded-sm overflow-hidden">
              <div
                className="h-full bg-amber-400"
                style={{ width: `${Math.round(hud.reloadProgress * 100)}%` }}
              />
            </div>
          )}

          {/* Weapon Slots 1-6 */}
          <div className="grid grid-cols-6 gap-1 mt-2 pointer-events-auto">
            {hud.allWeapons.map(({ spec }) => {
              const active = spec.slot === hud.activeWeapon.slot;
              return (
                <button
                  key={spec.id}
                  onClick={() => onSelectWeapon(spec.slot)}
                  className={`py-1 rounded text-[10px] font-mono font-bold transition-colors cursor-pointer ${
                    active
                      ? 'bg-red-600 text-white'
                      : 'bg-zinc-800/80 text-zinc-400 hover:text-white hover:bg-zinc-700'
                  }`}
                >
                  {spec.slot}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Mobile Touch Controls Overlay (when enabled) */}
      {mobileControlsEnabled && (
        <div className="absolute inset-0 pointer-events-none">
          {/* Camera look drag surface in upper middle */}
          <div
            className="absolute inset-x-36 top-24 bottom-44 pointer-events-auto"
            onTouchStart={(e) => {
              const t = e.touches[0];
              lookDragRef.current = { x: t.clientX, y: t.clientY };
            }}
            onTouchMove={(e) => {
              const t = e.touches[0];
              if (lookDragRef.current) {
                onMobileInput({
                  lookDeltaX: (t.clientX - lookDragRef.current.x) * 1.8,
                  lookDeltaY: (t.clientY - lookDragRef.current.y) * 1.8,
                });
                lookDragRef.current = { x: t.clientX, y: t.clientY };
              }
            }}
            onTouchEnd={() => {
              lookDragRef.current = null;
            }}
          />

          {/* Virtual Joystick (Left) */}
          <div
            className="absolute bottom-40 left-6 w-28 h-28 rounded-full bg-black/50 border border-white/25 pointer-events-auto touch-none flex items-center justify-center"
            onTouchStart={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              joyRef.current = { active: true, cx: rect.left + rect.width / 2, cy: rect.top + rect.height / 2 };
            }}
            onTouchMove={(e) => {
              if (!joyRef.current.active) return;
              const t = e.touches[0];
              const dx = Math.max(-1, Math.min(1, (t.clientX - joyRef.current.cx) / 44));
              const dy = Math.max(-1, Math.min(1, (t.clientY - joyRef.current.cy) / 44));
              onMobileInput({ moveX: dx, moveY: dy });
            }}
            onTouchEnd={() => {
              joyRef.current.active = false;
              onMobileInput({ moveX: 0, moveY: 0 });
            }}
          >
            <div className="w-10 h-10 rounded-full bg-white/30 border border-white/50" />
          </div>

          {/* Action Buttons (Right) */}
          <div className="absolute bottom-44 right-6 flex flex-col gap-2 pointer-events-auto">
            <div className="flex gap-2">
              <button
                onTouchStart={() => onMobileInput({ aim: true })}
                onTouchEnd={() => onMobileInput({ aim: false })}
                className="w-14 h-14 rounded-full bg-[#0c0d12]/85 border border-white/25 text-xs font-bold text-white"
              >
                AIM
              </button>
              <button
                onTouchStart={() => onMobileInput({ shoot: true })}
                onTouchEnd={() => onMobileInput({ shoot: false })}
                className="w-14 h-14 rounded-full bg-red-600/90 border border-red-400 text-xs font-bold text-white"
              >
                FIRE
              </button>
            </div>
            <div className="flex gap-2">
              <button
                onTouchStart={() => onMobileInput({ brake: true })}
                onTouchEnd={() => onMobileInput({ brake: false })}
                className="w-14 h-12 rounded-lg bg-[#0c0d12]/85 border border-white/25 text-xs font-bold text-zinc-200"
              >
                BRAKE
              </button>
              <button
                onTouchStart={() => onMobileInput({ accelerate: true })}
                onTouchEnd={() => onMobileInput({ accelerate: false })}
                className="w-14 h-12 rounded-lg bg-emerald-700/90 border border-emerald-400 text-xs font-bold text-white"
              >
                GAS
              </button>
            </div>
            <button
              onClick={onReload}
              className="w-full py-1.5 rounded-lg bg-[#0c0d12]/85 border border-white/20 text-[11px] font-mono text-zinc-200"
            >
              RELOAD
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
