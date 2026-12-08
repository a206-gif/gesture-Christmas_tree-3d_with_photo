/**
 * js/tree/TreeOrnaments.js
 * Cinema-HDR Upgrade for Hero Topper Star, Diffraction Rays, Bells, Snowflakes & Baubles:
 *   - Completely eliminates any visible circular quad clip edge around the topper star!
 *   - Wide 9.2 x 9.2 optical starburst with razor-sharp, long HDR 8-point diffraction spikes
 *     + delicate horizontal anamorphic cyan-silver cinema flare
 *   - Luminous HDR champagne-gold 3D filigree wireframe bells & glowing crystal snowflakes
 *   - Jewel-toned glossy miniature baubles with HDR specular pinpoint highlights
 */

import * as THREE from 'three';
import { getCometPoint } from './SpiralGarland.js';

const TWO_PI = Math.PI * 2;

// -----------------------------------------------------------------------------
// 1. SCULPTED 3D FACETED 5-POINTED CRYSTALLINE STAR
// -----------------------------------------------------------------------------
function buildFacetedStarGeometry(outerR = 0.60, innerR = 0.24, depth = 0.22) {
  const ring = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const ang = Math.PI * 0.5 + (i * Math.PI) / 5;
    ring.push(new THREE.Vector3(Math.cos(ang) * r, Math.sin(ang) * r, 0));
  }

  const frontApex = new THREE.Vector3(0, 0, depth);
  const backApex = new THREE.Vector3(0, 0, -depth);

  const positions = [];
  const normals = [];
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const n = new THREE.Vector3();

  function pushTri(a, b, c) {
    e1.subVectors(b, a);
    e2.subVectors(c, a);
    n.crossVectors(e1, e2).normalize();
    positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    normals.push(n.x, n.y, n.z, n.x, n.y, n.z, n.x, n.y, n.z);
  }

  for (let i = 0; i < 10; i++) {
    const cur = ring[i];
    const next = ring[(i + 1) % 10];
    pushTri(frontApex, cur, next);
    pushTri(backApex, next, cur);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.computeBoundingSphere();
  return geo;
}

const CRYSTAL_STAR_VERTEX = /* glsl */ `
  varying vec3 vNormalWorld;
  varying vec3 vWorldPos;
  varying vec3 vLocalPos;

  void main() {
    vLocalPos = position;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const CRYSTAL_STAR_FRAGMENT = /* glsl */ `
  uniform vec3 uStarColor;
  uniform vec3 uStarGlow;
  uniform float uTime;

  varying vec3 vNormalWorld;
  varying vec3 vWorldPos;
  varying vec3 vLocalPos;

  void main() {
    vec3 N = normalize(vNormalWorld);
    vec3 V = normalize(cameraPosition - vWorldPos);

    vec3 keyDir = normalize(vec3(0.35, 0.72, 0.65));
    vec3 fillDir = normalize(vec3(-0.68, 0.35, 0.55));
    vec3 H = normalize(keyDir + V);

    float ndl = max(dot(N, keyDir), 0.0);
    float ndf = max(dot(N, fillDir), 0.0);
    float spec = pow(max(dot(N, H), 0.0), 48.0);
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 1.8);

    // Distinct crisp bevel shading across the 10 front crystal facets + HDR peak edge glint
    float facetShade = 0.48 + 0.52 * ndl + 0.24 * ndf;
    float centerGlow = exp(-length(vLocalPos.xy) * 2.8) * 0.65;
    float pulse = 0.90 + 0.10 * cos(uTime * 1.4);

    vec3 col = mix(uStarGlow * 0.85, uStarColor * 1.25, 0.45 + 0.55 * ndl) * facetShade;
    col += uStarColor * (spec * 1.65 + fresnel * 0.72 + centerGlow) * pulse;

    gl_FragColor = vec4(col, 1.0);
  }
`;

// Seamless wide optical 8-ray starburst + delicate horizontal anamorphic lens flare (ZERO edge clip!)
const STARBURST_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const STARBURST_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  uniform vec3 uStarColor;
  uniform vec3 uStarGlow;

  varying vec2 vUv;

  void main() {
    if (uIntensity <= 0.005) discard;
    vec2 p = (vUv - 0.5) * 2.0;
    float r = length(p);
    if (r >= 1.0) discard;

    // Smooth radial edge taper guarantees absolute 0.0 well before plane border (zero circle artifact!)
    float edgeWindow = 1.0 - smoothstep(0.45, 0.98, r);
    edgeWindow *= edgeWindow;

    float angle = atan(p.y, p.x);
    float pulse = 0.88 + 0.12 * cos(uTime * 1.55);

    // Razor-sharp, slender, long horizontal & vertical optical diffraction spikes
    float spikeH = exp(-abs(p.y) * 58.0) * exp(-abs(p.x) * 2.25);
    float spikeV = exp(-abs(p.x) * 58.0) * exp(-abs(p.y) * 2.65);

    // Fine 45-degree secondary diffraction diagonals
    float d1 = abs(p.x + p.y) * 0.7071;
    float d2 = abs(p.x - p.y) * 0.7071;
    float diagSpikes = (exp(-d1 * 56.0) + exp(-d2 * 56.0)) * exp(-r * 3.85) * 0.52;

    // Delicate wide horizontal anamorphic ice-blue cinema lens flare
    float anamorphic = exp(-abs(p.y) * 26.0) * exp(-abs(p.x) * 1.85) * 0.24;

    // Tight radiant HDR diamond heart + smooth seamless exponential aura
    float coreHot = exp(-r * r * 68.0) * 1.45;
    float softAura = exp(-r * 6.5) * 0.45;

    float spikes = (spikeH * 1.15 + spikeV * 1.0 + diagSpikes);
    vec3 col = uStarColor * (coreHot + spikes * 1.55)
             + uStarGlow * (softAura * 1.25 + anamorphic * 1.35 + spikes * 0.35);

    float totalEnergy = (coreHot + spikes + softAura + anamorphic) * pulse * edgeWindow * uIntensity;
    gl_FragColor = vec4(col * pulse * edgeWindow * uIntensity, clamp(totalEnergy, 0.0, 0.96));
  }
`;

// -----------------------------------------------------------------------------
// 2. OPENING COMET EMBER SPARKS (0 - 3.6s)
// -----------------------------------------------------------------------------
const EMBER_VERTEX = /* glsl */ `
  attribute vec4 aEmberData;

  uniform float uTime;
  uniform float uCometHead;
  uniform float uFadeOut;
  uniform float uPixelRatio;

  varying float vAlpha;

  void main() {
    float curveU = aEmberData.x;
    float age = max(0.0, (uCometHead - curveU) * 2.6);
    float active = step(curveU, uCometHead) * uFadeOut;

    float reach = 1.0 - exp(-1.6 * age);
    float ang = aEmberData.y;
    float spd = aEmberData.z;
    vec3 offset = vec3(
      spd * cos(ang) * reach,
      spd * sin(ang) * reach * 0.65 - 0.16 * age * age,
      spd * sin(ang * 1.37 + aEmberData.w * 6.28) * reach * 0.6
    );

    vec4 mvPos = modelViewMatrix * vec4(position + offset, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float lifeFade = exp(-age * 1.15);
    float twinkle = 0.45 + 0.55 * sin(uTime * 5.0 + aEmberData.w * 25.0);
    vAlpha = active * lifeFade * twinkle;

    float sz = (1.6 + 2.6 * aEmberData.w) * (26.0 / max(1.5, -mvPos.z)) * uPixelRatio * lifeFade;
    gl_PointSize = clamp(sz * step(0.01, vAlpha), 0.0, 12.0 * uPixelRatio);
  }
`;

const EMBER_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  varying float vAlpha;

  void main() {
    if (vAlpha <= 0.01) discard;
    float d = length(gl_PointCoord - 0.5) * 2.0;
    if (d > 1.0) discard;
    float g = exp(-d * d * 7.5);
    gl_FragColor = vec4(uColor * 1.85, clamp(g * vAlpha * 0.90, 0.0, 0.95));
  }
`;

// -----------------------------------------------------------------------------
// 3. LUMINOUS HDR WIREFRAME 3D GOLDEN BELLS & 6-POINTED CRYSTAL SNOWFLAKES
// -----------------------------------------------------------------------------
function buildWireframeBellTemplate() {
  const segs = [];
  const profile = [
    { y: 0.21, r: 0.020 },
    { y: 0.16, r: 0.068 },
    { y: 0.08, r: 0.105 },
    { y: -0.02, r: 0.132 },
    { y: -0.12, r: 0.166 },
    { y: -0.19, r: 0.215 },
  ];
  const ribs = 8;

  for (let i = 0; i < ribs; i++) {
    const ang = (i / ribs) * TWO_PI;
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    for (let k = 0; k < profile.length - 1; k++) {
      const p0 = profile[k];
      const p1 = profile[k + 1];
      segs.push(
        new THREE.Vector3(c * p0.r, p0.y, s * p0.r),
        new THREE.Vector3(c * p1.r, p1.y, s * p1.r)
      );
    }
  }

  const ringIndices = [1, 3, 5];
  const ringSteps = 16;
  for (let rIdx = 0; rIdx < ringIndices.length; rIdx++) {
    const prof = profile[ringIndices[rIdx]];
    const isBottomRim = ringIndices[rIdx] === 5;
    for (let i = 0; i < ringSteps; i++) {
      const a0 = (i / ringSteps) * TWO_PI;
      const a1 = ((i + 1) / ringSteps) * TWO_PI;
      const sc0 = isBottomRim ? Math.sin(a0 * 8.0) * 0.012 : 0;
      const sc1 = isBottomRim ? Math.sin(a1 * 8.0) * 0.012 : 0;
      segs.push(
        new THREE.Vector3(Math.cos(a0) * prof.r, prof.y + sc0, Math.sin(a0) * prof.r),
        new THREE.Vector3(Math.cos(a1) * prof.r, prof.y + sc1, Math.sin(a1) * prof.r)
      );
    }
  }

  const loopSteps = 8;
  for (let i = 0; i < loopSteps; i++) {
    const a0 = (i / loopSteps) * TWO_PI;
    const a1 = ((i + 1) / loopSteps) * TWO_PI;
    segs.push(
      new THREE.Vector3(Math.cos(a0) * 0.036, 0.245 + Math.sin(a0) * 0.036, 0),
      new THREE.Vector3(Math.cos(a1) * 0.036, 0.245 + Math.sin(a1) * 0.036, 0)
    );
  }

  segs.push(new THREE.Vector3(0, 0.18, 0), new THREE.Vector3(0, -0.225, 0));
  const clapperR = 0.034;
  for (let i = 0; i < 6; i++) {
    const a0 = (i / 6) * TWO_PI;
    const a1 = ((i + 1) / 6) * TWO_PI;
    segs.push(
      new THREE.Vector3(Math.cos(a0) * clapperR, -0.225, Math.sin(a0) * clapperR),
      new THREE.Vector3(Math.cos(a1) * clapperR, -0.225, Math.sin(a1) * clapperR)
    );
  }

  return segs;
}

function buildSnowflakeTemplate(radius = 0.24) {
  const segs = [];
  const arms = 6;

  for (let i = 0; i < arms; i++) {
    const ang = (i / arms) * TWO_PI;
    const dx = Math.cos(ang);
    const dy = Math.sin(ang);

    segs.push(new THREE.Vector3(0, 0, 0), new THREE.Vector3(dx * radius, dy * radius, 0));

    const branchPairs = [
      { dist: radius * 0.44, len: radius * 0.28 },
      { dist: radius * 0.72, len: radius * 0.21 },
    ];
    for (let b = 0; b < branchPairs.length; b++) {
      const { dist, len } = branchPairs[b];
      const bx = dx * dist;
      const by = dy * dist;
      for (const side of [-1, 1]) {
        const bAng = ang + side * (Math.PI / 3);
        segs.push(
          new THREE.Vector3(bx, by, 0),
          new THREE.Vector3(bx + Math.cos(bAng) * len, by + Math.sin(bAng) * len, 0)
        );
      }
    }

    const nextAng = ((i + 1) / arms) * TWO_PI;
    const hexR = radius * 0.28;
    segs.push(
      new THREE.Vector3(Math.cos(ang) * hexR, Math.sin(ang) * hexR, 0),
      new THREE.Vector3(Math.cos(nextAng) * hexR, Math.sin(nextAng) * hexR, 0)
    );
  }

  return segs;
}

function buildMergedWireframeOrnaments(anchors, templatePoints, orientOutward = false) {
  const ptsPerItem = templatePoints.length;
  const totalVerts = anchors.length * ptsPerItem;

  const positions = new Float32Array(totalVerts * 3);
  const pivots = new Float32Array(totalVerts * 3);
  const appearRanges = new Float32Array(totalVerts * 2);
  const seeds = new Float32Array(totalVerts);

  const zAxis = new THREE.Vector3(0, 0, 1);
  const quat = new THREE.Quaternion();
  const tmp = new THREE.Vector3();

  let v = 0;
  for (let i = 0; i < anchors.length; i++) {
    const a = anchors[i];
    if (orientOutward) {
      quat.setFromUnitVectors(zAxis, a.normal);
    } else {
      quat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), a.angle);
    }

    for (let k = 0; k < ptsPerItem; k++) {
      tmp.copy(templatePoints[k]).multiplyScalar(a.scale).applyQuaternion(quat);
      positions[v * 3] = tmp.x;
      positions[v * 3 + 1] = tmp.y;
      positions[v * 3 + 2] = tmp.z;

      pivots[v * 3] = a.position.x;
      pivots[v * 3 + 1] = a.position.y;
      pivots[v * 3 + 2] = a.position.z;

      appearRanges[v * 2] = a.appearStart;
      appearRanges[v * 2 + 1] = a.appearEnd;
      seeds[v] = a.seed;
      v++;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aPivot', new THREE.BufferAttribute(pivots, 3));
  geo.setAttribute('aAppearRange', new THREE.BufferAttribute(appearRanges, 2));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
  geo.computeBoundingSphere();
  return geo;
}

const WIRE_ORNAMENT_VERTEX = /* glsl */ `
  attribute vec3 aPivot;
  attribute vec2 aAppearRange;
  attribute float aSeed;

  uniform float uTime;
  uniform float uSceneTime;
  uniform float uSwayAmp;

  varying float vAlpha;
  varying float vShimmer;

  void main() {
    float span = max(0.01, aAppearRange.y - aAppearRange.x);
    float raw = clamp((uSceneTime - aAppearRange.x) / span, 0.0, 1.0);
    float eased = 1.0 - pow(1.0 - raw, 3.0);

    float sway = sin(uTime * (1.3 + aSeed * 0.7) + aSeed * 6.28318) * uSwayAmp;
    float cs = cos(sway);
    float sn = sin(sway);

    vec3 local = position * eased;
    vec3 swayed = vec3(local.x * cs - local.y * sn, local.x * sn + local.y * cs, local.z);
    vec3 worldPos = aPivot + swayed;

    vAlpha = eased;
    vShimmer = 0.78 + 0.34 * sin(uTime * 2.1 + aSeed * 19.0);

    gl_Position = projectionMatrix * modelViewMatrix * vec4(worldPos, 1.0);
  }
`;

const WIRE_ORNAMENT_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uHdrGain;

  varying float vAlpha;
  varying float vShimmer;

  void main() {
    if (vAlpha <= 0.01) discard;
    gl_FragColor = vec4(uColor * (uHdrGain * vShimmer), vAlpha * uOpacity);
  }
`;

// -----------------------------------------------------------------------------
// 4. JEWEL-GLOSS MINIATURE CHRISTMAS BAUBLES (HDR Specular Pinpoints)
// -----------------------------------------------------------------------------
const BAUBLE_VERTEX = /* glsl */ `
  attribute vec3 aBaubleColor;
  attribute vec2 aAppearRange;
  attribute float aSeed;

  uniform float uTime;
  uniform float uSceneTime;

  varying vec3 vNormalWorld;
  varying vec3 vWorldPos;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    float span = max(0.01, aAppearRange.y - aAppearRange.x);
    float raw = clamp((uSceneTime - aAppearRange.x) / span, 0.0, 1.0);
    float eased = 1.0 - pow(1.0 - raw, 3.0);

    vAlpha = eased;
    vColor = aBaubleColor;

    vec3 local = position * eased;
    float bob = sin(uTime * 1.4 + aSeed * 6.28318) * 0.012 * eased;
    local.y += bob;

    vec4 wp = modelMatrix * instanceMatrix * vec4(local, 1.0);
    vWorldPos = wp.xyz;
    vNormalWorld = normalize(mat3(modelMatrix) * (mat3(instanceMatrix) * normal));

    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const BAUBLE_FRAGMENT = /* glsl */ `
  uniform vec3 uRimColor;

  varying vec3 vNormalWorld;
  varying vec3 vWorldPos;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    if (vAlpha <= 0.01) discard;

    vec3 N = normalize(vNormalWorld);
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 keyDir = normalize(vec3(0.45, 0.72, 0.58));
    vec3 fillDir = normalize(vec3(-0.65, 0.25, 0.45));

    float ndl = max(dot(N, keyDir), 0.0);
    float ndf = max(dot(N, fillDir), 0.0);
    vec3 H = normalize(keyDir + V);
    float specMain = pow(max(dot(N, H), 0.0), 64.0);
    float specBroad = pow(max(dot(N, H), 0.0), 12.0) * 0.34;
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.3);

    vec3 col = vColor * (0.34 + 0.88 * ndl + 0.28 * ndf);
    // Crisp HDR glass glint triggers pinpoint bloom on glossy baubles!
    col += vec3(1.0) * (specMain * 2.35 + specBroad);
    col += uRimColor * fresnel * 0.58;

    gl_FragColor = vec4(col, vAlpha);
  }
`;

export function createTreeOrnaments(treeData, theme) {
  const starGroup = new THREE.Group();
  starGroup.name = 'HeroTopperStar';

  // 1. 3D Faceted Star Mesh
  const starGeo = buildFacetedStarGeometry(0.60, 0.24, 0.22);
  const starUniforms = {
    uStarColor: { value: new THREE.Color(theme.starColor) },
    uStarGlow: { value: new THREE.Color(theme.starGlow) },
    uTime: { value: 0 },
  };
  const starMat = new THREE.ShaderMaterial({
    uniforms: starUniforms,
    vertexShader: CRYSTAL_STAR_VERTEX,    fragmentShader: CRYSTAL_STAR_FRAGMENT,
    depthWrite: true,
    depthTest: true,
  });
  const starMesh = new THREE.Mesh(starGeo, starMat);
  starMesh.name = 'FacetedCrystalStar';
  starGroup.add(starMesh);

  // 2. Wide Seamless 9.2 x 9.2 HDR 8-Ray Optical Starburst Plane (Zero circular edge artifact!)
  const burstGeo = new THREE.PlaneGeometry(9.2, 9.2);
  const burstUniforms = {
    uTime: { value: 0 },
    uIntensity: { value: 1.0 },
    uStarColor: { value: new THREE.Color(theme.starColor) },
    uStarGlow: { value: new THREE.Color(theme.starGlow) },
  };
  const burstMat = new THREE.ShaderMaterial({
    uniforms: burstUniforms,
    vertexShader: STARBURST_VERTEX,
    fragmentShader: STARBURST_FRAGMENT,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
  });
  const starburstMesh = new THREE.Mesh(burstGeo, burstMat);
  starburstMesh.name = 'StarburstDiffraction';
  starGroup.add(starburstMesh);

  // 3. Opening Comet Ember Sparks
  const emberCount = 280;
  const emberPos = new Float32Array(emberCount * 3);
  const emberData = new Float32Array(emberCount * 4);
  const tmpPt = new THREE.Vector3();
  for (let i = 0; i < emberCount; i++) {
    const u = i / emberCount;
    getCometPoint(u, treeData.config, tmpPt);
    emberPos[i * 3] = tmpPt.x;
    emberPos[i * 3 + 1] = tmpPt.y;
    emberPos[i * 3 + 2] = tmpPt.z;

    const h1 = ((i * 2654435761) >>> 0) / 4294967296;
    const h2 = (((i + 73) * 1597334677) >>> 0) / 4294967296;
    const h3 = (((i + 199) * 3812015801) >>> 0) / 4294967296;
    emberData[i * 4] = u;
    emberData[i * 4 + 1] = h1 * TWO_PI;
    emberData[i * 4 + 2] = 0.25 + h2 * 0.95;
    emberData[i * 4 + 3] = h3;
  }
  const emberGeo = new THREE.BufferGeometry();
  emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
  emberGeo.setAttribute('aEmberData', new THREE.BufferAttribute(emberData, 4));
  emberGeo.computeBoundingSphere();

  const emberUniforms = {
    uTime: { value: 0 },
    uCometHead: { value: 0 },
    uFadeOut: { value: 0 },
    uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    uColor: { value: new THREE.Color(theme.garlandCore) },
  };
  const emberMat = new THREE.ShaderMaterial({
    uniforms: emberUniforms,
    vertexShader: EMBER_VERTEX,
    fragmentShader: EMBER_FRAGMENT,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
  });
  const emberPoints = new THREE.Points(emberGeo, emberMat);
  emberPoints.name = 'CometEmbers';
  emberPoints.frustumCulled = false;

  // 4. Tree-attached Ornaments Group
  const ornamentsGroup = new THREE.Group();
  ornamentsGroup.name = 'TreeOrnamentsGroup';

  // 4A. Luminous HDR Champagne-Gold 3D Wireframe Bells
  const bellTemplate = buildWireframeBellTemplate();
  const bellGeo = buildMergedWireframeOrnaments(treeData.ornamentAnchors.bells, bellTemplate, false);
  const bellUniforms = {
    uTime: { value: 0 },
    uSceneTime: { value: 14 },
    uSwayAmp: { value: 0.055 },
    uColor: { value: new THREE.Color(theme.bellColor) },
    uOpacity: { value: 0.95 },
    uHdrGain: { value: 1.85 },
  };
  const bellMat = new THREE.ShaderMaterial({
    uniforms: bellUniforms,
    vertexShader: WIRE_ORNAMENT_VERTEX,
    fragmentShader: WIRE_ORNAMENT_FRAGMENT,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
  });
  const bellLines = new THREE.LineSegments(bellGeo, bellMat);
  bellLines.name = 'WireframeGoldenBells';
  bellLines.frustumCulled = false;
  ornamentsGroup.add(bellLines);

  // 4B. Luminous HDR 6-Pointed Crystal Snowflakes
  const flakeTemplate = buildSnowflakeTemplate(0.24);
  const flakeGeo = buildMergedWireframeOrnaments(treeData.ornamentAnchors.snowflakes, flakeTemplate, true);
  const flakeUniforms = {
    uTime: { value: 0 },
    uSceneTime: { value: 14 },
    uSwayAmp: { value: 0.08 },
    uColor: { value: new THREE.Color(theme.snowflakeColor) },
    uOpacity: { value: 0.88 },
    uHdrGain: { value: 1.65 },
  };
  const flakeMat = new THREE.ShaderMaterial({
    uniforms: flakeUniforms,
    vertexShader: WIRE_ORNAMENT_VERTEX,
    fragmentShader: WIRE_ORNAMENT_FRAGMENT,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
  });
  const flakeLines = new THREE.LineSegments(flakeGeo, flakeMat);
  flakeLines.name = 'CrystalSnowflakes';
  flakeLines.frustumCulled = false;
  ornamentsGroup.add(flakeLines);

  // 4C. Glossy Miniature Baubles + Gold Hanging Caps
  const baubleAnchors = treeData.ornamentAnchors.baubles;
  const bCount = baubleAnchors.length;
  const baubleSphereGeo = new THREE.SphereGeometry(0.11, 20, 16);
  const baubleColors = new Float32Array(bCount * 3);
  const baubleAppear = new Float32Array(bCount * 2);
  const baubleSeeds = new Float32Array(bCount);

  const tmpColor = new THREE.Color();
  const dummyMat = new THREE.Matrix4();
  const capMat = new THREE.Matrix4();
  const qId = new THREE.Quaternion();
  const sVec = new THREE.Vector3();

  const baubleUniforms = {
    uTime: { value: 0 },
    uSceneTime: { value: 14 },
    uRimColor: { value: new THREE.Color(theme.starGlow) },
  };
  const baubleMaterial = new THREE.ShaderMaterial({
    uniforms: baubleUniforms,
    vertexShader: BAUBLE_VERTEX,
    fragmentShader: BAUBLE_FRAGMENT,
    transparent: true,
    depthWrite: true,
    depthTest: true,
  });

  const baubleMesh = new THREE.InstancedMesh(baubleSphereGeo, baubleMaterial, bCount);
  baubleMesh.name = 'GlossyBaubles';
  baubleMesh.frustumCulled = false;

  const capGeo = new THREE.CylinderGeometry(0.025, 0.034, 0.044, 10);
  const capColors = new Float32Array(bCount * 3);
  const goldCol = new THREE.Color(theme.bellColor);

  for (let i = 0; i < bCount; i++) {
    const a = baubleAnchors[i];
    const paletteHex = theme.baubleColors[a.colorIndex % theme.baubleColors.length];
    tmpColor.setHex(paletteHex);
    baubleColors[i * 3] = tmpColor.r;
    baubleColors[i * 3 + 1] = tmpColor.g;
    baubleColors[i * 3 + 2] = tmpColor.b;

    capColors[i * 3] = goldCol.r;
    capColors[i * 3 + 1] = goldCol.g;
    capColors[i * 3 + 2] = goldCol.b;

    baubleAppear[i * 2] = a.appearStart;
    baubleAppear[i * 2 + 1] = a.appearEnd;
    baubleSeeds[i] = a.seed;

    sVec.setScalar(a.scale);
    dummyMat.compose(a.position, qId, sVec);
    baubleMesh.setMatrixAt(i, dummyMat);
  }
  baubleMesh.instanceMatrix.needsUpdate = true;
  baubleSphereGeo.setAttribute('aBaubleColor', new THREE.InstancedBufferAttribute(baubleColors, 3));
  baubleSphereGeo.setAttribute('aAppearRange', new THREE.InstancedBufferAttribute(baubleAppear, 2));
  baubleSphereGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(baubleSeeds, 1));

  capGeo.setAttribute('aBaubleColor', new THREE.InstancedBufferAttribute(capColors, 3));
  capGeo.setAttribute('aAppearRange', new THREE.InstancedBufferAttribute(baubleAppear, 2));
  capGeo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(baubleSeeds, 1));

  const capMesh = new THREE.InstancedMesh(capGeo, baubleMaterial, bCount);
  capMesh.name = 'BaubleCaps';
  capMesh.frustumCulled = false;
  for (let i = 0; i < bCount; i++) {
    const a = baubleAnchors[i];
    const capPos = a.position.clone();
    capPos.y += 0.106 * a.scale;
    sVec.setScalar(a.scale);
    capMat.compose(capPos, qId, sVec);
    capMesh.setMatrixAt(i, capMat);
  }
  capMesh.instanceMatrix.needsUpdate = true;

  ornamentsGroup.add(baubleMesh, capMesh);

  const _rotAxis = new THREE.Vector3(0, 1, 0);

  function update(visualTime, animState, camera, dpr = Math.min(window.devicePixelRatio || 1, 2)) {
    starGroup.position.copy(animState.starWorldPos);
    if (animState.starInTreeFrame) {
      starGroup.position.applyAxisAngle(_rotAxis, animState.treeRotationY);
    }

    starMesh.scale.setScalar(animState.starScale);

    if (animState.starMode === 'apex') {
      starMesh.rotation.set(
        Math.sin(visualTime * 0.7) * 0.06,
        Math.sin(visualTime * 0.45) * 0.28,
        Math.sin(visualTime * 0.55) * 0.03
      );
    } else {
      starMesh.rotation.set(
        Math.sin(visualTime * 1.9) * 0.22,
        visualTime * 1.65,
        Math.sin(visualTime * 2.3) * 0.28
      );
    }

    starUniforms.uTime.value = visualTime;
    burstUniforms.uTime.value = visualTime;
    burstUniforms.uIntensity.value = animState.starBurstIntensity;
    starburstMesh.scale.setScalar(0.88 + 0.18 * animState.starBurstIntensity);
    if (camera) {
      starburstMesh.quaternion.copy(camera.quaternion);
    }

    const cs = animState.cometState;
    emberPoints.visible = cs.fadeOut > 0.002;
    emberUniforms.uTime.value = visualTime;
    emberUniforms.uCometHead.value = cs.head;
    emberUniforms.uFadeOut.value = cs.fadeOut;
    emberUniforms.uPixelRatio.value = dpr;

    const st = animState.sceneTime;
    const anyOrnaments = st > 7.55;
    ornamentsGroup.visible = anyOrnaments;
    if (anyOrnaments) {
      bellUniforms.uTime.value = visualTime;
      bellUniforms.uSceneTime.value = st;
      flakeUniforms.uTime.value = visualTime;
      flakeUniforms.uSceneTime.value = st;
      baubleUniforms.uTime.value = visualTime;
      baubleUniforms.uSceneTime.value = st;
    }
  }

  function setTheme(nextTheme) {
    starUniforms.uStarColor.value.setHex(nextTheme.starColor);
    starUniforms.uStarGlow.value.setHex(nextTheme.starGlow);
    burstUniforms.uStarColor.value.setHex(nextTheme.starColor);
    burstUniforms.uStarGlow.value.setHex(nextTheme.starGlow);
    emberUniforms.uColor.value.setHex(nextTheme.garlandCore);
    bellUniforms.uColor.value.setHex(nextTheme.bellColor);
    flakeUniforms.uColor.value.setHex(nextTheme.snowflakeColor);
    baubleUniforms.uRimColor.value.setHex(nextTheme.starGlow);

    const colorAttr = baubleSphereGeo.getAttribute('aBaubleColor');
    for (let i = 0; i < bCount; i++) {
      const hex = nextTheme.baubleColors[baubleAnchors[i].colorIndex % nextTheme.baubleColors.length];
      tmpColor.setHex(hex);
      colorAttr.setXYZ(i, tmpColor.r, tmpColor.g, tmpColor.b);
    }
    colorAttr.needsUpdate = true;

    const capAttr = capGeo.getAttribute('aBaubleColor');
    goldCol.setHex(nextTheme.bellColor);
    for (let i = 0; i < bCount; i++) {
      capAttr.setXYZ(i, goldCol.r, goldCol.g, goldCol.b);
    }
    capAttr.needsUpdate = true;
  }

  function dispose() {
    starGeo.dispose();
    starMat.dispose();
    burstGeo.dispose();
    burstMat.dispose();
    emberGeo.dispose();
    emberMat.dispose();
    bellGeo.dispose();
    bellMat.dispose();
    flakeGeo.dispose();
    flakeMat.dispose();
    baubleSphereGeo.dispose();
    capGeo.dispose();
    baubleMaterial.dispose();
  }

  return {
    starGroup,
    emberPoints,
    ornamentsGroup,
    update,
    setTheme,
    dispose,
  };
}
