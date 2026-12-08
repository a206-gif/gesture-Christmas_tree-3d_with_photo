/**
 * js/tree/SpiralGarland.js
 * Upgraded Cinema-HDR Layer 5: Luminous Optical Energy Spiral Garland + HDR Comet Trail.
 *
 * Calibrated for HalfFloat HDR + UnrealBloomPass:
 *   - Slimmer razor-sharp HDR core filament (luminance ~ 1.8 - 3.0) produces buttery
 *     cinema halation around the spiral ribbon while preserving true 3D branch occlusion. *   - Soft optical ice-halo sleeve + 340 travelling HDR 4-point starlight sparks.
 */

import * as THREE from 'three';
import { TREE_CONFIG } from './TreeGenerator.js';

const TWO_PI = Math.PI * 2;
const SPIRAL_TURNS = 7.65;
const SPIRAL_THETA_START = -0.32 * Math.PI;

export function getSpiralPoint(u, treeConfig = TREE_CONFIG, out = new THREE.Vector3()) {
  const clamped = Math.max(0, Math.min(1, u));
  const H = treeConfig.height;
  const Rbase = treeConfig.baseRadius;

  const theta = SPIRAL_THETA_START + clamped * SPIRAL_TURNS * TWO_PI;
  const y = 0.28 + Math.pow(clamped, 0.95) * (H - 0.42);
  const envR = Rbase * 1.075 * Math.pow(Math.max(0, 1.0 - clamped), 0.915) + 0.055 * (1.0 - clamped);
  const organicWave = 1.0 + 0.02 * Math.sin(clamped * 22.0);
  const r = envR * organicWave;

  return out.set(Math.cos(theta) * r, y, Math.sin(theta) * r);
}

const _cometCurveCache = new WeakMap();

function getCometCurve(treeConfig) {
  let curve = _cometCurveCache.get(treeConfig);
  if (!curve) {
    const startSpiral = getSpiralPoint(0.0, treeConfig, new THREE.Vector3());
    const spiralAhead = getSpiralPoint(0.02, treeConfig, new THREE.Vector3());
    const entryTangent = spiralAhead.clone().sub(startSpiral).normalize();

    const p0 = new THREE.Vector3(-0.75, 1.35, 4.35);
    const p1 = new THREE.Vector3(-0.12, 3.05, 3.85);
    const p2 = new THREE.Vector3(-6.75, 3.45, 2.15);
    const p3 = new THREE.Vector3(-3.85, 1.45, 3.95);
    const p4 = startSpiral.clone().addScaledVector(entryTangent, -1.65);
    p4.y = Math.max(0.32, p4.y);
    const p5 = startSpiral.clone();

    curve = new THREE.CatmullRomCurve3([p0, p1, p2, p3, p4, p5], false, 'centripetal', 0.5);
    _cometCurveCache.set(treeConfig, curve);
  }
  return curve;
}

export function getCometPoint(u, treeConfig = TREE_CONFIG, out = new THREE.Vector3()) {
  const curve = getCometCurve(treeConfig);
  return out.copy(curve.getPoint(Math.max(0, Math.min(1, u))));
}

function buildCurveTubeGeometry(points, radialSegs, radiusFn) {
  const segCount = points.length - 1;
  const stride = radialSegs + 1;
  const totalVerts = (segCount + 1) * stride;
  const totalIndices = segCount * radialSegs * 6;

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const curveUs = new Float32Array(totalVerts);
  const indices = new Uint32Array(totalIndices);

  const tangents = new Array(segCount + 1);
  for (let i = 0; i <= segCount; i++) {
    const t = new THREE.Vector3();
    if (i === 0) t.subVectors(points[1], points[0]);
    else if (i === segCount) t.subVectors(points[segCount], points[segCount - 1]);
    else t.subVectors(points[i + 1], points[i - 1]);
    t.normalize();
    tangents[i] = t;
  }

  let prevN = new THREE.Vector3().crossVectors(tangents[0], new THREE.Vector3(0, 1, 0));
  if (prevN.lengthSq() < 1e-6) prevN.set(1, 0, 0);
  prevN.normalize();

  let vPtr = 0;
  const ringN = new THREE.Vector3();

  for (let i = 0; i <= segCount; i++) {
    const u = i / segCount;
    const t = tangents[i];
    const n = prevN.clone().addScaledVector(t, -prevN.dot(t));
    if (n.lengthSq() < 1e-8) n.set(1, 0, 0);
    n.normalize();
    const b = new THREE.Vector3().crossVectors(t, n).normalize();
    prevN = n;

    const rad = radiusFn(u);
    const p = points[i];

    for (let s = 0; s <= radialSegs; s++) {
      const ang = (s / radialSegs) * TWO_PI;
      ringN.copy(n).multiplyScalar(Math.cos(ang)).addScaledVector(b, Math.sin(ang)).normalize();

      positions[vPtr * 3] = p.x + ringN.x * rad;
      positions[vPtr * 3 + 1] = p.y + ringN.y * rad;
      positions[vPtr * 3 + 2] = p.z + ringN.z * rad;

      normals[vPtr * 3] = ringN.x;
      normals[vPtr * 3 + 1] = ringN.y;
      normals[vPtr * 3 + 2] = ringN.z;

      curveUs[vPtr] = u;
      vPtr++;
    }
  }

  let iPtr = 0;
  for (let i = 0; i < segCount; i++) {
    for (let s = 0; s < radialSegs; s++) {
      const a = i * stride + s;
      const b = a + 1;
      const c = (i + 1) * stride + s;
      const d = c + 1;
      indices[iPtr++] = a;
      indices[iPtr++] = c;
      indices[iPtr++] = b;
      indices[iPtr++] = b;
      indices[iPtr++] = c;
      indices[iPtr++] = d;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('aCurveU', new THREE.BufferAttribute(curveUs, 1));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.computeBoundingSphere();
  return geo;
}

const GARLAND_VERTEX = /* glsl */ `
  attribute float aCurveU;

  varying float vU;
  varying vec3 vNormalWorld;
  varying vec3 vWorldPos;

  void main() {
    vU = aCurveU;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const GARLAND_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uProgress;
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uFalloffPow;
  uniform float uHeadGlow;
  uniform float uHdrGain;

  varying float vU;
  varying vec3 vNormalWorld;
  varying vec3 vWorldPos;

  void main() {
    if (uProgress <= 0.001 || vU > uProgress) discard;

    vec3 N = normalize(vNormalWorld);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float facing = pow(max(abs(dot(N, V)), 0.0), uFalloffPow);

    float startFade = smoothstep(0.0, 0.035, vU);
    float apexFade = 1.0 - smoothstep(0.96, 1.0, vU) * 0.40;
    float headFade = smoothstep(uProgress, max(0.0, uProgress - 0.015), vU);
    float headSpark = exp(-max(0.0, uProgress - vU) * 38.0) * uHeadGlow * step(uProgress, 0.995);

    // Silky luminous starlight waves gliding along the spiral ribbon
    float pulse1 = pow(0.5 + 0.5 * sin(vU * 44.0 - uTime * 2.4), 6.0);
    float pulse2 = pow(0.5 + 0.5 * sin(vU * 21.0 + uTime * 1.4), 4.0);
    float energy = (0.88 + 0.65 * pulse1 + 0.26 * pulse2 + headSpark) * uHdrGain;

    float alpha = facing * startFade * apexFade * headFade * uOpacity;
    gl_FragColor = vec4(uColor * energy, clamp(alpha, 0.0, 0.96));
  }
`;

const BEAD_VERTEX = /* glsl */ `
  attribute float aBeadU;
  attribute float aSeed;

  uniform float uTime;
  uniform float uProgress;
  uniform float uPixelRatio;

  varying float vAlpha;
  varying float vSpark;

  void main() {
    float vis = step(aBeadU, uProgress) * smoothstep(0.01, 0.06, aBeadU);
    float wave = 0.5 + 0.5 * sin(aBeadU * 36.0 - uTime * 2.9 + aSeed * 6.28318);
    float shimmer = pow(wave, 5.0);
    vSpark = shimmer;

    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float size = (2.2 + 4.4 * shimmer) * (26.0 / max(1.5, -mvPos.z)) * uPixelRatio * vis;
    gl_PointSize = clamp(size, 0.0, 18.0 * uPixelRatio);
    vAlpha = vis * (0.28 + 0.72 * shimmer);
  }
`;

const BEAD_FRAGMENT = /* glsl */ `
  uniform vec3 uBeadColor;

  varying float vAlpha;
  varying float vSpark;

  void main() {
    if (vAlpha <= 0.01) discard;
    vec2 p = gl_PointCoord - 0.5;
    float r = length(p) * 2.0;
    if (r > 1.0) discard;

    float core = exp(-r * r * 9.5);
    float crossRay = exp(-abs(p.x) * 22.0) * exp(-abs(p.y) * 4.0) +
                     exp(-abs(p.y) * 22.0) * exp(-abs(p.x) * 4.0);
    float mask = core + crossRay * 0.65;
    // HDR peak for crisp optical sparkle bloom along the spiral
    gl_FragColor = vec4(uBeadColor * (1.55 + 1.45 * vSpark), clamp(mask * vAlpha * 0.92, 0.0, 0.96));
  }
`;

const COMET_FRAGMENT = /* glsl */ `
  uniform float uCometHead;
  uniform float uCometTail;
  uniform float uFadeOut;
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uFalloffPow;
  uniform float uHdrGain;

  varying float vU;
  varying vec3 vNormalWorld;
  varying vec3 vWorldPos;

  void main() {
    if (uFadeOut <= 0.002 || vU > uCometHead || vU < uCometTail) discard;

    float span = max(0.001, uCometHead - uCometTail);
    float rel = clamp((vU - uCometTail) / span, 0.0, 1.0);
    float tailProfile = pow(rel, 1.55) * smoothstep(1.0, 0.96, rel);

    vec3 N = normalize(vNormalWorld);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float facing = pow(max(abs(dot(N, V)), 0.0), uFalloffPow);

    float alpha = tailProfile * facing * uOpacity * uFadeOut;
    gl_FragColor = vec4(uColor * (0.95 + 1.15 * rel) * uHdrGain, clamp(alpha, 0.0, 0.96));
  }
`;

export function createSpiralGarland(treeConfig = TREE_CONFIG, theme) {
  const group = new THREE.Group();
  group.name = 'Layer5_SpiralGarland';

  const spiralSamples = 640;
  const spiralPoints = [];
  for (let i = 0; i <= spiralSamples; i++) {
    spiralPoints.push(getSpiralPoint(i / spiralSamples, treeConfig, new THREE.Vector3()));
  }

  // 1. Slim HDR optical core filament (blooms into velvety cinema light ribbon!)
  const coreGeo = buildCurveTubeGeometry(spiralPoints, 6, (u) => 0.020 * (1.0 - 0.52 * u) + 0.005);
  const coreUniforms = {
    uTime: { value: 0 },
    uProgress: { value: 1.0 },
    uColor: { value: new THREE.Color(theme.garlandCore) },
    uOpacity: { value: 0.96 },
    uFalloffPow: { value: 0.52 },
    uHeadGlow: { value: 1.45 },
    uHdrGain: { value: 1.95 },
  };
  const coreMat = new THREE.ShaderMaterial({
    uniforms: coreUniforms,
    vertexShader: GARLAND_VERTEX,
    fragmentShader: GARLAND_FRAGMENT,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
  });
  const coreMesh = new THREE.Mesh(coreGeo, coreMat);
  coreMesh.name = 'SpiralGarland_Core';
  coreMesh.frustumCulled = false;

  // 2. Silky wide optical ice-blue aura around core
  const haloGeo = buildCurveTubeGeometry(spiralPoints, 6, (u) => 0.095 * (1.0 - 0.48 * u) + 0.024);
  const haloUniforms = {
    uTime: { value: 0 },
    uProgress: { value: 1.0 },
    uColor: { value: new THREE.Color(theme.garlandHalo) },
    uOpacity: { value: 0.42 },
    uFalloffPow: { value: 2.35 },
    uHeadGlow: { value: 1.8 },
    uHdrGain: { value: 1.15 },
  };
  const haloMat = new THREE.ShaderMaterial({
    uniforms: haloUniforms,
    vertexShader: GARLAND_VERTEX,
    fragmentShader: GARLAND_FRAGMENT,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
  });
  const haloMesh = new THREE.Mesh(haloGeo, haloMat);
  haloMesh.name = 'SpiralGarland_Halo';
  haloMesh.frustumCulled = false;

  // 3. Whisper-subtle translucent scatter behind dense branches
  const bleedUniforms = {
    uTime: { value: 0 },
    uProgress: { value: 1.0 },
    uColor: { value: new THREE.Color(theme.garlandHalo) },
    uOpacity: { value: 0.11 },
    uFalloffPow: { value: 1.4 },
    uHeadGlow: { value: 0.6 },
    uHdrGain: { value: 0.95 },
  };
  const bleedMat = new THREE.ShaderMaterial({
    uniforms: bleedUniforms,
    vertexShader: GARLAND_VERTEX,
    fragmentShader: GARLAND_FRAGMENT,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
  });
  const bleedMesh = new THREE.Mesh(coreGeo, bleedMat);
  bleedMesh.name = 'SpiralGarland_BackBleed';
  bleedMesh.frustumCulled = false;

  // 4. 340 Travelling HDR 4-Point Starlight Sparks
  const beadCount = 340;
  const beadPos = new Float32Array(beadCount * 3);
  const beadUs = new Float32Array(beadCount);
  const beadSeeds = new Float32Array(beadCount);
  const tmpPt = new THREE.Vector3();
  for (let i = 0; i < beadCount; i++) {
    const u = (i + 0.5) / beadCount;
    getSpiralPoint(u, treeConfig, tmpPt);
    beadPos[i * 3] = tmpPt.x;
    beadPos[i * 3 + 1] = tmpPt.y;
    beadPos[i * 3 + 2] = tmpPt.z;
    beadUs[i] = u;
    beadSeeds[i] = ((i * 7919) % 1000) / 1000;
  }
  const beadGeo = new THREE.BufferGeometry();
  beadGeo.setAttribute('position', new THREE.BufferAttribute(beadPos, 3));
  beadGeo.setAttribute('aBeadU', new THREE.BufferAttribute(beadUs, 1));
  beadGeo.setAttribute('aSeed', new THREE.BufferAttribute(beadSeeds, 1));
  beadGeo.computeBoundingSphere();

  const beadUniforms = {
    uTime: { value: 0 },
    uProgress: { value: 1.0 },
    uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    uBeadColor: { value: new THREE.Color(theme.garlandBead) },
  };
  const beadMat = new THREE.ShaderMaterial({
    uniforms: beadUniforms,
    vertexShader: BEAD_VERTEX,
    fragmentShader: BEAD_FRAGMENT,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
  });
  const beadPoints = new THREE.Points(beadGeo, beadMat);
  beadPoints.name = 'SpiralGarland_Beads';
  beadPoints.frustumCulled = false;

  group.add(bleedMesh, haloMesh, coreMesh, beadPoints);

  // 5. HDR Opening 0-2.45s Star Flight Comet Trail
  const cometGroup = new THREE.Group();
  cometGroup.name = 'OpeningCometTrail';

  const cometSamples = 180;
  const cometPoints = [];
  for (let i = 0; i <= cometSamples; i++) {
    cometPoints.push(getCometPoint(i / cometSamples, treeConfig, new THREE.Vector3()));
  }

  const cometCoreGeo = buildCurveTubeGeometry(cometPoints, 6, (u) => 0.020 + 0.012 * u);
  const cometHaloGeo = buildCurveTubeGeometry(cometPoints, 6, (u) => 0.095 + 0.045 * u);

  const cometCoreUniforms = {
    uCometHead: { value: 0.0 },
    uCometTail: { value: 0.0 },
    uFadeOut: { value: 0.0 },
    uColor: { value: new THREE.Color(theme.garlandCore) },
    uOpacity: { value: 0.96 },
    uFalloffPow: { value: 0.5 },
    uHdrGain: { value: 2.15 },
  };
  const cometHaloUniforms = {
    uCometHead: { value: 0.0 },
    uCometTail: { value: 0.0 },
    uFadeOut: { value: 0.0 },
    uColor: { value: new THREE.Color(theme.garlandHalo) },
    uOpacity: { value: 0.46 },
    uFalloffPow: { value: 2.1 },
    uHdrGain: { value: 1.25 },
  };

  const cometCoreMat = new THREE.ShaderMaterial({
    uniforms: cometCoreUniforms,
    vertexShader: GARLAND_VERTEX,
    fragmentShader: COMET_FRAGMENT,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
  });
  const cometHaloMat = new THREE.ShaderMaterial({
    uniforms: cometHaloUniforms,
    vertexShader: GARLAND_VERTEX,
    fragmentShader: COMET_FRAGMENT,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
  });

  const cometCoreMesh = new THREE.Mesh(cometCoreGeo, cometCoreMat);
  const cometHaloMesh = new THREE.Mesh(cometHaloGeo, cometHaloMat);
  cometCoreMesh.frustumCulled = false;
  cometHaloMesh.frustumCulled = false;
  cometGroup.add(cometHaloMesh, cometCoreMesh);

  function update(time, spiralProgress, cometState = null, dpr = Math.min(window.devicePixelRatio || 1, 2)) {
    coreUniforms.uTime.value = time;
    coreUniforms.uProgress.value = spiralProgress;
    haloUniforms.uTime.value = time;
    haloUniforms.uProgress.value = spiralProgress;
    bleedUniforms.uTime.value = time;
    bleedUniforms.uProgress.value = spiralProgress;
    beadUniforms.uTime.value = time;
    beadUniforms.uProgress.value = spiralProgress;
    beadUniforms.uPixelRatio.value = dpr;

    if (cometState) {
      cometGroup.visible = cometState.fadeOut > 0.002;
      cometCoreUniforms.uCometHead.value = cometState.head;
      cometCoreUniforms.uCometTail.value = cometState.tail;
      cometCoreUniforms.uFadeOut.value = cometState.fadeOut;
      cometHaloUniforms.uCometHead.value = cometState.head;
      cometHaloUniforms.uCometTail.value = cometState.tail;
      cometHaloUniforms.uFadeOut.value = cometState.fadeOut;
    } else {
      cometGroup.visible = false;
    }
  }

  function setTheme(nextTheme) {
    coreUniforms.uColor.value.setHex(nextTheme.garlandCore);
    haloUniforms.uColor.value.setHex(nextTheme.garlandHalo);
    bleedUniforms.uColor.value.setHex(nextTheme.garlandHalo);
    beadUniforms.uBeadColor.value.setHex(nextTheme.garlandBead);
    cometCoreUniforms.uColor.value.setHex(nextTheme.garlandCore);
    cometHaloUniforms.uColor.value.setHex(nextTheme.garlandHalo);
  }

  function dispose() {
    coreGeo.dispose();
    haloGeo.dispose();
    beadGeo.dispose();
    cometCoreGeo.dispose();
    cometHaloGeo.dispose();
    coreMat.dispose();
    haloMat.dispose();
    bleedMat.dispose();
    beadMat.dispose();
    cometCoreMat.dispose();
    cometHaloMat.dispose();
  }

  return {
    group,
    cometGroup,
    update,
    setTheme,
    dispose,
  };
}
