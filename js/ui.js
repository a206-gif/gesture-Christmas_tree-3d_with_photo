/**
 * Minimal controls for photographs and artwork export.
 * No gesture onboarding, webcam, or hand-tracking status.
 */
import { handleImageUpload } from './photos.js';
import { saveImage } from './capture.js';

let statusEl = null;

export function initUI() {
    statusEl = document.getElementById('status-info');

    document.getElementById('file-input')?.addEventListener('change', handleImageUpload);
    document.getElementById('folder-input')?.addEventListener('change', handleImageUpload);
    document.getElementById('save-btn')?.addEventListener('click', onSave);
    window.addEventListener('keydown', onKeyDown);
}

async function onSave(event) {
    const button = event.currentTarget;
    if (!button) return;

    const original = button.innerHTML;
    button.disabled = true;
    button.innerHTML = '<span class="dock-icon">…</span><span>Saving</span>';

    try {
        const ok = await saveImage();
        button.innerHTML = ok
            ? '<span class="dock-icon">✓</span><span>Saved</span>'
            : '<span class="dock-icon">!</span><span>Failed</span>';
        setStatus(ok ? 'Artwork saved' : 'Could not save artwork');
    } catch (error) {
        console.error('[tree] 保存图片失败', error);
        button.innerHTML = '<span class="dock-icon">!</span><span>Failed</span>';
        setStatus('Could not save artwork');
    }

    window.setTimeout(() => {
        button.innerHTML = original;
        button.disabled = false;
    }, 1700);
}

function onKeyDown(event) {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.target instanceof HTMLInputElement) return;

    if (event.key.toLowerCase() === 'h') {
        document.body.classList.toggle('ui-hidden-all');
    }
}

export function setStatus(message) {
    if (statusEl) statusEl.textContent = message;
}

export function hideLoader() {
    const loader = document.getElementById('loader');
    if (!loader) return;
    loader.style.opacity = '0';
    window.setTimeout(() => loader.remove(), 850);
}