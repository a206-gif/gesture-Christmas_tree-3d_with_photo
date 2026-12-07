/**
 * js/tree/TreeAnimation.js
 * Pure deterministic 20-second timeline choreographer matching the original 4K video narrative:
 *   0.0 - 2.0s  : Faceted star lifts above frozen lake, ignites inner base ring, swoops far left
 *   2.0 - 2.45s : Star arcs smoothly into tree base, igniting bottom skirt
 *   2.45 - 7.2s : Star climbs 7.65 helical spiral turns; trunk -> primary -> secondary -> twigs
 *                 -> needles -> stardust progressively unfurl tier-by-tier behind the star
 *   7.2 - 8.3s  : Star settles upright on apex & blooms 8-ray starburst; spire completes growth
 *   8.0 - 10.5s : Golden bells, crystal snowflakes, glossy baubles, outer ripple rings & greeting reveal
 *   10.0 - 20.0s: Full crystalline spruce slowly rotates; stardust sparkles; aurora & snow drift
 */

import * as THREE from 'three';
import { getCometPoint, getSpiralPoint } from './SpiralGarland.js';

export const TOTAL_DURATION = 20.0;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / Math.max(1e-5, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function easeOutCubic(t) {
  const c = clamp(t, 0, 1);
  return 1 - Math.pow(1 - c, 3);
}

function easeInOutQuad(t) {
  const c = clamp(t, 0, 1);
  return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
}

/**
 * Evaluates all synchronized animation parameters purely from elapsed timeline time t in [0, 20].
 */
export function evaluateTimeline(t, treeConfig, apexPosition, outState = null) {
  const time = clamp(t, 0, TOTAL_DURATION);

  const state = outState || {
    sceneTime: 0,
    treeGrowth: 0,
    spiralProgress: 0,
    innerRingProgress: 0,
    outerRingProgress: 0,
    greetingAlpha: 0,
    treeRotationY: 0,
    starMode: 'comet',
    starInTreeFrame: false,
    starWorldPos: new THREE.Vector3(),
    starScale: 1,
    starBurstIntensity: 0,
    cometState: { head: 0, tail: 0, fadeOut: 0 },
    codeScrollProgress: 0,
  };

  state.sceneTime = time;

  // 1. Opening Comet Flight (0.0s -> 2.45s)
  const cometRaw = clamp(time / 2.45, 0, 1);
  // Subtle lingering hover at 0.0-0.6s, smooth lift at 1.0s, brisk swoop left at 2.0s into base at 2.45s
  const cometU = easeInOutQuad(cometRaw);
  const cometTailSpan = 0.42;
  const cometHead = cometU;
  const cometTail = Math.max(0, cometHead - cometTailSpan);
  // Trail stays visible during opening swoop and dissolves gracefully as spiral climbs
  const cometFade =
    time < 0.25
      ? smoothstep(0.05, 0.25, time)
      : 1.0 - smoothstep(2.45, 3.65, time);

  state.cometState.head = cometHead;
  state.cometState.tail = cometTail;
  state.cometState.fadeOut = cometFade;

  // 2. Helical Spiral Ascent (2.45s -> 7.20s)
  const spiralRaw = clamp((time - 2.45) / (7.20 - 2.45), 0, 1);
  // Slight acceleration profile so lower wider turns feel sweeping and upper spire snaps cleanly
  const spiralProgress = Math.pow(spiralRaw, 0.96);
  state.spiralProgress = spiralProgress;

  // 3. Progressive 3D Tree Branch / Needle / Stardust Growth (2.15s -> 8.35s)
  // Smoothly trails slightly behind the ascending spiral star so tiers bloom organically
  const growthRaw = clamp((time - 2.15) / (8.35 - 2.15), 0, 1);
  state.treeGrowth = easeOutCubic(growthRaw) * 0.25 + growthRaw * 0.75;

  // 4. Base Concentric Ripple Rings
  // Initial inner lake ring sparkles at t=0.85s..2.2s (matching 01s reference frame)
  state.innerRingProgress = smoothstep(0.80, 2.05, time);
  // Outer 3 concentric rings ripple outward from t=3.8s..9.6s
  state.outerRingProgress = smoothstep(3.80, 9.60, time);

  // 5. Slow Majestic 3D Tree Rotation (begins gently after apex arrival, matching 10s/14s/18s frames)
  const rotRamp = smoothstep(6.8, 9.5, time);
  state.treeRotationY = rotRamp * Math.max(0, time - 6.8) * 0.092;

  // 6. Hero Star Position, Scale & 8-Ray Starburst Diffraction
  const apexDockedPos = new THREE.Vector3(apexPosition.x, apexPosition.y + 0.44, apexPosition.z);

  if (time < 2.45) {
    state.starMode = 'comet';
    state.starInTreeFrame = false;
    getCometPoint(cometU, treeConfig, state.starWorldPos);
    state.starScale = 1.02 - 0.14 * smoothstep(1.8, 2.45, time);
    state.starBurstIntensity = 0.34 + 0.12 * Math.sin(time * 2.4);
  } else if (time < 7.20) {
    state.starMode = 'spiral';
    state.starInTreeFrame = true;
    getSpiralPoint(spiralProgress, treeConfig, state.starWorldPos);
    state.starScale = 0.84 - 0.14 * spiralProgress + 0.18 * smoothstep(0.88, 1.0, spiralProgress);
    state.starBurstIntensity = 0.36 + 0.18 * spiralProgress;
  } else {
    state.starMode = 'apex';
    state.starInTreeFrame = false;
    // Smooth 0.4s spring settle from spiral apex to exact tree-topper perch
    const settle = easeOutCubic(clamp((time - 7.20) / 0.42, 0, 1));
    const spiralEnd = getSpiralPoint(1.0, treeConfig, new THREE.Vector3());
    spiralEnd.applyAxisAngle(new THREE.Vector3(0, 1, 0), state.treeRotationY);
    state.starWorldPos.lerpVectors(spiralEnd, apexDockedPos, settle);

    const arrivalPulse = Math.exp(-Math.pow((time - 7.55) / 0.55, 2)) * 0.38;
    state.starScale = 0.98 + 0.06 * settle + arrivalPulse * 0.22;
    state.starBurstIntensity = 0.52 + 0.48 * settle + arrivalPulse;
  }

  // 7. "Merry Christmas" Script Greeting Reveal (absent at 8s, visible at 9s, full at 10s)
  state.greetingAlpha = smoothstep(8.25, 9.85, time);

  // 8. Left-Side Poetic Code Scroll Progression
  state.codeScrollProgress = time / TOTAL_DURATION;

  return state;
}
