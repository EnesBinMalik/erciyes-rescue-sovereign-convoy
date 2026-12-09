import * as THREE from 'three';
import { FLEET_SPECS } from '../data/fleet';
import { RegionId, VehicleId, VehicleSpec, VehicleUpgrades } from '../types/game';
import {
  createAnalogGaugeFace,
  createRescueLiveryTexture,
  createTireTreadTexture,
  TopographicTabletRenderer,
  WindshieldSplatterCanvas,
} from './textures';

export interface WheelAssembly {
  steerPivot: THREE.Group;
  spinPivot: THREE.Group;
  wheelMesh: THREE.Mesh;
  chainGroup: THREE.Group;
  springMesh: THREE.Mesh;
  localX: number;
  localZ: number;
  baseY: number;
  isFrontSteer: boolean;
}

export class RescueVehicleRig {
  public readonly group = new THREE.Group();
  public readonly chassisGroup = new THREE.Group();
  public readonly spec: VehicleSpec;
  public readonly wheels: WheelAssembly[] = [];

  // Cockpit diegetic instruments & wipers
  public readonly cockpitCameraAnchor = new THREE.Object3D();
  public readonly mirrorCamLeft = new THREE.PerspectiveCamera(42, 0.75, 0.4, 80);
  public readonly mirrorCamRight = new THREE.PerspectiveCamera(42, 0.75, 0.4, 80);
  public mirrorLeftScreen: THREE.Mesh | null = null;
  public mirrorRightScreen: THREE.Mesh | null = null;

  private steeringWheelPivot = new THREE.Group();
  private rpmNeedle = new THREE.Group();
  private speedNeedle = new THREE.Group();
  private fuelNeedle = new THREE.Group();
  private tempNeedle = new THREE.Group();

  private ledDiffLock!: THREE.Mesh;
  private ledLowRange!: THREE.Mesh;
  private ledLowPsi!: THREE.Mesh;
  private ledWinch!: THREE.Mesh;

  private wiperLeft = new THREE.Group();
  private wiperRight = new THREE.Group();
  public readonly splatterCanvas: WindshieldSplatterCanvas;
  public readonly tabletRenderer: TopographicTabletRenderer;

  // Lighting
  public readonly headlightLeft: THREE.SpotLight;
  public readonly headlightRight: THREE.SpotLight;
  public readonly roofLedLight: THREE.SpotLight;
  private headlightTargetL = new THREE.Object3D();
  private headlightTargetR = new THREE.Object3D();
  private roofTarget = new THREE.Object3D();
  private headlightBulbs: THREE.Mesh[] = [];

  // Upgrade & feature groups
  private auxFuelTanks = new THREE.Group();
  private roofLedBar = new THREE.Group();
  private heavyWinchDrum = new THREE.Group();
  private plowBladeGroup = new THREE.Group();
  private cargoGroup = new THREE.Group();

  private cabDoorPivot = new THREE.Group();
  private exhaustAnchor = new THREE.Object3D();
  private winchAnchorFront = new THREE.Object3D();

  private treadMats: THREE.MeshStandardMaterial[] = [];
  private treadTextures: Record<'all_terrain' | 'deep_mud_snow' | 'chained_ice', THREE.CanvasTexture>;
  private maxAnisotropy: number;

  constructor(
    vehicleId: VehicleId,
    upgrades: VehicleUpgrades,
    regionId: RegionId,
    maxAnisotropy: number,
  ) {
    this.spec = FLEET_SPECS[vehicleId];
    this.maxAnisotropy = maxAnisotropy;

    this.splatterCanvas = new WindshieldSplatterCanvas(maxAnisotropy);
    this.tabletRenderer = new TopographicTabletRenderer(maxAnisotropy);

    this.treadTextures = {
      all_terrain: createTireTreadTexture('all_terrain', maxAnisotropy),
      deep_mud_snow: createTireTreadTexture('deep_mud_snow', maxAnisotropy),
      chained_ice: createTireTreadTexture('chained_ice', maxAnisotropy),
    };

    this.group.add(this.chassisGroup);

    // Headlights setup
    this.headlightLeft = new THREE.SpotLight(0xfffbeb, 48, 72, Math.PI / 5.2, 0.45, 1.35);
    this.headlightRight = new THREE.SpotLight(0xfffbeb, 48, 72, Math.PI / 5.2, 0.45, 1.35);
    this.roofLedLight = new THREE.SpotLight(0xe0f2fe, 65, 92, Math.PI / 4, 0.55, 1.25);

    this.buildVehicleBody(vehicleId);
    this.buildCockpitInterior(vehicleId);
    this.buildWheelsOrTracks(vehicleId);
    this.buildCargoForRegion(regionId);
    this.applyUpgrades(upgrades);
  }

  private buildVehicleBody(id: VehicleId): void {
    const liveryTex = createRescueLiveryTexture(this.spec.name, this.maxAnisotropy);
    const bodyPaintMat = new THREE.MeshPhysicalMaterial({
      map: liveryTex,
      roughness: 0.36,
      metalness: 0.28,
      clearcoat: 0.55,
      clearcoatRoughness: 0.25,
    });
    const orangeSolidMat = new THREE.MeshPhysicalMaterial({
      color: 0xc84b14,
      roughness: 0.38,
      metalness: 0.22,
      clearcoat: 0.5,
    });
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x1e242b,
      roughness: 0.48,
      metalness: 0.78,
    });
    const brushedMetalMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.28,
      metalness: 0.9,
    });
    const rubberMat = new THREE.MeshStandardMaterial({
      color: 0x141619,
      roughness: 0.9,
      metalness: 0.05,
    });

    const isScout = id === 'aladaglar_scout';
    const isSnoCat = id === 'erciyes_snocat';
    const chassisLen = isScout ? 4.6 : isSnoCat ? 5.6 : 7.4;
    const chassisW = isScout ? 1.72 : 2.18;
    const chassisY = isScout ? 0.88 : 1.15;

    // 1. Ladder frame rails
    for (const sx of [-chassisW * 0.34, chassisW * 0.34]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.26, chassisLen), steelMat);
      rail.position.set(sx, chassisY, 0);
      rail.castShadow = true;
      this.chassisGroup.add(rail);
    }

    // 2. Heavy armored front & rear bumpers + recovery hooks
    const frontZ = -chassisLen * 0.5;
    const rearZ = chassisLen * 0.5;

    const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(chassisW + 0.14, 0.36, 0.42), steelMat);
    frontBumper.position.set(0, chassisY + 0.04, frontZ - 0.14);
    frontBumper.castShadow = true;
    this.chassisGroup.add(frontBumper);

    const bullbar = new THREE.Mesh(new THREE.TorusGeometry(chassisW * 0.34, 0.045, 8, 20, Math.PI), brushedMetalMat);
    bullbar.position.set(0, chassisY + 0.25, frontZ - 0.3);
    this.chassisGroup.add(bullbar);

    const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(chassisW + 0.1, 0.32, 0.34), steelMat);
    rearBumper.position.set(0, chassisY, rearZ + 0.1);
    this.chassisGroup.add(rearBumper);

    // Front winch drum & anchor
    this.heavyWinchDrum.position.set(0, chassisY + 0.18, frontZ - 0.22);
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.55, 16), brushedMetalMat);
    drum.rotation.z = Math.PI / 2;
    const drumMount = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.24, 0.28), orangeSolidMat);
    drumMount.position.y = -0.1;
    this.heavyWinchDrum.add(drum, drumMount);
    this.chassisGroup.add(this.heavyWinchDrum);

    this.winchAnchorFront.position.set(0, chassisY + 0.18, frontZ - 0.42);
    this.chassisGroup.add(this.winchAnchorFront);

    // 3. Cab shell (leaving open front windshield & driver side door frame for cockpit immersion)
    const cabZ = isScout ? -0.35 : isSnoCat ? -0.9 : -1.95;
    const cabW = chassisW;
    const cabH = isScout ? 1.28 : 1.52;
    const cabL = isScout ? 2.15 : 2.25;
    const cabBaseY = chassisY + 0.22;

    // Hood / Nose
    const hoodLen = isScout ? 1.35 : 1.05;
    const hood = new THREE.Mesh(new THREE.BoxGeometry(cabW - 0.08, 0.68, hoodLen), bodyPaintMat);
    hood.position.set(0, cabBaseY + 0.36, cabZ - cabL * 0.5 - hoodLen * 0.45);
    hood.castShadow = true;
    hood.receiveShadow = true;
    this.chassisGroup.add(hood);

    // Radiator Grille
    const grille = new THREE.Mesh(new THREE.BoxGeometry(cabW * 0.72, 0.48, 0.08), steelMat);
    grille.position.set(0, cabBaseY + 0.36, cabZ - cabL * 0.5 - hoodLen * 0.94);
    this.chassisGroup.add(grille);

    // Cab floor & rear bulkhead
    const cabFloor = new THREE.Mesh(new THREE.BoxGeometry(cabW, 0.14, cabL), steelMat);
    cabFloor.position.set(0, cabBaseY, cabZ);
    this.chassisGroup.add(cabFloor);

    const cabBack = new THREE.Mesh(new THREE.BoxGeometry(cabW, cabH, 0.14), orangeSolidMat);
    cabBack.position.set(0, cabBaseY + cabH * 0.5, cabZ + cabL * 0.5);
    cabBack.castShadow = true;
    this.chassisGroup.add(cabBack);

    // Cab roof
    const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(cabW, 0.14, cabL), orangeSolidMat);
    cabRoof.position.set(0, cabBaseY + cabH, cabZ);
    cabRoof.castShadow = true;
    this.chassisGroup.add(cabRoof);

    // A-pillars & B-pillars
    for (const sx of [-cabW * 0.47, cabW * 0.47]) {
      const aPillar = new THREE.Mesh(new THREE.BoxGeometry(0.11, cabH, 0.12), steelMat);
      aPillar.position.set(sx, cabBaseY + cabH * 0.5, cabZ - cabL * 0.46);
      const bPillar = new THREE.Mesh(new THREE.BoxGeometry(0.12, cabH, 0.16), orangeSolidMat);
      bPillar.position.set(sx, cabBaseY + cabH * 0.5, cabZ + cabL * 0.44);
      this.chassisGroup.add(aPillar, bPillar);
    }

    // Passenger door (right side) & articulated driver door (left side)
    const rightDoor = new THREE.Mesh(new THREE.BoxGeometry(0.1, cabH * 0.52, cabL * 0.85), bodyPaintMat);
    rightDoor.position.set(cabW * 0.48, cabBaseY + cabH * 0.28, cabZ);
    this.chassisGroup.add(rightDoor);

    this.cabDoorPivot.position.set(-cabW * 0.48, cabBaseY + cabH * 0.28, cabZ - cabL * 0.42);
    const leftDoor = new THREE.Mesh(new THREE.BoxGeometry(0.1, cabH * 0.52, cabL * 0.85), bodyPaintMat);
    leftDoor.position.set(0, 0, cabL * 0.42);
    this.cabDoorPivot.add(leftDoor);
    this.chassisGroup.add(this.cabDoorPivot);

    // Roof LED projector bar (toggled by upgrade)
    this.roofLedBar.position.set(0, cabBaseY + cabH + 0.14, cabZ - cabL * 0.35);
    const barHousing = new THREE.Mesh(new THREE.BoxGeometry(cabW * 0.86, 0.14, 0.18), steelMat);
    const barLensMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0xbae6fd,
      emissiveIntensity: 2.0,
    });
    const barLens = new THREE.Mesh(new THREE.BoxGeometry(cabW * 0.78, 0.08, 0.05), barLensMat);
    barLens.position.z = -0.09;
    this.headlightBulbs.push(barLens);
    this.roofLedBar.add(barHousing, barLens);
    this.chassisGroup.add(this.roofLedBar);

    // Front headlights
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xfffbeb,
      emissive: 0xfde68a,
      emissiveIntensity: 2.2,
    });
    const hlZ = cabZ - cabL * 0.5 - hoodLen * 0.94;
    for (const sx of [-cabW * 0.35, cabW * 0.35]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.18, 0.08), bulbMat);
      hl.position.set(sx, cabBaseY + 0.32, hlZ);
      this.headlightBulbs.push(hl);
      this.chassisGroup.add(hl);
    }

    this.headlightLeft.position.set(-cabW * 0.35, cabBaseY + 0.32, hlZ - 0.1);
    this.headlightRight.position.set(cabW * 0.35, cabBaseY + 0.32, hlZ - 0.1);
    this.headlightTargetL.position.set(-1.5, 0.1, hlZ - 26);
    this.headlightTargetR.position.set(1.5, 0.1, hlZ - 26);
    this.chassisGroup.add(this.headlightLeft, this.headlightRight, this.headlightTargetL, this.headlightTargetR);
    this.headlightLeft.target = this.headlightTargetL;
    this.headlightRight.target = this.headlightTargetR;

    this.roofLedLight.position.set(0, cabBaseY + cabH + 0.16, cabZ - cabL * 0.4);
    this.roofTarget.position.set(0, 0, cabZ - 32);
    this.chassisGroup.add(this.roofLedLight, this.roofTarget);
    this.roofLedLight.target = this.roofTarget;

    // 4. Exhaust stacks (diesel smoke source)
    for (const sx of [-cabW * 0.44, cabW * 0.44]) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 1.9, 10), brushedMetalMat);
      pipe.position.set(sx, cabBaseY + 1.05, cabZ + cabL * 0.55);
      pipe.castShadow = true;
      this.chassisGroup.add(pipe);
    }
    this.exhaustAnchor.position.set(-cabW * 0.44, cabBaseY + 2.02, cabZ + cabL * 0.55);
    this.chassisGroup.add(this.exhaustAnchor);

    // 5. Rear cargo bed / equipment bay
    const bedZ = isScout ? 1.35 : isSnoCat ? 1.15 : 1.1;
    const bedL = isScout ? 1.65 : isSnoCat ? 2.5 : 4.2;
    const bed = new THREE.Mesh(new THREE.BoxGeometry(cabW + 0.06, 0.24, bedL), steelMat);
    bed.position.set(0, chassisY + 0.22, bedZ);
    bed.castShadow = true;
    bed.receiveShadow = true;
    this.chassisGroup.add(bed);

    // Bed side rails
    for (const sx of [-(cabW * 0.5), cabW * 0.5]) {
      const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.52, bedL), bodyPaintMat);
      sideWall.position.set(sx, chassisY + 0.58, bedZ);
      sideWall.castShadow = true;
      this.chassisGroup.add(sideWall);
    }

    // 6. Auxiliary 600L Fuel Drums (workshop toggle)
    for (const sx of [-cabW * 0.48, cabW * 0.48]) {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.1, 14), brushedMetalMat);
      tank.rotation.x = Math.PI / 2;
      tank.position.set(sx, chassisY - 0.05, cabZ + 1.25);
      this.auxFuelTanks.add(tank);
    }
    this.chassisGroup.add(this.auxFuelTanks);

    // 7. Vehicle-specific engineering gear
    if (this.spec.hasCrane) {
      // Rear 30T Hydraulic Rescue Crane Boom on Anatolia-8x8 Titan
      const craneBase = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.9, 12), orangeSolidMat);
      craneBase.position.set(0, chassisY + 0.72, bedZ + bedL * 0.35);
      const boom = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 3.2), orangeSolidMat);
      boom.position.set(0, chassisY + 1.48, bedZ + 0.55);
      boom.rotation.x = -0.32;
      this.chassisGroup.add(craneBase, boom);
    }

    if (this.spec.hasSnorkel) {
      // Raised Snorkel Intake for Zamantı deep river crossings
      const snorkelTube = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 1.55, 10), rubberMat);
      snorkelTube.position.set(cabW * 0.52, cabBaseY + 0.85, cabZ - cabL * 0.36);
      const snorkelHead = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.18, 0.22), rubberMat);
      snorkelHead.position.set(cabW * 0.52, cabBaseY + 1.64, cabZ - cabL * 0.36);
      this.chassisGroup.add(snorkelTube, snorkelHead);
    }

    if (this.spec.hasPlow) {
      // Giant Hydraulic V-Plow Snow/Avalanche Blade on Erciyes Sno-Cat
      const armL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 1.1), steelMat);
      armL.position.set(-0.65, chassisY - 0.1, frontZ - 0.5);
      const armR = armL.clone();
      armR.position.x = 0.65;
      const bladeL = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.92, 0.14), orangeSolidMat);
      bladeL.position.set(-0.72, chassisY - 0.05, frontZ - 1.15);
      bladeL.rotation.y = 0.28;
      const bladeR = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.92, 0.14), orangeSolidMat);
      bladeR.position.set(0.72, chassisY - 0.05, frontZ - 1.15);
      bladeR.rotation.y = -0.28;
      this.plowBladeGroup.add(armL, armR, bladeL, bladeR);
      this.chassisGroup.add(this.plowBladeGroup);
    }
  }

  private buildCockpitInterior(id: VehicleId): void {
    const isScout = id === 'aladaglar_scout';
    const isSnoCat = id === 'erciyes_snocat';
    const chassisW = isScout ? 1.72 : 2.18;
    const chassisY = isScout ? 0.88 : 1.15;
    const cabZ = isScout ? -0.35 : isSnoCat ? -0.9 : -1.95;
    const cabL = isScout ? 2.15 : 2.25;
    const cabH = isScout ? 1.28 : 1.52;
    const cabBaseY = chassisY + 0.22;

    const dashZ = cabZ - cabL * 0.36;
    const dashY = cabBaseY + 0.64;

    // Driver seat camera position (left-hand drive)
    const driverX = -chassisW * 0.24;
    this.cockpitCameraAnchor.position.set(driverX, cabBaseY + cabH * 0.68, cabZ + 0.18);
    this.chassisGroup.add(this.cockpitCameraAnchor);

    // Dashboard console
    const dashMat = new THREE.MeshStandardMaterial({ color: 0x15191e, roughness: 0.85, metalness: 0.15 });
    const dash = new THREE.Mesh(new THREE.BoxGeometry(chassisW * 0.92, 0.36, 0.42), dashMat);
    dash.position.set(0, dashY - 0.08, dashZ);
    this.chassisGroup.add(dash);

    // Steering Column & Rotating Steering Wheel
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.32, 10), dashMat);
    col.rotation.x = Math.PI * 0.32;
    col.position.set(driverX, dashY + 0.04, dashZ + 0.22);
    this.chassisGroup.add(col);

    this.steeringWheelPivot.position.set(driverX, dashY + 0.14, dashZ + 0.34);
    this.steeringWheelPivot.rotation.x = -Math.PI * 0.18;
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(0.18, 0.022, 8, 24),
      new THREE.MeshStandardMaterial({ color: 0x1e2228, roughness: 0.7 }),
    );
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.03, 0.02), dashMat);
    const spokeV = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.17, 0.02), dashMat);
    spokeV.position.y = -0.085;
    this.steeringWheelPivot.add(rim, spoke, spokeV);
    this.chassisGroup.add(this.steeringWheelPivot);

    // 4 Diegetic Analog Gauges with Rotating Physical Needles
    const makeGauge = (
      xOffset: number,
      yOffset: number,
      size: number,
      title: string,
      unit: string,
      maxVal: number,
      step: number,
      redZone: number,
      needlePivot: THREE.Group,
    ) => {
      const faceTex = createAnalogGaugeFace(title, unit, maxVal, step, redZone, this.maxAnisotropy);
      const faceMat = new THREE.MeshStandardMaterial({
        map: faceTex,
        emissive: 0xffffff,
        emissiveMap: faceTex,
        emissiveIntensity: 0.65,
        roughness: 0.3,
      });
      const dial = new THREE.Mesh(new THREE.CircleGeometry(size, 24), faceMat);
      dial.position.set(driverX + xOffset, dashY + yOffset, dashZ + 0.215);
      this.chassisGroup.add(dial);

      needlePivot.position.set(driverX + xOffset, dashY + yOffset, dashZ + 0.222);
      const needleMesh = new THREE.Mesh(
        new THREE.BoxGeometry(size * 0.08, size * 0.72, 0.008),
        new THREE.MeshBasicMaterial({ color: 0xf97316 }),
      );
      needleMesh.position.y = size * 0.28;
      needlePivot.add(needleMesh);
      this.chassisGroup.add(needlePivot);
    };

    makeGauge(-0.14, 0.11, 0.068, 'DEVİR', 'x100 RPM', 30, 5, 25, this.rpmNeedle);
    makeGauge(0.02, 0.11, 0.068, 'HIZ', 'KM/H', 90, 15, 80, this.speedNeedle);
    makeGauge(0.16, 0.13, 0.046, 'YAKIT', 'L', 100, 25, 95, this.fuelNeedle);
    makeGauge(0.16, 0.03, 0.046, 'HARARET', '°C', 120, 30, 105, this.tempNeedle);

    // Physical Dashboard Indicator Lamps (Diff-Lock, Low Range, Tire PSI, Winch)
    const makeLed = (xOff: number) => {
      const mat = new THREE.MeshStandardMaterial({
        color: 0x1f2937,
        emissive: 0x000000,
        emissiveIntensity: 1.5,
      });
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.022, 0.01), mat);
      m.position.set(driverX + xOff, dashY + 0.015, dashZ + 0.216);
      this.chassisGroup.add(m);
      return m;
    };
    this.ledDiffLock = makeLed(-0.18);
    this.ledLowRange = makeLed(-0.12);
    this.ledLowPsi = makeLed(-0.06);
    this.ledWinch = makeLed(0.0);

    // Diegetic Handcrafted Topographic GPS Terrain Tablet mounted on center console
    const tabletFrame = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.24, 0.03), dashMat);
    tabletFrame.position.set(0.22, dashY + 0.16, dashZ + 0.18);
    tabletFrame.rotation.y = -0.28;
    tabletFrame.rotation.x = -0.15;
    this.chassisGroup.add(tabletFrame);

    const tabletScreenMat = new THREE.MeshStandardMaterial({
      map: this.tabletRenderer.texture,
      emissive: 0xffffff,
      emissiveMap: this.tabletRenderer.texture,
      emissiveIntensity: 0.85,
      roughness: 0.25,
    });
    const tabletScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.205), tabletScreenMat);
    tabletScreen.position.set(0, 0, 0.017);
    tabletFrame.add(tabletScreen);

    // Front Windshield Glass + Dynamic Snow/Mud Splatter Layer
    const wsHeight = cabH * 0.56;
    const wsY = cabBaseY + cabH * 0.7;
    const wsZ = cabZ - cabL * 0.47;

    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xdbeafe,
      transparent: true,
      opacity: 0.18,
      roughness: 0.08,
      metalness: 0.05,
      depthWrite: false,
    });
    const windshield = new THREE.Mesh(new THREE.PlaneGeometry(chassisW * 0.9, wsHeight), glassMat);
    windshield.position.set(0, wsY, wsZ);
    windshield.renderOrder = 4;
    this.chassisGroup.add(windshield);

    const splatterMat = new THREE.MeshBasicMaterial({
      map: this.splatterCanvas.texture,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const splatterPlane = new THREE.Mesh(new THREE.PlaneGeometry(chassisW * 0.88, wsHeight * 0.96), splatterMat);
    splatterPlane.position.set(0, wsY, wsZ - 0.01);
    splatterPlane.renderOrder = 5;
    this.chassisGroup.add(splatterPlane);

    // Animated Windshield Wipers
    const buildWiper = (xPos: number, target: THREE.Group) => {
      target.position.set(xPos, wsY - wsHeight * 0.45, wsZ - 0.025);
      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(0.025, wsHeight * 0.85, 0.02),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7 }),
      );
      blade.position.y = wsHeight * 0.42;
      target.add(blade);
      this.chassisGroup.add(target);
    };
    buildWiper(-chassisW * 0.22, this.wiperLeft);
    buildWiper(chassisW * 0.22, this.wiperRight);

    // Left & Right Side Mirrors (showing rear wheels/mud kickup)
    const mirrorHousingMat = new THREE.MeshStandardMaterial({ color: 0x11151a, roughness: 0.6 });
    const buildSideMirror = (side: -1 | 1) => {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.04), mirrorHousingMat);
      arm.position.set(side * (chassisW * 0.5 + 0.1), wsY - 0.08, wsZ + 0.08);
      const housing = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.3, 0.05), mirrorHousingMat);
      housing.position.set(side * (chassisW * 0.5 + 0.2), wsY - 0.05, wsZ + 0.1);
      housing.rotation.y = side * -0.32;

      const mirrorFaceMat = new THREE.MeshStandardMaterial({
        color: 0x94a3b8,
        roughness: 0.08,
        metalness: 0.92,
      });
      const face = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.26), mirrorFaceMat);
      face.position.set(0, 0, 0.028);
      housing.add(face);
      this.chassisGroup.add(arm, housing);
      return face;
    };

    this.mirrorLeftScreen = buildSideMirror(-1);
    this.mirrorRightScreen = buildSideMirror(1);

    // Position rear-facing mirror cameras along vehicle flanks
    this.mirrorCamLeft.position.set(-chassisW * 0.56, wsY, wsZ + 0.2);
    this.mirrorCamLeft.lookAt(-chassisW * 0.65, chassisY - 0.2, cabZ + 6.5);
    this.mirrorCamRight.position.set(chassisW * 0.56, wsY, wsZ + 0.2);
    this.mirrorCamRight.lookAt(chassisW * 0.65, chassisY - 0.2, cabZ + 6.5);
    this.chassisGroup.add(this.mirrorCamLeft, this.mirrorCamRight);
  }

  private buildWheelsOrTracks(id: VehicleId): void {
    const r = this.spec.wheelRadius;
    const width = this.spec.isTracked ? 0.62 : id === 'aladaglar_scout' ? 0.34 : 0.48;
    const hubMat = new THREE.MeshStandardMaterial({ color: 0xc84b14, roughness: 0.4, metalness: 0.5 });
    const springMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35, metalness: 0.7 });
    const chainMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.28, metalness: 0.9 });

    const treadMat = new THREE.MeshStandardMaterial({
      map: this.treadTextures.deep_mud_snow,
      color: 0x3f444a,
      roughness: 0.88,
      metalness: 0.08,
    });
    this.treadMats.push(treadMat);

    this.spec.axlePositionsZ.forEach((az, axleIdx) => {
      for (const side of [-1, 1]) {
        const steerPivot = new THREE.Group();
        const wx = side * (this.spec.trackWidth * 0.5);
        steerPivot.position.set(wx, r, az);

        const spinPivot = new THREE.Group();
        steerPivot.add(spinPivot);

        let wheelMesh: THREE.Mesh;
        if (this.spec.isTracked) {
          // Tracked road-wheel bogie unit
          const trackGeo = new THREE.CylinderGeometry(r, r, width, 16);
          trackGeo.rotateZ(Math.PI / 2);
          wheelMesh = new THREE.Mesh(trackGeo, treadMat);
          wheelMesh.castShadow = true;
          spinPivot.add(wheelMesh);

          const bogieGuard = new THREE.Mesh(new THREE.BoxGeometry(width + 0.06, r * 0.55, r * 2.1), hubMat);
          bogieGuard.position.y = r * 0.4;
          steerPivot.add(bogieGuard);
        } else {
          const tireGeo = new THREE.CylinderGeometry(r, r, width, 24);
          tireGeo.rotateZ(Math.PI / 2);
          wheelMesh = new THREE.Mesh(tireGeo, treadMat);
          wheelMesh.castShadow = true;
          spinPivot.add(wheelMesh);

          const rim = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.52, r * 0.52, width + 0.04, 14), hubMat);
          rim.rotation.z = Math.PI / 2;
          spinPivot.add(rim);
        }

        // Steel snow chains ring (toggled via tireChainsEquipped or chained_ice upgrade)
        const chainGroup = new THREE.Group();
        for (let c = 0; c < 8; c++) {
          const ang = (c / 8) * Math.PI * 2;
          const link = new THREE.Mesh(new THREE.BoxGeometry(width + 0.04, 0.045, 0.055), chainMat);
          link.position.set(0, Math.cos(ang) * (r + 0.01), Math.sin(ang) * (r + 0.01));
          link.rotation.x = -ang;
          chainGroup.add(link);
        }
        chainGroup.visible = false;
        spinPivot.add(chainGroup);

        // Suspension coil spring
        const springMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.55, 10), springMat);
        springMesh.position.set(wx - side * 0.26, r + 0.35, az);
        this.group.add(springMesh);

        this.group.add(steerPivot);
        this.wheels.push({
          steerPivot,
          spinPivot,
          wheelMesh,
          chainGroup,
          springMesh,
          localX: wx,
          localZ: az,
          baseY: r,
          isFrontSteer: id === 'titan_8x8' ? axleIdx < 2 : axleIdx === 0,
        });
      }
    });
  }

  private buildCargoForRegion(regionId: RegionId): void {
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.4, metalness: 0.8 });
    const yellowMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.45, metalness: 0.3 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c5836, roughness: 0.9 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45 });

    const bedY = (this.spec.id === 'aladaglar_scout' ? 0.88 : 1.15) + 0.36;
    const bedZ = this.spec.id === 'aladaglar_scout' ? 1.35 : 1.15;
    this.cargoGroup.position.set(0, bedY, bedZ);

    if (regionId === 'erciyes_zirve') {
      // Heavy Teleferik Generator
      const gen = new THREE.Mesh(new THREE.BoxGeometry(1.65, 1.25, 2.8), yellowMat);
      gen.position.y = 0.62;
      gen.castShadow = true;
      const radiator = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.9, 0.2), steelMat);
      radiator.position.set(0, 0.62, -1.42);
      this.cargoGroup.add(gen, radiator);
    } else if (regionId === 'zamanti_kanyonu') {
      // Bridge repair timber logs
      for (let i = -2; i <= 2; i++) {
        const log = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.17, 3.2, 10), woodMat);
        log.rotation.x = Math.PI / 2;
        log.position.set(i * 0.32, 0.2, 0);
        log.castShadow = true;
        this.cargoGroup.add(log);
      }
      for (let i = -1; i <= 1; i++) {
        const log2 = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.17, 3.2, 10), woodMat);
        log2.rotation.x = Math.PI / 2;
        log2.position.set(i * 0.34, 0.48, 0);
        this.cargoGroup.add(log2);
      }
    } else if (regionId === 'aladaglar_camur') {
      // Auxiliary station diesel tank
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 2.6, 18), whiteMat);
      drum.rotation.x = Math.PI / 2;
      drum.position.y = 0.72;
      drum.castShadow = true;
      this.cargoGroup.add(drum);
    } else if (regionId === 'kapuzbasi_selale') {
      // Medical rescue supply crate
      const crate = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.95, 1.5), whiteMat);
      crate.position.y = 0.48;
      crate.castShadow = true;
      const cross = new THREE.Mesh(
        new THREE.BoxGeometry(0.45, 0.15, 1.52),
        new THREE.MeshStandardMaterial({ color: 0xdc2626 }),
      );
      cross.position.y = 0.5;
      this.cargoGroup.add(crate, cross);
    } else {
      // Kızılgeçit 40-ton Hydroelectric Turbine Rotor
      const rotor = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 2.2, 20), steelMat);
      rotor.rotation.z = Math.PI / 2;
      rotor.position.y = 0.95;
      rotor.castShadow = true;
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 2.5, 14), yellowMat);
      hub.rotation.z = Math.PI / 2;
      hub.position.y = 0.95;
      this.cargoGroup.add(rotor, hub);
    }

    this.chassisGroup.add(this.cargoGroup);
  }

  public setCargoVisible(visible: boolean): void {
    this.cargoGroup.visible = visible;
  }

  public applyUpgrades(upgrades: VehicleUpgrades): void {
    // Suspension lift
    const lift = upgrades.suspension === 'heavy_lifted' ? 0.18 : 0.0;
    this.chassisGroup.position.y = lift;

    // Tire treads & chains
    const treadTex = this.treadTextures[upgrades.tires];
    this.treadMats.forEach((m) => {
      m.map = treadTex;
      m.needsUpdate = true;
    });

    // Auxiliary Fuel Tanks
    this.auxFuelTanks.visible = upgrades.fuelTank === 'armored_600';

    // Roof LED bar
    this.roofLedBar.visible = upgrades.lighting === 'roof_led_array';

    // Heavy Winch Drum scale
    this.heavyWinchDrum.scale.setScalar(upgrades.winch === 'dual_hydraulic_30t' ? 1.22 : 0.9);
  }

  public updateVisualState(params: {
    dt: number;
    steerAngle: number;
    wheelSpinDelta: number;
    rpmNorm: number;
    speedKmh: number;
    fuelRatio: number;
    tempRatio: number;
    diffLock: boolean;
    lowRange: boolean;
    lowTirePressure: boolean;
    tireChainsEquipped: boolean;
    headlightsOn: boolean;
    roofLedUpgrade: boolean;
    wipersOn: boolean;
    wiperPhase: number;
    winchActive: boolean;
    doorOpen: boolean;
    pitchRad: number;
    rollRad: number;
    chassisBounce: number;
    suspOffsets: number[];
  }): void {
    // Chassis pitch/roll suspension articulation
    this.chassisGroup.rotation.x = THREE.MathUtils.damp(this.chassisGroup.rotation.x, params.pitchRad, 10, params.dt);
    this.chassisGroup.rotation.z = THREE.MathUtils.damp(this.chassisGroup.rotation.z, params.rollRad, 10, params.dt);

    // Driver door swings open when Enes Öztürk disembarks
    this.cabDoorPivot.rotation.y = THREE.MathUtils.damp(
      this.cabDoorPivot.rotation.y,
      params.doorOpen ? -1.05 : 0,
      9,
      params.dt,
    );

    // Steering wheel & needles
    this.steeringWheelPivot.rotation.z = -params.steerAngle * 3.8;

    const gaugeRange = Math.PI * 1.45;
    const baseAng = Math.PI * 0.72;
    this.rpmNeedle.rotation.z = baseAng - params.rpmNorm * gaugeRange;
    this.speedNeedle.rotation.z = baseAng - Math.min(1, params.speedKmh / 90) * gaugeRange;
    this.fuelNeedle.rotation.z = baseAng - params.fuelRatio * gaugeRange;
    this.tempNeedle.rotation.z = baseAng - params.tempRatio * gaugeRange;

    // Dashboard indicator lamps
    const setLed = (mesh: THREE.Mesh, on: boolean, colorHex: number) => {
      const mat = mesh.material as THREE.MeshStandardMaterial;
      mat.emissive.setHex(on ? colorHex : 0x000000);
      mat.color.setHex(on ? colorHex : 0x1f2937);
    };
    setLed(this.ledDiffLock, params.diffLock, 0xf59e0b);
    setLed(this.ledLowRange, params.lowRange, 0xef4444);
    setLed(this.ledLowPsi, params.lowTirePressure, 0x38bdf8);
    setLed(this.ledWinch, params.winchActive, 0x22c55e);

    // Headlights & roof LEDs
    this.headlightLeft.intensity = params.headlightsOn ? 52 : 0;
    this.headlightRight.intensity = params.headlightsOn ? 52 : 0;
    this.roofLedLight.intensity = params.headlightsOn && params.roofLedUpgrade ? 74 : 0;
    this.headlightBulbs.forEach((b) => {
      (b.material as THREE.MeshStandardMaterial).emissiveIntensity = params.headlightsOn ? 2.4 : 0.05;
    });

    // Windshield wipers
    const wiperAngle = -0.65 + params.wiperPhase * 1.3;
    this.wiperLeft.rotation.z = wiperAngle;
    this.wiperRight.rotation.z = wiperAngle;

    // Wheels spin, steer, tire pressure squat, and steel chains
    const tireSquatY = params.lowTirePressure ? 0.87 : 1.0;
    const tireBulgeXZ = params.lowTirePressure ? 1.09 : 1.0;

    this.wheels.forEach((w, idx) => {
      if (w.isFrontSteer) {
        w.steerPivot.rotation.y = params.steerAngle;
      }
      w.spinPivot.rotation.x -= params.wheelSpinDelta;
      w.wheelMesh.scale.set(tireBulgeXZ, tireSquatY, tireBulgeXZ);
      w.chainGroup.visible = params.tireChainsEquipped;

      const suspOff = params.suspOffsets[idx] ?? 0;
      w.steerPivot.position.y = w.baseY + suspOff;
    });
  }

  public getExhaustWorldPos(out: THREE.Vector3): THREE.Vector3 {
    return this.exhaustAnchor.getWorldPosition(out);
  }

  public getWinchWorldPos(out: THREE.Vector3): THREE.Vector3 {
    return this.winchAnchorFront.getWorldPosition(out);
  }

  public dispose(): void {
    Object.values(this.treadTextures).forEach((t) => t.dispose());
    this.splatterCanvas.texture.dispose();
    this.tabletRenderer.texture.dispose();
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  }
}
