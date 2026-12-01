/**
 * 第 136 轮：在固定台俯视平面图上叠加 50 mm 网格 + 世界坐标刻度 + 现有盒子轮廓 + 特征标注。
 */
const fs = require('fs');
const {
  createCanvas, loadImage, registerFont,
} = (() => { try { return require('canvas'); } catch (e) { return {}; } })();

if (!createCanvas) {
  console.error('no canvas module');
  process.exit(2);
}
