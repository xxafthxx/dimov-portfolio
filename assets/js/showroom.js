import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// DIMOV public showroom — standalone entry point.
// This file intentionally contains no Night Drive scene splitting, road animation,
// reflection-probe, HDRI-drive or city logic. porsche-v2.glb is treated as one
// complete authored showroom asset so tyres, badges and standalone Text meshes
// remain attached to the vehicle exactly as exported.
console.info('DIMOV public showroom standalone build v177');

const canvas = document.querySelector('#showroom-canvas');
const loadingScreen = document.querySelector('#loading-screen');
const loadingText = document.querySelector('.loading-text');
const vehicleTitle = document.querySelector('#vehicle-title');
const vehicleLead = document.querySelector('#vehicle-lead');
const specModel = document.querySelector('#spec-model');
const specFormat = document.querySelector('#spec-format');
const specViewer = document.querySelector('#spec-viewer');
const swatchButtons = [...document.querySelectorAll('.swatch')];
const rotateToggle = document.querySelector('#rotate-toggle');

const isMobile = window.matchMedia('(max-width: 900px), (pointer: coarse)').matches;
const HERO_DEFAULT = isMobile
  ? { position: new THREE.Vector3(7.55, 2.55, 9.9), target: new THREE.Vector3(0, 0.96, 0) }
  : { position: new THREE.Vector3(6.8, 3.4, 8.2), target: new THREE.Vector3(0, 1.0, 0) };

const CAR = {
  path: 'assets/models/porsche-v2-web.glb?v=178',
  titleHTML: 'Porsche<br><em>GT4</em>',
  lead: 'A browser-based 3D showroom built around a Porsche 718 Cayman GT4 - interactive, cinematic and designed to present automotive work in a premium way.',
  specModel: '718 Cayman GT4',
  specFormat: 'GLB',
  specViewer: 'Three.js',
  loadingLabel: 'CAYMAN GT4',
  targetLongest: 5.15,
  paintMaterials: ['body_color']
};

const PAINT_FADE_MS = 1100;
const devicePixelRatio = window.devicePixelRatio || 1;
const STUDIO_PIXEL_RATIO = isMobile
  ? Math.min(devicePixelRatio, 1.0)
  : Math.min(Math.max(devicePixelRatio, 1.30), 1.50);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x030406);
scene.environmentIntensity = 0.42;

const camera = new THREE.PerspectiveCamera(isMobile ? 42 : 38, window.innerWidth / window.innerHeight, 0.1, 100);
camera.position.copy(HERO_DEFAULT.position);

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: false,
  powerPreference: 'high-performance'
});
renderer.setPixelRatio(STUDIO_PIXEL_RATIO);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = isMobile ? 0.86 : 0.90;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.055;

// Public showroom controls:
//   Left drag  = orbit
//   Right drag = pan / move camera
//   Wheel      = normal zoom
//   Ctrl+wheel = hidden close-up zoom
const NORMAL_MIN_DISTANCE = isMobile ? 6.1 : 5.2;
const SECRET_MIN_DISTANCE = isMobile ? 3.4 : 2.75;
controls.enablePan = true;
controls.panSpeed = 0.72;
controls.screenSpacePanning = true;
controls.mouseButtons.LEFT = THREE.MOUSE.ROTATE;
controls.mouseButtons.MIDDLE = THREE.MOUSE.DOLLY;
controls.mouseButtons.RIGHT = THREE.MOUSE.PAN;
controls.minDistance = NORMAL_MIN_DISTANCE;
controls.maxDistance = isMobile ? 15 : 13;
controls.minPolarAngle = Math.PI * 0.23;
controls.maxPolarAngle = isMobile ? Math.PI * 0.51 : Math.PI * 0.49;
controls.target.copy(HERO_DEFAULT.target);
controls.autoRotate = true;
controls.autoRotateSpeed = 0.65;
controls.enableZoom = true;
controls.zoomSpeed = 1.0;
controls.rotateSpeed = 1.0;

// Suppress the browser context menu so right-drag remains a clean camera action.
renderer.domElement.addEventListener('contextmenu', (event) => event.preventDefault());

let secretZoomUnlocked = false;
renderer.domElement.addEventListener('wheel', (event) => {
  if (event.ctrlKey) {
    // Hidden close-up mode. OrbitControls handles the actual wheel movement.
    secretZoomUnlocked = true;
    controls.minDistance = SECRET_MIN_DISTANCE;
    return;
  }

  // Relock normal zoom once the user has backed out beyond the standard limit.
  if (secretZoomUnlocked) {
    const distance = camera.position.distanceTo(controls.target);
    if (distance >= NORMAL_MIN_DISTANCE + 0.08) {
      secretZoomUnlocked = false;
      controls.minDistance = NORMAL_MIN_DISTANCE;
    }
  }
}, { passive: true, capture: true });

const PODIUM_TOP_Y = 0.112;
const MODEL_GROUND_EPSILON = 0.004;

const carRoot = new THREE.Group();
carRoot.rotation.y = -0.24;
scene.add(carRoot);

const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(80, 80),
  new THREE.MeshPhysicalMaterial({ color: 0x040507, roughness: 0.96, metalness: 0.0, clearcoat: 0.0, clearcoatRoughness: 1.0 })
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = 0.01;
floor.receiveShadow = true;
scene.add(floor);

// The current porsche-v2.glb contains its own authored Platform mesh, but the
// showroom intentionally uses the original Three.js-generated podium again.
// Keep these settings as the canonical showroom platform configuration.
const USE_GENERATED_PLATFORM = true;
const GENERATED_PLATFORM_SETTINGS = Object.freeze({
  topRadius: 3.02,
  bottomRadius: 3.12,
  height: 0.11,
  radialSegments: 96,
  positionY: 0.055,
  color: 0x090b0f,
  roughness: 0.76,
  metalness: 0.08,
  clearcoat: 0.12,
  clearcoatRoughness: 0.54,
  ringInnerRadius: 2.94,
  ringOuterRadius: 3.03,
  ringColor: 0x74808e,
  ringOpacity: 0.10,
  ringY: 0.112
});

let plinth = null;
let ring = null;
if (USE_GENERATED_PLATFORM) {
  const p = GENERATED_PLATFORM_SETTINGS;
  plinth = new THREE.Mesh(
    new THREE.CylinderGeometry(p.topRadius, p.bottomRadius, p.height, p.radialSegments),
    new THREE.MeshPhysicalMaterial({
      color: p.color,
      roughness: p.roughness,
      metalness: p.metalness,
      clearcoat: p.clearcoat,
      clearcoatRoughness: p.clearcoatRoughness
    })
  );
  plinth.position.y = p.positionY;
  plinth.receiveShadow = true;
  scene.add(plinth);

  ring = new THREE.Mesh(
    new THREE.RingGeometry(p.ringInnerRadius, p.ringOuterRadius, p.radialSegments),
    new THREE.MeshBasicMaterial({
      color: p.ringColor,
      transparent: true,
      opacity: p.ringOpacity,
      side: THREE.DoubleSide,
      depthWrite: false
    })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = p.ringY;
  scene.add(ring);
}

function radialTexture(size, stops, centerX = 0.5, centerY = 0.5) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size * centerX, size * centerY, size * 0.06, size * centerX, size * centerY, size * 0.50);
  for (const [at, color] of stops) g.addColorStop(at, color);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const contactShadow = new THREE.Mesh(
  new THREE.PlaneGeometry(2.35, 4.75),
  new THREE.MeshBasicMaterial({
    map: radialTexture(512, [
      [0, 'rgba(0,0,0,0.30)'], [0.30, 'rgba(0,0,0,0.18)'],
      [0.66, 'rgba(0,0,0,0.045)'], [1, 'rgba(0,0,0,0)']
    ]),
    transparent: true,
    depthWrite: false,
    opacity: 0.34
  })
);
contactShadow.rotation.x = -Math.PI / 2;
contactShadow.position.set(0, PODIUM_TOP_Y + 0.003, -0.02);
contactShadow.renderOrder = 1;
scene.add(contactShadow);

const contactAOGroup = new THREE.Group();
contactAOGroup.name = 'StudioContactAO';
scene.add(contactAOGroup);

function clearContactAO() {
  while (contactAOGroup.children.length) {
    const child = contactAOGroup.children.pop();
    child.geometry?.dispose?.();
    child.material?.map?.dispose?.();
    child.material?.dispose?.();
  }
}

function makeContactAOPatch(width, depth, opacity = 0.62) {
  const patch = new THREE.Mesh(
    new THREE.PlaneGeometry(width, depth),
    new THREE.MeshBasicMaterial({
      map: radialTexture(256, [
        [0, 'rgba(0,0,0,0.88)'],
        [0.36, 'rgba(0,0,0,0.62)'],
        [0.72, 'rgba(0,0,0,0.18)'],
        [1, 'rgba(0,0,0,0)']
      ]),
      transparent: true,
      depthWrite: false,
      opacity,
      toneMapped: false
    })
  );
  patch.rotation.x = -Math.PI / 2;
  patch.position.y = PODIUM_TOP_Y + 0.0045;
  patch.renderOrder = 2;
  return patch;
}

const lightPool = new THREE.Mesh(
  new THREE.PlaneGeometry(18, 18),
  new THREE.MeshBasicMaterial({
    map: radialTexture(1024, [
      [0, 'rgba(255,255,255,0.56)'], [0.28, 'rgba(255,255,255,0.28)'],
      [0.52, 'rgba(220,228,238,0.12)'], [0.76, 'rgba(120,132,148,0.05)'],
      [1, 'rgba(0,0,0,0)']
    ], 0.54, 0.50),
    transparent: true,
    depthWrite: false,
    opacity: 0.52,
    toneMapped: false
  })
);
lightPool.rotation.x = -Math.PI / 2;
lightPool.position.set(1.1, 0.012, 0.55);
scene.add(lightPool);

let environmentTarget = null;
let environmentMap = null;
function createStudioEnvironment() {
  const room = new RoomEnvironment();
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileCubemapShader();
  environmentTarget = pmrem.fromScene(room, 0.035);
  environmentMap = environmentTarget.texture;
  room.dispose?.();
  pmrem.dispose();
  scene.environment = environmentMap;

  const rig = new THREE.Group();
  const addSoftbox = (name, color, intensity, width, height, position, target) => {
    const light = new THREE.RectAreaLight(color, intensity, width, height);
    light.name = name;
    light.position.copy(position);
    light.lookAt(target);
    rig.add(light);
  };
  addSoftbox('StudioSoftbox_Top', 0xf7fbff, isMobile ? 4.4 : 6.6, 6.2, 0.92, new THREE.Vector3(0.55, 5.0, 0.95), new THREE.Vector3(0.12, 0.88, 0.10));
  addSoftbox('StudioSoftbox_Key', 0xffffff, isMobile ? 4.9 : 7.4, 1.05, 4.9, new THREE.Vector3(4.35, 2.62, 2.85), new THREE.Vector3(0.20, 0.88, 0.02));
  addSoftbox('StudioSoftbox_Fill', 0xcfe0ff, isMobile ? 1.0 : 1.65, 0.95, 4.0, new THREE.Vector3(-4.0, 2.2, 0.8), new THREE.Vector3(-0.08, 0.90, -0.10));
  addSoftbox('StudioSoftbox_Rim', 0xe9f1ff, isMobile ? 2.0 : 3.2, 4.4, 0.52, new THREE.Vector3(-0.35, 3.35, -4.15), new THREE.Vector3(0.0, 0.98, -0.28));
  rig.add(new THREE.HemisphereLight(0xa8b7c8, 0x040507, isMobile ? 0.035 : 0.05));
  scene.add(rig);
}
createStudioEnvironment();

const studioShadowKey = new THREE.DirectionalLight(0xf7fbff, isMobile ? 0.22 : 0.30);
studioShadowKey.position.set(2.15, 9.6, 2.35);
studioShadowKey.target.position.set(0.05, 0.48, 0.00);
studioShadowKey.castShadow = true;
studioShadowKey.shadow.mapSize.set(isMobile ? 1024 : 2048, isMobile ? 1024 : 2048);
studioShadowKey.shadow.camera.left = -3.55;
studioShadowKey.shadow.camera.right = 3.55;
studioShadowKey.shadow.camera.top = 3.55;
studioShadowKey.shadow.camera.bottom = -3.55;
studioShadowKey.shadow.camera.near = 0.5;
studioShadowKey.shadow.camera.far = 16;
studioShadowKey.shadow.bias = -0.00006;
studioShadowKey.shadow.normalBias = 0.010;
studioShadowKey.shadow.radius = isMobile ? 2.0 : 4.0;
scene.add(studioShadowKey, studioShadowKey.target);

const KTX2_TRANSCODER_PATH = `https://cdn.jsdelivr.net/npm/three@0.${THREE.REVISION}.0/examples/jsm/libs/basis/`;
function createLoader() {
  const ktx2Loader = new KTX2Loader()
    .setTranscoderPath(KTX2_TRANSCODER_PATH)
    .setWorkerLimit(isMobile ? 1 : 2)
    .detectSupport(renderer);
  const loader = new GLTFLoader().setKTX2Loader(ktx2Loader).setMeshoptDecoder(MeshoptDecoder);
  return { loader, ktx2Loader };
}

let currentModel = null;
let bodyMaterials = [];
let originalPaintColors = [];
let paintTween = null;
let activePaintMode = document.querySelector('.swatch.active')?.dataset.mode || 'default';
let activeCustomColor = new THREE.Color(document.querySelector('.swatch.active')?.dataset.color || '#f8f8f4');
let pausedByVisibility = false;
let cameraTween = null;

function canonicalMaterialName(name = '') {
  return String(name).trim().toLowerCase().replace(/\.\d+$/, '');
}
function normalizedObjectName(name = '') {
  return String(name).trim().toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
}

function isAuthoredPlatformObject(child) {
  return normalizedObjectName(child?.name || '') === 'platform';
}

function updateCopy() {
  vehicleTitle.innerHTML = CAR.titleHTML;
  vehicleLead.textContent = CAR.lead;
  specModel.textContent = CAR.specModel;
  specFormat.textContent = CAR.specFormat;
  specViewer.textContent = CAR.specViewer;
  document.title = `${CAR.specModel} Showroom — Dimov Portfolio`;
}

function setLoadingState(visible, progressText = '') {
  if (visible) {
    loadingText.textContent = progressText || `LOADING ${CAR.loadingLabel}`;
    loadingScreen.classList.remove('loaded');
  } else {
    setTimeout(() => loadingScreen.classList.add('loaded'), 350);
  }
}

function clearCurrentModel() {
  if (!currentModel) return;
  carRoot.remove(currentModel);
  renderer.renderLists.dispose();
  currentModel = null;
  bodyMaterials = [];
  originalPaintColors = [];
}

function textureLooksLikeSidewall(texture) {
  if (!texture) return false;
  const names = [texture.name, texture.image?.name, texture.source?.data?.name, texture.userData?.name]
    .filter(Boolean).join(' ').toLowerCase();
  return names.includes('sidewall') || names.includes('tyre') || names.includes('tire');
}

function meshLooksLikeTyre(child, material = null) {
  const objectName = normalizedObjectName(child?.name || '');
  const geometryName = normalizedObjectName(child?.geometry?.name || '');
  const materialName = canonicalMaterialName(material?.name || '');
  return materialName === 'tire' || materialName === 'tyre' || materialName === 'tyre_web' ||
    objectName.includes('tyre') || objectName.includes('tire') ||
    geometryName.includes('tyre') || geometryName.includes('tire') ||
    textureLooksLikeSidewall(material?.map) || textureLooksLikeSidewall(material?.normalMap) ||
    textureLooksLikeSidewall(material?.bumpMap);
}

function fixTyresAndBrakes(root) {
  const replacements = new Map();
  root.traverse((child) => {
    if (!child.isMesh || !child.material) return;
    const mats = Array.isArray(child.material) ? child.material : [child.material];
    let changed = false;
    const next = mats.map((mat) => {
      if (!mat) return mat;
      if (meshLooksLikeTyre(child, mat)) {
        let tyre = replacements.get(mat.uuid);
        if (!tyre) {
          // Blender's tyre material is authored as near/absolute black and the
          // sidewall greyscale is connected through Bump. Rebuild that intent
          // explicitly for Three.js so the rubber does not crush to invisible.
          // Blender exports a grayscale Image Texture -> Bump -> Principled
          // connection through glTF's normalTexture slot. That does NOT mean
          // this image is a tangent-space RGB normal map. Reinterpret the
          // exported texture as a height/bump map so the raised tyre lettering
          // reads the same way it does in Blender.
          const exportedSidewall = mat.bumpMap || mat.normalMap || mat.map || null;
          let sidewall = null;
          if (exportedSidewall) {
            // Clone the texture because other materials may still reference the
            // original glTF texture as a normalMap. The clone keeps the authored
            // UV transform/sampler while letting us use it as scalar height data.
            sidewall = exportedSidewall.clone();
            sidewall.name = `${exportedSidewall.name || 'sidewall'}_BUMP_HEIGHT`;
            sidewall.colorSpace = THREE.NoColorSpace;
            sidewall.flipY = exportedSidewall.flipY;
            sidewall.channel = exportedSidewall.channel ?? 0;
            sidewall.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), isMobile ? 4 : 8);
            sidewall.magFilter = THREE.LinearFilter;
            sidewall.minFilter = THREE.LinearMipmapLinearFilter;
            sidewall.generateMipmaps = true;
            sidewall.needsUpdate = true;
          }

          // Blender tyre material in the supplied file:
          // Roughness ~0.593; Bump Strength 0.557; Distance 0.100; Invert ON.
          // Strength * Distance ~= 0.0557, so use a negative bumpScale to match
          // the inverted height direction rather than the tiny placeholder scale
          // that was previously making the sidewall lettering imperceptible.
          tyre = new THREE.MeshPhysicalMaterial({
            name: mat.name || 'tyre',
            color: new THREE.Color(0x111315),
            metalness: 0,
            roughness: 0.54,
            clearcoat: 0.0,
            clearcoatRoughness: 1.0,
            bumpMap: sidewall,
            bumpScale: sidewall ? (isMobile ? -0.085 : -0.13) : 0,
            side: THREE.DoubleSide,
            depthWrite: true,
            depthTest: true
          });
          tyre.envMapIntensity = 0.82;
          replacements.set(mat.uuid, tyre);
        }
        child.visible = true;
        child.layers.set(0);
        child.frustumCulled = false;
        changed = true;
        return tyre;
      }
      const name = canonicalMaterialName(mat.name || '');
      if (name === 'disk' || name === 'brake disk') {
        if ('metalness' in mat) mat.metalness = Math.max(mat.metalness ?? 0, 0.72);
        if ('roughness' in mat) mat.roughness = Math.max(mat.roughness ?? 0, 0.32);
      }
      return mat;
    });
    if (changed) child.material = Array.isArray(child.material) ? next : next[0];
  });
}

function fixGlass(root) {
  const replacements = new Map();
  root.traverse((child) => {
    if (!child.isMesh || !child.material) return;
    const mats = Array.isArray(child.material) ? child.material : [child.material];
    let changed = false;
    const next = mats.map((mat) => {
      if (!mat || canonicalMaterialName(mat.name || '') !== 'glass') return mat;
      if ((mat.transmission ?? 0) > 0.01 || mat.transparent) {
        mat.depthWrite = false;
        mat.side = isMobile ? THREE.FrontSide : THREE.DoubleSide;
        mat.needsUpdate = true;
        return mat;
      }
      let glass = replacements.get(mat.uuid);
      if (!glass) {
        glass = new THREE.MeshPhysicalMaterial({
          name: 'glass', color: 0xb7c6d3, metalness: 0, roughness: 0.08,
          transmission: 0.9, thickness: 0.06, ior: 1.45, transparent: true,
          opacity: isMobile ? 0.42 : 0.34, clearcoat: 0.25,
          clearcoatRoughness: 0.08, side: isMobile ? THREE.FrontSide : THREE.DoubleSide,
          depthWrite: false, depthTest: true, forceSinglePass: true
        });
        glass.envMapIntensity = 0.9;
        replacements.set(mat.uuid, glass);
      }
      changed = true;
      child.castShadow = false;
      child.renderOrder = Math.max(child.renderOrder, 2);
      return glass;
    });
    if (changed) child.material = Array.isArray(child.material) ? next : next[0];
  });
}

function fixTaillights(root) {
  const replacements = new Map();
  root.traverse((child) => {
    if (!child.isMesh || !child.material) return;
    const mats = Array.isArray(child.material) ? child.material : [child.material];
    let changed = false;
    const next = mats.map((mat) => {
      if (!mat || canonicalMaterialName(mat.name || '') !== 'taillights') return mat;
      let lens = replacements.get(mat.uuid);
      if (!lens) {
        lens = new THREE.MeshPhysicalMaterial({
          name: 'taillights', color: 0xdb5627, emissive: 0x4a1008,
          emissiveIntensity: isMobile ? 0.20 : 0.28, metalness: 0, roughness: 0.14,
          transmission: isMobile ? 0.20 : 0.38, thickness: 0.045, ior: 1.47,
          transparent: true, opacity: isMobile ? 0.76 : 0.68, clearcoat: 1,
          clearcoatRoughness: 0.08, specularIntensity: 1,
          side: isMobile ? THREE.FrontSide : THREE.DoubleSide,
          depthWrite: false, depthTest: true, forceSinglePass: true
        });
        lens.envMapIntensity = 1.15;
        replacements.set(mat.uuid, lens);
      }
      changed = true;
      child.castShadow = false;
      child.renderOrder = Math.max(child.renderOrder, 3);
      return lens;
    });
    if (changed) child.material = Array.isArray(child.material) ? next : next[0];
  });
}

function prepareAllAuthoredObjects(root) {
  root.traverse((child) => {
    // porsche-v2.glb is car-only. Never classify or move roots into a hidden
    // environment group. This is what keeps the standalone Porsche Text mesh
    // and every future badge/accessory visible.
    child.visible = true;
    child.layers.set(0);
    const name = normalizedObjectName(child.name || '');
    if (name === 'text' || name.includes('porsche')) child.frustumCulled = false;
    if (child.isMesh) {
      const isFloorLettering = name === 'text' || name.includes('porsche');
      const isAuthoredPlatform = isAuthoredPlatformObject(child);
      child.castShadow = !isFloorLettering && !isAuthoredPlatform;
      child.receiveShadow = true;
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      mats.forEach((mat) => {
        if (!mat) return;
        for (const key of ['map', 'normalMap', 'bumpMap', 'roughnessMap', 'metalnessMap', 'aoMap']) {
          const tex = mat[key];
          if (!tex) continue;
          tex.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), isMobile ? 4 : 8);
          if (key !== 'map') tex.colorSpace = THREE.NoColorSpace;
          tex.needsUpdate = true;
        }
      });
    }
  });
}

function collectPaintMaterials(root) {
  const materials = [];
  const seen = new Set();
  const targets = new Set(CAR.paintMaterials.map((name) => name.toLowerCase()));
  root.traverse((child) => {
    if (!child.isMesh || !child.material) return;
    const mats = Array.isArray(child.material) ? child.material : [child.material];
    mats.forEach((mat) => {
      if (!mat || !('color' in mat)) return;
      if (!targets.has(canonicalMaterialName(mat.name || ''))) return;
      if (seen.has(mat.uuid)) return;
      seen.add(mat.uuid);
      if ('envMapIntensity' in mat) mat.envMapIntensity = 0.72;
      if ('roughness' in mat) mat.roughness = THREE.MathUtils.clamp(mat.roughness ?? 0.14, 0.14, 0.19);
      if ('clearcoat' in mat) mat.clearcoat = 1.0;
      if ('clearcoatRoughness' in mat) mat.clearcoatRoughness = THREE.MathUtils.clamp(mat.clearcoatRoughness ?? 0.04, 0.04, 0.055);
      mat.needsUpdate = true;
      materials.push(mat);
    });
  });
  return materials;
}

function frameModel(root) {
  // porsche-v2 is authored as a complete composition: car + PORSCHE floor text.
  // Preserve those relative transforms exactly. The previous showroom code
  // re-centered the hierarchy and then moved the text independently, which
  // subtly changed the layout authored in Blender.
  root.rotation.set(0, 0, 0);
  root.position.set(0, 0, 0);
  root.scale.setScalar(1);
  root.updateMatrixWorld(true);

  // Measure only the vehicle for display scaling. The freestanding PORSCHE text
  // should not influence the size of the car, but it receives the exact same
  // uniform transform so its authored offset from the car remains unchanged.
  const vehicleBox = new THREE.Box3();
  let hasVehicleBounds = false;
  root.traverse((child) => {
    if (!child.isMesh) return;
    const n = normalizedObjectName(child.name || '');
    if (n === 'text' || n.includes('porsche') || isAuthoredPlatformObject(child)) return;
    const childBox = new THREE.Box3().setFromObject(child);
    if (childBox.isEmpty()) return;
    if (!hasVehicleBounds) {
      vehicleBox.copy(childBox);
      hasVehicleBounds = true;
    } else {
      vehicleBox.union(childBox);
    }
  });

  if (!hasVehicleBounds) vehicleBox.setFromObject(root);

  const vehicleSize = vehicleBox.getSize(new THREE.Vector3());
  const longest = Math.max(vehicleSize.x, vehicleSize.z);
  root.scale.setScalar(CAR.targetLongest / Math.max(longest, 0.001));
  root.updateMatrixWorld(true);

  // The uploaded GLB already has the car very close to the origin, so do not
  // horizontally recenter it. This preserves the exact Blender placement of
  // the floor lettering relative to the Porsche.

  // Car_Controll is authored in Blender as the exact ground/contact pivot.
  // Everything (car + floor lettering) is parented to it, so never infer the
  // ground from tyre bounding boxes. Put this pivot directly on the podium.
  const carControl = root.getObjectByName('Car_Controll');
  if (carControl) {
    root.updateMatrixWorld(true);
    const contactPoint = carControl.getWorldPosition(new THREE.Vector3());
    root.position.y += (PODIUM_TOP_Y + MODEL_GROUND_EPSILON) - contactPoint.y;
    root.updateMatrixWorld(true);
    console.info('Car_Controll grounded at podium Y:', PODIUM_TOP_Y + MODEL_GROUND_EPSILON);
  } else {
    // Backward-compatible fallback for an older GLB without Car_Controll.
    let tyreMinY = Infinity;
    root.traverse((child) => {
      if (!child.isMesh || !child.material) return;
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      if (!mats.some((mat) => meshLooksLikeTyre(child, mat))) return;
      const tyreBox = new THREE.Box3().setFromObject(child);
      if (!tyreBox.isEmpty()) tyreMinY = Math.min(tyreMinY, tyreBox.min.y);
    });
    const modelBox = new THREE.Box3().setFromObject(root);
    const groundMinY = Number.isFinite(tyreMinY) ? tyreMinY : modelBox.min.y;
    root.position.y += (PODIUM_TOP_Y + MODEL_GROUND_EPSILON) - groundMinY;
    root.updateMatrixWorld(true);
    console.warn('Car_Controll not found; using tyre-bound fallback grounding.');
  }

  // Aim the orbit controls at the vehicle itself rather than the combined
  // car+lettering bounds, so the camera stays naturally focused on the Porsche.
  const framedVehicleBox = new THREE.Box3();
  hasVehicleBounds = false;
  root.traverse((child) => {
    if (!child.isMesh) return;
    const n = normalizedObjectName(child.name || '');
    if (n === 'text' || n.includes('porsche') || isAuthoredPlatformObject(child)) return;
    const childBox = new THREE.Box3().setFromObject(child);
    if (childBox.isEmpty()) return;
    if (!hasVehicleBounds) {
      framedVehicleBox.copy(childBox);
      hasVehicleBounds = true;
    } else {
      framedVehicleBox.union(childBox);
    }
  });
  const finalCenter = (hasVehicleBounds ? framedVehicleBox : new THREE.Box3().setFromObject(root))
    .getCenter(new THREE.Vector3());
  controls.target.set(finalCenter.x, Math.max(0.88, finalCenter.y * 0.92), finalCenter.z);
}

function rebuildContactAO(root) {
  clearContactAO();
  carRoot.updateMatrixWorld(true);

  const tyreEntries = [];
  const textBoxes = [];
  root.traverse((child) => {
    if (!child.isMesh || !child.material) return;
    const mats = Array.isArray(child.material) ? child.material : [child.material];
    const box = new THREE.Box3().setFromObject(child);
    if (box.isEmpty()) return;

    if (mats.some((mat) => meshLooksLikeTyre(child, mat))) {
      tyreEntries.push({ center: box.getCenter(new THREE.Vector3()), size: box.getSize(new THREE.Vector3()) });
    }

    const n = normalizedObjectName(child.name || '');
    if (n === 'text' || n.includes('porsche')) textBoxes.push(box);
  });

  for (const { center, size } of tyreEntries) {
    const longSide = Math.max(0.38, Math.min(Math.max(size.x, size.z) * 0.72, 0.78));
    const shortSide = Math.max(0.16, Math.min(Math.min(size.x, size.z) * 0.82, 0.34));
    const patch = makeContactAOPatch(shortSide, longSide, 0.70);
    patch.position.x = center.x;
    patch.position.z = center.z;
    contactAOGroup.add(patch);
  }

  for (const box of textBoxes) {
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const patch = makeContactAOPatch(Math.max(0.34, size.x * 1.04), Math.max(0.18, size.z * 1.12), 0.48);
    patch.position.x = center.x;
    patch.position.z = center.z;
    contactAOGroup.add(patch);
  }
}

function targetPaintColors(mode, customColor) {
  if (mode === 'default') return originalPaintColors.map((c) => c.clone());
  return bodyMaterials.map(() => customColor.clone());
}
function applyPaintInstantly() {
  const colors = targetPaintColors(activePaintMode, activeCustomColor);
  bodyMaterials.forEach((mat, i) => colors[i] && mat.color.copy(colors[i]));
}
function animatePaintTo(mode, customColor) {
  const to = targetPaintColors(mode, customColor);
  paintTween = {
    startedAt: performance.now(), duration: PAINT_FADE_MS,
    from: bodyMaterials.map((mat) => mat.color.clone()), to
  };
}

function loadCar() {
  const { loader, ktx2Loader } = createLoader();
  updateCopy();
  setLoadingState(true);

  loader.load(
    CAR.path,
    (gltf) => {
      clearCurrentModel();

      // Do not split the GLB by root names. Keep the exact porsche-v2 hierarchy.
      currentModel = gltf.scene;
      currentModel.name = currentModel.name || 'PorscheV2';

      // Cameras/lights in a car export are not used by this standalone viewer.
      // Remove only those node types; every authored mesh/group remains intact.
      const remove = [];
      currentModel.traverse((child) => {
        if (child !== currentModel && (child.isCamera || child.isLight)) remove.push(child);
      });
      remove.forEach((child) => child.removeFromParent());

      prepareAllAuthoredObjects(currentModel);

      // The latest GLB contains an authored Platform, but the public showroom
      // uses the original Three.js podium/ring. Hide only the authored platform
      // hierarchy so it cannot overlap or affect the generated podium.
      currentModel.traverse((child) => {
        if (!isAuthoredPlatformObject(child)) return;
        child.visible = false;
        child.castShadow = false;
        child.receiveShadow = false;
      });

      fixGlass(currentModel);
      fixTaillights(currentModel);
      fixTyresAndBrakes(currentModel);
      frameModel(currentModel);
      carRoot.add(currentModel);
      carRoot.updateMatrixWorld(true);
      rebuildContactAO(currentModel);

      const groundedBox = new THREE.Box3().setFromObject(currentModel);
      const groundedCenter = groundedBox.getCenter(new THREE.Vector3());
      contactShadow.position.x = groundedCenter.x;
      contactShadow.position.z = groundedCenter.z;

      bodyMaterials = collectPaintMaterials(currentModel);
      originalPaintColors = bodyMaterials.map((mat) => mat.color.clone());
      applyPaintInstantly();

      // Make the authored additions easy to verify in DevTools without changing
      // their transforms. This logs the actual model objects loaded from v2.
      const authoredExtras = [];
      currentModel.traverse((child) => {
        const n = normalizedObjectName(child.name || '');
        if (n === 'text' || n.includes('porsche') || n.includes('tyre') || n.includes('tire')) {
          authoredExtras.push({ name: child.name, type: child.type, visible: child.visible });
        }
      });
      const authoredPlatform = currentModel.getObjectByName('Platform');
      console.info('porsche-v2 authored extras:', authoredExtras);
      console.info('porsche-v2 authored platform:', authoredPlatform ? {
        name: authoredPlatform.name,
        visible: authoredPlatform.visible,
        receiveShadow: authoredPlatform.receiveShadow,
        source: 'GLB platform hidden; generated podium active'
      } : 'not found');

      ktx2Loader.dispose();
      setLoadingState(false);
    },
    (xhr) => {
      if (!xhr.total) return;
      setLoadingState(true, `LOADING ${CAR.loadingLabel} ${Math.round((xhr.loaded / xhr.total) * 100)}%`);
    },
    (error) => {
      console.error('porsche-v2.glb failed to load:', error);
      ktx2Loader.dispose();
      setLoadingState(false, 'MODEL FAILED TO LOAD');
    }
  );
}

swatchButtons.forEach((button) => {
  button.addEventListener('click', () => {
    swatchButtons.forEach((el) => el.classList.remove('active'));
    button.classList.add('active');
    activePaintMode = button.dataset.mode || 'custom';
    activeCustomColor = new THREE.Color(button.dataset.color || '#f8f8f4');
    animatePaintTo(activePaintMode, activeCustomColor);
  });
});

const CAMERA_COMPOSITION_TARGET = new THREE.Vector3(-0.42, 0.92, 0.02);
const cameraViews = {
  // Keep every preset as a deliberate 3/4 automotive composition rather than
  // dead-on front/side/rear orthographic-looking views. The slightly negative
  // target X also pushes the vehicle visually to the right, clear of the title.
  front: { position: new THREE.Vector3(-5.55, 2.35, -6.55), target: CAMERA_COMPOSITION_TARGET.clone().add(new THREE.Vector3(0, 0.02, -0.10)) },
  side:  { position: new THREE.Vector3( 7.35, 2.10, -3.35), target: CAMERA_COMPOSITION_TARGET.clone() },
  rear:  { position: new THREE.Vector3( 5.65, 1.82,  6.55), target: CAMERA_COMPOSITION_TARGET.clone().add(new THREE.Vector3(0, -0.02, 0.10)) },
  hero:  { position: new THREE.Vector3( 6.35, 2.78,  7.15), target: CAMERA_COMPOSITION_TARGET.clone().add(new THREE.Vector3(0, 0.08, 0.02)) }
};
let selectedCameraView = document.querySelector('.camera-buttons button.active')?.dataset.view || 'hero';
function setCameraView(name) {
  const view = cameraViews[name];
  if (!view) return;
  selectedCameraView = name;
  document.querySelectorAll('.camera-buttons button').forEach((btn) => btn.classList.toggle('active', btn.dataset.view === name));
  cameraTween = {
    start: performance.now(), duration: 850,
    fromPos: camera.position.clone(), toPos: view.position.clone(),
    fromTarget: controls.target.clone(), toTarget: view.target.clone()
  };
}
document.querySelectorAll('[data-view]').forEach((button) => button.addEventListener('click', () => setCameraView(button.dataset.view)));

// Hidden shortcut: R returns to the currently selected preset view.
window.addEventListener('keydown', (event) => {
  if (event.key.toLowerCase() !== 'r' || event.ctrlKey || event.metaKey || event.altKey) return;
  const target = event.target;
  if (target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
  secretZoomUnlocked = false;
  controls.minDistance = NORMAL_MIN_DISTANCE;
  setCameraView(selectedCameraView);
});

rotateToggle.classList.toggle('active', controls.autoRotate);
rotateToggle.setAttribute('aria-pressed', String(controls.autoRotate));
rotateToggle.addEventListener('click', () => {
  controls.autoRotate = !controls.autoRotate;
  rotateToggle.classList.toggle('active', controls.autoRotate);
  rotateToggle.setAttribute('aria-pressed', String(controls.autoRotate));
});
controls.addEventListener('start', () => {
  if (!controls.autoRotate) return;
  controls.autoRotate = false;
  rotateToggle.classList.remove('active');
  rotateToggle.setAttribute('aria-pressed', 'false');
});

document.addEventListener('visibilitychange', () => { pausedByVisibility = document.hidden; });

const clock = new THREE.Clock();
function renderFrame(time) {
  if (cameraTween) {
    const t = Math.min((time - cameraTween.start) / cameraTween.duration, 1);
    const eased = 1 - Math.pow(1 - t, 3);
    camera.position.lerpVectors(cameraTween.fromPos, cameraTween.toPos, eased);
    controls.target.lerpVectors(cameraTween.fromTarget, cameraTween.toTarget, eased);
    if (t >= 1) cameraTween = null;
  }

  if (paintTween && bodyMaterials.length) {
    const raw = Math.min((time - paintTween.startedAt) / paintTween.duration, 1);
    const eased = raw * raw * (3 - 2 * raw);
    bodyMaterials.forEach((mat, i) => {
      if (paintTween.from[i] && paintTween.to[i]) mat.color.copy(paintTween.from[i]).lerp(paintTween.to[i], eased);
    });
    if (raw >= 1) paintTween = null;
  }

  const elapsed = clock.getElapsedTime();
  if (USE_GENERATED_PLATFORM && ring && plinth) {
    ring.material.opacity = 0.18 + Math.sin(elapsed * 1.25) * 0.025;
    plinth.rotation.y += 0.0014;
  }
  controls.update();
  renderer.render(scene, camera);
}

function animate(time = 0) {
  requestAnimationFrame(animate);
  if (pausedByVisibility) return;
  renderFrame(time);
}
requestAnimationFrame(animate);

function onResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  const dpr = window.devicePixelRatio || 1;
  const ratio = isMobile ? Math.min(dpr, 1.0) : Math.min(Math.max(dpr, 1.30), 1.50);
  renderer.setPixelRatio(ratio);
  renderer.setSize(window.innerWidth, window.innerHeight);
}
window.addEventListener('resize', onResize);

requestAnimationFrame(() => setTimeout(() => renderer.compile(scene, camera), 150));
loadCar();
