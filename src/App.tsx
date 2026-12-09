import { useEffect, useRef, useState } from 'react';
import { CockpitOverlay } from './components/CockpitOverlay';
import { OpeningScreen } from './components/OpeningScreen';
import { RegionSelector } from './components/RegionSelector';
import { WorkshopModal } from './components/WorkshopModal';
import { DEFAULT_UPGRADES } from './data/fleet';
import { REGIONS } from './data/regions';
import { SimulationController } from './engine/SimulationController';
import {
  CabSystemState,
  CameraMode,
  ContextPrompt,
  GameMode,
  MissionProgressSnapshot,
  RegionId,
  VehicleId,
  VehicleUpgrades,
} from './types/game';

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<SimulationController | null>(null);

  const [gameMode, setGameMode] = useState<GameMode>('title');
  const [previousMode, setPreviousMode] = useState<GameMode>('title');
  const [vehicleId, setVehicleId] = useState<VehicleId>('titan_8x8');
  const [regionId, setRegionId] = useState<RegionId>('erciyes_zirve');
  const [upgrades, setUpgrades] = useState<VehicleUpgrades>(DEFAULT_UPGRADES);
  const [contextPrompt, setContextPrompt] = useState<ContextPrompt | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const [cabState, setCabState] = useState<CabSystemState>({
    diffLock: false,
    lowRange: false,
    lowTirePressure: false,
    tireChainsEquipped: false,
    headlightsOn: true,
    wipersOn: true,
    winchActive: false,
    winchReelingIn: false,
    winchAttachedAnchorId: null,
    winchLength: 14,
    winchTensionRatio: 0,
    onFoot: false,
    cameraMode: 'cockpit',
    audioMuted: false,
  });

  const [mission, setMission] = useState<MissionProgressSnapshot>(() => ({
    regionId: 'erciyes_zirve',
    stageIndex: 0,
    stages: REGIONS.erciyes_zirve.stages.map((s) => ({ ...s, completed: false })),
    allCompleted: false,
    bridgeRepaired: false,
    avalancheCleared: false,
    strandedVehicleRescued: false,
    cargoLoaded: true,
    engineStalledInWater: false,
  }));

  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    const ctrl = new SimulationController(container, DEFAULT_UPGRADES, {
      onMissionUpdate: (snap) => setMission(snap),
      onContextPrompt: (prompt) => setContextPrompt(prompt),
      onCabStateChange: (cab) => setCabState(cab),
      onContextLost: (lost) => setContextLost(lost),
    });
    controllerRef.current = ctrl;

    return () => {
      ctrl.dispose();
      controllerRef.current = null;
    };
  }, []);

  const handleStartOperation = () => {
    setGameMode('playing');
    controllerRef.current?.startOperation();
  };

  const handleOpenWorkshop = () => {
    setPreviousMode(gameMode === 'workshop' ? 'playing' : gameMode);
    setGameMode('workshop');
    controllerRef.current?.setGameMode('workshop');
  };

  const handleCloseWorkshop = () => {
    const next = previousMode === 'title' ? 'playing' : previousMode;
    setGameMode(next);
    if (previousMode === 'title') {
      controllerRef.current?.startOperation();
    } else {
      controllerRef.current?.setGameMode('playing');
    }
  };

  const handleOpenRegions = () => {
    setPreviousMode(gameMode === 'regions' ? 'playing' : gameMode);
    setGameMode('regions');
  };

  const handleSelectRegion = (id: RegionId) => {
    setRegionId(id);
    setGameMode('playing');
    controllerRef.current?.selectRegion(id);
  };

  const handleSelectVehicle = (id: VehicleId) => {
    setVehicleId(id);
    controllerRef.current?.setVehicle(id);
  };

  const handleUpdateUpgrades = (next: VehicleUpgrades) => {
    setUpgrades(next);
    controllerRef.current?.setUpgrades(next);
  };

  const handleToggleCabFlag = (
    flag: keyof Pick<
      CabSystemState,
      | 'diffLock'
      | 'lowRange'
      | 'lowTirePressure'
      | 'tireChainsEquipped'
      | 'headlightsOn'
      | 'wipersOn'
      | 'audioMuted'
    >,
  ) => {
    controllerRef.current?.toggleCabFlag(flag);
  };

  const handleSetCameraMode = (mode: CameraMode) => {
    controllerRef.current?.setCameraMode(mode);
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0b0e12]">
      {/* Dedicated isolated WebGL mount container */}
      <div ref={canvasMountRef} className="absolute inset-0 h-full w-full" />

      {contextLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b0e12]/95 p-6 text-center">
          <div className="max-w-md rounded-md border border-slate-700 bg-slate-900 p-6">
            <h2 className="font-display text-2xl font-bold text-slate-100">
              Grafik Bağlamı Yenileniyor
            </h2>
            <p className="mt-2 text-sm text-slate-300">
              Erciyes Dağ Kurtarma ve Lojistik Üssü 3B motoru yeniden başlatılıyor.
            </p>
          </div>
        </div>
      )}

      {gameMode === 'title' && (
        <OpeningScreen
          onStartOperation={handleStartOperation}
          onOpenRegions={handleOpenRegions}
          onOpenWorkshop={handleOpenWorkshop}
        />
      )}

      {gameMode === 'playing' && (
        <CockpitOverlay
          cabState={cabState}
          mission={mission}
          contextPrompt={contextPrompt}
          onToggleCabFlag={handleToggleCabFlag}
          onSetCameraMode={handleSetCameraMode}
          onToggleDisembark={() => controllerRef.current?.toggleDisembark()}
          onTriggerContextAction={() => controllerRef.current?.triggerContextAction()}
          onRecoverToRoad={() => controllerRef.current?.recoverToRoad()}
          onOpenWorkshop={handleOpenWorkshop}
          onOpenRegions={handleOpenRegions}
        />
      )}

      {gameMode === 'workshop' && (
        <WorkshopModal
          selectedVehicle={vehicleId}
          upgrades={upgrades}
          onSelectVehicle={handleSelectVehicle}
          onUpdateUpgrades={handleUpdateUpgrades}
          onClose={handleCloseWorkshop}
        />
      )}

      {gameMode === 'regions' && (
        <RegionSelector
          currentRegionId={regionId}
          onSelectRegion={handleSelectRegion}
          onClose={() => setGameMode(previousMode)}
        />
      )}
    </div>
  );
}
