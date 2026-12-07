<div align="center">

# NOËL — A Christmas Letter

**A Christmas tree slowly gathered from flowing pink and lilac stardust.**

[**▶ Live Demo**](https://a206-gif.github.io/gesture-Christmas_tree-3d_with_photo/) · [中文](README.md)

[![Three.js](https://img.shields.io/badge/three.js-r160-000000?style=flat-square&logo=three.js&logoColor=white)](https://threejs.org/)
[![License](https://img.shields.io/badge/license-MIT-blue?style=flat-square)](LICENSE)

</div>

---

## The experience

NOËL is a living Christmas greeting built with Three.js. It is an automatically playing particle animation, not a gesture-controlled toy:

1. A soft point of light draws a curved trail through the dark.
2. The trail loosens into a slow, circular cloud of stardust.
3. The cloud rises and gathers into a tree-shaped particle field.
4. A pink spiral ribbon travels around the tree as a small heart lights up at the top.
5. Once formed, the tree stays alive with gentle particle drift and slow breathing. The stars in the background shimmer softly.

The palette is midnight black, muted pink, lilac and pearl. Bloom and highlight intensity are deliberately restrained to avoid harsh flashes.

## Features

- **Continuous particle sequence** — spark, dust cloud, tree formation and a softly animated final state.
- **No webcam or hand gestures** — the sequence plays automatically.
- **Add your memories** — upload individual images or choose a folder; photos are arranged around the tree.
- **Save artwork** — export the current scene.
- **Camera controls** — drag to orbit and scroll to zoom.
- **Hide the interface** — press H for a clean screenshot or recording.

## Add your own photos

**Upload in the page:** choose Add memories for individual images, or Folder to select a directory.

**Preload from images/:** place files in the images/ directory and list their names in images/manifest.json:

~~~json
["photo-01.jpg", "photo-02.jpg", "photo-03.png"]
~~~

If the manifest is missing or a photo cannot be loaded, sample images are used as placeholders. Images selected on the page are processed in the current browser session and are not uploaded to a server.

## Run locally

The project uses native ES modules. Serve it over HTTP instead of opening index.html directly:

~~~bash
python3 -m http.server 8000
~~~

Then visit http://localhost:8000.

## Tech

- [Three.js 0.160](https://threejs.org/) — 3D rendering and particles
- Native JavaScript ES Modules — animation timeline, photo layout and interface
- Three.js EffectComposer / UnrealBloomPass — restrained soft glow

## Project structure

~~~text
index.html          page entry
css/style.css       layout and styles
js/
  main.js           scene setup and animation loop
  config.js         particle counts, palette and quality tiers
  scene.js          renderer, camera, lights and post-processing
  tree.js           particle tree, spiral ribbon, heart and timeline
  particle.js       photo particle motion
  photos.js         photo loading and layout
  snow.js           star field
  capture.js        artwork export
  ui.js             upload, save and status
  utils.js           shared utilities
images/             sample photos and manifest
~~~

## License

MIT — see [LICENSE](LICENSE).

<div align="center">

**Merry Christmas.**

</div>