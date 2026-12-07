/**
 * Fine white stars drifting slowly in the winter sky.
 * The aurora and mountain silhouettes are rendered by the CSS backdrop.
 */
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { scene, clock } from './scene.js';

let starField = null;
let starMaterial = null;

export function createSnow() {
    const count = CONFIG.particles.starCount;
    const positions = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);
    const tones = new Float32Array(count);

    for (let i = 0; i < count; i++) {
        const k = i * 3;
        positions[k] = THREE.MathUtils.randFloatSpread(64);
        positions[k + 1] = THREE.MathUtils.randFloatSpread(33);
        positions[k + 2] = -8 - Math.random() * 54;
        sizes[i] = 0.55 + Math.random() * 1.15;
        phases[i] = Math.random() * Math.PI * 2;
        tones[i] = Math.random();
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geometry.setAttribute('aTone', new THREE.BufferAttribute(tones, 1));

    starMaterial = new THREE.ShaderMaterial({
        uniforms: {
            uTime: { value: 0 },
            uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, CONFIG.render.pixelRatio) },
        },
        vertexShader: [
            "attribute float aSize;",
            "attribute float aPhase;",
            "attribute float aTone;",
            "uniform float uTime;",
            "uniform float uPixelRatio;",
            "varying float vAlpha;",
            "varying float vTone;",
            "void main() {",
            "  vec3 p = position;",
            "  p.x += sin(uTime * 0.035 + aPhase) * 0.09;",
            "  p.y += cos(uTime * 0.028 + aPhase * 1.3) * 0.055;",
            "  vec4 mv = modelViewMatrix * vec4(p, 1.0);",
            "  gl_Position = projectionMatrix * mv;",
            "  float breath = 0.82 + 0.18 * sin(uTime * 0.28 + aPhase);",
            "  gl_PointSize = aSize * uPixelRatio * breath * (38.0 / max(24.0, -mv.z));",
            "  vAlpha = 0.28 + 0.3 * (0.5 + 0.5 * sin(uTime * 0.22 + aPhase));",
            "  vTone = aTone;",
            "}"
        ].join("\n"),
        fragmentShader: [
            "varying float vAlpha;",
            "varying float vTone;",
            "void main() {",
            "  float r = length(gl_PointCoord - 0.5);",
            "  float edge = 1.0 - smoothstep(0.18, 0.5, r);",
            "  vec3 cool = vec3(0.63, 0.73, 0.88);",
            "  vec3 pearl = vec3(0.91, 0.95, 1.0);",
            "  vec3 color = mix(cool, pearl, vTone);",
            "  gl_FragColor = vec4(color, edge * vAlpha);",
            "}"
        ].join("\n"),
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
    });

    starField = new THREE.Points(geometry, starMaterial);
    starField.frustumCulled = false;
    scene.add(starField);
}

export function updateSnow() {
    if (starMaterial) starMaterial.uniforms.uTime.value = clock.elapsedTime;
}