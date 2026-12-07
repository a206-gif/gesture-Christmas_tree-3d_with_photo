/**
 * Transparent Three.js layer above the CSS northern-lights landscape.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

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
    scene.background = null;

    camera = new THREE.PerspectiveCamera(CONFIG.camera.fov, window.innerWidth / window.innerHeight, 0.1, 240);
    camera.position.set(0, 0.25, CONFIG.camera.z);
    camera.lookAt(0, 0.15, 0);

    renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
        premultipliedAlpha: false,
    });
    renderer.setClearColor(0x000000, 0);
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, CONFIG.render.pixelRatio));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    container.appendChild(renderer.domElement);

    mainGroup = new THREE.Group();
    scene.add(mainGroup);

    setupLights();
    setupControls();
    setupPostProcessing();

    window.addEventListener('resize', onResize);
}

function setupLights() {
    scene.add(new THREE.HemisphereLight(0xd7e9ff, 0x15233a, 0.42));
    scene.add(new THREE.AmbientLight(0xb6cce8, 0.18));

    const coolKey = new THREE.DirectionalLight(0xdbeeff, 0.62);
    coolKey.position.set(-5, 12, 22);
    scene.add(coolKey);

    const rim = new THREE.PointLight(0xb8d7ff, 4, 36, 2);
    rim.position.set(0, 3, -7);
    mainGroup.add(rim);
}

function setupControls() {
    controls = new OrbitControls(camera, renderer.domElement);
    controls.enabled = false; // The composition stays locked like the reference film.
    controls.enableDamping = true;
    controls.dampingFactor = 0.045;
    controls.enablePan = false;
    controls.minDistance = CONFIG.camera.minDistance;
    controls.maxDistance = CONFIG.camera.maxDistance;
    controls.target.set(0, 0.15, 0);
    controls.update();
}

function setupPostProcessing() {
    const bloom = new UnrealBloomPass(
        new THREE.Vector2(window.innerWidth, window.innerHeight),
        0.36,
        0.34,
        0.82
    );
    bloom.threshold = 0.84;
    bloom.strength = 0.28;
    bloom.radius = 0.32;

    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    composer.addPass(bloom);
}

function onResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    composer.setSize(window.innerWidth, window.innerHeight);
}