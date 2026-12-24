import * as THREE from 'three';
import type { CraftStyle } from '../types/game';
import type { MapDefinition, TileTextureStyle } from './maps';

let cachedTravertine: THREE.CanvasTexture | null = null;
let cachedSeating: THREE.CanvasTexture | null = null;
let cachedCenterMedallion: THREE.CanvasTexture | null = null;
let cachedMoltenCracks: THREE.CanvasTexture | null = null;
let cachedCloudSprite: THREE.CanvasTexture | null = null;
let cachedSoftGlow: THREE.CanvasTexture | null = null;
let cachedContactShadow: THREE.CanvasTexture | null = null;
let cachedGroundSigil: THREE.CanvasTexture | null = null;

const cachedMapTiles = new Map<TileTextureStyle, THREE.CanvasTexture>();
const cachedMapTileEmissive = new Map<TileTextureStyle, THREE.CanvasTexture>();
const cachedMapTileSides = new Map<TileTextureStyle, THREE.CanvasTexture>();
const cachedCraftHulls = new Map<CraftStyle, THREE.CanvasTexture>();

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function drawHexPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, radius: number): void {
  ctx.beginPath();
  for (let i = 0; i <= 6; i++) {
    const a = (i / 6) * Math.PI * 2 - Math.PI / 6;
    const px = cx + Math.cos(a) * radius;
    const py = cy + Math.sin(a) * radius;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
}

/**
 * Weathered Roman travertine ashlar masonry texture for Sky Colosseum.
 */
export function getTravertineTexture(): THREE.CanvasTexture {
  if (cachedTravertine) return cachedTravertine;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rng = mulberry32(42071);

  ctx.fillStyle = '#c8b698';
  ctx.fillRect(0, 0, size, size);

  const rows = 8;
  const rowH = size / rows;
  const shades = ['#dac9ac', '#ccb896', '#bea784', '#e0d2b8', '#b59d7a', '#d2c0a0'];

  for (let r = 0; r < rows; r++) {
    const cols = 4;
    const colW = size / cols;
    const offset = (r % 2) * (colW * 0.5);
    const y = r * rowH;

    for (let c = -1; c <= cols; c++) {
      const x = c * colW + offset;
      ctx.fillStyle = shades[Math.floor(rng() * shades.length)];
      ctx.fillRect(x + 1.5, y + 1.5, colW - 3, rowH - 3);

      const g = ctx.createLinearGradient(x, y, x, y + rowH);
      g.addColorStop(0, 'rgba(255,248,232,0.22)');
      g.addColorStop(0.22, 'rgba(255,248,232,0.03)');
      g.addColorStop(0.82, 'rgba(58,42,26,0.08)');
      g.addColorStop(1, 'rgba(44,30,16,0.28)');
      ctx.fillStyle = g;
      ctx.fillRect(x + 1.5, y + 1.5, colW - 3, rowH - 3);
    }

    ctx.fillStyle = 'rgba(56, 41, 25, 0.58)';
    ctx.fillRect(0, y, size, 2.2);
  }

  for (let r = 0; r < rows; r++) {
    const cols = 4;
    const colW = size / cols;
    const offset = (r % 2) * (colW * 0.5);
    const y = r * rowH;
    for (let c = 0; c <= cols; c++) {
      const x = (c * colW + offset) % size;
      ctx.fillStyle = 'rgba(56, 41, 25, 0.45)';
      ctx.fillRect(x, y, 2, rowH);
    }
  }

  for (let i = 0; i < 850; i++) {
    const px = rng() * size;
    const py = rng() * size;
    const pw = 1.5 + rng() * 10;
    const ph = 1 + rng() * 1.8;
    ctx.fillStyle =
      rng() < 0.65
        ? `rgba(74, 56, 36, ${0.07 + rng() * 0.14})`
        : `rgba(252, 244, 230, ${0.06 + rng() * 0.12})`;
    ctx.fillRect(px, py, pw, ph);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  cachedTravertine = tex;
  return tex;
}

/**
 * Stepped amphitheater cavea seating texture with baked bench shadows & crevice AO.
 */
export function getCaveaSeatingTexture(): THREE.CanvasTexture {
  if (cachedSeating) return cachedSeating;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rng = mulberry32(7331);

  const bands = 8;
  const bh = size / bands;
  for (let i = 0; i < bands; i++) {
    const y = i * bh;
    const g = ctx.createLinearGradient(0, y, 0, y + bh);
    g.addColorStop(0.0, '#e5d6bc');
    g.addColorStop(0.44, '#d3c1a2');
    g.addColorStop(0.48, '#6e5a44');
    g.addColorStop(0.84, '#9a8468');
    g.addColorStop(1.0, '#4f3e2d');
    ctx.fillStyle = g;
    ctx.fillRect(0, y, size, bh);

    ctx.fillStyle = 'rgba(48, 36, 24, 0.4)';
    for (let x = (i % 2) * 16; x < size; x += 32) {
      ctx.fillRect(x, y, 1.5, bh);
    }
  }

  for (let i = 0; i < 600; i++) {
    ctx.fillStyle = rng() > 0.5 ? 'rgba(255,248,236,0.08)' : 'rgba(54,40,26,0.1)';
    ctx.fillRect(rng() * size, rng() * size, 2 + rng() * 7, 1.5);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(22, 2);
  tex.anisotropy = 4;
  cachedSeating = tex;
  return tex;
}

/**
 * Procedural top-face canvas texture tailored to each of the 5 map themes.
 */
export function getMapTileTexture(style: TileTextureStyle): THREE.CanvasTexture {
  const existing = cachedMapTiles.get(style);
  if (existing) return existing;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  if (style === 'solar_alloy') {
    const rng = mulberry32(1103);
    ctx.fillStyle = '#e2dbd3';
    ctx.fillRect(0, 0, size, size);

    // Fine brushed metal sheen streaks
    for (let y = 0; y < size; y += 2) {
      ctx.fillStyle =
        rng() > 0.5 ? 'rgba(255,250,242,0.07)' : 'rgba(58,42,68,0.06)';
      ctx.fillRect(0, y, size, 1.5);
    }

    // Precision hex-grid metal plating seams + golden solar inlay ring
    ctx.strokeStyle = 'rgba(48, 34, 58, 0.34)';
    ctx.lineWidth = 3;
    drawHexPath(ctx, cx, cy, size * 0.42);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 206, 128, 0.65)';
    ctx.lineWidth = 2.4;
    drawHexPath(ctx, cx, cy, size * 0.3);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(48, 34, 58, 0.25)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 - Math.PI / 6;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * size * 0.3, cy + Math.sin(a) * size * 0.3);
      ctx.lineTo(cx + Math.cos(a) * size * 0.48, cy + Math.sin(a) * size * 0.48);
      ctx.stroke();
    }
  } else if (style === 'cyber_circuit') {
    const rng = mulberry32(2077);
    ctx.fillStyle = '#bcc6db';
    ctx.fillRect(0, 0, size, size);

    // Dark high-tech carbon hex grid micro-cells
    ctx.strokeStyle = 'rgba(20, 26, 48, 0.35)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < size; i += 16) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }

    // Luminous circuit board traces & microchip nodes
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.72)';
    ctx.lineWidth = 2.5;
    drawHexPath(ctx, cx, cy, size * 0.42);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 62, 184, 0.58)';
    ctx.lineWidth = 2;
    drawHexPath(ctx, cx, cy, size * 0.26);
    ctx.stroke();

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 - Math.PI / 6;
      const x1 = cx + Math.cos(a) * size * 0.26;
      const y1 = cy + Math.sin(a) * size * 0.26;
      const x2 = cx + Math.cos(a) * size * 0.42;
      const y2 = cy + Math.sin(a) * size * 0.42;
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(0,240,255,0.72)' : 'rgba(255,62,184,0.65)';
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      ctx.fillStyle = '#e0fbff';
      ctx.beginPath();
      ctx.arc(x1, y1, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Random crisp PCB traces
    ctx.strokeStyle = 'rgba(0, 230, 255, 0.32)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 12; i++) {
      const sx = 40 + rng() * 176;
      const sy = 40 + rng() * 176;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + (rng() > 0.5 ? 24 : -24), sy);
      ctx.lineTo(sx + (rng() > 0.5 ? 24 : -24), sy + (rng() > 0.5 ? 20 : -20));
      ctx.stroke();
    }
  } else if (style === 'glacial_ice') {
    const rng = mulberry32(31415);
    ctx.fillStyle = '#e2f4fa';
    ctx.fillRect(0, 0, size, size);

    // Frosted crystalline facets & snowy specular mottling
    for (let i = 0; i < 650; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const r = 2 + rng() * 9;
      ctx.fillStyle =
        rng() > 0.45
          ? `rgba(255,255,255,${0.08 + rng() * 0.14})`
          : `rgba(74,148,186,${0.06 + rng() * 0.12})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crisp crystalline frost fractures radiating from ice facets
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 10; i++) {
      let x = cx + (rng() - 0.5) * 90;
      let y = cy + (rng() - 0.5) * 90;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let s = 0; s < 3; s++) {
        x += (rng() - 0.5) * 44;
        y += (rng() - 0.5) * 44;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // Deep sapphire ice-ridge bevel outline
    ctx.strokeStyle = 'rgba(54, 126, 168, 0.42)';
    ctx.lineWidth = 3.2;
    drawHexPath(ctx, cx, cy, size * 0.42);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.lineWidth = 2;
    drawHexPath(ctx, cx, cy, size * 0.28);
    ctx.stroke();
  } else if (style === 'volcanic_obsidian') {
    const rng = mulberry32(6661);
    ctx.fillStyle = '#b4aba8';
    ctx.fillRect(0, 0, size, size);

    // Porous volcanic basalt grain
    for (let i = 0; i < 1200; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const r = 1 + rng() * 4.5;
      ctx.fillStyle =
        rng() > 0.55
          ? `rgba(22,16,15,${0.12 + rng() * 0.16})`
          : `rgba(195,175,160,${0.05 + rng() * 0.08})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Faint glowing forge heat veins etched into dark obsidian
    ctx.strokeStyle = 'rgba(255, 118, 36, 0.42)';
    ctx.lineWidth = 2.2;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 26, cy + Math.sin(a) * 26);
      ctx.lineTo(cx + Math.cos(a + 0.14) * 70, cy + Math.sin(a + 0.14) * 70);
      ctx.lineTo(cx + Math.cos(a - 0.08) * 108, cy + Math.sin(a - 0.08) * 108);
      ctx.stroke();
    }

    // Riveted forged-iron hex frame
    ctx.strokeStyle = 'rgba(26, 20, 18, 0.6)';
    ctx.lineWidth = 4;
    drawHexPath(ctx, cx, cy, size * 0.42);
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 190, 110, 0.5)';
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 - Math.PI / 6;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * size * 0.36, cy + Math.sin(a) * size * 0.36, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // roman_stone
    const rng = mulberry32(99173);
    ctx.fillStyle = '#dbd5c9';
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 1000; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const r = 1 + rng() * 4.8;
      ctx.fillStyle =
        rng() > 0.5
          ? `rgba(255,252,245,${0.05 + rng() * 0.08})`
          : `rgba(40,36,32,${0.06 + rng() * 0.11})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    const radGrad = ctx.createRadialGradient(cx, cy, size * 0.12, cx, cy, size * 0.52);
    radGrad.addColorStop(0, 'rgba(255,250,240,0.08)');
    radGrad.addColorStop(0.72, 'rgba(0,0,0,0)');
    radGrad.addColorStop(1, 'rgba(20,16,12,0.36)');
    ctx.fillStyle = radGrad;
    ctx.fillRect(0, 0, size, size);

    for (const [rad, alpha, lw] of [
      [size * 0.42, 0.4, 3.2],
      [size * 0.27, 0.26, 2.0],
    ] as const) {
      ctx.strokeStyle = `rgba(42, 36, 28, ${alpha})`;
      ctx.lineWidth = lw;
      drawHexPath(ctx, cx, cy, rad);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cachedMapTiles.set(style, tex);
  return tex;
}

/**
 * Lightweight emissiveMap texture for hex arena tiles: draws glowing neon hex edge-lines,
 * subtle circuit traces, and corner micro-nodes on pure black so only the neon grid glows
 * and catches selective bloom with zero extra draw calls!
 */
export function getTileEmissiveGridTexture(style: TileTextureStyle): THREE.CanvasTexture {
  const existing = cachedMapTileEmissive.get(style);
  if (existing) return existing;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  // Black base = non-emissive dark asphalt/obsidian
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, size, size);

  // Subtle interior cyber micro-grid
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 1.25;
  const step = style === 'cyber_circuit' ? 24 : 32;
  for (let i = step; i < size; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 22);
    ctx.lineTo(i, size - 22);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(22, i);
    ctx.lineTo(size - 22, i);
    ctx.stroke();
  }

  // Crisp glowing outer hex perimeter border
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.lineWidth = 5.5;
  drawHexPath(ctx, cx, cy, size * 0.435);
  ctx.stroke();

  // Inner concentric hex accent circuit ring
  ctx.strokeStyle = style === 'cyber_circuit' ? 'rgba(255, 255, 255, 0.65)' : 'rgba(255, 255, 255, 0.42)';
  ctx.lineWidth = 2.4;
  drawHexPath(ctx, cx, cy, size * 0.28);
  ctx.stroke();

  // Radial circuit traces & luminous corner nodes
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 2.0;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 - Math.PI / 6;
    const x1 = cx + Math.cos(a) * size * 0.28;
    const y1 = cy + Math.sin(a) * size * 0.28;
    const x2 = cx + Math.cos(a) * size * 0.435;
    const y2 = cy + Math.sin(a) * size * 0.435;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x1, y1, 3.6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Extra style-specific emissive detail (cracked magma veins / cyber PCB / frost shards)
  if (style === 'volcanic_obsidian') {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.lineWidth = 2.6;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.26;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 18, cy + Math.sin(a) * 18);
      ctx.lineTo(cx + Math.cos(a + 0.16) * 66, cy + Math.sin(a + 0.16) * 66);
      ctx.lineTo(cx + Math.cos(a - 0.08) * 102, cy + Math.sin(a - 0.08) * 102);
      ctx.stroke();
    }
  } else if (style === 'cyber_circuit') {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(cx, cy, size * 0.11, 0, Math.PI * 2);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cachedMapTileEmissive.set(style, tex);
  return tex;
}

/**
 * Themed vertical monolith side texture for falling hex blocks.
 */
export function getMapTileSideTexture(style: TileTextureStyle): THREE.CanvasTexture {
  const existing = cachedMapTileSides.get(style);
  if (existing) return existing;

  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, 0, size);
  if (style === 'cyber_circuit') {
    g.addColorStop(0, '#36446b');
    g.addColorStop(0.5, '#1d223d');
    g.addColorStop(1, '#0d1024');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = 'rgba(0, 240, 255, 0.7)';
    ctx.fillRect(0, 20, size, 4);
    ctx.fillStyle = 'rgba(255, 52, 168, 0.55)';
    ctx.fillRect(0, 86, size, 3);
  } else if (style === 'glacial_ice') {
    g.addColorStop(0, '#d8f3fc');
    g.addColorStop(0.45, '#8ac6de');
    g.addColorStop(1, '#3a6a8c');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 42);
    ctx.lineTo(54, 58);
    ctx.lineTo(128, 36);
    ctx.stroke();
  } else if (style === 'volcanic_obsidian') {
    g.addColorStop(0, '#5a4944');
    g.addColorStop(0.5, '#332928');
    g.addColorStop(1, '#1a1211');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = 'rgba(255, 112, 34, 0.72)';
    ctx.fillRect(14, 46, size - 28, 5);
    ctx.strokeStyle = 'rgba(20,16,15,0.65)';
    ctx.lineWidth = 4;
    ctx.strokeRect(8, 22, size - 16, 70);
  } else if (style === 'solar_alloy') {
    g.addColorStop(0, '#a88fa8');
    g.addColorStop(0.5, '#6b5375');
    g.addColorStop(1, '#362642');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = 'rgba(255, 202, 116, 0.65)';
    ctx.fillRect(0, 24, size, 4);
    ctx.strokeStyle = 'rgba(255, 168, 120, 0.45)';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(12, 38, size - 24, 42);
  } else {
    g.addColorStop(0.0, '#786e63');
    g.addColorStop(0.14, '#a69886');
    g.addColorStop(0.5, '#766d63');
    g.addColorStop(0.84, '#4c4640');
    g.addColorStop(1.0, '#2c2824');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = 'rgba(26,22,18,0.55)';
    ctx.fillRect(0, 18, size, 4);
    ctx.fillRect(0, 88, size, 4);
    ctx.strokeStyle = 'rgba(220,185,120,0.42)';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(10, 30, size - 20, 48);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(3, 1);
  cachedMapTileSides.set(style, tex);
  return tex;
}

/**
 * Vehicle hull procedural texture matched to each map's custom 3D vehicle archetype.
 */
export function getCraftHullTexture(style: CraftStyle): THREE.CanvasTexture {
  const existing = cachedCraftHulls.get(style);
  if (existing) return existing;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f2f4f7';
  ctx.fillRect(0, 0, size, size);

  if (style === 'cyber_speeder') {
    // High-contrast synthwave wireframe micro-grid & glowing neon data stripes
    ctx.strokeStyle = 'rgba(20, 26, 48, 0.48)';
    ctx.lineWidth = 2;
    for (let i = 0; i < size; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
    ctx.fillRect(118, 0, 20, size);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(size, size);
    ctx.moveTo(size, 0);
    ctx.lineTo(0, size);
    ctx.stroke();
  } else if (style === 'ice_breaker') {
    // Heavy bolted arctic armor plates with frosted white-blue wear
    const rng = mulberry32(8421);
    ctx.strokeStyle = 'rgba(32, 54, 78, 0.45)';
    ctx.lineWidth = 3;
    for (const pos of [64, 128, 192]) {
      ctx.beginPath();
      ctx.moveTo(0, pos);
      ctx.lineTo(size, pos);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
    for (let i = 0; i < 180; i++) {
      ctx.fillRect(rng() * size, rng() * size, 3 + rng() * 16, 1.8);
    }
    ctx.fillStyle = 'rgba(32, 48, 66, 0.45)';
    for (const y of [56, 72, 120, 136, 184, 200]) {
      for (let x = 20; x < size; x += 36) {
        ctx.beginPath();
        ctx.arc(x, y, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (style === 'magma_drifter') {
    // Industrial diamond-plate forged metal & hazard stripes
    ctx.strokeStyle = 'rgba(30, 22, 20, 0.45)';
    ctx.lineWidth = 2.5;
    for (let i = -size; i < size * 2; i += 22) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + size, size);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(36, 26, 22, 0.35)';
    ctx.fillRect(0, 114, size, 28);
    ctx.fillStyle = 'rgba(255, 198, 96, 0.42)';
    for (let x = 0; x < size; x += 28) {
      ctx.fillRect(x, 118, 14, 20);
    }
  } else {
    // hover_racer & sky_chariot: crisp aerospace panel seams + twin racing stripes
    ctx.strokeStyle = 'rgba(28, 34, 46, 0.38)';
    ctx.lineWidth = 2;
    for (const pos of [48, 128, 208]) {
      ctx.beginPath();
      ctx.moveTo(0, pos);
      ctx.lineTo(size, pos);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(pos, 0);
      ctx.lineTo(pos, size);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.fillRect(114, 0, 10, size);
    ctx.fillRect(132, 0, 10, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(0.65, 0.65);
  cachedCraftHulls.set(style, tex);
  return tex;
}

/**
 * Sharp, branching hairline incandescent magma/energy fissures for warning tiles.
 */
export function getMoltenCrackTexture(): THREE.CanvasTexture {
  if (cachedMoltenCracks) return cachedMoltenCracks;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rng = mulberry32(8088);

  ctx.clearRect(0, 0, size, size);

  const cx = size / 2;
  const cy = size / 2;

  ctx.strokeStyle = 'rgba(255, 200, 140, 0.9)';
  ctx.shadowColor = '#ff8822';
  ctx.shadowBlur = 10;
  ctx.lineWidth = 5;
  drawHexPath(ctx, cx, cy, size * 0.45);
  ctx.stroke();

  interface Segment {
    x0: number;
    y0: number;
    x1: number;
    y1: number;
    w: number;
  }
  const segs: Segment[] = [];

  const traceCrack = (x0: number, y0: number, angle: number, len: number, w: number, depth: number) => {
    const steps = depth === 0 ? 7 : 4;
    let x = x0;
    let y = y0;
    let a = angle;
    for (let s = 0; s < steps; s++) {
      a += (rng() - 0.5) * 0.78;
      const stepLen = (len / steps) * (0.75 + rng() * 0.5);
      const nx = x + Math.cos(a) * stepLen;
      const ny = y + Math.sin(a) * stepLen;
      segs.push({ x0: x, y0: y, x1: nx, y1: ny, w: w * (1 - (s / steps) * 0.45) });
      if (depth < 2 && s > 0 && rng() < 0.55) {
        const branchDir = rng() > 0.5 ? 1 : -1;
        traceCrack(nx, ny, a + branchDir * (0.45 + rng() * 0.5), len * 0.48, w * 0.55, depth + 1);
      }
      x = nx;
      y = ny;
    }
  };

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + (rng() - 0.5) * 0.35;
    traceCrack(cx + Math.cos(a) * 6, cy + Math.sin(a) * 6, a, 108, 3.0, 0);
  }

  ctx.lineCap = 'round';
  ctx.shadowColor = '#ffffff';
  ctx.shadowBlur = 10;
  ctx.strokeStyle = 'rgba(255, 220, 180, 0.85)';
  for (const seg of segs) {
    ctx.lineWidth = seg.w * 1.9;
    ctx.beginPath();
    ctx.moveTo(seg.x0, seg.y0);
    ctx.lineTo(seg.x1, seg.y1);
    ctx.stroke();
  }

  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#ffffff';
  for (const seg of segs) {
    ctx.lineWidth = Math.max(0.9, seg.w * 0.55);
    ctx.beginPath();
    ctx.moveTo(seg.x0, seg.y0);
    ctx.lineTo(seg.x1, seg.y1);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedMoltenCracks = tex;
  return tex;
}

export function getCenterMedallionTexture(): THREE.CanvasTexture {
  if (cachedCenterMedallion) return cachedCenterMedallion;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  ctx.fillStyle = '#3d3935';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#d4a657';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.4, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#ddd0b7';
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.34, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#c8953a';
  ctx.beginPath();
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const rad = i % 2 === 0 ? size * 0.31 : size * 0.13;
    const px = cx + Math.cos(a) * rad;
    const py = cy + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#252b36';
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.105, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#f2ca72';
  ctx.lineWidth = 4;
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cachedCenterMedallion = tex;
  return tex;
}

export function getCloudSpriteTexture(): THREE.CanvasTexture {
  if (cachedCloudSprite) return cachedCloudSprite;

  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const puffs = [
    { x: 64, y: 74, r: 44, top: 'rgba(255,244,230,0.55)', bot: 'rgba(150,165,190,0.42)' },
    { x: 36, y: 76, r: 32, top: 'rgba(255,244,230,0.5)', bot: 'rgba(150,165,190,0.38)' },
    { x: 92, y: 76, r: 32, top: 'rgba(255,244,230,0.5)', bot: 'rgba(150,165,190,0.36)' },
    { x: 52, y: 52, r: 34, top: 'rgba(255,250,240,0.68)', bot: 'rgba(225,215,205,0.3)' },
    { x: 78, y: 56, r: 30, top: 'rgba(255,250,240,0.62)', bot: 'rgba(220,210,200,0.28)' },
  ];

  for (const p of puffs) {
    const g = ctx.createRadialGradient(p.x, p.y - p.r * 0.25, p.r * 0.08, p.x, p.y, p.r);
    g.addColorStop(0, p.top);
    g.addColorStop(0.58, p.bot);
    g.addColorStop(1, 'rgba(180, 190, 210, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedCloudSprite = tex;
  return tex;
}

export function getSoftGlowTexture(): THREE.CanvasTexture {
  if (cachedSoftGlow) return cachedSoftGlow;

  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 31);
  g.addColorStop(0, 'rgba(255,255,255,1.0)');
  g.addColorStop(0.32, 'rgba(255,248,232,0.75)');
  g.addColorStop(0.7, 'rgba(255,230,190,0.2)');
  g.addColorStop(1, 'rgba(255,220,170,0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedSoftGlow = tex;
  return tex;
}

export function getContactShadowTexture(): THREE.CanvasTexture {
  if (cachedContactShadow) return cachedContactShadow;

  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  g.addColorStop(0, 'rgba(8, 10, 16, 0.78)');
  g.addColorStop(0.55, 'rgba(8, 10, 16, 0.38)');
  g.addColorStop(1, 'rgba(8, 10, 16, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  cachedContactShadow = tex;
  return tex;
}

export function getGroundSigilTexture(): THREE.CanvasTexture {
  if (cachedGroundSigil) return cachedGroundSigil;

  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = 64;

  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(c, c, 54, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(c, c, 42, 0, Math.PI * 2);
  ctx.stroke();

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(a) * 42, c + Math.sin(a) * 42);
    ctx.lineTo(c + Math.cos(a) * 54, c + Math.sin(a) * 54);
    ctx.stroke();
  }

  const g = ctx.createRadialGradient(c, c, 2, c, c, 56);
  g.addColorStop(0, 'rgba(255,255,255,0.28)');
  g.addColorStop(0.7, 'rgba(255,255,255,0.06)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(c, c, 56, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedGroundSigil = tex;
  return tex;
}

/**
 * Generates a map-specific PMREM reflection texture (caller owns and disposes on map switch!).
 */
export function createMapEnvMap(
  renderer: THREE.WebGLRenderer,
  mapDef: MapDefinition
): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();

  const envSkyGeo = new THREE.SphereGeometry(20, 16, 12);
  const envSkyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      uZenith: { value: new THREE.Color(mapDef.zenithColor) },
      uHorizon: { value: new THREE.Color(mapDef.horizonColor) },
      uGround: { value: new THREE.Color(mapDef.abyssDeepColor) },
      uSunCol: { value: new THREE.Color(mapDef.sunColor) },
      sunDir: { value: new THREE.Vector3(...mapDef.sunDir).normalize() },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uGround;
      uniform vec3 uSunCol;
      uniform vec3 sunDir;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 col = h >= 0.0
          ? mix(uHorizon, uZenith, pow(clamp(h, 0.0, 1.0), 0.5))
          : mix(uHorizon * 0.58, uGround, clamp(-h * 2.0, 0.0, 1.0));
        float sun = max(dot(d, sunDir), 0.0);
        col += uSunCol * (pow(sun, 10.0) * 1.1 + pow(sun, 110.0) * 4.5);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  envScene.add(new THREE.Mesh(envSkyGeo, envSkyMat));

  const rt = pmrem.fromScene(envScene, 0.04);
  envSkyGeo.dispose();
  envSkyMat.dispose();
  pmrem.dispose();
  return rt.texture;
}
