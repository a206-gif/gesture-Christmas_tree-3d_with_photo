/**
 * js/tree/TreeGenerator.js
 * Deterministic Procedural High-Detail 3D Spruce / Fir Tree Generator.
 *
 * Hierarchy:
 *   Level 0: Central tapered trunk with subtle organic S-sway and flared base
 *   Level 1: ~96 tiered primary boughs across 12 staggered whorls + apical crown shoots
 *   Level 2: ~384 alternating 3D-pitched secondary branches
 *   Level 3: ~1,980 forked 3D tertiary twigs forming natural feathered silhouette
 *
 * Also synthesizes deterministic anchor datasets for:
 *   - Layer 2: 42,000 instanced 3-needle spruce tufts (= 126,000 individual 3D needles)
 *   - Layer 3: 36,000 branch-anchored GPU stardust particles (strictly bound to skeleton)
 *   - Layer 4: Outer frosted twig tip filaments & 12,000 specular micro-glints
 *   - Ornaments: 3D anchors snapped to real outer branch tips (bells, snowflakes, baubles)
 *   - Inspect Targets: Real outer twig & bough coordinates for macro camera inspection
 */

import * as THREE from 'three';

const GOLDEN_ANGLE = 2.399963229728653; // ~137.508 deg
const TWO_PI = Math.PI * 2;

export const TREE_CONFIG = {
  seed: 20251225,
  height: 10.0,
  baseRadius: 4.05,
  needleInstanceTarget: 42000,
  needlesPerTuft: 3,
  stardustCount: 36000,
  highlightGlintTarget: 12000,
  whorlCounts: [10, 10, 9, 9, 9, 8, 8, 7, 7, 6, 5, 4],
  apicalShootCount: 4,
};

/**
 * Deterministic Mulberry32 PRNG.
 */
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

function randRange(rng, min, max) {
  return min + (max - min) * rng();
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Natural irregular alpine spruce radial envelope.
 */
function getCanopyRadiusFactor(h, azimuth) {
  const taper = Math.pow(Math.max(0.0, 1.0 - h), 0.91);
  // Subtle lower skirt grace without flat cut-off
  const skirt = h < 0.18 ? 0.94 + 0.08 * Math.sin((h / 0.18) * Math.PI * 0.65) : 1.0;
  // Gentle multi-lobe organic asymmetry so outline is never a sterile cone
  const organicLobes =
    1.0 +
    0.055 * Math.sin(azimuth * 3.0 + 0.65) +
    0.042 * Math.cos(azimuth * 5.0 - h * 4.5 + 1.1) +
    0.025 * Math.sin(azimuth * 7.0 + h * 7.0);
  return taper * skirt * organicLobes;
}

/**
 * Parallel-transport (Bishop) frames along a 3D polyline to eliminate tube twist.
 */
function computeFrames(points) {
  const count = points.length;
  const frames = new Array(count);
  const tangents = new Array(count);

  for (let i = 0; i < count; i++) {
    const t = new THREE.Vector3();
    if (i === 0) {
      t.subVectors(points[1], points[0]);
    } else if (i === count - 1) {
      t.subVectors(points[count - 1], points[count - 2]);
    } else {
      t.subVectors(points[i + 1], points[i - 1]);
    }
    if (t.lengthSq() < 1e-10) {
      t.set(0, 1, 0);
    } else {
      t.normalize();
    }
    tangents[i] = t;
  }

  const ref = Math.abs(tangents[0].y) < 0.92 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  let prevN = new THREE.Vector3().crossVectors(tangents[0], ref).normalize();
  let prevB = new THREE.Vector3().crossVectors(tangents[0], prevN).normalize();
  frames[0] = { t: tangents[0], n: prevN.clone(), b: prevB.clone() };

  for (let i = 1; i < count; i++) {
    const t = tangents[i];
    // Project previous normal orthogonal to current tangent
    const n = prevN.clone().addScaledVector(t, -prevN.dot(t));
    if (n.lengthSq() < 1e-8) {
      const alt = Math.abs(t.y) < 0.92 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
      n.crossVectors(t, alt);
    }
    n.normalize();
    const b = new THREE.Vector3().crossVectors(t, n).normalize();
    frames[i] = { t, n, b };
    prevN = n;
    prevB = b;
  }

  return frames;
}

/**
 * Sample position, frame, and radius smoothly at fractional parameter u in [0, 1].
 */
function sampleBranchAt(branch, u) {
  const n = branch.points.length - 1;
  const clampedU = clamp(u, 0, 1);
  const scaled = clampedU * n;
  const idx = Math.min(Math.floor(scaled), n - 1);
  const frac = scaled - idx;

  const pos = new THREE.Vector3().lerpVectors(branch.points[idx], branch.points[idx + 1], frac);
  const f0 = branch.frames[idx];
  const f1 = branch.frames[idx + 1];

  const t = new THREE.Vector3().lerpVectors(f0.t, f1.t, frac).normalize();
  const nVec = new THREE.Vector3().lerpVectors(f0.n, f1.n, frac);
  nVec.addScaledVector(t, -nVec.dot(t));
  if (nVec.lengthSq() < 1e-8) {
    nVec.copy(f0.n);
  } else {
    nVec.normalize();
  }
  const b = new THREE.Vector3().crossVectors(t, nVec).normalize();
  const radius = THREE.MathUtils.lerp(branch.radii[idx], branch.radii[idx + 1], frac);

  return { pos, t, n: nVec, b, radius };
}

/**
 * Generates a full procedural 3D spruce tree dataset.
 */
export function generateSpruceTree(overrides = {}) {
  const config = { ...TREE_CONFIG, ...overrides };
  const rng = createRng(config.seed);
  const H = config.height;
  const Rbase = config.baseRadius;

  const branches = [];
  let nextId = 0;

  // ---------------------------------------------------------------------------
  // 1. CENTRAL TRUNK (Level 0)
  // ---------------------------------------------------------------------------
  const trunkSegs = 28;
  const trunkPoints = [];
  const trunkRadii = [];
  const trunkUs = [];

  for (let i = 0; i <= trunkSegs; i++) {
    const u = i / trunkSegs;
    const envelope = Math.sin(u * Math.PI); // 0 at base & apex so star aligns cleanly
    const swayX = 0.048 * Math.sin(u * Math.PI * 1.45) * envelope;
    const swayZ = 0.036 * Math.sin(u * Math.PI * 1.9 + 0.8) * envelope;
    trunkPoints.push(new THREE.Vector3(swayX, u * H, swayZ));
    // Natural buttress flare near base tapering to delicate leader tip
    const r = 0.23 * Math.pow(1.0 - u, 0.88) + 0.014 + 0.095 * Math.exp(-u * 17.5);
    trunkRadii.push(r);
    trunkUs.push(u);
  }

  const trunk = {
    id: nextId++,
    level: 0,
    parentId: -1,
    whorlIndex: -1,
    heightNorm: 0.5,
    azimuth: 0,
    length: H,
    radiusStart: trunkRadii[0],
    radiusEnd: trunkRadii[trunkSegs],
    growthStart: 0.0,
    growthEnd: 0.78,
    seed: rng(),
    points: trunkPoints,
    frames: computeFrames(trunkPoints),
    radii: trunkRadii,
    uVals: trunkUs,
  };
  branches.push(trunk);

  const primaryBranches = [];
  const secondaryBranches = [];
  const tertiaryTwigs = [];

  // ---------------------------------------------------------------------------
  // 2. PRIMARY BOUGHS (Level 1 — 12 Staggered Whorls + Apical Crown Shoots)
  // ---------------------------------------------------------------------------
  const whorlCounts = config.whorlCounts;
  const numWhorls = whorlCounts.length;

  for (let w = 0; w < numWhorls; w++) {
    const count = whorlCounts[w];
    const hWhorl = 0.068 + (w / (numWhorls - 1)) * 0.862;
    const whorlAzOffset = w * GOLDEN_ANGLE + randRange(rng, -0.18, 0.18);

    for (let k = 0; k < count; k++) {
      // Stagger insertion height within whorl to prevent mechanical horizontal discs
      const h = clamp(hWhorl + randRange(rng, -0.024, 0.024), 0.052, 0.945);
      const az = whorlAzOffset + (k / count) * TWO_PI + randRange(rng, -0.24, 0.24);

      const trunkSample = sampleBranchAt(trunk, h);
      const envRadius = Rbase * getCanopyRadiusFactor(h, az);
      const length = Math.max(0.28, envRadius * randRange(rng, 0.84, 1.15));

      const dirRadial = new THREE.Vector3(Math.cos(az), 0, Math.sin(az));
      const dirSide = new THREE.Vector3(-Math.sin(az), 0, Math.cos(az));

      // Spruce bough gesture: lower boughs droop gracefully then upturn at tip; upper boughs ascend
      const droopAmp =
        h < 0.58
          ? -length * (0.24 * (1.0 - h * 1.18)) * randRange(rng, 0.78, 1.24)
          : -length * 0.04 * randRange(rng, 0.4, 1.1);
      const upturnAmp =
        h < 0.65
          ? length * (0.14 + 0.06 * h) * randRange(rng, 0.75, 1.25)
          : length * (0.26 + 0.36 * ((h - 0.65) / 0.35)) * randRange(rng, 0.85, 1.18);
      const lateralCurve = length * randRange(rng, -0.12, 0.12);
      const basePitch =
        h < 0.48
          ? randRange(rng, -0.22, -0.06)
          : h < 0.74
            ? randRange(rng, -0.04, 0.16)
            : randRange(rng, 0.18, 0.46);

      const segs = 8;
      const pts = [];
      const radii = [];
      const us = [];
      const rStart = Math.min(trunkSample.radius * 0.48, 0.022 + length * 0.0175);
      const rEnd = 0.0072;

      for (let s = 0; s <= segs; s++) {
        const u = s / segs;
        const reach = length * u;
        const yCurve =
          Math.sin(basePitch) * reach +
          droopAmp * Math.sin(u * Math.PI * 0.88) +
          upturnAmp * Math.pow(u, 2.35);
        const horizReach = Math.cos(basePitch * 0.55) * reach;
        const sideBend = lateralCurve * Math.sin(u * Math.PI * 1.1);

        const p = trunkSample.pos
          .clone()
          .addScaledVector(dirRadial, horizReach)
          .addScaledVector(dirSide, sideBend);
        p.y += yCurve;
        // Never allow lowest sweeping tips to sink below lake plane
        if (p.y < 0.14) p.y = 0.14 + (0.14 - p.y) * 0.18;

        pts.push(p);
        radii.push(THREE.MathUtils.lerp(rStart, rEnd, Math.pow(u, 0.76)));
        us.push(u);
      }

      const gStart = clamp(0.03 + h * 0.68 + randRange(rng, -0.018, 0.018), 0.02, 0.78);
      const gEnd = clamp(gStart + 0.15 + 0.03 * (1.0 - h), gStart + 0.08, 0.93);

      const primary = {
        id: nextId++,
        level: 1,
        parentId: trunk.id,
        whorlIndex: w,
        heightNorm: h,
        azimuth: az,
        length,
        radiusStart: rStart,
        radiusEnd: rEnd,
        growthStart: gStart,
        growthEnd: gEnd,
        seed: rng(),
        points: pts,
        frames: computeFrames(pts),
        radii,
        uVals: us,
      };
      branches.push(primary);
      primaryBranches.push(primary);
    }
  }

  // Fine apical leader crown shoots near the very top (h = 0.945..0.985)
  for (let a = 0; a < config.apicalShootCount; a++) {
    const h = 0.945 + (a / config.apicalShootCount) * 0.038;
    const az = a * GOLDEN_ANGLE + 0.5 + randRange(rng, -0.2, 0.2);
    const trunkSample = sampleBranchAt(trunk, h);
    const length = 0.34 * (1.0 - (h - 0.94) * 10.0) * randRange(rng, 0.85, 1.15);
    const dirRadial = new THREE.Vector3(Math.cos(az), 0, Math.sin(az));
    const segs = 5;
    const pts = [];
    const radii = [];
    const us = [];
    const rStart = 0.015;
    const rEnd = 0.004;

    for (let s = 0; s <= segs; s++) {
      const u = s / segs;
      const p = trunkSample.pos.clone().addScaledVector(dirRadial, length * u * 0.76);
      p.y += length * (0.48 * u + 0.24 * u * u);
      pts.push(p);
      radii.push(THREE.MathUtils.lerp(rStart, rEnd, u));
      us.push(u);
    }

    const gStart = clamp(0.68 + (h - 0.94) * 2.2, 0.66, 0.80);
    const apical = {
      id: nextId++,
      level: 1,
      parentId: trunk.id,
      whorlIndex: numWhorls,
      heightNorm: h,
      azimuth: az,
      length,
      radiusStart: rStart,
      radiusEnd: rEnd,
      growthStart: gStart,
      growthEnd: Math.min(0.95, gStart + 0.13),
      seed: rng(),
      points: pts,
      frames: computeFrames(pts),
      radii,
      uVals: us,
      isApical: true,
    };
    branches.push(apical);
    primaryBranches.push(apical);
  }

  // ---------------------------------------------------------------------------
  // 3. SECONDARY BRANCHES (Level 2 — 3D Alternating Feathered Sub-Branches)
  // ---------------------------------------------------------------------------
  const worldUp = new THREE.Vector3(0, 1, 0);

  for (let i = 0; i < primaryBranches.length; i++) {
    const prim = primaryBranches[i];
    if (prim.isApical) continue;

    const secCount = prim.heightNorm < 0.35 ? 5 : prim.heightNorm < 0.68 ? 4 : 3;
    const baseSide = rng() < 0.5 ? 1 : -1;

    for (let j = 0; j < secCount; j++) {
      const frac = secCount > 1 ? j / (secCount - 1) : 0.5;
      const uParent = clamp(0.20 + frac * 0.64 + randRange(rng, -0.045, 0.045), 0.16, 0.87);
      const sample = sampleBranchAt(prim, uParent);

      // Compute horizontal lateral axis relative to primary tangent
      const lateral = new THREE.Vector3().crossVectors(worldUp, sample.t);
      if (lateral.lengthSq() < 1e-6) {
        lateral.set(1, 0, 0);
      } else {
        lateral.normalize();
      }
      const localUp = new THREE.Vector3().crossVectors(sample.t, lateral).normalize();

      const side = (j % 2 === 0 ? 1 : -1) * baseSide;
      const splayAngle = randRange(rng, 0.58, 0.96) * side; // ~33 to 55 deg
      // Crucial: genuine 3D vertical elevation spread so secondary sprays have real thickness
      const pitchAngle = randRange(rng, -0.22, 0.28) + (prim.heightNorm > 0.6 ? 0.12 : 0.0);

      const dir = sample.t
        .clone()
        .multiplyScalar(Math.cos(splayAngle))
        .addScaledVector(lateral, Math.sin(splayAngle))
        .addScaledVector(localUp, Math.sin(pitchAngle))
        .normalize();

      // Taper secondary length toward primary bough tip to form classic spruce spray wedge
      const wedgeProfile = 0.48 * (1.0 - 0.55 * uParent) * (0.78 + 0.44 * Math.sin(uParent * Math.PI));
      const secLength = Math.max(0.18, prim.length * wedgeProfile * randRange(rng, 0.80, 1.20));

      const segs = 5;
      const pts = [];
      const radii = [];
      const us = [];
      const rStart = Math.max(0.006, sample.radius * 0.62);
      const rEnd = 0.0042;
      const secDroop = -secLength * (0.12 * (1.0 - prim.heightNorm * 0.85));
      const secUpturn = secLength * randRange(rng, 0.09, 0.18);
      const secCurve = secLength * randRange(rng, -0.10, 0.10) * side;

      for (let s = 0; s <= segs; s++) {
        const u = s / segs;
        const p = sample.pos
          .clone()
          .addScaledVector(dir, secLength * u)
          .addScaledVector(lateral, secCurve * Math.sin(u * Math.PI));
        p.y += secDroop * Math.sin(u * Math.PI * 0.85) + secUpturn * u * u;
        if (p.y < 0.13) p.y = 0.13;

        pts.push(p);
        radii.push(THREE.MathUtils.lerp(rStart, rEnd, Math.pow(u, 0.82)));
        us.push(u);
      }

      const parentReachTime = THREE.MathUtils.lerp(prim.growthStart, prim.growthEnd, uParent * 0.82);
      const gStart = clamp(parentReachTime + 0.025, 0.05, 0.86);
      const gEnd = clamp(gStart + 0.13, gStart + 0.06, 0.965);

      const sec = {
        id: nextId++,
        level: 2,
        parentId: prim.id,
        whorlIndex: prim.whorlIndex,
        heightNorm: clamp(sample.pos.y / H, 0, 1),
        azimuth: prim.azimuth + splayAngle * 0.4,
        length: secLength,
        radiusStart: rStart,
        radiusEnd: rEnd,
        growthStart: gStart,
        growthEnd: gEnd,
        seed: rng(),
        points: pts,
        frames: computeFrames(pts),
        radii,
        uVals: us,
      };
      branches.push(sec);
      secondaryBranches.push(sec);
    }
  }

  // ---------------------------------------------------------------------------
  // 4. TERTIARY FINE TWIGS (Level 3 — Feathered 3D Forked Shoots)
  // ---------------------------------------------------------------------------
  function spawnTwig(parent, uParent, sideSign, lengthScale) {
    const sample = sampleBranchAt(parent, uParent);
    const lateral = new THREE.Vector3().crossVectors(worldUp, sample.t);
    if (lateral.lengthSq() < 1e-6) {
      lateral.set(1, 0, 0);
    } else {
      lateral.normalize();
    }
    const localUp = new THREE.Vector3().crossVectors(sample.t, lateral).normalize();

    const splay = randRange(rng, 0.46, 0.90) * sideSign;
    // Deliberate 3D out-of-plane fan angle (-22 deg to +32 deg) so canopy has spatial volume
    const pitch = randRange(rng, -0.36, 0.52);

    const dir = sample.t
      .clone()
      .multiplyScalar(Math.cos(splay))
      .addScaledVector(lateral, Math.sin(splay))
      .addScaledVector(localUp, Math.sin(pitch))
      .normalize();

    const twigLen = clamp(
      parent.length * lengthScale * (1.0 - 0.42 * uParent) * randRange(rng, 0.78, 1.24),
      0.11,
      0.52
    );

    const segs = 3;
    const pts = [];
    const radii = [];
    const us = [];
    const rStart = clamp(sample.radius * 0.58, 0.0036, 0.011);
    const rEnd = 0.0016;
    const tipLift = twigLen * randRange(rng, 0.06, 0.16);

    for (let s = 0; s <= segs; s++) {
      const u = s / segs;
      const p = sample.pos.clone().addScaledVector(dir, twigLen * u);
      p.y += tipLift * u * u;
      if (p.y < 0.12) p.y = 0.12;
      pts.push(p);
      radii.push(THREE.MathUtils.lerp(rStart, rEnd, u));
      us.push(u);
    }

    const parentReach = THREE.MathUtils.lerp(parent.growthStart, parent.growthEnd, uParent * 0.85);
    const gStart = clamp(parentReach + 0.02, 0.08, 0.91);
    const gEnd = clamp(gStart + 0.10, gStart + 0.05, 0.985);

    const twig = {
      id: nextId++,
      level: 3,
      parentId: parent.id,
      whorlIndex: parent.whorlIndex,
      heightNorm: clamp(sample.pos.y / H, 0, 1),
      azimuth: parent.azimuth,
      length: twigLen,
      radiusStart: rStart,
      radiusEnd: rEnd,
      growthStart: gStart,
      growthEnd: gEnd,
      seed: rng(),
      points: pts,
      frames: computeFrames(pts),
      radii,
      uVals: us,
    };
    branches.push(twig);
    tertiaryTwigs.push(twig);
  }

  // Spawn twigs along every secondary branch
  for (let i = 0; i < secondaryBranches.length; i++) {
    const sec = secondaryBranches[i];
    const twigCount = sec.heightNorm < 0.40 ? 5 : sec.heightNorm < 0.72 ? 4 : 3;
    const baseSide = rng() < 0.5 ? 1 : -1;
    for (let j = 0; j < twigCount; j++) {
      const frac = twigCount > 1 ? j / (twigCount - 1) : 0.5;
      const uParent = clamp(0.18 + frac * 0.74 + randRange(rng, -0.05, 0.05), 0.14, 0.94);
      const side = (j % 2 === 0 ? 1 : -1) * baseSide;
      spawnTwig(sec, uParent, side, 0.46);
    }
  }

  // Also spawn distal crown twigs on outer half of primary branches & apical shoots
  for (let i = 0; i < primaryBranches.length; i++) {
    const prim = primaryBranches[i];
    const count = prim.isApical ? 2 : prim.heightNorm < 0.75 ? 3 : 2;
    const baseSide = rng() < 0.5 ? 1 : -1;
    for (let j = 0; j < count; j++) {
      const uParent = prim.isApical
        ? clamp(0.35 + j * 0.42, 0.25, 0.90)
        : clamp(0.58 + (j / Math.max(1, count - 1)) * 0.34 + randRange(rng, -0.04, 0.04), 0.52, 0.95);
      const side = (j % 2 === 0 ? 1 : -1) * baseSide;
      spawnTwig(prim, uParent, side, prim.isApical ? 0.55 : 0.24);
    }
  }

  // ---------------------------------------------------------------------------
  // 5. NEEDLE CLUSTER INSTANCING TRANSFORMS (Layer 2 — 42,000 3-Needle Tufts)
  // ---------------------------------------------------------------------------
  const needleHosts = [];
  let totalNeedleWeight = 0;

  for (let i = 0; i < branches.length; i++) {
    const br = branches[i];
    if (br.level === 0) continue; // Trunk has bark, not needles
    const uMin = br.level === 1 ? (br.isApical ? 0.10 : 0.42) : br.level === 2 ? 0.14 : 0.05;
    const usableLen = br.length * (1.0 - uMin);
    // Weight favors fine twigs and outer secondary foliage sprays
    const densityMult = br.level === 3 ? 1.55 : br.level === 2 ? 1.05 : br.isApical ? 1.8 : 0.65;
    const weight = usableLen * densityMult;
    needleHosts.push({ branch: br, uMin, weight });
    totalNeedleWeight += weight;
  }

  const maxNeedles = config.needleInstanceTarget;
  const needleMatrices = new Float32Array(maxNeedles * 16);
  const needleGrowthRanges = new Float32Array(maxNeedles * 2);
  const needleMeta = new Float32Array(maxNeedles * 4);
  let needleCount = 0;

  const dummyMat = new THREE.Matrix4();
  const dummyQuat = new THREE.Quaternion();
  const dummyScale = new THREE.Vector3();
  const yAxis = new THREE.Vector3(0, 1, 0);
  const needleDir = new THREE.Vector3();
  const radialOut = new THREE.Vector3();

  for (let i = 0; i < needleHosts.length && needleCount < maxNeedles; i++) {
    const { branch, uMin, weight } = needleHosts[i];
    const desired = Math.max(4, Math.round((weight / totalNeedleWeight) * maxNeedles));
    const countForHost = Math.min(desired, maxNeedles - needleCount);
    const phiOffset = branch.seed * TWO_PI;

    for (let k = 0; k < countForHost; k++) {
      const frac = countForHost > 1 ? k / (countForHost - 1) : 0.8;
      const u = clamp(uMin + frac * (1.0 - uMin), 0.02, 0.995);
      const sample = sampleBranchAt(branch, u);

      // Authentic spruce bottlebrush helical phyllotaxis around twig axis
      const phi = phiOffset + k * GOLDEN_ANGLE + randRange(rng, -0.18, 0.18);
      radialOut
        .copy(sample.n)
        .multiplyScalar(Math.cos(phi))
        .addScaledVector(sample.b, Math.sin(phi))
        .normalize();

      // Forward-swept angle along shoot (~42 deg along shaft, tighter ~24 deg at apical bud)
      const isApicalTip = u > 0.90;
      const forwardBias = isApicalTip ? randRange(rng, 0.68, 0.88) : randRange(rng, 0.45, 0.72);
      needleDir
        .copy(sample.t)
        .multiplyScalar(forwardBias)
        .addScaledVector(radialOut, Math.sqrt(Math.max(0.05, 1.0 - forwardBias * forwardBias)))
        .normalize();

      // Subtle upward phototropism on upper face of shoots
      needleDir.y += 0.10;
      needleDir.normalize();

      dummyQuat.setFromUnitVectors(yAxis, needleDir);
      // Slight axial roll around needle growth axis for natural cluster asymmetry
      const rollQuat = new THREE.Quaternion().setFromAxisAngle(needleDir, randRange(rng, 0, TWO_PI));
      dummyQuat.premultiply(rollQuat);

      const hNorm = clamp(sample.pos.y / H, 0, 1);
      const horizDist = Math.hypot(sample.pos.x, sample.pos.z);
      const envR = Math.max(0.25, Rbase * Math.pow(Math.max(0.02, 1.0 - hNorm), 0.91));
      const radialNorm = clamp(horizDist / envR, 0, 1.15);

      const sizeBase = (0.115 + 0.055 * (1.0 - hNorm * 0.45)) * randRange(rng, 0.78, 1.24);
      const tipShrink = isApicalTip ? 0.80 : 1.0;
      const nLen = sizeBase * tipShrink;
      const nRad = sizeBase * randRange(rng, 0.88, 1.14);

      dummyScale.set(nRad, nLen, nRad);
      // Seat needle cluster slightly embedded into twig skin
      const seatPos = sample.pos.clone().addScaledVector(radialOut, sample.radius * 0.68);
      dummyMat.compose(seatPos, dummyQuat, dummyScale);
      dummyMat.toArray(needleMatrices, needleCount * 16);

      const hostTime = THREE.MathUtils.lerp(branch.growthStart, branch.growthEnd, u * 0.88);
      const gStart = clamp(hostTime + 0.015, 0.05, 0.92);
      const gEnd = clamp(gStart + 0.075, gStart + 0.04, 0.995);

      needleGrowthRanges[needleCount * 2] = gStart;
      needleGrowthRanges[needleCount * 2 + 1] = gEnd;

      const tipFactor = clamp((u * 0.55 + radialNorm * 0.45), 0, 1);
      needleMeta[needleCount * 4] = hNorm;
      needleMeta[needleCount * 4 + 1] = clamp(radialNorm, 0, 1);
      needleMeta[needleCount * 4 + 2] = tipFactor;
      needleMeta[needleCount * 4 + 3] = rng();

      needleCount++;
    }
  }

  // ---------------------------------------------------------------------------
  // 6. BRANCH-ANCHORED GPU STARDUST (Layer 3 — 36,000 Particles, NO Uniform Cone)
  // ---------------------------------------------------------------------------
  const stardustCount = config.stardustCount;
  const sdPositions = new Float32Array(stardustCount * 3);
  const sdSizes = new Float32Array(stardustCount);
  const sdGrowthRanges = new Float32Array(stardustCount * 2);
  const sdMeta = new Float32Array(stardustCount * 4);

  // Cumulative length tables per branch level for proportional sampling
  function buildLengthPicker(list) {
    const cum = new Float32Array(list.length);
    let total = 0;
    for (let i = 0; i < list.length; i++) {
      total += list[i].length;
      cum[i] = total;
    }
    return function pick() {
      const target = rng() * total;
      let lo = 0;
      let hi = list.length - 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (cum[mid] < target) lo = mid + 1;
        else hi = mid;
      }
      return list[lo];
    };
  }

  const pickPrimary = buildLengthPicker(primaryBranches);
  const pickSecondary = buildLengthPicker(secondaryBranches);
  const pickTwig = buildLengthPicker(tertiaryTwigs);

  for (let i = 0; i < stardustCount; i++) {
    const roll = rng();
    let br;
    let layerTag;
    let jitterRadius;
    let u;

    if (roll < 0.20) {
      // Stratum 0: Primary bough core shimmer
      br = pickPrimary();
      layerTag = 0;
      u = randRange(rng, 0.12, 1.0);
      jitterRadius = randRange(rng, 0.025, 0.14);
    } else if (roll < 0.48) {
      // Stratum 1: Secondary branch stardust
      br = pickSecondary();
      layerTag = 1;
      u = randRange(rng, 0.08, 1.0);
      jitterRadius = randRange(rng, 0.018, 0.115);
    } else if (roll < 0.78) {
      // Stratum 2: Fine tertiary twig foliage glitter
      br = pickTwig();
      layerTag = 2;
      u = randRange(rng, 0.05, 1.0);
      jitterRadius = randRange(rng, 0.014, 0.095);
    } else if (roll < 0.92) {
      // Stratum 3: Outer needle-cluster frost halo
      br = pickTwig();
      layerTag = 3;
      u = randRange(rng, 0.45, 1.0);
      jitterRadius = randRange(rng, 0.04, 0.13);
    } else {
      // Stratum 4: Interior bough-gap atmospheric stardust
      br = rng() < 0.5 ? pickPrimary() : pickSecondary();
      layerTag = 4;
      u = randRange(rng, 0.18, 0.82);
      jitterRadius = randRange(rng, 0.10, 0.28);
    }

    const sample = sampleBranchAt(br, u);
    // Random 3D spherical offset around exact branch point
    const theta = rng() * TWO_PI;
    const cosPhi = randRange(rng, -1, 1);
    const sinPhi = Math.sqrt(Math.max(0, 1 - cosPhi * cosPhi));
    const rad = jitterRadius * Math.pow(rng(), 0.55);

    const px = sample.pos.x + rad * sinPhi * Math.cos(theta);
    const py = Math.max(0.10, sample.pos.y + rad * cosPhi * (layerTag === 4 ? 1.15 : 0.78));
    const pz = sample.pos.z + rad * sinPhi * Math.sin(theta);

    sdPositions[i * 3] = px;
    sdPositions[i * 3 + 1] = py;
    sdPositions[i * 3 + 2] = pz;

    const isBrightGlint = rng() < 0.075;
    sdSizes[i] = isBrightGlint
      ? randRange(rng, 2.3, 4.0)
      : layerTag === 3
        ? randRange(rng, 1.15, 2.2)
        : randRange(rng, 0.75, 1.75);

    const hostT = THREE.MathUtils.lerp(br.growthStart, br.growthEnd, u * 0.85);
    const gStart = clamp(hostT + 0.015, 0.04, 0.92);
    const gEnd = clamp(gStart + 0.09, gStart + 0.04, 1.0);
    sdGrowthRanges[i * 2] = gStart;
    sdGrowthRanges[i * 2 + 1] = gEnd;

    const brightness = isBrightGlint ? randRange(rng, 0.85, 1.0) : randRange(rng, 0.35, 0.82);
    sdMeta[i * 4] = layerTag;
    sdMeta[i * 4 + 1] = brightness;
    sdMeta[i * 4 + 2] = rng();
    sdMeta[i * 4 + 3] = clamp(py / H, 0, 1);
  }

  // ---------------------------------------------------------------------------
  // 7. LAYER 4: BRANCH FROST HIGHLIGHTS (Tip Filaments + Micro-Glints)
  // ---------------------------------------------------------------------------
  const segPosList = [];
  const segGrowthList = [];
  const segMetaList = [];

  for (let i = 0; i < branches.length; i++) {
    const br = branches[i];
    if (br.level !== 3 && !(br.level === 1 && br.isApical)) continue;
    // Highlight the outer 55% of each fine twig along its upper moonlight edge
    const startIdx = Math.max(0, br.points.length - 3);    for (let s = startIdx; s < br.points.length - 1; s++) {
      const p0 = br.points[s];
      const p1 = br.points[s + 1];
      const u0 = br.uVals[s];
      const u1 = br.uVals[s + 1];
      const lift0 = br.radii[s] * 1.15 + 0.004;
      const lift1 = br.radii[s + 1] * 1.15 + 0.004;

      segPosList.push(p0.x, p0.y + lift0, p0.z, p1.x, p1.y + lift1, p1.z);
      segGrowthList.push(br.growthStart, br.growthEnd, br.growthStart, br.growthEnd);
      segMetaList.push(u0, br.seed, u1, br.seed);
    }
  }

  const glintCount = config.highlightGlintTarget;
  const glintPositions = new Float32Array(glintCount * 3);
  const glintGrowth = new Float32Array(glintCount * 2);
  const glintMeta = new Float32Array(glintCount * 4);

  for (let i = 0; i < glintCount; i++) {
    const br = rng() < 0.78 ? pickTwig() : pickSecondary();
    const u = randRange(rng, 0.45, 1.0);
    const sample = sampleBranchAt(br, u);
    const offset = randRange(rng, 0.008, 0.055);
    const ang = rng() * TWO_PI;

    // Slight upper-hemisphere bias so frost crystals catch moonlight on top of shoots
    glintPositions[i * 3] = sample.pos.x + Math.cos(ang) * offset;
    glintPositions[i * 3 + 1] = sample.pos.y + Math.abs(Math.sin(ang)) * offset * 0.85 + 0.006;
    glintPositions[i * 3 + 2] = sample.pos.z + Math.sin(ang) * offset;

    const hostT = THREE.MathUtils.lerp(br.growthStart, br.growthEnd, u * 0.9);
    glintGrowth[i * 2] = clamp(hostT + 0.02, 0.08, 0.93);
    glintGrowth[i * 2 + 1] = clamp(glintGrowth[i * 2] + 0.08, 0.14, 1.0);

    glintMeta[i * 4] = u;
    glintMeta[i * 4 + 1] = randRange(rng, 0.7, 1.5);
    glintMeta[i * 4 + 2] = rng();
    glintMeta[i * 4 + 3] = clamp(sample.pos.y / H, 0, 1);
  }

  // ---------------------------------------------------------------------------
  // 8. 3D ORNAMENT ANCHORS (Snapped Directly to Outer Real Branch Tips)
  // ---------------------------------------------------------------------------
  function pickOuterAnchors(targetCount, hMin, hMax, uRangeMin, uRangeMax, azStartOffset, appearBase) {
    const anchors = [];
    const sortedPrimaries = primaryBranches
      .filter((b) => !b.isApical && b.heightNorm >= hMin && b.heightNorm <= hMax)
      .slice();

    for (let i = 0; i < targetCount; i++) {
      const frac = targetCount > 1 ? i / (targetCount - 1) : 0.5;
      const desiredH = THREE.MathUtils.lerp(hMin, hMax, frac);
      const desiredAz = (azStartOffset + i * GOLDEN_ANGLE) % TWO_PI;

      // Choose the actual primary bough closest to (desiredH, desiredAz)
      let bestBranch = sortedPrimaries[0];
      let bestScore = Infinity;
      for (let b = 0; b < sortedPrimaries.length; b++) {
        const cand = sortedPrimaries[b];
        const dh = Math.abs(cand.heightNorm - desiredH) * 3.2;
        let da = Math.abs(((cand.azimuth - desiredAz + Math.PI * 3) % TWO_PI) - Math.PI);
        const score = dh + da * 0.45;
        if (score < bestScore) {
          bestScore = score;
          bestBranch = cand;
        }
      }

      const u = randRange(rng, uRangeMin, uRangeMax);
      const sample = sampleBranchAt(bestBranch, u);
      const outNormal = new THREE.Vector3(sample.pos.x, 0, sample.pos.z).normalize();
      // Hang delicately slightly below the bough tip
      const hangPos = sample.pos.clone().addScaledVector(outNormal, 0.05);
      hangPos.y -= 0.04;

      const appearStart = appearBase + frac * 1.45 + randRange(rng, 0.0, 0.35);
      anchors.push({
        position: hangPos,
        normal: outNormal,
        heightNorm: clamp(hangPos.y / H, 0, 1),
        angle: Math.atan2(hangPos.z, hangPos.x),
        appearStart,
        appearEnd: appearStart + 0.95,
        scale: randRange(rng, 0.88, 1.16) * (1.05 - 0.25 * frac),
        seed: rng(),
        colorIndex: i % 4,
      });
    }
    return anchors;
  }

  const ornamentAnchors = {
    bells: pickOuterAnchors(7, 0.16, 0.78, 0.74, 0.90, 0.45, 7.65),
    snowflakes: pickOuterAnchors(10, 0.20, 0.82, 0.78, 0.94, 1.75, 7.85),
    baubles: pickOuterAnchors(20, 0.11, 0.85, 0.72, 0.95, 2.85, 8.05),
  };

  // ---------------------------------------------------------------------------
  // 9. REAL MACRO CAMERA INSPECTION TARGETS (For tree-model-test.html)
  // ---------------------------------------------------------------------------
  // Pick a prominent front-facing mid-lower primary bough (+Z, slight +X)
  let showcasePrimary = primaryBranches[0];
  let bestShowcaseScore = -Infinity;
  for (let i = 0; i < primaryBranches.length; i++) {
    const p = primaryBranches[i];
    if (p.isApical || p.heightNorm < 0.30 || p.heightNorm > 0.50) continue;
    const tip = p.points[p.points.length - 1];
    // Prefer front-right quadrant (+Z, modest +X) so Front & Macro views look clean
    const score = tip.z * 1.4 + tip.x * 0.45 - Math.abs(p.heightNorm - 0.39) * 5.0;
    if (score > bestShowcaseScore) {
      bestShowcaseScore = score;
      showcasePrimary = p;
    }
  }

  const boughMid = sampleBranchAt(showcasePrimary, 0.56).pos.clone();
  const boughTip = showcasePrimary.points[showcasePrimary.points.length - 1].clone();

  // Find a lush tertiary twig near that showcase primary bough tip for extreme needle macro
  let macroTwig = tertiaryTwigs[0];
  let bestMacroDist = Infinity;
  for (let i = 0; i < tertiaryTwigs.length; i++) {
    const tw = tertiaryTwigs[i];
    const twMid = tw.points[Math.floor(tw.points.length / 2)];
    const d = twMid.distanceTo(boughTip);
    if (d < bestMacroDist && tw.length > 0.20) {
      bestMacroDist = d;
      macroTwig = tw;
    }
  }

  const macroTarget = sampleBranchAt(macroTwig, 0.55).pos.clone();
  const macroOutDir = new THREE.Vector3(macroTarget.x, 0.25, macroTarget.z).normalize();
  const needleMacroCam = macroTarget.clone().addScaledVector(macroOutDir, 0.92).add(new THREE.Vector3(0.22, 0.24, 0.35));

  const boughOutDir = new THREE.Vector3(boughMid.x, 0.15, boughMid.z).normalize();
  const boughDetailCam = boughMid.clone().addScaledVector(boughOutDir, 2.55).add(new THREE.Vector3(0.55, 0.58, 0.65));

  const apexPosition = trunkPoints[trunkPoints.length - 1].clone();

  return {
    config,
    branches,
    needles: {
      count: needleCount,
      matrices: needleMatrices.subarray(0, needleCount * 16),
      growthRanges: needleGrowthRanges.subarray(0, needleCount * 2),
      meta: needleMeta.subarray(0, needleCount * 4),
    },
    stardust: {
      count: stardustCount,
      positions: sdPositions,
      sizes: sdSizes,
      growthRanges: sdGrowthRanges,
      meta: sdMeta,
    },
    highlights: {
      segmentPositions: new Float32Array(segPosList),
      segmentGrowth: new Float32Array(segGrowthList),
      segmentMeta: new Float32Array(segMetaList),
      glintPositions,
      glintGrowth,
      glintMeta,
      glintCount,
    },
    ornamentAnchors,
    apexPosition,
    inspectTargets: {
      crownCenter: new THREE.Vector3(0, H * 0.68, 0),
      needleMacroTarget: macroTarget,
      needleMacroCam,
      boughDetailTarget: boughMid,
      boughDetailCam,
    },
    stats: {
      trunkCount: 1,
      primaryCount: primaryBranches.length,
      secondaryCount: secondaryBranches.length,
      twigCount: tertiaryTwigs.length,
      needleInstanceCount: needleCount,
      physicalNeedleCount: needleCount * config.needlesPerTuft,
      stardustCount,
      highlightGlintCount: glintCount,
    },
  };
}
