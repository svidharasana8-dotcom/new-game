import React from 'react';
import { Settings, X } from 'lucide-react';
import { DifficultyLevel, GameSettings, SaveData, WeatherType } from '../game/types';

interface SettingsModalProps {
  saveData: SaveData;
  onUpdateSave: (next: SaveData) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  saveData,
  onUpdateSave,
  onClose,
}) => {
  const s = saveData.settings;

  const updateSettings = (patch: Partial<GameSettings>) => {
    onUpdateSave({
      ...saveData,
      settings: { ...s, ...patch },
    });
  };

  return (
    <div className="fixed inset-0 z-40 bg-[#08090c]/95 flex items-center justify-center p-4 md:p-8">
      <div className="w-full max-w-2xl max-h-[90vh] bg-[#101219] border border-white/10 rounded-xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div className="flex items-center gap-3">
            <Settings className="w-5 h-5 text-red-500" />
            <h2 className="text-xl font-bold text-white" style={{ fontFamily: 'var(--font-display)' }}>
              Game Settings
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto text-sm">
          {/* Audio */}
          <div className="bg-[#151822] border border-white/5 rounded-lg p-4 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">Audio Levels</h3>
            <label className="flex items-center justify-between gap-4 text-xs text-zinc-200">
              <span>Master Volume</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={s.masterVolume}
                onChange={(e) => updateSettings({ masterVolume: Number(e.target.value) })}
                className="w-44 accent-red-500"
              />
            </label>
            <label className="flex items-center justify-between gap-4 text-xs text-zinc-200">
              <span>Weapons & FX</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={s.sfxVolume}
                onChange={(e) => updateSettings({ sfxVolume: Number(e.target.value) })}
                className="w-44 accent-red-500"
              />
            </label>
            <label className="flex items-center justify-between gap-4 text-xs text-zinc-200">
              <span>Motorcycle Engine</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={s.engineVolume}
                onChange={(e) => updateSettings({ engineVolume: Number(e.target.value) })}
                className="w-44 accent-red-500"
              />
            </label>
          </div>

          {/* Environment & Weather */}
          <div className="bg-[#151822] border border-white/5 rounded-lg p-4 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">World & Weather</h3>
            <div>
              <div className="text-xs text-zinc-300 mb-2">Weather Condition</div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(
                  [
                    { id: WeatherType.CLEAR, label: 'Clear' },
                    { id: WeatherType.RAIN, label: 'Rainstorm' },
                    { id: WeatherType.SANDSTORM, label: 'Sandstorm' },
                    { id: WeatherType.NIGHT_FOG, label: 'Heavy Fog' },
                  ] as const
                ).map((w) => (
                  <button
                    key={w.id}
                    onClick={() => updateSettings({ weather: w.id })}
                    className={`py-2 px-3 rounded-lg text-xs font-medium cursor-pointer ${
                      s.weather === w.id ? 'bg-red-600 text-white' : 'bg-[#0c0d12] text-zinc-300 border border-white/10'
                    }`}
                  >
                    {w.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-xs text-zinc-300">Dynamic Day / Night Cycle</span>
              <button
                onClick={() => updateSettings({ autoTimeCycle: !s.autoTimeCycle })}
                className={`px-3 py-1 rounded text-xs font-bold cursor-pointer ${
                  s.autoTimeCycle ? 'bg-emerald-700 text-white' : 'bg-zinc-700 text-zinc-200'
                }`}
              >
                {s.autoTimeCycle ? 'Enabled' : 'Fixed Time'}
              </button>
            </div>

            {!s.autoTimeCycle && (
              <label className="flex items-center justify-between gap-4 text-xs text-zinc-200">
                <span>Time of Day ({Math.floor(s.fixedTimeOfDay)}:00)</span>
                <input
                  type="range"
                  min={0}
                  max={23.5}
                  step={0.5}
                  value={s.fixedTimeOfDay}
                  onChange={(e) => updateSettings({ fixedTimeOfDay: Number(e.target.value) })}
                  className="w-44 accent-red-500"
                />
              </label>
            )}
          </div>

          {/* Gameplay & Controls */}
          <div className="bg-[#151822] border border-white/5 rounded-lg p-4 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">Combat & Controls</h3>
            <div>
              <div className="text-xs text-zinc-300 mb-2">Enemy AI Difficulty</div>
              <div className="grid grid-cols-3 gap-2">
                {(['Rookie', 'Veteran', 'Apex'] as DifficultyLevel[]).map((d) => (
                  <button
                    key={d}
                    onClick={() => updateSettings({ difficulty: d })}
                    className={`py-2 rounded-lg text-xs font-medium cursor-pointer ${
                      s.difficulty === d ? 'bg-red-600 text-white' : 'bg-[#0c0d12] text-zinc-300 border border-white/10'
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-center justify-between gap-4 text-xs text-zinc-200">
              <span>Mouse Aim Sensitivity ({s.mouseSensitivity.toFixed(1)}x)</span>
              <input
                type="range"
                min={0.4}
                max={2.4}
                step={0.1}
                value={s.mouseSensitivity}
                onChange={(e) => updateSettings({ mouseSensitivity: Number(e.target.value) })}
                className="w-44 accent-red-500"
              />
            </label>

            <div className="flex items-center justify-between">
              <span className="text-xs text-zinc-300">On-Screen Mobile Touch Controls</span>
              <button
                onClick={() => updateSettings({ mobileControls: !s.mobileControls })}
                className={`px-3 py-1 rounded text-xs font-bold cursor-pointer ${
                  s.mobileControls ? 'bg-red-600 text-white' : 'bg-zinc-700 text-zinc-200'
                }`}
              >
                {s.mobileControls ? 'On' : 'Off'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
