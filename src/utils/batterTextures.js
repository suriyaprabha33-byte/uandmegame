import * as THREE from 'three';

let cachedTextures = null;

function makeCanvas(size = 256) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  return canvas;
}

export function getBatterTextures() {
  if (cachedTextures) return cachedTextures;

  // 1. Woven athletic polyester jersey diffuse + bump/normal texture
  const fabricCanvas = makeCanvas(256);
  const fCtx = fabricCanvas.getContext('2d');
  fCtx.fillStyle = '#ffffff';
  fCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 4) {
    for (let x = 0; x < 256; x += 4) {
      const shade = ((x + y) / 4) % 2 === 0 ? 245 : 226;
      fCtx.fillStyle = `rgb(${shade},${shade},${shade})`;
      fCtx.fillRect(x, y, 2, 2);
      fCtx.fillStyle = 'rgb(214,218,226)';
      fCtx.fillRect(x + 2, y + 2, 2, 2);
    }
  }
  const fabricMap = new THREE.CanvasTexture(fabricCanvas);
  fabricMap.wrapS = fabricMap.wrapT = THREE.RepeatWrapping;
  fabricMap.repeat.set(6, 6);
  fabricMap.colorSpace = THREE.SRGBColorSpace;

  const fabricBump = new THREE.CanvasTexture(fabricCanvas);
  fabricBump.wrapS = fabricBump.wrapT = THREE.RepeatWrapping;
  fabricBump.repeat.set(8, 8);

  // 2. English-willow bat wood grain texture
  const woodCanvas = makeCanvas(256);
  const wCtx = woodCanvas.getContext('2d');
  const grad = wCtx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0, '#d7b483');
  grad.addColorStop(0.5, '#e8cda0');
  grad.addColorStop(1, '#cfa976');
  wCtx.fillStyle = grad;
  wCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 42; i++) {
    const gx = (i / 42) * 256 + (Math.sin(i * 3.1) * 3);
    wCtx.strokeStyle = i % 3 === 0 ? 'rgba(138, 92, 46, 0.28)' : 'rgba(165, 118, 68, 0.16)';
    wCtx.lineWidth = 1.4;
    wCtx.beginPath();
    wCtx.moveTo(gx, 0);
    wCtx.bezierCurveTo(gx + 3, 85, gx - 3, 170, gx, 256);
    wCtx.stroke();
  }
  const woodMap = new THREE.CanvasTexture(woodCanvas);
  woodMap.colorSpace = THREE.SRGBColorSpace;

  // 3. Ribbed rubber bat grip texture
  const gripCanvas = makeCanvas(128);
  const gCtx = gripCanvas.getContext('2d');
  gCtx.fillStyle = '#111827';
  gCtx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 6) {
    gCtx.fillStyle = '#334155';
    gCtx.fillRect(0, y, 128, 2);
  }
  const gripMap = new THREE.CanvasTexture(gripCanvas);
  gripMap.wrapS = gripMap.wrapT = THREE.RepeatWrapping;
  gripMap.repeat.set(1, 5);

  // 4. Quilted pad & glove leather micro-grain
  const padCanvas = makeCanvas(256);
  const pCtx = padCanvas.getContext('2d');
  pCtx.fillStyle = '#f8fafc';
  pCtx.fillRect(0, 0, 256, 256);
  pCtx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
  pCtx.lineWidth = 2;
  for (let y = 0; y < 256; y += 32) {
    pCtx.beginPath();
    pCtx.moveTo(0, y);
    pCtx.lineTo(256, y);
    pCtx.stroke();
  }
  const padMap = new THREE.CanvasTexture(padCanvas);
  padMap.wrapS = padMap.wrapT = THREE.RepeatWrapping;
  padMap.repeat.set(2, 3);
  padMap.colorSpace = THREE.SRGBColorSpace;

  // 5. Subtle skin micro-texture
  const skinCanvas = makeCanvas(128);
  const sCtx = skinCanvas.getContext('2d');
  sCtx.fillStyle = '#d1936b';
  sCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 320; i++) {
    const sx = (i * 47) % 128;
    const sy = (i * 83) % 128;
    sCtx.fillStyle = i % 2 === 0 ? 'rgba(180,115,80,0.08)' : 'rgba(235,185,150,0.08)';
    sCtx.fillRect(sx, sy, 2, 2);
  }
  const skinMap = new THREE.CanvasTexture(skinCanvas);
  skinMap.colorSpace = THREE.SRGBColorSpace;

  cachedTextures = {
    fabricMap,
    fabricBump,
    woodMap,
    gripMap,
    padMap,
    skinMap,
  };
  return cachedTextures;
}
