/**
 * A continuous particle choreography:
 * travelling spark -> low circular dust cloud -> rising luminous tree.
 * No hand gestures, state toggles, or abrupt transitions.
 */
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { mainGroup, camera, clock } from './scene.js';

let particleCloud = null;
let particleMaterial = null;
let ribbonGroup = null;
let ribbonCore = null;
let ribbonHalo = null;
let ribbonLights = null;
let heart = null;
let heartMaterial = null;
let travellingSpark = null;
let trailCurve = null;

const TREE_HEIGHT = CONFIG.particles.treeHeight;
const TREE_RADIUS = CONFIG.particles.treeRadius;
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (a, b, x) => {
    const t = clamp01((x - a) / (b - a));
    return t * t * (3 - 2 * t);
};

function trailPoint(t) {
    const y = -TREE_HEIGHT / 2 + t * TREE_HEIGHT;
    const envelope = 0.35 + (1 - t) * 0.9;
    const x = -4.6 * Math.cos(t * Math.PI * 1.2) * (1 - t * 0.45) +
        Math.sin(t * Math.PI * 4.2) * 2.5 * envelope;
    const z = Math.sin(t * Math.PI * 2.8) * 2.3 * (1 - t * 0.25);
    return new THREE.Vector3(x, y, z);
}

export function createTree() {
    createParticleCloud();
    createRibbon();
    createHeartAndSpark();
}

function createParticleCloud() {
    const count = CONFIG.particles.count;
    const positions = new Float32Array(count * 3);
    const trail = new Float32Array(count * 3);
    const disk = new Float32Array(count * 3);
    const tree = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const order = new Float32Array(count);
    const phase = new Float32Array(count);
    const twinkle = new Float32Array(count);

    const palette = [
        new THREE.Color('#c77cb5'),
        new THREE.Color('#e6a7d0'),
        new THREE.Color('#f4cde7'),
        new THREE.Color('#d7b8e6'),
        new THREE.Color('#f0dce9'),
    ];

    for (let i = 0; i < count; i++) {
        const k = i * 3;
        const u = (i + Math.random() * 0.8) / count;
        const trailPoint3 = trailPoint(u);
        trail[k] = trailPoint3.x + (Math.random() - 0.5) * 0.16;
        trail[k + 1] = trailPoint3.y + (Math.random() - 0.5) * 0.16;
        trail[k + 2] = trailPoint3.z + (Math.random() - 0.5) * 0.16;

        const diskAngle = Math.random() * Math.PI * 2;
        const diskR = 0.5 + Math.pow(Math.random(), 0.72) * TREE_RADIUS * 1.14;
        disk[k] = Math.cos(diskAngle) * diskR;
        // Face-on flattened oval: it reads as a floating star-dust cloud,
        // rather than a thin floor disc viewed edge-on.
        disk[k + 1] = -TREE_HEIGHT / 2 + Math.sin(diskAngle) * diskR * 0.22 +
            (Math.random() - 0.5) * 0.45;
        disk[k + 2] = (Math.random() - 0.5) * 1.1;

        const h = Math.pow(Math.random(), 0.92);
        const y = -TREE_HEIGHT / 2 + h * TREE_HEIGHT;
        const maxR = Math.max(0.18, TREE_RADIUS * (1 - h));
        const radial = Math.sqrt(Math.random()) * maxR;
        const angle = Math.random() * Math.PI * 2 + h * 15.5;
        tree[k] = Math.cos(angle) * radial;
        tree[k + 1] = y + (Math.random() - 0.5) * 0.28;
        tree[k + 2] = Math.sin(angle) * radial;

        const color = palette[Math.floor(Math.random() * palette.length)];
        colors[k] = color.r;
        colors[k + 1] = color.g;
        colors[k + 2] = color.b;

        sizes[i] = 0.75 + Math.pow(Math.random(), 1.65) * 1.95;
        order[i] = u;
        phase[i] = Math.random() * Math.PI * 2;
        twinkle[i] = 0.35 + Math.random() * 0.55;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('aTrail', new THREE.BufferAttribute(trail, 3));
    geometry.setAttribute('aDisk', new THREE.BufferAttribute(disk, 3));
    geometry.setAttribute('aTree', new THREE.BufferAttribute(tree, 3));
    geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geometry.setAttribute('aOrder', new THREE.BufferAttribute(order, 1));
    geometry.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    geometry.setAttribute('aTwinkle', new THREE.BufferAttribute(twinkle, 1));

    particleMaterial = new THREE.ShaderMaterial({
        uniforms: {
            uTime: { value: 0 },
            uTrailProgress: { value: 0 },
            uDiskProgress: { value: 0 },
            uTreeProgress: { value: 0 },
            uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, CONFIG.render.pixelRatio) },
        },
        vertexShader: [
            "attribute vec3 aTrail;",
            "attribute vec3 aDisk;",
            "attribute vec3 aTree;",
            "attribute vec3 aColor;",
            "attribute float aSize;",
            "attribute float aOrder;",
            "attribute float aPhase;",
            "attribute float aTwinkle;",
            "uniform float uTime;",
            "uniform float uTrailProgress;",
            "uniform float uDiskProgress;",
            "uniform float uTreeProgress;",
            "uniform float uPixelRatio;",
            "varying vec3 vColor;",
            "varying float vAlpha;",
            "void main() {",
            "  float reveal = smoothstep(aOrder - 0.025, aOrder + 0.025, uTrailProgress);",
            "  vec3 p = mix(aTrail, aDisk, uDiskProgress);",
            "  p = mix(p, aTree, uTreeProgress);",
            "  float cloudMix = uDiskProgress * (1.0 - uTreeProgress);",
            "  p.x += sin(uTime * 0.42 + aPhase) * 0.22 * cloudMix;",
            "  p.y += cos(uTime * 0.36 + aPhase * 1.2) * 0.12 * cloudMix;",
            "  float settle = smoothstep(8.5, 12.0, uTime);",
            "  float flow = 0.035 + 0.075 * settle;",
            "  p.x += sin(uTime * 0.54 + aPhase + aOrder * 5.0) * flow;",
            "  p.y += cos(uTime * 0.47 + aPhase * 1.3) * flow * 0.62;",
            "  p.z += sin(uTime * 0.5 + aPhase * 0.7) * flow;",
            "  vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);",
            "  gl_Position = projectionMatrix * mvPosition;",
            "  gl_PointSize = aSize * uPixelRatio * (34.0 / max(18.0, -mvPosition.z));",
            "  gl_PointSize = clamp(gl_PointSize, 0.65, 3.4);",
            "  float cloudIn = smoothstep(2.8, 4.4, uTime);",
            "  float trailOut = 1.0 - smoothstep(2.8, 4.4, uTime);",
            "  float opacity = max(reveal * trailOut, cloudIn * 0.76);",
            "  float twinkle = 0.78 + 0.22 * sin(uTime * (0.8 + aTwinkle) + aPhase);",
            "  float calmBreath = 0.92 + 0.08 * sin(uTime * 0.32 + aPhase * 0.2);",
            "  vAlpha = opacity * twinkle * calmBreath * (0.72 + aTwinkle * 0.28);",
            "  vColor = aColor;",
            "  gl_PointSize *= 0.92 + 0.08 * settle;",
            "}"
        ].join("\n"),
        fragmentShader: [
            "varying vec3 vColor;",
            "varying float vAlpha;",
            "void main() {",
            "  vec2 uv = gl_PointCoord - vec2(0.5);",
            "  float r = length(uv);",
            "  float soft = 1.0 - smoothstep(0.18, 0.5, r);",
            "  float core = 1.0 - smoothstep(0.0, 0.22, r);",
            "  float alpha = vAlpha * soft * (0.72 + 0.28 * core);",
            "  if (alpha < 0.012) discard;",
            "  gl_FragColor = vec4(vColor, alpha);",
            "}"
        ].join("\n"),
        transparent: true,
        depthWrite: false,
        depthTest: true,
        blending: THREE.NormalBlending,
    });

    particleCloud = new THREE.Points(geometry, particleMaterial);
    particleCloud.frustumCulled = false;
    mainGroup.add(particleCloud);
}

function createRibbon() {
    ribbonGroup = new THREE.Group();
    ribbonGroup.visible = false;

    const points = [];
    const steps = 760;
    const turns = 5.1;
    for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const y = -TREE_HEIGHT / 2 + 0.3 + t * (TREE_HEIGHT - 0.65);
        const radius = TREE_RADIUS * (1 - t) * 1.02 + 0.24;
        const angle = t * turns * Math.PI * 2 + 0.7;
        points.push(new THREE.Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius));
    }

    trailCurve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
    const haloGeometry = new THREE.TubeGeometry(trailCurve, steps, 0.12, 7, false);
    const coreGeometry = new THREE.TubeGeometry(trailCurve, steps, 0.035, 7, false);

    ribbonHalo = new THREE.Mesh(
        haloGeometry,
        new THREE.MeshBasicMaterial({
            color: 0xc96eaa, transparent: true, opacity: 0.14, depthWrite: false,
        })
    );
    ribbonCore = new THREE.Mesh(
        coreGeometry,
        new THREE.MeshBasicMaterial({
            color: 0xe8a7d0, transparent: true, opacity: 0.55, depthWrite: false,
        })
    );
    ribbonGroup.add(ribbonHalo, ribbonCore);

    const lightCount = 430;
    const lightPositions = new Float32Array(lightCount * 3);
    const lightOrders = new Float32Array(lightCount);
    const lightPhases = new Float32Array(lightCount);
    for (let i = 0; i < lightCount; i++) {
        const t = i / lightCount;
        const p = trailCurve.getPointAt(t);
        const k = i * 3;
        lightPositions[k] = p.x;
        lightPositions[k + 1] = p.y;
        lightPositions[k + 2] = p.z;
        lightOrders[i] = t;
        lightPhases[i] = Math.random() * Math.PI * 2;
    }

    const lightsGeometry = new THREE.BufferGeometry();
    lightsGeometry.setAttribute('position', new THREE.BufferAttribute(lightPositions, 3));
    lightsGeometry.setAttribute('aOrder', new THREE.BufferAttribute(lightOrders, 1));
    lightsGeometry.setAttribute('aPhase', new THREE.BufferAttribute(lightPhases, 1));

    const lightsMaterial = new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 } },
        vertexShader: [
            "attribute float aOrder;",
            "attribute float aPhase;",
            "uniform float uTime;",
            "varying float vAlpha;",
            "void main() {",
            "  vec4 mv = modelViewMatrix * vec4(position, 1.0);",
            "  gl_Position = projectionMatrix * mv;",
            "  gl_PointSize = 1.8 + 1.1 * (0.5 + 0.5 * sin(uTime * 1.7 - aOrder * 17.0 + aPhase));",
            "  vAlpha = 0.25 + 0.48 * (0.5 + 0.5 * sin(uTime * 1.7 - aOrder * 17.0 + aPhase));",
            "}"
        ].join("\n"),
        fragmentShader: [
            "varying float vAlpha;",
            "void main() {",
            "  float r = length(gl_PointCoord - 0.5);",
            "  float a = (1.0 - smoothstep(0.12, 0.5, r)) * vAlpha;",
            "  if (a < 0.02) discard;",
            "  gl_FragColor = vec4(0.96, 0.70, 0.87, a);",
            "}"
        ].join("\n"),
        transparent: true,
        depthWrite: false,
        blending: THREE.NormalBlending,
    });

    ribbonLights = new THREE.Points(lightsGeometry, lightsMaterial);
    ribbonLights.userData.material = lightsMaterial;
    ribbonGroup.add(ribbonLights);
    mainGroup.add(ribbonGroup);
}

function createHeartAndSpark() {
    const shape = new THREE.Shape();
    shape.moveTo(0, -0.8);
    shape.bezierCurveTo(-0.62, -0.12, -1.62, 0.5, -1.35, 1.34);
    shape.bezierCurveTo(-1.12, 2.08, -0.22, 2.02, 0, 1.28);
    shape.bezierCurveTo(0.22, 2.02, 1.12, 2.08, 1.35, 1.34);
    shape.bezierCurveTo(1.62, 0.5, 0.62, -0.12, 0, -0.8);
    shape.closePath();

    const heartGeometry = new THREE.ExtrudeGeometry(shape, {
        depth: 0.13, bevelEnabled: true, bevelThickness: 0.1,
        bevelSize: 0.08, bevelSegments: 3, curveSegments: 16,
    });
    heartGeometry.center();

    heartMaterial = new THREE.MeshStandardMaterial({
        color: 0xe8a8d2, emissive: 0x743a68, emissiveIntensity: 0.55,
        roughness: 0.48, metalness: 0.05,
    });
    heart = new THREE.Mesh(heartGeometry, heartMaterial);
    heart.position.set(0, TREE_HEIGHT / 2 + 1.18, 0);
    heart.scale.setScalar(0.54);
    heart.visible = false;
    mainGroup.add(heart);

    const sparkGeometry = new THREE.SphereGeometry(0.105, 16, 12);
    const sparkMaterial = new THREE.MeshBasicMaterial({ color: 0xf3c1e3 });
    travellingSpark = new THREE.Mesh(sparkGeometry, sparkMaterial);
    mainGroup.add(travellingSpark);
    travellingSpark.add(new THREE.PointLight(0xd989c0, 4.5, 9, 2));
}

export function updateTreeAnimation() {
    const t = clock.elapsedTime;

    if (particleMaterial) {
        particleMaterial.uniforms.uTime.value = t;
        particleMaterial.uniforms.uTrailProgress.value = clamp01(t / 3.1);
        particleMaterial.uniforms.uDiskProgress.value = smooth(2.3, 5.8, t);
        particleMaterial.uniforms.uTreeProgress.value = smooth(5.8, 10.8, t);
    }

    const ribbonIn = smooth(8.6, 11.7, t);
    if (ribbonGroup) {
        ribbonGroup.visible = ribbonIn > 0.01;
        ribbonGroup.rotation.y = Math.sin(t * 0.12) * 0.025;
        ribbonHalo.material.opacity = 0.08 + ribbonIn * 0.11;
        ribbonCore.material.opacity = 0.28 + ribbonIn * 0.31;
        ribbonLights.userData.material.uniforms.uTime.value = t;
    }

    const heartIn = smooth(9.5, 12.4, t);
    if (heart) {
        heart.visible = heartIn > 0.01;
        heart.lookAt(camera.position);
        heart.scale.setScalar(0.54 * heartIn);
        heart.rotation.z = Math.sin(t * 0.55) * 0.025;
        heartMaterial.emissiveIntensity = 0.42 + 0.13 * Math.sin(t * 0.75);
    }

    if (travellingSpark) {
        if (t < 3.25) {
            travellingSpark.position.copy(trailPoint(clamp01(t / 3.25)));
            travellingSpark.visible = true;
            travellingSpark.scale.setScalar(1 - smooth(2.7, 3.25, t));
        } else if (t > 11.5 && trailCurve) {
            travellingSpark.position.copy(trailCurve.getPointAt(((t - 11.5) * 0.035) % 1));
            travellingSpark.visible = true;
            travellingSpark.scale.setScalar(0.48);
        } else {
            travellingSpark.visible = false;
        }
    }
}