/**
 * js/tree/BranchGeometry.js
 * Upgraded Cinema-HDR Branch & Highlight Layers:
 *   - Layer 1: Merged 3D Branch Geometry (Trunk + Primary + Secondary + Tertiary Twigs)
 *              with luminous inner starlight core scatter (eliminates stark dark center pole)
 *              and frosted glacial-silver Fresnel sheen.
 *   - Layer 4: HDR Branch Highlights (crisp crystalline frost filaments + HDR diamond micro-glints
 *              calibrated to trigger subtle selective UnrealBloom without blurring twigs).
 */

import * as THREE from 'three';

const TWO_PI = Math.PI * 2;
const RADIAL_SEGMENTS_BY_LEVEL = [12, 6, 5, 4];

function buildMergedBranchGeometry(branches, treeHeight) {
  let totalVertices = 0;
  let totalIndices = 0;

  for (let i = 0; i < branches.length; i++) {    const br = branches[i];
    const radialSegs = RADIAL_SEGMENTS_BY_LEVEL[br.level] || 4;
    const rings = br.points.length;
    totalVertices += rings * (radialSegs + 1);
    totalIndices += (rings - 1) * radialSegs * 6;
  }

  const positions = new Float32Array(totalVertices * 3);
  const normals = new Float32Array(totalVertices * 3);
  const spinePositions = new Float32Array(totalVertices * 3);
  const parentBases = new Float32Array(totalVertices * 3);
  const branchUs = new Float32Array(totalVertices);
  const growthRanges = new Float32Array(totalVertices * 2);
  const branchMeta = new Float32Array(totalVertices * 4);
  const indices = new Uint32Array(totalIndices);

  let vOffset = 0;
  let iOffset = 0;
  const ringNormal = new THREE.Vector3();

  for (let b = 0; b < branches.length; b++) {
    const br = branches[b];
    const radialSegs = RADIAL_SEGMENTS_BY_LEVEL[br.level] || 4;
    const rings = br.points.length;
    const stride = radialSegs + 1;
    const baseVertex = vOffset;
    const origin = br.points[0];

    for (let r = 0; r < rings; r++) {
      const p = br.points[r];
      const frame = br.frames[r];
      const baseRadius = br.radii[r];
      const u = br.uVals[r];
      const hNorm = Math.min(1, Math.max(0, p.y / treeHeight));
      const radialDist = Math.min(1, Math.hypot(p.x, p.z) / Math.max(0.35, 4.1 * (1.0 - hNorm * 0.92)));

      for (let s = 0; s <= radialSegs; s++) {
        const theta = (s / radialSegs) * TWO_PI;
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);

        let barkMod = 1.0;
        if (br.level === 0) {
          barkMod = 1.0 + 0.065 * Math.sin(theta * 5.0 + u * 22.0) + 0.035 * Math.cos(theta * 3.0 - u * 14.0);
        } else if (br.level === 1) {
          barkMod = 1.0 + 0.04 * Math.sin(theta * 3.0 + u * 12.0 + br.seed * 6.28);
        }

        const rad = baseRadius * barkMod;
        ringNormal
          .copy(frame.n)
          .multiplyScalar(cosT)
          .addScaledVector(frame.b, sinT)
          .normalize();

        const v3 = vOffset * 3;
        positions[v3] = p.x + ringNormal.x * rad;
        positions[v3 + 1] = p.y + ringNormal.y * rad;
        positions[v3 + 2] = p.z + ringNormal.z * rad;

        normals[v3] = ringNormal.x;
        normals[v3 + 1] = ringNormal.y;
        normals[v3 + 2] = ringNormal.z;

        spinePositions[v3] = p.x;
        spinePositions[v3 + 1] = p.y;
        spinePositions[v3 + 2] = p.z;

        parentBases[v3] = origin.x;
        parentBases[v3 + 1] = origin.y;
        parentBases[v3 + 2] = origin.z;

        branchUs[vOffset] = u;

        const v2 = vOffset * 2;
        growthRanges[v2] = br.growthStart;
        growthRanges[v2 + 1] = br.growthEnd;

        const v4 = vOffset * 4;
        branchMeta[v4] = br.level;
        branchMeta[v4 + 1] = hNorm;
        branchMeta[v4 + 2] = radialDist;
        branchMeta[v4 + 3] = br.seed;

        vOffset++;
      }
    }

    for (let r = 0; r < rings - 1; r++) {
      for (let s = 0; s < radialSegs; s++) {
        const a = baseVertex + r * stride + s;
        const bIdx = a + 1;
        const c = baseVertex + (r + 1) * stride + s;
        const d = c + 1;

        indices[iOffset++] = a;
        indices[iOffset++] = c;
        indices[iOffset++] = bIdx;

        indices[iOffset++] = bIdx;
        indices[iOffset++] = c;
        indices[iOffset++] = d;
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute('aSpinePos', new THREE.BufferAttribute(spinePositions, 3));
  geometry.setAttribute('aParentBase', new THREE.BufferAttribute(parentBases, 3));
  geometry.setAttribute('aBranchU', new THREE.BufferAttribute(branchUs, 1));
  geometry.setAttribute('aGrowthRange', new THREE.BufferAttribute(growthRanges, 2));
  geometry.setAttribute('aBranchMeta', new THREE.BufferAttribute(branchMeta, 4));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeBoundingSphere();

  return {
    geometry,
    triangleCount: totalIndices / 3,
  };
}

const BRANCH_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aSpinePos;
  attribute vec3 aParentBase;
  attribute float aBranchU;
  attribute vec2 aGrowthRange;
  attribute vec4 aBranchMeta;

  uniform float uTime;
  uniform float uGrowth;

  varying vec3 vNormalWorld;
  varying vec3 vWorldPos;
  varying float vBranchU;
  varying float vEased;
  varying vec4 vMeta;

  void main() {
    float span = max(0.0001, aGrowthRange.y - aGrowthRange.x);
    float rawGrow = clamp((uGrowth - aGrowthRange.x) / span, 0.0, 1.0);
    float eased = 1.0 - pow(1.0 - rawGrow, 3.0);

    vBranchU = aBranchU;
    vEased = eased;
    vMeta = aBranchMeta;

    vec3 pos = position;
    vec3 radialOffset = position - aSpinePos;

    if (eased <= 0.001) {
      pos = aParentBase;
    } else {
      float tipTaper = smoothstep(eased + 0.015, max(0.0, eased - 0.14), aBranchU);
      float baseExpand = smoothstep(0.0, 0.22, eased);
      float radScale = baseExpand * tipTaper;

      float swayStrength = aBranchMeta.x * aBranchMeta.z * aBranchU * 0.0085;
      float phase = uTime * 1.25 + aBranchMeta.w * 6.28318 + aSpinePos.y * 0.65;
      vec3 sway = vec3(sin(phase), 0.35 * cos(phase * 1.3), cos(phase * 0.9)) * swayStrength;

      pos = aSpinePos + radialOffset * radScale + sway;
    }

    vec4 worldPosition = modelMatrix * vec4(pos, 1.0);
    vWorldPos = worldPosition.xyz;
    vNormalWorld = normalize(mat3(modelMatrix) * normal);

    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const BRANCH_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uTrunkDark;
  uniform vec3 uTrunkLight;
  uniform vec3 uBranchBase;
  uniform vec3 uBranchFrost;
  uniform vec3 uAuroraAccent;
  uniform float uDebugMode;

  varying vec3 vNormalWorld;
  varying vec3 vWorldPos;
  varying float vBranchU;
  varying float vEased;
  varying vec4 vMeta;

  void main() {
    if (vEased <= 0.002 || vBranchU > vEased) {
      discard;
    }

    vec3 N = normalize(vNormalWorld);
    vec3 V = normalize(cameraPosition - vWorldPos);

    vec3 keyDir = normalize(vec3(0.45, 0.72, 0.55));
    vec3 rimDir = normalize(vec3(-0.65, 0.52, -0.55));

    float ndlKey = max(dot(N, keyDir), 0.0);
    float ndlRim = max(dot(N, rimDir), 0.0);
    float hemi = 0.5 + 0.5 * N.y;
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.3);

    float level = vMeta.x;
    float hNorm = vMeta.y;
    float radial = vMeta.z;
    float seed = vMeta.w;

    vec3 col;

    if (uDebugMode > 0.5) {
      vec3 cTrunk = vec3(0.76, 0.79, 0.86);
      vec3 cPrim  = vec3(0.30, 0.68, 0.98);
      vec3 cSec   = vec3(0.28, 0.92, 0.82);
      vec3 cTwig  = vec3(1.00, 0.86, 0.58);

      vec3 baseDebug = cTrunk;
      if (level > 0.5 && level < 1.5) baseDebug = cPrim;
      else if (level >= 1.5 && level < 2.5) baseDebug = cSec;
      else if (level >= 2.5) baseDebug = cTwig;

      col = baseDebug * (0.36 + 0.68 * ndlKey + 0.20 * hemi) + vec3(0.22) * fresnel;
    } else {
      // Luminous frosted silver-crystal trunk & boughs (no harsh black pole!)
      float barkRipple = 0.5 + 0.5 * sin(vBranchU * 48.0 + seed * 31.4 + vWorldPos.y * 9.0);
      vec3 trunkCol = mix(uTrunkLight * 0.72, uBranchFrost * 0.86, 0.32 + 0.36 * barkRipple + 0.26 * hNorm);
      vec3 branchCol = mix(uBranchBase * 0.92, uBranchFrost, clamp(level * 0.28 + vBranchU * 0.34 + radial * 0.22, 0.0, 1.0));
      vec3 baseAlbedo = level < 0.5 ? trunkCol : branchCol;

      // Soft crystalline depth shading with radiant inner starlight core scatter
      float depthShade = mix(0.56, 1.02, clamp(radial * 0.62 + hNorm * 0.24 + level * 0.14, 0.0, 1.0));
      float innerCoreScatter = (1.0 - radial) * (0.28 + 0.22 * hNorm);

      float frostTop = smoothstep(0.10, 0.82, N.y) * (0.32 + 0.50 * clamp(level / 3.0, 0.0, 1.0));
      vec3 frostedAlbedo = mix(baseAlbedo, uBranchFrost, frostTop);

      vec3 H = normalize(keyDir + V);
      float spec = pow(max(dot(N, H), 0.0), 30.0) * (0.26 + 0.42 * radial);

      // Luminous HDR growing bud flare during tree assembly animation
      float tipGlow = smoothstep(0.15, 0.0, vEased - vBranchU) * (1.0 - smoothstep(0.94, 1.0, vEased));

      col = frostedAlbedo * depthShade * (0.28 + 0.58 * ndlKey + 0.24 * hemi);
      col += mix(uAuroraAccent, uBranchFrost, 0.62) * innerCoreScatter * 0.52;
      col += uAuroraAccent * ndlRim * 0.22 * depthShade;
      col += uBranchFrost * (fresnel * 0.44 + spec + tipGlow * 1.15);
    }

    gl_FragColor = vec4(col, 1.0);
  }
`;

// -----------------------------------------------------------------------------
// LAYER 4: HDR BRANCH FROST HIGHLIGHTS (Filaments + Diamond Ice Glints)
// -----------------------------------------------------------------------------
const FROST_LINE_VERTEX = /* glsl */ `
  attribute vec2 aGrowthRange;
  attribute vec2 aLineMeta;

  uniform float uTime;
  uniform float uGrowth;

  varying float vAlpha;
  varying float vShimmer;

  void main() {
    float span = max(0.0001, aGrowthRange.y - aGrowthRange.x);
    float rawGrow = clamp((uGrowth - aGrowthRange.x) / span, 0.0, 1.0);
    float eased = 1.0 - pow(1.0 - rawGrow, 3.0);

    float visible = smoothstep(aLineMeta.x - 0.05, aLineMeta.x + 0.08, eased);
    vAlpha = visible * (0.24 + 0.76 * aLineMeta.x);

    float wave = 0.5 + 0.5 * sin(aLineMeta.y * 6.28318 + uTime * 1.65);
    vShimmer = 0.65 + 0.45 * pow(wave, 3.0);

    vec3 pos = position;
    float phase = uTime * 1.25 + aLineMeta.y * 6.28318 + position.y * 0.65;
    pos += vec3(sin(phase), 0.35 * cos(phase * 1.3), cos(phase * 0.9)) * (0.022 * aLineMeta.x);

    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const FROST_LINE_FRAGMENT = /* glsl */ `
  uniform vec3 uHighlightColor;
  uniform float uOpacity;

  varying float vAlpha;
  varying float vShimmer;

  void main() {
    if (vAlpha <= 0.01) discard;
    // Calibrated HDR push on twig crest tips for delicate outer silhouette bloom
    gl_FragColor = vec4(uHighlightColor * (1.28 * vShimmer), vAlpha * uOpacity);
  }
`;

const GLINT_VERTEX = /* glsl */ `
  attribute vec2 aGrowthRange;
  attribute vec4 aGlintMeta;

  uniform float uTime;
  uniform float uGrowth;
  uniform float uPixelRatio;

  varying float vAlpha;
  varying float vSpark;
  varying float vSeed;

  void main() {
    float span = max(0.0001, aGrowthRange.y - aGrowthRange.x);
    float rawGrow = clamp((uGrowth - aGrowthRange.x) / span, 0.0, 1.0);
    float eased = 1.0 - pow(1.0 - rawGrow, 3.0);

    float wave = 0.5 + 0.5 * sin(aGlintMeta.z * 6.28318 + uTime * (1.35 + aGlintMeta.z * 2.1));
    float spark = 0.16 + 0.84 * pow(wave, 7.0);
    vSpark = spark;
    vSeed = aGlintMeta.z;
    vAlpha = eased * (0.28 + 0.72 * aGlintMeta.x) * spark;

    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float size = aGlintMeta.y * (0.85 + 1.15 * spark) * uPixelRatio * (22.0 / max(1.0, -mvPos.z));
    gl_PointSize = clamp(size * step(0.01, eased), 0.0, 12.0 * uPixelRatio);
  }
`;

const GLINT_FRAGMENT = /* glsl */ `
  uniform vec3 uHighlightColor;
  uniform float uIntensity;

  varying float vAlpha;
  varying float vSpark;
  varying float vSeed;

  void main() {
    if (vAlpha <= 0.01) discard;
    vec2 p = gl_PointCoord - 0.5;
    float d = length(p) * 2.0;
    if (d > 1.0) discard;

    float core = exp(-d * d * 10.0);
    float crossRay = exp(-abs(p.x) * 24.0) * exp(-abs(p.y) * 4.5) +
                     exp(-abs(p.y) * 24.0) * exp(-abs(p.x) * 4.5);
    float mask = core + crossRay * 0.52 * vSpark;

    // Subtle diamond prism dispersion on brightest ice-crystal glints
    vec3 prism = mix(vec3(0.86, 0.96, 1.0), vec3(1.0, 0.90, 0.98), step(0.82, vSeed) * 0.45);
    vec3 hdrCol = uHighlightColor * prism * (1.25 + 1.35 * vSpark);

    gl_FragColor = vec4(hdrCol, clamp(mask * vAlpha * uIntensity, 0.0, 0.95));
  }
`;

export function createBranchLayers(treeData, theme) {
  const { geometry, triangleCount } = buildMergedBranchGeometry(treeData.branches, treeData.config.height);

  const branchUniforms = {
    uTime: { value: 0 },
    uGrowth: { value: 1.0 },
    uTrunkDark: { value: new THREE.Color(theme.trunkDark) },
    uTrunkLight: { value: new THREE.Color(theme.trunkLight) },
    uBranchBase: { value: new THREE.Color(theme.branchBase) },
    uBranchFrost: { value: new THREE.Color(theme.branchFrost) },
    uAuroraAccent: { value: new THREE.Color(theme.auroraAccent) },
    uDebugMode: { value: 0.0 },
  };

  const branchMaterial = new THREE.ShaderMaterial({
    uniforms: branchUniforms,
    vertexShader: BRANCH_VERTEX_SHADER,
    fragmentShader: BRANCH_FRAGMENT_SHADER,
    side: THREE.DoubleSide,
    depthWrite: true,
    depthTest: true,
  });

  const branchMesh = new THREE.Mesh(geometry, branchMaterial);
  branchMesh.name = 'Layer1_BranchGeometry';
  branchMesh.frustumCulled = false;

  // Layer 4A: Outer Frosted Twig Edge Filaments
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.BufferAttribute(treeData.highlights.segmentPositions, 3));
  lineGeo.setAttribute('aGrowthRange', new THREE.BufferAttribute(treeData.highlights.segmentGrowth, 2));
  lineGeo.setAttribute('aLineMeta', new THREE.BufferAttribute(treeData.highlights.segmentMeta, 2));
  lineGeo.computeBoundingSphere();

  const lineUniforms = {
    uTime: { value: 0 },
    uGrowth: { value: 1.0 },
    uHighlightColor: { value: new THREE.Color(theme.highlightColor) },
    uOpacity: { value: 0.36 },
  };

  const lineMaterial = new THREE.ShaderMaterial({
    uniforms: lineUniforms,
    vertexShader: FROST_LINE_VERTEX,
    fragmentShader: FROST_LINE_FRAGMENT,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
  });

  const frostLines = new THREE.LineSegments(lineGeo, lineMaterial);
  frostLines.name = 'Layer4A_FrostFilaments';
  frostLines.frustumCulled = false;

  // Layer 4B: HDR Outer Tip Ice Micro-Glints
  const glintGeo = new THREE.BufferGeometry();
  glintGeo.setAttribute('position', new THREE.BufferAttribute(treeData.highlights.glintPositions, 3));
  glintGeo.setAttribute('aGrowthRange', new THREE.BufferAttribute(treeData.highlights.glintGrowth, 2));
  glintGeo.setAttribute('aGlintMeta', new THREE.BufferAttribute(treeData.highlights.glintMeta, 4));
  glintGeo.computeBoundingSphere();

  const glintUniforms = {
    uTime: { value: 0 },
    uGrowth: { value: 1.0 },
    uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    uHighlightColor: { value: new THREE.Color(theme.highlightColor) },
    uIntensity: { value: 0.72 },
  };

  const glintMaterial = new THREE.ShaderMaterial({
    uniforms: glintUniforms,
    vertexShader: GLINT_VERTEX,
    fragmentShader: GLINT_FRAGMENT,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
  });

  const glintPoints = new THREE.Points(glintGeo, glintMaterial);
  glintPoints.name = 'Layer4B_TipGlints';
  glintPoints.frustumCulled = false;

  const highlightGroup = new THREE.Group();
  highlightGroup.name = 'Layer4_BranchHighlights';
  highlightGroup.add(frostLines, glintPoints);

  function update(time, growthProgress, dpr = Math.min(window.devicePixelRatio || 1, 2)) {
    branchUniforms.uTime.value = time;
    branchUniforms.uGrowth.value = growthProgress;
    lineUniforms.uTime.value = time;
    lineUniforms.uGrowth.value = growthProgress;
    glintUniforms.uTime.value = time;
    glintUniforms.uGrowth.value = growthProgress;
    glintUniforms.uPixelRatio.value = dpr;
  }

  function setTheme(nextTheme) {
    branchUniforms.uTrunkDark.value.setHex(nextTheme.trunkDark);
    branchUniforms.uTrunkLight.value.setHex(nextTheme.trunkLight);
    branchUniforms.uBranchBase.value.setHex(nextTheme.branchBase);
    branchUniforms.uBranchFrost.value.setHex(nextTheme.branchFrost);
    branchUniforms.uAuroraAccent.value.setHex(nextTheme.auroraAccent);
    lineUniforms.uHighlightColor.value.setHex(nextTheme.highlightColor);
    glintUniforms.uHighlightColor.value.setHex(nextTheme.highlightColor);
  }

  function setDebugMode(enabled) {
    branchUniforms.uDebugMode.value = enabled ? 1.0 : 0.0;
  }

  function dispose() {
    geometry.dispose();
    branchMaterial.dispose();
    lineGeo.dispose();
    lineMaterial.dispose();
    glintGeo.dispose();
    glintMaterial.dispose();
  }

  return {
    branchMesh,
    highlightGroup,
    update,
    setTheme,
    setDebugMode,
    dispose,
    triangleCount,
  };
}
