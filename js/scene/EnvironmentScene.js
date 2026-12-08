/**
 * js/scene/EnvironmentScene.js
 * Cinema-Grade Polar Night Environment matching the original 4K reference atmosphere:
 *   - Luminous midnight arctic gradient sky with seamless horizon atmospheric mist (zero black gap!)
 *   - Sweeping diagonal S-curve billowing Polar Aurora Borealis with tall magnetic curtains & HDR cores
 *   - Crisp twinkling starfield with delicate 4-point hero stars
 *   - Sleek atmospheric fog-blended low-poly distant snow mountains
 *   - Glossy frozen lake with real-time mirrored aurora + shimmering Christmas tree & spiral reflection
 *   - Dual-depth drifting winter snow: crisp mid-ground flakes + large soft foreground bokeh snow orbs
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
// 1. POLAR NIGHT SKY + SWEEPING ORGANIC S-CURVE VOLUMETRIC AURORA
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

  // Sweeping diagonal billowing polar aurora curtain with bright lower fold & wispy tall rays
  vec3 auroraCurtain(vec2 uv, float slope, float yOffset, float waveAmp, float freq, float phase, float xStart, float xEnd) {
    float xMask = smoothstep(xStart, xStart + 0.22, uv.x) * (1.0 - smoothstep(xEnd - 0.16, xEnd, uv.x));
    if (xMask <= 0.001) return vec3(0.0);

    float t = uTime * 0.15;
    float domainWarp = (fbm(vec2(uv.x * 2.6 + t * 0.35, phase * 0.7)) - 0.5) * 0.22;
    float xw = uv.x + domainWarp;

    // Graceful S-curve swoop instead of flat horizontal band
    float ridge = yOffset
                + slope * (uv.x - 0.5)
                + sin(xw * freq + t + phase) * waveAmp
                + sin(xw * freq * 1.85 - t * 1.15 + phase * 1.4) * (waveAmp * 0.42);

    float dy = uv.y - ridge;

    // Feathered curved lower edge + tall ethereal fading curtain rising into upper sky
    float lowerEdge = smoothstep(-0.085, 0.032, dy);
    float coreBand = exp(-pow(dy / 0.075, 2.0)) * 0.75;
    float upperVeil = exp(-max(0.0, dy) * 3.85) * lowerEdge;

    // Fine slanted vertical aurora field lines
    float slantX = uv.x * 22.0 - uv.y * 5.5 + domainWarp * 8.0 + t * 0.55;
    float striation = fbm(vec2(slantX, uv.y * 1.65 - t * 0.22));
    float rays = 0.42 + 0.88 * smoothstep(0.24, 0.84, striation);

    // Rich spectral shift: glowing emerald-teal base -> glacial blue mid -> luminous violet-magenta crown
    float specT = clamp((dy + 0.02) * 3.3, 0.0, 1.0);
    vec3 lowerColor = mix(uAuroraPrimary, uAuroraAccent, 0.32 * (0.5 + 0.5 * sin(uv.x * 7.5 - t)));
    vec3 col = mix(lowerColor, uAuroraSecondary, smoothstep(0.16, 0.82, specT));

    // Gentle HDR energy boost on brightest folded creases so UnrealBloom makes them silky
    float energy = (upperVeil + coreBand * 0.55) * rays * xMask;
    return col * energy * (1.0 + 0.35 * coreBand);
  }

  void main() {
    float h = clamp(vUv.y, 0.0, 1.0);

    // Deep arctic velvet gradient with luminous atmospheric horizon mist (eliminates black band)
    vec3 sky = mix(uSkyHorizon * 1.32, uSkyMid * 1.15, smoothstep(0.0, 0.32, h));
    sky = mix(sky, uSkyTop, smoothstep(0.22, 0.90, h));

    // Soft glowing horizon mist & subtle central atmospheric backlight behind the spruce tree
    float horizonMist = exp(-h * 7.5) * 0.42;
    float centerHalo = exp(-pow((vUv.x - 0.5) * 2.5, 2.0)) * exp(-pow((h - 0.24) * 2.8, 2.0)) * 0.20;
    sky += uSkyHorizon * (horizonMist + centerHalo) + uAuroraAccent * (centerHalo * 0.22);

    // Left arched ribbon sweeping downward toward left horizon + grand right twin curtains
    vec3 aurLeft  = auroraCurtain(vUv, -0.42, 0.72, 0.072, 5.2, 0.7, -0.06, 0.48) * 0.68;
    vec3 aurRightMain = auroraCurtain(vUv, 0.28, 0.58, 0.095, 6.4, 2.0, 0.46, 1.12) * 1.15;
    vec3 aurRightHigh = auroraCurtain(vUv, -0.18, 0.78, 0.075, 4.8, 4.2, 0.52, 1.14) * 0.92;

    vec3 aurora = (aurLeft + aurRightMain + aurRightHigh) * smoothstep(0.12, 0.42, h);

    gl_FragColor = vec4(sky + aurora, 1.0);
  }
`;

// -----------------------------------------------------------------------------
// 2. GLOSSY FROZEN LAKE WITH REAL-TIME TREE + SPIRAL + AURORA REFLECTIONS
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

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 3; i++) {
      v += a * noise(p);
      p = p * 2.1 + vec2(9.2, 13.7);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    float x = vWorldPos.x;
    float z = vWorldPos.z;
    float t = uTime * 0.16;
    // Glossy wind-polished arctic lake ice micro-ripples
    float iceRipple = fbm(vec2(x * 0.38, z * 1.45 + t * 0.28));
    float fineFrost = noise(vec2(x * 1.9 - t * 0.15, z * 4.2));
    float dist = length(vec2(x, z));

    // Seamless luminous atmospheric blend right into horizon mist (zero dark seam!)
    float horizonBlend = smoothstep(4.0, -21.0, z);
    vec3 col = mix(uLakeBase * 1.05, uSkyHorizon * 1.24, pow(horizonBlend, 1.25));

    // Broad glossy aurora ice reflections on right & left expanses
    float rx = x + (iceRipple - 0.5) * 2.1;
    float rightTeal = exp(-pow((rx - 8.6) / 6.2, 2.0)) * exp(-pow((z - 1.2) / 7.2, 2.0));
    float rightViolet = exp(-pow((rx - 10.8) / 6.8, 2.0)) * exp(-pow((z - 7.8) / 5.8, 2.0));
    float leftTeal = exp(-pow((rx + 9.4) / 6.4, 2.0)) * exp(-pow((z - 1.5) / 7.4, 2.0));
    float leftViolet = exp(-pow((rx + 10.6) / 6.6, 2.0)) * exp(-pow((z - 7.6) / 5.6, 2.0));

    float shimmerWave = 0.72 + 0.28 * sin(rx * 0.42 + z * 0.35 + t * 2.0);
    float specularIce = 0.72 + 0.48 * iceRipple + 0.18 * fineFrost;

    vec3 aurRefl = (uAuroraPrimary * (rightTeal * 0.52 + leftTeal * 0.28)
                  + uAuroraSecondary * (rightViolet * 0.58 + leftViolet * 0.32)
                  + uAuroraAccent * (rightTeal * 0.22 + leftTeal * 0.14)) * shimmerWave * specularIce;

    // Shimmering specular ice reflection of the luminous Christmas tree & spiral itself!
    float treeReflZ = max(0.0, z + 1.2);
    float coneReflWidth = max(0.8, 4.4 * (1.0 - clamp(treeReflZ / 13.5, 0.0, 0.85)));
    float distortedX = x + (iceRipple - 0.5) * 0.75;
    float treeSilhouette = exp(-pow(distortedX / coneReflWidth, 2.0)) * exp(-treeReflZ * 0.16) * smoothstep(-2.5, 1.5, z);
    // Horizontal rippled light bands echoing the glowing spiral reflection on ice
    float spiralEcho = 0.65 + 0.35 * sin(z * 3.1 - uTime * 0.8 + iceRipple * 3.0);
    float treePool = exp(-dist * dist / 24.0) * (0.28 + 0.16 * iceRipple);
    float coreUnderGlow = exp(-dist * dist / 7.5) * 0.34;

    vec3 treeRefl = uRingInner * (treeSilhouette * spiralEcho * 0.32 + treePool + coreUnderGlow) * uTreeGlow;

    // Subtle crisp ice-horizon mist sheen along distant shoreline
    float shoreMist = exp(-pow((z + 18.2) / 2.2, 2.0)) * 0.30;

    col += aurRefl * (1.0 - horizonBlend * 0.52);
    col += treeRefl;
    col += uSkyHorizon * shoreMist;

    gl_FragColor = vec4(col, 1.0);
  }
`;

// -----------------------------------------------------------------------------
// 3. CRISP NIGHT STARFIELD + DUAL-DEPTH SNOW (CRISP MID + SOFT FOREGROUND BOKEH)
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
    vAlpha = 0.35 + 0.65 * pow(wave, 3.0);
    vSeed = aSeed;

    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPos;
    gl_PointSize = clamp(aSize * (0.8 + 0.35 * wave) * uPixelRatio, 1.0, 9.0 * uPixelRatio);
  }
`;

const NIGHT_STAR_FRAGMENT = /* glsl */ `
  varying float vAlpha;
  varying float vSeed;

  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float d = length(p) * 2.0;
    if (d > 1.0) discard;

    float core = exp(-d * d * 11.0);
    float crossRay = step(0.86, vSeed) * (exp(-abs(p.x) * 20.0) * exp(-abs(p.y) * 4.5) +
                                          exp(-abs(p.y) * 20.0) * exp(-abs(p.x) * 4.5)) * 0.58;
    vec3 col = mix(vec3(0.76, 0.90, 1.0), vec3(1.0, 0.97, 0.93), fract(vSeed * 13.7));
    // Slight HDR glint on brightest 10% hero stars
    float hdrBoost = 1.0 + step(0.90, vSeed) * 0.65;
    gl_FragColor = vec4(col * hdrBoost, clamp((core + crossRay) * vAlpha * 0.92, 0.0, 0.96));
  }
`;

const SNOW_VERTEX = /* glsl */ `
  attribute vec4 aSnowData; // x = index, y = size, z = fallSpeed, w = swayAmp

  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uBokehMode;

  varying float vAlpha;
  varying float vBokeh;
  varying float vSeed;

  void main() {
    float idx = aSnowData.x;
    float spd = aSnowData.z;
    float swayAmp = aSnowData.w;

    float heightSpan = 16.5;
    float fallFrac = fract(idx * 0.371 + uTime * (0.022 + spd * 0.018));
    float y = (1.0 - fallFrac) * heightSpan - 0.5;
    float driftX = sin(idx * 4.3 + uTime * 0.42) * swayAmp;
    float driftZ = cos(idx * 3.1 + uTime * 0.34) * swayAmp * 0.7;

    vec3 pos = vec3(position.x + driftX, y, position.z + driftZ);
    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float fadeEnds = smoothstep(0.0, 0.14, fallFrac) * (1.0 - smoothstep(0.86, 1.0, fallFrac));
    vAlpha = fadeEnds * (0.38 + 0.48 * fract(idx * 7.13));
    vBokeh = uBokehMode;
    vSeed = fract(idx * 3.17);

    float maxPx = uBokehMode > 0.5 ? 28.0 : 9.0;
    float size = aSnowData.y * (22.0 / max(2.2, -mvPos.z)) * uPixelRatio;
    gl_PointSize = clamp(size, 1.0, maxPx * uPixelRatio);
  }
`;

const SNOW_FRAGMENT = /* glsl */ `
  uniform vec3 uTint;

  varying float vAlpha;
  varying float vBokeh;
  varying float vSeed;

  void main() {
    if (vAlpha <= 0.01) discard;
    float d = length(gl_PointCoord - 0.5) * 2.0;
    if (d > 1.0) discard;

    if (vBokeh > 0.5) {
      // Soft cinema shallow-DOF bokeh snow disc with subtle brighter optical rim
      float disc = 1.0 - smoothstep(0.68, 1.0, d);
      float rim = smoothstep(0.45, 0.85, d) * (1.0 - smoothstep(0.85, 1.0, d)) * 0.38;
      vec3 col = mix(vec3(0.92, 0.97, 1.0), uTint, 0.35 + 0.3 * vSeed);
      gl_FragColor = vec4(col, clamp((disc * 0.20 + rim * 0.25) * vAlpha, 0.0, 0.32));
    } else {
      float soft = exp(-d * d * 5.2);
      vec3 col = vec3(0.94, 0.98, 1.0) * 1.15;
      gl_FragColor = vec4(col, clamp(soft * vAlpha * 0.72, 0.0, 0.85));
    }
  }
`;

// -----------------------------------------------------------------------------
// 4. SLEEK ATMOSPHERIC LOW-POLY ARCTIC MOUNTAINS (WITH HORIZON MIST SHADER)
// -----------------------------------------------------------------------------
const MOUNTAIN_VERTEX = /* glsl */ `
  attribute float aLit;
  varying float vLit;
  varying float vY;
  varying float vDist;

  void main() {
    vLit = aLit;
    vY = position.y;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vDist = length(wp.xz);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const MOUNTAIN_FRAGMENT = /* glsl */ `
  uniform vec3 uMountainDark;
  uniform vec3 uMountainLight;
  uniform vec3 uHorizonFog;

  varying float vLit;
  varying float vY;
  varying float vDist;

  void main() {
    vec3 base = mix(uMountainDark, uMountainLight, vLit);
    // Atmospheric blue polar mist softens the base & distant ranges seamlessly into horizon
    float baseMist = 1.0 - smoothstep(-0.05, 1.15, vY);
    float distFog = smoothstep(16.0, 32.0, vDist);
    vec3 col = mix(base, uHorizonFog * 1.08, clamp(baseMist * 0.58 + distFog * 0.45, 0.0, 0.82));
    gl_FragColor = vec4(col, 1.0);
  }
`;

function buildFacetedMountainRange(peaks, zBase) {
  const positions = [];
  const lits = [];

  function addFacet(a, b, c, litFactor) {
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    lits.push(litFactor, litFactor, litFactor);
  }

  for (let i = 0; i < peaks.length; i++) {
    const pk = peaks[i];
    const apex = new THREE.Vector3(pk.x, pk.h, zBase + pk.zOff);
    const leftBase = new THREE.Vector3(pk.x - pk.wL, -0.08, zBase + pk.zOff + 0.5);
    const rightBase = new THREE.Vector3(pk.x + pk.wR, -0.08, zBase + pk.zOff + 0.5);
    const ridgeFoot = new THREE.Vector3(pk.x + pk.ridgeShift, -0.08, zBase + pk.zOff + 1.3);

    addFacet(leftBase, ridgeFoot, apex, pk.litLeft);
    addFacet(ridgeFoot, rightBase, apex, pk.litRight);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('aLit', new THREE.Float32BufferAttribute(lits, 1));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates the full cinema-grade Polar Night environment.
 */
export function createEnvironmentScene(theme) {
  const group = new THREE.Group();
  group.name = 'PolarNightEnvironment';

  // 1. Sky + Sweeping Aurora Backdrop
  const skyGeo = new THREE.PlaneGeometry(122, 42);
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

  // 2. Frozen Lake Surface with Tree + Aurora Reflection
  const lakeGeo = new THREE.PlaneGeometry(130, 58, 1, 1);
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
  lakeMesh.position.set(0, 0.0, -4.5);
  lakeMesh.name = 'FrozenLake';
  group.add(lakeMesh);

  // 3. Sleek Misty Distant Arctic Mountain Silhouettes (recessed & refined proportions)
  const mountainPeaks = [
    // Far misty backdrop ridge
    { x: -21.0, h: 1.75, wL: 6.4, wR: 5.8, ridgeShift: -0.7, zOff: -3.8, litLeft: 0.26, litRight: 0.06 },
    { x: -14.2, h: 1.40, wL: 4.8, wR: 5.2, ridgeShift: 0.6, zOff: -3.4, litLeft: 0.28, litRight: 0.08 },
    { x: 14.8, h: 1.55, wL: 5.6, wR: 5.2, ridgeShift: -0.5, zOff: -3.6, litLeft: 0.24, litRight: 0.07 },
    { x: 21.8, h: 1.95, wL: 6.5, wR: 6.8, ridgeShift: 0.7, zOff: -3.8, litLeft: 0.26, litRight: 0.08 },
    // Mid-distance sleek faceted snow peaks matching original 4K scale
    { x: -18.5, h: 1.38, wL: 3.6, wR: 3.8, ridgeShift: 0.45, zOff: 0.0, litLeft: 0.68, litRight: 0.14 },
    { x: -13.6, h: 1.02, wL: 2.8, wR: 3.0, ridgeShift: -0.35, zOff: 0.5, litLeft: 0.58, litRight: 0.12 },
    { x: -9.8, h: 0.62, wL: 2.1, wR: 2.4, ridgeShift: 0.25, zOff: 0.8, litLeft: 0.46, litRight: 0.10 },
    { x: 11.4, h: 0.78, wL: 2.2, wR: 2.4, ridgeShift: -0.2, zOff: 0.7, litLeft: 0.62, litRight: 0.12 },
    { x: 14.8, h: 1.32, wL: 3.0, wR: 3.2, ridgeShift: 0.35, zOff: 0.2, litLeft: 0.76, litRight: 0.16 },
    { x: 18.6, h: 1.05, wL: 2.8, wR: 3.4, ridgeShift: -0.3, zOff: 0.4, litLeft: 0.64, litRight: 0.14 },
  ];

  const mountainGeo = buildFacetedMountainRange(mountainPeaks, -19.2);
  const mountainUniforms = {
    uMountainDark: { value: new THREE.Color(theme.mountainDark) },
    uMountainLight: { value: new THREE.Color(theme.mountainLight) },
    uHorizonFog: { value: new THREE.Color(theme.skyHorizon) },
  };
  const mountainMat = new THREE.ShaderMaterial({
    uniforms: mountainUniforms,
    vertexShader: MOUNTAIN_VERTEX,
    fragmentShader: MOUNTAIN_FRAGMENT,
    depthWrite: true,
    depthTest: true,
  });
  const mountainMesh = new THREE.Mesh(mountainGeo, mountainMat);
  mountainMesh.name = 'ArcticMountains';
  group.add(mountainMesh);

  // 4. Twinkling Night Sky Starfield
  const rng = createRng(20250101);
  const starCount = 1050;
  const starPos = new Float32Array(starCount * 3);
  const starSizes = new Float32Array(starCount);
  const starSeeds = new Float32Array(starCount);

  for (let i = 0; i < starCount; i++) {
    starPos[i * 3] = (rng() - 0.5) * 88;
    starPos[i * 3 + 1] = 1.2 + Math.pow(rng(), 0.76) * 28.5;
    starPos[i * 3 + 2] = -26.5 + rng() * 3.0;
    starSizes[i] = rng() < 0.09 ? 2.8 + rng() * 2.4 : 1.0 + rng() * 1.5;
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

  // 5A. Crisp Mid-Ground Winter Snowflakes
  const snowCount = 520;
  const snowPos = new Float32Array(snowCount * 3);
  const snowData = new Float32Array(snowCount * 4);
  for (let i = 0; i < snowCount; i++) {
    snowPos[i * 3] = (rng() - 0.5) * 34;
    snowPos[i * 3 + 1] = rng() * 16;
    snowPos[i * 3 + 2] = -12 + rng() * 22;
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
    uBokehMode: { value: 0.0 },
    uTint: { value: new THREE.Color(theme.garlandHalo) },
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

  // 5B. Soft Out-of-Focus Foreground Bokeh Snow Orbs (Cinema Shallow DOF magic!)
  const bokehCount = 95;
  const bokehPos = new Float32Array(bokehCount * 3);
  const bokehData = new Float32Array(bokehCount * 4);
  for (let i = 0; i < bokehCount; i++) {
    bokehPos[i * 3] = (rng() - 0.5) * 20;
    bokehPos[i * 3 + 1] = rng() * 13;
    bokehPos[i * 3 + 2] = 9.0 + rng() * 9.5; // Near camera lens!
    bokehData[i * 4] = i * 1.7 + rng();
    bokehData[i * 4 + 1] = 4.5 + rng() * 7.5;
    bokehData[i * 4 + 2] = 0.3 + rng() * 0.7;
    bokehData[i * 4 + 3] = 0.65 + rng() * 1.4;
  }
  const bokehGeo = new THREE.BufferGeometry();
  bokehGeo.setAttribute('position', new THREE.BufferAttribute(bokehPos, 3));
  bokehGeo.setAttribute('aSnowData', new THREE.BufferAttribute(bokehData, 4));
  bokehGeo.computeBoundingSphere();

  const bokehUniforms = {
    uTime: { value: 0 },
    uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    uBokehMode: { value: 1.0 },
    uTint: { value: new THREE.Color(theme.garlandHalo) },
  };
  const bokehMat = new THREE.ShaderMaterial({
    uniforms: bokehUniforms,
    vertexShader: SNOW_VERTEX,
    fragmentShader: SNOW_FRAGMENT,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
  });
  const bokehPoints = new THREE.Points(bokehGeo, bokehMat);
  bokehPoints.name = 'ForegroundBokehSnow';
  bokehPoints.frustumCulled = false;
  group.add(bokehPoints);

  function update(time, treeGrowth, dpr = Math.min(window.devicePixelRatio || 1, 2)) {
    skyUniforms.uTime.value = time;
    lakeUniforms.uTime.value = time;
    lakeUniforms.uTreeGlow.value = 0.16 + 0.84 * treeGrowth;
    starUniforms.uTime.value = time;
    starUniforms.uPixelRatio.value = dpr;
    snowUniforms.uTime.value = time;
    snowUniforms.uPixelRatio.value = dpr;
    bokehUniforms.uTime.value = time;
    bokehUniforms.uPixelRatio.value = dpr;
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

    mountainUniforms.uMountainDark.value.setHex(nextTheme.mountainDark);
    mountainUniforms.uMountainLight.value.setHex(nextTheme.mountainLight);
    mountainUniforms.uHorizonFog.value.setHex(nextTheme.skyHorizon);

    snowUniforms.uTint.value.setHex(nextTheme.garlandHalo);
    bokehUniforms.uTint.value.setHex(nextTheme.garlandHalo);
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
    bokehGeo.dispose();
    bokehMat.dispose();
  }

  return {
    group,
    update,
    setTheme,
    dispose,
  };
}
