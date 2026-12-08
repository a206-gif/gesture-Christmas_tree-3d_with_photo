/**
 * js/scene/PostProcessing.js
 * Cinema-Grade HDR Post-Processing Pipeline for Project Noël:
 *   1. WebGL2 4x MSAA HalfFloat HDR RenderTarget (preserves razor-sharp 3D needles while
 *      allowing true HDR luminance > 1.0 for selective optical bloom)
 *   2. Selective Multi-Mip UnrealBloomPass (keeps frosted needles crisp while turning
 *      starlight, spiral ribbon, diamond glints, and golden bells into creamy halation)
 *   3. Custom CinemaGradeShader:
 *      - Subtle horizontal anamorphic lens flare across ultra-bright HDR peaks
 *      - Delicate peripheral optical chromatic dispersion (center stays 100% sharp)
 *      - Filmic ACES tone mapping + midnight sapphire shadow / silver highlight grading
 *      - Soft cinema lens vignette + ultra-fine anti-banding film dither grain
 */

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

export const VFX_PRESETS = {
  cinema: {
    id: 'cinema',
    label: 'VFX: Cinema',
    bloomStrength: 0.62,
    bloomRadius: 0.68,
    bloomThreshold: 0.72,
    anamorphicStrength: 0.16,
    exposure: 1.08,
    vignette: 0.34,
    chromatic: 0.0012,
    grain: 0.011,
  },
  ultra: {
    id: 'ultra',
    label: 'VFX: Dreamy',
    bloomStrength: 0.92,
    bloomRadius: 0.82,
    bloomThreshold: 0.58,
    anamorphicStrength: 0.28,
    exposure: 1.12,
    vignette: 0.40,
    chromatic: 0.0018,
    grain: 0.014,
  },
  raw: {
    id: 'raw',
    label: 'VFX: Crisp',
    bloomStrength: 0.24,
    bloomRadius: 0.42,
    bloomThreshold: 0.95,
    anamorphicStrength: 0.04,
    exposure: 1.02,
    vignette: 0.18,
    chromatic: 0.0,
    grain: 0.006,
  },
};

const CINEMA_GRADE_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uResolution: { value: new THREE.Vector2(1920, 1080) },
    uTime: { value: 0 },
    uExposure: { value: 1.08 },
    uAnamorphicStrength: { value: 0.16 },
    uAnamorphicTint: { value: new THREE.Color(0x88c8ff) },
    uVignette: { value: 0.34 },
    uChromatic: { value: 0.0012 },
    uGrain: { value: 0.011 },
  },

  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,

  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uResolution;
    uniform float uTime;
    uniform float uExposure;
    uniform float uAnamorphicStrength;
    uniform vec3 uAnamorphicTint;
    uniform float uVignette;
    uniform float uChromatic;
    uniform float uGrain;

    varying vec2 vUv;

    // Fitted ACES Filmic Tone Mapping curve (Narkowicz)
    vec3 acesFilm(vec3 x) {
      const float a = 2.51;
      const float b = 0.03;
      const float c = 2.43;
      const float d = 0.59;
      const float e = 0.14;
      return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
    }

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec2 centered = vUv - 0.5;
      float radialSq = dot(centered, centered);

      // 1. Subtle peripheral lens chromatic dispersion (zero blur in center tree)
      vec2 caOffset = centered * (radialSq * uChromatic * 2.4);
      vec3 hdrCol;
      hdrCol.r = texture2D(tDiffuse, clamp(vUv + caOffset, 0.001, 0.999)).r;
      hdrCol.g = texture2D(tDiffuse, vUv).g;
      hdrCol.b = texture2D(tDiffuse, clamp(vUv - caOffset, 0.001, 0.999)).b;

      // 2. Refined horizontal anamorphic cinema lens streak across ultra-bright HDR peaks
      if (uAnamorphicStrength > 0.001) {
        vec3 streak = vec3(0.0);
        float texelX = 1.0 / max(1.0, uResolution.x);
        // 9-tap wide Gaussian horizontal flare tapping only highlights above HDR 1.05
        const float offsets[4] = float[4](6.0, 15.0, 29.0, 48.0);
        const float weights[4] = float[4](0.36, 0.27, 0.18, 0.10);

        for (int i = 0; i < 4; i++) {
          float dx = offsets[i] * texelX;
          vec3 sL = texture2D(tDiffuse, clamp(vUv - vec2(dx, 0.0), 0.001, 0.999)).rgb;
          vec3 sR = texture2D(tDiffuse, clamp(vUv + vec2(dx, 0.0), 0.001, 0.999)).rgb;
          streak += (max(sL - vec3(1.05), vec3(0.0)) + max(sR - vec3(1.05), vec3(0.0))) * weights[i];
        }
        hdrCol += streak * uAnamorphicTint * uAnamorphicStrength;
      }

      // 3. Exposure + Filmic ACES Tone Mapping
      vec3 col = acesFilm(hdrCol * uExposure);

      // 4. Subtle cinema color grade: velvety deep-blue shadows, luminous crisp highlights
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      vec3 shadowLift = vec3(-0.004, 0.002, 0.016) * (1.0 - smoothstep(0.0, 0.42, luma));
      col = max(col + shadowLift, vec3(0.0));
      // Micro contrast S-curve polish
      col = mix(col, col * col * (3.0 - 2.0 * col), 0.14);

      // 5. Soft cinema lens vignette framing the luminous spruce
      float vig = 1.0 - smoothstep(0.22, 0.95, radialSq * 1.55) * uVignette;
      col *= vig;

      // 6. Linear -> sRGB gamma encoding
      col = pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2));

      // 7. Ultra-fine anti-banding film micro-grain
      float grain = (hash12(gl_FragCoord.xy + fract(uTime * 17.3) * 100.0) - 0.5) * uGrain;
      col = clamp(col + vec3(grain), 0.0, 1.0);

      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

/**
 * Creates the full HDR MSAA EffectComposer pipeline.
 */
export function createPostProcessing(renderer, scene, camera, theme, presetId = 'cinema') {
  const width = Math.max(1, window.innerWidth);
  const height = Math.max(1, window.innerHeight);
  const dpr = renderer.getPixelRatio();

  // Disable renderer toneMapping so RenderPass outputs true linear HDR values (> 1.0)
  // into our HalfFloat target; CinemaGradeShader handles ACES tone mapping + sRGB output.
  renderer.toneMapping = THREE.NoToneMapping;

  const rtParams = {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
  };
  if (renderer.capabilities.isWebGL2) {
    rtParams.samples = 4; // Crisp hardware MSAA on 126,000 3D needles!
  }

  const renderTarget = new THREE.WebGLRenderTarget(
    Math.floor(width * dpr),
    Math.floor(height * dpr),
    rtParams
  );

  const composer = new EffectComposer(renderer, renderTarget);
  composer.setPixelRatio(dpr);
  composer.setSize(width, height);

  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const preset = VFX_PRESETS[presetId] || VFX_PRESETS.cinema;

  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(width, height),
    preset.bloomStrength,
    preset.bloomRadius,
    preset.bloomThreshold
  );
  composer.addPass(bloomPass);

  const gradePass = new ShaderPass(CINEMA_GRADE_SHADER);
  gradePass.uniforms.uResolution.value.set(width * dpr, height * dpr);
  gradePass.uniforms.uAnamorphicTint.value.setHex(theme.garlandHalo);
  composer.addPass(gradePass);

  let activePreset = preset;

  function setPreset(nextPresetId) {
    activePreset = VFX_PRESETS[nextPresetId] || VFX_PRESETS.cinema;
    bloomPass.strength = activePreset.bloomStrength;
    bloomPass.radius = activePreset.bloomRadius;
    bloomPass.threshold = activePreset.bloomThreshold;

    gradePass.uniforms.uExposure.value = activePreset.exposure;
    gradePass.uniforms.uAnamorphicStrength.value = activePreset.anamorphicStrength;
    gradePass.uniforms.uVignette.value = activePreset.vignette;
    gradePass.uniforms.uChromatic.value = activePreset.chromatic;
    gradePass.uniforms.uGrain.value = activePreset.grain;
    return activePreset;
  }

  setPreset(presetId);

  function setTheme(nextTheme) {
    gradePass.uniforms.uAnamorphicTint.value.setHex(nextTheme.garlandHalo);
  }

  function setSize(w, h, nextDpr) {
    composer.setPixelRatio(nextDpr);
    composer.setSize(w, h);
    bloomPass.setSize(w, h);
    gradePass.uniforms.uResolution.value.set(w * nextDpr, h * nextDpr);
  }

  function render(time) {
    gradePass.uniforms.uTime.value = time;
    composer.render();
  }

  function dispose() {
    renderTarget.dispose();
    bloomPass.dispose();
    gradePass.dispose();
    composer.dispose();
  }

  return {
    composer,
    bloomPass,
    gradePass,
    getPreset: () => activePreset,
    setPreset,
    setTheme,
    setSize,
    render,
    dispose,
  };
}
