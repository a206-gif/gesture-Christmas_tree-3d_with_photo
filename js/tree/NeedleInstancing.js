/**
 * js/tree/NeedleInstancing.js
 * Upgraded Layer 2: Translucent Crystalline Ice-Frost 3D Spruce Needles.
 *
 * Keeps all 126,000 physical 3D needles razor-sharp under HDR UnrealBloom while adding:
 *   - Wrapped internal starlight subsurface translucency (removes "matte gray CG" look!) *   - Delicate prismatic diamond micro-sparkles along sharp ice needle facets
 *   - Calibrated HDR specular peaks (> 1.15) ONLY on glistening ice tips so outer boughs
 *     glow like spun crystal without ever losing individual needle geometry clarity.
 */

import * as THREE from 'three';

function buildSpruceNeedleTuftGeometry() {
  const needleSpecs = [
    { tip: new THREE.Vector3(0.08, 1.00, 0.11), baseRadius: 0.066, roll: 0.20 },
    { tip: new THREE.Vector3(0.42, 0.85, -0.22), baseRadius: 0.058, roll: 1.35 },
    { tip: new THREE.Vector3(-0.39, 0.76, -0.24), baseRadius: 0.054, roll: 2.55 },
  ];

  const trisPerNeedle = 3;
  const totalVerts = needleSpecs.length * trisPerNeedle * 3;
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

    const ring = [];
    for (let k = 0; k < 3; k++) {
      const ang = roll + (k / 3) * Math.PI * 2;
      ring.push(
        new THREE.Vector3(
          (uVec.x * Math.cos(ang) + vVec.x * Math.sin(ang)) * baseRadius,
          (uVec.y * Math.cos(ang) + vVec.y * Math.sin(ang)) * baseRadius,
          (uVec.z * Math.cos(ang) + vVec.z * Math.sin(ang)) * baseRadius
        )
      );
    }

    for (let k = 0; k < 3; k++) {
      const a = ring[k];
      const b = ring[(k + 1) % 3];
      const c = tip;

      e1.subVectors(b, a);
      e2.subVectors(c, a);
      faceN.crossVectors(e1, e2).normalize();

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

    vec3 localPos = position * eased;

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

    // Key moonlight + upper sky fill + aurora backlight
    vec3 keyDir = normalize(vec3(0.42, 0.74, 0.56));
    vec3 fillDir = normalize(vec3(-0.62, 0.45, 0.32));
    vec3 rimDir = normalize(vec3(-0.35, 0.58, -0.74));

    // Wrapped diffuse lighting for translucent frosted ice crystals (softer, less plastic)
    float ndlKey = clamp((dot(N, keyDir) + 0.35) / 1.35, 0.0, 1.0);
    float ndlFill = max(dot(N, fillDir), 0.0);
    float ndlRim = max(dot(N, rimDir), 0.0);
    float hemi = 0.5 + 0.5 * N.y;

    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.1);

    float hNorm = vMeta.x;
    float radial = vMeta.y;
    float clusterTip = vMeta.z;
    float seed = vMeta.w;

    // Internal celestial starlight radiating outward from central tree axis through needles!
    vec3 fromAxis = normalize(vec3(vWorldPos.x, 0.08, vWorldPos.z) + vec3(0.0001));
    float backScatter = pow(max(dot(V, -fromAxis), 0.0), 2.2) * (1.0 - radial * 0.65);
    float innerWarmth = exp(-radial * 2.15) * (0.48 + 0.35 * sin(hNorm * 14.0 + seed * 6.28));

    // Color progression: deep sapphire-ice shadow -> silvery glacier -> diamond frost tips
    vec3 baseToMid = mix(uNeedleCore, uNeedleMid, clamp(radial * 0.62 + vNeedleTip * 0.52, 0.0, 1.0));
    float frostMask = clamp(vNeedleTip * 0.72 + clusterTip * 0.32 + smoothstep(0.20, 0.88, N.y) * 0.24, 0.0, 1.0);
    vec3 albedo = mix(baseToMid, uNeedleTip, frostMask * 0.85);

    // Rich sculptural depth contrast (outer sprays crisp & luminous, inner recesses deep sapphire-silver)
    float canopyAO = mix(0.34, 0.94, clamp(radial * 0.74 + hNorm * 0.16 + vNeedleTip * 0.18, 0.0, 1.0));

    // Sharp crystalline facet specular + selective HDR diamond micro-sparkle (triggers pinpoint bloom!)
    vec3 H = normalize(keyDir + V);
    float spec = pow(max(dot(N, H), 0.0), 42.0) * (0.35 + 0.78 * vNeedleTip);

    float glintPhase = seed * 57.0 + uTime * (1.6 + seed * 1.4) + dot(vWorldPos, vec3(1.9, 2.3, 1.7));
    float glintWave = 0.5 + 0.5 * sin(glintPhase);
    float iceSparkle = pow(glintWave, 14.0) * vNeedleTip * (0.65 + 0.65 * radial);

    // Subtle iridescent crystal prism tint on rare high-angle glints (glacier cyan / soft ice-violet)
    vec3 prismTint = mix(uNeedleTip, mix(vec3(0.75, 0.96, 1.0), vec3(0.98, 0.86, 1.0), fract(seed * 9.3)), 0.38);

    // Soft HDR glow pulse while needles unfurl during animation
    float birthPulse = smoothstep(0.0, 0.45, vEased) * (1.0 - smoothstep(0.65, 1.0, vEased)) * 0.85;

    // Keep base needle body under bloom threshold (< 0.72) so every needle stays 4K razor-sharp!
    vec3 col = albedo * canopyAO * (0.20 + 0.54 * ndlKey + 0.18 * ndlFill + 0.16 * hemi);
    // Translucent internal starlight core glow
    col += mix(uAuroraAccent, uNeedleTip, 0.68) * (innerWarmth * 0.36 + backScatter * 0.26);
    col += uAuroraAccent * ndlRim * 0.18 * canopyAO;
    // Silky icy Fresnel edge
    col += uNeedleRim * fresnel * (0.36 + 0.34 * vNeedleTip);
    // Selective HDR sparkle peaks (> 1.1) that catch creamy UnrealBloom!
    col += prismTint * (spec * 0.95 + iceSparkle * 1.85 + birthPulse);

    gl_FragColor = vec4(col, 1.0);
  }
`;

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
