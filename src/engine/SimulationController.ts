import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { SoundEngine } from '../audio/SoundEngine';
import { FLEET_SPECS } from '../data/fleet';
import { REGIONS } from '../data/regions';
import {
  CabSystemState,
  CameraMode,
  ContextPrompt,
  GameMode,
  MissionProgressSnapshot,
  MissionStage,
  RegionId,
  SurfaceType,
  VehicleId,
  VehicleUpgrades,
} from '../types/game';
import { EnesOzturkCharacter } from './character';
import { EnesTerrainEngine } from './terrain';
import { RescueVehicleRig } from './vehicles';

// Pre-allocated math helpers (Zero GC in render loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _q1 = new THREE.Quaternion();
const _targetCamPos = new THREE.Vector3();
const _targetLookAt = new THREE.Vector3();

export interface SimulationCallbacks {
  onMissionUpdate: (snapshot: MissionProgressSnapshot) => void;
  onContextPrompt: (prompt: ContextPrompt | null) => void;
  onCabStateChange: (cab: CabSystemState) => void;
  onContextLost: (lost: boolean) => void;
}

export class SimulationController {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private orbitControls: OrbitControls;
  private isSoftwareGl: boolean;
  private maxAnisotropy: number;

  private sound = new SoundEngine();
  private terrain!: EnesTerrainEngine;
  private vehicle!: RescueVehicleRig;
  private character = new EnesOzturkCharacter();

  private keyLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private rimLight!: THREE.DirectionalLight;

  // Mirror render targets (GPU only)
  private mirrorRTLeft: THREE.WebGLRenderTarget | null = null;
  private mirrorRTRight: THREE.WebGLRenderTarget | null = null;

  // Particle systems
  private weatherPoints!: THREE.Points;
  private weatherPositions!: Float32Array;
  private exhaustPoints!: THREE.Points;
  private exhaustPositions!: Float32Array;
  private exhaustAges!: Float32Array;

  // Winch cable visual
  private winchLine: THREE.Line;
  private winchLineGeo: THREE.BufferGeometry;

  // State
  private gameMode: GameMode = 'title';
  private regionId: RegionId = 'erciyes_zirve';
  private vehicleId: VehicleId = 'titan_8x8';
  private upgrades: VehicleUpgrades;

  private cabState: CabSystemState = {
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
  };

  private missionState!: MissionProgressSnapshot;
  private callbacks: SimulationCallbacks;

  // Physics state
  private vehPos = new THREE.Vector3();
  private vehHeading = Math.PI;
  private vehSpeed = 0; // m/s forward
  private vehLatSpeed = 0;
  private steerAngle = 0;
  private wheelSpinPhase = 0;
  private engineRpmNorm = 0.18;
  private fuelRatio = 0.92;
  private tempRatio = 0.38;
  private wiperPhase = 0;
  private wiperDir = 1;
  private currentSurface: SurfaceType = 'snow';
  private currentSlip = 0;
  private lastTabletUpdate = 0;

  // Character foot state
  private charPos = new THREE.Vector3();
  private charHeading = Math.PI;
  private charSpeed = 0;

  // Mouse look in cockpit
  private lookYaw = 0;
  private lookPitch = 0;
  private isPointerDown = false;

  // Input keys
  private keys: Record<string, boolean> = {};
  private frameId = 0;
  private disposed = false;
  private clock = new THREE.Clock();
  private elapsed = 0;
  private cameraTransitionTimer = 0;

  constructor(
    container: HTMLElement,
    initialUpgrades: VehicleUpgrades,
    callbacks: SimulationCallbacks,
  ) {
    this.container = container;
    this.upgrades = { ...initialUpgrades };
    this.callbacks = callbacks;

    // 1. Software WebGL detection from GPU renderer string
    this.isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    // 2. Renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    container.appendChild(this.renderer.domElement);

    this.maxAnisotropy = this.renderer.capabilities.getMaxAnisotropy();

    // Context loss safety
    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.callbacks.onContextLost(true);
    });
    this.renderer.domElement.addEventListener('webglcontextrestored', () => {
      this.callbacks.onContextLost(false);
    });

    // 3. Scene & Studio Environment Map
    this.scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // 4. Camera & OrbitControls
    this.camera = new THREE.PerspectiveCamera(
      62,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.12,
      360,
    );
    this.orbitControls = new OrbitControls(this.camera, this.renderer.domElement);
    this.orbitControls.enableDamping = !this.isSoftwareGl;
    this.orbitControls.dampingFactor = 0.06;
    this.orbitControls.maxPolarAngle = Math.PI * 0.48;
    this.orbitControls.minDistance = 4.5;
    this.orbitControls.maxDistance = 36;
    this.orbitControls.enabled = false;

    // 5. Three-Point Lighting Rig
    this.hemiLight = new THREE.HemisphereLight(0x6282a8, 0x1a202c, 0.72);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xdbeafe, 1.45);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 5;
    this.keyLight.shadow.camera.far = 220;
    const d = 85;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0xfdba74, 0.48);
    this.rimLight.position.set(-40, 35, 65);
    this.scene.add(this.rimLight);

    // 6. Side Mirror Render Targets (GPU only)
    if (!this.isSoftwareGl) {
      this.mirrorRTLeft = new THREE.WebGLRenderTarget(160, 220);
      this.mirrorRTRight = new THREE.WebGLRenderTarget(160, 220);
    }

    // 7. Winch Steel Cable Line
    this.winchLineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(),
      new THREE.Vector3(),
    ]);
    this.winchLine = new THREE.Line(
      this.winchLineGeo,
      new THREE.LineBasicMaterial({ color: 0xfbbf24 }),
    );
    this.winchLine.visible = false;
    this.winchLine.frustumCulled = false;
    this.scene.add(this.winchLine);

    // 8. Particle Systems
    this.initParticles();

    // 9. Character
    this.character.group.visible = false;
    this.scene.add(this.character.group);

    // 10. Load Initial Region & Vehicle
    this.loadRegionAndVehicle(this.regionId, this.vehicleId, true);

    // Set initial title camera right inside the Erciyes garage bay looking out at the idling 8x8 truck
    this.placeTitleCameraInstant();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.startLoop();
  }

  private initParticles(): void {
    // Weather Snow/Rain particles (850 particles)
    const count = 850;
    this.weatherPositions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      this.weatherPositions[i * 3] = (Math.random() - 0.5) * 65;
      this.weatherPositions[i * 3 + 1] = Math.random() * 24;
      this.weatherPositions[i * 3 + 2] = (Math.random() - 0.5) * 65;
    }
    const wGeo = new THREE.BufferGeometry();
    wGeo.setAttribute('position', new THREE.BufferAttribute(this.weatherPositions, 3));
    const wMat = new THREE.PointsMaterial({
      color: 0xe2e8f0,
      size: 0.16,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    this.weatherPoints = new THREE.Points(wGeo, wMat);
    this.weatherPoints.frustumCulled = false;
    this.scene.add(this.weatherPoints);

    // Exhaust cold diesel smoke plume (60 particles)
    const exCount = 60;
    this.exhaustPositions = new Float32Array(exCount * 3);
    this.exhaustAges = new Float32Array(exCount);
    for (let i = 0; i < exCount; i++) {
      this.exhaustAges[i] = i / exCount;
      this.exhaustPositions[i * 3 + 1] = -999;
    }
    const exGeo = new THREE.BufferGeometry();
    exGeo.setAttribute('position', new THREE.BufferAttribute(this.exhaustPositions, 3));
    const exMat = new THREE.PointsMaterial({
      color: 0xcbd5e1,
      size: 0.42,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    this.exhaustPoints = new THREE.Points(exGeo, exMat);
    this.exhaustPoints.frustumCulled = false;
    this.scene.add(this.exhaustPoints);
  }

  public loadRegionAndVehicle(regionId: RegionId, vehicleId: VehicleId, resetToStart = true): void {
    this.regionId = regionId;
    this.vehicleId = vehicleId;
    const region = REGIONS[regionId];

    // Update sky, fog & 3-point lighting for region
    this.scene.background = new THREE.Color(region.skyColorHex);
    this.scene.fog = new THREE.FogExp2(region.fogColorHex, region.fogDensity);
    this.hemiLight.color.setHex(region.ambientSkyHex);
    this.hemiLight.groundColor.setHex(region.ambientGroundHex);
    this.keyLight.color.setHex(region.keyLightHex);
    this.keyLight.intensity = region.keyLightIntensity;
    this.keyLight.position.set(...region.keyLightPos);

    // Weather appearance
    const wMat = this.weatherPoints.material as THREE.PointsMaterial;
    if (region.rainIntensity > region.snowIntensity) {
      wMat.color.setHex(0x94a3b8);
      wMat.size = 0.11;
      wMat.opacity = 0.55;
    } else {
      wMat.color.setHex(0xe2e8f0);
      wMat.size = 0.18;
      wMat.opacity = 0.8;
    }

    // Rebuild terrain if needed or on region load
    if (this.terrain) {
      this.scene.remove(this.terrain.group);
      this.terrain.dispose();
    }
    this.terrain = new EnesTerrainEngine(region, this.maxAnisotropy);
    this.scene.add(this.terrain.group);

    // Rebuild vehicle rig
    if (this.vehicle) {
      this.scene.remove(this.vehicle.group);
      this.vehicle.dispose();
    }
    this.vehicle = new RescueVehicleRig(vehicleId, this.upgrades, regionId, this.maxAnisotropy);
    this.scene.add(this.vehicle.group);

    // Attach GPU mirror render textures
    if (this.mirrorRTLeft && this.vehicle.mirrorLeftScreen) {
      const mMat = this.vehicle.mirrorLeftScreen.material as THREE.MeshStandardMaterial;
      mMat.map = this.mirrorRTLeft.texture;
      mMat.emissiveMap = this.mirrorRTLeft.texture;
      mMat.emissive.setHex(0xffffff);
      mMat.emissiveIntensity = 0.55;
      mMat.needsUpdate = true;
    }
    if (this.mirrorRTRight && this.vehicle.mirrorRightScreen) {
      const mMat = this.vehicle.mirrorRightScreen.material as THREE.MeshStandardMaterial;
      mMat.map = this.mirrorRTRight.texture;
      mMat.emissiveMap = this.mirrorRTRight.texture;
      mMat.emissive.setHex(0xffffff);
      mMat.emissiveIntensity = 0.55;
      mMat.needsUpdate = true;
    }

    if (resetToStart) {
      this.vehPos.set(region.startPos[0], 0, region.startPos[1]);
      this.vehHeading = region.startHeading;
      this.vehSpeed = 0;
      this.vehLatSpeed = 0;
      this.steerAngle = 0;
      this.cabState.onFoot = false;
      this.cabState.winchActive = false;
      this.cabState.winchAttachedAnchorId = null;
      this.character.group.visible = false;

      const stages: MissionStage[] = region.stages.map((s) => ({ ...s, completed: false }));
      this.missionState = {
        regionId,
        stageIndex: 0,
        stages,
        allCompleted: false,
        bridgeRepaired: false,
        avalancheCleared: false,
        strandedVehicleRescued: false,
        cargoLoaded: true,
        engineStalledInWater: false,
      };
      this.terrain.setObjectiveTarget(stages[0].targetX, stages[0].targetZ);
      this.callbacks.onMissionUpdate({ ...this.missionState });
    }

    const groundInfo = this.terrain.getSurfaceInfoAt(this.vehPos.x, this.vehPos.z);
    this.vehPos.y = groundInfo.height;
    this.vehicle.group.position.copy(this.vehPos);
    this.vehicle.group.rotation.set(0, this.vehHeading, 0);

    this.cabState.tireChainsEquipped = this.upgrades.tires === 'chained_ice';
    this.callbacks.onCabStateChange({ ...this.cabState });
  }

  public startOperation(): void {
    this.sound.init();
    this.sound.playMechanicalClick(true);
    this.gameMode = 'playing';
    this.cabState.cameraMode = 'cockpit';
    this.cabState.onFoot = false;
    this.orbitControls.enabled = false;
    this.cameraTransitionTimer = 1.6;
    this.callbacks.onCabStateChange({ ...this.cabState });
  }

  public setGameMode(mode: GameMode): void {
    this.gameMode = mode;
    if (mode === 'workshop') {
      this.orbitControls.enabled = true;
      const target = this.vehPos.clone().add(new THREE.Vector3(0, 1.4, 0));
      this.orbitControls.target.copy(target);
      this.camera.position.copy(this.vehPos).add(new THREE.Vector3(6.5, 3.2, -6.5));
      this.orbitControls.update();
    } else if (mode === 'playing') {
      this.orbitControls.enabled = this.cabState.cameraMode === 'free';
      this.cameraTransitionTimer = 0.8;
    }
  }

  public setVehicle(vehicleId: VehicleId): void {
    if (this.vehicleId === vehicleId) return;
    this.sound.playMechanicalClick(true);
    this.loadRegionAndVehicle(this.regionId, vehicleId, false);
    if (this.gameMode === 'workshop') {
      this.orbitControls.target.copy(this.vehPos).add(new THREE.Vector3(0, 1.4, 0));
    }
  }

  public setUpgrades(upgrades: VehicleUpgrades): void {
    this.upgrades = { ...upgrades };
    this.sound.playMechanicalClick(false);
    this.vehicle.applyUpgrades(this.upgrades);
    if (this.upgrades.tires === 'chained_ice') {
      this.cabState.tireChainsEquipped = true;
      this.callbacks.onCabStateChange({ ...this.cabState });
    }
  }

  public selectRegion(regionId: RegionId): void {
    this.sound.playMechanicalClick(true);
    this.loadRegionAndVehicle(regionId, this.vehicleId, true);
    this.gameMode = 'playing';
    this.orbitControls.enabled = this.cabState.cameraMode === 'free';
  }

  public toggleCabFlag(flag: keyof Pick<CabSystemState, 'diffLock' | 'lowRange' | 'lowTirePressure' | 'tireChainsEquipped' | 'headlightsOn' | 'wipersOn' | 'audioMuted'>): void {
    this.sound.init();
    this.sound.playMechanicalClick(flag === 'diffLock' || flag === 'lowRange');
    this.cabState[flag] = !this.cabState[flag];
    if (flag === 'audioMuted') {
      this.sound.setMuted(this.cabState.audioMuted);
    }
    this.callbacks.onCabStateChange({ ...this.cabState });
  }

  public setCameraMode(mode: CameraMode): void {
    this.cabState.cameraMode = mode;
    this.orbitControls.enabled = mode === 'free' && this.gameMode === 'playing';
    if (mode === 'free') {
      this.orbitControls.target.copy(this.vehPos).add(new THREE.Vector3(0, 1.4, 0));
      this.camera.position.copy(this.vehPos).add(new THREE.Vector3(7, 4.2, 7));
    }
    this.cameraTransitionTimer = 0.7;
    this.callbacks.onCabStateChange({ ...this.cabState });
  }

  public toggleDisembark(): void {
    if (this.gameMode !== 'playing') return;
    this.sound.init();
    this.sound.playMechanicalClick(true);

    if (!this.cabState.onFoot) {
      // Step out to left side of cab
      this.cabState.onFoot = true;
      const sideOffset = _v1.set(-2.2, 0, -1.2).applyAxisAngle(_v2.set(0, 1, 0), this.vehHeading);
      this.charPos.copy(this.vehPos).add(sideOffset);
      this.charPos.y = this.terrain.getSurfaceInfoAt(this.charPos.x, this.charPos.z).height;
      this.charHeading = this.vehHeading;
      this.character.group.position.copy(this.charPos);
      this.character.group.rotation.y = this.charHeading;
      this.character.group.visible = true;
      if (this.cabState.cameraMode === 'cockpit') {
        this.cabState.cameraMode = 'chase';
      }
    } else {
      // Board cab only if near vehicle
      const dist = this.charPos.distanceTo(this.vehPos);
      if (dist < 6.2) {
        this.cabState.onFoot = false;
        this.character.group.visible = false;
      }
    }
    this.callbacks.onCabStateChange({ ...this.cabState });
  }

  public triggerContextAction(): void {
    if (this.gameMode !== 'playing') return;
    this.sound.init();
    const activeStage = this.missionState.stages[this.missionState.stageIndex];
    const actorPos = this.cabState.onFoot ? this.charPos : this.vehPos;

    // 1. Check Wooden Bridge Repair in Zamantı Canyon
    if (
      activeStage &&
      activeStage.actionType === 'repair_bridge' &&
      Math.hypot(actorPos.x - activeStage.targetX, actorPos.z - activeStage.targetZ) < 16
    ) {
      if (this.terrain.repairWoodenBridge()) {
        this.sound.playMechanicalClick(true);
        this.missionState.bridgeRepaired = true;
        this.completeCurrentStage();
        return;
      }
    }

    // 2. Check Stranded Vehicle Winch Rescue
    if (activeStage && activeStage.actionType === 'winch_rescue') {
      const stranded = this.terrain.getStrandedVehiclePos();
      if (actorPos.distanceTo(stranded) < 12) {
        this.sound.playMechanicalClick(true);
        if (this.cabState.winchAttachedAnchorId === '__stranded__') {
          this.cabState.winchAttachedAnchorId = null;
          this.cabState.winchActive = false;
        } else {
          this.cabState.winchAttachedAnchorId = '__stranded__';
          this.cabState.winchActive = true;
          this.cabState.winchLength = Math.max(4, this.vehPos.distanceTo(stranded));
        }
        this.callbacks.onCabStateChange({ ...this.cabState });
        return;
      }
    }

    // 3. Check Anchor Point Winch Hook / Unhook
    const nearAnchor = this.terrain.getNearestAnchor(actorPos.x, actorPos.z, 9.5);
    if (nearAnchor) {
      this.sound.playMechanicalClick(true);
      if (this.cabState.winchAttachedAnchorId === nearAnchor.id) {
        this.cabState.winchAttachedAnchorId = null;
        this.cabState.winchActive = false;
      } else {
        const anchorPos = this.terrain.getAnchorWorldPos(nearAnchor.id);
        this.cabState.winchAttachedAnchorId = nearAnchor.id;
        this.cabState.winchActive = true;
        this.cabState.winchLength = anchorPos ? Math.max(4, this.vehPos.distanceTo(anchorPos)) : 12;
      }
      this.callbacks.onCabStateChange({ ...this.cabState });
      return;
    }

    // 4. Detach winch if active
    if (this.cabState.winchActive) {
      this.sound.playMechanicalClick(false);
      this.cabState.winchActive = false;
      this.cabState.winchAttachedAnchorId = null;
      this.callbacks.onCabStateChange({ ...this.cabState });
    }
  }

  public recoverToRoad(): void {
    // Emergency recovery if water stalled or off cliff
    const region = REGIONS[this.regionId];
    let nearest = region.roadWaypoints[0];
    let minD = Infinity;
    for (const wp of region.roadWaypoints) {
      const d = Math.hypot(wp[0] - this.vehPos.x, wp[1] - this.vehPos.z);
      if (d < minD) {
        minD = d;
        nearest = wp;
      }
    }
    this.vehPos.set(nearest[0], nearest[2] + 0.3, nearest[1]);
    this.vehSpeed = 0;
    this.vehLatSpeed = 0;
    this.missionState.engineStalledInWater = false;
    this.sound.playMechanicalClick(true);
    this.callbacks.onMissionUpdate({ ...this.missionState });
  }

  private placeTitleCameraInstant(): void {
    // Inside Erciyes Rescue Garage looking out at the idling 8x8 truck in the blizzard
    this.camera.position.set(
      this.vehPos.x + 3.6,
      this.vehPos.y + 2.35,
      this.vehPos.z + 8.8,
    );
    this.camera.lookAt(this.vehPos.x - 0.5, this.vehPos.y + 1.5, this.vehPos.z - 2.0);
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointermove', this.handlePointerMove);
  }

  private handleResize = (): void => {
    const w = this.container.clientWidth;
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    this.keys[e.code] = true;
    if (this.gameMode !== 'playing') return;

    if (e.code === 'KeyF') this.toggleDisembark();
    else if (e.code === 'KeyE') this.triggerContextAction();
    else if (e.code === 'KeyX') this.toggleCabFlag('diffLock');
    else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.toggleCabFlag('lowRange');
    else if (e.code === 'KeyP') this.toggleCabFlag('lowTirePressure');
    else if (e.code === 'KeyT') this.toggleCabFlag('tireChainsEquipped');
    else if (e.code === 'KeyL') this.toggleCabFlag('headlightsOn');
    else if (e.code === 'KeyR') this.toggleCabFlag('wipersOn');
    else if (e.code === 'KeyC') {
      const order: CameraMode[] = ['cockpit', 'chase', 'free'];
      const next = order[(order.indexOf(this.cabState.cameraMode) + 1) % order.length];
      this.setCameraMode(next);
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys[e.code] = false;
  };

  private handlePointerDown = (): void => {
    this.isPointerDown = true;
  };

  private handlePointerUp = (): void => {
    this.isPointerDown = false;
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.gameMode === 'playing' && this.cabState.cameraMode === 'cockpit' && this.isPointerDown) {
      this.lookYaw = THREE.MathUtils.clamp(this.lookYaw - e.movementX * 0.0035, -1.1, 1.1);
      this.lookPitch = THREE.MathUtils.clamp(this.lookPitch - e.movementY * 0.0025, -0.45, 0.45);
    }
  };

  private startLoop(): void {
    const tick = () => {
      if (this.disposed) return;
      const dt = Math.min(this.clock.getDelta(), 0.05);
      this.elapsed += dt;

      this.stepSimulation(dt);
      this.renderFrame();

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.frameId = window.setTimeout(tick, 16);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private stepSimulation(dt: number): void {
    const region = REGIONS[this.regionId];
    this.terrain.update(this.elapsed);

    // 1. Update Weather Snow/Rain Particles around active focus
    const focusPos = this.cabState.onFoot ? this.charPos : this.vehPos;
    const fallSpeed = region.rainIntensity > region.snowIntensity ? 19 : 5.2;
    const windDriftX = region.windStrength * 6.5;
    for (let i = 0; i < this.weatherPositions.length; i += 3) {
      this.weatherPositions[i] += (windDriftX + Math.sin(this.elapsed + i) * 0.7) * dt;
      this.weatherPositions[i + 1] -= fallSpeed * dt;
      this.weatherPositions[i + 2] += region.windStrength * 2.2 * dt;

      if (this.weatherPositions[i + 1] < focusPos.y - 2) {
        this.weatherPositions[i] = focusPos.x + (Math.random() - 0.5) * 60;
        this.weatherPositions[i + 1] = focusPos.y + 18 + Math.random() * 8;
        this.weatherPositions[i + 2] = focusPos.z + (Math.random() - 0.5) * 60;
      }
    }
    (this.weatherPoints.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;

    // 2. Exhaust Diesel Smoke Plume
    this.vehicle.getExhaustWorldPos(_v1);
    const smokeRate = this.missionState.engineStalledInWater ? 0 : 0.6 + this.engineRpmNorm * 1.1;
    for (let i = 0; i < this.exhaustAges.length; i++) {
      this.exhaustAges[i] += dt * smokeRate;
      if (this.exhaustAges[i] >= 1) {
        this.exhaustAges[i] = 0;
        this.exhaustPositions[i * 3] = _v1.x + (Math.random() - 0.5) * 0.12;
        this.exhaustPositions[i * 3 + 1] = _v1.y;
        this.exhaustPositions[i * 3 + 2] = _v1.z + (Math.random() - 0.5) * 0.12;
      } else {
        this.exhaustPositions[i * 3] += (region.windStrength * 2.4 + Math.sin(this.elapsed + i) * 0.3) * dt;
        this.exhaustPositions[i * 3 + 1] += 2.6 * dt;
        this.exhaustPositions[i * 3 + 2] += 0.8 * dt;
      }
    }
    (this.exhaustPoints.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;

    // 3. Controls & Physics (Playing vs Title/Workshop)
    let throttleInput = 0;
    let steerInput = 0;
    let winchReelIn = false;

    if (this.gameMode === 'playing') {
      const fwd = (this.keys['KeyW'] || this.keys['ArrowUp'] ? 1 : 0) - (this.keys['KeyS'] || this.keys['ArrowDown'] ? 1 : 0);
      const turn = (this.keys['KeyA'] || this.keys['ArrowLeft'] ? 1 : 0) - (this.keys['KeyD'] || this.keys['ArrowRight'] ? 1 : 0);

      if (this.cabState.onFoot) {
        // Enes Öztürk walking physics
        this.charHeading += turn * 2.4 * dt;
        const walkSpeed = fwd * 4.4;
        this.charSpeed = Math.abs(walkSpeed);
        if (Math.abs(walkSpeed) > 0.01) {
          this.charPos.x -= Math.sin(this.charHeading) * walkSpeed * dt;
          this.charPos.z -= Math.cos(this.charHeading) * walkSpeed * dt;
          this.charPos.x = THREE.MathUtils.clamp(this.charPos.x, -108, 108);
          this.charPos.z = THREE.MathUtils.clamp(this.charPos.z, -108, 108);
        }
        const cSurf = this.terrain.getSurfaceInfoAt(this.charPos.x, this.charPos.z);
        this.charPos.y = THREE.MathUtils.damp(this.charPos.y, cSurf.height, 14, dt);
        this.character.group.position.copy(this.charPos);
        this.character.group.rotation.y = this.charHeading;
        this.character.updateAnimation(dt, this.charSpeed);
      } else {
        throttleInput = fwd;
        steerInput = turn;
        winchReelIn = Boolean(this.keys['KeyQ']) && this.cabState.winchActive;
        if (Boolean(this.keys['KeyZ']) && this.cabState.winchActive) {
          this.cabState.winchLength = Math.min(35, this.cabState.winchLength + 6 * dt);
        }
      }
    }

    this.cabState.winchReelingIn = winchReelIn;

    // 4. Vehicle Physics Step (Enes-Terrain Engine)
    const spec = this.vehicle.spec;
    const maxSteer = spec.isTracked ? 0.42 : 0.48;
    this.steerAngle = THREE.MathUtils.damp(this.steerAngle, steerInput * maxSteer, 7, dt);

    const centerSurf = this.terrain.getSurfaceInfoAt(this.vehPos.x, this.vehPos.z);
    this.currentSurface = centerSurf.surface;

    // Check water stall without snorkel
    if (centerSurf.waterDepth > 0.72 && !spec.hasSnorkel && !this.missionState.engineStalledInWater) {
      this.missionState.engineStalledInWater = true;
      this.vehSpeed *= 0.2;
      this.callbacks.onMissionUpdate({ ...this.missionState });
    }

    // Surface grip & rolling resistance
    let grip = 0.85;
    let drag = 1.1;
    if (centerSurf.surface === 'mud') {
      grip = 0.34 + (this.cabState.diffLock ? 0.28 : 0) + (this.cabState.lowTirePressure ? 0.2 : 0) + (this.upgrades.tires === 'deep_mud_snow' ? 0.16 : 0);
      drag = 3.1 - (this.cabState.lowTirePressure ? 0.7 : 0);
    } else if (centerSurf.surface === 'snow') {
      grip = 0.48 + (this.cabState.diffLock ? 0.22 : 0) + (this.cabState.tireChainsEquipped ? 0.24 : 0) + (spec.isTracked ? 0.28 : 0);
      drag = 1.9 + centerSurf.avalancheDepth * 1.4;
    } else if (centerSurf.surface === 'ice') {
      grip = 0.28 + (this.cabState.tireChainsEquipped ? 0.55 : 0) + (spec.isTracked ? 0.35 : 0);
      drag = 0.65;
    } else if (centerSurf.surface === 'water') {
      grip = 0.5;
      drag = 2.5 + centerSurf.waterDepth * 1.8;
    }

    // Compute slope pitch & roll from front/rear and left/right wheel heights
    const fwdDirX = -Math.sin(this.vehHeading);
    const fwdDirZ = -Math.cos(this.vehHeading);
    const rightDirX = Math.cos(this.vehHeading);
    const rightDirZ = -Math.sin(this.vehHeading);

    const hFront = this.terrain.getSurfaceInfoAt(this.vehPos.x + fwdDirX * 2.2, this.vehPos.z + fwdDirZ * 2.2).height;
    const hRear = this.terrain.getSurfaceInfoAt(this.vehPos.x - fwdDirX * 2.2, this.vehPos.z - fwdDirZ * 2.2).height;
    const hLeft = this.terrain.getSurfaceInfoAt(this.vehPos.x - rightDirX * 1.1, this.vehPos.z - rightDirZ * 1.1).height;
    const hRight = this.terrain.getSurfaceInfoAt(this.vehPos.x + rightDirX * 1.1, this.vehPos.z + rightDirZ * 1.1).height;

    const pitchAngle = Math.atan2(hFront - hRear, 4.4);
    const rollAngle = Math.atan2(hLeft - hRight, 2.2);

    // Engine drive acceleration
    const lowMult = this.cabState.lowRange ? 1.65 : 1.0;
    const maxSpeedMs = (spec.maxSpeedKmh / 3.6) * (this.cabState.lowRange ? 0.45 : 1.0);
    const enginePower = this.missionState.engineStalledInWater ? 0 : (spec.torqueNm / spec.massKg) * 42 * lowMult;

    const slopeGravity = Math.sin(pitchAngle) * 9.81;
    let driveForce = throttleInput * enginePower * Math.min(1.2, grip);

    // Avalanche block resistance unless cleared or Sno-Cat plowing
    if (centerSurf.avalancheDepth > 0.35) {
      if (spec.hasPlow || (this.cabState.lowRange && this.cabState.diffLock && Math.abs(this.vehSpeed) > 1.2)) {
        this.terrain.clearAvalanche();
        this.missionState.avalancheCleared = true;
      } else {
        driveForce *= 0.25;
      }
    }

    const netAccel = driveForce - slopeGravity - this.vehSpeed * drag;
    this.vehSpeed += netAccel * dt;
    this.vehSpeed = THREE.MathUtils.clamp(this.vehSpeed, -maxSpeedMs * 0.45, maxSpeedMs);
    if (Math.abs(throttleInput) < 0.05 && Math.abs(this.vehSpeed) < 0.08 && Math.abs(slopeGravity) < 0.9) {
      this.vehSpeed = 0;
    }

    // River water current lateral drift
    if (centerSurf.waterDepth > 0.2 && region.riverFlowX) {
      this.vehLatSpeed += region.riverFlowX * centerSurf.waterDepth * 2.2 * dt;
    }
    this.vehLatSpeed = THREE.MathUtils.damp(this.vehLatSpeed, 0, 4.5, dt);

    // Steel Winch Tension Physics
    this.cabState.winchTensionRatio = 0;
    if (this.cabState.winchActive && this.cabState.winchAttachedAnchorId) {
      let targetAnchorVec: THREE.Vector3 | null = null;
      const isStrandedTarget = this.cabState.winchAttachedAnchorId === '__stranded__';

      if (isStrandedTarget) {
        targetAnchorVec = this.terrain.getStrandedVehiclePos();
      } else {
        targetAnchorVec = this.terrain.getAnchorWorldPos(this.cabState.winchAttachedAnchorId);
      }

      if (targetAnchorVec) {
        this.vehicle.getWinchWorldPos(_v1);
        _v2.copy(targetAnchorVec).sub(_v1);
        const dist = _v2.length();
        const pullPower = this.upgrades.winch === 'dual_hydraulic_30t' ? 14.5 : 9.5;

        if (winchReelIn) {
          this.cabState.winchLength = Math.max(2.5, this.cabState.winchLength - 4.2 * dt);
        }

        if (isStrandedTarget && winchReelIn) {
          // Pull stranded vehicle toward our rescue truck!
          this.terrain.moveStrandedVehicleToward(this.vehPos.x, this.vehPos.z, dt * 0.45);
          this.cabState.winchTensionRatio = 0.82;
        } else if (dist > this.cabState.winchLength) {
          const stretch = Math.min(4, dist - this.cabState.winchLength);
          _v2.normalize();
          this.vehPos.addScaledVector(_v2, stretch * pullPower * 0.14 * dt);
          this.cabState.winchTensionRatio = Math.min(1, stretch * 0.45);
        }

        // Render winch cable
        this.vehicle.getWinchWorldPos(_v1);
        const posAttr = this.winchLineGeo.attributes.position as THREE.BufferAttribute;
        posAttr.setXYZ(0, _v1.x, _v1.y, _v1.z);
        posAttr.setXYZ(1, targetAnchorVec.x, targetAnchorVec.y + (isStrandedTarget ? 0.9 : 0), targetAnchorVec.z);
        posAttr.needsUpdate = true;
        this.winchLine.visible = true;
      } else {
        this.winchLine.visible = false;
      }
    } else {
      this.winchLine.visible = false;
    }

    // Steering & Position Integration
    const turnRate = spec.isTracked ? 0.72 : 0.42;
    const speedFactor = spec.isTracked ? Math.max(0.35, Math.abs(this.vehSpeed) * 0.25) : this.vehSpeed * 0.22;
    this.vehHeading += Math.sin(this.steerAngle) * turnRate * speedFactor * dt;

    this.vehPos.x += (fwdDirX * this.vehSpeed + this.vehLatSpeed) * dt;
    this.vehPos.z += (fwdDirZ * this.vehSpeed) * dt;
    this.vehPos.x = THREE.MathUtils.clamp(this.vehPos.x, -108, 108);
    this.vehPos.z = THREE.MathUtils.clamp(this.vehPos.z, -108, 108);

    const postSurf = this.terrain.getSurfaceInfoAt(this.vehPos.x, this.vehPos.z);
    const sinkage = postSurf.mudDepth * 0.26 + (postSurf.surface === 'snow' ? 0.08 : 0);
    this.vehPos.y = THREE.MathUtils.damp(this.vehPos.y, postSurf.height - sinkage, 14, dt);

    // Real-Time Deformable Snow/Mud Ruts under wheels when rolling
    if (Math.abs(this.vehSpeed) > 0.35 && (postSurf.surface === 'snow' || postSurf.surface === 'mud')) {
      for (let i = 0; i < this.vehicle.wheels.length; i += 2) {
        this.vehicle.wheels[i].wheelMesh.getWorldPosition(_v3);
        this.terrain.deformAt(
          _v3.x,
          _v3.z,
          1.35,
          postSurf.surface === 'mud' ? 0.28 : 0.16,
          postSurf.surface === 'mud',
        );
      }
    }

    this.vehicle.group.position.copy(this.vehPos);
    this.vehicle.group.rotation.set(0, this.vehHeading, 0);

    // RPM, Fuel, Temp & Slip Calculations
    const speedKmh = Math.abs(this.vehSpeed) * 3.6;
    const targetRpm = this.missionState.engineStalledInWater
      ? 0
      : Math.min(1, 0.2 + Math.abs(throttleInput) * 0.55 + (speedKmh / spec.maxSpeedKmh) * 0.35);
    this.engineRpmNorm = THREE.MathUtils.damp(this.engineRpmNorm, targetRpm, 6, dt);
    this.currentSlip = Math.abs(throttleInput) > 0.1 ? Math.max(0, 1 - grip) : 0;

    if (!this.missionState.engineStalledInWater && Math.abs(throttleInput) > 0.1) {
      const tankDrain = this.upgrades.fuelTank === 'armored_600' ? 0.0007 : 0.0014;
      this.fuelRatio = Math.max(0.08, this.fuelRatio - tankDrain * dt);
      this.tempRatio = THREE.MathUtils.damp(this.tempRatio, 0.52 + Math.abs(throttleInput) * 0.22, 0.6, dt);
    }

    // Windshield splatter & wipers
    if (this.gameMode === 'playing' && !this.cabState.onFoot) {
      if (region.snowIntensity > 0 || region.rainIntensity > 0) {
        this.vehicle.splatterCanvas.addSplatter(false, (region.snowIntensity + region.rainIntensity) * dt * 2.2);
      }
      if (postSurf.surface === 'mud' && Math.abs(this.vehSpeed) > 1.5) {
        this.vehicle.splatterCanvas.addSplatter(true, dt * 4.5);
      }
    }
    if (this.cabState.wipersOn) {
      this.wiperPhase += this.wiperDir * dt * 1.65;
      if (this.wiperPhase >= 1) {
        this.wiperPhase = 1;
        this.wiperDir = -1;
      } else if (this.wiperPhase <= 0) {
        this.wiperPhase = 0;
        this.wiperDir = 1;
      }
      this.vehicle.splatterCanvas.wipeArc(this.wiperPhase);
    }

    // Update vehicle visual state & cockpit instruments
    const spinDelta = (this.vehSpeed / spec.wheelRadius) * dt;
    this.wheelSpinPhase += spinDelta;
    const suspOffsets = this.vehicle.wheels.map((w) => {
      const wx = this.vehPos.x + w.localX * rightDirX - w.localZ * fwdDirX;
      const wz = this.vehPos.z + w.localX * rightDirZ - w.localZ * fwdDirZ;
      const wh = this.terrain.getSurfaceInfoAt(wx, wz).height;
      return THREE.MathUtils.clamp(wh - postSurf.height, -0.25, 0.25);
    });

    this.vehicle.updateVisualState({
      dt,
      steerAngle: this.steerAngle,
      wheelSpinDelta: spinDelta,
      rpmNorm: this.engineRpmNorm,
      speedKmh,
      fuelRatio: this.fuelRatio,
      tempRatio: this.tempRatio,
      diffLock: this.cabState.diffLock,
      lowRange: this.cabState.lowRange,
      lowTirePressure: this.cabState.lowTirePressure,
      tireChainsEquipped: this.cabState.tireChainsEquipped,
      headlightsOn: this.cabState.headlightsOn,
      roofLedUpgrade: this.upgrades.lighting === 'roof_led_array',
      wipersOn: this.cabState.wipersOn,
      wiperPhase: this.wiperPhase,
      winchActive: this.cabState.winchActive,
      doorOpen: this.cabState.onFoot,
      pitchRad: -pitchAngle,
      rollRad: rollAngle,
      chassisBounce: 0,
      suspOffsets,
    });

    // Update Diegetic Dashboard Topographic GPS Tablet (10Hz)
    if (this.elapsed - this.lastTabletUpdate > 0.1) {
      this.lastTabletUpdate = this.elapsed;
      const curStage = this.missionState.stages[this.missionState.stageIndex];
      this.vehicle.tabletRenderer.update({
        region,
        vehicleX: this.vehPos.x,
        vehicleZ: this.vehPos.z,
        vehicleHeading: this.vehHeading,
        targetX: curStage ? curStage.targetX : 0,
        targetZ: curStage ? curStage.targetZ : 0,
        stageTitle: curStage ? curStage.title : 'OPERASYON TAMAMLANDI',
        altitudeMeters: 1400 + this.vehPos.y * 120,
      });
    }

    // 5. Update SoundEngine
    this.sound.update({
      rpmNormalized: this.engineRpmNorm,
      throttle: Math.abs(throttleInput),
      speedKmh,
      lowRange: this.cabState.lowRange,
      diffLock: this.cabState.diffLock,
      surface: this.currentSurface,
      slip: this.currentSlip,
      windStrength: region.windStrength,
      winchReeling: winchReelIn,
      winchTension: this.cabState.winchTensionRatio,
      inCockpit: this.cabState.cameraMode === 'cockpit' && !this.cabState.onFoot,
      onFoot: this.cabState.onFoot,
      engineRunning: !this.missionState.engineStalledInWater,
      time: this.elapsed,
    });

    // 6. Mission Stage Progression & Context Prompts
    this.evaluateMissionAndPrompts();

    // 7. Camera Choreography
    this.updateCamera(dt);
  }

  private evaluateMissionAndPrompts(): void {
    const activeStage = this.missionState.stages[this.missionState.stageIndex];
    const actorPos = this.cabState.onFoot ? this.charPos : this.vehPos;

    // Context prompts for Enes Öztürk physical interaction
    let prompt: ContextPrompt | null = null;
    if (this.gameMode === 'playing') {
      if (this.missionState.engineStalledInWater) {
        prompt = {
          key: 'KURTAR',
          text: 'Motor su yuttu! Aracı güvenli yola çekmek için acil kurtarma kullan.',
          actionId: 'recover',
        };
      } else if (
        activeStage &&
        activeStage.actionType === 'repair_bridge' &&
        Math.hypot(actorPos.x - activeStage.targetX, actorPos.z - activeStage.targetZ) < 16 &&
        !this.missionState.bridgeRepaired
      ) {
        prompt = {
          key: 'E',
          text: this.cabState.onFoot
            ? 'Yıkık Ahşap Köprüyü Kerestelerle Onar'
            : 'Köprüyü Onarmak İçin Araçtan İn [F]',
          actionId: 'repair_bridge',
        };
      } else if (
        activeStage &&
        activeStage.actionType === 'winch_rescue' &&
        actorPos.distanceTo(this.terrain.getStrandedVehiclePos()) < 12
      ) {
        prompt = {
          key: 'E',
          text:
            this.cabState.winchAttachedAnchorId === '__stranded__'
              ? 'Kurtarma Vincini Çek [Q] veya Halatı Çöz [E]'
              : 'Mahsur Araca Çelik Vinç Kancasını Bağla [E]',
          actionId: 'winch_stranded',
        };
      } else {
        const anchor = this.terrain.getNearestAnchor(actorPos.x, actorPos.z, 9.5);
        if (anchor) {
          prompt = {
            key: 'E',
            text:
              this.cabState.winchAttachedAnchorId === anchor.id
                ? `${anchor.label} Vinç Halatını Çöz [E] / Çek [Q]`
                : `${anchor.label} Noktasına Vinç Kancasını Bağla [E]`,
            actionId: 'winch_anchor',
          };
        }
      }
    }
    this.callbacks.onContextPrompt(prompt);

    if (!activeStage || this.missionState.allCompleted) return;

    // Check stage completion
    const distToTarget = Math.hypot(this.vehPos.x - activeStage.targetX, this.vehPos.z - activeStage.targetZ);
    if (activeStage.actionType === 'drive_to' && distToTarget < activeStage.radius) {
      this.completeCurrentStage();
    } else if (activeStage.actionType === 'clear_avalanche' && (this.missionState.avalancheCleared || distToTarget < activeStage.radius)) {
      this.terrain.clearAvalanche();
      this.missionState.avalancheCleared = true;
      this.completeCurrentStage();
    } else if (activeStage.actionType === 'winch_rescue') {
      const stranded = this.terrain.getStrandedVehiclePos();
      const pulledDist = Math.hypot(stranded.x - activeStage.targetX, stranded.z - activeStage.targetZ);
      if (pulledDist < 4.8) {
        this.missionState.strandedVehicleRescued = true;
        this.cabState.winchAttachedAnchorId = null;
        this.cabState.winchActive = false;
        this.completeCurrentStage();
      }
    } else if (activeStage.actionType === 'deliver_cargo' && distToTarget < activeStage.radius) {
      this.vehicle.setCargoVisible(false);
      this.missionState.cargoLoaded = false;
      this.completeCurrentStage();
    }
  }

  private completeCurrentStage(): void {
    const idx = this.missionState.stageIndex;
    this.missionState.stages[idx].completed = true;
    this.sound.playMechanicalClick(true);

    if (idx + 1 < this.missionState.stages.length) {
      this.missionState.stageIndex = idx + 1;
      const next = this.missionState.stages[this.missionState.stageIndex];
      this.terrain.setObjectiveTarget(next.targetX, next.targetZ);
    } else {
      this.missionState.allCompleted = true;
    }
    this.callbacks.onMissionUpdate({ ...this.missionState });
  }

  private updateCamera(dt: number): void {
    if (this.gameMode === 'title') {
      // Subtle atmospheric camera breathing inside the garage looking out at the truck in snowstorm
      const swayX = Math.sin(this.elapsed * 0.35) * 0.25;
      const swayY = Math.cos(this.elapsed * 0.45) * 0.08;
      _targetCamPos.set(
        this.vehPos.x + 3.6 + swayX,
        this.vehPos.y + 2.35 + swayY,
        this.vehPos.z + 8.8,
      );
      this.camera.position.lerp(_targetCamPos, Math.min(1, dt * 3));
      this.camera.lookAt(this.vehPos.x - 0.4, this.vehPos.y + 1.45, this.vehPos.z - 2.0);
      return;
    }

    if (this.gameMode === 'workshop' || (this.gameMode === 'playing' && this.cabState.cameraMode === 'free')) {
      this.orbitControls.update();
      return;
    }

    if (this.cabState.onFoot) {
      // Third-person over-shoulder camera following Enes Öztürk in the storm
      const backX = Math.sin(this.charHeading) * 4.4;
      const backZ = Math.cos(this.charHeading) * 4.4;
      _targetCamPos.set(this.charPos.x + backX, this.charPos.y + 2.35, this.charPos.z + backZ);
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _targetCamPos.x, 7, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _targetCamPos.y, 7, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _targetCamPos.z, 7, dt);
      _targetLookAt.set(this.charPos.x, this.charPos.y + 1.35, this.charPos.z);
      this.camera.lookAt(_targetLookAt);
      return;
    }

    if (this.cabState.cameraMode === 'cockpit') {
      this.vehicle.cockpitCameraAnchor.getWorldPosition(_targetCamPos);
      if (this.cameraTransitionTimer > 0) {
        this.cameraTransitionTimer -= dt;
        this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _targetCamPos.x, 6, dt);
        this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _targetCamPos.y, 6, dt);
        this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _targetCamPos.z, 6, dt);
      } else {
        this.camera.position.copy(_targetCamPos);
      }
      this.vehicle.chassisGroup.getWorldQuaternion(_q1);
      // Apply subtle look-around in cab
      _v1.set(0, 0, -10).applyAxisAngle(_v2.set(1, 0, 0), this.lookPitch).applyAxisAngle(_v2.set(0, 1, 0), this.lookYaw);
      _v1.applyQuaternion(_q1).add(_targetCamPos);
      this.camera.lookAt(_v1);
    } else {
      // Chase camera
      const dist = this.vehicle.spec.id === 'titan_8x8' ? 10.5 : 8.5;
      const backX = Math.sin(this.vehHeading) * dist;
      const backZ = Math.cos(this.vehHeading) * dist;
      _targetCamPos.set(this.vehPos.x + backX, this.vehPos.y + 4.3, this.vehPos.z + backZ);
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _targetCamPos.x, 6.5, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _targetCamPos.y, 6.5, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _targetCamPos.z, 6.5, dt);
      _targetLookAt.set(this.vehPos.x, this.vehPos.y + 1.5, this.vehPos.z);
      this.camera.lookAt(_targetLookAt);
    }
  }

  private renderFrame(): void {
    // Render real-time side mirrors only on GPU when in Cockpit view
    if (
      !this.isSoftwareGl &&
      this.gameMode === 'playing' &&
      !this.cabState.onFoot &&
      this.cabState.cameraMode === 'cockpit' &&
      this.mirrorRTLeft &&
      this.mirrorRTRight
    ) {
      this.renderer.setRenderTarget(this.mirrorRTLeft);
      this.renderer.render(this.scene, this.vehicle.mirrorCamLeft);
      this.renderer.setRenderTarget(this.mirrorRTRight);
      this.renderer.render(this.scene, this.vehicle.mirrorCamRight);
      this.renderer.setRenderTarget(null);
    }

    this.renderer.render(this.scene, this.camera);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointermove', this.handlePointerMove);

    this.sound.dispose();
    this.terrain.dispose();
    this.vehicle.dispose();
    this.orbitControls.dispose();
    this.mirrorRTLeft?.dispose();
    this.mirrorRTRight?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
