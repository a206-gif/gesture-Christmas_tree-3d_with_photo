/**
 * A quiet star field behind the tree.
 * Stars breathe gently in place; they do not fall like snow or flicker harshly.
 */
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { scene, clock } from './scene.js';

let starField = null;
let starMaterial = null;

export function createSnow() {
    const count = CONFIG.particles.snowCount;
    const positions = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);
    const tones = new Float32Array(count);

    for (let i = 0; i < count; i++) {
        const k = i * 3;
        positions[k] = THREE.MathUtils.randFloatSpread(92);
        positions[k + 1] = THREE.MathUtils.randFloatSpread(56);
        positions[k + 2] = -18 - Math.random() * 52;
        sizes[i] = 0.55 + Math.random() * 0.9;
        phases[i] = Math.random() * Math.PI * 2;
        tones[i] = Math.random();
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geometry.setAttribute('aTone', new THREE.BufferAttribute(tones, 1));

    starMaterial = new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 } },
        vertexShader: [
            "attribute float aSize;",
            "attribute float aPhase;",
            "attribute float aTone;",
            "uniform float uTime;",
            "varying float vAlpha;",
            "varying float vTone;",
            "void main() {",
            "  vec4 mv = modelViewMatrix * vec4(position, 1.0);",
            "  gl_Position = projectionMatrix * mv;",
            "  float breath = 0.82 + 0.18 * sin(uTime * 0.35 + aPhase);",
            "  gl_PointSize = aSize * breath * (30.0 / max(25.0, -mv.z));",
            "  vAlpha = 0.18 + 0.24 * (0.5 + 0.5 * sin(uTime * 0.28 + aPhase));",
            "  vTone = aTone;",
            "}"
        ].join("\n"),
        fragmentShader: [
            "varying float vAlpha;",
            "varying float vTone;",
            "void main() {",
            "  float r = length(gl_PointCoord - 0.5);",
            "  float edge = 1.0 - smoothstep(0.18, 0.5, r);",
            "  vec3 cool = vec3(0.68, 0.64, 0.78);",
            "  vec3 warm = vec3(0.92, 0.73, 0.86);",
            "  vec3 color = mix(cool, warm, vTone);",
            "  gl_FragColor = vec4(color, edge * vAlpha);",
            "}"
        ].join("\n"),
        transparent: true,
        depthWrite: false,
        blending: THREE.NormalBlending,
    });

    starField = new THREE.Points(geometry, starMaterial);
    starField.frustumCulled = false;
    scene.add(starField);
}

export function updateSnow() {
    if (starMaterial) starMaterial.uniforms.uTime.value = clock.elapsedTime;
}