/**
 * js/scene/EnvironmentScene.js
 * Preserves and elevates the exact original 4K Polar Night environment:
 *   - Deep midnight arctic blue gradient night sky
 *   - Multi-curtain volumetric GLSL Polar Aurora Borealis (emerald-teal + violet-magenta)
 *   - Crisp twinkling starfield
 *   - Faceted low-poly distant snow mountains along left & right horizon
 *   - Glossy frozen lake plane with real-time mirrored aurora & tree-base reflections
 *   - Gently drifting 3D ambient winter snowflakes
 */

import * as THREE from 'three';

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
// 1. POLAR NIGHT SKY + MULTI-CURTAIN VOLUMETRIC AURORA BACKDROP
// -----------------------------------------------------------------------------
const SKY_AURORA_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_AURORA_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform vec3 uSkyTop;
  uniform vec3 uSkyMid;
  uniform vec3 uSkyHorizon;
  uniform vec3 uAuroraPrimary;
  uniform vec3 uAuroraSecondary;
  uniform vec3 uAuroraAccent;

  varying vec2 vUv;

  // Compact smooth value noise for natural billowing aurora folds
  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float amp = 0.52;
    for (int i = 0; i < 4; i++) {
      v += amp * noise(p);
      p = p * 2.04 + vec2(17.1, 31.7);
      amp *= 0.5;
    }
    return v;
  }

  vec3 computeAuroraRibbon(vec2 uv, float centerY, float waveAmp, float freq, float phase, float xMin, float xMax) {
    float xMask = smoothstep(xMin, xMin + 0.18, uv.x) * (1.0 - smoothstep(xMax - 0.14, xMax, uv.x));
    if (xMask <= 0.001) return vec3(0.0);

    float t = uTime * 0.16;
    float fold = sin(uv.x * freq + t + phase) * waveAmp
               + sin(uv.x * freq * 1.9 - t * 1.3 + phase * 1.7) * (waveAmp * 0.45)
               + (fbm(vec2(uv.x * 3.8 + t * 0.45, phase)) - 0.5) * waveAmp * 1.1;

    float baseEdge = centerY + fold;
    float dy = uv.y - baseEdge;

    // Sharp glowing lower curtain border fading softly upward into magnetic rays
    float belowCut = smoothstep(-0.045, 0.015, dy);
    float upwardFade = exp(-max(0.0, dy) * 5.2);
    float curtain = belowCut * upwardFade;

    // Vertical magnetic field striations shimmering gently
    float rayNoise = fbm(vec2(uv.x * 26.0 + fold * 4.0 + t * 0.65, uv.y * 2.2 - t * 0.3));
    float rays = 0.52 + 0.68 * smoothstep(0.28, 0.82, rayNoise);

    // Spectral gradient: emerald-teal at lower edge -> cyan-accent -> violet-magenta aloft
    float heightMix = clamp(dy * 4.5, 0.0, 1.0);
    vec3 lowerCol = mix(uAuroraPrimary, uAuroraAccent, 0.28 * sin(uv.x * 9.0 + t) + 0.28);
    vec3 col = mix(lowerCol, uAuroraSecondary, smoothstep(0.18, 0.85, heightMix));

    return col * curtain * rays * xMask;
  }

  void main() {
    // Sky vertical gradient (horizon at vUv.y ~ 0.0, zenith at vUv.y = 1.0)
    float h = clamp(vUv.y, 0.0, 1.0);
    vec3 sky = mix(uSkyHorizon, uSkyMid, smoothstep(0.0, 0.36, h));
    sky = mix(sky, uSkyTop, smoothstep(0.26, 0.92, h));

    // Subtle cool central polar glow behind the tree
    float centerSoft = exp(-pow((vUv.x - 0.5) * 2.4, 2.0)) * exp(-h * 2.6) * 0.14;
    sky += uSkyHorizon * centerSoft;

    // Left sweeping ribbon + grand upper-right twin curtains matching original 4K framing
    vec3 aurLeft  = computeAuroraRibbon(vUv, 0.66, 0.075, 6.2, 0.6, -0.05, 0.46) * 0.58;
    vec3 aurRight1 = computeAuroraRibbon(vUv, 0.54, 0.088, 7.6, 2.1, 0.52, 1.10) * 0.92;
    vec3 aurRight2 = computeAuroraRibbon(vUv, 0.72, 0.070, 5.4, 4.3, 0.56, 1.12) * 0.84;

    vec3 aurora = aurLeft + aurRight1 + aurRight2;
    // Soft horizon suppression so aurora floats cleanly in upper sky
    aurora *= smoothstep(0.18, 0.46, h);

    vec3 finalCol = sky + aurora;
    gl_FragColor = vec4(finalCol, 1.0);
  }
`;

// -----------------------------------------------------------------------------
// 2. FROZEN ARCTIC LAKE WITH REAL-TIME ANIMATED AURORA & TREE REFLECTIONS
// -----------------------------------------------------------------------------
const LAKE_VERTEX = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const LAKE_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uTreeGlow;
  uniform vec3 uLakeBase;
  uniform vec3 uSkyHorizon;
  uniform vec3 uAuroraPrimary;
  uniform vec3 uAuroraSecondary;
  uniform vec3 uAuroraAccent;
  uniform vec3 uRingInner;

  varying vec3 vWorldPos;
  varying vec2 vUv;

  float hash21(vec2 p) {
    p = fract(p * vec2(234.34, 435.345));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  void main() {
    float x = vWorldPos.x;
    float z = vWorldPos.z;
    float t = uTime * 0.16;

    // Subtle frosted ice surface ripples & wind-swept grain
    float iceGrain = noise(vec2(x * 0.45, z * 1.15 + t * 0.35)) * 0.5
                   + noise(vec2(x * 1.3 - t * 0.2, z * 2.8)) * 0.5;
    float distFromCenter = length(vec2(x, z));

    // Base frozen dark lake transitioning gently into misty horizon
    float horizonFactor = smoothstep(-2.0, -24.0, z);
    vec3 col = mix(uLakeBase, uSkyHorizon * 0.72, horizonFactor * 0.82);

    // Inverted soft blurred aurora reflections on right & left lake stretches
    float rippleX = x + (iceGrain - 0.5) * 1.4;
    float rightGreen = exp(-pow((rippleX - 8.2) / 5.2, 2.0)) * exp(-pow((z - 1.5) / 5.8, 2.0));
    float rightViolet = exp(-pow((rippleX - 10.6) / 6.0, 2.0)) * exp(-pow((z - 6.8) / 5.2, 2.0));
    float leftGreen = exp(-pow((rippleX + 9.2) / 5.6, 2.0)) * exp(-pow((z - 2.0) / 6.2, 2.0));
    float leftViolet = exp(-pow((rippleX + 10.8) / 6.4, 2.0)) * exp(-pow((z - 7.4) / 5.5, 2.0));

    float waveMod = 0.75 + 0.25 * sin(rippleX * 0.45 + z * 0.35 + t * 2.2);
    float iceRough = 0.68 + 0.42 * iceGrain;

    vec3 refl = (uAuroraPrimary * (rightGreen * 0.42 + leftGreen * 0.22)
               + uAuroraSecondary * (rightViolet * 0.44 + leftViolet * 0.26)
               + uAuroraAccent * (rightGreen * 0.16)) * waveMod * iceRough;

    // Soft luminous silver-ice reflection pool directly beneath the spruce tree
    float treePool = exp(-distFromCenter * distFromCenter / 20.5) * uTreeGlow * (0.24 + 0.10 * iceGrain);
    float tightCore = exp(-distFromCenter * distFromCenter / 6.5) * uTreeGlow * 0.18;

    col += refl * (1.0 - horizonFactor * 0.65);
    col += uRingInner * (treePool + tightCore);

    // Subtle crisp frozen shoreline sheen
    float shoreLine = exp(-pow((z + 18.5) / 1.4, 2.0)) * 0.18;
    col += uSkyHorizon * shoreLine;

    gl_FragColor = vec4(col, 1.0);
  }
`;

// -----------------------------------------------------------------------------
// 3. CRISP NIGHT STARFIELD & DRIFTING 3D WINTER SNOWFLAKES
// -----------------------------------------------------------------------------
const NIGHT_STAR_VERTEX = /* glsl */ `
  attribute float aSize;
  attribute float aSeed;

  uniform float uTime;
  uniform float uPixelRatio;

  varying float vAlpha;
  varying float vSeed;

  void main() {
    float wave = 0.5 + 0.5 * sin(aSeed * 6.28318 + uTime * (0.8 + aSeed * 1.9));
    vAlpha = 0.32 + 0.68 * pow(wave, 3.0);
    vSeed = aSeed;

    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPos;
    gl_PointSize = clamp(aSize * (0.8 + 0.35 * wave) * uPixelRatio, 1.0, 8.0 * uPixelRatio);
  }
`;

const NIGHT_STAR_FRAGMENT = /* glsl */ `
  varying float vAlpha;
  varying float vSeed;

  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float d = length(p) * 2.0;
    if (d > 1.0) discard;

    float core = exp(-d * d * 10.0);
    float crossRay = step(0.88, vSeed) * (exp(-abs(p.x) * 20.0) * exp(-abs(p.y) * 4.5) +
                                          exp(-abs(p.y) * 20.0) * exp(-abs(p.x) * 4.5)) * 0.45;
    vec3 col = mix(vec3(0.76, 0.88, 1.0), vec3(1.0, 0.98, 0.95), fract(vSeed * 13.7));
    gl_FragColor = vec4(col, clamp((core + crossRay) * vAlpha * 0.88, 0.0, 0.95));
  }
`;

const SNOW_VERTEX = /* glsl */ `
  attribute vec4 aSnowData; // x = index, y = size, z = fallSpeed, w = swayAmp

  uniform float uTime;
  uniform float uPixelRatio;

  varying float vAlpha;

  void main() {
    float idx = aSnowData.x;
    float spd = aSnowData.z;
    float swayAmp = aSnowData.w;

    // Matches poetic snowflake formula:
    // drift = sin(index + time * 0.18); fall = fract(index + time * 0.03)
    float heightSpan = 16.5;
    float fallFrac = fract(idx * 0.371 + uTime * (0.024 + spd * 0.018));
    float y = (1.0 - fallFrac) * heightSpan - 0.5;
    float driftX = sin(idx * 4.3 + uTime * 0.45) * swayAmp;
    float driftZ = cos(idx * 3.1 + uTime * 0.38) * swayAmp * 0.7;

    vec3 pos = vec3(position.x + driftX, y, position.z + driftZ);
    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float fadeEnds = smoothstep(0.0, 0.12, fallFrac) * (1.0 - smoothstep(0.88, 1.0, fallFrac));
    vAlpha = fadeEnds * (0.35 + 0.45 * fract(idx * 7.13));

    float size = aSnowData.y * (20.0 / max(2.0, -mvPos.z)) * uPixelRatio;
    gl_PointSize = clamp(size, 1.0, 8.5 * uPixelRatio);
  }
`;

const SNOW_FRAGMENT = /* glsl */ `
  varying float vAlpha;

  void main() {
    if (vAlpha <= 0.01) discard;
    float d = length(gl_PointCoord - 0.5) * 2.0;
    if (d > 1.0) discard;
    float soft = exp(-d * d * 4.8);
    gl_FragColor = vec4(vec3(0.90, 0.96, 1.0), clamp(soft * vAlpha * 0.65, 0.0, 0.75));
  }
`;

// -----------------------------------------------------------------------------
// 4. FACETED LOW-POLY DISTANT ARCTIC MOUNTAINS
// -----------------------------------------------------------------------------
function buildFacetedMountainRange(peaks, zBase, theme) {
  const positions = [];
  const colors = [];
  const darkCol = new THREE.Color(theme.mountainDark);
  const lightCol = new THREE.Color(theme.mountainLight);

  function addFacet(a, b, c, litFactor) {
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    const col = darkCol.clone().lerp(lightCol, litFactor);
    for (let i = 0; i < 3; i++) {
      colors.push(col.r, col.g, col.b);
    }
  }

  for (let i = 0; i < peaks.length; i++) {
    const pk = peaks[i];
    const apex = new THREE.Vector3(pk.x, pk.h, zBase + pk.zOff);
    const leftBase = new THREE.Vector3(pk.x - pk.wL, -0.05, zBase + pk.zOff + 0.5);
    const rightBase = new THREE.Vector3(pk.x + pk.wR, -0.05, zBase + pk.zOff + 0.5);
    const ridgeFoot = new THREE.Vector3(pk.x + pk.ridgeShift, -0.05, zBase + pk.zOff + 1.45);

    // Left sunlit/moonlit slope facet + right shaded facet matching low-poly reference art
    addFacet(leftBase, ridgeFoot, apex, pk.litLeft);
    addFacet(ridgeFoot, rightBase, apex, pk.litRight);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates the full polar night environment matching the original 4K artwork.
 */
export function createEnvironmentScene(theme) {
  const group = new THREE.Group();
  group.name = 'PolarNightEnvironment';

  // 1. Sky + Aurora Backdrop Plane (seated cleanly behind the horizon)
  const skyGeo = new THREE.PlaneGeometry(115, 42);
  const skyUniforms = {
    uTime: { value: 0 },
    uSkyTop: { value: new THREE.Color(theme.skyTop) },
    uSkyMid: { value: new THREE.Color(theme.skyMid) },
    uSkyHorizon: { value: new THREE.Color(theme.skyHorizon) },
    uAuroraPrimary: { value: new THREE.Color(theme.auroraPrimary) },
    uAuroraSecondary: { value: new THREE.Color(theme.auroraSecondary) },
    uAuroraAccent: { value: new THREE.Color(theme.auroraAccent) },
  };
  const skyMat = new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    vertexShader: SKY_AURORA_VERTEX,
    fragmentShader: SKY_AURORA_FRAGMENT,
    depthWrite: false,
    depthTest: true,
  });
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.position.set(0, 20.5, -30);
  skyMesh.name = 'PolarSkyAurora';
  group.add(skyMesh);

  // 2. Frozen Lake Surface Plane
  const lakeGeo = new THREE.PlaneGeometry(120, 56, 1, 1);
  lakeGeo.rotateX(-Math.PI * 0.5);
  const lakeUniforms = {
    uTime: { value: 0 },
    uTreeGlow: { value: 0.0 },
    uLakeBase: { value: new THREE.Color(theme.lakeBase) },
    uSkyHorizon: { value: new THREE.Color(theme.skyHorizon) },
    uAuroraPrimary: { value: new THREE.Color(theme.auroraPrimary) },
    uAuroraSecondary: { value: new THREE.Color(theme.auroraSecondary) },
    uAuroraAccent: { value: new THREE.Color(theme.auroraAccent) },
    uRingInner: { value: new THREE.Color(theme.ringInner) },
  };
  const lakeMat = new THREE.ShaderMaterial({
    uniforms: lakeUniforms,
    vertexShader: LAKE_VERTEX,
    fragmentShader: LAKE_FRAGMENT,
    depthWrite: true,
    depthTest: true,
  });
  const lakeMesh = new THREE.Mesh(lakeGeo, lakeMat);
  lakeMesh.position.set(0, 0.0, -4.0);
  lakeMesh.name = 'FrozenLake';
  group.add(lakeMesh);

  // 3. Distant Faceted Low-Poly Mountains (Left & Right ranges framing the tree)
  const mountainPeaks = [
    // Far-back subtle ridge silhouettes
    { x: -19.5, h: 2.8, wL: 5.8, wR: 5.0, ridgeShift: -0.6, zOff: -3.5, litLeft: 0.25, litRight: 0.08 },
    { x: -13.0, h: 2.3, wL: 4.5, wR: 4.8, ridgeShift: 0.5, zOff: -3.2, litLeft: 0.28, litRight: 0.10 },
    { x: 14.2, h: 2.5, wL: 5.2, wR: 4.8, ridgeShift: -0.4, zOff: -3.6, litLeft: 0.22, litRight: 0.08 },
    { x: 21.0, h: 3.1, wL: 6.2, wR: 6.5, ridgeShift: 0.8, zOff: -3.8, litLeft: 0.26, litRight: 0.10 },
    // Mid-foreground crisp faceted peaks (visible in original 4K left & right horizon)
    { x: -17.0, h: 2.1, wL: 3.8, wR: 3.6, ridgeShift: 0.5, zOff: 0.0, litLeft: 0.72, litRight: 0.14 },
    { x: -12.2, h: 1.55, wL: 2.9, wR: 3.0, ridgeShift: -0.35, zOff: 0.4, litLeft: 0.64, litRight: 0.12 },
    { x: -8.6, h: 0.92, wL: 2.2, wR: 2.4, ridgeShift: 0.25, zOff: 0.7, litLeft: 0.52, litRight: 0.10 },
    { x: 10.6, h: 1.15, wL: 2.3, wR: 2.5, ridgeShift: -0.2, zOff: 0.6, litLeft: 0.65, litRight: 0.12 },
    { x: 14.0, h: 1.92, wL: 3.2, wR: 3.4, ridgeShift: 0.35, zOff: 0.2, litLeft: 0.82, litRight: 0.16 },
    { x: 17.6, h: 1.52, wL: 2.8, wR: 3.5, ridgeShift: -0.3, zOff: 0.4, litLeft: 0.68, litRight: 0.14 },
  ];

  let mountainGeo = buildFacetedMountainRange(mountainPeaks, -18.5, theme);
  const mountainMat = new THREE.MeshBasicMaterial({    vertexColors: true,
    depthWrite: true,
    depthTest: true,
  });
  const mountainMesh = new THREE.Mesh(mountainGeo, mountainMat);
  mountainMesh.name = 'ArcticMountains';
  group.add(mountainMesh);

  // 4. Twinkling Night Sky Starfield
  const rng = createRng(20250101);
  const starCount = 920;
  const starPos = new Float32Array(starCount * 3);
  const starSizes = new Float32Array(starCount);
  const starSeeds = new Float32Array(starCount);

  for (let i = 0; i < starCount; i++) {
    starPos[i * 3] = (rng() - 0.5) * 86;
    starPos[i * 3 + 1] = 1.4 + Math.pow(rng(), 0.78) * 28.5;
    starPos[i * 3 + 2] = -26.5 + rng() * 3.0;
    starSizes[i] = rng() < 0.09 ? 2.6 + rng() * 2.2 : 1.0 + rng() * 1.45;
    starSeeds[i] = rng();
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute('aSize', new THREE.BufferAttribute(starSizes, 1));
  starGeo.setAttribute('aSeed', new THREE.BufferAttribute(starSeeds, 1));

  const starUniforms = {
    uTime: { value: 0 },
    uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
  };
  const starMat = new THREE.ShaderMaterial({
    uniforms: starUniforms,
    vertexShader: NIGHT_STAR_VERTEX,
    fragmentShader: NIGHT_STAR_FRAGMENT,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
  });
  const starField = new THREE.Points(starGeo, starMat);
  starField.name = 'NightStarfield';
  group.add(starField);

  // 5. Drifting Ambient 3D Winter Snowflakes
  const snowCount = 480;
  const snowPos = new Float32Array(snowCount * 3);
  const snowData = new Float32Array(snowCount * 4);
  for (let i = 0; i < snowCount; i++) {
    snowPos[i * 3] = (rng() - 0.5) * 34;
    snowPos[i * 3 + 1] = rng() * 16;
    snowPos[i * 3 + 2] = -12 + rng() * 24;
    snowData[i * 4] = i + rng();
    snowData[i * 4 + 1] = 1.1 + rng() * 2.2;
    snowData[i * 4 + 2] = rng();
    snowData[i * 4 + 3] = 0.45 + rng() * 1.1;
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  snowGeo.setAttribute('aSnowData', new THREE.BufferAttribute(snowData, 4));
  snowGeo.computeBoundingSphere();

  const snowUniforms = {
    uTime: { value: 0 },
    uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
  };
  const snowMat = new THREE.ShaderMaterial({
    uniforms: snowUniforms,
    vertexShader: SNOW_VERTEX,
    fragmentShader: SNOW_FRAGMENT,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
  });
  const snowPoints = new THREE.Points(snowGeo, snowMat);
  snowPoints.name = 'AmbientWinterSnow';
  snowPoints.frustumCulled = false;
  group.add(snowPoints);

  function update(time, treeGrowth, dpr = Math.min(window.devicePixelRatio || 1, 2)) {
    skyUniforms.uTime.value = time;
    lakeUniforms.uTime.value = time;
    lakeUniforms.uTreeGlow.value = 0.20 + 0.80 * treeGrowth;
    starUniforms.uTime.value = time;
    starUniforms.uPixelRatio.value = dpr;
    snowUniforms.uTime.value = time;
    snowUniforms.uPixelRatio.value = dpr;
  }

  function setTheme(nextTheme) {
    skyUniforms.uSkyTop.value.setHex(nextTheme.skyTop);
    skyUniforms.uSkyMid.value.setHex(nextTheme.skyMid);
    skyUniforms.uSkyHorizon.value.setHex(nextTheme.skyHorizon);
    skyUniforms.uAuroraPrimary.value.setHex(nextTheme.auroraPrimary);
    skyUniforms.uAuroraSecondary.value.setHex(nextTheme.auroraSecondary);
    skyUniforms.uAuroraAccent.value.setHex(nextTheme.auroraAccent);

    lakeUniforms.uLakeBase.value.setHex(nextTheme.lakeBase);
    lakeUniforms.uSkyHorizon.value.setHex(nextTheme.skyHorizon);
    lakeUniforms.uAuroraPrimary.value.setHex(nextTheme.auroraPrimary);
    lakeUniforms.uAuroraSecondary.value.setHex(nextTheme.auroraSecondary);
    lakeUniforms.uAuroraAccent.value.setHex(nextTheme.auroraAccent);
    lakeUniforms.uRingInner.value.setHex(nextTheme.ringInner);

    // Rebuild faceted mountain vertex colors cleanly
    const nextGeo = buildFacetedMountainRange(mountainPeaks, -18.5, nextTheme);
    mountainMesh.geometry.dispose();
    mountainMesh.geometry = nextGeo;
    mountainGeo = nextGeo;
  }

  function dispose() {
    skyGeo.dispose();
    skyMat.dispose();
    lakeGeo.dispose();
    lakeMat.dispose();
    mountainGeo.dispose();
    mountainMat.dispose();
    starGeo.dispose();
    starMat.dispose();
    snowGeo.dispose();
    snowMat.dispose();
  }

  return {
    group,
    update,
    setTheme,
    dispose,
  };
}
