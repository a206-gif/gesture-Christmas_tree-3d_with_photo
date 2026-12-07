/**
 * 全局配置与运行时状态。
 * 视觉主题：午夜黑背景、粉紫色粒子光树、发光缎带与爱心树顶。
 */

export const CONFIG = {
    colors: {
        bg: 0x030108,
        fog: 0x030108,
        champagneGold: 0xf4a6db,
        deepGreen: 0x24142d,
        accentRed: 0x71345f,
    },

    /**
     * 粒子数量按设备能力分档。
     * 主树粒子使用 InstancedMesh，提升密度时仍控制 draw call 数量。
     */
    quality: {
        high:   { count: 4800, dustCount: 2000, snowCount: 1200, pixelRatio: 1.7 },
        medium: { count: 3200, dustCount: 1350, snowCount: 800,  pixelRatio: 1.35 },
        low:    { count: 1900, dustCount: 800,  snowCount: 480,  pixelRatio: 1 },
    },

    particles: {
        count: 1500,
        dustCount: 1200,
        snowCount: 600,
        treeHeight: 26,
        treeRadius: 8.6,
    },

    render: {
        pixelRatio: 1,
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

    gestures: {
        fistExtensionRatio: 1.5,
        openExtensionRatio: 1.7,
        pinchRatio: 0.35,
        minHandSize: 0.02,
    },
};

/** 运行时状态，模块之间共享读写。 */
export const STATE = {
    mode: 'TREE',
    focusTarget: null,
    hand: { detected: false, x: 0, y: 0 },
    rotation: { x: 0, y: 0 },
    userControllingCamera: false,
};

/**
 * 按设备能力挑一档画质，并把结果写回 CONFIG.particles。
 * ?quality=high|medium|low 可用于手动指定。
 */
export function applyQuality() {
    const forced = new URLSearchParams(location.search).get('quality');
    const valid = forced !== null && Object.prototype.hasOwnProperty.call(CONFIG.quality, forced);
    const tier = valid ? forced : detectTier();

    const { count, dustCount, snowCount, pixelRatio } = CONFIG.quality[tier];
    Object.assign(CONFIG.particles, { count, dustCount, snowCount });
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