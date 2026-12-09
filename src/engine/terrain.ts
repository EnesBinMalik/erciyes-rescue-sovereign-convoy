import * as THREE from 'three';
import { AnchorPointData, RegionBridgeData, RegionDefinition, SurfaceType } from '../types/game';
import { createTerrainSurfaceTexture } from './textures';

export interface SurfaceQueryResult {
  height: number;
  surface: SurfaceType;
  waterDepth: number;
  mudDepth: number;
  avalancheDepth: number;
  onBridge: boolean;
}

const TERRAIN_SIZE = 240;
const SEGMENTS = 140;

export class EnesTerrainEngine {
  public readonly group = new THREE.Group();
  public readonly region: RegionDefinition;

  private terrainGeo: THREE.PlaneGeometry;
  private terrainMesh: THREE.Mesh;
  private baseHeights: Float32Array;
  private deformOffsets: Float32Array;
  private baseColors: Float32Array;

  private roadCurve: THREE.CatmullRomCurve3;
  private roadSamples: THREE.Vector3[] = [];

  private waterMesh: THREE.Mesh | null = null;
  private waterfallMesh: THREE.Mesh | null = null;
  private avalancheGroup: THREE.Group | null = null;
  private strandedVehicleGroup: THREE.Group | null = null;
  private strandedPos = new THREE.Vector3();
  private woodenBridgeDeck: THREE.Group | null = null;
  private bridgeBrokenState = new Map<string, boolean>();
  private avalancheCleared = false;
  private objectiveBeacon: THREE.Group;

  private anchorVisuals = new Map<string, THREE.Group>();
  private anchorRingMat: THREE.MeshStandardMaterial;

  constructor(region: RegionDefinition, maxAnisotropy: number) {
    this.region = region;

    // Build deterministic Catmull-Rom road spline
    const pts = region.roadWaypoints.map(([x, z, y]) => new THREE.Vector3(x, y, z));
    this.roadCurve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.45);
    this.roadSamples = this.roadCurve.getSpacedPoints(180);

    // Initialize bridge states
    for (const b of region.bridges) {
      this.bridgeBrokenState.set(b.id, b.initiallyBroken);
    }

    // Build deterministic terrain mesh
    this.terrainGeo = new THREE.PlaneGeometry(TERRAIN_SIZE, TERRAIN_SIZE, SEGMENTS, SEGMENTS);
    this.terrainGeo.rotateX(-Math.PI / 2);

    const posAttr = this.terrainGeo.attributes.position as THREE.BufferAttribute;
    const vCount = posAttr.count;
    this.baseHeights = new Float32Array(vCount);
    this.deformOffsets = new Float32Array(vCount);
    this.baseColors = new Float32Array(vCount * 3);
    const colors = new Float32Array(vCount * 3);

    const cSnow = new THREE.Color(0xdce6f2);
    const cMud = new THREE.Color(0x473525);
    const cRock = new THREE.Color(0x565a61);
    const cRoad = new THREE.Color(
      region.baseSurface === 'snow'
        ? 0x9aa8b8
        : region.baseSurface === 'mud'
          ? 0x3b2c1f
          : 0x4c4e52,
    );
    const tmpColor = new THREE.Color();

    for (let i = 0; i < vCount; i++) {
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);
      const { h, roadBlend, isMud, isRiverBed } = this.computeDeterministicElevation(x, z);
      this.baseHeights[i] = h;
      posAttr.setY(i, h);

      if (isRiverBed) {
        tmpColor.setHex(0x2d343a);
      } else if (isMud) {
        tmpColor.copy(cMud);
      } else if (roadBlend > 0.35) {
        tmpColor.copy(cRoad);
      } else if (region.baseSurface === 'snow') {
        tmpColor.copy(cSnow).lerp(cRock, Math.min(1, Math.max(0, (h - 14) * 0.08)));
      } else if (region.baseSurface === 'mud') {
        tmpColor.setHex(0x2f3b28).lerp(cMud, 0.45);
      } else {
        tmpColor.copy(cRock).lerp(cSnow, Math.min(1, Math.max(0, (h - 12) * 0.06)));
      }

      colors[i * 3] = tmpColor.r;
      colors[i * 3 + 1] = tmpColor.g;
      colors[i * 3 + 2] = tmpColor.b;
      this.baseColors[i * 3] = tmpColor.r;
      this.baseColors[i * 3 + 1] = tmpColor.g;
      this.baseColors[i * 3 + 2] = tmpColor.b;
    }

    this.terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.terrainGeo.computeVertexNormals();

    const surfaceTex = createTerrainSurfaceTexture(region.baseSurface, maxAnisotropy);
    const terrainMat = new THREE.MeshStandardMaterial({
      map: surfaceTex,
      vertexColors: true,
      roughness: region.baseSurface === 'ice' ? 0.42 : 0.88,
      metalness: 0.04,
    });

    this.terrainMesh = new THREE.Mesh(this.terrainGeo, terrainMat);
    this.terrainMesh.receiveShadow = true;
    this.group.add(this.terrainMesh);

    // Anchor ring material
    this.anchorRingMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.35,
      metalness: 0.75,
      emissive: 0x451a03,
      emissiveIntensity: 0.4,
    });

    // Objective beacon
    this.objectiveBeacon = this.buildObjectiveBeacon();
    this.group.add(this.objectiveBeacon);

    // Build handcrafted environment features
    this.buildRescueGarageBase();
    this.buildRiverAndWaterfall();
    this.buildBridges();
    this.buildAvalancheDebris();
    this.buildStrandedVehicle();
    this.buildDestinationLandmark();
    this.buildAnchors();
    this.buildInstancedFoliageAndBoulders();
  }

  private nearestRoadPoint(x: number, z: number): { dist: number; y: number } {
    let minD2 = Infinity;
    let bestY = 0;
    for (let i = 0; i < this.roadSamples.length; i++) {
      const p = this.roadSamples[i];
      const dx = x - p.x;
      const dz = z - p.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < minD2) {
        minD2 = d2;
        bestY = p.y;
      }
    }
    return { dist: Math.sqrt(minD2), y: bestY };
  }

  private computeDeterministicElevation(
    x: number,
    z: number,
  ): { h: number; roadBlend: number; isMud: boolean; isRiverBed: boolean } {
    const road = this.nearestRoadPoint(x, z);
    const roadWidth = this.region.id === 'kapuzbasi_selale' ? 4.4 : 5.4;
    const shoulderWidth = 10.5;

    // Sculpted Anatolian ridge profile (harmonic analytical relief, no random)
    const ridgeL =
      Math.max(0, Math.abs(x) - 24) * 0.42 +
      Math.sin(x * 0.065 + z * 0.04) * 3.8 +
      Math.cos(z * 0.055 - x * 0.03) * 2.9;

    const baseSlope = Math.max(0, (-z + 80) * 0.065);
    let mountainH = baseSlope + ridgeL;

    // Cliffside dropoff on Kapuzbaşı right side
    if (this.region.id === 'kapuzbasi_selale' && x > road.dist + 5 && x > 14) {
      mountainH -= (x - 14) * 0.75;
    }

    // River canyon carve
    let isRiverBed = false;
    if (this.region.hasRiver && this.region.riverZCenter !== undefined && this.region.riverWidth) {
      const halfW = this.region.riverWidth * 0.5;
      const dz = Math.abs(z - this.region.riverZCenter);
      if (dz < halfW + 4) {
        const carve = Math.cos(((dz / (halfW + 4)) * Math.PI) / 2);
        mountainH -= carve * 4.2;
        if (dz < halfW) isRiverBed = true;
      }
    }

    // Smooth blend into sculpted road bench
    const t = THREE.MathUtils.clamp((road.dist - roadWidth) / (shoulderWidth - roadWidth), 0, 1);
    const smoothT = t * t * (3 - 2 * t);
    let h = THREE.MathUtils.lerp(road.y, mountainH, smoothT);

    // Flatten rescue base pad at start
    const baseDist = Math.hypot(x - this.region.startPos[0], z - (this.region.startPos[1] + 6));
    if (baseDist < 15) {
      const bt = THREE.MathUtils.clamp((baseDist - 9) / 6, 0, 1);
      h = THREE.MathUtils.lerp(0.2, h, bt * bt * (3 - 2 * bt));
    }

    // Mud basin depressions
    let isMud = false;
    for (const mz of this.region.mudZones) {
      const md = Math.hypot(x - mz.x, z - mz.z);
      if (md < mz.radius) {
        const mt = 1 - md / mz.radius;
        h -= mt * 0.45;
        if (md < mz.radius * 0.85) isMud = true;
      }
    }

    return { h, roadBlend: 1 - smoothT, isMud, isRiverBed };
  }

  /**
   * Real-time deformable snow/mud vertex depression beneath rolling wheels/tracks.
   */
  public deformAt(worldX: number, worldZ: number, radius: number, depth: number, exposeMud: boolean): void {
    const posAttr = this.terrainGeo.attributes.position as THREE.BufferAttribute;
    const colorAttr = this.terrainGeo.attributes.color as THREE.BufferAttribute;
    const step = TERRAIN_SIZE / SEGMENTS;

    const minCol = Math.max(0, Math.floor((worldX - radius + TERRAIN_SIZE * 0.5) / step));
    const maxCol = Math.min(SEGMENTS, Math.ceil((worldX + radius + TERRAIN_SIZE * 0.5) / step));
    const minRow = Math.max(0, Math.floor((worldZ - radius + TERRAIN_SIZE * 0.5) / step));
    const maxRow = Math.min(SEGMENTS, Math.ceil((worldZ + radius + TERRAIN_SIZE * 0.5) / step));

    let changed = false;
    for (let r = minRow; r <= maxRow; r++) {
      for (let c = minCol; c <= maxCol; c++) {
        const idx = r * (SEGMENTS + 1) + c;
        const vx = posAttr.getX(idx);
        const vz = posAttr.getZ(idx);
        const d = Math.hypot(vx - worldX, vz - worldZ);
        if (d < radius) {
          const falloff = 1 - d / radius;
          const targetDeform = -depth * falloff;
          if (targetDeform < this.deformOffsets[idx]) {
            this.deformOffsets[idx] = Math.max(-0.42, targetDeform);
            posAttr.setY(idx, this.baseHeights[idx] + this.deformOffsets[idx]);

            // Darken compressed rut
            const rutDarken = Math.min(0.65, Math.abs(this.deformOffsets[idx]) * 1.4);
            const rBase = this.baseColors[idx * 3];
            const gBase = this.baseColors[idx * 3 + 1];
            const bBase = this.baseColors[idx * 3 + 2];
            const rutR = exposeMud ? 0.19 : 0.36;
            const rutG = exposeMud ? 0.14 : 0.43;
            const rutB = exposeMud ? 0.09 : 0.52;
            colorAttr.setXYZ(
              idx,
              THREE.MathUtils.lerp(rBase, rutR, rutDarken),
              THREE.MathUtils.lerp(gBase, rutG, rutDarken),
              THREE.MathUtils.lerp(bBase, rutB, rutDarken),
            );
            changed = true;
          }
        }
      }
    }

    if (changed) {
      posAttr.needsUpdate = true;
      colorAttr.needsUpdate = true;
      this.terrainGeo.computeVertexNormals();
    }
  }

  public getSurfaceInfoAt(x: number, z: number): SurfaceQueryResult {
    // Bilinear sample from current deformed heightfield
    const half = TERRAIN_SIZE * 0.5;
    const fx = THREE.MathUtils.clamp(((x + half) / TERRAIN_SIZE) * SEGMENTS, 0, SEGMENTS - 0.001);
    const fz = THREE.MathUtils.clamp(((z + half) / TERRAIN_SIZE) * SEGMENTS, 0, SEGMENTS - 0.001);
    const c0 = Math.floor(fx);
    const r0 = Math.floor(fz);
    const tx = fx - c0;
    const tz = fz - r0;

    const posAttr = this.terrainGeo.attributes.position as THREE.BufferAttribute;
    const stride = SEGMENTS + 1;
    const h00 = posAttr.getY(r0 * stride + c0);
    const h10 = posAttr.getY(r0 * stride + c0 + 1);
    const h01 = posAttr.getY((r0 + 1) * stride + c0);
    const h11 = posAttr.getY((r0 + 1) * stride + c0 + 1);

    let height = THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(h00, h10, tx),
      THREE.MathUtils.lerp(h01, h11, tx),
      tz,
    );

    let surface: SurfaceType = this.region.baseSurface;
    let onBridge = false;

    // Check Bridges
    for (const b of this.region.bridges) {
      const dx = Math.abs(x - b.x);
      const dz = Math.abs(z - b.z);
      if (dx < b.width * 0.52 && dz < b.length * 0.52) {
        const broken = this.bridgeBrokenState.get(b.id) ?? false;
        if (!broken || dz > b.length * 0.25) {
          const deckY = this.region.hasDam ? 7.1 : 0.45;
          if (deckY > height) {
            height = deckY;
            surface = 'bridge';
            onBridge = true;
          }
        }
      }
    }

    // Check Water depth
    let waterDepth = 0;
    if (!onBridge && this.region.hasRiver && this.region.riverZCenter !== undefined && this.region.riverWidth) {
      const waterLevel = this.region.hasDam ? -3.5 : -0.75;
      const dz = Math.abs(z - this.region.riverZCenter);
      if (dz < this.region.riverWidth * 0.52 && height < waterLevel) {
        waterDepth = waterLevel - height;
        surface = 'water';
      }
    }

    // Check Mud zones
    let mudDepth = 0;
    for (const mz of this.region.mudZones) {
      const d = Math.hypot(x - mz.x, z - mz.z);
      if (d < mz.radius && !onBridge) {
        mudDepth = Math.max(mudDepth, (1 - d / mz.radius) * 0.85);
        surface = 'mud';
      }
    }

    // Check Avalanche debris
    let avalancheDepth = 0;
    if (!this.avalancheCleared) {
      for (const az of this.region.avalancheZones) {
        const d = Math.hypot(x - az.x, z - az.z);
        if (d < az.radius) {
          const mound = (1 - d / az.radius) * 1.45;
          avalancheDepth = mound;
          height += mound * 0.45;
          surface = 'snow';
        }
      }
    }

    return { height, surface, waterDepth, mudDepth, avalancheDepth, onBridge };
  }

  public repairWoodenBridge(): boolean {
    let repairedAny = false;
    for (const b of this.region.bridges) {
      if (this.bridgeBrokenState.get(b.id)) {
        this.bridgeBrokenState.set(b.id, false);
        repairedAny = true;
      }
    }
    if (repairedAny && this.woodenBridgeDeck) {
      this.woodenBridgeDeck.visible = true;
    }
    return repairedAny;
  }

  public clearAvalanche(): void {
    this.avalancheCleared = true;
    if (this.avalancheGroup) {
      this.avalancheGroup.position.y -= 1.1;
      this.avalancheGroup.scale.set(1.15, 0.25, 1.15);
    }
  }

  public getStrandedVehiclePos(): THREE.Vector3 {
    return this.strandedPos;
  }

  public moveStrandedVehicleToward(targetX: number, targetZ: number, alpha: number): void {
    if (!this.strandedVehicleGroup) return;
    this.strandedPos.x = THREE.MathUtils.lerp(this.strandedPos.x, targetX, alpha);
    this.strandedPos.z = THREE.MathUtils.lerp(this.strandedPos.z, targetZ, alpha);
    const info = this.getSurfaceInfoAt(this.strandedPos.x, this.strandedPos.z);
    this.strandedPos.y = info.height;
    this.strandedVehicleGroup.position.copy(this.strandedPos);
  }

  public setObjectiveTarget(x: number, z: number): void {
    const info = this.getSurfaceInfoAt(x, z);
    this.objectiveBeacon.position.set(x, info.height, z);
  }

  public update(elapsed: number): void {
    if (this.waterMesh && this.waterMesh.material instanceof THREE.MeshStandardMaterial) {
      if (this.waterMesh.material.map) {
        this.waterMesh.material.map.offset.x = elapsed * 0.35;
      }
    }
    if (this.waterfallMesh && this.waterfallMesh.material instanceof THREE.MeshStandardMaterial) {
      if (this.waterfallMesh.material.map) {
        this.waterfallMesh.material.map.offset.y = -elapsed * 1.1;
      }
    }
    // Subtle rotation of beacon halo ring
    const ring = this.objectiveBeacon.getObjectByName('beacon_ring');
    if (ring) {
      ring.rotation.z = elapsed * 0.9;
    }
  }

  private buildObjectiveBeacon(): THREE.Group {
    const g = new THREE.Group();
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 1.2,
      roughness: 0.3,
      metalness: 0.4,
    });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.14, 10, 40), ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.22;
    ring.name = 'beacon_ring';
    g.add(ring);

    // Corner rescue flares / marker poles
    const poleMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.4 });
    const tipMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.8,
    });
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2 + Math.PI / 4;
      const px = Math.cos(ang) * 4.2;
      const pz = Math.sin(ang) * 4.2;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.8, 8), poleMat);
      pole.position.set(px, 0.9, pz);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), tipMat);
      tip.position.set(px, 1.85, pz);
      g.add(pole, tip);
    }
    return g;
  }

  private buildRescueGarageBase(): void {
    // Erciyes Dağ Kurtarma ve Lojistik Üssü hangar positioned behind start bay
    const base = new THREE.Group();
    const bx = this.region.startPos[0];
    const bz = this.region.startPos[1] + 9.5;
    const groundY = this.getSurfaceInfoAt(bx, bz).height;
    base.position.set(bx, groundY, bz);

    const concreteMat = new THREE.MeshStandardMaterial({ color: 0x363b42, roughness: 0.9, metalness: 0.08 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x1e242c, roughness: 0.45, metalness: 0.8 });
    const orangeMat = new THREE.MeshStandardMaterial({ color: 0xc84b14, roughness: 0.5, metalness: 0.25 });

    // Concrete foundation pad
    const pad = new THREE.Mesh(new THREE.BoxGeometry(15, 0.35, 18), concreteMat);
    pad.position.set(0, 0.12, -3);
    pad.receiveShadow = true;
    base.add(pad);

    // Side structural columns & corrugated walls
    for (const side of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.6, 6.2, 13.5), steelMat);
      wall.position.set(side * 6.5, 3.1, 0);
      wall.castShadow = true;
      wall.receiveShadow = true;
      base.add(wall);

      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.65, 13.52), orangeMat);
      stripe.position.set(side * 6.5, 4.6, 0);
      base.add(stripe);
    }

    // Back wall
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(13.6, 6.2, 0.6), steelMat);
    backWall.position.set(0, 3.1, 6.5);
    backWall.receiveShadow = true;
    base.add(backWall);

    // Pitched heavy snow roof
    const roof = new THREE.Mesh(new THREE.BoxGeometry(14.4, 0.5, 14.2), steelMat);
    roof.position.set(0, 6.35, 0);
    roof.castShadow = true;
    base.add(roof);

    // Open bay header beam
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(13.6, 1.1, 0.8), orangeMat);
    lintel.position.set(0, 5.75, -6.4);
    base.add(lintel);

    // Warm interior halogen floodlights illuminating the truck & falling snow
    const warmBulbMat = new THREE.MeshStandardMaterial({
      color: 0xffedd5,
      emissive: 0xfb923c,
      emissiveIntensity: 2.2,
    });
    for (const lx of [-3.6, 0, 3.6]) {
      const fixture = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.18, 0.4), warmBulbMat);
      fixture.position.set(lx, 5.9, -2.5);
      base.add(fixture);
    }

    const garageLight = new THREE.PointLight(0xffb469, 28, 28, 1.6);
    garageLight.position.set(0, 5.2, -1.5);
    base.add(garageLight);

    const thresholdLight = new THREE.PointLight(0xfde68a, 18, 22, 1.5);
    thresholdLight.position.set(0, 5.4, -7.2);
    base.add(thresholdLight);

    this.group.add(base);
  }

  private buildRiverAndWaterfall(): void {
    if (!this.region.hasRiver || this.region.riverZCenter === undefined || !this.region.riverWidth) return;

    // Animated rushing water canvas texture
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#0e4f63';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = 'rgba(203, 238, 250, 0.45)';
    ctx.lineWidth = 3;
    for (let y = 0; y < 256; y += 16) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(64, y + 6, 192, y - 6, 256, y);
      ctx.stroke();
    }
    const waterTex = new THREE.CanvasTexture(canvas);
    waterTex.colorSpace = THREE.SRGBColorSpace;
    waterTex.wrapS = THREE.RepeatWrapping;
    waterTex.wrapT = THREE.RepeatWrapping;
    waterTex.repeat.set(8, 2);

    const waterMat = new THREE.MeshStandardMaterial({
      map: waterTex,
      roughness: 0.16,
      metalness: 0.15,
      transparent: true,
      opacity: 0.84,
    });

    const riverGeo = new THREE.PlaneGeometry(TERRAIN_SIZE, this.region.riverWidth, 24, 8);
    riverGeo.rotateX(-Math.PI / 2);
    const river = new THREE.Mesh(riverGeo, waterMat);
    river.position.set(0, this.region.hasDam ? -3.5 : -0.75, this.region.riverZCenter);
    river.receiveShadow = true;
    this.waterMesh = river;
    this.group.add(river);

    if (this.region.hasWaterfall) {
      const wfMat = new THREE.MeshStandardMaterial({
        map: waterTex.clone(),
        color: 0xe0f2fe,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.25,
        transparent: true,
        opacity: 0.88,
        roughness: 0.2,
      });
      if (wfMat.map) {
        wfMat.map.repeat.set(2, 5);
      }
      const wf = new THREE.Mesh(new THREE.PlaneGeometry(11, 24), wfMat);
      wf.position.set(29, 10, -28);
      wf.rotation.y = -Math.PI * 0.42;
      this.waterfallMesh = wf;
      this.group.add(wf);
    }

    if (this.region.hasDam) {
      // Massive Kızılgeçit Concrete Hydroelectric Dam Wall
      const damGroup = new THREE.Group();
      const damMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.85, metalness: 0.1 });
      const wall = new THREE.Mesh(new THREE.BoxGeometry(66, 16, 8), damMat);
      wall.position.set(0, -1, -40);
      wall.castShadow = true;
      wall.receiveShadow = true;
      damGroup.add(wall);

      // Dam parapet & floodlight towers
      for (const sx of [-18, 0, 18]) {
        const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, 6.5, 8), damMat);
        tower.position.set(sx, 10.2, -36.6);
        damGroup.add(tower);
        const lamp = new THREE.Mesh(
          new THREE.BoxGeometry(1.2, 0.4, 0.4),
          new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xf59e0b, emissiveIntensity: 2.0 }),
        );
        lamp.position.set(sx, 13.4, -36.5);
        damGroup.add(lamp);
      }
      this.group.add(damGroup);
    }
  }

  private buildBridges(): void {
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x64686d, roughness: 0.88 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b4c30, roughness: 0.9 });

    for (const b of this.region.bridges) {
      const bg = new THREE.Group();
      const deckY = this.region.hasDam ? 7.1 : 0.45;
      bg.position.set(b.x, deckY, b.z);
      bg.rotation.y = b.rotationY;

      if (b.kind === 'stone_arch') {
        const deck = new THREE.Mesh(new THREE.BoxGeometry(b.width, 0.9, b.length), stoneMat);
        deck.position.y = -0.45;
        deck.receiveShadow = true;
        deck.castShadow = true;
        bg.add(deck);

        for (const side of [-1, 1]) {
          const parapet = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.8, b.length), stoneMat);
          parapet.position.set(side * (b.width * 0.5 - 0.2), 0.4, 0);
          bg.add(parapet);
        }
        for (const pz of [-b.length * 0.3, b.length * 0.3]) {
          const pier = new THREE.Mesh(new THREE.BoxGeometry(b.width * 0.9, 6, 2.2), stoneMat);
          pier.position.set(0, -3.5, pz);
          bg.add(pier);
        }
      } else {
        // Wooden timber bridge with repairable center span
        for (const pz of [-b.length * 0.36, b.length * 0.36]) {
          const approach = new THREE.Mesh(new THREE.BoxGeometry(b.width, 0.6, b.length * 0.28), woodMat);
          approach.position.set(0, -0.3, pz);
          approach.receiveShadow = true;
          bg.add(approach);
        }
        const stringers = new THREE.Group();
        for (const sx of [-1.8, 1.8]) {
          const beam = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.45, b.length), woodMat);
          beam.position.set(sx, -0.35, 0);
          stringers.add(beam);
        }
        bg.add(stringers);

        // Center repairable planks
        const centerDeck = new THREE.Group();
        for (let z = -b.length * 0.22; z <= b.length * 0.22; z += 0.9) {
          const plank = new THREE.Mesh(new THREE.BoxGeometry(b.width, 0.22, 0.72), woodMat);
          plank.position.set(0, -0.11, z);
          plank.receiveShadow = true;
          centerDeck.add(plank);
        }
        centerDeck.visible = !b.initiallyBroken;
        this.woodenBridgeDeck = centerDeck;
        bg.add(centerDeck);
      }

      this.group.add(bg);
    }
  }

  private buildAvalancheDebris(): void {
    if (this.region.avalancheZones.length === 0) return;
    const g = new THREE.Group();
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.92, metalness: 0.02 });
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.9 });

    for (const az of this.region.avalancheZones) {
      const baseH = this.getSurfaceInfoAt(az.x, az.z).height - 0.5;
      for (let i = 0; i < 14; i++) {
        const ang = (i / 14) * Math.PI * 2;
        const r = (i % 3) * 2.1;
        const mound = new THREE.Mesh(
          new THREE.DodecahedronGeometry(1.4 + (i % 4) * 0.45, 1),
          i % 4 === 0 ? rockMat : snowMat,
        );
        mound.position.set(az.x + Math.cos(ang) * r, baseH + 0.55, az.z + Math.sin(ang) * r);
        mound.scale.set(1.4, 0.65, 1.2);
        mound.castShadow = true;
        mound.receiveShadow = true;
        g.add(mound);
      }
    }
    this.avalancheGroup = g;
    this.group.add(g);
  }

  private buildStrandedVehicle(): void {
    const rescueStage = this.region.stages.find((s) => s.actionType === 'winch_rescue');
    if (!rescueStage) return;

    const g = new THREE.Group();
    const sx = rescueStage.targetX + 5.5;
    const sz = rescueStage.targetZ - 2.0;
    const sy = this.getSurfaceInfoAt(sx, sz).height;
    this.strandedPos.set(sx, sy, sz);
    g.position.copy(this.strandedPos);
    g.rotation.set(0.18, 0.85, -0.22); // Tilted stuck in snowbank/mud/ledge

    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.55, metalness: 0.3 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.75, 4.4), bodyMat);
    chassis.position.y = 0.75;
    chassis.castShadow = true;
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.9, 2.0), bodyMat);
    cab.position.set(0, 1.45, 0.4);
    cab.castShadow = true;
    g.add(chassis, cab);

    for (const wx of [-1.0, 1.0]) {
      for (const wz of [1.4, -1.4]) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.38, 16), darkMat);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(wx, 0.48, wz);
        g.add(wheel);
      }
    }

    // Hazard amber beacon
    const beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.14, 0.22, 10),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 1.8 }),
    );
    beacon.position.set(0, 2.02, 0.4);
    g.add(beacon);

    this.strandedVehicleGroup = g;
    this.group.add(g);
  }

  private buildDestinationLandmark(): void {
    const lastStage = this.region.stages[this.region.stages.length - 1];
    if (!lastStage) return;
    const g = new THREE.Group();
    const x = lastStage.targetX;
    const z = lastStage.targetZ - 9;
    const y = this.getSurfaceInfoAt(x, z).height;
    g.position.set(x, y, z);

    const wallMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7, metalness: 0.35 });
    const orangeMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.45, metalness: 0.3 });

    // Station / Powerhouse building
    const building = new THREE.Mesh(new THREE.BoxGeometry(12, 5.5, 8), wallMat);
    building.position.y = 2.75;
    building.castShadow = true;
    building.receiveShadow = true;
    g.add(building);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.5, 8.2), orangeMat);
    trim.position.y = 5.2;
    g.add(trim);

    if (this.region.hasCableCar) {
      // Cable car pylon & suspended gondola
      const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.55, 16, 8), wallMat);
      pylon.position.set(-7, 8, 2);
      g.add(pylon);
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.2, 3.2), orangeMat);
      cabin.position.set(-7, 11.5, 4);
      g.add(cabin);
    }

    const stationLight = new THREE.PointLight(0xfde68a, 24, 30, 1.5);
    stationLight.position.set(0, 5.5, 5.5);
    g.add(stationLight);

    this.group.add(g);
  }

  private buildAnchors(): void {
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x3f2e21, roughness: 0.92 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x1e3a2f, roughness: 0.88 });
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.88 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.85 });

    for (const a of this.region.anchors) {
      const ag = new THREE.Group();
      const y = this.getSurfaceInfoAt(a.x, a.z).height;
      ag.position.set(a.x, y, a.z);

      if (a.kind === 'pine_tree') {
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.48, 4.5, 10), woodMat);
        trunk.position.y = 2.25;
        trunk.castShadow = true;
        ag.add(trunk);
        for (let k = 0; k < 3; k++) {
          const cone = new THREE.Mesh(new THREE.ConeGeometry(2.1 - k * 0.45, 2.8, 9), leafMat);
          cone.position.y = 3.6 + k * 1.7;
          cone.castShadow = true;
          ag.add(cone);
        }
      } else if (a.kind === 'boulder') {
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1.5, 1), rockMat);
        rock.position.y = 0.85;
        rock.scale.set(1.2, 0.9, 1.1);
        rock.castShadow = true;
        rock.receiveShadow = true;
        ag.add(rock);
      } else {
        const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 3.2, 10), steelMat);
        pylon.position.y = 1.6;
        pylon.castShadow = true;
        ag.add(pylon);
      }

      // Steel winch shackle collar
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.08, 8, 20), this.anchorRingMat);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 1.15;
      ag.add(collar);

      this.anchorVisuals.set(a.id, ag);
      this.group.add(ag);
    }
  }

  public getNearestAnchor(x: number, z: number, maxDist: number): AnchorPointData | null {
    let best: AnchorPointData | null = null;
    let bestD = maxDist;
    for (const a of this.region.anchors) {
      const d = Math.hypot(a.x - x, a.z - z);
      if (d < bestD) {
        bestD = d;
        best = a;
      }
    }
    return best;
  }

  public getAnchorWorldPos(anchorId: string): THREE.Vector3 | null {
    const g = this.anchorVisuals.get(anchorId);
    if (!g) return null;
    return new THREE.Vector3(g.position.x, g.position.y + 1.15, g.position.z);
  }

  private buildInstancedFoliageAndBoulders(): void {
    // Deterministic placed pine grove & mountain boulders outside the road corridor
    const treePositions: { x: number; y: number; z: number; s: number }[] = [];
    const rockPositions: { x: number; y: number; z: number; s: number; rot: number }[] = [];

    for (let i = 0; i < 160; i++) {
      const gx = ((i * 37) % 200) - 100;
      const gz = ((i * 61) % 200) - 100;
      const road = this.nearestRoadPoint(gx, gz);
      if (road.dist < 10.5) continue;
      if (this.region.hasRiver && this.region.riverZCenter !== undefined && Math.abs(gz - this.region.riverZCenter) < 13) continue;
      const y = this.getSurfaceInfoAt(gx, gz).height;
      const scale = 0.85 + ((i * 13) % 30) / 100;
      if (i % 3 === 0 || this.region.id === 'kapuzbasi_selale') {
        rockPositions.push({ x: gx, y, z: gz, s: scale * 1.1, rot: (i * 0.7) % Math.PI });
      } else {
        treePositions.push({ x: gx, y, z: gz, s: scale });
      }
    }

    if (treePositions.length > 0) {
      const trunkGeo = new THREE.CylinderGeometry(0.24, 0.36, 3.6, 7);
      trunkGeo.translate(0, 1.8, 0);
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3b2a1e, roughness: 0.92 });
      const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);

      const canopyGeo = new THREE.ConeGeometry(1.75, 5.2, 8);
      canopyGeo.translate(0, 4.8, 0);
      const canopyMat = new THREE.MeshStandardMaterial({
        color: this.region.baseSurface === 'snow' ? 0x263f38 : 0x1e3f2b,
        roughness: 0.88,
      });
      const canopyInst = new THREE.InstancedMesh(canopyGeo, canopyMat, treePositions.length);

      const dummy = new THREE.Object3D();
      const tint = new THREE.Color();
      treePositions.forEach((tp, idx) => {
        dummy.position.set(tp.x, tp.y, tp.z);
        dummy.scale.setScalar(tp.s);
        dummy.rotation.set(0, idx * 0.8, 0);
        dummy.updateMatrix();
        trunkInst.setMatrixAt(idx, dummy.matrix);
        canopyInst.setMatrixAt(idx, dummy.matrix);
        tint.setHSL(0.38, 0.32, 0.16 + (idx % 5) * 0.025);
        canopyInst.setColorAt(idx, tint);
      });
      trunkInst.instanceMatrix.needsUpdate = true;
      canopyInst.instanceMatrix.needsUpdate = true;
      if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;
      trunkInst.computeBoundingSphere();
      canopyInst.computeBoundingSphere();
      canopyInst.castShadow = true;
      this.group.add(trunkInst, canopyInst);
    }

    if (rockPositions.length > 0) {
      const rockGeo = new THREE.DodecahedronGeometry(1.3, 1);
      const rockMat = new THREE.MeshStandardMaterial({ color: 0x525860, roughness: 0.9 });
      const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockPositions.length);
      const dummy = new THREE.Object3D();
      const tint = new THREE.Color();
      rockPositions.forEach((rp, idx) => {
        dummy.position.set(rp.x, rp.y + 0.45 * rp.s, rp.z);
        dummy.scale.set(rp.s * 1.2, rp.s * 0.85, rp.s);
        dummy.rotation.set(rp.rot * 0.3, rp.rot, 0);
        dummy.updateMatrix();
        rockInst.setMatrixAt(idx, dummy.matrix);
        tint.setScalar(0.75 + (idx % 4) * 0.08);
        rockInst.setColorAt(idx, tint);
      });
      rockInst.instanceMatrix.needsUpdate = true;
      if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
      rockInst.computeBoundingSphere();
      rockInst.castShadow = true;
      rockInst.receiveShadow = true;
      this.group.add(rockInst);
    }
  }

  public dispose(): void {
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  }
}
