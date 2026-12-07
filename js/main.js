/**
 * js/main.js
 * Project Noël — Phase 2 Full Scene Integration
 *
 * Integrates:
 *   - 5-Layer Procedural High-Detail 3D Spruce Tree (Trunk, 96 Primary, ~384 Secondary,
 *     ~1,986 Tertiary Twigs, 126,000 Individual 3D Needles, 36,000 Branch-Anchored Stardust,
 *     Tip Frost Highlights, Independent 7.65-Turn 3D Spiral Garland)
 *   - 3D Faceted Crystal Hero/Topper Star + 8-Ray Starburst + Golden Wireframe Bells +
 *     6-Pointed Crystal Snowflakes + Glossy Baubles
 *   - Original 4K Polar Night Environment (Midnight Sky, Multi-Curtain Aurora Borealis,
 *     Starfield, Low-Poly Mountains, Frozen Lake Aurora Reflection, Drifting Snow)
 *   - Full 0-20s Timeline Controls, 4 Themes (Default: Original Ice-Silver), Winter Chimes Audio,
 *     Subtle 3D Camera Drag-Inspect (double-click to reset), and URL capture hooks (?t= & ?capture=1)
 */

import * as THREE from 'three';
import { DEFAULT_THEME, getTheme, THEMES } from './tree/ThemeConfig.js';
import { generateSpruceTree } from './tree/TreeGenerator.js';
import { createBranchLayers } from './tree/BranchGeometry.js';
import { createNeedleLayer } from './tree/NeedleInstancing.js';
import { createStardustLayer, createBaseRippleRings } from './tree/TreeParticles.js';
import { createSpiralGarland } from './tree/SpiralGarland.js';
import { createTreeOrnaments } from './tree/TreeOrnaments.js';
import { evaluateTimeline, TOTAL_DURATION } from './tree/TreeAnimation.js';
import { createEnvironmentScene } from './scene/EnvironmentScene.js';
import { WinterChimesAudio } from './scene/AudioChimes.js';

// -----------------------------------------------------------------------------
// URL PARAMS (Optional deterministic frame inspection: ?t=14&theme=silver&capture=1)
// -----------------------------------------------------------------------------
const urlParams = new URLSearchParams(window.location.search);
const initialThemeId = THEMES[urlParams.get('theme')] ? urlParams.get('theme') : DEFAULT_THEME;
const captureMode = urlParams.get('capture') === '1';
const forcedTimeParam = urlParams.get('t');
const hasForcedTime = forcedTimeParam !== null && !Number.isNaN(parseFloat(forcedTimeParam));

if (captureMode) {
  document.body.classList.add('capture-mode');
}

// -----------------------------------------------------------------------------
// RENDERER, SCENE & CINEMATIC 16:9 CAMERA (Calibrated to Original 4K Framing)
// -----------------------------------------------------------------------------
const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: false,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: captureMode,
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.04;

const scene = new THREE.Scene();

const DEFAULT_CAM_AZIMUTH = 0.0;
const DEFAULT_CAM_ELEVATION = 4.75;
const DEFAULT_CAM_RADIUS = 22.2;
const DEFAULT_TARGET = new THREE.Vector3(0.0, 4.65, 0.0);

const camera = new THREE.PerspectiveCamera(
  38.5,
  window.innerWidth / window.innerHeight,
  0.1,
  160
);
camera.position.set(0, DEFAULT_CAM_ELEVATION, DEFAULT_CAM_RADIUS);
camera.lookAt(DEFAULT_TARGET);

// -----------------------------------------------------------------------------
// BUILD THEME, ENVIRONMENT & 5-LAYER HIGH-DETAIL 3D SPRUCE TREE
// -----------------------------------------------------------------------------
let currentTheme = getTheme(initialThemeId);

const envScene = createEnvironmentScene(currentTheme);
scene.add(envScene.group);

// Align sky aurora plane & starfield cleanly to our exact 38.5-deg 16:9 upper sky frustum
const skyPlane = envScene.group.getObjectByName('PolarSkyAurora');
if (skyPlane) {
  skyPlane.scale.set(1.0, 0.57, 1.0);
  skyPlane.position.y = 11.4;
}
const starFieldObj = envScene.group.getObjectByName('NightStarfield');
if (starFieldObj) {
  starFieldObj.scale.set(1.0, 0.76, 1.0);
}

// Generate deterministic procedural 3D spruce tree topology & datasets
const treeData = generateSpruceTree();

// Tree root rotates slowly on Y-axis after apex crown completion
const treeRoot = new THREE.Group();
treeRoot.name = 'SpruceTreeRoot';
scene.add(treeRoot);

const branchLayers = createBranchLayers(treeData, currentTheme);       // Layers 1 & 4
const needleLayer = createNeedleLayer(treeData, currentTheme);         // Layer 2
const stardustLayer = createStardustLayer(treeData, currentTheme);     // Layer 3
const spiralGarland = createSpiralGarland(treeData.config, currentTheme); // Layer 5 + Opening Comet
const baseRings = createBaseRippleRings(currentTheme);                 // Lake Surface Ripple Rings
const ornaments = createTreeOrnaments(treeData, currentTheme);         // Star + Bells + Snowflakes + Baubles

treeRoot.add(
  branchLayers.branchMesh,
  needleLayer.mesh,
  stardustLayer.points,
  branchLayers.highlightGroup,
  spiralGarland.group,
  ornaments.ornamentsGroup
);

// World-space elements (lake ripple rings, opening comet trail, comet embers, hero/topper star)
scene.add(
  baseRings.points,
  spiralGarland.cometGroup,
  ornaments.emberPoints,
  ornaments.starGroup
);

// -----------------------------------------------------------------------------
// DOM ELEMENTS & THEME APPLICATION
// -----------------------------------------------------------------------------
const btnPlay = document.getElementById('btn-play');
const btnReplay = document.getElementById('btn-replay');
const timeSlider = document.getElementById('time-slider');
const timeLabel = document.getElementById('time-label');
const btnAudio = document.getElementById('btn-audio');
const swatchButtons = Array.from(document.querySelectorAll('.swatch'));
const greetingLayer = document.getElementById('greeting-layer');
const codeTrack = document.getElementById('code-track');

const audioChimes = new WinterChimesAudio();

function applyTheme(themeId) {
  currentTheme = getTheme(themeId);
  scene.background = new THREE.Color(currentTheme.skyTop);

  envScene.setTheme(currentTheme);
  branchLayers.setTheme(currentTheme);
  needleLayer.setTheme(currentTheme);
  stardustLayer.setTheme(currentTheme);
  spiralGarland.setTheme(currentTheme);
  baseRings.setTheme(currentTheme);
  ornaments.setTheme(currentTheme);

  const rootStyle = document.documentElement.style;
  rootStyle.setProperty('--dock-accent', currentTheme.cssAccent);
  rootStyle.setProperty('--greeting-color', currentTheme.greetingColor);
  rootStyle.setProperty('--greeting-glow', currentTheme.greetingGlow);
  rootStyle.setProperty('--code-color', currentTheme.codeColor);

  swatchButtons.forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.theme === currentTheme.id);
  });
}

applyTheme(initialThemeId);

// -----------------------------------------------------------------------------
// SUBTLE INTERACTIVE 3D CAMERA INSPECT (Drag to Orbit, Scroll to Zoom, DblClick Reset)
// -----------------------------------------------------------------------------
const camControl = {
  isDragging: false,
  lastX: 0,
  lastY: 0,
  targetAzimuth: DEFAULT_CAM_AZIMUTH,
  currentAzimuth: DEFAULT_CAM_AZIMUTH,
  targetElev: DEFAULT_CAM_ELEVATION,
  currentElev: DEFAULT_CAM_ELEVATION,
  targetRadius: DEFAULT_CAM_RADIUS,
  currentRadius: DEFAULT_CAM_RADIUS,
  pointerX: 0,
  pointerY: 0,
};

canvas.addEventListener('pointerdown', (e) => {
  camControl.isDragging = true;
  camControl.lastX = e.clientX;
  camControl.lastY = e.clientY;
  canvas.setPointerCapture(e.pointerId);
});

canvas.addEventListener('pointermove', (e) => {
  camControl.pointerX = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2.0;
  camControl.pointerY = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2.0;

  if (!camControl.isDragging) return;
  const dx = e.clientX - camControl.lastX;
  const dy = e.clientY - camControl.lastY;
  camControl.lastX = e.clientX;
  camControl.lastY = e.clientY;

  camControl.targetAzimuth -= dx * 0.0048;
  camControl.targetElev = THREE.MathUtils.clamp(camControl.targetElev + dy * 0.025, 1.4, 12.5);
});

function stopDrag(e) {
  if (!camControl.isDragging) return;
  camControl.isDragging = false;
  if (canvas.hasPointerCapture(e.pointerId)) {
    canvas.releasePointerCapture(e.pointerId);
  }
}
canvas.addEventListener('pointerup', stopDrag);
canvas.addEventListener('pointercancel', stopDrag);

canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    camControl.targetRadius = THREE.MathUtils.clamp(
      camControl.targetRadius + e.deltaY * 0.012,
      7.0,
      30.0
    );
  },
  { passive: false }
);

canvas.addEventListener('dblclick', () => {
  camControl.targetAzimuth = DEFAULT_CAM_AZIMUTH;
  camControl.targetElev = DEFAULT_CAM_ELEVATION;
  camControl.targetRadius = DEFAULT_CAM_RADIUS;
});

// -----------------------------------------------------------------------------
// TIMELINE & UI CONTROLS
// -----------------------------------------------------------------------------
let isPlaying = !hasForcedTime;
let sceneTime = hasForcedTime ? THREE.MathUtils.clamp(parseFloat(forcedTimeParam), 0, TOTAL_DURATION) : 0.0;
let ambientClock = sceneTime;
let isScrubbing = false;

function syncTimelineUI() {
  timeSlider.value = sceneTime.toFixed(2);
  timeLabel.textContent = `${sceneTime.toFixed(1)}s`;
  btnPlay.textContent = isPlaying ? 'Pause' : 'Play';
  btnPlay.classList.toggle('active', !isPlaying);
}

btnPlay.addEventListener('click', () => {
  isPlaying = !isPlaying;
  syncTimelineUI();
});

btnReplay.addEventListener('click', () => {
  sceneTime = 0.0;
  isPlaying = true;
  syncTimelineUI();
});

timeSlider.addEventListener('pointerdown', () => {
  isScrubbing = true;
});
timeSlider.addEventListener('pointerup', () => {
  isScrubbing = false;
});
timeSlider.addEventListener('input', () => {
  sceneTime = parseFloat(timeSlider.value);
  ambientClock = sceneTime;
  timeLabel.textContent = `${sceneTime.toFixed(1)}s`;
});

swatchButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    applyTheme(btn.dataset.theme);
  });
});

btnAudio.addEventListener('click', () => {
  const on = audioChimes.toggle();
  btnAudio.textContent = on ? 'Chimes: On' : 'Chimes: Off';
  btnAudio.classList.toggle('active', on);
});

window.addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
  if (e.code === 'Space') {
    e.preventDefault();
    isPlaying = !isPlaying;
    syncTimelineUI();
  } else if (e.key === 'r' || e.key === 'R') {
    sceneTime = 0.0;
    isPlaying = true;
    syncTimelineUI();
  } else if (e.key === '1') {
    applyTheme('silver');
  } else if (e.key === '2') {
    applyTheme('rosegold');
  } else if (e.key === '3') {
    applyTheme('emerald');
  } else if (e.key === '4') {
    applyTheme('sakura');
  }
});

// Briefly reveal dock on touch devices when tapping canvas
let uiHideTimer = null;
window.addEventListener('touchstart', () => {
  document.body.classList.add('ui-visible');
  clearTimeout(uiHideTimer);
  uiHideTimer = setTimeout(() => document.body.classList.remove('ui-visible'), 3600);
});

window.addEventListener('resize', () => {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(dpr);
  renderer.setSize(window.innerWidth, window.innerHeight);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
});

// -----------------------------------------------------------------------------
// RENDER LOOP
// -----------------------------------------------------------------------------
const animState = evaluateTimeline(sceneTime, treeData.config, treeData.apexPosition);
let lastFrameMs = performance.now();

function updateCamera(dt) {
  const damp = 1.0 - Math.exp(-dt * 6.5);
  camControl.currentAzimuth += (camControl.targetAzimuth - camControl.currentAzimuth) * damp;
  camControl.currentElev += (camControl.targetElev - camControl.currentElev) * damp;
  camControl.currentRadius += (camControl.targetRadius - camControl.currentRadius) * damp;

  // Whisper-subtle pointer parallax only when not in deterministic capture mode
  const parallaxAz = captureMode ? 0 : camControl.pointerX * 0.022;  const parallaxEl = captureMode ? 0 : -camControl.pointerY * 0.14;

  const az = camControl.currentAzimuth + parallaxAz;
  const rad = camControl.currentRadius;
  const elev = camControl.currentElev + parallaxEl;

  camera.position.set(
    Math.sin(az) * rad,
    elev,
    Math.cos(az) * rad
  );
  camera.lookAt(DEFAULT_TARGET);
}

function renderFrame(nowMs) {
  requestAnimationFrame(renderFrame);

  const dt = Math.min(0.05, (nowMs - lastFrameMs) * 0.001);
  lastFrameMs = nowMs;

  if (isPlaying && !isScrubbing) {
    sceneTime += dt;
    if (sceneTime >= TOTAL_DURATION) {
      sceneTime -= TOTAL_DURATION;
    }
    ambientClock += dt;
    timeSlider.value = sceneTime.toFixed(2);
    timeLabel.textContent = `${sceneTime.toFixed(1)}s`;
  } else if (!hasForcedTime && !captureMode) {
    // Keep subtle aurora shimmer & snow alive while paused interactively
    ambientClock += dt * 0.35;
  }

  evaluateTimeline(sceneTime, treeData.config, treeData.apexPosition, animState);
  updateCamera(dt);

  // Rotate full 3D spruce smoothly on Y-axis after crown arrival
  treeRoot.rotation.y = animState.treeRotationY;

  const dpr = renderer.getPixelRatio();
  const visualTime = captureMode ? sceneTime : ambientClock;

  envScene.update(visualTime, animState.treeGrowth, dpr);
  branchLayers.update(visualTime, animState.treeGrowth, dpr);
  needleLayer.update(visualTime, animState.treeGrowth);
  stardustLayer.update(visualTime, animState.treeGrowth, dpr);
  spiralGarland.update(visualTime, animState.spiralProgress, animState.cometState, dpr);
  baseRings.update(visualTime, animState.innerRingProgress, animState.outerRingProgress, dpr);
  ornaments.update(visualTime, animState, camera, dpr);

  // Update "Merry Christmas" greeting reveal
  const gAlpha = animState.greetingAlpha;
  greetingLayer.style.opacity = gAlpha.toFixed(4);
  const gOffset = (1.0 - gAlpha) * 12.0;
  greetingLayer.style.transform = `translate3d(0, ${gOffset.toFixed(2)}px, 0)`;

  // Synchronize left poetic code subtle upward drift with timeline
  const scrollPx = -animState.codeScrollProgress * 92.0;
  codeTrack.style.transform = `translate3d(0, ${scrollPx.toFixed(2)}px, 0)`;

  renderer.render(scene, camera);
}

// Cleanup GPU resources cleanly on unload
window.addEventListener('beforeunload', () => {
  audioChimes.dispose();
  envScene.dispose();
  branchLayers.dispose();
  needleLayer.dispose();
  stardustLayer.dispose();
  spiralGarland.dispose();
  baseRings.dispose();
  ornaments.dispose();
  renderer.dispose();
});

syncTimelineUI();
requestAnimationFrame(renderFrame);
