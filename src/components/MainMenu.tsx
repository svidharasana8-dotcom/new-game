import React from 'react';
import {
  Bike,
  Compass,
  Crosshair,
  Play,
  RotateCcw,
  Settings,
  Shield,
  Target,
  User,
} from 'lucide-react';
import { MOTORCYCLES } from '../game/data';
import { SaveData } from '../game/types';

interface MainMenuProps {
  saveData: SaveData;
  hasActiveSession: boolean;
  onStartFreeRoam: () => void;
  onContinue: () => void;
  onOpenGarage: () => void;
  onOpenInventory: () => void;
  onOpenCharacter: () => void;
  onOpenMissions: () => void;
  onOpenSettings: () => void;
  onResetSave: () => void;
}

export const MainMenu: React.FC<MainMenuProps> = ({
  saveData,
  hasActiveSession,
  onStartFreeRoam,
  onContinue,
  onOpenGarage,
  onOpenInventory,
  onOpenCharacter,
  onOpenMissions,
  onOpenSettings,
  onResetSave,
}) => {
  const activeBike = MOTORCYCLES.find((b) => b.id === saveData.selectedBikeId) || MOTORCYCLES[0];

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-between bg-[#08090c] text-zinc-100 overflow-y-auto">
      {/* Generated Key Art Backdrop with contrast scrim */}
      <div className="absolute inset-0 pointer-events-none">
        <img
          src="/src/assets/images/menu_hero_keyart_1796880863781.jpg"
          alt="Two tactical riders on a matte black motorcycle speeding down a twilight highway"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover object-center opacity-75"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#08090c] via-[#08090c]/85 to-[#08090c]/25" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#08090c] via-transparent to-[#08090c]/60" />
      </div>

      {/* Left Column: Brand & Primary Navigation */}
      <div className="relative z-10 flex flex-col justify-between h-full w-full max-w-xl px-8 py-10 md:px-14 md:py-12">
        <div>
          <div className="flex items-center gap-3 text-xs font-medium tracking-widest text-zinc-400 uppercase mb-3">
            <span>Open-World Motorcycle Action</span>
            <span aria-hidden="true">·</span>
            <span>Dual-Role AI Partner</span>
          </div>

          <h1
            className="text-5xl md:text-6xl font-extrabold tracking-tight text-white leading-none"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            RIDE <span className="text-red-500">OR</span> DIE
          </h1>

          <p className="mt-4 text-sm md:text-base text-zinc-300 max-w-md leading-relaxed">
            Switch seats at full throttle. Let {saveData.character.companionName} pilot the highway while you clear threats from the rear saddle—or grab the handlebars while your partner lays down cover fire.
          </p>
        </div>

        {/* Main Navigation Stack */}
        <nav className="flex flex-col gap-2.5 my-6 max-w-sm">
          {hasActiveSession ? (
            <button
              onClick={onContinue}
              className="flex items-center justify-between px-5 py-3.5 bg-red-600 hover:bg-red-500 text-white font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <span className="flex items-center gap-3">
                <Play className="w-5 h-5 fill-current" />
                <span>Continue Ride</span>
              </span>
              <span className="text-xs font-mono opacity-85">RESUME</span>
            </button>
          ) : (
            <button
              onClick={onStartFreeRoam}
              className="flex items-center justify-between px-5 py-3.5 bg-red-600 hover:bg-red-500 text-white font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <span className="flex items-center gap-3">
                <Play className="w-5 h-5 fill-current" />
                <span>Start Game</span>
              </span>
              <span className="text-xs font-mono opacity-85">FREE ROAM</span>
            </button>
          )}

          {hasActiveSession && (
            <button
              onClick={onStartFreeRoam}
              className="flex items-center justify-between px-5 py-3 bg-[#12141c]/95 hover:bg-[#1a1d28] border border-white/10 text-zinc-100 font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <span className="flex items-center gap-3">
                <Compass className="w-4 h-4 text-red-400" />
                <span>New Free Roam Session</span>
              </span>
            </button>
          )}

          <button
            onClick={onOpenMissions}
            className="flex items-center justify-between px-5 py-3 bg-[#12141c]/95 hover:bg-[#1a1d28] border border-white/10 text-zinc-100 font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <span className="flex items-center gap-3">
              <Target className="w-4 h-4 text-red-400" />
              <span>Missions & Game Modes</span>
            </span>
            <span className="text-xs font-mono text-zinc-400">8 MODES</span>
          </button>

          <button
            onClick={onOpenGarage}
            className="flex items-center justify-between px-5 py-3 bg-[#12141c]/95 hover:bg-[#1a1d28] border border-white/10 text-zinc-100 font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <span className="flex items-center gap-3">
              <Bike className="w-4 h-4 text-red-400" />
              <span>Vehicle Garage</span>
            </span>
            <span className="text-xs font-mono text-zinc-400 truncate max-w-[120px]">{activeBike.name}</span>
          </button>

          <button
            onClick={onOpenInventory}
            className="flex items-center justify-between px-5 py-3 bg-[#12141c]/95 hover:bg-[#1a1d28] border border-white/10 text-zinc-100 font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <span className="flex items-center gap-3">
              <Crosshair className="w-4 h-4 text-red-400" />
              <span>Weapon Inventory</span>
            </span>
            <span className="text-xs font-mono text-zinc-400">6 ARMS</span>
          </button>

          <button
            onClick={onOpenCharacter}
            className="flex items-center justify-between px-5 py-3 bg-[#12141c]/95 hover:bg-[#1a1d28] border border-white/10 text-zinc-100 font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <span className="flex items-center gap-3">
              <User className="w-4 h-4 text-red-400" />
              <span>Rider & Companion</span>
            </span>
            <span className="text-xs font-mono text-zinc-400">{saveData.character.companionName}</span>
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              onClick={onOpenSettings}
              className="flex items-center justify-center gap-2 px-4 py-2.5 bg-[#12141c]/95 hover:bg-[#1a1d28] border border-white/10 text-zinc-200 text-sm font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Settings className="w-4 h-4 text-zinc-400" />
              <span>Settings</span>
            </button>
            <button
              onClick={onResetSave}
              className="flex items-center justify-center gap-2 px-4 py-2.5 bg-[#12141c]/95 hover:bg-red-950/60 border border-white/10 text-zinc-300 hover:text-red-300 text-sm font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Reset Career</span>
            </button>
          </div>
        </nav>

        {/* Footer Career Summary */}
        <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-400 tabular-nums">
          <span className="text-zinc-200 font-mono font-bold">{saveData.credits.toLocaleString()} CR</span>
          <span aria-hidden="true">·</span>
          <span>Missions Cleared: {saveData.completedMissionIds.length}/7</span>
          <span aria-hidden="true">·</span>
          <span>Best Survival Wave: {saveData.bestSurvivalWave}</span>
          {saveData.bestTimeTrialSec !== null && (
            <>
              <span aria-hidden="true">·</span>
              <span>Best Sprint: {saveData.bestTimeTrialSec.toFixed(1)}s</span>
            </>
          )}
        </div>
      </div>

      {/* Right Column: Tactical Controls Brief (Desktop) */}
      <div className="relative z-10 hidden lg:flex flex-col justify-end h-full p-12 max-w-md">
        <div className="bg-[#0c0d12]/90 border border-white/10 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2.5 text-sm font-semibold text-white">
            <Shield className="w-4 h-4 text-red-500" />
            <span>Quick Controls</span>
          </div>
          <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-xs text-zinc-300">
            <div className="flex justify-between"><span>Drive / Move</span><span className="font-mono text-zinc-100">W A S D</span></div>
            <div className="flex justify-between"><span>Swap Seats</span><span className="font-mono text-red-400 font-bold">F</span></div>
            <div className="flex justify-between"><span>Mount / Exit</span><span className="font-mono text-zinc-100">E</span></div>
            <div className="flex justify-between"><span>Aim / Shoot</span><span className="font-mono text-zinc-100">RMB / LMB</span></div>
            <div className="flex justify-between"><span>Drift / Jump</span><span className="font-mono text-zinc-100">Space</span></div>
            <div className="flex justify-between"><span>Wheelie / Sprint</span><span className="font-mono text-zinc-100">Shift</span></div>
            <div className="flex justify-between"><span>Reload</span><span className="font-mono text-zinc-100">R</span></div>
            <div className="flex justify-between"><span>Weapons</span><span className="font-mono text-zinc-100">1 – 6</span></div>
            <div className="flex justify-between"><span>Tactical Map</span><span className="font-mono text-zinc-100">M</span></div>
            <div className="flex justify-between"><span>Inventory</span><span className="font-mono text-zinc-100">Tab</span></div>
          </div>
        </div>
      </div>
    </div>
  );
};
