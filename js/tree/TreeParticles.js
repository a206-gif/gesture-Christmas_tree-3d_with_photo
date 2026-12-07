/**
 * js/tree/TreeParticles.js
 * Builds:
 *   - Layer 3: Branch-Anchored GPU Stardust Particle System (36,000 particles strictly
 *              distributed along primary/secondary/twig/needle/inner-gap anchors with
 *              real Z-buffer occlusion via depthTest: true, depthWrite: false).
 *   - Base Concentric Stardust Ripple Rings (14,000 sparkling lake-surface particles
 *              following ripple(angle, time) = 1 + 0.02 * sin(3 * angle - time)).
 */

import * as THREE from 'three';

const TWO_PI = Math.PI * 2;

function createRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// -----------------------------------------------------------------------------
// LAYER 3: BRANCH-ANCHORED GPU STARDUST
// -----------------------------------------------------------------------------
const STARDUST_VERTEX = /* glsl */ `
  attribute float aSize;
  attribute vec2 aGrowthRange;
  attribute vec4 aMeta; // x = stratum (0..4), y = brightness, z = seed, w = heightNorm

  uniform float uTime;
  uniform float uGrowth;
  uniform float uPixelRatio;

  varying float vAlpha;
  varying float vSparkle;
  varying float vStratum;
  varying float vTintMix;

  void main() {
    float span = max(0.0001, aGrowthRange.y - aGrowthRange.x);
    float rawGrow = clamp((uGrowth - aGrowthRange.x) / span, 0.0, 1.0);
    float eased = 1.0 - pow(1.0 - rawGrow, 3.0);

    float seed = aMeta.z;
    float stratum = aMeta.x;

    // Exact poetic shimmer wave from original visual formula:
    // wave = 0.5 + 0.5 * sin(seed + time); shimmer = 0.2 + 0.8 * wave^6
    float speed = 1.15 + seed * 1.85;
    float wave = 0.5 + 0.5 * sin(seed * 6.28318 + uTime * speed);
    float shimmer = 0.26 + 0.74 * pow(wave, 5.0);

    // Subtle living hover drift around host branch/needle
    vec3 pos = position;
    float driftAmp = stratum > 3.5 ? 0.032 : 0.015;
    float phase = uTime * 0.95 + seed * 12.566 + aMeta.w * 5.0;
    pos.x += sin(phase) * driftAmp;
    pos.y += cos(phase * 1.18) * driftAmp * 0.75;
    pos.z += sin(phase * 0.83 + 1.5) * driftAmp;

    // Gentle expansion from inner branch point as it awakens
    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float atten = 28.0 / max(1.2, -mvPos.z);
    float size = aSize * (0.72 + 0.52 * shimmer) * atten * uPixelRatio * eased;
    gl_PointSize = clamp(size * step(0.01, eased), 0.0, 13.0 * uPixelRatio);

    float stratumWeight = stratum > 3.5 ? 0.52 : (stratum > 2.5 ? 0.86 : 0.78);
    vAlpha = eased * aMeta.y * shimmer * stratumWeight;
    vSparkle = pow(wave, 7.0) * aMeta.y;
    vStratum = stratum;
    vTintMix = fract(seed * 17.31);
  }
`;

const STARDUST_FRAGMENT = /* glsl */ `
  uniform vec3 uCoreColor;
  uniform vec3 uTintColor;
  uniform vec3 uSparkleColor;
  uniform float uIntensity;

  varying float vAlpha;
  varying float vSparkle;
  varying float vStratum;
  varying float vTintMix;

  void main() {
    if (vAlpha <= 0.006) discard;

    vec2 p = gl_PointCoord - 0.5;
    float r = length(p) * 2.0;
    if (r > 1.0) discard;

    // Restrained Gaussian diamond bloom so needles remain crisp underneath
    float softCore = exp(-r * r * 7.2);
    float crispDot = exp(-r * r * 22.0);
    float crossRay = (exp(-abs(p.x) * 20.0) * exp(-abs(p.y) * 5.2) +
                      exp(-abs(p.y) * 20.0) * exp(-abs(p.x) * 5.2)) * smoothstep(0.35, 0.95, vSparkle);

    float mask = softCore * 0.58 + crispDot * 0.52 + crossRay * 0.45;
    vec3 col = mix(uTintColor, uCoreColor, 0.42 + 0.58 * crispDot);
    col = mix(col, uSparkleColor, clamp(vSparkle * 0.6 + vTintMix * 0.18, 0.0, 1.0));

    float finalAlpha = clamp(mask * vAlpha * uIntensity, 0.0, 0.82);
    gl_FragColor = vec4(col, finalAlpha);
  }
`;

export function createStardustLayer(treeData, theme) {
  const sd = treeData.stardust;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(sd.positions, 3));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sd.sizes, 1));
  geometry.setAttribute('aGrowthRange', new THREE.BufferAttribute(sd.growthRanges, 2));
  geometry.setAttribute('aMeta', new THREE.BufferAttribute(sd.meta, 4));
  geometry.computeBoundingSphere();

  const uniforms = {
    uTime: { value: 0 },
    uGrowth: { value: 1.0 },
    uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    uCoreColor: { value: new THREE.Color(theme.stardustCore) },
    uTintColor: { value: new THREE.Color(theme.stardustTint) },
    uSparkleColor: { value: new THREE.Color(theme.stardustSparkle) },
    uIntensity: { value: 0.68 },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: STARDUST_VERTEX,
    fragmentShader: STARDUST_FRAGMENT,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
  });

  const points = new THREE.Points(geometry, material);
  points.name = 'Layer3_StardustParticles';
  points.frustumCulled = false;

  function update(time, growthProgress, dpr = Math.min(window.devicePixelRatio || 1, 2)) {
    uniforms.uTime.value = time;
    uniforms.uGrowth.value = growthProgress;
    uniforms.uPixelRatio.value = dpr;
  }

  function setTheme(nextTheme) {
    uniforms.uCoreColor.value.setHex(nextTheme.stardustCore);
    uniforms.uTintColor.value.setHex(nextTheme.stardustTint);
    uniforms.uSparkleColor.value.setHex(nextTheme.stardustSparkle);
  }

  function setIntensity(val) {
    uniforms.uIntensity.value = val;
  }

  function dispose() {
    geometry.dispose();
    material.dispose();
  }

  return {
    points,
    update,
    setTheme,
    setIntensity,
    dispose,
    particleCount: sd.count,
  };
}

// -----------------------------------------------------------------------------
// BASE CONCENTRIC STARDUST RIPPLE RINGS (Lake Surface)
// -----------------------------------------------------------------------------
const RING_VERTEX = /* glsl */ `
  attribute vec4 aRingData; // x = angle, y = baseRadius, z = ringNorm (0..1), w = seed
  attribute float aSize;

  uniform float uTime;
  uniform float uInnerProgress;
  uniform float uOuterProgress;
  uniform float uPixelRatio;

  varying float vAlpha;
  varying float vRingNorm;
  varying float vSpark;

  void main() {
    float angle = aRingData.x;
    float baseR = aRingData.y;
    float ringNorm = aRingData.z;
    float seed = aRingData.w;

    // Gentle orbital drift + original poetic ripple equation:
    // ripple(angle, time) = 1 + 0.02 * sin(3 * angle - time)
    float orbitAngle = angle + uTime * (0.045 - ringNorm * 0.015);
    float ripple = 1.0 + 0.024 * sin(3.0 * orbitAngle - uTime * 0.72 + ringNorm * 2.2);

    // Reveal timing: innermost ring wakes early (t=0.9s..2.5s), outer rings expand during 4.2s..10s
    float innerVis = smoothstep(0.0, 1.0, uInnerProgress);
    float outerBandStart = max(0.0, (ringNorm - 0.12) * 0.78);
    float outerVis = smoothstep(outerBandStart, outerBandStart + 0.28, uOuterProgress);
    float vis = ringNorm < 0.16 ? max(innerVis, outerVis) : outerVis;

    // Radial expansion ease as outer rings bloom outward
    float expandScale = mix(0.84, 1.0, vis);
    float r = baseR * ripple * expandScale;

    vec3 pos = vec3(
      cos(orbitAngle) * r,
      position.y + 0.025 * sin(orbitAngle * 4.0 + uTime * 0.9 + seed * 6.28),
      sin(orbitAngle) * r
    );

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float wave = 0.5 + 0.5 * sin(seed * 6.28318 + uTime * (1.2 + seed * 1.6));
    float spark = 0.28 + 0.72 * pow(wave, 5.0);
    vSpark = spark;
    vRingNorm = ringNorm;
    vAlpha = vis * spark * (0.85 - 0.28 * ringNorm);

    float size = aSize * (0.75 + 0.45 * spark) * (26.0 / max(1.5, -mvPos.z)) * uPixelRatio * vis;
    gl_PointSize = clamp(size * step(0.01, vis), 0.0, 10.0 * uPixelRatio);
  }
`;

const RING_FRAGMENT = /* glsl */ `
  uniform vec3 uRingInner;
  uniform vec3 uRingOuter;

  varying float vAlpha;
  varying float vRingNorm;
  varying float vSpark;

  void main() {
    if (vAlpha <= 0.008) discard;
    vec2 p = gl_PointCoord - 0.5;
    float d = length(p) * 2.0;
    if (d > 1.0) discard;

    float glow = exp(-d * d * 7.8);
    vec3 col = mix(uRingInner, uRingOuter, clamp(vRingNorm * 0.85, 0.0, 1.0));
    col = mix(col, vec3(1.0), vSpark * 0.35 * glow);
    gl_FragColor = vec4(col, clamp(glow * vAlpha * 0.74, 0.0, 0.85));
  }
`;

export function createBaseRippleRings(theme, options = {}) {
  const count = options.count || 14000;
  const rng = createRng(options.seed || 20251299);

  // 4 distinct delicate concentric stardust ripple rings matching 4K reference frames
  const ringRadii = [3.95, 4.95, 6.05, 7.35];
  const ringSpread = [0.24, 0.22, 0.26, 0.32];
  const ringWeights = [0.34, 0.26, 0.22, 0.18];

  const positions = new Float32Array(count * 3);
  const ringData = new Float32Array(count * 4);
  const sizes = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const roll = rng();
    let rIdx = 0;
    let acc = ringWeights[0];
    while (rIdx < ringRadii.length - 1 && roll > acc) {
      rIdx++;
      acc += ringWeights[rIdx];
    }

    const angle = rng() * TWO_PI;
    // Slight Gaussian radial scatter around each luminous stardust ring
    const gauss = (rng() + rng() + rng() - 1.5) * 0.66;
    const radius = ringRadii[rIdx] + gauss * ringSpread[rIdx];
    const ringNorm = rIdx / (ringRadii.length - 1);

    positions[i * 3] = Math.cos(angle) * radius;
    positions[i * 3 + 1] = 0.04 + rng() * 0.08;
    positions[i * 3 + 2] = Math.sin(angle) * radius;

    ringData[i * 4] = angle;
    ringData[i * 4 + 1] = radius;
    ringData[i * 4 + 2] = ringNorm;
    ringData[i * 4 + 3] = rng();

    sizes[i] = rng() < 0.1 ? 2.1 + rng() * 1.4 : 0.85 + rng() * 1.15;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aRingData', new THREE.BufferAttribute(ringData, 4));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geometry.computeBoundingSphere();

  const uniforms = {
    uTime: { value: 0 },
    uInnerProgress: { value: 1.0 },
    uOuterProgress: { value: 1.0 },
    uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    uRingInner: { value: new THREE.Color(theme.ringInner) },
    uRingOuter: { value: new THREE.Color(theme.ringOuter) },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: RING_VERTEX,
    fragmentShader: RING_FRAGMENT,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
  });

  const points = new THREE.Points(geometry, material);
  points.name = 'BaseRippleRings';
  points.frustumCulled = false;

  function update(time, innerProgress, outerProgress, dpr = Math.min(window.devicePixelRatio || 1, 2)) {
    uniforms.uTime.value = time;
    uniforms.uInnerProgress.value = innerProgress;
    uniforms.uOuterProgress.value = outerProgress;
    uniforms.uPixelRatio.value = dpr;
  }

  function setTheme(nextTheme) {
    uniforms.uRingInner.value.setHex(nextTheme.ringInner);
    uniforms.uRingOuter.value.setHex(nextTheme.ringOuter);
  }

  function dispose() {
    geometry.dispose();
    material.dispose();
  }

  return {
    points,
    update,
    setTheme,
    dispose,
    particleCount: count,
  };
}
