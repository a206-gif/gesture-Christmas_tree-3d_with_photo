/**
 * Global configuration for the continuous cinematic particle scene.
 */

export const CONFIG = {
    colors: {
        bg: 0x030108,
        fog: 0x030108,
        champagneGold: 0xe4a8d0,
        deepGreen: 0x261629,
        accentRed: 0x71345f,
    },

    quality: {
        high:   { count: 10500, snowCount: 1450, pixelRatio: 1.55 },
        medium: { count: 7600,  snowCount: 1050, pixelRatio: 1.3 },
        low:    { count: 4600,  snowCount: 650,  pixelRatio: 1 },
    },

    particles: {
        count: 7600,
        snowCount: 1050,
        treeHeight: 25,
        treeRadius: 8.4,
    },

    render: {
        pixelRatio: 1.3,
    },

    camera: {
        z: 43,
        minDistance: 14,
        maxDistance: 105,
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
    const { count, snowCount, pixelRatio } = CONFIG.quality[tier];
    Object.assign(CONFIG.particles, { count, snowCount });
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