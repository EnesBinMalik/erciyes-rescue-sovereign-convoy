import { VehicleSpec, VehicleUpgrades, VehicleId } from '../types/game';

export const FLEET_SPECS: Record<VehicleId, VehicleSpec> = {
  titan_8x8: {
    id: 'titan_8x8',
    name: 'Anatolia-8x8 Titan',
    subtitle: '8x8 Ağır Dağ Kurtarma Kamyonu',
    drivetrain: '8x8 Bağımsız Süspansiyon · Ön/Arka Diferansiyel Kilidi',
    massKg: 18400,
    torqueNm: 3200,
    maxSpeedKmh: 62,
    wheelRadius: 0.72,
    axlePositionsZ: [2.75, 1.15, -1.05, -2.65],
    trackWidth: 2.38,
    isTracked: false,
    hasSnorkel: false,
    hasPlow: false,
    hasCrane: true,
    cargoCapacityLabel: '40 Ton Ağır Nakliye & Hidrolik Vinç',
    description:
      'Bağımsız salıncaklı 8x8 şasi, ağır vites şanzımanı, ön/arka 30 tonluk hidrolik çelik vinçler ve arka kurtarma vinci ile donatılmış ana kurtarma platformu.',
  },
  erciyes_snocat: {
    id: 'erciyes_snocat',
    name: 'Erciyes Sno-Cat',
    subtitle: 'Paletli Kar ve Çığ Yarma Aracı',
    drivetrain: '4x Bağımsız Çelik Palet · Hidrostatik Tork',
    massKg: 14200,
    torqueNm: 3600,
    maxSpeedKmh: 44,
    wheelRadius: 0.62,
    axlePositionsZ: [2.1, 0.7, -0.7, -2.1],
    trackWidth: 2.6,
    isTracked: true,
    hasSnorkel: false,
    hasPlow: true,
    hasCrane: false,
    cargoCapacityLabel: 'Çığ Yarma Bıçağı & Buzul Çekici',
    description:
      'Derin kar kütlelerini yarmak ve dik buzul yamaçlarına tırmanmak için geliştirilen geniş çelik paletli ve dev hidrolik V-bıçaklı kurtarma aracı.',
  },
  aladaglar_scout: {
    id: 'aladaglar_scout',
    name: 'Aladağlar Scout',
    subtitle: '4x4 Hızlı Keşif ve Öncü Arazi Aracı',
    drivetrain: '4x4 Sabit Aks · Şnorkelli Derin Su Geçişi',
    massKg: 3850,
    torqueNm: 1450,
    maxSpeedKmh: 84,
    wheelRadius: 0.56,
    axlePositionsZ: [1.55, -1.55],
    trackWidth: 1.98,
    isTracked: false,
    hasSnorkel: true,
    hasPlow: false,
    hasCrane: false,
    cargoCapacityLabel: 'Öncü Keşif & Dar Geçit Operasyonu',
    description:
      'Sarp kaya geçitlerinden geçerek rota keşfi yapan, yüksek şnorkelli motoruyla azgın kanyon sularını aşabilen yüksek torklu çevik keşif aracı.',
  },
};

export const DEFAULT_UPGRADES: VehicleUpgrades = {
  suspension: 'heavy_lifted',
  tires: 'deep_mud_snow',
  fuelTank: 'armored_600',
  winch: 'dual_hydraulic_30t',
  lighting: 'roof_led_array',
};

export interface UpgradeOption<T extends string> {
  value: T;
  label: string;
  detail: string;
}

export const UPGRADE_CATALOG = {
  suspension: [
    {
      value: 'standard',
      label: 'Standart Çelik Yaylar',
      detail: 'Düşük ağırlık merkezi, sert kaya tepkisi',
    },
    {
      value: 'heavy_lifted',
      label: 'Ağır Hizmet Yükseltilmiş Yaylar',
      detail: '+18 cm şasi açıklığı, derin kar/çamur emilimi',
    },
  ] as UpgradeOption<VehicleUpgrades['suspension']>[],
  tires: [
    {
      value: 'all_terrain',
      label: 'Standart Arazi Dişli',
      detail: 'Kaya ve stabilize yolda dengeli tutuş',
    },
    {
      value: 'deep_mud_snow',
      label: 'Derin Çamur & Kar Dişli',
      detail: 'Derin balçık ve toz karda yüksek pençe çekişi',
    },
    {
      value: 'chained_ice',
      label: 'Çelik Zincirli Buz Lastiği',
      detail: 'Buzul rampalar ve kaygan şelale kayasında maksimum tutuş',
    },
  ] as UpgradeOption<VehicleUpgrades['tires']>[],
  fuelTank: [
    {
      value: 'standard_320',
      label: 'Standart 320L Tank',
      detail: 'Hafif şasi dengesi',
    },
    {
      value: 'armored_600',
      label: 'Çift Zırhlı 600L Ek Tank',
      detail: 'Uzun zirve konvoyları için yedek dizel kapasitesi',
    },
  ] as UpgradeOption<VehicleUpgrades['fuelTank']>[],
  winch: [
    {
      value: 'winch_20t',
      label: '20 Ton Standart Tambur',
      detail: 'Tek hatlı standart kurtarma vinci',
    },
    {
      value: 'dual_hydraulic_30t',
      label: '30 Ton Çift Hidrolik Vinç',
      detail: 'Ön/arka ağır çekiş gücü ve yüksek halat dayanımı',
    },
  ] as UpgradeOption<VehicleUpgrades['winch']>[],
  lighting: [
    {
      value: 'standard_halogen',
      label: 'Standart Halojen Farlar',
      detail: 'Kısa/uzun hüzme tampon farları',
    },
    {
      value: 'roof_led_array',
      label: 'Tavan & Tampon LED Projektörler',
      detail: 'Gece fırtınasında geniş açılı yüksek lümen aydınlatma',
    },
  ] as UpgradeOption<VehicleUpgrades['lighting']>[],
};
