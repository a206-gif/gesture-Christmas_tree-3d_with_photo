/**
 * Export the current WebGL scene as a softly styled Christmas artwork.
 */
import { composer, renderer } from './scene.js';

const TITLE = 'Merry Christmas';
const WATERMARK = 'NOËL  /  A CHRISTMAS LETTER';

export async function saveImage() {
    const gl = renderer.domElement;
    composer.render();

    const canvas = document.createElement('canvas');
    canvas.width = gl.width;
    canvas.height = gl.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;

    ctx.drawImage(gl, 0, 0);
    drawTitle(ctx, canvas.width, canvas.height);

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) return false;

    const url = URL.createObjectURL(blob);
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    const filename = 'noel-christmas-' + stamp + '.png';
    const opened = isIOS() ? window.open(url, '_blank') : clickDownload(url, filename);

    setTimeout(() => URL.revokeObjectURL(url), 10000);
    return Boolean(opened);
}

function clickDownload(url, filename) {
    const link = document.createElement('a');
    link.download = filename;
    link.href = url;
    link.click();
    return true;
}

function isIOS() {
    const ua = navigator.userAgent;
    return /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

function drawTitle(ctx, width, height) {
    const scale = width / 1600;

    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(220, 164, 204, 0.22)';
    ctx.shadowBlur = 18 * scale;

    const size = Math.round(68 * scale);
    ctx.font = '400 ' + size + 'px "Great Vibes", "Times New Roman", serif';
    ctx.letterSpacing = '1px';

    const gradient = ctx.createLinearGradient(0, 46 * scale, 0, 46 * scale + size);
    gradient.addColorStop(0, '#f8eaf3');
    gradient.addColorStop(1, '#dba8cb');
    ctx.fillStyle = gradient;
    ctx.fillText(TITLE, width / 2, (54 + 58) * scale);

    ctx.shadowBlur = 0;
    ctx.letterSpacing = '1.6px';
    ctx.font = '400 ' + Math.round(11 * scale) + 'px "Manrope", Arial, sans-serif';
    ctx.fillStyle = 'rgba(238, 210, 230, 0.32)';
    ctx.textAlign = 'right';
    ctx.fillText(WATERMARK, width - 28 * scale, height - 24 * scale);
}