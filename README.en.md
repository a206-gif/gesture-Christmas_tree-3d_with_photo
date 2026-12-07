<div align="center">

# Merry Christmas — A Winter Light Story

**A silver stardust Christmas tree drawn beneath a flowing northern sky.**

[**▶ Live Demo**](https://a206-gif.github.io/gesture-Christmas_tree-3d_with_photo/) · [中文](README.md)

[![Three.js](https://img.shields.io/badge/three.js-r160-000000?style=flat-square&logo=three.js&logoColor=white)](https://threejs.org/)
[![License](https://img.shields.io/badge/license-MIT-blue?style=flat-square)](LICENSE)

</div>

---

## The experience

The page recreates the supplied winter-light film as an automatically playing sequence:

1. A silver eight-point star sweeps in from the left, leaving a luminous trail.
2. Elliptical stardust ripples appear over the lake.
3. Silver particles gather upward from the base and form a Christmas tree.
4. Fine white spiral garlands are drawn around the tree, one turn after another.
5. The star settles at the top; red, gold and green baubles, golden bells and snowflakes fade into view.
6. A handwritten **Merry Christmas** appears at the bottom centre.

The backdrop combines a deep-blue night sky, slowly flowing teal/blue-violet/magenta aurora, distant mountain silhouettes and reflections on a dark lake. Particles and stars drift subtly; glow is intentionally restrained.

## Controls

No webcam or hand gestures are needed. The animation starts automatically.

- Press U to choose photographs.
- Press F to choose a photo folder.
- Uploaded photos are arranged around the tree.
- The camera composition remains locked to preserve the film framing.

## Run locally

Serve the native ES modules over HTTP:

~~~bash
python3 -m http.server 8000
~~~

Then visit http://localhost:8000.

## Tech

- Three.js 0.160 — particle tree, spiral trails, star and ornaments
- Native JavaScript ES Modules — automatic animation timeline
- CSS — animated aurora, mountain silhouettes, lake and typography

## Project structure

~~~text
index.html          page entry and code annotation
css/style.css       aurora, mountains, lake and title
js/
  main.js           automatic animation loop
  config.js         particle counts, tree dimensions and quality
  scene.js          transparent 3D layer, camera and soft lights
  tree.js           silver particles, spiral, star and decorations
  particle.js       optional photo particles
  photos.js         photo import and tree layout
  snow.js           background stars
  capture.js        artwork export module
  ui.js             legacy UI module (not loaded in this film layout)
~~~

## License

MIT — see [LICENSE](LICENSE).

<div align="center">

**Merry Christmas.**

</div>