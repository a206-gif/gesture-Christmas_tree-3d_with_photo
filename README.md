<div align="center">

# NOËL — A Christmas Letter

**一棵由流动的粉紫色星尘慢慢汇聚而成的圣诞树。**

[**▶ 在线体验**](https://a206-gif.github.io/gesture-Christmas_tree-3d_with_photo/) · [English](README.en.md)

[![Three.js](https://img.shields.io/badge/three.js-r160-000000?style=flat-square&logo=three.js&logoColor=white)](https://threejs.org/)
[![License](https://img.shields.io/badge/license-MIT-blue?style=flat-square)](LICENSE)

</div>

---

## 体验

NOËL 是一张由 Three.js 驱动的动态圣诞贺卡。它不是手势切换的粒子玩具，而是一段自动播放、连续过渡的光粒动画：

1. 一颗柔亮光点划出弧形轨迹，留下细长的粒子尾迹。
2. 尾迹舒展开来，逐渐沉降成一片缓慢旋转的星尘光云。
3. 星尘从底部向上汇聚，连续形成树形粒子轮廓。
4. 一条粉色螺旋光带沿树身延伸，树顶的爱心慢慢亮起。
5. 成形后，粒子持续做轻柔的漂浮和呼吸变化，星空也保持低幅度闪烁。

整体采用深黑星空、柔粉、淡紫和珍珠白。Bloom 与高亮强度经过克制处理，避免刺眼的闪烁。

## 功能

- **连续粒子动画**：自动完成光点、星尘云、粒子树的形态演变，无需摄像头或手势操作。
- **个人照片**：可上传多张照片，或一次选择整个文件夹，让照片沿树身悬挂。
- **保存画面**：点击 Save 导出当前画面。
- **视角控制**：鼠标拖拽旋转视角，滚轮缩放。
- **隐藏界面**：按 H 隐藏文字和按钮，方便录屏或截图。

## 添加自己的照片

**页面上传**：点击 Add memories 选择图片，点击 Folder 选择整个文件夹。

**自动加载**：将图片放进 images/，并在 images/manifest.json 列出文件名：

~~~json
["photo-01.jpg", "photo-02.jpg", "photo-03.png"]
~~~

没有 manifest 或图片无法读取时，会使用示例图片作为占位内容。页面上传的照片只在当前浏览器页面中处理，不会上传到服务器。

## 本地运行

项目使用原生 ES Modules，需要通过本地 HTTP 服务运行，不要直接双击 index.html：

~~~bash
python3 -m http.server 8000
~~~

然后打开 http://localhost:8000。

## 技术

- [Three.js 0.160](https://threejs.org/) — 3D 场景与粒子渲染
- 原生 JavaScript ES Modules — 动画时间轴、照片布局与界面
- Three.js EffectComposer / UnrealBloomPass — 克制的柔光效果

## 项目结构

~~~text
index.html          页面入口
css/style.css       页面排版与样式
js/
  main.js           场景启动与连续动画循环
  config.js         粒子数量、颜色和画质分档
  scene.js          渲染器、相机、灯光和后期
  tree.js           粒子树、螺旋光带、爱心与动画时间轴
  particle.js       照片粒子的位置与运动
  photos.js         照片加载和树身排布
  snow.js           星空粒子
  capture.js        画面导出
  ui.js             上传、保存和简洁状态提示
  utils.js          通用工具
images/             示例照片与照片清单
~~~

## License

MIT，见 [LICENSE](LICENSE)。

<div align="center">

**Merry Christmas.**

</div>