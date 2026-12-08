/**
 * js/main.js
 * Project Noël — Phase 2 Full Scene + Cinema HDR VFX Pipeline Integration
 *
 * Integrates:
 *   - 5-Layer Procedural High-Detail 3D Spruce Tree (Trunk, 96 Primary, ~384 Secondary,
 *     ~1,986 Tertiary Twigs, 126,000 Translucent Crystal 3D Needles, 36,000 HDR Branch Stardust,
 *     Internal Starlight Pockets, HDR Tip Frost Highlights, Independent HDR 3D Spiral Garland)
 *   - Seamless HDR 8-Ray Topper Star + Glowing Golden Wireframe Bells + Crystal Snowflakes + Glossy Baubles
 *   - Sweeping Polar Aurora, Seamless Horizon Mist, Misty Low-Poly Mountains, Frozen Lake with
 *     Tree + Aurora Reflection & Foreground Bokeh Snow
 *   - WebGL2 4x MSAA HalfFloat HDR EffectComposer (UnrealBloomPass + CinemaGradeShader)
 *   - Live VFX Preset Switching (Cinema / Dreamy / Crisp) & 1-Click Composite Cinema Photo Capture (Snap)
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
import { createPostProcessing, VFX_PRESETS } from './scene/PostProcessing.js';
import { WinterChimesAudio } from './scene/AudioChimes.js';

// -----------------------------------------------------------------------------
// URL PARAMS (?t=14&theme=silver&vfx=cinema&capture=1)
// -----------------------------------------------------------------------------
const urlParams = new URLSearchParams(window.location.search);
const initialThemeId = THEMES[urlParams.get('theme')] ? urlParams.get('theme') : DEFAULT_THEME;
const initialVfxId = VFX_PRESETS[urlParams.get('vfx')] ? urlParams.get('vfx') : 'cinema';
const captureMode = urlParams.get('capture') === '1';
const forcedTimeParam = urlParams.get('t');
const hasForcedTime = forcedTimeParam !== null && !Number.isNaN(parseFloat(forcedTimeParam));

if (captureMode) {
  document.body.classList.add('capture-mode');
}

// -----------------------------------------------------------------------------
// RENDERER, SCENE & CINEMATIC 16:9 CAMERA
// -----------------------------------------------------------------------------
const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: false,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: true, // Enables clean 1-click cinema photo Snap exports
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;

// Report WebGL shader compilation failures instead of leaving a silent black canvas.
renderer.debug.checkShaderErrors = true;
renderer.debug.onShaderError = (gl, program, vertexShader, fragmentShader) => {
  const details = [
    gl.getProgramInfoLog(program) || '',
    gl.getShaderInfoLog(vertexShader) || '',
    gl.getShaderInfoLog(fragmentShader) || '',
  ].filter(Boolean).join('\n');
  console.error('[Project Noël] WebGL shader compilation/link error:', details);
  window.dispatchEvent(new CustomEvent('noel:shadererror', {
    detail: details || 'A WebGL shader failed to compile or link.',
  }));
};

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
// BUILD THEME, ENVIRONMENT, 5-LAYER 3D SPRUCE & HDR POST-PROCESSING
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

const treeData = generateSpruceTree();

const treeRoot = new THREE.Group();
treeRoot.name = 'SpruceTreeRoot';
scene.add(treeRoot);

const branchLayers = createBranchLayers(treeData, currentTheme);
const needleLayer = createNeedleLayer(treeData, currentTheme);
const stardustLayer = createStardustLayer(treeData, currentTheme);
const spiralGarland = createSpiralGarland(treeData.config, currentTheme);
const baseRings = createBaseRippleRings(currentTheme);
const ornaments = createTreeOrnaments(treeData, currentTheme);

treeRoot.add(
  branchLayers.branchMesh,
  needleLayer.mesh,
  stardustLayer.points,
  branchLayers.highlightGroup,
  spiralGarland.group,
  ornaments.ornamentsGroup
);

scene.add(
  baseRings.points,
  spiralGarland.cometGroup,
  ornaments.emberPoints,
  ornaments.starGroup
);

// HDR 4x MSAA Post-Processing Pipeline (UnrealBloom + Anamorphic Flare + ACES Film Grade)
const postFX = createPostProcessing(renderer, scene, camera, currentTheme, initialVfxId);

// -----------------------------------------------------------------------------
// DOM ELEMENTS & THEME / VFX CONTROLS
// -----------------------------------------------------------------------------
const btnPlay = document.getElementById('btn-play');
const btnReplay = document.getElementById('btn-replay');
const timeSlider = document.getElementById('time-slider');
const timeLabel = document.getElementById('time-label');
const btnVfx = document.getElementById('btn-vfx');
const btnSnap = document.getElementById('btn-snap');
const btnAudio = document.getElementById('btn-audio');
const swatchButtons = Array.from(document.querySelectorAll('.swatch'));
const greetingLayer = document.getElementById('greeting-layer');
const greetingText = document.getElementById('greeting-text');
const codeTrack = document.getElementById('code-track');

const audioChimes = new WinterChimesAudio();
const vfxOrder = ['cinema', 'ultra', 'raw'];
let vfxIndex = Math.max(0, vfxOrder.indexOf(initialVfxId));

function syncVfxButton() {
  const preset = postFX.getPreset();
  btnVfx.textContent = preset.label;
  btnVfx.classList.toggle('active', preset.id !== 'raw');
}

function cycleVfxPreset() {
  vfxIndex = (vfxIndex + 1) % vfxOrder.length;
  postFX.setPreset(vfxOrder[vfxIndex]);
  syncVfxButton();
}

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
  postFX.setTheme(currentTheme);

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
syncVfxButton();

// -----------------------------------------------------------------------------
// 1-CLICK COMPOSITE CINEMA PHOTO EXPORT (WebGL HDR + Typography Overlay -> PNG)
// -----------------------------------------------------------------------------
function captureCinemaStill() {
  const visualTime = captureMode ? sceneTime : ambientClock;
  postFX.render(visualTime);

  const glCanvas = renderer.domElement;
  const w = glCanvas.width;
  const h = glCanvas.height;
  const scale = w / Math.max(1, window.innerWidth);

  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const ctx = outCanvas.getContext('2d');

  // 1. Copy rendered HDR post-processed WebGL frame
  ctx.drawImage(glCanvas, 0, 0, w, h);

  // 2. Composite subtle left-side poetic code column (if visible on viewport width)
  if (window.innerWidth > 860 && codeTrack) {
    const codeLines = codeTrack.textContent.split('\n');
    const leftX = Math.max(18, Math.min(68, window.innerWidth * 0.03)) * scale;
    const topY = window.innerHeight * 0.095 * scale;
    const bottomY = window.innerHeight * 0.74 * scale;
    const fontPx = Math.max(10, Math.min(14.5, window.innerWidth * 0.0076)) * scale;
    const lineH = fontPx * 1.56;
    const scrollOffset = -animState.codeScrollProgress * 92.0 * scale;

    ctx.save();
    ctx.font = `300 ${fontPx.toFixed(1)}px "JetBrains Mono", monospace`;
    ctx.textBaseline = 'top';

    for (let i = 0; i < codeLines.length; i++) {
      const ly = topY + scrollOffset + i * lineH;
      if (ly < topY - lineH || ly > bottomY) continue;
      const topFade = Math.max(0, Math.min(1, (ly - topY) / ((bottomY - topY) * 0.15)));
      const botFade = Math.max(0, Math.min(1, (bottomY - ly) / ((bottomY - topY) * 0.30)));
      const alpha = topFade * botFade;
      if (alpha <= 0.01) continue;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = currentTheme.codeColor;
      ctx.fillText(codeLines[i], leftX, ly);
    }
    ctx.restore();
  }

  // 3. Composite luminous metallic "Merry Christmas" script greeting
  if (animState.greetingAlpha > 0.01 && greetingText) {
    const gFontPx = Math.max(32, Math.min(86, window.innerWidth * 0.0415)) * scale;
    const bottomPad = Math.max(14, Math.min(46, window.innerHeight * 0.028)) * scale;
    const gOffset = (1.0 - animState.greetingAlpha) * 12.0 * scale;
    const textY = h - bottomPad - gFontPx * 0.25 + gOffset;

    ctx.save();
    ctx.globalAlpha = animState.greetingAlpha;
    ctx.font = `400 ${gFontPx.toFixed(1)}px "Great Vibes", cursive`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';

    const grad = ctx.createLinearGradient(0, textY - gFontPx * 0.85, 0, textY + gFontPx * 0.15);
    grad.addColorStop(0.12, '#ffffff');
    grad.addColorStop(0.62, currentTheme.greetingColor);
    grad.addColorStop(1.0, currentTheme.cssAccent);

    ctx.shadowColor = currentTheme.greetingGlow;
    ctx.shadowBlur = 22 * scale;
    ctx.fillStyle = grad;
    ctx.fillText('Merry Christmas', w * 0.5, textY);

    ctx.shadowBlur = 8 * scale;
    ctx.fillText('Merry Christmas', w * 0.5, textY);
    ctx.restore();
  }

  const a = document.createElement('a');
  a.href = outCanvas.toDataURL('image/png');
  a.download = `merry-christmas-${currentTheme.id}-${postFX.getPreset().id}-${sceneTime.toFixed(1)}s.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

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

btnVfx.addEventListener('click', cycleVfxPreset);
btnSnap.addEventListener('click', captureCinemaStill);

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
  } else if (e.key === 'v' || e.key === 'V') {
    cycleVfxPreset();
  } else if (e.key === 'p' || e.key === 'P') {
    captureCinemaStill();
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
  postFX.setSize(window.innerWidth, window.innerHeight, dpr);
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

  const parallaxAz = captureMode ? 0 : camControl.pointerX * 0.022;
  const parallaxEl = captureMode ? 0 : -camControl.pointerY * 0.14;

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
    ambientClock += dt * 0.35;
  }

  evaluateTimeline(sceneTime, treeData.config, treeData.apexPosition, animState);
  updateCamera(dt);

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

  const gAlpha = animState.greetingAlpha;
  greetingLayer.style.opacity = gAlpha.toFixed(4);
  const gOffset = (1.0 - gAlpha) * 12.0;
  greetingLayer.style.transform = `translate3d(0, ${gOffset.toFixed(2)}px, 0)`;

  const scrollPx = -animState.codeScrollProgress * 92.0;
  codeTrack.style.transform = `translate3d(0, ${scrollPx.toFixed(2)}px, 0)`;

  postFX.render(visualTime);
}

window.addEventListener('beforeunload', () => {
  audioChimes.dispose();
  envScene.dispose();
  branchLayers.dispose();
  needleLayer.dispose();
  stardustLayer.dispose();
  spiralGarland.dispose();
  baseRings.dispose();
  ornaments.dispose();
  postFX.dispose();
  renderer.dispose();
});

syncTimelineUI();
requestAnimationFrame(renderFrame);
