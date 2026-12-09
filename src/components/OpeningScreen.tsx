import React from 'react';

interface OpeningScreenProps {
  onStartOperation: () => void;
  onOpenRegions: () => void;
  onOpenWorkshop: () => void;
}

export const OpeningScreen: React.FC<OpeningScreenProps> = ({
  onStartOperation,
  onOpenRegions,
  onOpenWorkshop,
}) => {
  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between">
      {/* Measured contrast scrim on left & bottom so the live 3D garage & idling 8x8 truck stay crisp */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(90deg, rgba(8,11,15,0.88) 0%, rgba(8,11,15,0.58) 44%, rgba(8,11,15,0.12) 100%)',
        }}
      />

      {/* Top signature */}
      <header className="relative z-10 flex items-center justify-between px-8 pt-8 md:px-14">
        <p className="font-mono-tabular text-xs font-semibold tracking-[0.16em] text-amber-400">
          ENES ÖZTÜRK SUNAR — ERCİYES DAĞ KURTARMA VE LOJİSTİK ÜSSÜ
        </p>
      </header>

      {/* Main focal title & primary CTA */}
      <main className="relative z-10 max-w-2xl px-8 pb-14 md:px-14 md:pb-20">
        <h1
          className="font-display text-5xl font-bold tracking-tight text-slate-50 md:text-7xl"
          style={{ textWrap: 'balance' }}
        >
          ERCİYES RESCUE: THE SOVEREIGN CONVOY
        </h1>

        <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-300 md:text-lg">
          Çığ altında kalan geçitleri aç, mahsur kalan konvoyları kurtar ve ekstrem doğa şartlarında
          ağır yükleri zirveye ulaştır.
        </p>

        <div className="pointer-events-auto mt-8 flex flex-wrap items-center gap-4">
          <button
            type="button"
            onClick={onStartOperation}
            className="cursor-pointer whitespace-nowrap rounded-md bg-orange-600 px-7 py-3.5 text-sm font-semibold tracking-wider text-white transition-colors hover:bg-orange-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-400"
          >
            OPERASYONA BAŞLA
          </button>

          <button
            type="button"
            onClick={onOpenWorkshop}
            className="cursor-pointer whitespace-nowrap rounded-md border border-slate-600/80 bg-[#11161d]/90 px-5 py-3.5 text-sm font-medium text-slate-200 transition-colors hover:border-slate-400 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-400"
          >
            Filo ve Atölye
          </button>

          <button
            type="button"
            onClick={onOpenRegions}
            className="cursor-pointer whitespace-nowrap rounded-md border border-slate-600/80 bg-[#11161d]/90 px-5 py-3.5 text-sm font-medium text-slate-200 transition-colors hover:border-slate-400 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-400"
          >
            5 Anadolu Bölgesi
          </button>
        </div>

        <p className="mt-8 text-xs text-slate-400">
          Baş Kurtarma Kaptanı ve Baş Mühendis: Enes Öztürk · Erciyes Dağ Kurtarma ve Lojistik Üssü
        </p>
      </main>
    </div>
  );
};
