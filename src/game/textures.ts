import * as THREE from 'three';

let cachedTravertine: THREE.CanvasTexture | null = null;
let cachedSeating: THREE.CanvasTexture | null = null;
let cachedArenaTile: THREE.CanvasTexture | null = null;
let cachedTileSide: THREE.CanvasTexture | null = null;
let cachedCenterMedallion: THREE.CanvasTexture | null = null;
let cachedMoltenCracks: THREE.CanvasTexture | null = null;
let cachedCraftPanel: THREE.CanvasTexture | null = null;
let cachedCloudSprite: THREE.CanvasTexture | null = null;
let cachedSoftGlow: THREE.CanvasTexture | null = null;
let cachedContactShadow: THREE.CanvasTexture | null = null;
let cachedGroundSigil: THREE.CanvasTexture | null = null;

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

/**
 * Weathered Roman travertine / limestone ashlar masonry albedo with crisp block bevels & patina.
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

  for (let i = 0; i < 950; i++) {
    const px = rng() * size;
    const py = rng() * size;
    const pw = 1.5 + rng() * 10;
    const ph = 1 + rng() * 1.8;
    const dark = rng() < 0.65;
    ctx.fillStyle = dark
      ? `rgba(74, 56, 36, ${0.07 + rng() * 0.14})`
      : `rgba(252, 244, 230, ${0.06 + rng() * 0.12})`;
    ctx.fillRect(px, py, pw, ph);
  }

  for (let i = 0; i < 18; i++) {
    const sx = rng() * size;
    const sw = 4 + rng() * 12;
    const g = ctx.createLinearGradient(sx, 0, sx, size);
    g.addColorStop(0, 'rgba(56, 42, 28, 0.14)');
    g.addColorStop(0.5, 'rgba(56, 42, 28, 0.03)');
    g.addColorStop(1, 'rgba(56, 42, 28, 0.15)');
    ctx.fillStyle = g;
    ctx.fillRect(sx, 0, sw, size);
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

  for (let i = 0; i < 650; i++) {
    ctx.fillStyle =
      rng() > 0.5 ? 'rgba(255,248,236,0.08)' : 'rgba(54,40,26,0.1)';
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
 * Procedural carved stone texture for hex arena slab tops with edge crevice AO.
 */
export function getArenaTileTexture(): THREE.CanvasTexture {
  if (cachedArenaTile) return cachedArenaTile;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rng = mulberry32(99173);

  ctx.fillStyle = '#dbd5c9';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1100; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 1 + rng() * 5.0;
    ctx.fillStyle =
      rng() > 0.5
        ? `rgba(255,252,245,${0.05 + rng() * 0.08})`
        : `rgba(40,36,32,${0.06 + rng() * 0.11})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = 'rgba(46, 40, 34, 0.18)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    let x = rng() * size;
    let y = rng() * size;
    ctx.moveTo(x, y);
    for (let s = 0; s < 4; s++) {
      x += (rng() - 0.5) * 38;
      y += (rng() - 0.5) * 38;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  const cx = size / 2;
  const cy = size / 2;
  const radGrad = ctx.createRadialGradient(cx, cy, size * 0.12, cx, cy, size * 0.52);
  radGrad.addColorStop(0, 'rgba(255,250,240,0.08)');
  radGrad.addColorStop(0.72, 'rgba(0,0,0,0)');
  radGrad.addColorStop(1, 'rgba(20,16,12,0.38)');
  ctx.fillStyle = radGrad;
  ctx.fillRect(0, 0, size, size);

  for (const [rad, alpha, lw] of [
    [size * 0.42, 0.4, 3.2],
    [size * 0.27, 0.26, 2.0],
  ] as const) {
    ctx.strokeStyle = `rgba(42, 36, 28, ${alpha})`;
    ctx.lineWidth = lw;
    ctx.beginPath();
    for (let i = 0; i <= 6; i++) {
      const a = (i / 6) * Math.PI * 2 - Math.PI / 6;
      const px = cx + Math.cos(a) * rad;
      const py = cy + Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 248, 232, 0.24)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    for (let i = 0; i <= 6; i++) {
      const a = (i / 6) * Math.PI * 2 - Math.PI / 6;
      const px = cx + Math.cos(a) * (rad - 2.4);
      const py = cy + Math.sin(a) * (rad - 2.4);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cachedArenaTile = tex;
  return tex;
}

/**
 * Sculpted Roman masonry relief for the thick stone side faces of hex monoliths.
 */
export function getTileSideTexture(): THREE.CanvasTexture {
  if (cachedTileSide) return cachedTileSide;

  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, 0, size);
  g.addColorStop(0.0, '#786e63');
  g.addColorStop(0.14, '#a69886');
  g.addColorStop(0.5, '#766d63');
  g.addColorStop(0.84, '#4c4640');
  g.addColorStop(1.0, '#2c2824');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  // Carved Roman dentil frieze band & recessed stone coffer panel
  ctx.fillStyle = 'rgba(26,22,18,0.55)';
  ctx.fillRect(0, 18, size, 4);
  ctx.fillRect(0, 88, size, 4);
  ctx.fillStyle = 'rgba(24,20,16,0.28)';
  ctx.fillRect(10, 30, size - 20, 48);
  ctx.strokeStyle = 'rgba(220,185,120,0.42)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(10, 30, size - 20, 48);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(3, 1);
  cachedTileSide = tex;
  return tex;
}

/**
 * Sharp, branching hairline incandescent magma fissures (white-gold core -> fiery amber -> dark scorched rock)
 * for collapsing arena slabs.
 */
export function getMoltenCrackTexture(): THREE.CanvasTexture {
  if (cachedMoltenCracks) return cachedMoltenCracks;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rng = mulberry32(8088);

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, size, size);

  const cx = size / 2;
  const cy = size / 2;

  // Subtle heated edge seam rather than a thick arcade border
  ctx.strokeStyle = 'rgba(255, 115, 24, 0.85)';
  ctx.shadowColor = '#ff4400';
  ctx.shadowBlur = 10;
  ctx.lineWidth = 4;
  ctx.beginPath();
  for (let i = 0; i <= 6; i++) {
    const a = (i / 6) * Math.PI * 2 - Math.PI / 6;
    const px = cx + Math.cos(a) * (size * 0.46);
    const py = cy + Math.sin(a) * (size * 0.46);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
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
    traceCrack(cx + Math.cos(a) * 6, cy + Math.sin(a) * 6, a, 108, 2.8, 0);
  }

  // Pass 1: Fiery crimson-orange heat bloom halo around fissures
  ctx.lineCap = 'round';
  ctx.shadowColor = '#ff3800';
  ctx.shadowBlur = 11;
  ctx.strokeStyle = '#ff5a00';
  for (const seg of segs) {
    ctx.lineWidth = seg.w * 2.1;
    ctx.beginPath();
    ctx.moveTo(seg.x0, seg.y0);
    ctx.lineTo(seg.x1, seg.y1);
    ctx.stroke();
  }

  // Pass 2: Bright molten amber inner fissure
  ctx.shadowColor = '#ffaa22';
  ctx.shadowBlur = 4;
  ctx.strokeStyle = '#ffbe44';
  for (const seg of segs) {
    ctx.lineWidth = seg.w * 1.05;
    ctx.beginPath();
    ctx.moveTo(seg.x0, seg.y0);
    ctx.lineTo(seg.x1, seg.y1);
    ctx.stroke();
  }

  // Pass 3: Razor-sharp incandescent white-gold core right down the crack center!
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#fff8dc';
  for (const seg of segs) {
    ctx.lineWidth = Math.max(0.7, seg.w * 0.42);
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

/**
 * Aerospace metallic panel seams, micro-rivets, and motorsport carbon trim texture for hero hover-crafts.
 */
export function getCraftPanelTexture(): THREE.CanvasTexture {
  if (cachedCraftPanel) return cachedCraftPanel;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // High-value neutral base so material.color tints cleanly without darkening
  ctx.fillStyle = '#f2f4f7';
  ctx.fillRect(0, 0, size, size);

  // Subtle metallic brushed sheen gradient
  const g = ctx.createLinearGradient(0, 0, size, size);
  g.addColorStop(0, 'rgba(255,255,255,0.14)');
  g.addColorStop(0.5, 'rgba(180,190,205,0.06)');
  g.addColorStop(1, 'rgba(255,255,255,0.12)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  // Crisp aerospace recessed panel seams + subtle metallic edge highlight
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

  // Highlight lip beside seams
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 1;
  for (const pos of [50, 130, 210]) {
    ctx.beginPath();
    ctx.moveTo(0, pos);
    ctx.lineTo(size, pos);
    ctx.stroke();
  }

  // Subtle racing twin stripe down center + machined rivet dots
  ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
  ctx.fillRect(114, 0, 10, size);
  ctx.fillRect(132, 0, 10, size);

  ctx.fillStyle = 'rgba(30, 36, 48, 0.32)';
  for (const y of [40, 56, 120, 136, 200, 216]) {
    for (let x = 16; x < size; x += 32) {
      ctx.beginPath();
      ctx.arc(x, y, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(0.65, 0.65);
  cachedCraftPanel = tex;
  return tex;
}

/**
 * Ornate Roman sun/compass rosette medallion for the center arena tile.
 */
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

/**
 * Billowing Golden-Hour backlit cumulus cloud puff sprite (warm sunlit cream-peach top,
 * soft lavender-slate shadow belly).
 */
export function getCloudSpriteTexture(): THREE.CanvasTexture {
  if (cachedCloudSprite) return cachedCloudSprite;

  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const puffs = [
    { x: 64, y: 74, r: 44, top: 'rgba(246,216,184,0.55)', bot: 'rgba(130,148,178,0.45)' },
    { x: 36, y: 76, r: 32, top: 'rgba(255,228,196,0.52)', bot: 'rgba(138,154,184,0.4)' },
    { x: 92, y: 76, r: 32, top: 'rgba(255,228,196,0.50)', bot: 'rgba(138,154,184,0.38)' },
    { x: 52, y: 52, r: 34, top: 'rgba(255,244,224,0.68)', bot: 'rgba(232,196,162,0.32)' },
    { x: 78, y: 56, r: 30, top: 'rgba(255,242,218,0.64)', bot: 'rgba(225,190,158,0.30)' },
    { x: 64, y: 42, r: 24, top: 'rgba(255,250,238,0.72)', bot: 'rgba(245,212,175,0.22)' },
  ];

  for (const p of puffs) {
    const g = ctx.createRadialGradient(p.x, p.y - p.r * 0.25, p.r * 0.08, p.x, p.y, p.r);
    g.addColorStop(0, p.top);
    g.addColorStop(0.58, p.bot);
    g.addColorStop(1, 'rgba(160, 170, 195, 0)');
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
  g.addColorStop(0.32, 'rgba(255,242,212,0.75)');
  g.addColorStop(0.7, 'rgba(255,210,145,0.2)');
  g.addColorStop(1, 'rgba(255,180,110,0.0)');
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
  g.addColorStop(0, 'rgba(10, 12, 18, 0.78)');
  g.addColorStop(0.55, 'rgba(10, 12, 18, 0.38)');
  g.addColorStop(1, 'rgba(10, 12, 18, 0.0)');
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
 * Rich Golden-Hour Mediterranean sunset PMREM reflection map.
 */
export function createGoldenHourEnvMap(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();

  const envSkyGeo = new THREE.SphereGeometry(20, 16, 12);
  const envSkyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      sunDir: { value: new THREE.Vector3(0.72, 0.34, -0.60).normalize() },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 sunDir;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 zenith = vec3(0.09, 0.28, 0.62);
        vec3 horizon = vec3(1.0, 0.69, 0.40);
        vec3 ground = vec3(0.32, 0.24, 0.18);
        vec3 col = h >= 0.0
          ? mix(horizon, zenith, pow(clamp(h, 0.0, 1.0), 0.48))
          : mix(horizon * 0.62, ground, clamp(-h * 2.2, 0.0, 1.0));
        float sun = max(dot(d, sunDir), 0.0);
        col += vec3(1.0, 0.80, 0.45) * (pow(sun, 8.0) * 1.2 + pow(sun, 110.0) * 5.5);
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
