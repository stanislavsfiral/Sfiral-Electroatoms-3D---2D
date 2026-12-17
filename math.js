import * as THREE from 'three';

export const R_0 = 70;
export const K_Z = 7 / 9;
export const OMEGA_0 = 2.5 * Math.PI;
export const C2_COEFF = 6 - (Math.PI * Math.PI) / 8;
export const DIAG_RAY = new THREE.Matrix4().makeRotationY(Math.PI / 4);
export const S2 = Math.SQRT2;
export const MAX_SPHERE_AXES = 256;

const _pTmp = new THREE.Vector3();
const _dTmp = new THREE.Vector3();
const _T1 = new THREE.Vector3();
const _U1 = new THREE.Vector3();
const _U2 = new THREE.Vector3();

export function evalBranch0AndDeriv(u, mode, outPos, outDeriv) {
  let x, y, dx, dy;
  if (u <= 0.8) {
    const ang = OMEGA_0 * u;
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    x = R_0 * c;
    y = R_0 * s;
    dx = -R_0 * OMEGA_0 * s;
    dy =  R_0 * OMEGA_0 * c;
  } else {
    const p = 5 * (u - 0.8);
    const q = 1 - p;
    if (mode === 'c1') {
      const ang = Math.PI * p;
      x = 0.5 * R_0 * (1 + Math.cos(ang));
      y = 0.5 * R_0 * Math.sin(ang);
      dx = -0.5 * R_0 * Math.PI * 5 * Math.sin(ang);
      dy =  0.5 * R_0 * Math.PI * 5 * Math.cos(ang);
    } else {
      const polyX = 1 + 3 * p + C2_COEFF * p * p;
      const dPolyX_dp = 3 + 2 * C2_COEFF * p;
      x = R_0 * q * q * q * polyX;
      dx = 5 * R_0 * (-3 * q * q * polyX + q * q * q * dPolyX_dp);

      const w = p * q;
      const dw_dp = 1 - 2 * p;
      y = 0.5 * Math.PI * R_0 * w * (1 + w);
      dy = 5 * 0.5 * Math.PI * R_0 * dw_dp * (1 + 2 * w);
    }
  }
  outPos.set(x, y, 90 * (1 - u));
  outDeriv.set(dx, dy, -90);
}

export function evalSfiralPointAndVel(t, mode, outPos, outVel) {
  if (t >= 0) {
    evalBranch0AndDeriv(1 - t, mode, _pTmp, _dTmp);
    outPos.copy(_pTmp);
    outVel.set(-_dTmp.x, -_dTmp.y, -_dTmp.z);
  } else {
    evalBranch0AndDeriv(1 + t, mode, _pTmp, _dTmp);
    outPos.set(-_pTmp.x, -_pTmp.y, -_pTmp.z);
    outVel.set(-_dTmp.x, -_dTmp.y, -_dTmp.z);
  }
}

export function evalAlpha1(s) {
  const evalAlpha0 = (u) => {
    if (u <= 0.8) return OMEGA_0 * (u - 0.8);
    const p = 5 * (u - 0.8);
    return 0.2 * OMEGA_0 * p * Math.pow(1 - p, 3) * (1 + 3 * p);
  };
  return s >= 0 ? -evalAlpha0(1 - s) : -evalAlpha0(1 + s);
}

// Используется только для фазовых импульсов (точки), основная сетка деформируется на GPU
export function evalDeformedSfiralPointAndVel(t, mode, waveM, waveN, waveMMode, phaseP, outPos, outVel) {
  evalSfiralPointAndVel(t, mode, outPos, outVel);
  if (waveM <= 0.0001) return;

  _T1.copy(outVel).normalize();
  const xyLen = Math.hypot(_T1.x, _T1.y);
  if (xyLen > 1e-7) _U1.set(-_T1.y / xyLen, _T1.x / xyLen, 0);
  else _U1.set(1, 0, 0);
  _U2.crossVectors(_T1, _U1).normalize();

  const arg = Math.PI * 0.5 * (t + 1.0);
  const polePin = Math.pow(Math.max(0.0, Math.sin(arg)), 2.0);
  const sCenterGuard = Math.tanh(Math.pow(Math.abs(t) * 4.5, 2.0));
  const pArg = Math.PI * 0.5 * phaseP;

  const standing = (
    Math.cos(waveN * arg) * Math.cos(waveMMode * pArg) -
    Math.cos(waveMMode * arg) * Math.cos(waveN * pArg)
  );
  const amp = waveM * 7.5 * polePin * sCenterGuard * standing;

  outPos
    .addScaledVector(_U1, amp * Math.cos(arg))
    .addScaledVector(_U2, amp * Math.sin(arg));
}

function generateAntipodalGeoSphereAxes(subdivisions) {
  const phi = (1 + Math.sqrt(5)) / 2;
  let verts = [
    new THREE.Vector3(-1,  phi, 0), new THREE.Vector3( 1,  phi, 0),
    new THREE.Vector3(-1, -phi, 0), new THREE.Vector3( 1, -phi, 0),
    new THREE.Vector3(0, -1,  phi), new THREE.Vector3(0,  1,  phi),
    new THREE.Vector3(0, -1, -phi), new THREE.Vector3(0,  1, -phi),
    new THREE.Vector3( phi, 0, -1), new THREE.Vector3( phi, 0,  1),
    new THREE.Vector3(-phi, 0, -1), new THREE.Vector3(-phi, 0,  1)
  ].map(v => v.normalize());

  let faces = [
    [0,11,5], [0,5,1], [0,1,7], [0,7,10], [0,10,11],
    [1,5,9], [5,11,4], [11,10,2], [10,7,6], [7,1,8],
    [3,9,4], [3,4,2], [3,2,6], [3,6,8], [3,8,9],
    [4,9,5], [2,4,11], [6,2,10], [8,6,7], [9,8,1]
  ];

  for (let s = 0; s < subdivisions; s++) {
    const midCache = new Map();
    const getMid = (i1, i2) => {
      const key = i1 < i2 ? `${i1}_${i2}` : `${i2}_${i1}`;
      if (midCache.has(key)) return midCache.get(key);
      const v = new THREE.Vector3().addVectors(verts[i1], verts[i2]).normalize();
      const idx = verts.length;
      verts.push(v);
      midCache.set(key, idx);
      return idx;
    };
    const nextFaces = [];
    for (const [a, b, c] of faces) {
      const ab = getMid(a, b), bc = getMid(b, c), ca = getMid(c, a);
      nextFaces.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
    }
    faces = nextFaces;
  }

  const axes = [];
  for (const v of verts) {
    if (!axes.some(ex => Math.abs(v.dot(ex)) > 0.9995)) axes.push(v.clone());
  }
  axes.sort((a, b) => Math.abs(b.z) - Math.abs(a.z));
  return axes;
}

const EXACT_SYMMETRY_AXES = {
  1: [new THREE.Vector3(0, 0, 1)],
  3: [new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0)],
  6: generateAntipodalGeoSphereAxes(0),
  21: generateAntipodalGeoSphereAxes(1),
  81: generateAntipodalGeoSphereAxes(2)
};

const FIB_CACHE = new Map();

export function getUniformSphereAxes(count) {
  const n = Math.max(1, Math.min(MAX_SPHERE_AXES, Math.round(count)));
  if (EXACT_SYMMETRY_AXES[n]) return EXACT_SYMMETRY_AXES[n];
  if (FIB_CACHE.has(n)) return FIB_CACHE.get(n);

  const axes = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const z = 1 - (i + 0.5) / n;
    const r = Math.sqrt(Math.max(0, 1 - z * z));
    const theta = i * goldenAngle;
    axes.push(new THREE.Vector3(Math.cos(theta) * r, Math.sin(theta) * r, z).normalize());
  }
  FIB_CACHE.set(n, axes);
  return axes;
}

// Базовая сетка + статический атрибут aWaveDir для мгновенной деформации в вершинном шейдере GPU
export function buildExactDesmosGeometry(smoothMode, bodyShape, radius, _waveM, _waveN, _waveMMode, _phaseP, lodSteps, lodRadial) {
  const steps = Math.max(8, lodSteps);
  const radialSegs = bodyShape === 'ribbon' ? 2 : lodRadial;
  const positions = [];
  const normals = [];
  const uvs = [];
  const waveDirs = [];
  const indices = [];

  const p0 = new THREE.Vector3();
  const v1 = new THREE.Vector3();
  const T1 = new THREE.Vector3();
  const U1 = new THREE.Vector3();
  const U2 = new THREE.Vector3();
  const offsetDir = new THREE.Vector3();
  const surfNorm = new THREE.Vector3();

  for (let i = 0; i <= steps; i++) {
    const uNorm = i / steps;
    const t = -1.0 + 2.0 * uNorm;

    evalSfiralPointAndVel(t, smoothMode, p0, v1);

    T1.copy(v1).normalize();
    const xyLen = Math.hypot(T1.x, T1.y);
    if (xyLen > 1e-7) U1.set(-T1.y / xyLen, T1.x / xyLen, 0);
    else U1.set(1, 0, 0);
    U2.crossVectors(_T1.copy(T1), U1).normalize();

    // Вектор смещения волны Хладни (не зависит от M, n, m и фазы — запекается один раз)
    const arg = Math.PI * uNorm;
    const polePin = Math.pow(Math.max(0.0, Math.sin(arg)), 2.0);
    const sCenterGuard = Math.tanh(Math.pow(Math.abs(t) * 4.5, 2.0));
    const wGain = 7.5 * polePin * sCenterGuard;
    const cArg = Math.cos(arg);
    const sArg = Math.sin(arg);
    const wx = (U1.x * cArg + U2.x * sArg) * wGain;
    const wy = (U1.y * cArg + U2.y * sArg) * wGain;
    const wz = (U1.z * cArg + U2.z * sArg) * wGain;

    const alpha = evalAlpha1(t);

    if (bodyShape === 'ribbon') {
      const halfW = radius * 2.6;
      offsetDir.copy(U1).multiplyScalar(Math.cos(alpha)).addScaledVector(U2, Math.sin(alpha));
      surfNorm.crossVectors(T1, offsetDir).normalize();

      positions.push(
        p0.x - offsetDir.x * halfW, p0.y - offsetDir.y * halfW, p0.z - offsetDir.z * halfW,
        p0.x + offsetDir.x * halfW, p0.y + offsetDir.y * halfW, p0.z + offsetDir.z * halfW
      );
      normals.push(surfNorm.x, surfNorm.y, surfNorm.z, surfNorm.x, surfNorm.y, surfNorm.z);
      uvs.push(uNorm, 0, uNorm, 1);
      waveDirs.push(wx, wy, wz, wx, wy, wz);

      if (i < steps) {
        const base = i * 2;
        indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
      }
    } else {
      for (let j = 0; j <= radialSegs; j++) {
        const phi = (j / radialSegs) * Math.PI * 2 + alpha;
        const c = Math.cos(phi);
        const s = Math.sin(phi);
        surfNorm.copy(U1).multiplyScalar(c).addScaledVector(U2, s).normalize();
        positions.push(
          p0.x + surfNorm.x * radius,
          p0.y + surfNorm.y * radius,
          p0.z + surfNorm.z * radius
        );
        normals.push(surfNorm.x, surfNorm.y, surfNorm.z);
        uvs.push(uNorm, j / radialSegs);
        waveDirs.push(wx, wy, wz);
      }
      if (i < steps) {
        const rowStride = radialSegs + 1;
        for (let j = 0; j < radialSegs; j++) {
          const a = i * rowStride + j;
          const b = (i + 1) * rowStride + j;
          const c = (i + 1) * rowStride + (j + 1);
          const d = i * rowStride + (j + 1);
          indices.push(a, d, b, b, d, c);
        }
      }
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setAttribute('aWaveDir', new THREE.Float32BufferAttribute(waveDirs, 3));
  geom.setIndex(indices);
  return geom;
}
