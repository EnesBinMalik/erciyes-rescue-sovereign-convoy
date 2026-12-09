import React from 'react';
import { X } from 'lucide-react';
import { FLEET_SPECS, UPGRADE_CATALOG } from '../data/fleet';
import { VehicleId, VehicleUpgrades } from '../types/game';

interface WorkshopModalProps {
  selectedVehicle: VehicleId;
  upgrades: VehicleUpgrades;
  onSelectVehicle: (id: VehicleId) => void;
  onUpdateUpgrades: (next: VehicleUpgrades) => void;
  onClose: () => void;
}

export const WorkshopModal: React.FC<WorkshopModalProps> = ({
  selectedVehicle,
  upgrades,
  onSelectVehicle,
  onUpdateUpgrades,
  onClose,
}) => {
  const activeSpec = FLEET_SPECS[selectedVehicle];

  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex items-stretch justify-between p-5">
      {/* Left Fleet & Engineering Column (leaves center-right 3D truck inspection unobstructed) */}
      <aside className="pointer-events-auto flex w-full max-w-md flex-col justify-between overflow-y-auto rounded-md border border-slate-700/80 bg-[#0d1117]/95 p-6 shadow-2xl">
        <div>
          <div className="flex items-center justify-between border-b border-slate-800 pb-4">
            <div>
              <p className="text-xs font-medium text-amber-400">
                ERCİYES DAĞ KURTARMA VE LOJİSTİK ÜSSÜ
              </p>
              <h2 className="font-display mt-1 text-2xl font-bold text-slate-50">
                Filo ve Atölye Modifikasyonu
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded bg-slate-800 p-2 text-slate-300 hover:bg-slate-700 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Vehicle Selector */}
          <div className="mt-5">
            <h3 className="text-xs font-semibold tracking-wider text-slate-400">
              EL YAPIMI AĞIR ARAÇ FİLOSU
            </h3>
            <div className="mt-2.5 grid grid-cols-1 gap-2">
              {(Object.keys(FLEET_SPECS) as VehicleId[]).map((vid) => {
                const spec = FLEET_SPECS[vid];
                const active = vid === selectedVehicle;
                return (
                  <button
                    key={vid}
                    type="button"
                    onClick={() => onSelectVehicle(vid)}
                    className={`cursor-pointer rounded border p-3 text-left transition-colors ${
                      active
                        ? 'border-orange-500 bg-orange-950/35 text-white'
                        : 'border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-display text-lg font-bold">{spec.name}</span>
                      <span className="font-mono-tabular text-xs text-amber-400">
                        {spec.torqueNm} Nm
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-400">{spec.subtitle}</p>
                  </button>
                );
              })}
            </div>

            <p className="mt-3 text-xs leading-relaxed text-slate-300">
              {activeSpec.description}
            </p>
          </div>

          {/* Mechanical Modification Groups */}
          <div className="mt-6 space-y-4 border-t border-slate-800 pt-5">
            <h3 className="text-xs font-semibold tracking-wider text-slate-400">
              MEKANİK MODİFİKASYONLAR
            </h3>

            <div>
              <label className="text-xs font-medium text-slate-200">Süspansiyon Yayları</label>
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                {UPGRADE_CATALOG.suspension.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onUpdateUpgrades({ ...upgrades, suspension: opt.value })}
                    className={`cursor-pointer rounded border px-3 py-2 text-left text-xs transition-colors ${
                      upgrades.suspension === opt.value
                        ? 'border-amber-500 bg-amber-500/15 text-white'
                        : 'border-slate-800 bg-slate-900/60 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <div className="font-medium">{opt.label}</div>
                    <div className="mt-0.5 text-[11px] text-slate-400">{opt.detail}</div>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs font-medium text-slate-200">Lastik & Zincir Donanımı</label>
              <div className="mt-1.5 grid grid-cols-1 gap-1.5">
                {UPGRADE_CATALOG.tires.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onUpdateUpgrades({ ...upgrades, tires: opt.value })}
                    className={`cursor-pointer rounded border px-3 py-2 text-left text-xs transition-colors ${
                      upgrades.tires === opt.value
                        ? 'border-amber-500 bg-amber-500/15 text-white'
                        : 'border-slate-800 bg-slate-900/60 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <span className="font-medium">{opt.label}</span>
                    <span className="ml-2 text-[11px] text-slate-400">— {opt.detail}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-slate-200">Yakıt Tankı</label>
                <div className="mt-1.5 space-y-1.5">
                  {UPGRADE_CATALOG.fuelTank.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => onUpdateUpgrades({ ...upgrades, fuelTank: opt.value })}
                      className={`w-full cursor-pointer rounded border px-2.5 py-2 text-left text-xs ${
                        upgrades.fuelTank === opt.value
                          ? 'border-amber-500 bg-amber-500/15 text-white'
                          : 'border-slate-800 bg-slate-900/60 text-slate-400'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-slate-200">Vinç Motoru</label>
                <div className="mt-1.5 space-y-1.5">
                  {UPGRADE_CATALOG.winch.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => onUpdateUpgrades({ ...upgrades, winch: opt.value })}
                      className={`w-full cursor-pointer rounded border px-2.5 py-2 text-left text-xs ${
                        upgrades.winch === opt.value
                          ? 'border-amber-500 bg-amber-500/15 text-white'
                          : 'border-slate-800 bg-slate-900/60 text-slate-400'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <label className="text-xs font-medium text-slate-200">Ekstra LED Projektörler</label>
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                {UPGRADE_CATALOG.lighting.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onUpdateUpgrades({ ...upgrades, lighting: opt.value })}
                    className={`cursor-pointer rounded border px-3 py-2 text-left text-xs ${
                      upgrades.lighting === opt.value
                        ? 'border-amber-500 bg-amber-500/15 text-white'
                        : 'border-slate-800 bg-slate-900/60 text-slate-400'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-6 w-full cursor-pointer rounded-md bg-orange-600 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-orange-500"
        >
          Modifikasyonu Onayla ve Operasyona Dön
        </button>
      </aside>

      {/* Bottom-right subtle orbit hint */}
      <div className="pointer-events-none self-end rounded border border-slate-700/80 bg-[#0d1117]/90 px-4 py-2 text-xs text-slate-300">
        Aracı 360° incelemek için sağdaki 3B görünümü sürükleyin · Yakınlaştırma: Tekerlek
      </div>
    </div>
  );
};
