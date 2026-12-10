import React from 'react';
import { User, X } from 'lucide-react';
import { SaveData } from '../game/types';

interface CharacterModalProps {
  saveData: SaveData;
  onUpdateSave: (next: SaveData) => void;
  onClose: () => void;
}

const SUIT_COLORS = ['#18181b', '#1e293b', '#3f3f46', '#7f1d1d', '#14532d', '#1e3a8a'];
const HELMET_COLORS = ['#dc2626', '#e2e8f0', '#18181b', '#f59e0b', '#06b6d4', '#10b981'];
const VISOR_COLORS = ['#f59e0b', '#38bdf8', '#ef4444', '#10b981', '#e2e8f0'];

export const CharacterModal: React.FC<CharacterModalProps> = ({
  saveData,
  onUpdateSave,
  onClose,
}) => {
  const c = saveData.character;

  const updateChar = (patch: Partial<SaveData['character']>) => {
    onUpdateSave({
      ...saveData,
      character: { ...c, ...patch },
    });
  };

  return (
    <div className="fixed inset-0 z-40 bg-[#08090c]/95 flex items-center justify-center p-4 md:p-8">
      <div className="w-full max-w-3xl max-h-[90vh] bg-[#101219] border border-white/10 rounded-xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div className="flex items-center gap-3">
            <User className="w-5 h-5 text-red-500" />
            <h2 className="text-xl font-bold text-white" style={{ fontFamily: 'var(--font-display)' }}>
              Rider & AI Companion Customization
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 p-6 overflow-y-auto">
          {/* Player Gear */}
          <div className="bg-[#151822] border border-white/10 rounded-lg p-5 space-y-4">
            <h3 className="text-base font-bold text-white">Player Rider Gear</h3>

            <div>
              <div className="text-xs text-zinc-400 mb-2">Tactical Suit Color</div>
              <div className="flex gap-2">
                {SUIT_COLORS.map((hex) => (
                  <button
                    key={hex}
                    onClick={() => updateChar({ playerSuitColor: hex })}
                    className={`w-7 h-7 rounded-md border-2 cursor-pointer ${
                      c.playerSuitColor === hex ? 'border-white scale-110' : 'border-white/20'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            </div>

            <div>
              <div className="text-xs text-zinc-400 mb-2">Helmet Shell</div>
              <div className="flex gap-2">
                {HELMET_COLORS.map((hex) => (
                  <button
                    key={hex}
                    onClick={() => updateChar({ playerHelmetColor: hex })}
                    className={`w-7 h-7 rounded-md border-2 cursor-pointer ${
                      c.playerHelmetColor === hex ? 'border-white scale-110' : 'border-white/20'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            </div>

            <div>
              <div className="text-xs text-zinc-400 mb-2">HUD Visor Tint</div>
              <div className="flex gap-2">
                {VISOR_COLORS.map((hex) => (
                  <button
                    key={hex}
                    onClick={() => updateChar({ playerVisorColor: hex })}
                    className={`w-7 h-7 rounded-md border-2 cursor-pointer ${
                      c.playerVisorColor === hex ? 'border-white scale-110' : 'border-white/20'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* AI Companion Gear */}
          <div className="bg-[#151822] border border-white/10 rounded-lg p-5 space-y-4">
            <h3 className="text-base font-bold text-white">AI Companion Profile</h3>

            <div>
              <label className="block text-xs text-zinc-400 mb-1.5">Partner Callsign</label>
              <input
                type="text"
                maxLength={14}
                value={c.companionName}
                onChange={(e) => updateChar({ companionName: e.target.value || 'VEX' })}
                className="w-full px-3 py-2 bg-[#0c0d12] border border-white/15 rounded-lg text-sm font-mono text-white focus:outline-none focus:border-red-500"
              />
            </div>

            <div>
              <div className="text-xs text-zinc-400 mb-2">Tactical Suit Color</div>
              <div className="flex gap-2">
                {SUIT_COLORS.map((hex) => (
                  <button
                    key={hex}
                    onClick={() => updateChar({ companionSuitColor: hex })}
                    className={`w-7 h-7 rounded-md border-2 cursor-pointer ${
                      c.companionSuitColor === hex ? 'border-white scale-110' : 'border-white/20'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            </div>

            <div>
              <div className="text-xs text-zinc-400 mb-2">Helmet Shell</div>
              <div className="flex gap-2">
                {HELMET_COLORS.map((hex) => (
                  <button
                    key={hex}
                    onClick={() => updateChar({ companionHelmetColor: hex })}
                    className={`w-7 h-7 rounded-md border-2 cursor-pointer ${
                      c.companionHelmetColor === hex ? 'border-white scale-110' : 'border-white/20'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            </div>

            <div>
              <div className="text-xs text-zinc-400 mb-2">Optical Visor Tint</div>
              <div className="flex gap-2">
                {VISOR_COLORS.map((hex) => (
                  <button
                    key={hex}
                    onClick={() => updateChar({ companionVisorColor: hex })}
                    className={`w-7 h-7 rounded-md border-2 cursor-pointer ${
                      c.companionVisorColor === hex ? 'border-white scale-110' : 'border-white/20'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
