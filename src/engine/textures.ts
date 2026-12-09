import * as THREE from 'three';
import { RegionDefinition } from '../types/game';

/**
 * Generates all surface textures, tire treads, rescue decals, analog dials,
 * windshield snow/mud splatter overlay, and the live diegetic Topographic GPS Tablet.
 * Enforces SRGBColorSpace on color maps and max anisotropy.
 */

export function createTireTreadTexture(
  mode: 'all_terrain' | 'deep_mud_snow' | 'chained_ice',
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#14171a';
  ctx.fillRect(0, 0, 256, 256);

  const rows = mode === 'deep_mud_snow' ? 10 : 14;
  const rowH = 256 / rows;

  for (let i = 0; i < rows; i++) {
    const y = i * rowH;
    // Deep chevron lugs
    ctx.fillStyle = '#252a30';
    ctx.beginPath();
    ctx.moveTo(14, y + 4);
    ctx.lineTo(118, y + rowH * 0.45);
    ctx.lineTo(118, y + rowH * 0.85);
    ctx.lineTo(14, y + rowH * 0.42);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(242, y + 4);
    ctx.lineTo(138, y + rowH * 0.45);
    ctx.lineTo(138, y + rowH * 0.85);
    ctx.lineTo(242, y + rowH * 0.42);
    ctx.closePath();
    ctx.fill();

    // Mud / snow packed in grooves
    if (mode === 'deep_mud_snow') {
      ctx.fillStyle = 'rgba(78, 60, 44, 0.35)';
      ctx.fillRect(118, y + 2, 20, rowH - 4);
    }

    // Steel ice chains
    if (mode === 'chained_ice') {
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(8, y + rowH * 0.5);
      ctx.lineTo(248, y + rowH * 0.5);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 3);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createRescueLiveryTexture(
  vehicleName: string,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Rescue orange base with brushed dark anthracite stripe
  ctx.fillStyle = '#c84b14';
  ctx.fillRect(0, 0, 512, 256);

  ctx.fillStyle = '#1b2026';
  ctx.fillRect(0, 148, 512, 108);

  // High-visibility alpine reflective chevron stripe
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, 134, 512, 14);

  // Diagonal hazard chevrons
  ctx.fillStyle = '#111418';
  for (let x = -40; x < 540; x += 36) {
    ctx.beginPath();
    ctx.moveTo(x, 134);
    ctx.lineTo(x + 16, 134);
    ctx.lineTo(x + 4, 148);
    ctx.lineTo(x - 12, 148);
    ctx.closePath();
    ctx.fill();
  }

  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 26px "Barlow Condensed", sans-serif';
  ctx.fillText('ERCİYES DAĞ KURTARMA VE LOJİSTİK ÜSSÜ', 26, 62);

  ctx.fillStyle = '#fed7aa';
  ctx.font = '600 18px "JetBrains Mono", monospace';
  ctx.fillText('BAŞ KAPTAN: ENES ÖZTÜRK', 26, 98);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 17px "JetBrains Mono", monospace';
  ctx.fillText(vehicleName.toUpperCase(), 26, 198);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createAnalogGaugeFace(
  title: string,
  unit: string,
  maxValue: number,
  step: number,
  redZoneFrom: number,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0c1015';
  ctx.fillRect(0, 0, 256, 256);

  // Bezel ring
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(128, 128, 118, 0, Math.PI * 2);
  ctx.stroke();

  const startAngle = Math.PI * 0.75;
  const endAngle = Math.PI * 2.25;
  const span = endAngle - startAngle;

  // Red zone arc
  const redStart = startAngle + (redZoneFrom / maxValue) * span;
  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(128, 128, 96, redStart, endAngle);
  ctx.stroke();

  // Ticks and numerals
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let v = 0; v <= maxValue; v += step) {
    const t = v / maxValue;
    const ang = startAngle + t * span;
    const cos = Math.cos(ang);
    const sin = Math.sin(ang);

    ctx.strokeStyle = v >= redZoneFrom ? '#f87171' : '#e2e8f0';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(128 + cos * 88, 128 + sin * 88);
    ctx.lineTo(128 + cos * 105, 128 + sin * 105);
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 18px "JetBrains Mono", monospace';
    ctx.fillText(String(v), 128 + cos * 68, 128 + sin * 68);
  }

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 15px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(title, 128, 166);
  ctx.fillStyle = '#f59e0b';
  ctx.font = '600 13px "JetBrains Mono", monospace';
  ctx.fillText(unit, 128, 188);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export class WindshieldSplatterCanvas {
  public readonly canvas: HTMLCanvasElement;
  public readonly texture: THREE.CanvasTexture;
  private ctx: CanvasRenderingContext2D;
  private drops: { x: number; y: number; r: number; mud: boolean; alpha: number }[] = [];
  private maxDrops = 90;

  constructor(maxAnisotropy: number) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 512;
    this.canvas.height = 256;
    this.ctx = this.canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = maxAnisotropy;
    this.redraw();
  }

  public addSplatter(isMud: boolean, intensity: number): void {
    if (this.drops.length >= this.maxDrops) {
      this.drops.shift();
    }
    if (Math.random() > intensity) return;
    this.drops.push({
      x: Math.random() * 512,
      y: Math.random() * 256,
      r: isMud ? 6 + Math.random() * 14 : 3 + Math.random() * 8,
      mud: isMud,
      alpha: isMud ? 0.65 : 0.45,
    });
    this.redraw();
  }

  public wipeArc(wiperPhase: number): void {
    // Clear drops swept by twin wiper arcs
    const leftPivotX = 140;
    const rightPivotX = 372;
    const pivotY = 252;
    const bladeLen = 195;
    const wipeAngle = -Math.PI * 0.15 - wiperPhase * Math.PI * 0.7;

    const prevCount = this.drops.length;
    this.drops = this.drops.filter((d) => {
      const checkPivot = (px: number) => {
        const dx = d.x - px;
        const dy = d.y - pivotY;
        const dist = Math.hypot(dx, dy);
        if (dist > bladeLen || dist < 24) return false;
        const ang = Math.atan2(dy, dx);
        return Math.abs(ang - wipeAngle) < 0.22;
      };
      return !(checkPivot(leftPivotX) || checkPivot(rightPivotX));
    });

    if (this.drops.length !== prevCount) {
      this.redraw();
    }
  }

  public clearAll(): void {
    this.drops = [];
    this.redraw();
  }

  private redraw(): void {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, 512, 256);

    // Subtle frosted border vignette on windshield
    const grad = ctx.createRadialGradient(256, 130, 120, 256, 130, 280);
    grad.addColorStop(0, 'rgba(220, 235, 250, 0.03)');
    grad.addColorStop(1, 'rgba(200, 225, 245, 0.22)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 256);

    for (const d of this.drops) {
      ctx.fillStyle = d.mud
        ? `rgba(74, 52, 34, ${d.alpha})`
        : `rgba(226, 238, 250, ${d.alpha})`;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
    }

    this.texture.needsUpdate = true;
  }
}

export class TopographicTabletRenderer {
  public readonly canvas: HTMLCanvasElement;
  public readonly texture: THREE.CanvasTexture;
  private ctx: CanvasRenderingContext2D;

  constructor(maxAnisotropy: number) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 512;
    this.canvas.height = 320;
    this.ctx = this.canvas.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = maxAnisotropy;
  }

  public update(params: {
    region: RegionDefinition;
    vehicleX: number;
    vehicleZ: number;
    vehicleHeading: number;
    targetX: number;
    targetZ: number;
    stageTitle: string;
    altitudeMeters: number;
  }): void {
    const ctx = this.ctx;
    const w = 512;
    const h = 320;

    // Dark rugged military-alpine tablet display
    ctx.fillStyle = '#091318';
    ctx.fillRect(0, 0, w, h);

    // Topographic grid lines
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.1)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= w; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y <= h; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Map world [-115..115] -> screen
    const mapX = (wx: number) => w * 0.5 + wx * 2.1;
    const mapY = (wz: number) => h * 0.5 + wz * 1.3;

    // Topographic contour rings
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.16)';
    ctx.lineWidth = 1.2;
    for (let r = 30; r <= 150; r += 26) {
      ctx.beginPath();
      ctx.ellipse(w * 0.52, h * 0.36, r * 1.4, r * 0.85, 0.25, 0, Math.PI * 2);
      ctx.stroke();
    }

    // River overlay if present
    if (params.region.hasRiver && params.region.riverZCenter !== undefined) {
      const rz = mapY(params.region.riverZCenter);
      ctx.fillStyle = 'rgba(14, 116, 144, 0.45)';
      ctx.fillRect(0, rz - 12, w, 24);
    }

    // Handcrafted road spline
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    params.region.roadWaypoints.forEach(([rx, rz], i) => {
      const sx = mapX(rx);
      const sy = mapY(rz);
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    });
    ctx.stroke();

    // Anchor points
    for (const a of params.region.anchors) {
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(mapX(a.x) - 3, mapY(a.z) - 3, 6, 6);
    }

    // Active Objective Target
    const tx = mapX(params.targetX);
    const ty = mapY(params.targetZ);
    ctx.strokeStyle = '#22c55e';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(tx, ty, 11, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.arc(tx, ty, 4, 0, Math.PI * 2);
    ctx.fill();

    // Vehicle Arrow
    const vx = mapX(params.vehicleX);
    const vy = mapY(params.vehicleZ);
    ctx.save();
    ctx.translate(vx, vy);
    ctx.rotate(-params.vehicleHeading + Math.PI);
    ctx.fillStyle = '#fb923c';
    ctx.beginPath();
    ctx.moveTo(0, -11);
    ctx.lineTo(8, 8);
    ctx.lineTo(0, 4);
    ctx.lineTo(-8, 8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Diegetic header strip inside tablet
    ctx.fillStyle = 'rgba(8, 15, 22, 0.9)';
    ctx.fillRect(0, 0, w, 38);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 14px "JetBrains Mono", monospace';
    ctx.fillText(`TOPO-GPS · ${params.region.name.toUpperCase()}`, 12, 23);

    // Bottom info strip inside tablet
    ctx.fillStyle = 'rgba(8, 15, 22, 0.9)';
    ctx.fillRect(0, h - 38, w, 38);
    ctx.fillStyle = '#f59e0b';
    ctx.font = '600 13px "JetBrains Mono", monospace';
    ctx.fillText(`HEDEF: ${params.stageTitle.slice(0, 36)}`, 12, h - 14);
    ctx.fillStyle = '#94a3b8';
    ctx.textAlign = 'right';
    ctx.fillText(`${Math.round(params.altitudeMeters)} m`, w - 12, h - 14);
    ctx.textAlign = 'left';

    this.texture.needsUpdate = true;
  }
}

export function createTerrainSurfaceTexture(
  baseSurface: RegionDefinition['baseSurface'],
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const baseColor =
    baseSurface === 'snow'
      ? '#c8d6e5'
      : baseSurface === 'mud'
        ? '#493829'
        : baseSurface === 'ice'
          ? '#64748b'
          : '#5a554c';

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle sculpted micro-grit
  for (let i = 0; i < 4500; i++) {
    const x = (Math.sin(i * 12.9898) * 0.5 + 0.5) * 512;
    const y = (Math.cos(i * 78.233) * 0.5 + 0.5) * 512;
    const shade = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
    ctx.fillStyle = shade;
    ctx.fillRect(x, y, 3, 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(22, 22);
  tex.anisotropy = maxAnisotropy;
  return tex;
}
