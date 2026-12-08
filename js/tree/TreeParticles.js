/**
 * js/tree/TreeParticles.js
 * Cinema-HDR Layer 3 Stardust & Base Ripple Rings:
 *   - 36,000 branch-anchored HDR stardust particles with crisp 4-point diamond flares,
 *     subtle glacial-cyan / pearl / ice-violet prismatic shimmer, and real depth occlusion
 *   - ~150 soft volumetric internal bough starlight pockets tucked strictly along inner
 *     primary branch nodes (gives the magical inner crystalline luminance of the 4K reference)
 *   - 18,000 luminous HDR particles forming 4 concentric lake ripple rings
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
// LAYER 3A: HDR BRANCH-ANCHORED DIAMOND STARDUST (36,000 Particles)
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

    // Exact poetic shimmer wave: wave = 0.5 + 0.5 * sin(seed + time); shimmer = 0.2 + 0.8 * wave^6
    float speed = 1.25 + seed * 2.15;
    float wave = 0.5 + 0.5 * sin(seed * 6.28318 + uTime * speed);
    float shimmer = 0.24 + 0.76 * pow(wave, 5.0);
    float peakSpark = pow(wave, 8.0) * aMeta.y;

    // Delicate hover motion around host twig / needle cluster
    vec3 pos = position;
    float driftAmp = stratum > 3.5 ? 0.036 : 0.016;
    float phase = uTime * 0.95 + seed * 12.566 + aMeta.w * 5.0;
    pos.x += sin(phase) * driftAmp;
    pos.y += cos(phase * 1.18) * driftAmp * 0.75;
    pos.z += sin(phase * 0.83 + 1.5) * driftAmp;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float atten = 32.0 / max(1.2, -mvPos.z);
    float size = aSize * (0.80 + 0.85 * shimmer + 0.65 * peakSpark) * atten * uPixelRatio * eased;
    gl_PointSize = clamp(size * step(0.01, eased), 0.0, 18.0 * uPixelRatio);

    float stratumWeight = stratum > 3.5 ? 0.62 : (stratum > 2.5 ? 0.94 : 0.85);
    vAlpha = eased * aMeta.y * shimmer * stratumWeight;
    vSparkle = peakSpark;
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

    float softHalo = exp(-r * r * 6.5);
    float crispDot = exp(-r * r * 24.0);
    // Crisp optical 4-point diamond star flare on bright twinkling particles
    float crossRay = (exp(-abs(p.x) * 24.0) * exp(-abs(p.y) * 4.4) +
                      exp(-abs(p.y) * 24.0) * exp(-abs(p.x) * 4.4)) * smoothstep(0.22, 0.92, vSparkle);

    float mask = softHalo * 0.52 + crispDot * 0.65 + crossRay * 0.72;

    // Subtle iridescent crystal prism variation (glacial cyan, pure diamond, faint amethyst glint)
    vec3 prismAccent = mix(vec3(0.76, 0.96, 1.0), vec3(1.0, 0.84, 0.98), step(0.84, vTintMix));
    vec3 col = mix(uTintColor, uCoreColor, 0.38 + 0.62 * crispDot);
    col = mix(col, uSparkleColor * prismAccent, clamp(vSparkle * 0.75 + vTintMix * 0.22, 0.0, 1.0));

    // Calibrated HDR intensity (> 1.0 on bright glints triggers silky UnrealBloom!)
    float hdrGain = 1.08 + 1.85 * vSparkle;
    float finalAlpha = clamp(mask * vAlpha * uIntensity, 0.0, 0.95);
    gl_FragColor = vec4(col * hdrGain, finalAlpha);
  }
`;

// -----------------------------------------------------------------------------
// LAYER 3B: INTERNAL BOUGH STARLIGHT POCKETS (Soft Inner Crystal Luminance)
// -----------------------------------------------------------------------------
const POCKET_VERTEX = /* glsl */ `
  attribute float aSize;
  attribute vec2 aGrowthRange;
  attribute float aSeed;

  uniform float uTime;
  uniform float uGrowth;
  uniform float uPixelRatio;

  varying float vAlpha;
  varying float vSeed;

  void main() {
    float span = max(0.0001, aGrowthRange.y - aGrowthRange.x);
    float rawGrow = clamp((uGrowth - aGrowthRange.x) / span, 0.0, 1.0);
    float eased = 1.0 - pow(1.0 - rawGrow, 3.0);

    float pulse = 0.72 + 0.28 * sin(uTime * 1.15 + aSeed * 6.28318);
    vAlpha = eased * pulse;
    vSeed = aSeed;

    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float size = aSize * (28.0 / max(2.0, -mvPos.z)) * uPixelRatio * eased;
    gl_PointSize = clamp(size * step(0.01, eased), 0.0, 44.0 * uPixelRatio);
  }
`;

const POCKET_FRAGMENT = /* glsl */ `
  uniform vec3 uCoreColor;
  uniform vec3 uTintColor;

  varying float vAlpha;
  varying float vSeed;

  void main() {
    if (vAlpha <= 0.005) discard;
    float d = length(gl_PointCoord - 0.5) * 2.0;
    if (d > 1.0) discard;

    // Ultra-soft Gaussian light pocket fading smoothly to 0 well before quad edge
    float falloff = exp(-d * d * 4.8) * (1.0 - smoothstep(0.65, 1.0, d));
    vec3 col = mix(uTintColor, uCoreColor, 0.55 + 0.25 * vSeed) * 1.25;
    gl_FragColor = vec4(col, falloff * vAlpha * 0.16);
  }
`;

export function createStardustLayer(treeData, theme) {
  const group = new THREE.Group();
  group.name = 'Layer3_StardustParticles';

  // 3A. Branch-Anchored HDR Stardust Points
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
    uIntensity: { value: 0.86 },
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

  const stardustPoints = new THREE.Points(geometry, material);
  stardustPoints.name = 'Layer3A_BranchStardust';
  stardustPoints.frustumCulled = false;

  // 3B. Soft Internal Starlight Bough Pockets (anchored strictly on inner primary boughs)
  const pocketPositions = [];
  const pocketSizes = [];
  const pocketGrowth = [];
  const pocketSeeds = [];

  for (let i = 0; i < treeData.branches.length; i++) {
    const br = treeData.branches[i];
    if (br.level !== 1) continue;
    // Place 2 soft internal starlight pools at u ~ 0.28 and u ~ 0.58 along each primary bough
    const samples = br.isApical ? [0.45] : [0.26, 0.56];
    for (let s = 0; s < samples.length; s++) {
      const idx = Math.min(br.points.length - 1, Math.round(samples[s] * (br.points.length - 1)));
      const p = br.points[idx];
      pocketPositions.push(p.x, p.y + 0.06, p.z);
      pocketSizes.push(br.isApical ? 2.4 : (3.6 - br.heightNorm * 1.4));
      pocketGrowth.push(br.growthStart, br.growthEnd);
      pocketSeeds.push((br.seed + s * 0.37) % 1.0);
    }
  }

  const pocketGeo = new THREE.BufferGeometry();
  pocketGeo.setAttribute('position', new THREE.Float32BufferAttribute(pocketPositions, 3));
  pocketGeo.setAttribute('aSize', new THREE.Float32BufferAttribute(pocketSizes, 1));
  pocketGeo.setAttribute('aGrowthRange', new THREE.Float32BufferAttribute(pocketGrowth, 2));
  pocketGeo.setAttribute('aSeed', new THREE.Float32BufferAttribute(pocketSeeds, 1));
  pocketGeo.computeBoundingSphere();

  const pocketUniforms = {
    uTime: { value: 0 },
    uGrowth: { value: 1.0 },
    uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    uCoreColor: { value: new THREE.Color(theme.stardustCore) },
    uTintColor: { value: new THREE.Color(theme.stardustTint) },
  };

  const pocketMat = new THREE.ShaderMaterial({
    uniforms: pocketUniforms,
    vertexShader: POCKET_VERTEX,
    fragmentShader: POCKET_FRAGMENT,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
  });

  const pocketPoints = new THREE.Points(pocketGeo, pocketMat);
  pocketPoints.name = 'Layer3B_InnerStarlightPockets';
  pocketPoints.frustumCulled = false;

  group.add(pocketPoints, stardustPoints);

  function update(time, growthProgress, dpr = Math.min(window.devicePixelRatio || 1, 2)) {
    uniforms.uTime.value = time;
    uniforms.uGrowth.value = growthProgress;
    uniforms.uPixelRatio.value = dpr;

    pocketUniforms.uTime.value = time;
    pocketUniforms.uGrowth.value = growthProgress;
    pocketUniforms.uPixelRatio.value = dpr;
  }

  function setTheme(nextTheme) {
    uniforms.uCoreColor.value.setHex(nextTheme.stardustCore);
    uniforms.uTintColor.value.setHex(nextTheme.stardustTint);
    uniforms.uSparkleColor.value.setHex(nextTheme.stardustSparkle);
    pocketUniforms.uCoreColor.value.setHex(nextTheme.stardustCore);
    pocketUniforms.uTintColor.value.setHex(nextTheme.stardustTint);
  }

  function setIntensity(val) {
    uniforms.uIntensity.value = val;
  }

  function dispose() {
    geometry.dispose();
    material.dispose();
    pocketGeo.dispose();
    pocketMat.dispose();
  }

  return {
    points: group,
    update,
    setTheme,
    setIntensity,
    dispose,
    particleCount: sd.count,
  };
}

// -----------------------------------------------------------------------------
// LUMINOUS HDR BASE CONCENTRIC STARDUST RIPPLE RINGS (Lake Surface)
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

    // Gentle orbital drift + original ripple equation: 1 + 0.02 * sin(3 * angle - time)
    float orbitAngle = angle + uTime * (0.048 - ringNorm * 0.014);
    float ripple = 1.0 + 0.025 * sin(3.0 * orbitAngle - uTime * 0.72 + ringNorm * 2.2);

    float innerVis = smoothstep(0.0, 1.0, uInnerProgress);
    float outerBandStart = max(0.0, (ringNorm - 0.12) * 0.78);
    float outerVis = smoothstep(outerBandStart, outerBandStart + 0.28, uOuterProgress);
    float vis = ringNorm < 0.16 ? max(innerVis, outerVis) : outerVis;

    float expandScale = mix(0.84, 1.0, vis);
    float r = baseR * ripple * expandScale;

    vec3 pos = vec3(
      cos(orbitAngle) * r,
      position.y + 0.028 * sin(orbitAngle * 4.0 + uTime * 0.9 + seed * 6.28),
      sin(orbitAngle) * r
    );

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    // Travelling azimuthal starlight wave crest sweeping around the lake rings
    float sweepWave = 0.65 + 0.35 * sin(orbitAngle * 2.0 - uTime * 1.15 + ringNorm * 3.14);
    float wave = 0.5 + 0.5 * sin(seed * 6.28318 + uTime * (1.35 + seed * 1.8));
    float spark = 0.26 + 0.74 * pow(wave, 5.0);
    vSpark = pow(wave, 7.0);
    vRingNorm = ringNorm;
    vAlpha = vis * spark * sweepWave * (0.96 - 0.22 * ringNorm);

    float size = aSize * (0.85 + 0.65 * spark) * (30.0 / max(1.5, -mvPos.z)) * uPixelRatio * vis;
    gl_PointSize = clamp(size * step(0.01, vis), 0.0, 13.0 * uPixelRatio);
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

    float glow = exp(-d * d * 7.2);
    float crisp = exp(-d * d * 20.0);
    vec3 col = mix(uRingInner, uRingOuter, clamp(vRingNorm * 0.78, 0.0, 1.0));
    col = mix(col, vec3(1.0), vSpark * 0.55 + crisp * 0.35);

    // HDR luminous sparkle so the base rings gleam vividly across the frozen lake!
    float hdrGain = 1.18 + 1.25 * vSpark;
    gl_FragColor = vec4(col * hdrGain, clamp((glow * 0.72 + crisp * 0.45) * vAlpha * 0.88, 0.0, 0.95));
  }
`;

export function createBaseRippleRings(theme, options = {}) {
  const count = options.count || 18000;
  const rng = createRng(options.seed || 20251299);

  // 4 sweeping luminous concentric stardust ripple rings matching 4K reference frames
  const ringRadii = [3.85, 4.95, 6.20, 7.65];
  const ringSpread = [0.22, 0.20, 0.24, 0.28];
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
    const gauss = (rng() + rng() + rng() - 1.5) * 0.62;
    const radius = ringRadii[rIdx] + gauss * ringSpread[rIdx];
    const ringNorm = rIdx / (ringRadii.length - 1);

    positions[i * 3] = Math.cos(angle) * radius;
    positions[i * 3 + 1] = 0.05 + rng() * 0.08;
    positions[i * 3 + 2] = Math.sin(angle) * radius;

    ringData[i * 4] = angle;
    ringData[i * 4 + 1] = radius;
    ringData[i * 4 + 2] = ringNorm;
    ringData[i * 4 + 3] = rng();

    sizes[i] = rng() < 0.12 ? 2.2 + rng() * 1.5 : 0.95 + rng() * 1.25;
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
