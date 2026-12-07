/**
 * Scene entry point.
 * The particle animation runs on its own timeline; no camera or hand gesture
 * permission is requested. Photo uploading remains available.
 */
import { CONFIG, STATE, applyQuality } from './config.js';
import { initScene, composer, controls, mainGroup, clock } from './scene.js';
import { createTree, updateTreeAnimation } from './tree.js';
import { createSnow, updateSnow } from './snow.js';
import { initPhotos, loadInitialPhotos } from './photos.js';
import { updateParticles } from './particle.js';
import { initUI, hideLoader, setStatus } from './ui.js';

function boot() {
    const tier = applyQuality();
    console.info(
        '[tree] 粒子画质：' + tier +
        '（主树粒子 ' + CONFIG.particles.count +
        ' / 星点 ' + CONFIG.particles.snowCount + '）'
    );

    initScene();
    createTree();
    createSnow();
    initPhotos();
    initUI();

    animate();
    hideLoader();
    loadInitialPhotos();
    setStatus('光粒正在汇聚成树 · 可添加照片');
}

function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.1);

    // The tree has a one-time reveal, then stays alive with soft particle motion.
    updateTreeAnimation();

    // Uploaded photographs remain attached to the tree without a gesture mode.
    mainGroup.updateMatrixWorld(true);
    updateParticles(dt, STATE.mode, null);

    updateSnow();

    if (!STATE.userControllingCamera) {
        mainGroup.rotation.y += dt * 0.035;
        mainGroup.rotation.x += (0 - mainGroup.rotation.x) * 0.6 * dt;
    }

    controls.update();
    composer.render();
}

boot();