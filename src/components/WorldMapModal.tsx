import React from 'react';
import { Compass, MapPin, Navigation, Trash2, X } from 'lucide-react';
import { LANDMARKS, ROAD_NODES, WORLD_REGIONS } from '../game/data';
import { HUDState } from '../game/types';

interface WorldMapModalProps {
  hud: HUDState;
  onSetWaypoint: (x: number, z: number) => void;
  onClearWaypoint: () => void;
  onClose: () => void;
}

export const WorldMapModal: React.FC<WorldMapModalProps> = ({
  hud,
  onSetWaypoint,
  onClearWaypoint,
  onClose,
}) => {
  const worldSpan = 940; // -470..470
  const toPct = (val: number) => ((val + 470) / worldSpan) * 100;
  const nodeMap = new Map(ROAD_NODES.map((n) => [n.id, n]));

  const handleMapClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const rx = (e.clientX - rect.left) / rect.width;
    const rz = (e.clientY - rect.top) / rect.height;
    const wx = rx * worldSpan - 470;
    const wz = rz * worldSpan - 470;
    onSetWaypoint(wx, wz);
  };

  const roadLines: Array<{ x1: number; y1: number; x2: number; y2: number; key: string }> = [];
  const seen = new Set<string>();
  for (const n of ROAD_NODES) {
    for (const nbId of n.neighbors) {
      const key = [n.id, nbId].sort().join('--');
      if (seen.has(key)) continue;
      seen.add(key);
      const nb = nodeMap.get(nbId);
      if (!nb) continue;
      roadLines.push({
        key,
        x1: toPct(n.x),
        y1: toPct(n.z),
        x2: toPct(nb.x),
        y2: toPct(nb.z),
      });
    }
  }

  return (
    <div className="fixed inset-0 z-40 bg-[#08090c]/95 flex items-center justify-center p-4 md:p-8">
      <div className="w-full max-w-5xl max-h-[92vh] bg-[#101219] border border-white/10 rounded-xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div className="flex items-center gap-3">
            <Compass className="w-5 h-5 text-red-500" />
            <div>
              <h2 className="text-lg font-bold text-white" style={{ fontFamily: 'var(--font-display)' }}>
                Tactical Open-World Map
              </h2>
              <p className="text-xs text-zinc-400">
                Click anywhere on the map to set an AI Driver Navigation Pin.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {hud.waypoint && (
              <button
                onClick={onClearWaypoint}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-200 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5 text-red-400" />
                <span>Clear Pin</span>
              </button>
            )}
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 flex-1 overflow-hidden">
          {/* Interactive Map Canvas */}
          <div className="lg:col-span-8 p-4 flex items-center justify-center bg-[#090b10]">
            <div
              onClick={handleMapClick}
              className="relative w-full max-w-[540px] aspect-square bg-[#121620] border border-white/15 rounded-xl overflow-hidden cursor-crosshair"
            >
              {/* Biome Circles */}
              {WORLD_REGIONS.map((r) => (
                <div
                  key={r.id}
                  className="absolute rounded-full -translate-x-1/2 -translate-y-1/2 pointer-events-none"
                  style={{
                    left: `${toPct(r.center.x)}%`,
                    top: `${toPct(r.center.z)}%`,
                    width: `${(r.radius * 2 / worldSpan) * 100}%`,
                    height: `${(r.radius * 2 / worldSpan) * 100}%`,
                    backgroundColor: r.color,
                    opacity: 0.12,
                    border: `1px solid ${r.color}`,
                  }}
                />
              ))}

              {/* Road Graph SVG */}
              <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 100 100" preserveAspectRatio="none">
                {roadLines.map((l) => (
                  <line
                    key={l.key}
                    x1={l.x1}
                    y1={l.y1}
                    x2={l.x2}
                    y2={l.y2}
                    stroke="#64748b"
                    strokeWidth="0.9"
                    strokeLinecap="round"
                    opacity="0.7"
                  />
                ))}
              </svg>

              {/* Region Labels */}
              {WORLD_REGIONS.map((r) => (
                <div
                  key={`lbl_${r.id}`}
                  className="absolute -translate-x-1/2 -translate-y-1/2 text-[10px] font-bold text-white/80 pointer-events-none whitespace-nowrap"
                  style={{
                    left: `${toPct(r.center.x)}%`,
                    top: `${toPct(r.center.z)}%`,
                  }}
                >
                  {r.name}
                </div>
              ))}

              {/* Landmarks */}
              {LANDMARKS.map((lm) => {
                const color =
                  lm.type === 'gas_station'
                    ? 'bg-emerald-400'
                    : lm.type === 'garage'
                    ? 'bg-cyan-400'
                    : lm.type === 'safe_zone'
                    ? 'bg-green-300'
                    : lm.type === 'enemy_base'
                    ? 'bg-red-500'
                    : 'bg-amber-400';
                return (
                  <button
                    key={lm.id}
                    type="button"
                    title={`${lm.name} — Click to navigate`}
                    onClick={(ev) => {
                      ev.stopPropagation();
                      onSetWaypoint(lm.x, lm.z);
                    }}
                    className={`absolute w-2.5 h-2.5 rounded-full -translate-x-1/2 -translate-y-1/2 border border-black/80 ${color} hover:scale-150 transition-transform cursor-pointer`}
                    style={{
                      left: `${toPct(lm.x)}%`,
                      top: `${toPct(lm.z)}%`,
                    }}
                  />
                );
              })}

              {/* Mission Objective Pin */}
              {hud.activeMission && hud.activeMission.mode !== 'FREE_ROAM' && (
                <div
                  className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none"
                  style={{
                    left: `${toPct(hud.activeMission.targetX)}%`,
                    top: `${toPct(hud.activeMission.targetZ)}%`,
                  }}
                >
                  <MapPin className="w-5 h-5 text-amber-400 fill-amber-400/30" />
                </div>
              )}

              {/* Custom AI Waypoint Pin */}
              {hud.waypoint && (
                <div
                  className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none"
                  style={{
                    left: `${toPct(hud.waypoint.x)}%`,
                    top: `${toPct(hud.waypoint.z)}%`,
                  }}
                >
                  <Navigation className="w-5 h-5 text-sky-400 fill-sky-400/40" />
                </div>
              )}

              {/* Player Marker */}
              <div
                className="absolute -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 bg-white rounded-full border-2 border-red-600 pointer-events-none"
                style={{
                  left: `${toPct(hud.playerPos.x)}%`,
                  top: `${toPct(hud.playerPos.z)}%`,
                }}
              />
            </div>
          </div>

          {/* Right Legend & Region Fast-Pin List */}
          <div className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-white/10 p-4 space-y-4 overflow-y-auto">
            <div className="grid grid-cols-2 gap-2 text-[11px] text-zinc-300 bg-[#151822] p-3 rounded-lg">
              <div className="flex items-center gap-2"><span className="w-2.5 h-2.5 rounded-full bg-white border border-red-600" /> You</div>
              <div className="flex items-center gap-2"><span className="w-2.5 h-2.5 rounded-full bg-sky-400" /> AI Waypoint</div>
              <div className="flex items-center gap-2"><span className="w-2.5 h-2.5 rounded-full bg-emerald-400" /> Gas Station</div>
              <div className="flex items-center gap-2"><span className="w-2.5 h-2.5 rounded-full bg-cyan-400" /> Garage</div>
              <div className="flex items-center gap-2"><span className="w-2.5 h-2.5 rounded-full bg-amber-400" /> Loot Cache</div>
              <div className="flex items-center gap-2"><span className="w-2.5 h-2.5 rounded-full bg-red-500" /> Raider Base</div>
            </div>

            <div>
              <div className="text-xs font-semibold text-zinc-400 mb-2">World Biomes (Click to Pin AI Route)</div>
              <div className="space-y-1.5">
                {WORLD_REGIONS.map((r) => (
                  <button
                    key={r.id}
                    onClick={() => onSetWaypoint(r.center.x, r.center.z)}
                    className="w-full text-left p-2.5 bg-[#151822] hover:bg-[#1c202e] border border-white/5 rounded-lg transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between text-xs font-bold text-white">
                      <span>{r.name}</span>
                      <span className="text-[10px] font-mono text-zinc-400">{r.dangerLevel}</span>
                    </div>
                    <p className="text-[11px] text-zinc-400 mt-0.5 line-clamp-2">{r.description}</p>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
