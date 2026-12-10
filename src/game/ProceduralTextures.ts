import * as THREE from 'three';

export interface ProceduralTextureSet {
  asphalt: THREE.CanvasTexture;
  dirtRoad: THREE.CanvasTexture;
  terrainGrid: THREE.CanvasTexture;
  buildingWindows: THREE.CanvasTexture;
  industrialMetal: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  // 1. Asphalt Road Texture
  const roadCanvas = document.createElement('canvas');
  roadCanvas.width = 512;
  roadCanvas.height = 512;
  const rCtx = roadCanvas.getContext('2d')!;
  rCtx.fillStyle = '#1f2228';
  rCtx.fillRect(0, 0, 512, 512);
  // Subtle aggregate grain
  for (let i = 0; i < 9000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const shade = 26 + Math.floor(Math.random() * 24);
    rCtx.fillStyle = `rgb(${shade},${shade + 1},${shade + 4})`;
    rCtx.fillRect(x, y, 2, 2);
  }
  // White shoulder stripes
  rCtx.fillStyle = '#cbd5e1';
  rCtx.fillRect(22, 0, 10, 512);
  rCtx.fillRect(480, 0, 10, 512);
  // Amber center dashed line
  rCtx.fillStyle = '#f59e0b';
  for (let y = 16; y < 512; y += 64) {
    rCtx.fillRect(251, y, 10, 36);
  }
  const asphalt = new THREE.CanvasTexture(roadCanvas);
  asphalt.colorSpace = THREE.SRGBColorSpace;
  asphalt.wrapS = THREE.RepeatWrapping;
  asphalt.wrapT = THREE.RepeatWrapping;
  asphalt.anisotropy = maxAnisotropy;

  // 2. Dirt / Offroad Trail Texture
  const dirtCanvas = document.createElement('canvas');
  dirtCanvas.width = 256;
  dirtCanvas.height = 256;
  const dCtx = dirtCanvas.getContext('2d')!;
  dCtx.fillStyle = '#6c543c';
  dCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 5000; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const v = 70 + Math.floor(Math.random() * 48);
    dCtx.fillStyle = `rgb(${v + 24},${v + 6},${v - 14})`;
    dCtx.fillRect(x, y, 3, 2);
  }
  // Tire ruts
  dCtx.fillStyle = 'rgba(48, 36, 24, 0.35)';
  dCtx.fillRect(68, 0, 22, 256);
  dCtx.fillRect(166, 0, 22, 256);
  const dirtRoad = new THREE.CanvasTexture(dirtCanvas);
  dirtRoad.colorSpace = THREE.SRGBColorSpace;
  dirtRoad.wrapS = THREE.RepeatWrapping;
  dirtRoad.wrapT = THREE.RepeatWrapping;
  dirtRoad.anisotropy = maxAnisotropy;

  // 3. Terrain Surface Texture (subtle rocky ground variation)
  const terrCanvas = document.createElement('canvas');
  terrCanvas.width = 512;
  terrCanvas.height = 512;
  const tCtx = terrCanvas.getContext('2d')!;
  tCtx.fillStyle = '#d4d4d8';
  tCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 12000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const lum = 185 + Math.floor(Math.random() * 55);
    tCtx.fillStyle = `rgb(${lum},${lum},${lum})`;
    tCtx.fillRect(x, y, 3, 3);
  }
  const terrainGrid = new THREE.CanvasTexture(terrCanvas);
  terrainGrid.colorSpace = THREE.SRGBColorSpace;
  terrainGrid.wrapS = THREE.RepeatWrapping;
  terrainGrid.wrapT = THREE.RepeatWrapping;
  terrainGrid.repeat.set(36, 36);
  terrainGrid.anisotropy = maxAnisotropy;

  // 4. Modern City Building Window Facade
  const winCanvas = document.createElement('canvas');
  winCanvas.width = 256;
  winCanvas.height = 512;
  const wCtx = winCanvas.getContext('2d')!;
  wCtx.fillStyle = '#181c24';
  wCtx.fillRect(0, 0, 256, 512);
  for (let row = 0; row < 16; row++) {
    for (let col = 0; col < 8; col++) {
      const lit = Math.random() > 0.38;
      const warm = Math.random() > 0.55;
      wCtx.fillStyle = lit
        ? warm
          ? '#fde68a'
          : '#7dd3fc'
        : '#0f172a';
      wCtx.fillRect(12 + col * 30, 10 + row * 31, 20, 20);
    }
  }
  const buildingWindows = new THREE.CanvasTexture(winCanvas);
  buildingWindows.colorSpace = THREE.SRGBColorSpace;
  buildingWindows.wrapS = THREE.RepeatWrapping;
  buildingWindows.wrapT = THREE.RepeatWrapping;
  buildingWindows.anisotropy = maxAnisotropy;

  // 5. Industrial Corrugated Metal
  const indCanvas = document.createElement('canvas');
  indCanvas.width = 256;
  indCanvas.height = 256;
  const iCtx = indCanvas.getContext('2d')!;
  iCtx.fillStyle = '#3f4652';
  iCtx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 16) {
    iCtx.fillStyle = x % 32 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.16)';
    iCtx.fillRect(x, 0, 8, 256);
  }
  // Caution hazard stripe at bottom
  iCtx.fillStyle = '#f59e0b';
  iCtx.fillRect(0, 224, 256, 32);
  iCtx.fillStyle = '#111827';
  for (let x = -32; x < 280; x += 32) {
    iCtx.beginPath();
    iCtx.moveTo(x, 224);
    iCtx.lineTo(x + 16, 224);
    iCtx.lineTo(x + 32, 256);
    iCtx.lineTo(x + 16, 256);
    iCtx.closePath();
    iCtx.fill();
  }
  const industrialMetal = new THREE.CanvasTexture(indCanvas);
  industrialMetal.colorSpace = THREE.SRGBColorSpace;
  industrialMetal.wrapS = THREE.RepeatWrapping;
  industrialMetal.wrapT = THREE.RepeatWrapping;
  industrialMetal.anisotropy = maxAnisotropy;

  // 6. Soft Radial Contact Shadow
  const shCanvas = document.createElement('canvas');
  shCanvas.width = 128;
  shCanvas.height = 128;
  const sCtx = shCanvas.getContext('2d')!;
  const grad = sCtx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.34)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  sCtx.fillStyle = grad;
  sCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shCanvas);

  return {
    asphalt,
    dirtRoad,
    terrainGrid,
    buildingWindows,
    industrialMetal,
    contactShadow,
  };
}
