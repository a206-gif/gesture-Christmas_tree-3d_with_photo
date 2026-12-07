<div align="center">

# Merry Christmas — A Winter Light Story

**A silver stardust Christmas tree drawn beneath a flowing northern sky.**

[**▶ 在线体验**](https://a206-gif.github.io/gesture-Christmas_tree-3d_with_photo/) · [English](README.en.md)

[![Three.js](https://img.shields.io/badge/three.js-r160-000000?style=flat-square&logo=three.js&logoColor=white)](https://threejs.org/)
[![License](https://img.shields.io/badge/license-MIT-blue?style=flat-square)](LICENSE)

</div>

---

## 体验

页面根据参考短片重建为一段自动播放的冬夜光影动画：

1. 一颗银白八芒星从画面左侧划过，留下流动光尾。
2. 湖面上逐渐出现椭圆形星尘涟漪。
3. 银白色粒子从底部向上聚拢，形成圣诞树。
4. 多圈纤细的白色螺旋光线沿树身逐圈显现。
5. 树顶星芒稳定下来，红、金、绿彩球，金色铃铛与雪花装饰逐渐亮起。
6. 底部中央淡入手写体 **Merry Christmas**。

背景由深蓝夜空、缓慢流动的青绿/蓝紫/洋红极光、远山剪影和湖面反光组成。粒子与星空保持细微漂浮，辉光控制在柔和范围内。

## 操作

无需摄像头或手势，打开页面即自动播放。

- 按 U 选择照片。
- 按 F 选择整个照片文件夹。
- 上传的照片会作为额外回忆挂在树上。
- 鼠标与触摸视角保持锁定，以保留参考短片的构图。

## 本地运行

项目使用原生 ES Modules，需要通过本地 HTTP 服务运行：

~~~bash
python3 -m http.server 8000
~~~

然后打开 http://localhost:8000。

## 技术

- Three.js 0.160 — 粒子树、螺旋光线、星芒与装饰物
- 原生 JavaScript ES Modules — 自动动画时间轴
- CSS — 动态极光、远山剪影、湖面与排版

## 项目结构

~~~text
index.html          页面入口与左侧代码排版
css/style.css       极光、山脉、湖面和手写标题
js/
  main.js           自动动画循环
  config.js         粒子数量、树形尺寸和画质
  scene.js          透明 3D 图层、相机和柔光
  tree.js           银白粒子树、螺旋线、八芒星、装饰物
  particle.js       用户照片粒子
  photos.js         照片导入与树身排布
  snow.js           背景星空粒子
  capture.js        图片导出模块
  ui.js             旧版界面模块（当前电影构图不加载）
~~~

## License

MIT，见 [LICENSE](LICENSE)。

<div align="center">

**Merry Christmas.**

</div>