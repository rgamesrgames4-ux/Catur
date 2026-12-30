import * as THREE from 'three';

export interface ProceduralTextureSet {
  lightSquareMap: THREE.CanvasTexture;
  darkSquareMap: THREE.CanvasTexture;
  squareBumpMap: THREE.CanvasTexture;
  squareRoughnessMap: THREE.CanvasTexture;
  frameWoodMap: THREE.CanvasTexture;
  tableWoodMap: THREE.CanvasTexture;
  tableBumpMap: THREE.CanvasTexture;
  pieceBumpMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  coordStripMaps: Record<'top' | 'bottom' | 'left' | 'right', THREE.CanvasTexture>;
  dispose: () => void;
}

function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function paintWoodGrain(
  ctx: CanvasRenderingContext2D,
  size: number,
  baseHex: string,
  grainHex: string,
  highlightHex: string,
  seed: number,
  grainDensity = 110,
  swirl = 1,
): void {
  const rng = seededRandom(seed);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  // Subtle plank warm/cool wash
  const wash = ctx.createLinearGradient(0, 0, size, size);
  wash.addColorStop(0, 'rgba(255,255,255,0.04)');
  wash.addColorStop(0.5, 'rgba(0,0,0,0.03)');
  wash.addColorStop(1, 'rgba(255,255,255,0.03)');
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, size, size);

  // Organic wood fibers
  for (let i = 0; i < grainDensity; i++) {
    const yBase = (i / grainDensity) * size + (rng() - 0.5) * 4;
    const freq = (0.008 + rng() * 0.015) * swirl;
    const amp = (1.5 + rng() * 6.5) * swirl;
    const phase = rng() * Math.PI * 2;
    ctx.beginPath();
    ctx.lineWidth = 0.8 + rng() * 2.4;
    ctx.strokeStyle = rng() > 0.25 ? grainHex : highlightHex;
    ctx.globalAlpha = 0.06 + rng() * 0.14;
    for (let x = 0; x <= size; x += 8) {
      const y = yBase + Math.sin(x * freq + phase) * amp + Math.cos(x * freq * 0.45) * (amp * 0.5);
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // Fine pore speckles
  ctx.globalAlpha = 0.05;
  ctx.fillStyle = grainHex;
  for (let i = 0; i < size * 4; i++) {
    const x = rng() * size;
    const y = rng() * size;
    ctx.fillRect(x, y, 2 + rng() * 8, 1);
  }
  ctx.globalAlpha = 1;
}

function createGrayscaleGrainCanvas(size: number, seed: number, base = 135, spread = 55): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(size, size);
  const rng = seededRandom(seed);
  ctx.fillStyle = `rgb(${base},${base},${base})`;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 140; i++) {
    const yBase = rng() * size;
    const amp = 1 + rng() * 4;
    const freq = 0.01 + rng() * 0.02;
    const phase = rng() * Math.PI * 2;
    const shade = Math.max(0, Math.min(255, Math.round(base + (rng() - 0.5) * spread * 2)));
    ctx.strokeStyle = `rgba(${shade},${shade},${shade},0.22)`;
    ctx.lineWidth = 1 + rng() * 2.2;
    ctx.beginPath();
    for (let x = 0; x <= size; x += 8) {
      const y = yBase + Math.sin(x * freq + phase) * amp;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  return canvas;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  grad.addColorStop(0, 'rgba(6, 7, 10, 0.72)');
  grad.addColorStop(0.55, 'rgba(6, 7, 10, 0.34)');
  grad.addColorStop(0.85, 'rgba(6, 7, 10, 0.08)');
  grad.addColorStop(1, 'rgba(6, 7, 10, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCoordStripTexture(labels: string[], maxAnisotropy: number): THREE.CanvasTexture {
  const width = 1024;
  const height = 96;
  const [canvas, ctx] = makeCanvas(width, height);
  ctx.clearRect(0, 0, width, height);

  ctx.fillStyle = '#d4af63';
  ctx.font = '600 44px "Cinzel", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const cellW = width / 8;
  for (let i = 0; i < 8; i++) {
    ctx.fillText(labels[i], cellW * i + cellW * 0.5, height * 0.52);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(renderer: THREE.WebGLRenderer): ProceduralTextureSet {
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  // Light square: warm satin maple / aged travertine inlay
  const [lightCanvas, lightCtx] = makeCanvas(512, 512);
  paintWoodGrain(lightCtx, 512, '#cfb892', '#a88c63', '#e2d2b5', 101, 110, 0.9);
  const lightSquareMap = new THREE.CanvasTexture(lightCanvas);
  lightSquareMap.colorSpace = THREE.SRGBColorSpace;
  lightSquareMap.anisotropy = maxAniso;

  // Dark square: rich roasted walnut / ebony inlay
  const [darkCanvas, darkCtx] = makeCanvas(512, 512);
  paintWoodGrain(darkCtx, 512, '#3d281c', '#20140d', '#5c3f2e', 202, 130, 1.15);
  const darkSquareMap = new THREE.CanvasTexture(darkCanvas);
  darkSquareMap.colorSpace = THREE.SRGBColorSpace;
  darkSquareMap.anisotropy = maxAniso;

  // Shared board bump & roughness maps (linear space)
  const squareBumpCanvas = createGrayscaleGrainCanvas(512, 303, 128, 48);
  const squareBumpMap = new THREE.CanvasTexture(squareBumpCanvas);
  squareBumpMap.anisotropy = maxAniso;

  const squareRoughCanvas = createGrayscaleGrainCanvas(512, 404, 108, 30);
  const squareRoughnessMap = new THREE.CanvasTexture(squareRoughCanvas);
  squareRoughnessMap.anisotropy = maxAniso;

  // Board mahogany frame wood
  const [frameCanvas, frameCtx] = makeCanvas(512, 512);
  paintWoodGrain(frameCtx, 512, '#271913', '#140c09', '#422a20', 505, 150, 1.25);
  const frameWoodMap = new THREE.CanvasTexture(frameCanvas);
  frameWoodMap.colorSpace = THREE.SRGBColorSpace;
  frameWoodMap.wrapS = THREE.RepeatWrapping;
  frameWoodMap.wrapT = THREE.RepeatWrapping;
  frameWoodMap.repeat.set(2, 1);
  frameWoodMap.anisotropy = maxAniso;

  // Salon tabletop deep smoked walnut
  const [tableCanvas, tableCtx] = makeCanvas(512, 512);
  paintWoodGrain(tableCtx, 512, '#171412', '#0d0b0a', '#241f1c', 606, 130, 0.85);
  const tableWoodMap = new THREE.CanvasTexture(tableCanvas);
  tableWoodMap.colorSpace = THREE.SRGBColorSpace;
  tableWoodMap.wrapS = THREE.RepeatWrapping;
  tableWoodMap.wrapT = THREE.RepeatWrapping;
  tableWoodMap.repeat.set(4, 4);
  tableWoodMap.anisotropy = maxAniso;

  const tableBumpCanvas = createGrayscaleGrainCanvas(512, 707, 128, 38);
  const tableBumpMap = new THREE.CanvasTexture(tableBumpCanvas);
  tableBumpMap.wrapS = THREE.RepeatWrapping;
  tableBumpMap.wrapT = THREE.RepeatWrapping;
  tableBumpMap.repeat.set(4, 4);
  tableBumpMap.anisotropy = maxAniso;

  // Piece subtle micro-grain bump map
  const pieceBumpCanvas = createGrayscaleGrainCanvas(256, 808, 128, 26);
  const pieceBumpMap = new THREE.CanvasTexture(pieceBumpCanvas);
  pieceBumpMap.wrapS = THREE.RepeatWrapping;
  pieceBumpMap.wrapT = THREE.RepeatWrapping;

  const contactShadowMap = createContactShadowTexture();

  // Left strip rotated +PI/2 maps texture X left->right onto world Z +to- (rank 1 -> 8),
  // while right strip rotated -PI/2 maps texture X left->right onto world Z -to+ (rank 8 -> 1).
  const coordStripMaps = {
    bottom: createCoordStripTexture(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], maxAniso),
    top: createCoordStripTexture(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], maxAniso),
    left: createCoordStripTexture(['1', '2', '3', '4', '5', '6', '7', '8'], maxAniso),
    right: createCoordStripTexture(['8', '7', '6', '5', '4', '3', '2', '1'], maxAniso),
  };

  const allTextures: THREE.Texture[] = [
    lightSquareMap,
    darkSquareMap,
    squareBumpMap,
    squareRoughnessMap,
    frameWoodMap,
    tableWoodMap,
    tableBumpMap,
    pieceBumpMap,
    contactShadowMap,
    coordStripMaps.top,
    coordStripMaps.bottom,
    coordStripMaps.left,
    coordStripMaps.right,
  ];

  return {
    lightSquareMap,
    darkSquareMap,
    squareBumpMap,
    squareRoughnessMap,
    frameWoodMap,
    tableWoodMap,
    tableBumpMap,
    pieceBumpMap,
    contactShadowMap,
    coordStripMaps,
    dispose: () => {
      for (const tex of allTextures) tex.dispose();
    },
  };
}
