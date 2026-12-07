/**
 * Automatic winter-light sequence. No webcam, no gesture state changes.
 */
import { CONFIG, STATE, applyQuality } from './config.js';
import { initScene, composer, controls, mainGroup, clock } from './scene.js';
import { createTree, updateTreeAnimation } from './tree.js';
import { createSnow, updateSnow } from './snow.js';
import { initPhotos, handleImageUpload } from './photos.js';
import { updateParticles } from './particle.js';

function boot() {
    const tier = applyQuality();
    console.info(
        '[NOËL] quality=' + tier +
        ' · silver particles=' + CONFIG.particles.count +
        ' · stars=' + CONFIG.particles.starCount
    );

    initScene();
    createTree();
    createSnow();
    initPhotos();
    initHiddenPhotoShortcuts();

    animate();
}

function initHiddenPhotoShortcuts() {
    const files = document.getElementById('file-input');
    const folder = document.getElementById('folder-input');

    files?.addEventListener('change', handleImageUpload);
    folder?.addEventListener('change', handleImageUpload);

    window.addEventListener('keydown', (event) => {
        if (event.metaKey || event.ctrlKey || event.altKey) return;
        if (event.target instanceof HTMLInputElement) return;

        const key = event.key.toLowerCase();
        if (key === 'u') files?.click();
        if (key === 'f') folder?.click();
    });
}

function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.08);

    updateTreeAnimation();
    updateSnow();

    // Optional user photos remain attached to the tree, but the film itself
    // starts clean and does not preload a sample portrait into the reference composition.
    mainGroup.updateMatrixWorld(true);
    updateParticles(dt, STATE.mode, null);

    if (!STATE.userControllingCamera) {
        mainGroup.rotation.y += dt * 0.008;
        mainGroup.rotation.x += (0 - mainGroup.rotation.x) * 0.5 * dt;
    }

    controls.update();
    composer.render();
}

boot();