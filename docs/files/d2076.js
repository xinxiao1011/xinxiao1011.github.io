/**
 * 传送带启停控制面板
 * ---------------------------------------------------------------------------
 * 用户要求：做一个「传送带启动/停止」控制面板，贴在 HMI 控制台（工作台_工装71）
 * 的斜面操作面板上，要求与斜面**紧贴、不悬空、不歪斜**。
 *
 * 实现要点：
 *   1. 斜面几何在运行时从 HMI 网格里动态量出（斜面主法线 + 面心 + 面内两主轴），
 *      不写死坐标 —— 保证无论模型怎么缩放/平移，面板都精确贴合斜面、不歪斜。
 *   2. 面板是一块 PlaneGeometry，铺 CanvasTexture 画的 UI（标题 + 启动/停止按钮 +
 *      状态指示灯），MeshBasicMaterial 自发光、不受场景光照影响，保证任何时候都看得清。
 *   3. 面板沿斜面法线外移 ~2mm 避免与斜面 Z-fighting，但肉眼完全贴合。
 *   4. 点击靠 raycast 命中面板后按 UV 坐标判定点的是「启动」还是「停止」，
 *      再切换传送带 belt.paused；状态灯随之变色。
 */

import * as THREE from 'three';
import { measureHmiSlope } from './hmisurface.js';

const PANEL_W = 0.46;      // 面板宽（沿斜面横向，米）
const PANEL_H = 0.16;      // 面板高（沿斜面爬坡方向，米）
const LIFT = 0.003;        // 沿法线外移量，避免与斜面 Z-fighting

// 画布像素尺寸（2x 保证高清）
const CW = 512, CH = 180;

// 按钮在画布里的像素区域（用于 UV 命中判定）
const BTN_START = { x0: 36,  y0: 46, x1: 228, y1: 152 };   // 启动（绿）
const BTN_STOP  = { x0: 284, y0: 46, x1: 476, y1: 152 };   // 停止（红）

export class BeltControlPanel {
  /**
   * @param {THREE.Object3D} hmiMesh  HMI 控制台网格（工作台_工装71）
   * @param {THREE.Scene} scene        场景（面板作为其子节点）
   * @param {number} [upOffset=0.09]   沿斜面 up 方向的偏移（米），正=朝上
   */
  constructor(hmiMesh, scene, upOffset = 0.09) {
    this.hmiMesh = hmiMesh;
    this.scene = scene;
    this.running = true;          // 传送带初始为运行中

    const geo = measureHmiSlope(hmiMesh);
    if (!geo) { this.valid = false; return; }
    this.valid = true;
    this.slope = geo;             // { center, normal, up, right, w, h }
    this.upOffset = upOffset;

    this.#build(geo, upOffset);
  }

  #build(geo, upOffset) {
    // 画布 UI
    const cv = document.createElement('canvas');
    cv.width = CW; cv.height = CH;
    this.canvas = cv;
    const ctx = cv.getContext('2d');
    this.ctx = ctx;
    this.#draw(ctx, this.running);

    const tex = new THREE.CanvasTexture(cv);
    tex.anisotropy = 4;
    tex.colorSpace = THREE.SRGBColorSpace;
    this.texture = tex;

    const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(PANEL_W, PANEL_H), mat);
    plane.name = 'BeltControlPanel';
    plane.userData.cn = '传送带控制面板';
    plane.userData.noBatch = true;
    plane.renderOrder = 5;                 // 保证盖在斜面上方、不遮挡时仍清晰
    plane.castShadow = false;
    plane.receiveShadow = false;

    // 定向：plane 默认法线 +Z、up +Y、right +X
    //   +Z → slope.normal，+Y → slope.up，+X → slope.right
    const m = new THREE.Matrix4().makeBasis(geo.right, geo.up, geo.normal);
    plane.quaternion.setFromRotationMatrix(m);
    // 中心：斜面面心 + 沿 up 偏移（让两个面板上下错开）+ 法线外移
    plane.position.copy(geo.center).addScaledVector(geo.up, upOffset || 0).addScaledVector(geo.normal, LIFT);

    this.mesh = plane;
    this.scene.add(plane);
  }

  /* ---- 重绘面板（running 变化时更新状态灯/按钮态） ---- */
  #draw(ctx, running) {
    const W = CW, H = CH;
    ctx.clearRect(0, 0, W, H);

    // 面板底（深色金属拉丝感）
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#1b2530');
    bg.addColorStop(0.5, '#141c26');
    bg.addColorStop(1, '#0e151d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // 外框 + 高光
    ctx.strokeStyle = '#3b4a5a';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, W - 8, H - 8);
    ctx.strokeStyle = 'rgba(90,200,255,.18)';
    ctx.lineWidth = 1;
    ctx.strokeRect(8, 8, W - 16, H - 16);

    // 标题（左上）
    ctx.fillStyle = '#9fd8ff';
    ctx.font = '600 22px "HarmonyOS Sans SC", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('传送带控制', 18, 30);

    // 状态指示灯 + 文字（右上）
    const on = running;
    ctx.save();
    const lx = W - 96, ly = 24, lr = 7;
    const g = ctx.createRadialGradient(lx, ly, 1, lx, ly, lr + 6);
    if (on) { g.addColorStop(0, '#aef6c0'); g.addColorStop(1, '#16a34a'); }
    else    { g.addColorStop(0, '#ffd0d0'); g.addColorStop(1, '#dc2626'); }
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(lx, ly, lr, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#d7e6f2';
    ctx.font = '500 17px "HarmonyOS Sans SC", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(on ? '运行中' : '已停止', lx + 13, ly + 6);
    ctx.restore();

    // 启动按钮
    this.#drawButton(ctx, BTN_START, '启 动', '#0e9f5a', '#0b7d47', '#aef6c0', running);
    // 停止按钮
    this.#drawButton(ctx, BTN_STOP, '停 止', '#d23a3a', '#a82c2c', '#ffd0d0', !running);
  }

  #drawButton(ctx, r, label, c0, c1, ring, active) {
    const w = r.x1 - r.x0, h = r.y1 - r.y0;
    const cx = (r.x0 + r.x1) / 2, cy = (r.y0 + r.y1) / 2;
    const rad = Math.min(w, h) / 2;

    // 圆角矩形按钮
    ctx.save();
    const grad = ctx.createLinearGradient(0, r.y0, 0, r.y1);
    grad.addColorStop(0, active ? c0 : '#2a3542');
    grad.addColorStop(1, active ? c1 : '#1d2631');
    ctx.fillStyle = grad;
    this.#roundRect(ctx, r.x0, r.y0, w, h, 16);
    ctx.fill();

    // 高光描边
    ctx.strokeStyle = active ? ring : 'rgba(120,140,160,.5)';
    ctx.lineWidth = 2.5;
    this.#roundRect(ctx, r.x0, r.y0, w, h, 16);
    ctx.stroke();
    ctx.restore();

    // 文字
    ctx.fillStyle = active ? '#ffffff' : '#8fa2b4';
    ctx.font = '700 30px "HarmonyOS Sans SC", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, cx, cy + 2);
    ctx.textBaseline = 'alphabetic';
  }

  #roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  /* ---- UV 命中判定：返回按钮 id 或 null ---- */
  hitButton(uv) {
    if (!uv) return null;
    const x = uv.x * CW, y = (1 - uv.y) * CH;   // v 翻转（plane 的 v 底部为 0）
    if (this.#inRect(x, y, BTN_START)) return 'start';
    if (this.#inRect(x, y, BTN_STOP))  return 'stop';
    return null;
  }

  #inRect(x, y, r) { return x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1; }

  /* ---- 切换传送带状态 ---- */
  setRunning(on) {
    if (this.running === on) return false;
    this.running = on;
    this.#draw(this.ctx, on);
    this.texture.needsUpdate = true;
    return true;
  }

  dispose() {
    if (this.mesh) { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.scene.remove(this.mesh); }
    if (this.texture) this.texture.dispose();
  }
}
