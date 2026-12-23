import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

// Minimal polyfills for GLTFExporter binary export in Node
globalThis.FileReader = class FileReader {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then((buf) => {
      this.result = buf;
      this.onloadend?.({ target: this });
    });
  }
  readAsDataURL(blob) {
    blob.arrayBuffer().then((buf) => {
      this.result = `data:${blob.type || 'application/octet-stream'};base64,${Buffer.from(buf).toString('base64')}`;
      this.onloadend?.({ target: this });
    });
  }
};

// ---------------- Skeleton Definition (Meters, Standing upright facing +Z) ----------------
const BONE_DEFS = [
  { name: 'Hips', parent: null, pos: [0, 0.96, 0] },
  { name: 'Spine', parent: 'Hips', pos: [0, 0.14, 0] },
  { name: 'Chest', parent: 'Spine', pos: [0, 0.22, 0] },
  { name: 'Neck', parent: 'Chest', pos: [0, 0.20, 0] },
  { name: 'Head', parent: 'Neck', pos: [0, 0.10, 0] },
  { name: 'LeftShoulder', parent: 'Chest', pos: [0.09, 0.15, 0] },
  { name: 'LeftUpperArm', parent: 'LeftShoulder', pos: [0.12, -0.02, 0] },
  { name: 'LeftForearm', parent: 'LeftUpperArm', pos: [0, -0.28, 0] },
  { name: 'LeftHand', parent: 'LeftForearm', pos: [0, -0.25, 0] },
  { name: 'RightShoulder', parent: 'Chest', pos: [-0.09, 0.15, 0] },
  { name: 'RightUpperArm', parent: 'RightShoulder', pos: [-0.12, -0.02, 0] },
  { name: 'RightForearm', parent: 'RightUpperArm', pos: [0, -0.28, 0] },
  { name: 'RightHand', parent: 'RightForearm', pos: [0, -0.25, 0] },
  { name: 'LeftThigh', parent: 'Hips', pos: [0.105, -0.04, 0] },
  { name: 'LeftShin', parent: 'LeftThigh', pos: [0, -0.43, 0] },
  { name: 'LeftFoot', parent: 'LeftShin', pos: [0, -0.41, 0] },
  { name: 'RightThigh', parent: 'Hips', pos: [-0.105, -0.04, 0] },
  { name: 'RightShin', parent: 'RightThigh', pos: [0, -0.43, 0] },
  { name: 'RightFoot', parent: 'RightShin', pos: [0, -0.41, 0] },
];

function createSkeleton() {
  const bones = [];
  const boneMap = {};
  for (const def of BONE_DEFS) {
    const b = new THREE.Bone();
    b.name = def.name;
    b.position.set(...def.pos);
    if (def.parent) {
      boneMap[def.parent].add(b);
    }
    bones.push(b);
    boneMap[def.name] = b;
  }
  const indexMap = Object.fromEntries(bones.map((b, i) => [b.name, i]));
  bones[0].updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  return { bones, boneMap, indexMap, skeleton };
}

// ---------------- Geometry Builders with Smooth Skinning ----------------
function mergeSkinnedGeometries(parts) {
  let totalVerts = 0;
  let totalIdx = 0;
  for (const p of parts) {
    totalVerts += p.positions.length / 3;
    totalIdx += p.indices.length;
  }
  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const skinIndices = new Uint16Array(totalVerts * 4);
  const skinWeights = new Float32Array(totalVerts * 4);
  const indices = new Uint32Array(totalIdx);

  let vOffset = 0;
  let iOffset = 0;
  for (const p of parts) {
    const vCount = p.positions.length / 3;
    positions.set(p.positions, vOffset * 3);
    normals.set(p.normals, vOffset * 3);
    uvs.set(p.uvs, vOffset * 2);
    skinIndices.set(p.skinIndices, vOffset * 4);
    skinWeights.set(p.skinWeights, vOffset * 4);
    for (let k = 0; k < p.indices.length; k++) {
      indices[iOffset + k] = p.indices[k] + vOffset;
    }
    vOffset += vCount;
    iOffset += p.indices.length;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a smooth lofted organic mesh from cross-sectional rings.
 * Each ring: { cx, cy, cz, rx, rz, axis='y', customRadius?(theta), weights: [[boneIdx, w], ...] }
 */
function buildLoftedPart(rings, radialSegs = 20, capStart = true, capEnd = true) {
  const ringVerts = radialSegs + 1;
  const positions = [];
  const uvs = [];
  const skinIndices = [];
  const skinWeights = [];
  const indices = [];

  const normalizeWeights = (wList) => {
    const padded = [0, 0, 0, 0];
    const wArr = [0, 0, 0, 0];
    let sum = 0;
    for (let i = 0; i < Math.min(4, wList.length); i++) {
      padded[i] = wList[i][0];
      wArr[i] = wList[i][1];
      sum += wList[i][1];
    }
    if (sum > 0) {
      for (let i = 0; i < 4; i++) wArr[i] /= sum;
    } else {
      wArr[0] = 1;
    }
    return { padded, wArr };
  };

  for (let r = 0; r < rings.length; r++) {
    const ring = rings[r];
    const vCoord = r / Math.max(1, rings.length - 1);
    const { padded, wArr } = normalizeWeights(ring.weights);
    for (let s = 0; s <= radialSegs; s++) {
      const uCoord = s / radialSegs;
      const theta = uCoord * Math.PI * 2;
      const mult = ring.customRadius ? ring.customRadius(theta) : 1;
      const dx = Math.cos(theta) * ring.rx * mult;
      const dz = Math.sin(theta) * ring.rz * mult;
      positions.push((ring.cx || 0) + dx, ring.cy, (ring.cz || 0) + dz);
      uvs.push(uCoord, vCoord);
      skinIndices.push(...padded);
      skinWeights.push(...wArr);
    }
  }

  for (let r = 0; r < rings.length - 1; r++) {
    for (let s = 0; s < radialSegs; s++) {
      const a = r * ringVerts + s;
      const b = a + 1;
      const c = (r + 1) * ringVerts + s;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  if (capStart) {
    const first = rings[0];
    const { padded, wArr } = normalizeWeights(first.weights);
    const centerIdx = positions.length / 3;
    positions.push(first.cx || 0, first.cy, first.cz || 0);
    uvs.push(0.5, 0);
    skinIndices.push(...padded);
    skinWeights.push(...wArr);
    for (let s = 0; s < radialSegs; s++) {
      indices.push(centerIdx, s, s + 1);
    }
  }

  if (capEnd) {
    const last = rings[rings.length - 1];
    const base = (rings.length - 1) * ringVerts;
    const { padded, wArr } = normalizeWeights(last.weights);
    const centerIdx = positions.length / 3;
    positions.push(last.cx || 0, last.cy, last.cz || 0);
    uvs.push(0.5, 1);
    skinIndices.push(...padded);
    skinWeights.push(...wArr);
    for (let s = 0; s < radialSegs; s++) {
      indices.push(centerIdx, base + s + 1, base + s);
    }
  }

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(positions.length),
    uvs: new Float32Array(uvs),
    skinIndices: new Uint16Array(skinIndices),
    skinWeights: new Float32Array(skinWeights),
    indices,
  };
}

function attachRigidGeometry(geo, boneIdx, translate = [0, 0, 0], rotate = [0, 0, 0]) {
  const g = geo.clone();
  if (rotate[0] || rotate[1] || rotate[2]) {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotate));
    g.applyQuaternion(q);
  }
  if (translate[0] || translate[1] || translate[2]) {
    g.translate(...translate);
  }
  const nonIndexed = g.index ? g : g.toNonIndexed();
  const pos = nonIndexed.attributes.position;
  const norm = nonIndexed.attributes.normal;
  const uv = nonIndexed.attributes.uv;
  const count = pos.count;
  const skinIndices = new Uint16Array(count * 4);
  const skinWeights = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    skinIndices[i * 4] = boneIdx;
    skinWeights[i * 4] = 1;
  }
  const idxArr = nonIndexed.index
    ? Array.from(nonIndexed.index.array)
    : Array.from({ length: count }, (_, i) => i);

  return {
    positions: new Float32Array(pos.array),
    normals: norm ? new Float32Array(norm.array) : new Float32Array(count * 3),
    uvs: uv ? new Float32Array(uv.array) : new Float32Array(count * 2),
    skinIndices,
    skinWeights,
    indices: idxArr,
  };
}

// ---------------- Sculpted Cricket Batter Parts ----------------
function buildRealisticBatterScene() {
  const { bones, boneMap, indexMap, skeleton } = createSkeleton();
  const B = indexMap;

  const scene = new THREE.Scene();
  const batterRoot = new THREE.Group();
  batterRoot.name = 'CricketBatterRoot';
  scene.add(batterRoot);

  // Materials (named cleanly so RealisticBatter.jsx upgrades them with procedural PBR textures!)
  const mats = {
    JerseyMat: new THREE.MeshStandardMaterial({
      name: 'JerseyMat',
      color: '#1254c4',
      roughness: 0.72,
      metalness: 0.04,
    }),
    TrimMat: new THREE.MeshStandardMaterial({
      name: 'TrimMat',
      color: '#eab308',
      roughness: 0.38,
      metalness: 0.25,
    }),
    TrouserMat: new THREE.MeshStandardMaterial({
      name: 'TrouserMat',
      color: '#0f2f73',
      roughness: 0.78,
      metalness: 0.02,
    }),
    SkinMat: new THREE.MeshStandardMaterial({
      name: 'SkinMat',
      color: '#c98b63',
      roughness: 0.56,
      metalness: 0.02,
    }),
    HairMat: new THREE.MeshStandardMaterial({
      name: 'HairMat',
      color: '#181412',
      roughness: 0.85,
    }),
    EyeWhiteMat: new THREE.MeshStandardMaterial({
      name: 'EyeWhiteMat',
      color: '#f8fafc',
      roughness: 0.2,
    }),
    IrisMat: new THREE.MeshStandardMaterial({
      name: 'IrisMat',
      color: '#1e1b18',
      roughness: 0.15,
    }),
    HelmetMat: new THREE.MeshStandardMaterial({
      name: 'HelmetMat',
      color: '#0c2c6b',
      roughness: 0.34,
      metalness: 0.22,
    }),
    GrilleMat: new THREE.MeshStandardMaterial({
      name: 'GrilleMat',
      color: '#cbd5e1',
      roughness: 0.24,
      metalness: 0.88,
    }),
    PadMat: new THREE.MeshStandardMaterial({
      name: 'PadMat',
      color: '#f3f6fa',
      roughness: 0.42,
      metalness: 0.05,
    }),
    StrapMat: new THREE.MeshStandardMaterial({
      name: 'StrapMat',
      color: '#1d4ed8',
      roughness: 0.65,
    }),
    GloveMat: new THREE.MeshStandardMaterial({
      name: 'GloveMat',
      color: '#f8fafc',
      roughness: 0.46,
      metalness: 0.06,
    }),
    ShoeMat: new THREE.MeshStandardMaterial({
      name: 'ShoeMat',
      color: '#e2e8f0',
      roughness: 0.4,
      metalness: 0.08,
    }),
    SoleMat: new THREE.MeshStandardMaterial({
      name: 'SoleMat',
      color: '#0f172a',
      roughness: 0.85,
    }),
    BatWoodMat: new THREE.MeshStandardMaterial({
      name: 'BatWoodMat',
      color: '#dfbe8f',
      roughness: 0.48,
      metalness: 0.02,
    }),
    BatGripMat: new THREE.MeshStandardMaterial({
      name: 'BatGripMat',
      color: '#0f172a',
      roughness: 0.86,
    }),
  };

  // 1. BLUE CRICKET JERSEY (Sculpted athletic torso + collar + short sleeves)
  const torsoPart = buildLoftedPart(
    [
      { cy: 0.90, cz: 0.0, rx: 0.165, rz: 0.115, weights: [[B.Hips, 0.85], [B.Spine, 0.15]] },
      { cy: 0.98, cz: 0.005, rx: 0.158, rz: 0.112, weights: [[B.Hips, 0.5], [B.Spine, 0.5]] },
      { cy: 1.09, cz: 0.01, rx: 0.152, rz: 0.11, weights: [[B.Spine, 0.85], [B.Hips, 0.15]] },
      { cy: 1.22, cz: 0.015, rx: 0.175, rz: 0.125, weights: [[B.Spine, 0.35], [B.Chest, 0.65]] },
      {
        cy: 1.36,
        cz: 0.018,
        rx: 0.205,
        rz: 0.135,
        customRadius: (th) => 1 + 0.06 * Math.max(0, Math.sin(th)), // sculpted pecs
        weights: [[B.Chest, 0.9], [B.Spine, 0.1]],
      },
      { cy: 1.46, cz: 0.005, rx: 0.215, rz: 0.115, weights: [[B.Chest, 0.92], [B.Neck, 0.08]] },
      { cy: 1.515, cz: 0.0, rx: 0.095, rz: 0.082, weights: [[B.Chest, 0.5], [B.Neck, 0.5]] },
      { cy: 1.545, cz: 0.005, rx: 0.072, rz: 0.07, weights: [[B.Neck, 0.85], [B.Chest, 0.15]] },
    ],
    24
  );

  const makeSleeve = (sign, shBone, armBone) =>
    buildLoftedPart(
      [
        { cx: sign * 0.18, cy: 1.46, cz: 0.0, rx: 0.068, rz: 0.072, weights: [[B.Chest, 0.5], [shBone, 0.5]] },
        { cx: sign * 0.21, cy: 1.40, cz: 0.0, rx: 0.066, rz: 0.068, weights: [[armBone, 0.8], [shBone, 0.2]] },
        { cx: sign * 0.215, cy: 1.31, cz: 0.0, rx: 0.061, rz: 0.061, weights: [[armBone, 1.0]] },
      ],
      16
    );

  const jerseyGeo = mergeSkinnedGeometries([
    torsoPart,
    makeSleeve(1, B.LeftShoulder, B.LeftUpperArm),
    makeSleeve(-1, B.RightShoulder, B.RightUpperArm),
  ]);

  // Jersey gold/accent collar & side trim
  const trimGeo = mergeSkinnedGeometries([
    attachRigidGeometry(new THREE.TorusGeometry(0.071, 0.009, 8, 20), B.Neck, [0, 1.545, 0.005], [Math.PI / 2, 0, 0]),
    attachRigidGeometry(new THREE.BoxGeometry(0.022, 0.12, 0.015), B.Chest, [0, 1.45, 0.118]),
    attachRigidGeometry(new THREE.BoxGeometry(0.02, 0.42, 0.03), B.Spine, [0.165, 1.15, 0.01], [0, 0, -0.06]),
    attachRigidGeometry(new THREE.BoxGeometry(0.02, 0.42, 0.03), B.Spine, [-0.165, 1.15, 0.01], [0, 0, 0.06]),
  ]);

  // 2. CRICKET TROUSERS (Pelvis + Left & Right sculpted legs)
  const pelvisPart = buildLoftedPart(
    [
      { cy: 0.84, cz: -0.01, rx: 0.165, rz: 0.115, weights: [[B.Hips, 1.0]] },
      { cy: 0.93, cz: 0.0, rx: 0.168, rz: 0.118, weights: [[B.Hips, 1.0]] },
    ],
    20
  );

  const makeTrouserLeg = (sign, thighBone, shinBone) =>
    buildLoftedPart(
      [
        { cx: sign * 0.105, cy: 0.92, cz: 0, rx: 0.092, rz: 0.095, weights: [[thighBone, 0.85], [B.Hips, 0.15]] },
        { cx: sign * 0.105, cy: 0.72, cz: 0.008, rx: 0.085, rz: 0.088, weights: [[thighBone, 1.0]] },
        { cx: sign * 0.105, cy: 0.51, cz: 0.005, rx: 0.068, rz: 0.072, weights: [[thighBone, 0.5], [shinBone, 0.5]] },
        { cx: sign * 0.105, cy: 0.34, cz: -0.012, rx: 0.066, rz: 0.072, weights: [[shinBone, 1.0]] },
        { cx: sign * 0.105, cy: 0.13, cz: 0.0, rx: 0.052, rz: 0.056, weights: [[shinBone, 0.9], [B.Hips, 0.1]] },
      ],
      18
    );

  const trouserGeo = mergeSkinnedGeometries([
    pelvisPart,
    makeTrouserLeg(1, B.LeftThigh, B.LeftShin),
    makeTrouserLeg(-1, B.RightThigh, B.RightShin),
  ]);

  // 3. HUMAN ANATOMY SKIN (Neck, Detailed Head/Face/Nose/Lips/Ears, Exposed Forearms)
  const neckAndHead = buildLoftedPart(
    [
      { cy: 1.52, cz: 0.0, rx: 0.055, rz: 0.055, weights: [[B.Neck, 0.8], [B.Chest, 0.2]] },
      { cy: 1.59, cz: 0.005, rx: 0.052, rz: 0.052, weights: [[B.Neck, 0.6], [B.Head, 0.4]] },
      {
        cy: 1.62,
        cz: 0.015,
        rx: 0.066,
        rz: 0.078,
        customRadius: (th) => (Math.sin(th) > 0 ? 1 + 0.18 * Math.sin(th) : 1), // jaw & chin forward
        weights: [[B.Head, 1.0]],
      },
      {
        cy: 1.67,
        cz: 0.01,
        rx: 0.082,
        rz: 0.095,
        customRadius: (th) => 1 + 0.06 * Math.sin(th), // cheekbones
        weights: [[B.Head, 1.0]],
      },
      { cy: 1.73, cz: 0.005, rx: 0.086, rz: 0.102, weights: [[B.Head, 1.0]] }, // brow & temples
      { cy: 1.79, cz: -0.005, rx: 0.078, rz: 0.094, weights: [[B.Head, 1.0]] }, // cranium
      { cy: 1.83, cz: -0.01, rx: 0.045, rz: 0.055, weights: [[B.Head, 1.0]] },
    ],
    24
  );

  const makeForearm = (sign, upperBone, foreBone, handBone) =>
    buildLoftedPart(
      [
        { cx: sign * 0.215, cy: 1.32, cz: 0, rx: 0.051, rz: 0.051, weights: [[upperBone, 1.0]] },
        { cx: sign * 0.215, cy: 1.18, cz: 0.005, rx: 0.044, rz: 0.045, weights: [[upperBone, 0.45], [foreBone, 0.55]] },
        { cx: sign * 0.212, cy: 1.06, cz: 0.008, rx: 0.041, rz: 0.042, weights: [[foreBone, 1.0]] },
        { cx: sign * 0.21, cy: 0.94, cz: 0.005, rx: 0.032, rz: 0.030, weights: [[foreBone, 0.7], [handBone, 0.3]] },
      ],
      14
    );

  // Nose, lips, and ears attached cleanly to Head bone
  const noseBridge = attachRigidGeometry(new THREE.ConeGeometry(0.016, 0.045, 8), B.Head, [0, 1.685, 0.108], [Math.PI * 0.42, 0, 0]);
  const upperLip = attachRigidGeometry(new THREE.BoxGeometry(0.042, 0.011, 0.016), B.Head, [0, 1.648, 0.098]);
  const lowerLip = attachRigidGeometry(new THREE.BoxGeometry(0.038, 0.011, 0.016), B.Head, [0, 1.635, 0.095]);
  const leftEar = attachRigidGeometry(new THREE.SphereGeometry(0.022, 10, 10), B.Head, [0.088, 1.69, -0.005], [0, 0, 0]);
  const rightEar = attachRigidGeometry(new THREE.SphereGeometry(0.022, 10, 10), B.Head, [-0.088, 1.69, -0.005], [0, 0, 0]);

  const skinGeo = mergeSkinnedGeometries([
    neckAndHead,
    noseBridge,
    upperLip,
    lowerLip,
    leftEar,
    rightEar,
    makeForearm(1, B.LeftUpperArm, B.LeftForearm, B.LeftHand),
    makeForearm(-1, B.RightUpperArm, B.RightForearm, B.RightHand),
  ]);

  // Eyes, Irises, Eyebrows & Hair
  const eyeWhiteGeo = mergeSkinnedGeometries([
    attachRigidGeometry(new THREE.SphereGeometry(0.013, 10, 10), B.Head, [0.031, 1.71, 0.092]),
    attachRigidGeometry(new THREE.SphereGeometry(0.013, 10, 10), B.Head, [-0.031, 1.71, 0.092]),
  ]);
  const irisGeo = mergeSkinnedGeometries([
    attachRigidGeometry(new THREE.SphereGeometry(0.0068, 8, 8), B.Head, [0.031, 1.71, 0.102]),
    attachRigidGeometry(new THREE.SphereGeometry(0.0068, 8, 8), B.Head, [-0.031, 1.71, 0.102]),
  ]);
  const hairGeo = mergeSkinnedGeometries([
    attachRigidGeometry(new THREE.BoxGeometry(0.028, 0.007, 0.01), B.Head, [0.032, 1.727, 0.098], [0, 0, -0.08]),
    attachRigidGeometry(new THREE.BoxGeometry(0.028, 0.007, 0.01), B.Head, [-0.032, 1.727, 0.098], [0, 0, 0.08]),
    attachRigidGeometry(new THREE.SphereGeometry(0.082, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), B.Head, [0, 1.73, -0.01]),
  ]);

  // 4. CRICKET HELMET + PEAK BRIM + STEEL FACE GRILLE
  const helmetDome = new THREE.SphereGeometry(0.112, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.62);
  const helmetPeak = new THREE.CylinderGeometry(0.112, 0.128, 0.014, 18, 1, false, -Math.PI * 0.36, Math.PI * 0.72);
  const earGuardL = new THREE.BoxGeometry(0.024, 0.095, 0.10);
  const earGuardR = new THREE.BoxGeometry(0.024, 0.095, 0.10);
  const neckGuard = new THREE.CylinderGeometry(0.098, 0.108, 0.075, 16, 1, true, Math.PI * 0.65, Math.PI * 0.7);

  const helmetGeo = mergeSkinnedGeometries([
    attachRigidGeometry(helmetDome, B.Head, [0, 1.745, -0.005]),
    attachRigidGeometry(helmetPeak, B.Head, [0, 1.738, 0.035], [0.16, Math.PI, 0]),
    attachRigidGeometry(earGuardL, B.Head, [0.102, 1.695, -0.01]),
    attachRigidGeometry(earGuardR, B.Head, [-0.102, 1.695, -0.01]),
    attachRigidGeometry(neckGuard, B.Head, [0, 1.67, -0.01]),
  ]);

  // Steel face guard grille bars (curved across jaw/face without hiding eyes)
  const grilleParts = [];
  for (const gy of [1.622, 1.662, 1.702]) {
    const bar = new THREE.TorusGeometry(0.108, 0.0042, 6, 18, Math.PI * 0.72);
    grilleParts.push(
      attachRigidGeometry(bar, B.Head, [0, gy, 0.024], [Math.PI / 2, 0, Math.PI * 0.14])
    );
  }
  for (const ang of [-0.48, -0.18, 0.18, 0.48]) {
    const gx = Math.sin(ang) * 0.108;
    const gz = Math.cos(ang) * 0.108 + 0.024;
    const vBar = new THREE.CylinderGeometry(0.0038, 0.0038, 0.11, 6);
    grilleParts.push(attachRigidGeometry(vBar, B.Head, [gx, 1.675, gz], [-0.12, 0, 0]));
  }
  const grilleGeo = mergeSkinnedGeometries(grilleParts);

  // 5. CRICKET LEG PADS (Quilted 3-channel bolsters + knee roll + 3 buckled straps!)
  const makeLegPad = (sign, shinBone, thighBone) => {
    const parts = [];
    // Main curved shin shield (3 vertical bolsters)
    for (const [bIdx, bx, bz, brx] of [
      [-1, sign * 0.105 - 0.044, 0.068, 0.028],
      [0, sign * 0.105, 0.082, 0.032],
      [1, sign * 0.105 + 0.044, 0.068, 0.028],
    ]) {
      parts.push(
        buildLoftedPart(
          [
            { cx: bx, cy: 0.12, cz: bz - 0.01, rx: brx, rz: 0.024, weights: [[shinBone, 1.0]] },
            { cx: bx, cy: 0.30, cz: bz, rx: brx * 1.12, rz: 0.03, weights: [[shinBone, 1.0]] },
            { cx: bx, cy: 0.47, cz: bz + 0.005, rx: brx * 1.15, rz: 0.032, weights: [[shinBone, 0.75], [thighBone, 0.25]] },
          ],
          12
        )
      );
    }
    // Sculpted knee roll + upper thigh-wing top hat
    parts.push(
      attachRigidGeometry(
        new THREE.CylinderGeometry(0.072, 0.072, 0.135, 14, 1, false, -Math.PI * 0.45, Math.PI * 0.9),
        shinBone,
        [sign * 0.105, 0.515, 0.045],
        [0, Math.PI / 2, Math.PI / 2]
      ),
      buildLoftedPart(
        [
          { cx: sign * 0.105, cy: 0.53, cz: 0.072, rx: 0.074, rz: 0.026, weights: [[shinBone, 0.4], [thighBone, 0.6]] },
          { cx: sign * 0.105, cy: 0.635, cz: 0.068, rx: 0.066, rz: 0.022, weights: [[thighBone, 1.0]] },
        ],
        14
      )
    );
    return parts;
  };

  const padsGeo = mergeSkinnedGeometries([
    ...makeLegPad(1, B.LeftShin, B.LeftThigh),
    ...makeLegPad(-1, B.RightShin, B.RightThigh),
  ]);

  // 3 Velcro Straps per leg pad + chin strap
  const makePadStraps = (sign, shinBone) =>
    [0.19, 0.34, 0.46].map((sy) =>
      attachRigidGeometry(
        new THREE.TorusGeometry(0.066, 0.009, 6, 16),
        shinBone,
        [sign * 0.105, sy, -0.005],
        [Math.PI / 2, 0, 0]
      )
    );

  const strapsGeo = mergeSkinnedGeometries([
    ...makePadStraps(1, B.LeftShin),
    ...makePadStraps(-1, B.RightShin),
    attachRigidGeometry(new THREE.TorusGeometry(0.074, 0.006, 6, 16, Math.PI), B.Head, [0, 1.635, 0.012], [0.5, 0, Math.PI]),
  ]);

  // 6. PROFESSIONAL BATTING GLOVES (Padded cuffs, palm, thumb & 4 articulated bolsters)
  const makeGlove = (sign, handBone) => {
    const hx = sign * 0.21;
    const parts = [
      // Wrist cuff
      attachRigidGeometry(new THREE.CylinderGeometry(0.036, 0.038, 0.06, 12), handBone, [hx, 0.92, 0.005]),
      // Padded palm & backhand
      attachRigidGeometry(new THREE.BoxGeometry(0.064, 0.078, 0.044), handBone, [hx, 0.865, 0.012]),
      // Thumb guard
      attachRigidGeometry(new THREE.CapsuleGeometry(0.013, 0.04, 4, 8), handBone, [hx - sign * 0.035, 0.86, 0.03], [0.4, 0, sign * 0.4]),
    ];
    // 4 padded finger bolsters curved slightly in grip pose
    for (let f = 0; f < 4; f++) {
      const fz = -0.016 + f * 0.016;
      parts.push(
        attachRigidGeometry(
          new THREE.CapsuleGeometry(0.011, 0.048, 4, 8),
          handBone,
          [hx, 0.815, fz + 0.018],
          [0.42, 0, 0]
        )
      );
    }
    return parts;
  };

  const glovesGeo = mergeSkinnedGeometries([
    ...makeGlove(1, B.LeftHand),
    ...makeGlove(-1, B.RightHand),
  ]);

  // 7. CRICKET SHOES (Sculpted upper + cleated rubber sole)
  const makeShoe = (sign, footBone) => {
    const fx = sign * 0.105;
    const upper = buildLoftedPart(
      [
        { cx: fx, cy: 0.025, cz: -0.045, rx: 0.046, rz: 0.048, weights: [[footBone, 1.0]] },
        { cx: fx, cy: 0.045, cz: 0.04, rx: 0.048, rz: 0.065, weights: [[footBone, 1.0]] },
        { cx: fx, cy: 0.042, cz: 0.135, rx: 0.046, rz: 0.055, weights: [[footBone, 1.0]] },
        { cx: fx, cy: 0.028, cz: 0.185, rx: 0.036, rz: 0.028, weights: [[footBone, 1.0]] },
      ],
      14
    );
    const ankleCollar = attachRigidGeometry(
      new THREE.CylinderGeometry(0.046, 0.052, 0.075, 14),
      footBone,
      [fx, 0.075, -0.005]
    );
    return [upper, ankleCollar];
  };

  const shoesGeo = mergeSkinnedGeometries([
    ...makeShoe(1, B.LeftFoot),
    ...makeShoe(-1, B.RightFoot),
  ]);

  const solesGeo = mergeSkinnedGeometries([
    attachRigidGeometry(new THREE.BoxGeometry(0.096, 0.022, 0.275), B.LeftFoot, [0.105, 0.011, 0.068]),
    attachRigidGeometry(new THREE.BoxGeometry(0.096, 0.022, 0.275), B.RightFoot, [-0.105, 0.011, 0.068]),
  ]);

  // Add all SkinnedMeshes to batterRoot
  const addSkinned = (name, geo, mat) => {
    const sm = new THREE.SkinnedMesh(geo, mat);
    sm.name = name;
    sm.castShadow = true;
    sm.receiveShadow = true;
    sm.bind(skeleton);
    batterRoot.add(sm);
    return sm;
  };

  batterRoot.add(bones[0]);
  addSkinned('JerseyMesh', jerseyGeo, mats.JerseyMat);
  addSkinned('TrimMesh', trimGeo, mats.TrimMat);
  addSkinned('TrouserMesh', trouserGeo, mats.TrouserMat);
  addSkinned('SkinMesh', skinGeo, mats.SkinMat);
  addSkinned('EyeWhiteMesh', eyeWhiteGeo, mats.EyeWhiteMat);
  addSkinned('IrisMesh', irisGeo, mats.IrisMat);
  addSkinned('HairMesh', hairGeo, mats.HairMat);
  addSkinned('HelmetMesh', helmetGeo, mats.HelmetMat);
  addSkinned('GrilleMesh', grilleGeo, mats.GrilleMat);
  addSkinned('PadsMesh', padsGeo, mats.PadMat);
  addSkinned('StrapsMesh', strapsGeo, mats.StrapMat);
  addSkinned('GlovesMesh', glovesGeo, mats.GloveMat);
  addSkinned('ShoesMesh', shoesGeo, mats.ShoeMat);
  addSkinned('SolesMesh', solesGeo, mats.SoleMat);

  // 8. PROFESSIONAL WOODEN CRICKET BAT attached to LeftHand (Top Hand)
  const batGroup = new THREE.Group();
  batGroup.name = 'BatSocket';
  batGroup.position.set(0, -0.10, 0.02);

  // Sculpted English-willow blade with spine ridge & bevelled edges (0.56m blade + 0.29m handle = 0.85m)
  const bladeGeo = new THREE.BoxGeometry(0.108, 0.56, 0.036, 4, 8, 2);
  const bPos = bladeGeo.attributes.position;
  for (let i = 0; i < bPos.count; i++) {
    const x = bPos.getX(i);
    const y = bPos.getY(i);
    const z = bPos.getZ(i);
    // Taper shoulder near top (y > 0.20)
    if (y > 0.20) {
      const f = 1 - ((y - 0.20) / 0.08) * 0.65;
      bPos.setX(i, x * Math.max(0.28, f));
    }
    // Convex spine ridge on back (-Z), flat slightly bowed face (+Z)
    if (z < 0) {
      const spineBoost = (1 - Math.abs(x) / 0.055) * 0.024;
      bPos.setZ(i, z - spineBoost);
    } else {
      const edgeBevel = (Math.abs(x) / 0.055) * 0.005;
      bPos.setZ(i, z - edgeBevel);
    }
  }
  bladeGeo.computeVertexNormals();

  const bladeMesh = new THREE.Mesh(bladeGeo, mats.BatWoodMat);
  bladeMesh.name = 'BatBladeMesh';
  bladeMesh.position.set(0, -0.54, 0);
  bladeMesh.castShadow = true;

  const handleMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.017, 0.019, 0.29, 12),
    mats.BatGripMat
  );
  handleMesh.name = 'BatHandleMesh';
  handleMesh.position.set(0, -0.12, 0);
  handleMesh.castShadow = true;

  const toeGuardMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.106, 0.018, 0.034),
    mats.SoleMat
  );
  toeGuardMesh.position.set(0, -0.822, 0);

  batGroup.add(bladeMesh, handleMesh, toeGuardMesh);
  boneMap.LeftHand.add(batGroup);

  // ---------------- 10 Authentic Skeletal Batting Animations ----------------
  const animations = buildBattingAnimations(bones);

  return { scene, animations };
}

/**
 * Helper to compile smooth keyframed AnimationClips from human pose descriptors.
 * Each pose keyframe specifies Euler [rx, ry, rz] overrides per bone (0,0,0 = bind T-pose)
 * plus optional Hips offset [dx, dy, dz].
 */
function compilePoseClip(name, duration, keyframes, bones) {
  const times = keyframes.map((k) => k.t);
  const tracks = [];

  // Hips translation track
  const hipBase = [0, 0.96, 0];
  const hipValues = [];
  for (const kf of keyframes) {
    const off = kf.hipsOffset || [0, 0, 0];
    hipValues.push(hipBase[0] + off[0], hipBase[1] + off[1], hipBase[2] + off[2]);
  }
  tracks.push(new THREE.VectorKeyframeTrack('Hips.position', times, hipValues));

  // Rotation tracks for every bone touched by any keyframe
  const touchedBones = new Set();
  for (const kf of keyframes) {
    Object.keys(kf.bones || {}).forEach((bn) => touchedBones.add(bn));
  }

  const euler = new THREE.Euler(0, 0, 0, 'XYZ');
  const quat = new THREE.Quaternion();

  for (const boneName of touchedBones) {
    const qValues = [];
    for (const kf of keyframes) {
      const [rx, ry, rz] = kf.bones?.[boneName] || [0, 0, 0];
      euler.set(rx, ry, rz, 'XYZ');
      quat.setFromEuler(euler);
      qValues.push(quat.x, quat.y, quat.z, quat.w);
    }
    tracks.push(new THREE.QuaternionKeyframeTrack(`${boneName}.quaternion`, times, qValues));
  }

  return new THREE.AnimationClip(name, duration, tracks);
}

// Base side-on cricket batting stance pose (right-handed batter looking toward +Z)
const STANCE_POSE = {
  hipsOffset: [0, -0.07, 0],
  bones: {
    Hips: [0.16, -1.26, 0.0], // Side-on crouch: Left hip points down pitch (+Z), chest toward off-side (-X)
    Spine: [0.14, 0.0, 0.04],
    Chest: [0.12, 0.06, 0.04],
    Neck: [-0.08, 0.55, 0.0],
    Head: [-0.12, 0.62, 0.0], // Eyes locked onto bowler (+Z)
    LeftThigh: [-0.42, 0.10, -0.18],
    LeftShin: [0.58, 0, 0],
    LeftFoot: [-0.18, 0, 0.08],
    RightThigh: [-0.36, -0.10, 0.18],
    RightShin: [0.52, 0, 0],
    RightFoot: [-0.16, 0, -0.08],
    LeftShoulder: [0, 0, -0.08],
    LeftUpperArm: [0.52, 0.25, -0.45],
    LeftForearm: [-0.85, 0.15, 0.35],
    LeftHand: [0.22, -0.35, -0.15],
    RightShoulder: [0, 0, 0.08],
    RightUpperArm: [0.62, -0.35, 0.42],
    RightForearm: [-1.05, -0.20, -0.30],
    RightHand: [0.15, 0.25, 0.10],
  },
};

function mergePose(base, overrides) {
  return {
    hipsOffset: overrides.hipsOffset || base.hipsOffset,
    bones: {
      ...base.bones,
      ...(overrides.bones || {}),
    },
  };
}

function buildBattingAnimations(bones) {
  // 1. ReadyStance (poised pre-delivery focus)
  const ready = compilePoseClip(
    'ReadyStance',
    1.2,
    [
      { t: 0, ...STANCE_POSE },
      {
        t: 0.6,
        ...mergePose(STANCE_POSE, {
          hipsOffset: [0, -0.085, 0],
          bones: {
            Chest: [0.14, 0.06, 0.04],
            LeftHand: [0.28, -0.35, -0.15],
          },
        }),
      },
      { t: 1.2, ...STANCE_POSE },
    ],
    bones
  );

  // 2. IdleBreathing (subtle breathing, slight bat tap & head poise)
  const idle = compilePoseClip(
    'IdleBreathing',
    2.4,
    [
      { t: 0, ...STANCE_POSE },
      {
        t: 0.7,
        ...mergePose(STANCE_POSE, {
          hipsOffset: [0, -0.06, 0],
          bones: {
            Chest: [0.09, 0.05, 0.03],
            LeftUpperArm: [0.46, 0.22, -0.42],
            LeftHand: [0.15, -0.35, -0.15],
          },
        }),
      },
      {
        t: 1.4,
        ...mergePose(STANCE_POSE, {
          hipsOffset: [0, -0.078, 0],
          bones: {
            Chest: [0.15, 0.07, 0.05],
            LeftUpperArm: [0.56, 0.26, -0.46],
            LeftHand: [0.26, -0.35, -0.15],
          },
        }),
      },
      { t: 2.4, ...STANCE_POSE },
    ],
    bones
  );

  // 3. DefensiveShot (forward stride, soft dead-bat block)
  const defensive = compilePoseClip(
    'DefensiveShot',
    0.9,
    [
      { t: 0, ...STANCE_POSE },
      {
        t: 0.25, // Backlift
        ...mergePose(STANCE_POSE, {
          hipsOffset: [0, -0.06, 0.05],
          bones: {
            LeftUpperArm: [0.95, 0.15, -0.35],
            LeftForearm: [-1.15, 0.1, 0.2],
            RightUpperArm: [0.98, -0.25, 0.35],
            RightForearm: [-1.25, -0.15, -0.2],
            LeftThigh: [-0.55, 0.1, -0.15],
          },
        }),
      },
      {
        t: 0.52, // Contact: front foot planted forward (+Z), vertical bat angled down
        ...mergePose(STANCE_POSE, {
          hipsOffset: [0, -0.12, 0.32],
          bones: {
            Hips: [0.26, -1.12, 0.0],
            Chest: [0.22, 0.05, 0.05],
            Neck: [-0.12, 0.45, 0],
            Head: [-0.16, 0.55, 0],
            LeftThigh: [-0.82, 0.05, -0.12],
            LeftShin: [0.85, 0, 0],
            RightThigh: [0.15, -0.08, 0.15],
            RightShin: [0.22, 0, 0],
            LeftUpperArm: [1.05, 0.12, -0.22],
            LeftForearm: [-0.45, 0.05, 0.1],
            LeftHand: [0.35, -0.25, -0.1],
            RightUpperArm: [1.02, -0.22, 0.28],
            RightForearm: [-0.55, -0.1, -0.1],
          },
        }),
      },
      {
        t: 0.9,
        ...mergePose(STANCE_POSE, {
          hipsOffset: [0, -0.10, 0.24],
          bones: {
            LeftThigh: [-0.72, 0.05, -0.12],
            LeftShin: [0.78, 0, 0],
            LeftUpperArm: [0.95, 0.12, -0.25],
            LeftForearm: [-0.55, 0.05, 0.1],
          },
        }),
      },
    ],
    bones
  );

  // 4. FrontFootDrive (classical deep stride, high elbow full arc)
  const frontDrive = compilePoseClip(
    'FrontFootDrive',
    1.0,
    [
      { t: 0, ...STANCE_POSE },
      {
        t: 0.24, // High backlift
        ...mergePose(STANCE_POSE, {
          hipsOffset: [0, -0.05, 0.08],
          bones: {
            Chest: [0.10, -0.18, 0.05],
            LeftUpperArm: [1.28, 0.15, -0.35],
            LeftForearm: [-1.18, 0.15, 0.25],
            RightUpperArm: [1.32, -0.25, 0.42],
            RightForearm: [-1.25, -0.15, -0.25],
          },
        }),
      },
      {
        t: 0.52, // Ball contact at crease
        ...mergePose(STANCE_POSE, {
          hipsOffset: [0, -0.16, 0.44],
          bones: {
            Hips: [0.28, -1.05, 0],
            Spine: [0.18, 0.08, 0.05],
            Chest: [0.22, 0.16, 0.06],
            Neck: [-0.14, 0.38, 0],
            Head: [-0.18, 0.42, 0],
            LeftThigh: [-0.95, 0.04, -0.10],
            LeftShin: [0.96, 0, 0],
            RightThigh: [0.34, -0.06, 0.14],
            RightShin: [0.18, 0, 0],
            LeftUpperArm: [1.32, 0.10, -0.18],
            LeftForearm: [-0.28, 0.05, 0.10],
            LeftHand: [0.25, -0.20, -0.08],
            RightUpperArm: [1.26, -0.18, 0.24],
            RightForearm: [-0.36, -0.08, -0.10],
          },
        }),
      },
      {
        t: 0.82, // High-elbow classical follow-through arc
        ...mergePose(STANCE_POSE, {
          hipsOffset: [0, -0.14, 0.42],
          bones: {
            Hips: [0.20, -0.92, 0],
            Chest: [0.10, 0.24, 0.04],
            Neck: [-0.10, 0.30, 0],
            Head: [-0.12, 0.36, 0],
            LeftThigh: [-0.88, 0.04, -0.10],
            LeftShin: [0.90, 0, 0],
            RightThigh: [0.30, -0.06, 0.14],
            LeftUpperArm: [2.05, 0.18, -0.22],
            LeftForearm: [-0.55, 0.10, 0.15],
            LeftHand: [-0.10, -0.20, -0.10],
            RightUpperArm: [1.95, -0.22, 0.28],
            RightForearm: [-0.65, -0.12, -0.15],
          },
        }),
      },
      { t: 1.0, ...STANCE_POSE },
    ],
    bones
  );

  // 5. BackFootDrive (weight shifted back onto right leg, crisp punch)
  const backDrive = compilePoseClip(
    'BackFootDrive',
    0.95,
    [
      { t: 0, ...STANCE_POSE },
      {
        t: 0.24, // Step back & across
        ...mergePose(STANCE_POSE, {
          hipsOffset: [0, -0.03, -0.22],
          bones: {
            Hips: [0.08, -1.32, 0],
            Chest: [0.06, -0.12, 0],
            RightThigh: [-0.45, -0.08, 0.12],
            RightShin: [0.58, 0, 0],
            LeftThigh: [-0.15, 0.08, -0.15],
            LeftShin: [0.22, 0, 0],
            LeftUpperArm: [1.18, 0.18, -0.40],
            LeftForearm: [-1.10, 0.15, 0.25],
            RightUpperArm: [1.22, -0.24, 0.40],
            RightForearm: [-1.15, -0.15, -0.25],
          },
        }),
      },
      {
        t: 0.50, // Back-foot punch contact
        ...mergePose(STANCE_POSE, {
          hipsOffset: [0, -0.02, -0.24],
          bones: {
            Hips: [0.10, -1.16, 0],
            Chest: [0.12, 0.14, 0.02],
            Neck: [-0.08, 0.48, 0],
            Head: [-0.10, 0.52, 0],
            RightThigh: [-0.42, -0.08, 0.12],
            RightShin: [0.52, 0, 0],
            LeftThigh: [-0.08, 0.08, -0.16],
            LeftShin: [0.18, 0, 0],
            LeftUpperArm: [1.25, 0.10, -0.25],
            LeftForearm: [-0.32, 0.05, 0.12],
            RightUpperArm: [1.20, -0.18, 0.28],
            RightForearm: [-0.40, -0.08, -0.12],
          },
        }),
      },
      {
        t: 0.78,
        ...mergePose(STANCE_POSE, {
          hipsOffset: [0, -0.03, -0.20],
          bones: {
            LeftUpperArm: [1.75, 0.15, -0.25],
            LeftForearm: [-0.55, 0.08, 0.12],
            RightUpperArm: [1.70, -0.20, 0.28],
            RightForearm: [-0.62, -0.10, -0.12],
          },
        }),
      },
      { t: 0.95, ...STANCE_POSE },
    ],
    bones
  );

  // 6. PullShot (back-foot pivot, horizontal cross-bat leg-side swing)
  const pull = compilePoseClip(
    'PullShot',
    0.95,
    [
      { t: 0, ...STANCE_POSE },
      {
        t: 0.24, // Weight back, hands cocked high over right shoulder
        ...mergePose(STANCE_POSE, {
          hipsOffset: [0.04, -0.02, -0.20],
          bones: {
            Hips: [0.06, -1.42, 0],
            Chest: [0.04, -0.24, -0.08],
            RightThigh: [-0.44, -0.08, 0.14],
            RightShin: [0.56, 0, 0],
            LeftThigh: [-0.10, 0.10, -0.22],
            LeftUpperArm: [1.45, -0.25, -0.58],
            LeftForearm: [-1.15, 0.20, 0.35],
            RightUpperArm: [1.50, -0.45, 0.45],
            RightForearm: [-1.20, -0.20, -0.25],
          },
        }),
      },
      {
        t: 0.50, // Explosive hip swivel toward leg-side (+X) with horizontal bat
        ...mergePose(STANCE_POSE, {
          hipsOffset: [0.02, -0.04, -0.18],
          bones: {
            Hips: [0.10, -0.48, 0],
            Spine: [0.08, 0.22, 0],
            Chest: [0.10, 0.34, -0.06],
            Neck: [-0.08, 0.10, 0],
            Head: [-0.10, 0.14, 0],
            RightThigh: [-0.40, -0.10, 0.16],
            RightShin: [0.52, 0, 0],
            LeftThigh: [-0.12, 0.12, -0.24],
            LeftUpperArm: [1.35, 0.55, -0.78],
            LeftForearm: [-0.40, 0.15, 0.25],
            LeftHand: [0.15, 0.40, -0.45],
            RightUpperArm: [1.28, 0.35, 0.45],
            RightForearm: [-0.52, -0.15, -0.20],
          },
        }),
      },
      {
        t: 0.78, // Wrists rolled over finish around left shoulder
        ...mergePose(STANCE_POSE, {
          hipsOffset: [0.02, -0.04, -0.14],
          bones: {
            Hips: [0.08, -0.25, 0],
            Chest: [0.08, 0.42, -0.05],
            LeftUpperArm: [1.55, 0.88, -0.62],
            LeftForearm: [-0.85, 0.22, 0.25],
            RightUpperArm: [1.48, 0.65, 0.35],
            RightForearm: [-0.92, -0.18, -0.20],
          },
        }),
      },
      { t: 0.95, ...STANCE_POSE },
    ],
    bones
  );

  // 7. CutShot (back & across, flashing horizontal blade to off-side)
  const cut = compilePoseClip(
    'CutShot',
    0.92,
    [
      { t: 0, ...STANCE_POSE },
      {
        t: 0.22, // Step back & leg-side to create room
        ...mergePose(STANCE_POSE, {
          hipsOffset: [0.14, -0.03, -0.22],
          bones: {
            Hips: [0.08, -1.48, 0],
            Chest: [0.06, -0.18, 0.08],
            LeftUpperArm: [1.40, -0.15, -0.65],
            LeftForearm: [-1.18, 0.15, 0.28],
            RightUpperArm: [1.45, -0.35, 0.55],
            RightForearm: [-1.22, -0.15, -0.25],
          },
        }),
      },
      {
        t: 0.48, // Crisp high-to-low square cut
        ...mergePose(STANCE_POSE, {
          hipsOffset: [0.14, -0.06, -0.20],
          bones: {
            Hips: [0.14, -1.55, 0],
            Chest: [0.16, -0.05, 0.12],
            Neck: [-0.10, 0.72, 0],
            Head: [-0.12, 0.78, 0],
            LeftUpperArm: [1.22, -0.58, -0.82],
            LeftForearm: [-0.32, 0.10, 0.15],
            LeftHand: [0.10, -0.55, 0.35],
            RightUpperArm: [1.18, -0.65, 0.42],
            RightForearm: [-0.38, -0.10, -0.15],
          },
        }),
      },
      {
        t: 0.74,
        ...mergePose(STANCE_POSE, {
          hipsOffset: [0.12, -0.06, -0.18],
          bones: {
            Hips: [0.14, -1.48, 0],
            LeftUpperArm: [1.05, -0.78, -0.72],
            LeftForearm: [-0.45, 0.12, 0.15],
            RightUpperArm: [1.00, -0.82, 0.38],
            RightForearm: [-0.48, -0.12, -0.15],
          },
        }),
      },
      { t: 0.92, ...STANCE_POSE },
    ],
    bones
  );

  // 8. SweepShot (deep front-knee drop, low horizontal sweep)
  const sweep = compilePoseClip(
    'SweepShot',
    1.0,
    [
      { t: 0, ...STANCE_POSE },
      {
        t: 0.28, // Drop down low on front knee
        ...mergePose(STANCE_POSE, {
          hipsOffset: [0, -0.34, 0.28],
          bones: {
            Hips: [0.34, -1.18, 0],
            Spine: [0.24, 0, 0.05],
            Chest: [0.22, -0.15, 0.05],
            Neck: [-0.18, 0.55, 0],
            Head: [-0.22, 0.62, 0],
            LeftThigh: [-1.18, 0.05, -0.12],
            LeftShin: [1.32, 0, 0],
            RightThigh: [0.42, -0.08, 0.15],
            RightShin: [1.05, 0, 0],
            LeftUpperArm: [1.28, -0.15, -0.58],
            LeftForearm: [-1.05, 0.15, 0.28],
            RightUpperArm: [1.32, -0.35, 0.48],
            RightForearm: [-1.12, -0.15, -0.22],
          },
        }),
      },
      {
        t: 0.54, // Sweep bat horizontally across pitch
        ...mergePose(STANCE_POSE, {
          hipsOffset: [0, -0.36, 0.32],
          bones: {
            Hips: [0.36, -0.78, 0],
            Spine: [0.22, 0.18, 0],
            Chest: [0.24, 0.28, -0.04],
            Neck: [-0.16, 0.28, 0],
            Head: [-0.18, 0.32, 0],
            LeftThigh: [-1.20, 0.05, -0.12],
            LeftShin: [1.34, 0, 0],
            RightThigh: [0.46, -0.08, 0.15],
            RightShin: [1.08, 0, 0],
            LeftUpperArm: [1.22, 0.48, -0.75],
            LeftForearm: [-0.35, 0.12, 0.18],
            LeftHand: [0.12, 0.38, -0.42],
            RightUpperArm: [1.18, 0.32, 0.42],
            RightForearm: [-0.45, -0.12, -0.18],
          },
        }),
      },
      {
        t: 0.80,
        ...mergePose(STANCE_POSE, {
          hipsOffset: [0, -0.30, 0.28],
          bones: {
            Hips: [0.30, -0.62, 0],
            LeftUpperArm: [1.45, 0.78, -0.62],
            LeftForearm: [-0.68, 0.15, 0.20],
            RightUpperArm: [1.38, 0.58, 0.38],
            RightForearm: [-0.75, -0.15, -0.20],
          },
        }),
      },
      { t: 1.0, ...STANCE_POSE },
    ],
    bones
  );

  // 9. LoftedShot (explosive front-foot clear into full high-arc six-hitting swing)
  const lofted = compilePoseClip(
    'LoftedShot',
    1.05,
    [
      { t: 0, ...STANCE_POSE },
      {
        t: 0.25, // Deep coil & high backlift
        ...mergePose(STANCE_POSE, {
          hipsOffset: [0.08, -0.10, 0.06],
          bones: {
            Hips: [0.20, -1.36, 0],
            Chest: [0.16, -0.26, 0.08],
            LeftUpperArm: [1.58, 0.18, -0.42],
            LeftForearm: [-1.22, 0.18, 0.28],
            RightUpperArm: [1.62, -0.28, 0.48],
            RightForearm: [-1.28, -0.18, -0.28],
          },
        }),
      },
      {
        t: 0.52, // Upward driving contact
        ...mergePose(STANCE_POSE, {
          hipsOffset: [0.04, -0.14, 0.38],
          bones: {
            Hips: [0.22, -0.82, 0],
            Spine: [0.06, 0.16, 0],
            Chest: [0.04, 0.26, 0],
            Neck: [-0.14, 0.26, 0],
            Head: [-0.18, 0.28, 0],
            LeftThigh: [-0.88, 0.05, -0.12],
            LeftShin: [0.90, 0, 0],
            RightThigh: [0.28, -0.06, 0.14],
            LeftUpperArm: [1.62, 0.22, -0.22],
            LeftForearm: [-0.22, 0.06, 0.10],
            LeftHand: [0.05, -0.15, -0.08],
            RightUpperArm: [1.55, -0.12, 0.28],
            RightForearm: [-0.28, -0.08, -0.10],
          },
        }),
      },
      {
        t: 0.82, // Towering high follow-through finish
        ...mergePose(STANCE_POSE, {
          hipsOffset: [0.02, -0.08, 0.34],
          bones: {
            Hips: [0.08, -0.58, 0],
            Spine: [-0.08, 0.24, 0],
            Chest: [-0.12, 0.34, 0],
            Neck: [-0.16, 0.18, 0],
            Head: [-0.22, 0.18, 0],
            LeftUpperArm: [2.42, 0.35, -0.32],
            LeftForearm: [-0.62, 0.14, 0.18],
            RightUpperArm: [2.32, -0.10, 0.35],
            RightForearm: [-0.68, -0.14, -0.18],
          },
        }),
      },
      { t: 1.05, ...STANCE_POSE },
    ],
    bones
  );

  // 10. FollowThrough (graceful balanced post-shot hold returning to guard)
  const followThrough = compilePoseClip(
    'FollowThrough',
    1.1,
    [
      {
        t: 0,
        ...mergePose(STANCE_POSE, {
          hipsOffset: [0, -0.12, 0.32],
          bones: {
            Hips: [0.16, -0.82, 0],
            Chest: [0.04, 0.26, 0.02],
            Neck: [-0.12, 0.28, 0],
            Head: [-0.14, 0.32, 0],
            LeftThigh: [-0.78, 0.04, -0.10],
            LeftShin: [0.80, 0, 0],
            LeftUpperArm: [2.05, 0.22, -0.24],
            LeftForearm: [-0.58, 0.10, 0.14],
            RightUpperArm: [1.95, -0.20, 0.28],
            RightForearm: [-0.65, -0.12, -0.14],
          },
        }),
      },
      {
        t: 0.55,
        ...mergePose(STANCE_POSE, {
          hipsOffset: [0, -0.09, 0.16],
          bones: {
            Hips: [0.16, -1.04, 0],
            Chest: [0.10, 0.14, 0.03],
            LeftUpperArm: [1.22, 0.20, -0.35],
            LeftForearm: [-0.72, 0.12, 0.22],
            RightUpperArm: [1.18, -0.26, 0.34],
            RightForearm: [-0.82, -0.14, -0.20],
          },
        }),
      },
      { t: 1.1, ...STANCE_POSE },
    ],
    bones
  );

  return [
    idle,
    ready,
    defensive,
    frontDrive,
    backDrive,
    pull,
    cut,
    sweep,
    lofted,
    followThrough,
  ];
}

// ---------------- Export to public/models/cricket_batter.glb ----------------
const outDir = path.join('public', 'models');
fs.mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, 'cricket_batter.glb');

const { scene, animations } = buildRealisticBatterScene();
const exporter = new GLTFExporter();

exporter.parse(
  scene,
  (glbBuffer) => {
    const buf = Buffer.from(glbBuffer);
    fs.writeFileSync(outFile, buf);
    console.log(`Generated ${outFile} (${(buf.length / 1024).toFixed(1)} KB)`);

    // Round-trip verify via GLTFLoader
    new GLTFLoader().parse(
      glbBuffer,
      '',
      (gltf) => {
        console.log('Verified GLB animations:', gltf.animations.map((a) => `${a.name} (${a.duration}s)`));
      },
      (err) => {
        console.error('GLB verification error:', err);
        process.exit(1);
      }
    );
  },
  (err) => {
    console.error('GLTFExporter failed:', err);
    process.exit(1);
  },
  { binary: true, animations }
);
