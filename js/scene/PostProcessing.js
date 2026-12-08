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
        for (int i = 0; i < 4; i++) {
          // Scalar branches keep this shader compatible with GLSL ES 1.00 drivers.
          float offsetPixels = i == 0 ? 6.0 : (i == 1 ? 15.0 : (i == 2 ? 29.0 : 48.0));
          float tapWeight = i == 0 ? 0.36 : (i == 1 ? 0.27 : (i == 2 ? 0.18 : 0.10));
          float dx = offsetPixels * texelX;
          vec3 sL = texture2D(tDiffuse, clamp(vUv - vec2(dx, 0.0), 0.001, 0.999)).rgb;
          vec3 sR = texture2D(tDiffuse, clamp(vUv + vec2(dx, 0.0), 0.001, 0.999)).rgb;
          streak += (max(sL - vec3(1.05), vec3(0.0)) + max(sR - vec3(1.05), vec3(0.0))) * tapWeight;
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
  const size = renderer.getSize(new THREE.Vector2());
  let width = Math.max(1, Math.floor(size.x));
  let height = Math.max(1, Math.floor(size.y));
  let dpr = renderer.getPixelRatio();
  let activePreset = VFX_PRESETS[presetId] || VFX_PRESETS.cinema;
  let pipeline = null;
  let fallbackReason = '';

  // Keep the scene visible even when a particular GPU cannot create an HDR MSAA target.
  function useDirectRenderer(reason) {
    fallbackReason = reason || 'Post-processing unavailable';
    console.warn('[Project Noël] Using safe WebGL renderer fallback:', fallbackReason);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = activePreset.exposure;
    pipeline = null;
  }

  function disposePipeline(candidate) {
    if (!candidate) return;
    try { candidate.composer?.dispose(); } catch (e) { console.warn(e); }
    try { candidate.bloomPass?.dispose(); } catch (e) { console.warn(e); }
    try { candidate.gradePass?.dispose(); } catch (e) { console.warn(e); }
  }

  function buildPipeline(targetType, samples) {
    // The supplied render target uses CSS pixels. EffectComposer applies DPR exactly once.
    const target = new THREE.WebGLRenderTarget(width, height, {
      type: targetType,
      format: THREE.RGBAFormat,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
      stencilBuffer: false,
      samples: Math.max(0, samples | 0),
    });
    target.texture.generateMipmaps = false;

    let composer = null;
    let bloomPass = null;
    let gradePass = null;
    try {
      composer = new EffectComposer(renderer, target);
      composer.setPixelRatio(dpr);
      composer.setSize(width, height);

      composer.addPass(new RenderPass(scene, camera));

      bloomPass = new UnrealBloomPass(
        new THREE.Vector2(width * dpr, height * dpr),
        activePreset.bloomStrength,
        activePreset.bloomRadius,
        activePreset.bloomThreshold
      );
      composer.addPass(bloomPass);

      gradePass = new ShaderPass(CINEMA_GRADE_SHADER);
      gradePass.material.toneMapped = false;
      gradePass.uniforms.uResolution.value.set(width * dpr, height * dpr);
      gradePass.uniforms.uAnamorphicTint.value.setHex(theme.garlandHalo);
      composer.addPass(gradePass);

      return { target, composer, bloomPass, gradePass, targetType, samples };
    } catch (error) {
      try { composer?.dispose(); } catch {}
      try { bloomPass?.dispose(); } catch {}
      try { gradePass?.dispose(); } catch {}
      try { target.dispose(); } catch {}
      throw error;
    }
  }

  // Prefer float HDR + MSAA, then float HDR without MSAA, then universally supported 8-bit.
  // Some integrated GPUs expose WebGL2 but cannot render to multisampled RGBA16F targets.
  const canRenderFloat = (() => {
    try {
      return renderer.capabilities.isWebGL2 &&
        renderer.extensions &&
        renderer.extensions.has('EXT_color_buffer_float');
    } catch {
      return false;
    }
  })();

  const maxSamples = renderer.capabilities.isWebGL2
    ? Math.max(0, Math.min(4, Number(renderer.capabilities.maxSamples) || 0))
    : 0;

  const candidates = [];
  if (canRenderFloat && maxSamples > 0) {
    candidates.push({ type: THREE.HalfFloatType, samples: maxSamples });
  }
  if (canRenderFloat) {
    candidates.push({ type: THREE.HalfFloatType, samples: 0 });
  }
  candidates.push({ type: THREE.UnsignedByteType, samples: 0 });

  let lastError = null;
  for (const candidate of candidates) {
    try {
      renderer.toneMapping = THREE.NoToneMapping;
      pipeline = buildPipeline(candidate.type, candidate.samples);
      console.info(
        '[Project Noël] Post-processing active:',
        candidate.type === THREE.HalfFloatType ? 'HDR HalfFloat' : '8-bit fallback',
        'MSAA samples:', candidate.samples
      );
      break;
    } catch (error) {
      lastError = error;
      console.warn(
        '[Project Noël] Post-processing target failed; trying a safer mode.',
        error
      );
    }
  }

  if (!pipeline) {
    useDirectRenderer(lastError?.message || 'Could not initialise EffectComposer');
  }

  function setPreset(nextPresetId) {
    activePreset = VFX_PRESETS[nextPresetId] || VFX_PRESETS.cinema;

    if (pipeline) {
      pipeline.bloomPass.strength = activePreset.bloomStrength;
      pipeline.bloomPass.radius = activePreset.bloomRadius;
      pipeline.bloomPass.threshold = activePreset.bloomThreshold;

      pipeline.gradePass.uniforms.uExposure.value = activePreset.exposure;
      pipeline.gradePass.uniforms.uAnamorphicStrength.value = activePreset.anamorphicStrength;
      pipeline.gradePass.uniforms.uVignette.value = activePreset.vignette;
      pipeline.gradePass.uniforms.uChromatic.value = activePreset.chromatic;
      pipeline.gradePass.uniforms.uGrain.value = activePreset.grain;
    } else {
      renderer.toneMappingExposure = activePreset.exposure;
    }
    return activePreset;
  }

  function setTheme(nextTheme) {
    if (pipeline) {
      pipeline.gradePass.uniforms.uAnamorphicTint.value.setHex(nextTheme.garlandHalo);
    }
  }

  function setSize(w, h, nextDpr = dpr) {
    width = Math.max(1, Math.floor(w));
    height = Math.max(1, Math.floor(h));
    dpr = Math.max(1, Math.min(2, Number(nextDpr) || 1));

    if (pipeline) {
      try {
        pipeline.composer.setPixelRatio(dpr);
        pipeline.composer.setSize(width, height);
        pipeline.gradePass.uniforms.uResolution.value.set(width * dpr, height * dpr);
      } catch (error) {
        disposePipeline(pipeline);
        pipeline = null;
        useDirectRenderer(error?.message || 'Resize failed');
      }
    }
  }

  function render(time = 0) {
    if (pipeline) {
      try {
        pipeline.gradePass.uniforms.uTime.value = time;
        pipeline.composer.render();
        return;
      } catch (error) {
        disposePipeline(pipeline);
        pipeline = null;
        useDirectRenderer(error?.message || 'EffectComposer render failed');
      }
    }

    // Final fallback: ordinary Three.js rendering remains available, never leave a black page.
    renderer.render(scene, camera);
  }

  function dispose() {
    disposePipeline(pipeline);
    pipeline = null;
  }

  setPreset(presetId);

  return {
    getPreset: () => activePreset,
    setPreset,
    setTheme,
    setSize,
    render,
    dispose,
    get isFallback() { return !pipeline; },
    get fallbackReason() { return fallbackReason; },
    get activeMode() {
      if (!pipeline) return 'direct';
      return pipeline.targetType === THREE.HalfFloatType
        ? (pipeline.samples > 0 ? 'hdr-msaa' : 'hdr')
        : 'ldr-safe';
    },
  };
}
