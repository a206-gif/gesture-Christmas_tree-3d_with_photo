/**
 * Parameters for the winter-light Christmas film.
 */
export const CONFIG = {
    quality: {
        high:   { count: 24000, starCount: 950,  pixelRatio: 1.6 },
        medium: { count: 16000, starCount: 700,  pixelRatio: 1.25 },
        low:    { count: 9500,  starCount: 420,  pixelRatio: 1 },
    },

    particles: {
        count: 16000,
        starCount: 700,
        treeHeight: 15,
        treeRadius: 7.25,
        treeBaseY: -6.4,
    },

    render: { pixelRatio: 1.25 },

    camera: {
        z: 40,
        fov: 35,
        minDistance: 24,
        maxDistance: 62,
    },

    colors: {
        champagneGold: 0xc8a76a,
    },

    photos: {
        maxCount: 120,
        loops: 3,
        placeholderCount: 5,
    },

    preload: {
        manifest: './images/manifest.json',
        fallbackImages: [
            'https://images.unsplash.com/photo-1543589077-47d81606c1bf?q=80&w=600',
            'https://images.unsplash.com/photo-1576919228236-a097c32a5cd4?q=80&w=600',
            'https://images.unsplash.com/photo-1512389142860-9c449e58a543?q=80&w=600',
        ],
    },
};

export const STATE = {
    mode: 'TREE',
    focusTarget: null,
    hand: { detected: false, x: 0, y: 0 },
    rotation: { x: 0, y: 0 },
    userControllingCamera: false,
};

export function applyQuality() {
    const forced = new URLSearchParams(location.search).get('quality');
    const valid = forced !== null && Object.prototype.hasOwnProperty.call(CONFIG.quality, forced);
    const tier = valid ? forced : detectTier();
    const { count, starCount, pixelRatio } = CONFIG.quality[tier];
    Object.assign(CONFIG.particles, { count, starCount });
    Object.assign(CONFIG.render, { pixelRatio });
    CONFIG.activeQuality = tier;
    return tier;
}

function detectTier() {
    const isTouch = window.matchMedia?.('(pointer: coarse)').matches;
    const cores = navigator.hardwareConcurrency || 4;
    const narrow = Math.min(window.innerWidth, window.innerHeight) < 500;
    if (isTouch && (narrow || cores <= 4)) return 'low';
    if (isTouch || cores <= 4) return 'medium';
    return 'high';
}