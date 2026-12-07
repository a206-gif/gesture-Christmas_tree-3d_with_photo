/**
 * Three.js 场景：深夜星空、柔粉粒子辉光、轨道控制与后期 Bloom。
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

import { CONFIG, STATE } from './config.js';

export let scene;
export let camera;
export let renderer;
export let composer;
export let controls;
export let mainGroup;

export const clock = new THREE.Clock();

export function initScene() {
    const container = document.getElementById('canvas-container');

    scene = new THREE.Scene();
    scene.background = new THREE.Color(CONFIG.colors.bg);
    scene.fog = new THREE.FogExp2(CONFIG.colors.fog, 0.0045);

    camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 1000);
    camera.position.set(0, 2, CONFIG.camera.z);

    renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
    });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, CONFIG.render.pixelRatio));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.45;
    container.appendChild(renderer.domElement);

    mainGroup = new THREE.Group();
    scene.add(mainGroup);
    applyCompositionOffset();

    setupEnvironment();
    setupLights();
    setupControls();
    setupPostProcessing();

    window.addEventListener('resize', onResize);
}

function applyCompositionOffset() {
    if (!mainGroup || !camera) return;
    // 把树放在画面中线略偏左的位置，为右侧祝福语留出稳定留白。
    const offsetRatio = window.innerWidth >= 761 ? 0.20 : 0.14;
    mainGroup.position.x = -offsetRatio * CONFIG.camera.z *
        Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect;
}

function setupEnvironment() {
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
}

function setupLights() {
    scene.add(new THREE.HemisphereLight(0xe9c4ee, 0x100817, 0.58));
    scene.add(new THREE.AmbientLight(0xffffff, 0.22));

    const heartGlow = new THREE.PointLight(0xff9ddd, 34, 42, 1.7);
    heartGlow.position.set(mainGroup.position.x, 9, 3);
    scene.add(heartGlow);

    const floorGlow = new THREE.PointLight(0xb95ac4, 26, 34, 1.8);
    floorGlow.position.set(mainGroup.position.x, -11, 1);
    scene.add(floorGlow);

    const softFront = new THREE.DirectionalLight(0xffe7f7, 0.45);
    softFront.position.set(0, 8, 24);
    scene.add(softFront);

    const violetRim = new THREE.SpotLight(0xb47ce8, 460);
    violetRim.position.set(-26, 17, -24);
    violetRim.angle = 0.55;
    violetRim.penumbra = 0.8;
    scene.add(violetRim);
}

function setupControls() {
    controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = CONFIG.camera.minDistance;
    controls.maxDistance = CONFIG.camera.maxDistance;
    controls.target.set(0, 2, 0);

    controls.addEventListener('start', () => { STATE.userControllingCamera = true; });
    controls.addEventListener('end', () => { STATE.userControllingCamera = false; });
    controls.update();
}

function setupPostProcessing() {
    const bloomPass = new UnrealBloomPass(
        new THREE.Vector2(window.innerWidth, window.innerHeight),
        1.25,
        0.72,
        0.15
    );
    bloomPass.threshold = 0.14;
    bloomPass.strength = 1.28;
    bloomPass.radius = 0.72;

    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    composer.addPass(bloomPass);
}

function onResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    composer.setSize(window.innerWidth, window.innerHeight);
    applyCompositionOffset();
}