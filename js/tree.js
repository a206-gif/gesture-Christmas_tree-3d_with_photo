/**
 * 粉紫色粒子树、发光螺旋缎带与爱心树顶。
 * 主树装饰物仍使用 InstancedMesh，保留原项目的轻量渲染方式。
 */
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { mainGroup, camera, clock } from './scene.js';
import { Particle, particleSystem, registerInstancedMesh } from './particle.js';
import { createSnowflakeTexture } from './utils.js';

let heart = null;
let heartMaterial = null;
let treeAccents = null;

export function createTree() {
    const sparkleGeo = new THREE.SphereGeometry(0.07, 10, 8);

    const mat = {
        pink: new THREE.MeshStandardMaterial({
            color: 0xffa0dc,
            emissive: 0xff58c3,
            emissiveIntensity: 2.35,
            roughness: 0.46,
            metalness: 0.04,
            toneMapped: false,
        }),
        white: new THREE.MeshStandardMaterial({
            color: 0xffefff,
            emissive: 0xffd5f4,
            emissiveIntensity: 1.9,
            roughness: 0.5,
            metalness: 0,
            toneMapped: false,
        }),
        lilac: new THREE.MeshStandardMaterial({
            color: 0xd9b8ff,
            emissive: 0xa96cf0,
            emissiveIntensity: 2.1,
            roughness: 0.42,
            metalness: 0.02,
            toneMapped: false,
        }),
    };

    const kinds = [
        { type: 'PINK',  geo: sparkleGeo, mat: mat.pink,  weight: 0.49 },
        { type: 'WHITE', geo: sparkleGeo, mat: mat.white, weight: 0.35 },
        { type: 'LILAC', geo: sparkleGeo, mat: mat.lilac, weight: 0.16 },
    ];

    const assignments = rollKinds(kinds, CONFIG.particles.count);

    kinds.forEach((kind, k) => {
        const total = assignments[k];
        if (!total) return;

        const instanced = makeInstancedMesh(kind.geo, kind.mat, total);
        for (let i = 0; i < total; i++) {
            const holder = new THREE.Object3D();
            holder.scale.setScalar(0.48 + Math.random() * 1.55);
            holder.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
            particleSystem.push(new Particle(holder, kind.type, false, { mesh: instanced, index: i }));
        }
    });

    createTreeAccents();
}

function rollKinds(kinds, total) {
    const counts = new Array(kinds.length).fill(0);
    for (let i = 0; i < total; i++) {
        let r = Math.random();
        let k = 0;
        while (k < kinds.length - 1 && (r -= kinds[k].weight) >= 0) k++;
        counts[k]++;
    }
    return counts;
}

function makeInstancedMesh(geometry, material, count) {
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mainGroup.add(mesh);
    return registerInstancedMesh(mesh);
}

function createTreeAccents() {
    treeAccents = new THREE.Group();
    treeAccents.name = 'Christmas tree light accents';

    const h = CONFIG.particles.treeHeight;
    const baseRadius = CONFIG.particles.treeRadius;

    // 由底部向树尖盘旋的主光带。
    const points = [];
    const turns = 5.4;
    const segments = 720;
    for (let i = 0; i <= segments; i++) {
        const t = i / segments;
        const y = -h / 2 + 0.55 + t * (h - 1.1);
        const radius = baseRadius * (1 - t) * 0.98 + 0.34;
        const angle = t * turns * Math.PI * 2 + 0.3;
        points.push(new THREE.Vector3(
            Math.cos(angle) * radius,
            y,
            Math.sin(angle) * radius
        ));
    }

    const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
    const glowGeometry = new THREE.TubeGeometry(curve, segments, 0.22, 8, false);
    const coreGeometry = new THREE.TubeGeometry(curve, segments, 0.065, 8, false);

    const glowMaterial = new THREE.MeshBasicMaterial({
        color: 0xf05fc5,
        transparent: true,
        opacity: 0.22,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
    });
    const coreMaterial = new THREE.MeshBasicMaterial({
        color: 0xffb8e9,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
    });

    treeAccents.add(
        new THREE.Mesh(glowGeometry, glowMaterial),
        new THREE.Mesh(coreGeometry, coreMaterial)
    );

    // 树脚的薄雾光环，避免树体像悬空的粒子锥。
    const haloMaterial = new THREE.MeshBasicMaterial({
        color: 0xe879d1,
        transparent: true,
        opacity: 0.17,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
    });
    const halo = new THREE.Mesh(
        new THREE.RingGeometry(1.4, baseRadius * 0.72, 96),
        haloMaterial
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = -h / 2 + 0.08;
    treeAccents.add(halo);

    heart = createHeart();
    treeAccents.add(heart);

    mainGroup.add(treeAccents);
}

function createHeart() {
    const shape = new THREE.Shape();
    shape.moveTo(0, -0.8);
    shape.bezierCurveTo(-0.62, -0.12, -1.62, 0.5, -1.35, 1.34);
    shape.bezierCurveTo(-1.12, 2.08, -0.22, 2.02, 0, 1.28);
    shape.bezierCurveTo(0.22, 2.02, 1.12, 2.08, 1.35, 1.34);
    shape.bezierCurveTo(1.62, 0.5, 0.62, -0.12, 0, -0.8);
    shape.closePath();

    const geometry = new THREE.ExtrudeGeometry(shape, {
        depth: 0.16,
        bevelEnabled: true,
        bevelThickness: 0.12,
        bevelSize: 0.09,
        bevelSegments: 3,
        curveSegments: 16,
    });
    geometry.center();

    heartMaterial = new THREE.MeshStandardMaterial({
        color: 0xffb4e7,
        emissive: 0xff58c8,
        emissiveIntensity: 2.4,
        roughness: 0.28,
        metalness: 0.05,
        toneMapped: false,
    });

    const mesh = new THREE.Mesh(geometry, heartMaterial);
    mesh.position.set(0, CONFIG.particles.treeHeight / 2 + 1.5, 0);
    mesh.scale.setScalar(0.66);
    return mesh;
}

/** 非 TREE 状态隐藏缎带与树顶，让散开模式仍然是一片干净星云。 */
export function updateTreeAccents(mode) {
    if (treeAccents) treeAccents.visible = mode === 'TREE';
}

/** 让爱心始终朝向镜头，并做很轻的呼吸闪烁。 */
export function updateStar() {
    if (!heart || !heartMaterial) return;
    heart.lookAt(camera.position);
    heartMaterial.emissiveIntensity = 2.0 + 0.55 * Math.sin(clock.elapsedTime * 1.7);
}

/** 张掌散开时出现的淡粉色漂浮尘埃。 */
export function createDust() {
    const count = CONFIG.particles.dustCount;
    if (!count) return;

    const geometry = new THREE.TetrahedronGeometry(0.075, 0);
    const material = new THREE.MeshBasicMaterial({
        color: 0xffd9f5,
        transparent: true,
        opacity: 0.86,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
    });
    const instanced = makeInstancedMesh(geometry, material, count);

    for (let i = 0; i < count; i++) {
        const holder = new THREE.Object3D();
        holder.scale.setScalar(0.45 + Math.random() * 1.1);
        particleSystem.push(new Particle(holder, 'DUST', true, { mesh: instanced, index: i }));
    }
}