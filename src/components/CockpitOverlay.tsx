import React, { useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Compass,
  Footprints,
  Lightbulb,
  Lock,
  Settings2,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-react';
import { REGIONS } from '../data/regions';
import {
  CabSystemState,
  CameraMode,
  ContextPrompt,
  MissionProgressSnapshot,
} from '../types/game';

interface CockpitOverlayProps {
  cabState: CabSystemState;
  mission: MissionProgressSnapshot;
  contextPrompt: ContextPrompt | null;
  onToggleCabFlag: (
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
  ) => void;
  onSetCameraMode: (mode: CameraMode) => void;
  onToggleDisembark: () => void;
  onTriggerContextAction: () => void;
  onRecoverToRoad: () => void;
  onOpenWorkshop: () => void;
  onOpenRegions: () => void;
}

/**
 * Zero-UI Diegetic Overlay:
 * - Zero artificial digital speedometers, RPM bars, fuel meters, or mini-maps.
 * - All vehicle telemetry is read directly inside the 3D cockpit gauges & topographic tablet.
 * - Only physical cab switches & mission prompts consolidated into a collapsible bottom dock.
 */
export const CockpitOverlay: React.FC<CockpitOverlayProps> = ({
  cabState,
  mission,
  contextPrompt,
  onToggleCabFlag,
  onSetCameraMode,
  onToggleDisembark,
  onTriggerContextAction,
  onRecoverToRoad,
  onOpenWorkshop,
  onOpenRegions,
}) => {
  const [dockCollapsed, setDockCollapsed] = useState(false);

  const region = REGIONS[mission.regionId];
  const currentStage = mission.stages[mission.stageIndex];

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between">
      {/* Subtle top-left mission briefing strip (no pills, no debug telemetry, no backdrop-blur) */}
      <div className="flex items-start justify-between px-5 pt-4">
        <div className="pointer-events-auto max-w-md rounded-md border border-slate-700/80 bg-[#0d1117]/90 px-4 py-2.5">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span className="font-semibold text-amber-400">{region.name}</span>
            <span aria-hidden="true">·</span>
            <span>{region.altitudeLabel}</span>
            <span aria-hidden="true">·</span>
            <span>{region.cargoLabel}</span>
          </div>
          {mission.allCompleted ? (
            <div className="mt-1">
              <p className="text-sm font-semibold text-emerald-400">
                Operasyon Başarıyla Tamamlandı
              </p>
              <p className="mt-0.5 text-xs text-slate-300">
                Konvoy ve yük zirveye güvenle ulaştırıldı. Yeni bölge seçebilir veya üste dönebilirsiniz.
              </p>
            </div>
          ) : (
            currentStage && (
              <div className="mt-1">
                <p className="text-sm font-semibold text-slate-100">
                  {mission.stageIndex + 1}/{mission.stages.length}. {currentStage.title}
                </p>
                <p className="mt-0.5 text-xs text-slate-300">{currentStage.instruction}</p>
              </div>
            )
          )}
        </div>

        {/* Clean static camera & mode indicator */}
        <div className="pointer-events-auto flex items-center gap-2 rounded-md border border-slate-700/80 bg-[#0d1117]/90 px-3 py-2 text-xs text-slate-300">
          <span>
            {cabState.onFoot
              ? 'Yaya Kontrolü: Enes Öztürk (W/A/S/D)'
              : 'Sürüş: W/A/S/D · Vinç Çek/Sal: Q/Z · İn/Bin: F'}
          </span>
        </div>
      </div>

      {/* Center-bottom context prompt (e.g., Attach Winch / Repair Bridge / Recover) */}
      <div className="flex flex-col items-center gap-3 pb-4">
        {contextPrompt && (
          <button
            type="button"
            onClick={
              contextPrompt.actionId === 'recover' ? onRecoverToRoad : onTriggerContextAction
            }
            className="pointer-events-auto flex cursor-pointer items-center gap-3 rounded-md border border-amber-500/70 bg-[#12161c]/95 px-5 py-2.5 text-sm font-medium text-slate-100 transition-colors hover:bg-amber-600/20"
          >
            <span className="font-mono-tabular rounded bg-amber-500 px-2 py-0.5 text-xs font-bold text-slate-950">
              {contextPrompt.key}
            </span>
            <span>{contextPrompt.text}</span>
          </button>
        )}

        {/* Collapsible Bottom Control Dock */}
        <div className="pointer-events-auto flex flex-col items-center">
          <button
            type="button"
            onClick={() => setDockCollapsed((v) => !v)}
            className="flex cursor-pointer items-center gap-1.5 rounded-t-md border border-b-0 border-slate-700/80 bg-[#0d1117]/95 px-4 py-1 text-xs font-medium text-slate-300 hover:text-white"
          >
            {dockCollapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            <span>{dockCollapsed ? 'Kabin Kontrollerini Göster' : 'Paneli Gizle'}</span>
          </button>

          {!dockCollapsed && (
            <div className="flex flex-wrap items-center justify-center gap-2 rounded-md border border-slate-700/80 bg-[#0d1117]/95 px-3 py-2.5 shadow-xl">
              {/* Mechanical cab switches */}
              <button
                type="button"
                onClick={() => onToggleCabFlag('diffLock')}
                className={`flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded px-3 py-2 text-xs font-medium transition-colors ${
                  cabState.diffLock
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                }`}
              >
                <Lock className="h-3.5 w-3.5" />
                <span>Dif. Kilidi [X]</span>
              </button>

              <button
                type="button"
                onClick={() => onToggleCabFlag('lowRange')}
                className={`cursor-pointer whitespace-nowrap rounded px-3 py-2 text-xs font-medium transition-colors ${
                  cabState.lowRange
                    ? 'bg-red-600 text-white'
                    : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                }`}
              >
                Ağır Vites [Shift]
              </button>

              <button
                type="button"
                onClick={() => onToggleCabFlag('lowTirePressure')}
                className={`cursor-pointer whitespace-nowrap rounded px-3 py-2 text-xs font-medium transition-colors ${
                  cabState.lowTirePressure
                    ? 'bg-sky-500 text-slate-950'
                    : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                }`}
              >
                Düşük Basınç [P]
              </button>

              <button
                type="button"
                onClick={() => onToggleCabFlag('tireChainsEquipped')}
                className={`cursor-pointer whitespace-nowrap rounded px-3 py-2 text-xs font-medium transition-colors ${
                  cabState.tireChainsEquipped
                    ? 'bg-slate-200 text-slate-950'
                    : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                }`}
              >
                Lastik Zinciri [T]
              </button>

              <button
                type="button"
                onClick={() => onToggleCabFlag('headlightsOn')}
                className={`flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded px-3 py-2 text-xs font-medium transition-colors ${
                  cabState.headlightsOn
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                }`}
              >
                <Lightbulb className="h-3.5 w-3.5" />
                <span>Farlar [L]</span>
              </button>

              <button
                type="button"
                onClick={() => onToggleCabFlag('wipersOn')}
                className={`cursor-pointer whitespace-nowrap rounded px-3 py-2 text-xs font-medium transition-colors ${
                  cabState.wipersOn
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                }`}
              >
                Silecek [R]
              </button>

              <div className="mx-1 h-6 w-px bg-slate-700" />

              {/* Disembark Enes Öztürk */}
              <button
                type="button"
                onClick={onToggleDisembark}
                className={`flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded px-3 py-2 text-xs font-semibold transition-colors ${
                  cabState.onFoot
                    ? 'bg-orange-600 text-white'
                    : 'bg-slate-800 text-slate-100 hover:bg-slate-700'
                }`}
              >
                <Footprints className="h-3.5 w-3.5" />
                <span>{cabState.onFoot ? 'Araca Bin [F]' : 'Araçtan İn [F]'}</span>
              </button>

              {/* Camera Mode selector */}
              <div className="flex items-center rounded bg-slate-900 p-0.5">
                {(['cockpit', 'chase', 'free'] as CameraMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => onSetCameraMode(mode)}
                    className={`flex cursor-pointer items-center gap-1 whitespace-nowrap rounded px-2.5 py-1.5 text-xs font-medium transition-colors ${
                      cabState.cameraMode === mode
                        ? 'bg-slate-700 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Camera className="h-3 w-3" />
                    <span>{mode === 'cockpit' ? 'Kokpit' : mode === 'chase' ? 'Takip' : 'Serbest'}</span>
                  </button>
                ))}
              </div>

              <div className="mx-1 h-6 w-px bg-slate-700" />

              <button
                type="button"
                onClick={onOpenWorkshop}
                className="flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded bg-slate-800 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700"
              >
                <Wrench className="h-3.5 w-3.5" />
                <span>Atölye</span>
              </button>

              <button
                type="button"
                onClick={onOpenRegions}
                className="flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded bg-slate-800 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700"
              >
                <Compass className="h-3.5 w-3.5" />
                <span>Bölgeler</span>
              </button>

              <button
                type="button"
                onClick={() => onToggleCabFlag('audioMuted')}
                aria-label="Sesi Aç/Kapat"
                className="flex cursor-pointer items-center rounded bg-slate-800 p-2 text-slate-200 hover:bg-slate-700"
              >
                {cabState.audioMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>

              <button
                type="button"
                onClick={onRecoverToRoad}
                title="Yola Kurtar"
                className="flex cursor-pointer items-center gap-1 whitespace-nowrap rounded bg-slate-800 px-2.5 py-2 text-xs text-slate-300 hover:bg-slate-700"
              >
                <Settings2 className="h-3.5 w-3.5" />
                <span>Yola Çek</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
