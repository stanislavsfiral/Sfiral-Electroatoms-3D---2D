import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  S2,
  MAX_SPHERE_AXES,
  evalDeformedSfiralPointAndVel,
  getUniformSphereAxes,
  buildExactDesmosGeometry
} from './math.js';
import {
  PERIOD_NAMES_RU,
  computeRybnikovExactNodes,
  buildCatalogAndNodes,
  buildElement2DSvg,
  renderRybnikov2DTable
} from './rybnikov_elements.js';
import { AudioPythagorasEngine } from './audio_pythagoras.js';

// =========================================================================
// 1. УВЕДОМЛЕНИЯ, ЛИМИТЫ 256 И БАЗА 255 ЭЛЕМЕНТОВ РЫБНИКОВА
// =========================================================================
function showToast(msg) {
  const b = document.getElementById('toastBanner');
  b.textContent = msg;
  b.style.display = 'block';
  clearTimeout(b._t);
  b._t = setTimeout(() => { b.style.display = 'none'; }, 3000);
}

const MAX_COPY_LIMIT = MAX_SPHERE_AXES; // 256
const MAX_COMBINED_BUDGET = 256;
let lastLimitToastAt = 0;

function notifyLimitOnce(msg) {
  const now = performance.now();
  if (now - lastLimitToastAt > 1200) {
    lastLimitToastAt = now;
    showToast(msg);
  }
}

function clampInt(val, min, max) {
  const n = parseInt(val, 10);
  if (Number.isNaN(n)) return min;
  return Math.max(min, Math.min(max, n));
}

function syncCopyInputs(axisVal, sphereVal) {
  const axR = document.getElementById('axis-count-range');
  const axN = document.getElementById('axis-count-num');
  const spR = document.getElementById('sphere-count-range');
  const spN = document.getElementById('sphere-count-num');
  if (axR) axR.value = axisVal;
  if (axN) axN.value = axisVal;
  if (spR) spR.value = sphereVal;
  if (spN) spN.value = sphereVal;
}

function updateBudgetBadge(axisVal, sphereVal) {
  const badge = document.getElementById('combo-budget-badge');
  if (!badge) return;
  const prod = axisVal * sphereVal;
  const mode = document.getElementById('combo-limit-mode')?.value || 'budget256';
  if (mode === 'exclusive') {
    const who = axisVal > 1 ? 'ось' : (sphereVal > 1 ? 'сфера' : 'база');
    badge.textContent = `${axisVal}×${sphereVal} = ${prod} / ${MAX_COPY_LIMIT} (${who})`;
  } else {
    badge.textContent = `${axisVal}×${sphereVal} = ${prod} / ${MAX_COMBINED_BUDGET}`;
  }
  badge.style.color = prod >= MAX_COMBINED_BUDGET ? '#fbbf24' : (prod > 128 ? '#38bdf8' : '#34d399');
}

function enforceCopyLimits(source, { rawAxis, rawSphere, silent = false } = {}) {
  const axR = document.getElementById('axis-count-range');
  const spR = document.getElementById('sphere-count-range');
  const mode = document.getElementById('combo-limit-mode')?.value || 'budget256';

  let axis = clampInt(rawAxis ?? axR?.value ?? 1, 1, MAX_COPY_LIMIT);
  let sphere = clampInt(rawSphere ?? spR?.value ?? 1, 1, MAX_COPY_LIMIT);

  if (mode === 'exclusive') {
    if (source === 'axis' && axis > 1 && sphere > 1) {
      sphere = 1;
      if (!silent) notifyLimitOnce('Режим «Только одно»: копии по сфере сброшены до 1');
    } else if (source === 'sphere' && sphere > 1 && axis > 1) {
      axis = 1;
      if (!silent) notifyLimitOnce('Режим «Только одно»: копии вокруг своей оси сброшены до 1');
    }
  } else if (axis * sphere > MAX_COMBINED_BUDGET) {
    if (source === 'axis') {
      sphere = Math.max(1, Math.floor(MAX_COMBINED_BUDGET / axis));
      if (!silent) notifyLimitOnce(`Бюджет 256: сфера снижена до ${sphere} (${axis}×${sphere}=${axis * sphere})`);
    } else {
      axis = Math.max(1, Math.floor(MAX_COMBINED_BUDGET / sphere));
      if (!silent) notifyLimitOnce(`Бюджет 256: ось снижена до ${axis} (${axis}×${sphere}=${axis * sphere})`);
    }
  }

  syncCopyInputs(axis, sphere);
  updateBudgetBadge(axis, sphere);
  return { axis, sphere };
}

// =========================================================================
// 1.1. СОСТОЯНИЕ ЖИВОГО МИКШЕРА (БАЗА ПОЛЬЗОВАТЕЛЯ ОТДЕЛЬНО ОТ МУЗЫКИ)
// =========================================================================
const manualBase = {
  stretch: 1.00,
  pulseSpeed: 0.9,
  waveM: 0.0,
  breathe: 0.0,
  spinSpeed: 0.0
};

const activeUserDrag = {
  stretch: false,
  pulseSpeed: false,
  waveM: false,
  breathe: false,
  spinSpeed: false
};

const lastMixerStr = {
  stretch: '1.00',
  pulseSpeed: '0.9',
  waveM: '0.00',
  breathe: '0.00',
  spinSpeed: '0.00'
};

const lastMixerBar = {
  stretch: 0,
  pulseSpeed: 0,
  waveM: 0,
  breathe: 0,
  spinSpeed: 0
};

const lastMixerLiveClass = {
  stretch: '',
  pulseSpeed: '',
  waveM: '',
  breathe: '',
  spinSpeed: ''
};

let autoYawRad = 0;

function setMixerVisual(key, rangeId, numId, barId, val, min, max, decimals, liveClass) {
  const r = document.getElementById(rangeId);
  const n = document.getElementById(numId);
  const bar = document.getElementById(barId);
  if (!r || !n) return;

  const clamped = Math.max(min, Math.min(max, val));
  const norm = max > min ? (clamped - min) / (max - min) : 0;

  if (bar) {
    const targetBar = liveClass ? Math.round(norm * 1000) / 1000 : 0;
    if (lastMixerBar[key] !== targetBar) {
      lastMixerBar[key] = targetBar;
      bar.style.transform = `scaleX(${targetBar})`;
    }
  }

  if (!activeUserDrag[key]) {
    const str = clamped.toFixed(decimals);
    if (lastMixerStr[key] !== str) {
      lastMixerStr[key] = str;
      r.value = str;
      n.value = str;
    }
  }

  const nextClass = liveClass || '';
  if (lastMixerLiveClass[key] !== nextClass) {
    r.classList.remove('mixer-live', 'mixer-live-emerald', 'mixer-live-amber');
    if (nextClass) r.classList.add(nextClass);
    lastMixerLiveClass[key] = nextClass;
  }
}

const { CATALOG, DB: ELEMENTS_DB } = buildCatalogAndNodes();

// =========================================================================
// 2. СЦЕНА, ЦЕНТРАЛЬНЫЙ ПИВОТ (0,0,0) И ПЕРСПЕКТИВНАЯ / ОРТОГРАФИЧЕСКАЯ КАМЕРЫ
// =========================================================================
const viewport = document.getElementById('viewport');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x050811);

const isMobile = window.innerWidth <= 768;
const aspect0 = window.innerWidth / window.innerHeight;
const BASE_ORTHO_HALF_H = 145;
const START_CAM_POS = new THREE.Vector3(185, 125, 295);

const perspCamera = new THREE.PerspectiveCamera(45, aspect0, 1, 20000);
perspCamera.position.copy(START_CAM_POS);

const orthoCamera = new THREE.OrthographicCamera(
  -BASE_ORTHO_HALF_H * aspect0,
   BASE_ORTHO_HALF_H * aspect0,
   BASE_ORTHO_HALF_H,
  -BASE_ORTHO_HALF_H,
  -5000,
   5000
);
orthoCamera.position.copy(START_CAM_POS);
orthoCamera.zoom = 1.0;
orthoCamera.updateProjectionMatrix();

let isOrthoMode = false;
let activeCamera = perspCamera;

const rootSpinGroup = new THREE.Group();
rootSpinGroup.position.set(0, 0, 0);
scene.add(rootSpinGroup);

const clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 150);
const _axisNormalTmp = new THREE.Vector3();

const geoWireGroup = new THREE.Group();
geoWireGroup.visible = false;
rootSpinGroup.add(geoWireGroup);

let lastSphereAxesRef = null;
function rebuildSphereAxesHelper(axes) {
  if (axes === lastSphereAxesRef) return;
  lastSphereAxesRef = axes;
  while (geoWireGroup.children.length > 0) {
    const ch = geoWireGroup.children[0];
    ch.geometry.dispose();
    ch.material.dispose();
    geoWireGroup.remove(ch);
  }
  const linePts = [];
  const R = 74.0;
  for (const v of axes) {
    linePts.push(-v.x * R, -v.y * R, -v.z * R, v.x * R, v.y * R, v.z * R);
  }
  const lineGeom = new THREE.BufferGeometry();
  lineGeom.setAttribute('position', new THREE.Float32BufferAttribute(linePts, 3));
  const lineMat = new THREE.LineBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.42, clippingPlanes: [clipPlane] });
  geoWireGroup.add(new THREE.LineSegments(lineGeom, lineMat));
}

let renderer = null;
let controls = null;
let needsRender = true;
let isRecording = false;

function requestRender() {
  needsRender = true;
}

function attachControlsToActiveCamera() {
  const prevPos = activeCamera.position.clone();
  const lockPivot = document.getElementById('lock-pivot-center')?.checked ?? true;
  if (controls) controls.dispose();

  controls = new OrbitControls(activeCamera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = !lockPivot;
  controls.target.set(0, 0, 0);
  activeCamera.position.copy(prevPos);
  activeCamera.lookAt(0, 0, 0);
  controls.addEventListener('change', () => {
    if (document.getElementById('lock-pivot-center')?.checked) {
      controls.target.set(0, 0, 0);
    }
    requestRender();
  });
  controls.update();
}

function setOrthographicMode(enableOrtho, silent = false) {
  if (isOrthoMode === enableOrtho) return;
  const oldPos = activeCamera.position.clone();
  if (oldPos.lengthSq() < 1e-4) oldPos.copy(START_CAM_POS);
  const dist = Math.max(10, oldPos.length());

  if (enableOrtho) {
    orthoCamera.position.copy(oldPos);
    orthoCamera.zoom = Math.max(0.2, Math.min(8.0, 350 / dist));
    orthoCamera.updateProjectionMatrix();
    activeCamera = orthoCamera;
    isOrthoMode = true;
  } else {
    const newDist = Math.max(40, Math.min(1800, 350 / Math.max(0.2, orthoCamera.zoom)));
    perspCamera.position.copy(oldPos).normalize().multiplyScalar(newDist);
    perspCamera.updateProjectionMatrix();
    activeCamera = perspCamera;
    isOrthoMode = false;
  }

  attachControlsToActiveCamera();
  const btn = document.getElementById('btnOrthoToggle');
  btn.textContent = isOrthoMode ? '📐 Ортография' : '🎥 Перспектива';
  btn.classList.toggle('active', isOrthoMode);
  if (!silent) {
    showToast(isOrthoMode
      ? 'Ортография: без перспективы (задняя часть скрыта за передней)'
      : 'Перспектива: классический 3D-объём');
  }
  requestRender();
}

function updateClippingPlane(stretchOverride = null) {
  if (!renderer) return;
  if (!document.getElementById('slice-enabled').checked) {
    renderer.clippingPlanes = [];
    requestRender();
    return;
  }
  const axis = document.getElementById('slice-axis').value;
  const pct = (parseFloat(document.getElementById('slice-pos-range').value) ?? 100) / 100;
  const hasNumOverride = typeof stretchOverride === 'number' && Number.isFinite(stretchOverride);
  const rawStretch = hasNumOverride
    ? stretchOverride
    : (Number.isFinite(manualBase.stretch) ? manualBase.stretch : 1.0);
  const stretchFactor = Math.max(1.0, rawStretch);
  const offset = pct * 125 * stretchFactor;

  if (axis === 'axis') {
    const diagAlign = document.getElementById('diag-align').checked;
    _axisNormalTmp.set(diagAlign ? -1 : 0, 0, diagAlign ? 0 : -1);
    _axisNormalTmp.applyQuaternion(rootSpinGroup.quaternion).normalize();
    clipPlane.normal.copy(_axisNormalTmp);
    clipPlane.constant = offset;
  } else if (axis === 'z') {
    clipPlane.normal.set(0, 0, -1);
    clipPlane.constant = offset;
  } else if (axis === 'x') {
    clipPlane.normal.set(-1, 0, 0);
    clipPlane.constant = offset;
  } else if (axis === 'y') {
    clipPlane.normal.set(0, -1, 0);
    clipPlane.constant = offset;
  } else if (axis === 'cam') {
    const viewDir = new THREE.Vector3();
    activeCamera.getWorldDirection(viewDir);
    clipPlane.normal.copy(viewDir);
    clipPlane.constant = offset;
  }
  renderer.clippingPlanes = [clipPlane];
  requestRender();
}

function fitCanvasToViewport(renderW, renderH, isCustomAspect) {
  if (!renderer) return;
  const dom = renderer.domElement;
  if (!isCustomAspect) {
    dom.style.width = `${window.innerWidth}px`;
    dom.style.height = `${window.innerHeight}px`;
    return;
  }
  const scale = Math.min(window.innerWidth / renderW, window.innerHeight / renderH);
  dom.style.width = `${Math.floor(renderW * scale)}px`;
  dom.style.height = `${Math.floor(renderH * scale)}px`;
}

function initRenderer(preserveBuffer = false) {
  if (renderer) {
    renderer.dispose();
    if (renderer.domElement && renderer.domElement.parentNode) {
      renderer.domElement.parentNode.removeChild(renderer.domElement);
    }
  }
  renderer = new THREE.WebGLRenderer({
    antialias: !isMobile,
    preserveDrawingBuffer: preserveBuffer,
    powerPreference: 'high-performance'
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.25 : 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight);
  fitCanvasToViewport(window.innerWidth, window.innerHeight, false);
  renderer.localClippingEnabled = true;
  viewport.appendChild(renderer.domElement);

  attachControlsToActiveCamera();
  updateClippingPlane();
  requestRender();
}

initRenderer(false);

scene.add(new THREE.AmbientLight(0xdbeafe, 0.95));
const dirLight1 = new THREE.DirectionalLight(0xffffff, 1.25);
dirLight1.position.set(280, 380, 460);
scene.add(dirLight1);
const dirLight2 = new THREE.DirectionalLight(0x93c5fd, 0.65);
dirLight2.position.set(-280, -240, -360);
scene.add(dirLight2);
const rimLight = new THREE.DirectionalLight(0xfde68a, 0.45);
rimLight.position.set(0, -300, 220);
scene.add(rimLight);

// =========================================================================
// 3. ГЕОМЕТРИЯ, GPU-ШЕЙДЕР ВОЛНЫ ХЛАДНИ И АВТО-LOD
// =========================================================================
const SCALE_CONFIG = {
  '1':       { label: 'Ярус 1.0 (+) прямой',      color: '#38bdf8', visible: true, baseRadius: 1.5 },
  '0.5':     { label: 'Ярус 0.5 (-180° Y)',       color: '#34d399', visible: true, baseRadius: 2.3 },
  '0.25':    { label: 'Ярус 0.25 (+) прямой',     color: '#fbbf24', visible: true, baseRadius: 3.4 },
  '0.125':   { label: 'Ярус 0.125 (-180° Y)',     color: '#c084fc', visible: true, baseRadius: 5.2 },
  '0.0625':  { label: 'Ярус 0.0625 (+) прямой',   color: '#f43f5e', visible: true, baseRadius: 7.8 },
  '0.03125': { label: 'Ярус 0.03125 (-180° Y)',   color: '#fb923c', visible: true, baseRadius: 11.5 },
  'micro':   { label: 'Микро-ярусы 6–7 рода',    color: '#2dd4bf', visible: true, baseRadius: 18.0 }
};

const shaderUniforms = {
  uColorMode: { value: 0 },
  uRimBoost: { value: 1.0 },
  uWaveM: { value: 0.0 },
  uWaveN: { value: 7.0 },
  uWaveMMode: { value: 9.0 },
  uWavePhase: { value: 0.0 }
};

let currentLodSteps = 480;
let currentLodRadial = 8;

function computeTargetLOD(totalInstances) {
  const perfMode = document.getElementById('perf-mode')?.value || 'eco';
  if (perfMode === 'ultra') return { steps: isMobile ? 420 : 600, radial: isMobile ? 8 : 10 };
  if (totalInstances > 40000) return { steps: 28, radial: 3 };
  if (totalInstances > 20000) return { steps: 42, radial: 4 };
  if (totalInstances > 10000) return { steps: 64, radial: 4 };
  if (totalInstances > 4000)  return { steps: 100, radial: 4 };
  if (totalInstances > 1500)  return { steps: 150, radial: 5 };
  if (totalInstances > 300)   return { steps: 220, radial: 6 };
  return { steps: isMobile ? 360 : 480, radial: isMobile ? 7 : 8 };
}

function createInstancedMaterial(hexColor, opacity, bodyShape) {
  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(hexColor),
    emissive: new THREE.Color(hexColor),
    emissiveIntensity: 0.14,
    roughness: 0.38,
    metalness: 0.18,
    side: bodyShape === 'ribbon' ? THREE.DoubleSide : THREE.FrontSide,
    clippingPlanes: [clipPlane],
    transparent: opacity < 1.0,
    opacity,
    depthWrite: opacity >= 0.9
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uColorMode = shaderUniforms.uColorMode;
    shader.uniforms.uRimBoost = shaderUniforms.uRimBoost;
    shader.uniforms.uWaveM = shaderUniforms.uWaveM;
    shader.uniforms.uWaveN = shaderUniforms.uWaveN;
    shader.uniforms.uWaveMMode = shaderUniforms.uWaveMMode;
    shader.uniforms.uWavePhase = shaderUniforms.uWavePhase;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute float aSign;
        attribute vec3 aWaveDir;
        uniform float uWaveM;
        uniform float uWaveN;
        uniform float uWaveMMode;
        uniform float uWavePhase;
        varying float vCurveU;
        varying float vSign;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vCurveU = uv.x;
        vSign = aSign;
        if (uWaveM > 0.0001) {
          float wArg = 3.141592653589793 * uv.x;
          float pArg = 1.5707963267948966 * uWavePhase;
          float standing = cos(uWaveN * wArg) * cos(uWaveMMode * pArg) - cos(uWaveMMode * wArg) * cos(uWaveN * pArg);
          transformed += aWaveDir * (uWaveM * standing);
        }`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform int uColorMode;\nuniform float uRimBoost;\nvarying float vCurveU;\nvarying float vSign;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (uColorMode == 1) {
          vec3 posCol = vec3(0.98, 0.72, 0.15);
          vec3 negCol = vec3(0.18, 0.75, 0.98);
          diffuseColor.rgb = vSign > 0.0 ? posCol : negCol;
        } else if (uColorMode == 2) {
          vec3 leftCol  = vec3(0.20, 0.65, 1.00);
          vec3 sLoopCol = vec3(1.00, 1.00, 1.00);
          vec3 rightCol = vec3(0.98, 0.35, 0.45);
          float sMix = smoothstep(0.40, 0.50, vCurveU) - smoothstep(0.50, 0.60, vCurveU);
          vec3 lr = vCurveU < 0.5 ? leftCol : rightCol;
          diffuseColor.rgb = mix(lr, sLoopCol, sMix);
        }`
      )
      .replace('#include <dithering_fragment>', `
        if (uRimBoost > 0.5) {
          float fresnel = pow(1.0 - abs(dot(normalize(vNormal), vec3(0.0, 0.0, 1.0))), 2.2);
          gl_FragColor.rgb += diffuseColor.rgb * fresnel * 0.35;
        }
        #include <dithering_fragment>
      `);
  };
  return mat;
}

const MAX_INSTANCES_PER_BUCKET = isMobile ? 32768 : 65536;
const instancedMeshes = {};
const instancedMaterials = {};
const signBuffers = {};

function rebuildAllGeometries() {
  const thickMult = parseFloat(document.getElementById('thick-range').value) || 0.28;
  const smoothMode = document.getElementById('smooth-mode').value;
  const bodyShape = document.getElementById('body-shape').value;
  const outerAlpha = parseFloat(document.getElementById('outer-alpha-range').value) || 0.42;

  const lodStatEl = document.getElementById('lod-stat-badge');
  if (lodStatEl) lodStatEl.textContent = `${currentLodSteps}×${currentLodRadial} сегм. (GPU)`;

  Object.entries(SCALE_CONFIG).forEach(([bucket, cfg]) => {
    if (instancedMeshes[bucket]) {
      rootSpinGroup.remove(instancedMeshes[bucket]);
      instancedMeshes[bucket].geometry.dispose();
    }
    const geom = buildExactDesmosGeometry(
      smoothMode, bodyShape, cfg.baseRadius * thickMult,
      0, 0, 0, 0, currentLodSteps, currentLodRadial
    );
    const signs = new Float32Array(MAX_INSTANCES_PER_BUCKET).fill(1.0);
    const signAttr = new THREE.InstancedBufferAttribute(signs, 1);
    geom.setAttribute('aSign', signAttr);
    signBuffers[bucket] = signAttr;

    if (!instancedMaterials[bucket]) {
      const op = bucket === '1' ? outerAlpha : (bucket === '0.5' ? 0.78 : 0.96);
      instancedMaterials[bucket] = createInstancedMaterial(cfg.color, op, bodyShape);
    } else {
      instancedMaterials[bucket].side = bodyShape === 'ribbon' ? THREE.DoubleSide : THREE.FrontSide;
      instancedMaterials[bucket].needsUpdate = true;
    }
    const im = new THREE.InstancedMesh(geom, instancedMaterials[bucket], MAX_INSTANCES_PER_BUCKET);
    im.frustumCulled = false;
    rootSpinGroup.add(im);
    instancedMeshes[bucket] = im;
  });
  requestRender();
}

const MAX_PULSES = 3500;
const pulseGeo = new THREE.SphereGeometry(2.1, 8, 8);
const pulseMat = new THREE.MeshBasicMaterial({ color: 0xffffff, clippingPlanes: [clipPlane] });
const pulseInstanced = new THREE.InstancedMesh(pulseGeo, pulseMat, MAX_PULSES);
pulseInstanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
pulseInstanced.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_PULSES * 3), 3);
pulseInstanced.frustumCulled = false;
pulseInstanced.count = 0;
rootSpinGroup.add(pulseInstanced);

// =========================================================================
// 4. СБОРКА ЭЛЕМЕНТОВ, НИЖНЯЯ КАРТОЧКА ПОДПИСИ И СЖАТИЕ ПРУЖИНЫ ИН-ЯН
// =========================================================================
let currentElementKey = '0;1';
let activeWorldInstances = [];
const tmpRollRot = new THREE.Matrix4();
const tmpFinalMat = new THREE.Matrix4();
const tmpNodeMat = new THREE.Matrix4();
const tmpSpringMat = new THREE.Matrix4();
const tmpQuat = new THREE.Quaternion();
const Z_UNIT = new THREE.Vector3(0, 0, 1);
const X_UNIT = new THREE.Vector3(1, 0, 0);

function getLocalSpringAxis(elData) {
  const baseNode = elData?.nodes?.find(n => n.bucket === '1' && n.signFlag > 0) || elData?.nodes?.[0];
  if (baseNode) {
    const colZ = new THREE.Vector3().setFromMatrixColumn(baseNode.matrix, 2);
    if (colZ.lengthSq() > 1e-8) return colZ.normalize();
  }
  return new THREE.Vector3(Math.SQRT1_2, 0, Math.SQRT1_2).normalize();
}

function buildSpringCompressionMatrix(s, elData, targetMat) {
  const u = getLocalSpringAxis(elData);
  const k = s - 1.0;
  const m00 = 1.0 + k * u.x * u.x;
  const m01 = k * u.x * u.y;
  const m02 = k * u.x * u.z;
  const m11 = 1.0 + k * u.y * u.y;
  const m12 = k * u.y * u.z;
  const m22 = 1.0 + k * u.z * u.z;
  targetMat.set(
    m00, m01, m02, 0,
    m01, m11, m12, 0,
    m02, m12, m22, 0,
    0,   0,   0,   1.0
  );
  return targetMat;
}

function parseRybnikovFraction(numStr, elData) {
  const s = String(numStr ?? '').trim();
  const m = s.match(/^(\d+)\s*\/\s*(\d+)$/);
  if (m) {
    return { top: parseInt(m[1], 10), bot: parseInt(m[2], 10), raw: s };
  }
  const c = Number.isFinite(elData?.C) ? elData.C : 0;
  const n = Number.isFinite(elData?.N) ? elData.N : 0;
  return { top: c, bot: n, raw: s || `${c}/${n}` };
}

function updateElementCaptionCard(elData, stats = {}) {
  const titleEl = document.getElementById('cap-el-title');
  const rusEl = document.getElementById('cap-el-rus');
  const famEl = document.getElementById('cap-el-family');
  const pillsEl = document.getElementById('cap-el-pills');
  const subEl = document.getElementById('cap-el-sub');
  if (!titleEl || !pillsEl) return;

  const frac = parseRybnikovFraction(elData.num, elData);
  const pPow = Number.isInteger(elData.period) ? elData.period : 0;
  const periodCap = Math.pow(2, pPow);
  const periodName = PERIOD_NAMES_RU[elData.period] || `${pPow}-й род`;

  const hasExplicitValence = elData.valence !== undefined && elData.valence !== null && elData.valence !== '';
  const valenceVal = hasExplicitValence
    ? elData.valence
    : (frac.bot === 0 || frac.top === 0 ? 0 : Math.min(frac.top, Math.max(0, frac.bot - frac.top)));

  const famMap = {
    noble: 'Инертный газ (0)',
    alkali: 'Газ',
    nonmet: 'Полупроводник',
    trans: 'Проводник / магн.'
  };
  const rawFam = elData.family || elData.fam || elData.groupName || elData.type || '';
  const famLabel = famMap[rawFam] || rawFam || (
    frac.bot === 0 ? 'Базовый (0/0)' :
    frac.top === 0 ? 'Инертный (0)' :
    (frac.top % 2 === 1 ? 'Нечётн. диполь' : 'Чётная пара')
  );

  const symMode = (frac.bot === 0 || frac.top === 0)
    ? 'замкнутый (0)'
    : (frac.top % 2 === 1 ? 'диполь 0.5' : 'чётная пара');

  const totalVisible = stats.totalVisible ?? elData.nodes.length;
  const axisCount = stats.axisCount ?? 1;
  const sphereAxesCount = stats.sphereAxesCount ?? 1;
  const stretchFactor = stats.stretchFactor ?? 1.0;

  titleEl.textContent = `${elData.name} [${elData.sym}]`;
  if (rusEl) rusEl.textContent = `РУС-${elData.rus}`;
  if (famEl) famEl.textContent = famLabel;

  const valenceHint = hasExplicitValence
    ? 'Валентность из базы элемента'
    : 'Расчётная симметричная валентность min(C, N−C)';

  const pills = [
    `<span class="cap-pill accent-cyan">Индекс: <b>${frac.raw}</b></span>`,
    `<span class="cap-pill accent-gold" title="${valenceHint}">Валентность: <b>${valenceVal}</b></span>`,
    `<span class="cap-pill" title="Верхний индекс C (линии проводимости)">Линии C: <b>${frac.top}</b></span>`,
    `<span class="cap-pill">Род: <b>${periodName} (${periodCap})</b></span>`,
    `<span class="cap-pill">Симметрия: <b>${symMode}</b></span>`,
    `<span class="cap-pill">Оболочек: <b>${elData.nodes.length}</b></span>`,
    `<span class="cap-pill">В 3D: <b>${totalVisible}</b> (${axisCount}×${sphereAxesCount})</span>`,
    `<span class="cap-pill">Пружина: <b>${stretchFactor.toFixed(2)}</b></span>`
  ];
  pillsEl.innerHTML = pills.join('');

  if (subEl) {
    const tmpDiv = document.createElement('div');
    tmpDiv.innerHTML = elData.desc || '';
    const plainDesc = (tmpDiv.textContent || tmpDiv.innerText || '').trim();
    subEl.textContent = plainDesc;
    subEl.title = plainDesc;
  }
}

function rebuildNodesForCurrentElement(elData) {
  const parityMode = document.getElementById('fractal-parity-mode')?.value || 'tier';
  const vserodMode = document.getElementById('vserod-mode-select')?.value || 'fractal';
  elData.nodes = computeRybnikovExactNodes(elData.N, elData.C, { parityMode, vserodMode });
}

function updateElement2DReference(elData) {
  const fnLabel = document.getElementById('ref2d-filename');
  const cardImg = document.getElementById('ref2d-img');
  const cardSvg = document.getElementById('ref2d-svg');
  const ovImg = document.getElementById('overlay-2d-img');
  const ovSvg = document.getElementById('overlay-2d-svg');
  const capThumb = document.getElementById('caption-2d-thumb');

  const svgMarkup = buildElement2DSvg(elData);
  fnLabel.textContent = `РУС-${elData.rus} (${elData.num}) • ${elData.nodes.length} обол.`;

  cardImg.style.display = 'none';
  cardSvg.style.display = 'block';
  cardSvg.innerHTML = svgMarkup;

  ovImg.style.display = 'none';
  ovSvg.style.display = 'flex';
  ovSvg.style.width = '64%';
  ovSvg.style.height = '64%';
  ovSvg.innerHTML = svgMarkup;

  if (capThumb) {
    capThumb.innerHTML = svgMarkup;
    const refBox = document.getElementById('ref2d-preview-box');
    if (refBox) {
      const refBg = getComputedStyle(refBox).backgroundColor;
      if (refBg && refBg !== 'rgba(0, 0, 0, 0)' && refBg !== 'transparent') {
        capThumb.style.backgroundColor = refBg;
      }
    }
  }
}

function warpGluedAxis(d, breatheDelta) {
  if (Math.abs(breatheDelta) < 1e-6) return d;
  if (d <= -70 || d >= 70) return d;
  return d + breatheDelta * 18.0 * Math.sin((Math.PI * d) / 70.0);
}

function selectElement(id) {
  if (!ELEMENTS_DB[id]) return;
  currentElementKey = id;
  const elData = ELEMENTS_DB[id];
  document.getElementById('vserod-mode-row').style.display = (id === '0;1') ? 'flex' : 'none';
  rebuildNodesForCurrentElement(elData);
  updateElement2DReference(elData);
  updateInstances(0.0, false);
}

function updateInstances(breatheDelta = 0.0, onlyTransforms = false, stretchOverride = null) {
  const elData = ELEMENTS_DB[currentElementKey];
  const diagAlign = document.getElementById('diag-align').checked;

  const axisCount = clampInt(document.getElementById('axis-count-range').value, 1, MAX_COPY_LIMIT);
  const axisSpanDeg = parseFloat(document.getElementById('axis-angle-range').value) || 360;
  const sphereCount = clampInt(document.getElementById('sphere-count-range').value, 1, MAX_COPY_LIMIT);
  const baseRollDeg = parseFloat(document.getElementById('roll-range').value) || 0;
  const hasNumStretch = typeof stretchOverride === 'number' && Number.isFinite(stretchOverride);
  const stretchFactor = Math.max(0.05, hasNumStretch ? stretchOverride : manualBase.stretch);

  const activeAxes = getUniformSphereAxes(sphereCount);

  if (!onlyTransforms) {
    rebuildSphereAxesHelper(activeAxes);
    updateBudgetBadge(axisCount, activeAxes.length);
    document.getElementById('stage1-badge').textContent = `${axisCount} шт. вокруг оси`;
    document.getElementById('stage2-badge').textContent = `${activeAxes.length} осей (${activeAxes.length * 2} вершин)`;

    const estimatedTotal = elData.nodes.length * axisCount * activeAxes.length;
    const targetLod = computeTargetLOD(estimatedTotal);
    if (targetLod.steps !== currentLodSteps || targetLod.radial !== currentLodRadial) {
      currentLodSteps = targetLod.steps;
      currentLodRadial = targetLod.radial;
      rebuildAllGeometries();
    }

    const sourceTag = elData.exact
      ? '<span style="background:#1d4ed8;color:#fff;padding:1px 6px;border-radius:4px;font-size:10.5px;">Эталон Desmos</span>'
      : '<span style="background:#047857;color:#fff;padding:1px 6px;border-radius:4px;font-size:10.5px;">Рыбников 255</span>';

    document.getElementById('element-desc').innerHTML =
      `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:3px;">` +
        `<span style="color:#38bdf8;font-weight:700;font-size:13px;">РУС-${elData.rus}: ${elData.name} [${elData.sym}]</span>` +
        sourceTag +
      `</div>` +
      `<div style="color:#fbbf24;font-weight:600;margin-bottom:3px;">Индексы: ${elData.num} • ${PERIOD_NAMES_RU[elData.period]} • Оболочек: ${elData.nodes.length}</div>` +
      `<div>${elData.desc}</div>`;

    document.getElementById('current-el-badge').textContent =
      `${elData.name} (${elData.sym}) • РУС-${elData.rus} [${elData.num}]`;

    document.querySelectorAll('.el-cell').forEach(cell => {
      cell.classList.toggle('selected', cell.dataset.elId === currentElementKey);
    });

    activeWorldInstances = [];
  }

  const counters = { '1': 0, '0.5': 0, '0.25': 0, '0.125': 0, '0.0625': 0, '0.03125': 0, 'micro': 0 };
  const axisSpanRad = (axisSpanDeg * Math.PI) / 180;
  const rollRad = (baseRollDeg * Math.PI) / 180;

  const stage1Matrices = [];
  for (let a = 0; a < axisCount; a++) {
    const ang = axisCount > 1 ? (a * axisSpanRad) / axisCount : 0;
    stage1Matrices.push(new THREE.Matrix4().makeRotationX(ang));
  }

  const baseLocalAxis = diagAlign ? X_UNIT : Z_UNIT;
  const stage2Matrices = [];
  for (let s = 0; s < activeAxes.length; s++) {
    const targetPole = activeAxes[s];
    tmpQuat.setFromUnitVectors(baseLocalAxis, targetPole);
    const m2 = new THREE.Matrix4().makeRotationFromQuaternion(tmpQuat);
    if (Math.abs(rollRad) > 1e-6) {
      tmpRollRot.makeRotationAxis(targetPole, rollRad);
      m2.premultiply(tmpRollRot);
    }
    stage2Matrices.push(m2);
  }

  const combinedOrientations = [];
  for (let i2 = 0; i2 < stage2Matrices.length; i2++) {
    for (let i1 = 0; i1 < stage1Matrices.length; i1++) {
      combinedOrientations.push(new THREE.Matrix4().multiplyMatrices(stage2Matrices[i2], stage1Matrices[i1]));
    }
  }

  const hasSpringStretch = Math.abs(stretchFactor - 1.0) > 1e-5;
  if (hasSpringStretch) {
    buildSpringCompressionMatrix(stretchFactor, elData, tmpSpringMat);
  }

  let worldIdx = 0;
  for (let oIdx = 0; oIdx < combinedOrientations.length; oIdx++) {
    const orientMat = combinedOrientations[oIdx];

    for (let i = 0; i < elData.nodes.length; i++) {
      const node = elData.nodes[i];
      const b = node.bucket;
      if (!Object.prototype.hasOwnProperty.call(counters, b)) continue;
      const idx = counters[b];
      if (idx >= MAX_INSTANCES_PER_BUCKET) continue;
      counters[b]++;

      tmpNodeMat.copy(node.matrix);
      if (b !== '1' && Math.abs(breatheDelta) > 1e-5) {
        const wMin = warpGluedAxis(node.dMin, breatheDelta);
        const wMax = warpGluedAxis(node.dMax, breatheDelta);
        const newCenter = 0.5 * (wMin + wMax);
        const origSpan = Math.max(1e-6, node.dMax - node.dMin);
        const spanRatio = (wMax - wMin) / origSpan;

        const e = tmpNodeMat.elements;
        e[0] *= spanRatio; e[1] *= spanRatio; e[2] *= spanRatio;
        e[4] *= spanRatio; e[5] *= spanRatio; e[6] *= spanRatio;
        e[8] *= spanRatio; e[9] *= spanRatio; e[10] *= spanRatio;
        e[12] = newCenter * S2;
      }

      if (hasSpringStretch) {
        tmpNodeMat.premultiply(tmpSpringMat);
      }

      tmpFinalMat.multiplyMatrices(orientMat, tmpNodeMat);
      instancedMeshes[b].setMatrixAt(idx, tmpFinalMat);

      if (!onlyTransforms) {
        signBuffers[b].setX(idx, node.signFlag);
      }

      if (SCALE_CONFIG[b].visible) {
        if (!onlyTransforms) {
          activeWorldInstances.push({
            matrix: tmpFinalMat.clone(),
            bucket: b,
            scaleNum: b === 'micro' ? 0.015625 : parseFloat(b)
          });
        } else if (worldIdx < activeWorldInstances.length) {
          activeWorldInstances[worldIdx].matrix.copy(tmpFinalMat);
        }
        worldIdx++;
      }
    }
  }

  let totalVisible = 0;
  Object.entries(SCALE_CONFIG).forEach(([b, cfg]) => {
    const im = instancedMeshes[b];
    im.count = counters[b];
    im.visible = cfg.visible;
    im.instanceMatrix.needsUpdate = true;
    if (!onlyTransforms) signBuffers[b].needsUpdate = true;
    if (cfg.visible) totalVisible += counters[b];
  });

  if (!onlyTransforms) {
    document.getElementById('status-text').textContent = `${totalVisible} Сфир. (ось:${axisCount} × сфера:${activeAxes.length})`;
    updateElementCaptionCard(elData, {
      totalVisible,
      axisCount,
      sphereAxesCount: activeAxes.length,
      stretchFactor
    });
  }
  requestRender();
}

// =========================================================================
// 5. АУДИО И ЗАПИСЬ ВИДЕО
// =========================================================================
const audioEngine = new AudioPythagorasEngine({
  onToast: showToast,
  onRequestRender: requestRender
});

let mediaRecorder = null, recordedChunks = [], recTimerInt = null, recStart = 0;

function startRecording() {
  if (isRecording) return;
  if (!window.MediaRecorder) {
    showToast('Запись видео поддерживается в Chrome / Edge / Firefox');
    return;
  }
  initRenderer(true);
  renderer.render(scene, activeCamera);
  const stream = renderer.domElement.captureStream(60);
  const tracks = [...stream.getVideoTracks()];
  if (audioEngine.isAudioReady && audioEngine.audioDestNode && audioEngine.audioDestNode.stream.getAudioTracks().length > 0) {
    tracks.push(audioEngine.audioDestNode.stream.getAudioTracks()[0]);
  }
  const combined = new MediaStream(tracks);
  recordedChunks = [];
  mediaRecorder = new MediaRecorder(combined, { videoBitsPerSecond: 12000000 });
  mediaRecorder.ondataavailable = e => { if (e.data && e.data.size > 0) recordedChunks.push(e.data); };
  mediaRecorder.onstop = () => {
    const url = URL.createObjectURL(new Blob(recordedChunks, { type: 'video/webm' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `sfiral_rus${ELEMENTS_DB[currentElementKey].rus}_${Date.now()}.webm`;
    a.click();
    initRenderer(false);
    showToast('Видеоклип сохранён!');
  };
  mediaRecorder.start(200);
  isRecording = true;
  recStart = performance.now();
  document.getElementById('recFloating').style.display = 'flex';
  document.getElementById('hud-top').classList.add('rec-hidden');
  document.getElementById('controls').classList.add('hidden');
  recTimerInt = setInterval(() => {
    document.getElementById('recTimer').textContent = audioEngine.fmtTime((performance.now() - recStart) / 1000);
  }, 250);
}

function stopRecording() {
  if (!isRecording || !mediaRecorder) return;
  isRecording = false;
  clearInterval(recTimerInt);
  mediaRecorder.stop();
  document.getElementById('recFloating').style.display = 'none';
  document.getElementById('hud-top').classList.remove('rec-hidden');
  document.getElementById('controls').classList.remove('hidden');
}

// =========================================================================
// 6. ЦИКЛ АНИМАЦИИ (МИКСЕР, ПРУЖИНА ПОД МУЗЫКУ, НЕЗАВИСИМЫЙ АВТО-ПОВОРОТ Y)
// =========================================================================
const clock = new THREE.Clock();
let simTime = 0;
let lastFrameTime = 0;
let wasDynamicTransform = false;
let wasMixerLive = false;

const _dummy = new THREE.Object3D();
const _localPt = new THREE.Vector3();
const _worldPt = new THREE.Vector3();
const _dTmp = new THREE.Vector3();
const _colGold = new THREE.Color(0xfbbf24);
const _colEmerald = new THREE.Color(0x10b981);
const _colCyan = new THREE.Color(0x06b6d4);
const _tmpCol = new THREE.Color();

function applyManualAngles(autoYawDelta = 0) {
  const rxDeg = parseFloat(document.getElementById('rot-x-range').value) || 0;
  const ryDeg = parseFloat(document.getElementById('rot-y-range').value) || 0;
  if (autoYawDelta !== 0) {
    autoYawRad = (autoYawRad + autoYawDelta) % (Math.PI * 2);
  }
  rootSpinGroup.rotation.x = THREE.MathUtils.degToRad(rxDeg);
  rootSpinGroup.rotation.y = THREE.MathUtils.degToRad(ryDeg) + autoYawRad;
}

function animate(now) {
  requestAnimationFrame(animate);

  const perfMode = document.getElementById('perf-mode').value;
  if (perfMode === 'idle') {
    clock.getDelta();
    if (needsRender) {
      controls.update();
      renderer.render(scene, activeCamera);
      needsRender = false;
    }
    return;
  }

  const targetFPS = perfMode === 'eco' ? 30 : 60;
  if (now - lastFrameTime < (1000 / targetFPS)) return;
  lastFrameTime = now;

  const dt = Math.min(clock.getDelta(), 0.05);
  const musicOn = audioEngine.update(dt) && document.getElementById('chkMusicReact').checked;
  const pulsesOn = document.getElementById('pulse-toggle').checked;

  const effWaveM = musicOn
    ? Math.min(2.5, Math.max(manualBase.waveM, (audioEngine.smoothCells?.[7] ?? 0) * 0.9))
    : manualBase.waveM;
  const effBreathe = musicOn
    ? Math.min(0.6, Math.max(manualBase.breathe, (audioEngine.smoothCells?.[2] ?? 0) * 0.25))
    : manualBase.breathe;
  const effSpin = musicOn
    ? Math.min(2.0, manualBase.spinSpeed + (audioEngine.smoothCells?.[8] ?? 0) * 0.65)
    : manualBase.spinSpeed;
  const effPulseSpd = (musicOn && pulsesOn)
    ? Math.min(3.5, manualBase.pulseSpeed + (audioEngine.smoothCells?.[5] ?? 0) * 1.5)
    : manualBase.pulseSpeed;

  const springMusicOn = musicOn && (document.getElementById('chkSpringMusic')?.checked ?? true);
  const springMode = document.getElementById('spring-music-mode')?.value || 'compress';
  const springDepth = parseFloat(document.getElementById('spring-music-depth')?.value) || 0.45;
  const springCell = parseInt(document.getElementById('spring-music-cell')?.value, 10) || 1;
  const springRaw = springMusicOn ? Math.max(0, Math.min(1.5, audioEngine.smoothCells?.[springCell] ?? 0)) : 0;

  let effStretch = manualBase.stretch;
  if (springMusicOn) {
    if (springMode === 'compress') {
      effStretch = Math.max(0.25, Math.min(3.00, manualBase.stretch * (1.0 - springRaw * springDepth)));
    } else if (springMode === 'expand') {
      effStretch = Math.max(0.25, Math.min(3.00, manualBase.stretch * (1.0 + springRaw * springDepth)));
    } else {
      const swing = Math.sin(simTime * 3.4) * springRaw * springDepth;
      effStretch = Math.max(0.25, Math.min(3.00, manualBase.stretch * (1.0 + swing)));
    }
  }

  const autoOrbit = controls.autoRotate;
  const isAnimating = isRecording || musicOn || pulsesOn || autoOrbit ||
                      effWaveM > 0.005 || effBreathe > 0.002 || effSpin > 0.001 ||
                      wasDynamicTransform || wasMixerLive;

  const camMoved = controls.update();
  if (!isAnimating && !needsRender && !camMoved) return;
  needsRender = false;
  if (musicOn || pulsesOn || autoOrbit || effWaveM > 0.005 || effBreathe > 0.002 || effSpin > 0.001 || isRecording) {
    simTime += dt;
  }

  // Живые ползунки-микшеры и полоски уровня под ними
  if (musicOn) {
    wasMixerLive = true;
    setMixerVisual('stretch',    'stretch-range',     'stretch-num',     'mbar-stretch', effStretch,   0.05, 3.00, 2, springMusicOn ? 'mixer-live' : '');
    setMixerVisual('pulseSpeed', 'pulse-speed-range', 'pulse-speed-num', 'mbar-pulse',   effPulseSpd,  0.1,  3.5,  1, pulsesOn ? 'mixer-live-emerald' : '');
    setMixerVisual('waveM',      'wave-m-range',      'wave-m-num',      'mbar-wave',    effWaveM,     0.0,  2.5,  2, 'mixer-live');
    setMixerVisual('breathe',    'breathe-range',     'breathe-num',     'mbar-breathe', effBreathe,   0.0,  0.6,  2, 'mixer-live-emerald');
    setMixerVisual('spinSpeed',  'spin-speed-range',  'spin-speed-num',  'mbar-spin',    effSpin,      0.0,  2.0,  2, 'mixer-live-amber');
  } else if (wasMixerLive) {
    wasMixerLive = false;
    setMixerVisual('stretch',    'stretch-range',     'stretch-num',     'mbar-stretch', manualBase.stretch,    0.05, 3.00, 2, '');
    setMixerVisual('pulseSpeed', 'pulse-speed-range', 'pulse-speed-num', 'mbar-pulse',   manualBase.pulseSpeed, 0.1,  3.5,  1, '');
    setMixerVisual('waveM',      'wave-m-range',      'wave-m-num',      'mbar-wave',    manualBase.waveM,      0.0,  2.5,  2, '');
    setMixerVisual('breathe',    'breathe-range',     'breathe-num',     'mbar-breathe', manualBase.breathe,    0.0,  0.6,  2, '');
    setMixerVisual('spinSpeed',  'spin-speed-range',  'spin-speed-num',  'mbar-spin',    manualBase.spinSpeed,  0.0,  2.0,  2, '');
  }

  // Стоячая волна Хладни считается прямо в вершинном шейдере GPU — передаём только 4 float
  const waveSpeed = parseFloat(document.getElementById('wave-speed-range').value) || 0.8;
  const waveN = parseInt(document.getElementById('wave-n-num').value, 10) || 7;
  const waveMMode = parseInt(document.getElementById('wave-mmode-num').value, 10) || 9;
  const phaseP = effWaveM > 0.005 ? simTime * waveSpeed * 1.1 : 0;

  shaderUniforms.uWaveM.value = effWaveM > 0.005 ? effWaveM : 0.0;
  shaderUniforms.uWaveN.value = waveN;
  shaderUniforms.uWaveMMode.value = waveMMode;
  shaderUniforms.uWavePhase.value = phaseP;

  // Дыхание и пружина — строго через onlyTransforms=true
  const needBreatheUpdate = effBreathe > 0.002;
  const needSpringUpdate = springMusicOn && Math.abs(effStretch - manualBase.stretch) > 0.001;
  const curBreatheDelta = needBreatheUpdate ? (effBreathe * Math.sin(simTime * 1.6)) : 0.0;
  const restoringDynamic = !needBreatheUpdate && !needSpringUpdate && wasDynamicTransform;

  if (needBreatheUpdate || needSpringUpdate) {
    wasDynamicTransform = true;
    updateInstances(curBreatheDelta, true, effStretch);
  } else if (restoringDynamic) {
    wasDynamicTransform = false;
    updateInstances(0.0, true, manualBase.stretch);
  }

  // Поворот Y: ползунок остаётся ручным, авто-вращение копится в autoYawRad
  applyManualAngles(effSpin > 0.001 ? dt * effSpin : 0);

  if (pulsesOn && activeWorldInstances.length > 0) {
    const pulseCnt = parseInt(document.getElementById('pulse-count-range').value, 10) || 2;
    const smoothMode = document.getElementById('smooth-mode').value;

    let idx = 0;
    for (let i = 0; i < activeWorldInstances.length; i++) {
      const inst = activeWorldInstances[i];
      for (let p = 0; p < pulseCnt; p++) {
        if (idx >= MAX_PULSES) break;
        const u = ((simTime * 0.35 * effPulseSpd) + (p / pulseCnt) + (i * 0.13)) % 1.0;
        const t = 1.0 - 2.0 * u;

        evalDeformedSfiralPointAndVel(t, smoothMode, effWaveM, waveN, waveMMode, phaseP, _localPt, _dTmp);
        _worldPt.copy(_localPt).applyMatrix4(inst.matrix);

        _dummy.position.copy(_worldPt);
        const sz = Math.max(0.35, Math.sqrt(inst.scaleNum)) * (1.1 - 0.3 * Math.abs(t));
        _dummy.scale.setScalar(sz);
        _dummy.updateMatrix();
        pulseInstanced.setMatrixAt(idx, _dummy.matrix);

        if (t > 0.12) _tmpCol.copy(_colGold);
        else if (t < -0.12) _tmpCol.copy(_colCyan);
        else _tmpCol.copy(_colEmerald);
        pulseInstanced.setColorAt(idx, _tmpCol);
        idx++;
      }
    }
    pulseInstanced.count = idx;
    pulseInstanced.instanceMatrix.needsUpdate = true;
    if (pulseInstanced.instanceColor) pulseInstanced.instanceColor.needsUpdate = true;
  } else {
    pulseInstanced.count = 0;
  }

  const sliceAx = document.getElementById('slice-axis').value;
  if (sliceAx === 'cam' || sliceAx === 'axis' || needSpringUpdate || restoringDynamic) {
    updateClippingPlane(restoringDynamic ? manualBase.stretch : effStretch);
  }
  renderer.render(scene, activeCamera);
}

// =========================================================================
// 7. ИНТЕРФЕЙС, КАМЕРА И ПИВОТ
// =========================================================================
function buildScalesUI() {
  const list = document.getElementById('scales-list');
  list.innerHTML = '';
  Object.entries(SCALE_CONFIG).forEach(([key, cfg]) => {
    const div = document.createElement('div');
    div.className = 'scale-item';
    div.innerHTML = `
      <input type="checkbox" ${cfg.visible ? 'checked' : ''} data-scale="${key}" />
      <span>${cfg.label}</span>
      <span style="color:var(--muted);font-size:11px;">${key === 'micro' ? '≤1/64' : '×' + key}</span>
      <input type="color" value="${cfg.color}" data-color="${key}" />
    `;
    list.appendChild(div);
  });
  list.querySelectorAll('input[type="checkbox"]').forEach(cb => {
    cb.addEventListener('change', e => {
      SCALE_CONFIG[e.target.dataset.scale].visible = e.target.checked;
      updateInstances(0.0, false);
    });
  });
  list.querySelectorAll('input[type="color"]').forEach(cp => {
    cp.addEventListener('input', e => {
      const sc = e.target.dataset.color;
      SCALE_CONFIG[sc].color = e.target.value;
      instancedMaterials[sc].color.set(e.target.value);
      instancedMaterials[sc].emissive.set(e.target.value);
      requestRender();
    });
  });
}

function randomizeSphereOnly() {
  const rx = Math.floor(Math.random() * 140) - 70;
  const ry = Math.floor(Math.random() * 360) - 180;
  const rz = Math.floor(Math.random() * 360);

  const mode = document.getElementById('combo-limit-mode')?.value || 'budget256';
  const curAxis = clampInt(document.getElementById('axis-count-range').value, 1, MAX_COPY_LIMIT);
  const maxAllowedSphere = mode === 'exclusive'
    ? MAX_COPY_LIMIT
    : Math.max(1, Math.floor(MAX_COMBINED_BUDGET / curAxis));

  const allSphereCandidates = [3, 4, 5, 6, 8, 10, 12, 16, 21, 32, 42, 64, 81, 128, 256];
  const validCandidates = allSphereCandidates.filter(v => v <= maxAllowedSphere);
  const sCount = validCandidates.length > 0
    ? validCandidates[Math.floor(Math.random() * validCandidates.length)]
    : maxAllowedSphere;

  const colorModes = ['tier', 'sign', 'chiral'];
  const colMode = colorModes[Math.floor(Math.random() * colorModes.length)];

  autoYawRad = 0;
  document.getElementById('rot-x-range').value = rx;
  document.getElementById('rot-x-num').value = rx;
  document.getElementById('rot-y-range').value = ry;
  document.getElementById('rot-y-num').value = ry;
  document.getElementById('roll-range').value = rz;
  document.getElementById('roll-num').value = rz;
  applyManualAngles(0);

  const res = enforceCopyLimits('sphere', { rawSphere: sCount, silent: true });

  document.getElementById('color-mode').value = colMode;
  shaderUniforms.uColorMode.value = colMode === 'sign' ? 1 : (colMode === 'chiral' ? 2 : 0);

  updateInstances(0.0, false);
  if (mode === 'exclusive' && curAxis > 1) {
    showToast(`Сфера: ${res.sphere} осей • Ось сброшена до 1 (режим «Только одно»)`);
  } else if (validCandidates.length === 0) {
    showToast(`Сфера ограничена бюджетом: ${res.axis}×${res.sphere} = ${res.axis * res.sphere}/${MAX_COMBINED_BUDGET}`);
  } else {
    showToast(`Сфера: ${res.sphere} осей • Вокруг оси: ${res.axis} (${res.axis * res.sphere}/${MAX_COMBINED_BUDGET})`);
  }
}

document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    document.querySelectorAll('.tab-pane').forEach(p => p.classList.remove('active'));
    document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
  });
});

function bindSlider(rangeId, numId, cb) {
  const r = document.getElementById(rangeId);
  const n = document.getElementById(numId);
  r.addEventListener('input', () => { n.value = r.value; if (cb) cb(); requestRender(); });
  n.addEventListener('input', () => { r.value = n.value; if (cb) cb(); requestRender(); });
}

function bindMixerSlider(rangeId, numId, key, decimals, onManualChange) {
  const r = document.getElementById(rangeId);
  const n = document.getElementById(numId);
  if (!r || !n) return;

  const initVal = parseFloat(r.value);
  if (!Number.isNaN(initVal)) {
    manualBase[key] = initVal;
    lastMixerStr[key] = initVal.toFixed(decimals);
  }

  const startDrag = () => { activeUserDrag[key] = true; };
  const endDrag = () => {
    if (document.activeElement !== n) activeUserDrag[key] = false;
  };

  r.addEventListener('pointerdown', startDrag);
  r.addEventListener('mousedown', startDrag);
  r.addEventListener('touchstart', startDrag, { passive: true });
  window.addEventListener('pointerup', endDrag);
  window.addEventListener('mouseup', endDrag);
  window.addEventListener('touchend', endDrag);
  window.addEventListener('pointercancel', endDrag);

  n.addEventListener('focus', () => { activeUserDrag[key] = true; });
  n.addEventListener('blur', () => { activeUserDrag[key] = false; });

  r.addEventListener('input', () => {
    const v = parseFloat(r.value);
    if (!Number.isNaN(v)) {
      manualBase[key] = v;
      n.value = r.value;
      lastMixerStr[key] = v.toFixed(decimals);
      if (onManualChange) onManualChange(v);
    }
    requestRender();
  });

  n.addEventListener('input', () => {
    const v = parseFloat(n.value);
    if (!Number.isNaN(v)) {
      const min = parseFloat(r.min);
      const max = parseFloat(r.max);
      const clamped = Number.isNaN(min) || Number.isNaN(max) ? v : Math.max(min, Math.min(max, v));
      manualBase[key] = clamped;
      r.value = String(clamped);
      lastMixerStr[key] = clamped.toFixed(decimals);
      if (onManualChange) onManualChange(clamped);
    }
    requestRender();
  });
}

function bindCopyControl(rangeId, numId, source) {
  const r = document.getElementById(rangeId);
  const n = document.getElementById(numId);
  r.addEventListener('input', () => {
    const rawVal = parseInt(r.value, 10);
    if (source === 'axis') enforceCopyLimits('axis', { rawAxis: rawVal });
    else enforceCopyLimits('sphere', { rawSphere: rawVal });
    updateInstances(0.0, false);
  });
  n.addEventListener('input', () => {
    const trimmed = n.value.trim();
    if (trimmed === '') return;
    const rawVal = parseInt(trimmed, 10);
    if (Number.isNaN(rawVal)) return;
    if (source === 'axis') enforceCopyLimits('axis', { rawAxis: rawVal });
    else enforceCopyLimits('sphere', { rawSphere: rawVal });
    updateInstances(0.0, false);
  });
  n.addEventListener('change', () => {
    const rawVal = parseInt(n.value, 10);
    const safeVal = Number.isNaN(rawVal) ? 1 : rawVal;
    if (source === 'axis') enforceCopyLimits('axis', { rawAxis: safeVal });
    else enforceCopyLimits('sphere', { rawSphere: safeVal });
    updateInstances(0.0, false);
  });
}

bindSlider('thick-range', 'thick-num', () => { rebuildAllGeometries(); updateInstances(0.0, false); });
bindSlider('outer-alpha-range', 'outer-alpha-num', () => {
  const a = parseFloat(document.getElementById('outer-alpha-range').value) || 0.42;
  if (instancedMaterials['1']) {
    instancedMaterials['1'].opacity = a;
    instancedMaterials['1'].transparent = a < 1.0;
    instancedMaterials['1'].depthWrite = a >= 0.9;
    instancedMaterials['1'].needsUpdate = true;
  }
});
bindSlider('rot-x-range', 'rot-x-num', () => applyManualAngles(0));
bindSlider('rot-y-range', 'rot-y-num', () => applyManualAngles(0));
bindSlider('roll-range', 'roll-num', () => updateInstances(0.0, false));

document.getElementById('btnResetYaw')?.addEventListener('click', () => {
  autoYawRad = 0;
  document.getElementById('rot-y-range').value = '0';
  document.getElementById('rot-y-num').value = '0';
  applyManualAngles(0);
  updateClippingPlane();
  showToast('Поворот по Y и авто-вращение сброшены в 0°');
  requestRender();
});

bindCopyControl('axis-count-range', 'axis-count-num', 'axis');
bindCopyControl('sphere-count-range', 'sphere-count-num', 'sphere');
bindSlider('axis-angle-range', 'axis-angle-num', () => updateInstances(0.0, false));

document.getElementById('combo-limit-mode').addEventListener('change', () => {
  const ax = clampInt(document.getElementById('axis-count-range').value, 1, MAX_COPY_LIMIT);
  const sp = clampInt(document.getElementById('sphere-count-range').value, 1, MAX_COPY_LIMIT);
  const keep = sp >= ax ? 'sphere' : 'axis';
  enforceCopyLimits(keep, { rawAxis: ax, rawSphere: sp });
  updateInstances(0.0, false);
});

// Ползунки-микшеры (базовые значения хранятся в manualBase)
bindMixerSlider('stretch-range', 'stretch-num', 'stretch', 2, (val) => {
  updateInstances(0.0, false, val);
  updateClippingPlane(val);
});
document.getElementById('btnStretchSquare').addEventListener('click', () => {
  manualBase.stretch = 0.78;
  document.getElementById('stretch-range').value = '0.78';
  document.getElementById('stretch-num').value = '0.78';
  lastMixerStr.stretch = '0.78';
  updateInstances(0.0, false, manualBase.stretch);
  updateClippingPlane(manualBase.stretch);
  showToast('Сжатие пружины по оси Ин-Ян: 7/9 (0.78)');
});
document.getElementById('btnStretchReset').addEventListener('click', () => {
  manualBase.stretch = 1.00;
  document.getElementById('stretch-range').value = '1.00';
  document.getElementById('stretch-num').value = '1.00';
  lastMixerStr.stretch = '1.00';
  updateInstances(0.0, false, manualBase.stretch);
  updateClippingPlane(manualBase.stretch);
  showToast('Пропорции оси Ин-Ян возвращены к 1.00');
});

document.getElementById('spring-music-depth')?.addEventListener('input', e => {
  const lbl = document.getElementById('spring-music-depth-lbl');
  if (lbl) lbl.textContent = `${Math.round((parseFloat(e.target.value) || 0.45) * 100)}%`;
  requestRender();
});
document.getElementById('chkSpringMusic')?.addEventListener('change', requestRender);
document.getElementById('spring-music-mode')?.addEventListener('change', requestRender);
document.getElementById('spring-music-cell')?.addEventListener('change', requestRender);

document.querySelectorAll('.axis-preset-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const val = parseInt(btn.dataset.acount, 10) || 1;
    enforceCopyLimits('axis', { rawAxis: val });
    updateInstances(0.0, false);
  });
});

document.querySelectorAll('.sphere-preset-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const val = parseInt(btn.dataset.scount, 10) || 1;
    enforceCopyLimits('sphere', { rawSphere: val });
    updateInstances(0.0, false);
  });
});

bindSlider('slice-pos-range', 'slice-pos-num', () => updateClippingPlane());
bindMixerSlider('pulse-speed-range', 'pulse-speed-num', 'pulseSpeed', 1);
bindSlider('pulse-count-range', 'pulse-count-num');

// Ползунок и моды волны Хладни только меняют uniform-ы в GPU, без пересборки геометрии
bindMixerSlider('wave-m-range', 'wave-m-num', 'waveM', 2, (mVal) => {
  shaderUniforms.uWaveM.value = mVal > 0.005 ? mVal : 0.0;
});
document.getElementById('wave-n-num').addEventListener('input', e => {
  shaderUniforms.uWaveN.value = parseInt(e.target.value, 10) || 7;
  requestRender();
});
document.getElementById('wave-mmode-num').addEventListener('input', e => {
  shaderUniforms.uWaveMMode.value = parseInt(e.target.value, 10) || 9;
  requestRender();
});
bindSlider('wave-speed-range', 'wave-speed-num');

bindMixerSlider('breathe-range', 'breathe-num', 'breathe', 2, (v) => {
  if (v <= 0.002) updateInstances(0.0, true, manualBase.stretch);
});
bindMixerSlider('spin-speed-range', 'spin-speed-num', 'spinSpeed', 2);

document.getElementById('vserod-mode-select').addEventListener('change', () => {
  selectElement(currentElementKey);
});

document.getElementById('overlay-2d-toggle').addEventListener('change', e => {
  document.getElementById('overlay-2d-layer').classList.toggle('hidden', !e.target.checked);
  if (e.target.checked && !isOrthoMode) {
    setOrthographicMode(true);
  }
});
document.getElementById('overlay-2d-alpha').addEventListener('input', e => {
  document.getElementById('overlay-2d-layer').style.opacity = e.target.value;
});

function setCaptionCardVisible(show) {
  const card = document.getElementById('element-caption-card');
  const chk = document.getElementById('caption-card-toggle');
  if (card) card.classList.toggle('hidden', !show);
  if (chk) chk.checked = show;
}
document.getElementById('caption-card-toggle')?.addEventListener('change', e => {
  setCaptionCardVisible(e.target.checked);
});
document.getElementById('cap-close-btn')?.addEventListener('click', () => {
  setCaptionCardVisible(false);
});
document.getElementById('caption-2d-thumb')?.addEventListener('click', () => {
  const ovChk = document.getElementById('overlay-2d-toggle');
  if (!ovChk) return;
  ovChk.checked = !ovChk.checked;
  ovChk.dispatchEvent(new Event('change'));
});

document.getElementById('lock-pivot-center').addEventListener('change', e => {
  if (controls) {
    controls.enablePan = !e.target.checked;
    if (e.target.checked) controls.target.set(0, 0, 0);
    controls.update();
  }
  requestRender();
});

document.getElementById('btnCenterPivot').addEventListener('click', () => {
  controls.target.set(0, 0, 0);
  activeCamera.lookAt(0, 0, 0);
  controls.update();
  showToast('Пивот возвращён строго в центр модели (0, 0, 0)');
  requestRender();
});

document.getElementById('btnOrthoToggle').addEventListener('click', () => {
  setOrthographicMode(!isOrthoMode);
});

document.getElementById('view-2d-btn').addEventListener('click', () => {
  setOrthographicMode(true, true);
  autoYawRad = 0;
  document.getElementById('diag-align').checked = true;
  document.getElementById('rot-x-range').value = 0; document.getElementById('rot-x-num').value = 0;
  document.getElementById('rot-y-range').value = 0; document.getElementById('rot-y-num').value = 0;
  document.getElementById('roll-range').value = 0;  document.getElementById('roll-num').value = 0;
  rootSpinGroup.rotation.set(0, 0, 0);
  orthoCamera.position.set(0, 0, 350);
  orthoCamera.zoom = 1.0;
  orthoCamera.updateProjectionMatrix();
  controls.target.set(0, 0, 0);
  controls.update();
  updateInstances(0.0, false);
  showToast('2D-вид Рыбникова: ортография, задняя часть скрыта за передней');
});

document.getElementById('view-yinyang-btn').addEventListener('click', () => {
  autoYawRad = 0;
  document.getElementById('diag-align').checked = true;
  document.getElementById('rot-x-range').value = 0; document.getElementById('rot-x-num').value = 0;
  document.getElementById('rot-y-range').value = 0; document.getElementById('rot-y-num').value = 0;
  document.getElementById('roll-range').value = 0;  document.getElementById('roll-num').value = 0;
  rootSpinGroup.rotation.set(0, 0, 0);
  updateInstances(0.0, false);
  const elData = ELEMENTS_DB[currentElementKey];
  const u = getLocalSpringAxis(elData);
  const dist = 350;
  activeCamera.position.set(u.x * dist, u.y * dist, u.z * dist);
  if (isOrthoMode) { orthoCamera.zoom = 1.0; orthoCamera.updateProjectionMatrix(); }
  controls.target.set(0, 0, 0);
  controls.update();
  showToast('Вид с торца (ось Ин-Ян): здесь Сфираль сжимается как пружина');
  requestRender();
});

document.getElementById('view-side-btn').addEventListener('click', () => {
  activeCamera.position.set(350, 0, 0);
  if (isOrthoMode) { orthoCamera.zoom = 1.0; orthoCamera.updateProjectionMatrix(); }
  controls.target.set(0, 0, 0);
  controls.update();
  requestRender();
});

document.getElementById('view-core-btn').addEventListener('click', () => {
  if (isOrthoMode) {
    orthoCamera.zoom = 3.2;
    orthoCamera.updateProjectionMatrix();
  } else {
    activeCamera.position.set(0, 0, 95);
  }
  controls.target.set(0, 0, 0);
  controls.update();
  showToast('Крупный план ядра (центр вращения сохраняется в 0,0,0)');
  requestRender();
});

document.getElementById('reset-cam-btn').addEventListener('click', () => {
  setOrthographicMode(false, true);
  perspCamera.position.copy(START_CAM_POS);
  perspCamera.updateProjectionMatrix();
  controls.target.set(0, 0, 0);
  controls.update();
  requestRender();
});

document.getElementById('show-grid-wire').addEventListener('change', e => {
  geoWireGroup.visible = e.target.checked;
  requestRender();
});

document.getElementById('pulse-toggle').addEventListener('change', requestRender);
document.getElementById('perf-mode').addEventListener('change', () => {
  const elData = ELEMENTS_DB[currentElementKey];
  const axisCount = clampInt(document.getElementById('axis-count-range').value, 1, MAX_COPY_LIMIT);
  const sphereCount = clampInt(document.getElementById('sphere-count-range').value, 1, MAX_COPY_LIMIT);
  const targetLod = computeTargetLOD(elData.nodes.length * axisCount * sphereCount);
  currentLodSteps = targetLod.steps;
  currentLodRadial = targetLod.radial;
  rebuildAllGeometries();
  updateInstances(0.0, false);
});

document.getElementById('fractal-parity-mode').addEventListener('change', () => {
  selectElement(currentElementKey);
});
document.getElementById('smooth-mode').addEventListener('change', () => { rebuildAllGeometries(); updateInstances(0.0, false); });
document.getElementById('body-shape').addEventListener('change', () => { rebuildAllGeometries(); updateInstances(0.0, false); });
document.getElementById('color-mode').addEventListener('change', e => {
  const val = e.target.value;
  shaderUniforms.uColorMode.value = val === 'sign' ? 1 : (val === 'chiral' ? 2 : 0);
  requestRender();
});
document.getElementById('wire-edge-toggle').addEventListener('change', e => {
  shaderUniforms.uRimBoost.value = e.target.checked ? 1.0 : 0.0;
  requestRender();
});
document.getElementById('diag-align').addEventListener('change', () => { updateInstances(0.0, false); updateClippingPlane(); });
document.getElementById('slice-enabled').addEventListener('change', () => updateClippingPlane());
document.getElementById('slice-axis').addEventListener('change', () => updateClippingPlane());

document.getElementById('quick-axis-slice-btn').addEventListener('click', () => {
  const curPos = parseFloat(document.getElementById('slice-pos-range').value);
  const isHalf = Math.abs(curPos) < 5 && document.getElementById('slice-axis').value === 'axis';
  document.getElementById('slice-enabled').checked = true;
  document.getElementById('slice-axis').value = 'axis';
  const nextVal = isHalf ? 100 : 0;
  document.getElementById('slice-pos-range').value = nextVal;
  document.getElementById('slice-pos-num').value = nextVal;
  updateClippingPlane();
  showToast(nextVal === 0 ? 'Разрез вдоль оси Сфирали (50%)' : 'Разрез убран (100%)');
});
document.getElementById('btnSliceHalf').addEventListener('click', () => {
  document.getElementById('slice-enabled').checked = true;
  document.getElementById('slice-axis').value = 'axis';
  document.getElementById('slice-pos-range').value = 0;
  document.getElementById('slice-pos-num').value = 0;
  updateClippingPlane();
});
document.getElementById('btnSliceFull').addEventListener('click', () => {
  document.getElementById('slice-pos-range').value = 100;
  document.getElementById('slice-pos-num').value = 100;
  updateClippingPlane();
});

document.getElementById('autorotate-toggle').addEventListener('change', e => {
  controls.autoRotate = e.target.checked;
  controls.autoRotateSpeed = 1.0;
  requestRender();
});

document.getElementById('scales-all-btn').addEventListener('click', () => {
  Object.keys(SCALE_CONFIG).forEach(k => { SCALE_CONFIG[k].visible = true; });
  document.querySelectorAll('#scales-list input[type="checkbox"]').forEach(cb => { cb.checked = true; });
  updateInstances(0.0, false);
});

document.getElementById('btnRandomize').addEventListener('click', randomizeSphereOnly);
document.getElementById('btnRandomizePanel').addEventListener('click', randomizeSphereOnly);

function refreshTable255() {
  renderRybnikov2DTable(
    CATALOG,
    (id) => {
      selectElement(id);
      document.getElementById('table-modal').classList.add('hidden');
    },
    {
      search: document.getElementById('tbl-search-input').value,
      periodFilter: document.getElementById('tbl-period-select').value,
      onlyNamed: document.getElementById('tbl-only-named').checked
    }
  );
  document.querySelectorAll('.el-cell').forEach(cell => {
    cell.classList.toggle('selected', cell.dataset.elId === currentElementKey);
  });
}

document.getElementById('tbl-search-input').addEventListener('input', refreshTable255);
document.getElementById('tbl-period-select').addEventListener('change', refreshTable255);
document.getElementById('tbl-only-named').addEventListener('change', refreshTable255);

document.getElementById('open-table-btn').addEventListener('click', () => {
  refreshTable255();
  document.getElementById('table-modal').classList.remove('hidden');
});
document.getElementById('close-table-btn').addEventListener('click', () => document.getElementById('table-modal').classList.add('hidden'));
document.getElementById('table-modal').addEventListener('click', e => {
  if (e.target.id === 'table-modal') document.getElementById('table-modal').classList.add('hidden');
});

document.getElementById('open-guide-btn').addEventListener('click', () => document.getElementById('guide-modal').classList.remove('hidden'));
document.getElementById('close-guide-btn').addEventListener('click', () => document.getElementById('guide-modal').classList.add('hidden'));
document.getElementById('guide-modal').addEventListener('click', e => {
  if (e.target.id === 'guide-modal') document.getElementById('guide-modal').classList.add('hidden');
});

document.getElementById('prev-el-btn').addEventListener('click', () => {
  const idx = CATALOG.findIndex(item => item.id === currentElementKey);
  selectElement(CATALOG[(idx - 1 + CATALOG.length) % CATALOG.length].id);
});
document.getElementById('next-el-btn').addEventListener('click', () => {
  const idx = CATALOG.findIndex(item => item.id === currentElementKey);
  selectElement(CATALOG[(idx + 1) % CATALOG.length].id);
});

document.getElementById('toggle-panel').addEventListener('click', () => {
  document.getElementById('controls').classList.toggle('hidden');
});

document.getElementById('topAudioFile').addEventListener('change', e => { if (e.target.files[0]) audioEngine.loadAudioFile(e.target.files[0]); });
document.getElementById('drawerAudioFile').addEventListener('change', e => { if (e.target.files[0]) audioEngine.loadAudioFile(e.target.files[0]); });
document.getElementById('btnAudioPlayPause').addEventListener('click', () => audioEngine.togglePlayPause());
document.getElementById('audioSeekSlider').addEventListener('input', e => audioEngine.seekPercent(parseFloat(e.target.value)));

document.querySelectorAll('.pyth-cell').forEach(cell => {
  cell.addEventListener('click', () => audioEngine.boostCell(parseInt(cell.dataset.cell, 10)));
});

document.querySelectorAll('.aspect-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    if (isRecording) return;
    document.querySelectorAll('.aspect-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    const asp = btn.dataset.aspect;
    let w = window.innerWidth, h = window.innerHeight;
    const isCustom = asp !== 'screen';
    if (asp === '9:16') { w = 1080; h = 1920; }
    else if (asp === '16:9') { w = 1920; h = 1080; }
    else if (asp === '1:1') { w = 1080; h = 1080; }
    document.getElementById('resDimLabel').textContent = !isCustom ? 'Экран' : `${w}×${h}`;
    renderer.setSize(w, h, false);
    fitCanvasToViewport(w, h, isCustom);
    const a = w / h;
    perspCamera.aspect = a;
    perspCamera.updateProjectionMatrix();
    orthoCamera.left = -BASE_ORTHO_HALF_H * a;
    orthoCamera.right = BASE_ORTHO_HALF_H * a;
    orthoCamera.updateProjectionMatrix();
    requestRender();
  });
});

document.getElementById('btnTopRecord').addEventListener('click', startRecording);
document.getElementById('btnMusicRecord').addEventListener('click', startRecording);
document.getElementById('btnStopRecFloat').addEventListener('click', stopRecording);

window.addEventListener('resize', () => {
  if (isRecording) return;
  const activeAsp = document.querySelector('.aspect-btn.active')?.dataset.aspect || 'screen';
  if (activeAsp === 'screen') {
    const a = window.innerWidth / window.innerHeight;
    perspCamera.aspect = a;
    perspCamera.updateProjectionMatrix();
    orthoCamera.left = -BASE_ORTHO_HALF_H * a;
    orthoCamera.right = BASE_ORTHO_HALF_H * a;
    orthoCamera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    fitCanvasToViewport(window.innerWidth, window.innerHeight, false);
    requestRender();
  } else {
    let w = 1080, h = 1920;
    if (activeAsp === '16:9') { w = 1920; h = 1080; }
    else if (activeAsp === '1:1') { w = 1080; h = 1080; }
    fitCanvasToViewport(w, h, true);
  }
});

// =========================================================================
// 8. СТАРТ ПРИЛОЖЕНИЯ
// =========================================================================
refreshTable255();
buildScalesUI();
rebuildAllGeometries();
selectElement('0;1');
updateClippingPlane();
requestAnimationFrame(animate);
