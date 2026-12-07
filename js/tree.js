/**
 * Silver stardust Christmas tree, drawn by a travelling star.
 * Timeline: first spark -> ground rings and dust -> rising spiral tree ->
 * star topper and small ornaments -> handwritten greeting.
 */
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { mainGroup, camera, clock } from './scene.js';

const HEIGHT = CONFIG.particles.treeHeight;
const RADIUS = CONFIG.particles.treeRadius;
const BASE_Y = CONFIG.particles.treeBaseY;

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (a, b, x) => {
    const t = clamp01((x - a) / (b - a));
    return t * t * (3 - 2 * t);
};

let dust = null;
let dustMaterial = null;
let spiralCore = null;
let spiralHalo = null;
let sparkTrail = null;
let spark = null;
let starFlare = null;
let topStar = null;
let baseRingMeshes = [];
let baseRingMaterials = [];
let baseDust = null;
let decorationGroup = null;
let decorationMaterials = [];
let spiralCurve = null;
let flightCurve = null;

export function createTree() {
    createDustTree();
    createSpiral();
    createGroundRings();
    createStarFlight();
    createDecorations();
}

function createDustTree() {
    const count = CONFIG.particles.count;
    const positions = new Float32Array(count * 3);
    const cloud = new Float32Array(count * 3);
    const tree = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const order = new Float32Array(count);
    const seed = new Float32Array(count);
    const twinkle = new Float32Array(count);

    const palette = [
        new THREE.Color('#dcecff'),
        new THREE.Color('#f5faff'),
        new THREE.Color('#bcd4f2'),
        new THREE.Color('#e6edf8'),
        new THREE.Color('#9dbce0'),
    ];

    for (let i = 0; i < count; i++) {
        const k = i * 3;

        // Initial star dust is a wide, low cloud floating above the lake.
        const a = Math.random() * Math.PI * 2;
        const r = 1.5 + Math.pow(Math.random(), 0.72) * 13.4;
        cloud[k] = Math.cos(a) * r;
        cloud[k + 1] = BASE_Y + 1.6 + Math.random() * 2.1 + Math.sin(a * 2) * 0.16;
        cloud[k + 2] = Math.sin(a) * r * 0.32 + (Math.random() - 0.5) * 1.2;

        // Final cone: dense silver points distributed through a soft fir silhouette.
        const h = Math.pow(Math.random(), 0.94);
        const y = BASE_Y + h * HEIGHT;
        const maxRadius = Math.max(0.14, RADIUS * Math.pow(1 - h, 0.9));
        const radial = Math.sqrt(Math.random()) * maxRadius;
        const angle = Math.random() * Math.PI * 2 + h * 25.0;
        tree[k] = Math.cos(angle) * radial;
        tree[k + 1] = y + (Math.random() - 0.5) * 0.12;
        tree[k + 2] = Math.sin(angle) * radial * 0.64;

        const color = palette[Math.floor(Math.random() * palette.length)];
        colors[k] = color.r;
        colors[k + 1] = color.g;
        colors[k + 2] = color.b;

        sizes[i] = 0.78 + Math.pow(Math.random(), 1.6) * 1.8;
        order[i] = h;
        seed[i] = Math.random() * Math.PI * 2;
        twinkle[i] = 0.25 + Math.random() * 0.75;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('aCloud', new THREE.BufferAttribute(cloud, 3));
    geometry.setAttribute('aTree', new THREE.BufferAttribute(tree, 3));
    geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geometry.setAttribute('aOrder', new THREE.BufferAttribute(order, 1));
    geometry.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    geometry.setAttribute('aTwinkle', new THREE.BufferAttribute(twinkle, 1));

    dustMaterial = new THREE.ShaderMaterial({
        uniforms: {
            uTime: { value: 0 },
            uBuild: { value: 0 },
            uCloud: { value: 0 },
            uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, CONFIG.render.pixelRatio) },
        },
        vertexShader: [
            "attribute vec3 aCloud;",
            "attribute vec3 aTree;",
            "attribute vec3 aColor;",
            "attribute float aSize;",
            "attribute float aOrder;",
            "attribute float aSeed;",
            "attribute float aTwinkle;",
            "uniform float uTime;",
            "uniform float uBuild;",
            "uniform float uCloud;",
            "uniform float uPixelRatio;",
            "varying vec3 vColor;",
            "varying float vAlpha;",
            "void main() {",
            "  float reveal = smoothstep(aOrder - 0.075, aOrder + 0.075, uBuild);",
            "  vec3 p = mix(aCloud, aTree, reveal);",
            "  float settle = smoothstep(0.45, 1.0, uBuild);",
            "  float drift = 0.028 + 0.055 * settle;",
            "  p.x += sin(uTime * 0.56 + aSeed) * drift;",
            "  p.y += cos(uTime * 0.43 + aSeed * 1.7) * drift * 0.68;",
            "  p.z += sin(uTime * 0.49 + aSeed * 0.7) * drift;",
            "  vec4 mv = modelViewMatrix * vec4(p, 1.0);",
            "  gl_Position = projectionMatrix * mv;",
            "  gl_PointSize = aSize * uPixelRatio * (40.0 / max(18.0, -mv.z));",
            "  gl_PointSize = clamp(gl_PointSize, 0.7, 3.6);",
            "  float cloudAlpha = uCloud * 0.58;",
            "  float treeAlpha = reveal * 0.96;",
            "  float tw = 0.78 + 0.22 * sin(uTime * (0.7 + aTwinkle) + aSeed * 2.0);",
            "  float softPulse = 0.94 + 0.06 * sin(uTime * 0.22 + aSeed);",
            "  vAlpha = max(cloudAlpha, treeAlpha) * tw * softPulse;",
            "  vColor = aColor;",
            "}"
        ].join("\n"),
        fragmentShader: [
            "varying vec3 vColor;",
            "varying float vAlpha;",
            "void main() {",
            "  vec2 p = gl_PointCoord - vec2(0.5);",
            "  float r = length(p);",
            "  float edge = 1.0 - smoothstep(0.16, 0.5, r);",
            "  float core = 1.0 - smoothstep(0.0, 0.22, r);",
            "  float alpha = vAlpha * edge * (0.62 + core * 0.38);",
            "  if (alpha < 0.012) discard;",
            "  gl_FragColor = vec4(vColor, alpha);",
            "}"
        ].join("\n"),
        transparent: true,
        depthWrite: false,
        depthTest: true,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
    });

    dust = new THREE.Points(geometry, dustMaterial);
    dust.frustumCulled = false;
    mainGroup.add(dust);
}

function makeTube(curve, segments, radius, color, opacity, radialSegments = 7) {
    const geometry = new THREE.TubeGeometry(curve, segments, radius, radialSegments, false);
    const material = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.userData.drawSegments = segments;
    mesh.userData.radialSegments = radialSegments;
    mesh.geometry.setDrawRange(0, 0);
    mainGroup.add(mesh);
    return mesh;
}

function setTubeProgress(mesh, progress) {
    if (!mesh) return;
    const count = Math.floor(mesh.userData.drawSegments * clamp01(progress)) *
        mesh.userData.radialSegments * 6;
    mesh.geometry.setDrawRange(0, count);
}

function createSpiral() {
    const points = [];
    const segments = 2100;
    const turns = 7.15;

    for (let i = 0; i <= segments; i++) {
        const t = i / segments;
        const y = BASE_Y + t * HEIGHT;
        const r = RADIUS * Math.pow(1 - t, 0.92) + 0.12;
        const a = t * turns * Math.PI * 2 + Math.PI;
        points.push(new THREE.Vector3(
            Math.cos(a) * r,
            y,
            Math.sin(a) * r * 0.66
        ));
    }

    spiralCurve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
    spiralHalo = makeTube(spiralCurve, segments, 0.092, 0xaecbf0, 0.12, 7);
    spiralCore = makeTube(spiralCurve, segments, 0.027, 0xf0f7ff, 0.9, 7);
}

function createGroundRings() {
    const ringSpecs = [
        { rx: 16.2, ry: 1.28, opacity: 0.2, width: 0.018 },
        { rx: 13.3, ry: 1.02, opacity: 0.3, width: 0.022 },
        { rx: 10.5, ry: 0.79, opacity: 0.25, width: 0.017 },
        { rx: 7.7,  ry: 0.55, opacity: 0.18, width: 0.014 },
    ];

    ringSpecs.forEach((spec, index) => {
        const curve = ellipseCurve(spec.rx, spec.ry, BASE_Y - 0.34 - index * 0.025);
        const mesh = makeTube(curve, 480, spec.width, 0xb8d4f3, spec.opacity, 5);
        baseRingMeshes.push(mesh);
        baseRingMaterials.push(mesh.material);
    });

    const count = 2300;
    const positions = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    for (let i = 0; i < count; i++) {
        const k = i * 3;
        const a = Math.random() * Math.PI * 2;
        const ring = Math.floor(Math.random() * ringSpecs.length);
        const spec = ringSpecs[ring];
        const r = 0.92 + Math.random() * 0.17;
        positions[k] = Math.cos(a) * spec.rx * r;
        positions[k + 1] = BASE_Y - 0.34 - ring * 0.025 + Math.sin(a) * spec.ry * r;
        positions[k + 2] = (Math.random() - 0.5) * 0.25;
        sizes[i] = 0.6 + Math.random() * 1.3;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    const material = new THREE.PointsMaterial({
        color: 0xbcd9f7,
        size: 1.0,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
    });
    baseDust = new THREE.Points(geometry, material);
    baseDust.frustumCulled = false;
    mainGroup.add(baseDust);
}

function ellipseCurve(rx, ry, y) {
    const curve = new THREE.EllipseCurve(0, 0, rx, ry, 0, Math.PI * 2, false, 0);
    const pts = curve.getPoints(480).map((p) => new THREE.Vector3(p.x, p.y + y, 0));
    return new THREE.CatmullRomCurve3(pts, true, 'centripetal');
}

function createStarFlight() {
    flightCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-3.35, -4.82, 0.25),
        new THREE.Vector3(-15.0, 0.2, 0.55),
        new THREE.Vector3(-8.1, 2.55, 0.15),
        new THREE.Vector3(-8.1, 2.55, 0.25),
        new THREE.Vector3(-4.1, 5.25, 0.35),
        new THREE.Vector3(-1.0, 7.2, 0.35),
        new THREE.Vector3(0.0, BASE_Y + HEIGHT + 0.82, 0.5),
    ], false, 'centripetal');

    const flightGlow = makeTube(flightCurve, 850, 0.075, 0x9fc8fa, 0.14, 6);
    const flightLine = makeTube(flightCurve, 850, 0.024, 0xf1f7ff, 0.88, 6);
    sparkTrail = { glow: flightGlow, line: flightLine };

    topStar = createEightPointStar();
    spark = topStar;
    mainGroup.add(topStar);

    const flarePositions = [];
    const directions = [
        [1,0],[-1,0],[0,1],[0,-1],
        [0.72,0.72],[-0.72,0.72],[0.72,-0.72],[-0.72,-0.72],
    ];
    directions.forEach((d, i) => {
        const length = (i % 2 === 0 ? 1.45 : 0.95) * (i < 4 ? 1.65 : 1);
        flarePositions.push(0,0,0, d[0]*length,d[1]*length,0);
    });
    const flareGeo = new THREE.BufferGeometry();
    flareGeo.setAttribute('position', new THREE.Float32BufferAttribute(flarePositions,3));
    const flareMat = new THREE.LineBasicMaterial({
        color: 0xe5f1ff, transparent: true, opacity: 0.68,
        blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    });
    starFlare = new THREE.LineSegments(flareGeo, flareMat);
    topStar.add(starFlare);

    const glow = new THREE.PointLight(0xc9e2ff, 3.0, 9, 2);
    topStar.add(glow);
}

function createEightPointStar() {
    const shape = new THREE.Shape();
    const outer = 0.86;
    const inner = 0.27;
    for (let i = 0; i < 16; i++) {
        const a = Math.PI / 2 + i * Math.PI / 8;
        const r = i % 2 === 0 ? outer : inner;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        if (i === 0) shape.moveTo(x,y);
        else shape.lineTo(x,y);
    }
    shape.closePath();

    const geometry = new THREE.ExtrudeGeometry(shape, {
        depth: 0.12, bevelEnabled: true, bevelThickness: 0.055,
        bevelSize: 0.045, bevelSegments: 3, curveSegments: 5,
    });
    geometry.center();
    const material = new THREE.MeshStandardMaterial({
        color: 0xe9f4ff,
        emissive: 0x9ebcde,
        emissiveIntensity: 0.45,
        metalness: 0.28,
        roughness: 0.26,
        transparent: true,
        opacity: 0.96,
    });
    const star = new THREE.Mesh(geometry, material);
    star.scale.setScalar(0.82);
    return star;
}

function createDecorations() {
    decorationGroup = new THREE.Group();
    decorationGroup.visible = false;
    mainGroup.add(decorationGroup);

    const ballGeo = new THREE.SphereGeometry(0.13, 18, 14);
    const ballSpecs = [
        { color: 0x9d2036, emissive: 0x30050b },
        { color: 0xc69a42, emissive: 0x38240a },
        { color: 0x287c56, emissive: 0x092b1c },
        { color: 0xdde8f5, emissive: 0x35465a },
    ];
    const ballMats = ballSpecs.map((s) => makeFadeMaterial(new THREE.MeshPhysicalMaterial({
        color: s.color,
        emissive: s.emissive,
        emissiveIntensity: 0.28,
        roughness: 0.26,
        metalness: 0.34,
        clearcoat: 0.65,
        transparent: true,
        opacity: 0,
    }), 0.95));
    ballMats.forEach((m) => decorationMaterials.push(m));

    const balls = [
        [0.15, 0.6,  1], [0.23,-0.7,0], [0.32,0.15,2],
        [0.42,-0.4,1], [0.52,0.8,0], [0.62,-0.8,2],
        [0.70,0.3,3], [0.78,-0.15,0], [0.86,0.7,1],
        [0.92,-0.55,2], [0.36,1.25,3], [0.58,-1.3,0],
    ];
    balls.forEach(([h, angle, materialIndex]) => {
        const radius = RADIUS * (1 - h) * 0.86;
        const mesh = new THREE.Mesh(ballGeo, ballMats[materialIndex]);
        mesh.position.set(
            Math.cos(angle) * radius,
            BASE_Y + h * HEIGHT,
            Math.sin(angle) * radius * 0.66 + 0.22
        );
        mesh.scale.setScalar(0.72 + Math.random() * 0.48);
        decorationGroup.add(mesh);
    });

    createBellDecorations();
    createSnowflakeDecorations();
}

function makeFadeMaterial(material, baseOpacity) {
    material.userData.baseOpacity = baseOpacity;
    return material;
}

function createBellDecorations() {
    const profile = [
        new THREE.Vector2(0.035, 0.32),
        new THREE.Vector2(0.11, 0.25),
        new THREE.Vector2(0.19, 0.08),
        new THREE.Vector2(0.22, -0.06),
        new THREE.Vector2(0.27, -0.1),
        new THREE.Vector2(0.25, -0.16),
        new THREE.Vector2(0.08, -0.16),
        new THREE.Vector2(0.01, -0.2),
    ];
    const geometry = new THREE.LatheGeometry(profile, 14);
    const material = makeFadeMaterial(new THREE.MeshBasicMaterial({
        color: 0xd2b06b,
        wireframe: true,
        transparent: true,
        opacity: 0,
        depthWrite: false,
    }), 0.88);
    decorationMaterials.push(material);

    const placements = [
        [0.22, -0.55], [0.38, 0.52], [0.53, -0.88],
        [0.66, 0.58], [0.79, -0.2], [0.88, 0.8],
    ];
    placements.forEach(([h, angle]) => {
        const r = RADIUS * (1 - h) * 0.91;
        const bell = new THREE.Group();
        const body = new THREE.Mesh(geometry, material);
        body.scale.setScalar(0.54);
        body.rotation.x = Math.PI;
        const loop = new THREE.Mesh(
            new THREE.TorusGeometry(0.055, 0.015, 5, 12),
            material
        );
        loop.position.y = 0.19;
        bell.add(body, loop);
        bell.position.set(Math.cos(angle)*r, BASE_Y + h*HEIGHT, Math.sin(angle)*r*0.65+0.32);
        decorationGroup.add(bell);
    });
}

function createSnowflakeDecorations() {
    const positions = [];
    for (let i = 0; i < 6; i++) {
        const a = i * Math.PI / 3;
        const dx = Math.cos(a), dy = Math.sin(a);
        const len = 0.34;
        positions.push(0,0,0, dx*len,dy*len,0);
        const bx = Math.cos(a + Math.PI * 0.78);
        const by = Math.sin(a + Math.PI * 0.78);
        const ex = dx*len*0.62, ey = dy*len*0.62;
        positions.push(ex,ey,0, ex + bx*0.15, ey + by*0.15,0);
        const cx = Math.cos(a - Math.PI * 0.78);
        const cy = Math.sin(a - Math.PI * 0.78);
        positions.push(ex,ey,0, ex + cx*0.15, ey + cy*0.15,0);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions,3));
    const mat = makeFadeMaterial(new THREE.LineBasicMaterial({
        color: 0xc4ddf6,
        transparent: true,
        opacity: 0,
        depthWrite: false,
    }), 0.74);
    decorationMaterials.push(mat);

    const spots = [
        [0.29,0.15], [0.48,-0.24], [0.61,0.96], [0.73,-0.72], [0.83,0.27],
    ];
    spots.forEach(([h, angle]) => {
        const r = RADIUS * (1 - h) * 0.92;
        const mesh = new THREE.LineSegments(geo, mat);
        mesh.position.set(Math.cos(angle)*r, BASE_Y+h*HEIGHT, Math.sin(angle)*r*0.65+0.36);
        mesh.scale.setScalar(0.7 + Math.random()*0.35);
        decorationGroup.add(mesh);
    });
}

export function updateTreeAnimation() {
    const t = clock.elapsedTime;

    // A low cloud appears first, then the tree rises from the bottom upward.
    const cloudAmount = smooth(1.2, 2.8, t) * (1 - smooth(4.7, 6.5, t)) * 0.72;
    const build = smooth(3.8, 8.1, t);
    if (dustMaterial) {
        dustMaterial.uniforms.uTime.value = t;
        dustMaterial.uniforms.uBuild.value = build;
        dustMaterial.uniforms.uCloud.value = cloudAmount;
    }

    // The silver garland is drawn from the foot to the tip, one turn after another.
    const spiralProgress = smooth(1.9, 7.9, t);
    setTubeProgress(spiralHalo, spiralProgress);
    setTubeProgress(spiralCore, spiralProgress);
    if (spiralHalo) spiralHalo.material.opacity = 0.055 + 0.09 * spiralProgress;

    // Ground ripples expand gently from the star-dust cloud.
    const ringIn = smooth(1.6, 4.7, t);
    baseRingMaterials.forEach((material, i) => {
        material.opacity = [0.1, 0.18, 0.14, 0.1][i] * ringIn;
    });
    if (baseDust) baseDust.material.opacity = 0.3 * ringIn;

    // A single eight-point star traces the opening arc and becomes the tree topper.
    const flightProgress = t < 2.0
        ? 0.42 * smooth(0, 2.0, t)
        : t < 4.0
            ? 0.42 + 0.20 * smooth(2.0, 4.0, t)
            : t < 6.2
                ? 0.62 + 0.24 * smooth(4.0, 6.2, t)
                : 0.86 + 0.14 * smooth(6.2, 8.2, t);
    if (spark) {
        const p = flightCurve.getPointAt(flightProgress);
        spark.position.copy(p);
        spark.lookAt(camera.position);
        const final = smooth(7.1, 8.2, t);
        spark.scale.setScalar(0.56 + 0.26 * final);
        if (sparkTrail) {
            setTubeProgress(sparkTrail.glow, flightProgress);
            setTubeProgress(sparkTrail.line, flightProgress);
        }
        if (starFlare) {
            starFlare.material.opacity = 0.35 + 0.28 * (0.5 + 0.5 * Math.sin(t * 0.85));
            starFlare.rotation.z = Math.sin(t * 0.25) * 0.035;
        }
    }

    const decorIn = smooth(7.8, 9.6, t);
    if (decorationGroup) decorationGroup.visible = decorIn > 0.01;
    decorationMaterials.forEach((material) => {
        material.opacity = material.userData.baseOpacity * decorIn;
    });

    const greeting = document.getElementById('greeting');
    if (greeting && t > 10.15 && !greeting.classList.contains('is-visible')) {
        greeting.classList.add('is-visible');
    }
}

/** Older project modules may still import this named function. */
export function updateStar() {}
