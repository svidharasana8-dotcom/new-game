import { useCallback, useEffect, useRef, useState } from 'react';
import { CharacterModal } from './components/CharacterModal';
import { GameHUD } from './components/GameHUD';
import { GarageModal } from './components/GarageModal';
import { InventoryModal } from './components/InventoryModal';
import { MainMenu } from './components/MainMenu';
import { MissionsModal } from './components/MissionsModal';
import { SettingsModal } from './components/SettingsModal';
import { WorldMapModal } from './components/WorldMapModal';
import { createDefaultSaveData } from './game/data';
import { GameEngine } from './game/GameEngine';
import { ControlMode, HUDState, MobileInputState, SaveData } from './game/types';

const SAVE_STORAGE_KEY = 'ride_or_die_save_v1';

function loadSaveData(): SaveData {
  try {
    const raw = localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return createDefaultSaveData();
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const def = createDefaultSaveData();
    return {
      ...def,
      ...parsed,
      character: { ...def.character, ...(parsed.character || {}) },
      settings: { ...def.settings, ...(parsed.settings || {}) },
      weapons: { ...def.weapons, ...(parsed.weapons || {}) },
      bikeColors: { ...def.bikeColors, ...(parsed.bikeColors || {}) },
      bikeUpgrades: { ...def.bikeUpgrades, ...(parsed.bikeUpgrades || {}) },
    };
  } catch {
    return createDefaultSaveData();
  }
}

type ModalType = 'none' | 'garage' | 'inventory' | 'character' | 'map' | 'missions' | 'settings' | 'pause';

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [saveData, setSaveData] = useState<SaveData>(() => loadSaveData());
  const [hud, setHud] = useState<HUDState | null>(null);
  const [activeModal, setActiveModal] = useState<ModalType>('none');
  const [showMenu, setShowMenu] = useState(true);
  const [hasSession, setHasSession] = useState(false);

  const saveAndSync = useCallback((next: SaveData) => {
    setSaveData(next);
    try {
      localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota issues
    }
    engineRef.current?.syncSaveData(next);
  }, []);

  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    const engine = new GameEngine(container, loadSaveData(), {
      onHudUpdate: (nextHud) => setHud(nextHud),
      onSaveUpdate: (nextSave) => {
        setSaveData(nextSave);
        try {
          localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(nextSave));
        } catch {
          // Ignore storage quota issues
        }
      },
      onOpenModal: (modal) => {
        setActiveModal(modal);
      },
    });
    engineRef.current = engine;

    // Auto-enable mobile touch HUD if touch screen detected
    if ('ontouchstart' in window && navigator.maxTouchPoints > 0) {
      setSaveData((prev) => {
        if (prev.settings.mobileControls) return prev;
        const updated = { ...prev, settings: { ...prev.settings, mobileControls: true } };
        engine.syncSaveData(updated);
        return updated;
      });
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const closeModalAndResume = useCallback(() => {
    setActiveModal('none');
    if (!showMenu) {
      engineRef.current?.setPaused(false);
    }
  }, [showMenu]);

  const handleStartFreeRoam = () => {
    setShowMenu(false);
    setActiveModal('none');
    setHasSession(true);
    engineRef.current?.startGame('free_roam', ControlMode.PLAYER_DRIVER_AI_SHOOTER);
  };

  const handleContinue = () => {
    setShowMenu(false);
    setActiveModal('none');
    engineRef.current?.setPaused(false);
  };

  const handleLaunchMission = (missionId: string, startingRole: ControlMode) => {
    setShowMenu(false);
    setActiveModal('none');
    setHasSession(true);
    engineRef.current?.startGame(missionId, startingRole);
  };

  const handleResetSave = () => {
    const fresh = createDefaultSaveData();
    saveAndSync(fresh);
  };

  const handleMobileInput = useCallback((patch: Partial<MobileInputState>) => {
    if (!engineRef.current) return;
    Object.assign(engineRef.current.playerCtrl.mobileInput, patch);
  }, []);

  return (
    <div className="relative w-full h-full bg-[#08090c] overflow-hidden">
      {/* Dedicated Isolated WebGL Container */}
      <div ref={canvasMountRef} className="absolute inset-0 w-full h-full" />

      {/* Main Menu */}
      {showMenu && (
        <MainMenu
          saveData={saveData}
          hasActiveSession={hasSession}
          onStartFreeRoam={handleStartFreeRoam}
          onContinue={handleContinue}
          onOpenGarage={() => setActiveModal('garage')}
          onOpenInventory={() => setActiveModal('inventory')}
          onOpenCharacter={() => setActiveModal('character')}
          onOpenMissions={() => setActiveModal('missions')}
          onOpenSettings={() => setActiveModal('settings')}
          onResetSave={handleResetSave}
        />
      )}

      {/* Active Gameplay HUD */}
      {!showMenu && hud && (
        <GameHUD
          hud={hud}
          companionName={saveData.character.companionName}
          mobileControlsEnabled={saveData.settings.mobileControls}
          onSwapSeats={() => engineRef.current?.playerCtrl.triggerSeatSwap()}
          onToggleMount={() => engineRef.current?.playerCtrl.triggerMount()}
          onSelectWeapon={(slot) => engineRef.current?.playerCtrl.triggerWeaponSlot(slot)}
          onReload={() => engineRef.current?.playerCtrl.triggerReload()}
          onOpenMap={() => {
            engineRef.current?.setPaused(true);
            setActiveModal('map');
          }}
          onOpenInventory={() => {
            engineRef.current?.setPaused(true);
            setActiveModal('inventory');
          }}
          onOpenGarage={() => {
            engineRef.current?.setPaused(true);
            setActiveModal('garage');
          }}
          onOpenPause={() => {
            engineRef.current?.setPaused(true);
            setActiveModal('pause');
          }}
          onMobileInput={handleMobileInput}
        />
      )}

      {/* Pause Overlay */}
      {activeModal === 'pause' && (
        <div className="fixed inset-0 z-40 bg-[#08090c]/90 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-[#101219] border border-white/10 rounded-xl p-6 space-y-3 text-center">
            <h2 className="text-2xl font-extrabold text-white" style={{ fontFamily: 'var(--font-display)' }}>
              Game Paused
            </h2>
            <p className="text-xs text-zinc-400">
              {hud?.currentRegion.name} · {hud?.activeMission?.title}
            </p>
            <div className="pt-2 space-y-2">
              <button
                onClick={closeModalAndResume}
                className="w-full py-2.5 bg-red-600 hover:bg-red-500 text-white text-sm font-bold rounded-lg cursor-pointer"
              >
                Resume Ride
              </button>
              <button
                onClick={() => setActiveModal('missions')}
                className="w-full py-2.5 bg-[#161923] hover:bg-[#1e2230] border border-white/10 text-zinc-200 text-sm font-medium rounded-lg cursor-pointer"
              >
                Switch Mission / Mode
              </button>
              <button
                onClick={() => setActiveModal('garage')}
                className="w-full py-2.5 bg-[#161923] hover:bg-[#1e2230] border border-white/10 text-zinc-200 text-sm font-medium rounded-lg cursor-pointer"
              >
                Vehicle Garage
              </button>
              <button
                onClick={() => setActiveModal('settings')}
                className="w-full py-2.5 bg-[#161923] hover:bg-[#1e2230] border border-white/10 text-zinc-200 text-sm font-medium rounded-lg cursor-pointer"
              >
                Settings
              </button>
              <button
                onClick={() => {
                  setActiveModal('none');
                  setShowMenu(true);
                  engineRef.current?.stopToMenu();
                }}
                className="w-full py-2.5 bg-zinc-900 hover:bg-zinc-800 border border-white/10 text-zinc-400 hover:text-white text-sm font-medium rounded-lg cursor-pointer"
              >
                Return to Main Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Feature Modals */}
      {activeModal === 'garage' && (
        <GarageModal
          saveData={saveData}
          onUpdateSave={saveAndSync}
          onClose={closeModalAndResume}
        />
      )}
      {activeModal === 'inventory' && (
        <InventoryModal
          saveData={saveData}
          onUpdateSave={saveAndSync}
          onRefillAmmo={() => engineRef.current?.weapons.refillAllAmmo()}
          onClose={closeModalAndResume}
        />
      )}
      {activeModal === 'character' && (
        <CharacterModal
          saveData={saveData}
          onUpdateSave={saveAndSync}
          onClose={closeModalAndResume}
        />
      )}
      {activeModal === 'map' && hud && (
        <WorldMapModal
          hud={hud}
          onSetWaypoint={(x, z) => engineRef.current?.setWaypoint(x, z)}
          onClearWaypoint={() => engineRef.current?.clearWaypoint()}
          onClose={closeModalAndResume}
        />
      )}
      {activeModal === 'missions' && (
        <MissionsModal
          saveData={saveData}
          onLaunchMission={handleLaunchMission}
          onClose={closeModalAndResume}
        />
      )}
      {activeModal === 'settings' && (
        <SettingsModal
          saveData={saveData}
          onUpdateSave={saveAndSync}
          onClose={closeModalAndResume}
        />
      )}
    </div>
  );
}
