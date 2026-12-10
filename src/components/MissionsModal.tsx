import React, { useState } from 'react';
import { CheckCircle2, Play, Target, X } from 'lucide-react';
import { MISSIONS, WORLD_REGIONS } from '../game/data';
import { ControlMode, GameMode, SaveData } from '../game/types';

interface MissionsModalProps {
  saveData: SaveData;
  onLaunchMission: (missionId: string, startingRole: ControlMode) => void;
  onClose: () => void;
}

const MODE_LABELS: Record<GameMode, string> = {
  [GameMode.FREE_ROAM]: '1. Open World Free Roam',
  [GameMode.STORY]: '2. Story Missions',
  [GameMode.MOTO_COMBAT]: '3. Motorcycle Combat',
  [GameMode.SURVIVAL]: '4. Survival Mode',
  [GameMode.TIME_TRIAL]: '5. Time Trial Racing',
  [GameMode.AI_COMPANION]: '6. AI Companion Missions',
  [GameMode.ENEMY_TERRITORY]: '7. Enemy Territory',
  [GameMode.VEHICLE_COLLECTION]: '8. Vehicle Collection',
};

export const MissionsModal: React.FC<MissionsModalProps> = ({
  saveData,
  onLaunchMission,
  onClose,
}) => {
  const [selectedId, setSelectedId] = useState(MISSIONS[1].id);
  const selected = MISSIONS.find((m) => m.id === selectedId) || MISSIONS[0];
  const [role, setRole] = useState<ControlMode>(selected.recommendedRole);

  const selectMission = (id: string) => {
    setSelectedId(id);
    const m = MISSIONS.find((x) => x.id === id);
    if (m) setRole(m.recommendedRole);
  };

  const region = WORLD_REGIONS.find((r) => r.id === selected.regionId);

  return (
    <div className="fixed inset-0 z-40 bg-[#08090c]/95 flex items-center justify-center p-4 md:p-8">
      <div className="w-full max-w-5xl max-h-[90vh] bg-[#101219] border border-white/10 rounded-xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div className="flex items-center gap-3">
            <Target className="w-5 h-5 text-red-500" />
            <h2 className="text-xl font-bold text-white" style={{ fontFamily: 'var(--font-display)' }}>
              Missions & 8 Game Modes
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 flex-1 overflow-y-auto">
          <div className="md:col-span-5 border-b md:border-b-0 md:border-r border-white/10 p-4 space-y-2 overflow-y-auto">
            {MISSIONS.map((m) => {
              const cleared = saveData.completedMissionIds.includes(m.id);
              const active = m.id === selectedId;
              return (
                <button
                  key={m.id}
                  onClick={() => selectMission(m.id)}
                  className={`w-full text-left p-3.5 rounded-lg border transition-colors cursor-pointer ${
                    active
                      ? 'bg-red-950/35 border-red-500/60'
                      : 'bg-[#161923] border-white/5 hover:border-white/20'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="text-[11px] text-zinc-400">{MODE_LABELS[m.mode]}</div>
                    {cleared && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />}
                  </div>
                  <div className="text-sm font-bold text-white mt-0.5">{m.title}</div>
                  <div className="text-[11px] font-mono text-amber-400 mt-1">
                    Reward: {m.rewardCredits} CR
                  </div>
                </button>
              );
            })}
          </div>

          <div className="md:col-span-7 p-6 flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div>
                <div className="text-xs text-red-400 font-semibold">
                  {MODE_LABELS[selected.mode]} · {region?.name}
                </div>
                <h3 className="text-2xl font-extrabold text-white mt-1" style={{ fontFamily: 'var(--font-display)' }}>
                  {selected.title}
                </h3>
                <p className="text-sm text-zinc-300 mt-2 leading-relaxed">{selected.description}</p>
              </div>

              <div className="grid grid-cols-3 gap-3 bg-[#151822] p-4 rounded-lg border border-white/5 text-xs">
                <div>
                  <div className="text-zinc-400">Sector</div>
                  <div className="font-semibold text-white mt-0.5">{region?.name}</div>
                </div>
                <div>
                  <div className="text-zinc-400">Hostiles</div>
                  <div className="font-mono font-bold text-white mt-0.5">
                    {selected.enemyCount > 0 ? selected.enemyCount : 'Ambient'}
                  </div>
                </div>
                <div>
                  <div className="text-zinc-400">Payout</div>
                  <div className="font-mono font-bold text-amber-400 mt-0.5">+{selected.rewardCredits} CR</div>
                </div>
              </div>

              {/* Starting Seat / Role Selection */}
              <div className="space-y-2">
                <div className="text-xs font-semibold text-zinc-300">
                  Starting Role (Can be switched anytime with F)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    onClick={() => setRole(ControlMode.AI_DRIVER_PLAYER_SHOOTER)}
                    className={`p-3.5 rounded-lg border text-left cursor-pointer ${
                      role === ControlMode.AI_DRIVER_PLAYER_SHOOTER
                        ? 'bg-red-950/40 border-red-500 text-white'
                        : 'bg-[#151822] border-white/10 text-zinc-300'
                    }`}
                  >
                    <div className="text-xs font-bold">Mode A · AI Driver + Player Shooter</div>
                    <div className="text-[11px] text-zinc-400 mt-1">
                      {saveData.character.companionName} pilots & dodges traffic while you aim and shoot.
                    </div>
                  </button>
                  <button
                    onClick={() => setRole(ControlMode.PLAYER_DRIVER_AI_SHOOTER)}
                    className={`p-3.5 rounded-lg border text-left cursor-pointer ${
                      role === ControlMode.PLAYER_DRIVER_AI_SHOOTER
                        ? 'bg-red-950/40 border-red-500 text-white'
                        : 'bg-[#151822] border-white/10 text-zinc-300'
                    }`}
                  >
                    <div className="text-xs font-bold">Mode B · Player Driver + AI Shooter</div>
                    <div className="text-[11px] text-zinc-400 mt-1">
                      You drive the motorcycle while {saveData.character.companionName} provides cover fire.
                    </div>
                  </button>
                </div>
              </div>
            </div>

            <button
              onClick={() => onLaunchMission(selected.id, role)}
              className="w-full flex items-center justify-center gap-2 py-3.5 bg-red-600 hover:bg-red-500 text-white font-bold rounded-lg transition-colors cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Deploy Mission</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
