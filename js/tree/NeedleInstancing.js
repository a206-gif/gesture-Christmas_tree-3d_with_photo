/**
 * js/tree/NeedleInstancing.js
 * Layer 2: Instanced 3D Spruce Needle Geometry.
 *
 * Each instance is a genuine 3-needle miniature 3D spruce tuft composed of three
 * physically distinct, sharp-pointed triangular-prism needles radiating in 3D space.
 * No billboard cards, no plastic planes, no blurry particle fog:
 *   - 42,000 instances x 3 needles = 126,000 individual 3D needles
 *   - 9 triangles per tuft = ~378,000 triangles in 1 single InstancedMesh draw call
 *   - Writes to depth buffer (depthWrite: true) so front needles genuinely occlude
 *     rear branches, rear stardust, and the back half of the spiral garland.
 */

import * as THREE from 'three';

/**
 * Builds a single 3-needle 3D faceted spruce tuft BufferGeometry.
 * Local +Y is the primary outward growth direction of the tuft.
 */
function buildSpruceNeedleTuftGeometry() {
  // Three asymmetric 3D needles fanning from origin (0,0,0) to sharp pointed tips
  const needleSpecs = [
    // Primary forward-outward needle
    { tip: new THREE.Vector3(0.08, 1.00, 0.11), baseRadius: 0.068, roll: 0.20 },
    // Right-flanking upper needle
    { tip: new THREE.Vector3(0.42, 0.85, -0.22), baseRadius: 0.060, roll: 1.35 },
    // Left-flanking lower needle
    { tip: new THREE.Vector3(-0.39, 0.76, -0.24), baseRadius: 0.056, roll: 2.55 },
  ];

  const trisPerNeedle = 3;
  const totalVerts = needleSpecs.length * trisPerNeedle * 3; // 27 vertices, 9 triangles
  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const tipFactors = new Float32Array(totalVerts);

  let ptr = 0;
  let tipPtr = 0;

  const axis = new THREE.Vector3();
  const ref = new THREE.Vector3();
  const uVec = new THREE.Vector3();
  const vVec = new THREE.Vector3();
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const faceN = new THREE.Vector3();

  for (let n = 0; n < needleSpecs.length; n++) {
    const { tip, baseRadius, roll } = needleSpecs[n];
    axis.copy(tip).normalize();
    ref.set(Math.abs(axis.x) < 0.85 ? 1 : 0, Math.abs(axis.x) < 0.85 ? 0 : 1, 0);
    uVec.crossVectors(axis, ref).normalize();
    vVec.crossVectors(axis, uVec).normalize();

    // 3 base vertices forming a crisp 3D triangular needle cross-section
    const ring = [];
    for (let k = 0; k < 3; k++) {
      const ang = roll + (k / 3) * Math.PI * 2;
      const vx = (uVec.x * Math.cos(ang) + vVec.x * Math.sin(ang)) * baseRadius;
      const vy = (uVec.y * Math.cos(ang) + vVec.y * Math.sin(ang)) * baseRadius;
      const vz = (uVec.z * Math.cos(ang) + vVec.z * Math.sin(ang)) * baseRadius;
      ring.push(new THREE.Vector3(vx, vy, vz));
    }

    // 3 sharp crystalline side facets converging cleanly to the needle point
    for (let k = 0; k < 3; k++) {
      const a = ring[k];
      const b = ring[(k + 1) % 3];
      const c = tip;

      e1.subVectors(b, a);
      e2.subVectors(c, a);
      faceN.crossVectors(e1, e2).normalize();

      // Ensure outward normal points away from needle center axis
      const midX = (a.x + b.x) * 0.5;
      const midY = (a.y + b.y) * 0.5;
      const midZ = (a.z + b.z) * 0.5;
      if (faceN.x * midX + faceN.y * midY + faceN.z * midZ < 0) {
        faceN.negate();
      }

      const verts = [a, b, c];
      const tips = [0.0, 0.0, 1.0];

      for (let v = 0; v < 3; v++) {
        positions[ptr] = verts[v].x;
        positions[ptr + 1] = verts[v].y;
        positions[ptr + 2] = verts[v].z;

        normals[ptr] = faceN.x;
        normals[ptr + 1] = faceN.y;
        normals[ptr + 2] = faceN.z;

        tipFactors[tipPtr++] = tips[v];
        ptr += 3;
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute('aNeedleTip', new THREE.BufferAttribute(tipFactors, 1));
  geometry.computeBoundingSphere();
  return geometry;
}

const NEEDLE_VERTEX_SHADER = /* glsl */ `
  attribute float aNeedleTip;
  attribute vec2 aGrowthRange;
  attribute vec4 aNeedleMeta; // x = heightNorm, y = radialNorm, z = tipFactor, w = seed

  uniform float uTime;
  uniform float uGrowth;

  varying vec3 vNormalWorld;
  varying vec3 vWorldPos;
  varying float vNeedleTip;
  varying float vEased;
  varying vec4 vMeta;

  void main() {
    float span = max(0.0001, aGrowthRange.y - aGrowthRange.x);
    float rawGrow = clamp((uGrowth - aGrowthRange.x) / span, 0.0, 1.0);
    float eased = 1.0 - pow(1.0 - rawGrow, 3.0);

    vEased = eased;
    vNeedleTip = aNeedleTip;
    vMeta = aNeedleMeta;

    // Scale tuft smoothly out from its twig socket; zero-area collapse before growth
    vec3 localPos = position * eased;

    // Subtle organic needle tip flutter when breeze blows
    float flutter = aNeedleTip * aNeedleMeta.y * 0.032 * eased;
    float phase = uTime * 1.65 + aNeedleMeta.w * 6.28318 + aNeedleMeta.x * 7.5;
    localPos.x += sin(phase) * flutter;
    localPos.z += cos(phase * 1.17) * flutter;

    vec4 worldPos = modelMatrix * instanceMatrix * vec4(localPos, 1.0);
    vWorldPos = worldPos.xyz;

    mat3 instMat3 = mat3(instanceMatrix);
    vNormalWorld = normalize(mat3(modelMatrix) * (instMat3 * normal));

    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const NEEDLE_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uNeedleCore;
  uniform vec3 uNeedleMid;
  uniform vec3 uNeedleTip;
  uniform vec3 uNeedleRim;
  uniform vec3 uAuroraAccent;
  uniform float uTime;

  varying vec3 vNormalWorld;
  varying vec3 vWorldPos;
  varying float vNeedleTip;
  varying float vEased;
  varying vec4 vMeta;

  void main() {
    if (vEased <= 0.005) {
      discard;
    }

    vec3 N = normalize(vNormalWorld);
    if (!gl_FrontFacing) N = -N;
    vec3 V = normalize(cameraPosition - vWorldPos);

    // Dual-light studio/polar night shading for crisp 3D needle readability
    vec3 keyDir = normalize(vec3(0.42, 0.74, 0.56));
    vec3 fillDir = normalize(vec3(-0.62, 0.45, 0.32));
    vec3 rimDir = normalize(vec3(-0.35, 0.58, -0.74));

    float ndlKey = max(dot(N, keyDir), 0.0);
    float ndlFill = max(dot(N, fillDir), 0.0);
    float ndlRim = max(dot(N, rimDir), 0.0);
    float hemi = 0.5 + 0.5 * N.y;

    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.3);

    float hNorm = vMeta.x;
    float radial = vMeta.y;
    float clusterTip = vMeta.z;
    float seed = vMeta.w;

    // Color progression from deep interior frosted silver-blue to diamond-white needle tips
    vec3 baseToMid = mix(uNeedleCore, uNeedleMid, clamp(radial * 0.72 + vNeedleTip * 0.48, 0.0, 1.0));
    float frostMask = clamp(vNeedleTip * 0.68 + clusterTip * 0.34 + smoothstep(0.25, 0.9, N.y) * 0.22, 0.0, 1.0);
    vec3 albedo = mix(baseToMid, uNeedleTip, frostMask * 0.82);

    // Volumetric canopy ambient occlusion: inner crown darker, outer bough sprays luminous
    float canopyAO = mix(0.40, 1.04, clamp(radial * 0.78 + hNorm * 0.18 + vNeedleTip * 0.16, 0.0, 1.0));

    // Ice-crystal facet specular reflection + delicate crystalline micro-glint
    vec3 H = normalize(keyDir + V);
    float spec = pow(max(dot(N, H), 0.0), 36.0) * (0.30 + 0.55 * vNeedleTip);
    float glintWave = 0.5 + 0.5 * sin(seed * 41.0 + uTime * 2.1 + vWorldPos.x * 2.3);
    float iceSparkle = pow(glintWave, 10.0) * vNeedleTip * radial * 0.42;

    // Soft bloom flash right as needle emerges during animation
    float birthPulse = smoothstep(0.0, 0.45, vEased) * (1.0 - smoothstep(0.65, 1.0, vEased)) * 0.35;

    vec3 col = albedo * canopyAO * (0.28 + 0.64 * ndlKey + 0.24 * ndlFill + 0.22 * hemi);
    col += uAuroraAccent * ndlRim * 0.18 * canopyAO;
    col += uNeedleRim * fresnel * (0.34 + 0.24 * vNeedleTip);
    col += uNeedleTip * (spec + iceSparkle + birthPulse);

    gl_FragColor = vec4(col, 1.0);
  }
`;

/**
 * Creates Layer 2: Instanced 3D Needle Mesh.
 */
export function createNeedleLayer(treeData, theme) {
  const baseGeo = buildSpruceNeedleTuftGeometry();
  const count = treeData.needles.count;

  baseGeo.setAttribute('aGrowthRange', new THREE.InstancedBufferAttribute(treeData.needles.growthRanges, 2));
  baseGeo.setAttribute('aNeedleMeta', new THREE.InstancedBufferAttribute(treeData.needles.meta, 4));

  const uniforms = {
    uTime: { value: 0 },
    uGrowth: { value: 1.0 },
    uNeedleCore: { value: new THREE.Color(theme.needleCore) },
    uNeedleMid: { value: new THREE.Color(theme.needleMid) },
    uNeedleTip: { value: new THREE.Color(theme.needleTip) },
    uNeedleRim: { value: new THREE.Color(theme.needleRim) },
    uAuroraAccent: { value: new THREE.Color(theme.auroraAccent) },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: NEEDLE_VERTEX_SHADER,
    fragmentShader: NEEDLE_FRAGMENT_SHADER,
    side: THREE.DoubleSide,
    depthWrite: true,
    depthTest: true,
  });

  const mesh = new THREE.InstancedMesh(baseGeo, material, count);
  mesh.name = 'Layer2_NeedleInstancing';
  mesh.instanceMatrix.array.set(treeData.needles.matrices);
  mesh.instanceMatrix.needsUpdate = true;
  mesh.frustumCulled = false;

  const trisPerTuft = 9;
  const physicalNeedleCount = count * treeData.config.needlesPerTuft;
  function update(time, growthProgress) {
    uniforms.uTime.value = time;
    uniforms.uGrowth.value = growthProgress;
  }

  function setTheme(nextTheme) {
    uniforms.uNeedleCore.value.setHex(nextTheme.needleCore);
    uniforms.uNeedleMid.value.setHex(nextTheme.needleMid);
    uniforms.uNeedleTip.value.setHex(nextTheme.needleTip);
    uniforms.uNeedleRim.value.setHex(nextTheme.needleRim);
    uniforms.uAuroraAccent.value.setHex(nextTheme.auroraAccent);
  }

  function dispose() {
    baseGeo.dispose();
    material.dispose();
  }

  return {
    mesh,
    update,
    setTheme,
    dispose,
    instanceCount: count,
    physicalNeedleCount,
    triangleCount: count * trisPerTuft,
  };
}
