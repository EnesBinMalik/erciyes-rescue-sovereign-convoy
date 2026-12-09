import React from 'react';
import { X } from 'lucide-react';
import { REGION_LIST } from '../data/regions';
import { RegionId } from '../types/game';

interface RegionSelectorProps {
  currentRegionId: RegionId;
  onSelectRegion: (id: RegionId) => void;
  onClose: () => void;
}

export const RegionSelector: React.FC<RegionSelectorProps> = ({
  currentRegionId,
  onSelectRegion,
  onClose,
}) => {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/75 p-6">
      <div className="w-full max-w-4xl rounded-md border border-slate-700/80 bg-[#0d1117] p-7 shadow-2xl">
        <div className="flex items-start justify-between border-b border-slate-800 pb-4">
          <div>
            <p className="text-xs font-medium text-amber-400">
              ENES ÖZTÜRK — EL YAPIMI ANADOLU DAĞ OPERASYON HARİTALARI
            </p>
            <h2 className="font-display mt-1 text-3xl font-bold text-slate-50">
              5 Zorlu Anadolu Doğa ve Dağ Bölgesi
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

        <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-2">
          {REGION_LIST.map((r) => {
            const isCurrent = r.id === currentRegionId;
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => onSelectRegion(r.id)}
                className={`cursor-pointer rounded-md border p-4 text-left transition-colors ${
                  isCurrent
                    ? 'border-orange-500 bg-orange-950/30'
                    : 'border-slate-800 bg-slate-900/70 hover:border-slate-600'
                }`}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-display text-xl font-bold text-slate-50">
                    0{r.index}. {r.name}
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-amber-400">
                  <span>{r.altitudeLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span>{r.weatherLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-slate-300">{r.cargoLabel}</span>
                </div>
                <p className="mt-2 text-xs leading-relaxed text-slate-300">{r.briefing}</p>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
