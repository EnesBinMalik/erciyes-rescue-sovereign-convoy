export type VehicleId = 'titan_8x8' | 'erciyes_snocat' | 'aladaglar_scout';

export type RegionId =
  | 'erciyes_zirve'
  | 'zamanti_kanyonu'
  | 'aladaglar_camur'
  | 'kapuzbasi_selale'
  | 'kizilgecit_baraji';

export type CameraMode = 'cockpit' | 'chase' | 'free';

export type GameMode = 'title' | 'playing' | 'workshop' | 'regions';

export type SurfaceType = 'snow' | 'mud' | 'rock' | 'water' | 'ice' | 'bridge' | 'asphalt';

export type SuspensionLevel = 'standard' | 'heavy_lifted';
export type TireLevel = 'all_terrain' | 'deep_mud_snow' | 'chained_ice';
export type FuelTankLevel = 'standard_320' | 'armored_600';
export type WinchLevel = 'winch_20t' | 'dual_hydraulic_30t';
export type LightingLevel = 'standard_halogen' | 'roof_led_array';

export interface VehicleUpgrades {
  suspension: SuspensionLevel;
  tires: TireLevel;
  fuelTank: FuelTankLevel;
  winch: WinchLevel;
  lighting: LightingLevel;
}

export interface VehicleSpec {
  id: VehicleId;
  name: string;
  subtitle: string;
  drivetrain: string;
  massKg: number;
  torqueNm: number;
  maxSpeedKmh: number;
  wheelRadius: number;
  axlePositionsZ: number[];
  trackWidth: number;
  isTracked: boolean;
  hasSnorkel: boolean;
  hasPlow: boolean;
  hasCrane: boolean;
  cargoCapacityLabel: string;
  description: string;
}

export interface AnchorPointData {
  id: string;
  kind: 'pine_tree' | 'boulder' | 'steel_pylon';
  x: number;
  z: number;
  label: string;
}

export interface MissionStage {
  id: string;
  title: string;
  instruction: string;
  targetX: number;
  targetZ: number;
  radius: number;
  actionType: 'drive_to' | 'winch_rescue' | 'repair_bridge' | 'deliver_cargo' | 'clear_avalanche';
  completed: boolean;
}

export interface RegionBridgeData {
  id: string;
  x: number;
  z: number;
  rotationY: number;
  length: number;
  width: number;
  kind: 'stone_arch' | 'wooden_timber';
  initiallyBroken: boolean;
}

export interface RegionDefinition {
  id: RegionId;
  index: number;
  name: string;
  altitudeLabel: string;
  weatherLabel: string;
  cargoLabel: string;
  briefing: string;
  skyColorHex: number;
  fogColorHex: number;
  fogDensity: number;
  ambientSkyHex: number;
  ambientGroundHex: number;
  keyLightHex: number;
  keyLightIntensity: number;
  keyLightPos: [number, number, number];
  snowIntensity: number;
  rainIntensity: number;
  windStrength: number;
  hasRiver: boolean;
  riverZCenter?: number;
  riverWidth?: number;
  riverFlowX?: number;
  hasWaterfall?: boolean;
  hasDam?: boolean;
  hasCableCar?: boolean;
  baseSurface: SurfaceType;
  startPos: [number, number];
  startHeading: number;
  roadWaypoints: [number, number, number][]; // [x, z, elevationOffset]
  mudZones: { x: number; z: number; radius: number }[];
  avalancheZones: { x: number; z: number; radius: number }[];
  bridges: RegionBridgeData[];
  anchors: AnchorPointData[];
  stages: Omit<MissionStage, 'completed'>[];
}

export interface CabSystemState {
  diffLock: boolean;
  lowRange: boolean;
  lowTirePressure: boolean;
  tireChainsEquipped: boolean;
  headlightsOn: boolean;
  wipersOn: boolean;
  winchActive: boolean;
  winchReelingIn: boolean;
  winchAttachedAnchorId: string | null;
  winchLength: number;
  winchTensionRatio: number;
  onFoot: boolean;
  cameraMode: CameraMode;
  audioMuted: boolean;
}

export interface ContextPrompt {
  key: string;
  text: string;
  actionId: string;
}

export interface MissionProgressSnapshot {
  regionId: RegionId;
  stageIndex: number;
  stages: MissionStage[];
  allCompleted: boolean;
  bridgeRepaired: boolean;
  avalancheCleared: boolean;
  strandedVehicleRescued: boolean;
  cargoLoaded: boolean;
  engineStalledInWater: boolean;
}
