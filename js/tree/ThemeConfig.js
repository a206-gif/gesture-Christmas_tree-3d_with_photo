/**
 * js/tree/ThemeConfig.js
 * Centralized palette configuration for Project Noël.
 * Default theme strictly adheres to Original Ice-Silver ("silver").
 */

export const DEFAULT_THEME = 'silver';

export const THEMES = {
  silver: {
    id: 'silver',
    label: '原版冰银 · Original Ice-Silver',
    cssAccent: '#9fd8ff',
    greetingColor: '#eef6ff',
    greetingGlow: 'rgba(165, 212, 255, 0.72)',
    codeColor: 'rgba(182, 210, 236, 0.34)',

    // Sky, aurora, mountain, lake
    skyTop: 0x040718,
    skyMid: 0x091126,
    skyHorizon: 0x1a2c44,
    lakeBase: 0x091424,
    mountainDark: 0x0d1828,
    mountainLight: 0x2b435c,
    auroraPrimary: 0x2fd19f,   // Arctic emerald-teal
    auroraSecondary: 0xa646c6, // Polar violet-magenta
    auroraAccent: 0x3b86d6,    // Deep glacier cyan-blue

    // Layer 1: Branches & Trunk
    trunkDark: 0x26354a,
    trunkLight: 0x6f89a8,
    branchBase: 0x5c7796,
    branchFrost: 0xd9ecff,

    // Layer 2: Needles
    needleCore: 0x344e6e,
    needleMid: 0x9fc0de,
    needleTip: 0xf0f8ff,
    needleRim: 0xbde4ff,

    // Layer 4: Branch tip highlights
    highlightColor: 0xe6f4ff,

    // Layer 3: Stardust & base ripple rings
    stardustCore: 0xffffff,
    stardustTint: 0xa8d4f8,
    stardustSparkle: 0xe3f3ff,
    ringInner: 0xdaf0ff,
    ringOuter: 0x7cb8e8,

    // Layer 5: Spiral garland
    garlandCore: 0xf7fbff,
    garlandHalo: 0x7ec4ff,
    garlandBead: 0xffffff,

    // Star & Ornaments
    starColor: 0xf4f9ff,
    starGlow: 0xa8d8ff,
    bellColor: 0xf0c46c,
    snowflakeColor: 0xdff2ff,
    baubleColors: [0xd62d3d, 0xe2b14a, 0x2e9460, 0xd8e6f2],
  },

  rosegold: {
    id: 'rosegold',
    label: '鎏金绯雪 · Rose-Gold & Amber',
    cssAccent: '#f7c78a',
    greetingColor: '#fff0d8',
    greetingGlow: 'rgba(247, 190, 140, 0.72)',
    codeColor: 'rgba(232, 194, 210, 0.34)',

    skyTop: 0x0a0414,
    skyMid: 0x160a24,
    skyHorizon: 0x2e1736,
    lakeBase: 0x10081c,
    mountainDark: 0x140b20,
    mountainLight: 0x3d2346,
    auroraPrimary: 0xe89468,
    auroraSecondary: 0xc248b2,
    auroraAccent: 0xf7cf86,

    trunkDark: 0x3b2434,
    trunkLight: 0x9c6e7c,
    branchBase: 0x8e6070,
    branchFrost: 0xffe4d0,

    needleCore: 0x5c3648,
    needleMid: 0xd89aa8,
    needleTip: 0xfff0dc,
    needleRim: 0xffd2a8,

    highlightColor: 0xffecd6,

    stardustCore: 0xfff8ee,
    stardustTint: 0xf0a6ba,
    stardustSparkle: 0xffe3b8,
    ringInner: 0xffe0c4,
    ringOuter: 0xd984a2,

    garlandCore: 0xfff6ea,
    garlandHalo: 0xf092b4,
    garlandBead: 0xffe8c2,

    starColor: 0xfff7ec,
    starGlow: 0xffc694,
    bellColor: 0xf6cf7c,
    snowflakeColor: 0xffe8f0,
    baubleColors: [0xe64a66, 0xf2c060, 0x4bc2b0, 0xffdfd2],
  },

  emerald: {
    id: 'emerald',
    label: '翡翠流金 · Emerald & Champagne',
    cssAccent: '#63e2ba',
    greetingColor: '#ebfff4',
    greetingGlow: 'rgba(110, 232, 186, 0.7)',
    codeColor: 'rgba(170, 232, 206, 0.32)',

    skyTop: 0x030e14,
    skyMid: 0x061a22,
    skyHorizon: 0x103338,
    lakeBase: 0x06161c,
    mountainDark: 0x081c20,
    mountainLight: 0x1e4a4c,
    auroraPrimary: 0x2de0a8,
    auroraSecondary: 0xe6b85c,
    auroraAccent: 0x269cb8,

    trunkDark: 0x1a3832,
    trunkLight: 0x5b8f7e,
    branchBase: 0x3f7a68,
    branchFrost: 0xd8ffeb,

    needleCore: 0x1d4f42,
    needleMid: 0x6ec9a8,
    needleTip: 0xe8fff2,
    needleRim: 0xf5d68a,

    highlightColor: 0xe4ffef,

    stardustCore: 0xfafff8,
    stardustTint: 0x7ef0c8,
    stardustSparkle: 0xffe29c,
    ringInner: 0xcfffe8,
    ringOuter: 0x4cc49c,

    garlandCore: 0xf7fffa,
    garlandHalo: 0x52e2b4,
    garlandBead: 0xffe8a6,

    starColor: 0xfffbe8,
    starGlow: 0x8ef2cc,
    bellColor: 0xf4ca68,
    snowflakeColor: 0xdcffef,
    baubleColors: [0xe04646, 0xf2c964, 0x3ad69c, 0xebfff6],
  },

  sakura: {
    id: 'sakura',
    label: '樱雪幻紫 · Sakura & Amethyst',
    cssAccent: '#f29ed0',
    greetingColor: '#fff0fa',
    greetingGlow: 'rgba(242, 152, 212, 0.72)',
    codeColor: 'rgba(220, 190, 240, 0.34)',

    skyTop: 0x0a0618,
    skyMid: 0x150c2b,
    skyHorizon: 0x291a45,
    lakeBase: 0x0f0921,
    mountainDark: 0x150e2b,
    mountainLight: 0x3a2b61,
    auroraPrimary: 0xf07cb8,
    auroraSecondary: 0x7e68f4,
    auroraAccent: 0xb688ff,

    trunkDark: 0x34244a,
    trunkLight: 0x8a70a8,
    branchBase: 0x7a609c,
    branchFrost: 0xffe2f4,

    needleCore: 0x4a3468,
    needleMid: 0xc896dc,
    needleTip: 0xfff0fa,
    needleRim: 0xffb8e2,

    highlightColor: 0xffe8f8,

    stardustCore: 0xfff6fc,
    stardustTint: 0xe29ef2,
    stardustSparkle: 0xffd2ee,
    ringInner: 0xffdcf4,
    ringOuter: 0x9f80f0,

    garlandCore: 0xfff6fc,
    garlandHalo: 0xd984e8,
    garlandBead: 0xffffff,

    starColor: 0xfff5fc,
    starGlow: 0xe2a8ff,
    bellColor: 0xf5cf86,
    snowflakeColor: 0xffe8f8,
    baubleColors: [0xe85a9c, 0xf0ca78, 0x8c7cf4, 0xf6e6ff],
  },
};

export function getTheme(name) {
  return THEMES[name] || THEMES[DEFAULT_THEME];
}
