/**
 * 机械臂抓取控制面板
 * ---------------------------------------------------------------------------
 * 用户要求：做一个「控制机械臂抓取盒子并放进固定台」的控制面板，也贴在 HMI
 * 控制台（工作台_工装71）的斜面上，与已有的「传送带控制面板」共存、不删除。
 *
 * 设计参考（工业 HMI / ISA-101 高性能 HMI 规范）：
 *   1. 色彩语义：绿=启动/运行、红=急停、黄=复位/待机、灰=未激活。
 *   2. 核心操作按钮（启动/急停/复位）居中排布，触控热区足够大，防误触。
 *   3. 顶部状态灯 + 状态文字，实时反馈「待机 / 运行中 / 已完成 / 已急停」。
 *   4. 底部一条工序进度条，展示「接近→夹取→提升→搬运→放置→抬升→回位」7 段进度。
 *
 * 交互：点击按钮通过 raycast 命中面板 + UV 判定，映射到 PickPlaceAction 的
 * trigger() / stop() / reset()。
 */

import * as THREE from 'three';
import { measureHmiSlope } from './hmisurface.js';

const PANEL_W = 0.46;      // 面板宽（米）
const PANEL_H = 0.16;      // 面板高（米）
const LIFT = 0.003;        // 沿法线外移

// 画布像素尺寸
const CW = 512, CH = 180;

// 按钮像素区域（四按钮：搬运/启动/急停/复位）
const BTN_MOVE  = { x0: 16,  y0: 58, x1: 136, y1: 158 };   // 搬运（青，三段式：盒子台→传送带→固定台）
const BTN_START = { x0: 144, y0: 58, x1: 264, y1: 158 };   // 启动（绿，两段式：传送带取盒→固定台）
const BTN_STOP  = { x0: 272, y0: 58, x1: 372, y1: 158 };   // 急停（红）
const BTN_RESET = { x0: 380, y0: 58, x1: 496, y1: 158 };   // 复位（黄）

export class ArmControlPanel {
  /**
   * @param {THREE.Object3D} hmiMesh  HMI 控制台网格
   * @param {THREE.Scene} scene        场景
   * @param {number} [upOffset=-0.09] 沿斜面 up 方向偏移（负=朝下，与传送带面板错开）
   */
  constructor(hmiMesh, scene, upOffset = -0.09) {
    this.hmiMesh = hmiMesh;
    this.scene = scene;
    this.state = 'idle';          // idle | running | done | stopped

    const geo = measureHmiSlope(hmiMesh);
    if (!geo) { this.valid = false; return; }
    this.valid = true;
    this.slope = geo;
    this.upOffset = upOffset;
    this.progress = 0;            // 0~1 工序进度

    this.#build(geo, upOffset);
  }

  #build(geo, upOffset) {
    const cv = document.createElement('canvas');
    cv.width = CW; cv.height = CH;
    this.canvas = cv;
    const ctx = cv.getContext('2d');
    this.ctx = ctx;
    this.#draw(ctx);

    const tex = new THREE.CanvasTexture(cv);
    tex.anisotropy = 4;
    tex.colorSpace = THREE.SRGBColorSpace;
    this.texture = tex;

    const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(PANEL_W, PANEL_H), mat);
    plane.name = 'ArmControlPanel';
    plane.userData.cn = '机械臂抓取控制面板';
    plane.userData.noBatch = true;
    plane.renderOrder = 5;
    plane.castShadow = false;
    plane.receiveShadow = false;

    const m = new THREE.Matrix4().makeBasis(geo.right, geo.up, geo.normal);
    plane.quaternion.setFromRotationMatrix(m);
    plane.position.copy(geo.center).addScaledVector(geo.up, upOffset || 0).addScaledVector(geo.normal, LIFT);

    this.mesh = plane;
    this.scene.add(plane);
  }

  #draw(ctx) {
    const W = CW, H = CH;
    ctx.clearRect(0, 0, W, H);

    // 面板底（深色金属）
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#1b2530');
    bg.addColorStop(0.5, '#141c26');
    bg.addColorStop(1, '#0e151d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // 外框
    ctx.strokeStyle = '#3b4a5a'; ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, W - 8, H - 8);
    ctx.strokeStyle = 'rgba(90,200,255,.18)'; ctx.lineWidth = 1;
    ctx.strokeRect(8, 8, W - 16, H - 16);

    // 标题（左上）
    ctx.fillStyle = '#9fd8ff';
    ctx.font = '600 22px "HarmonyOS Sans SC", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('机械臂抓取', 18, 30);

    // 状态灯 + 文字（右上）
    const st = this.state;
    const lamp = st === 'running' ? ['#aef6c0', '#16a34a', '运行中']
               : st === 'moving'  ? ['#9fe8f0', '#0e7490', '搬运中']
               : st === 'stopped' ? ['#ffd0d0', '#dc2626', '已急停']
               : st === 'done'    ? ['#bfe8ff', '#0ea5e9', '已完成']
               :                    ['#ffe9b8', '#d9a520', '待机'];
    ctx.save();
    const lx = W - 92, ly = 24, lr = 7;
    const g = ctx.createRadialGradient(lx, ly, 1, lx, ly, lr + 6);
    g.addColorStop(0, lamp[0]); g.addColorStop(1, lamp[1]);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(lx, ly, lr, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = '#d7e6f2';
    ctx.font = '500 17px "HarmonyOS Sans SC", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(lamp[2], lx + 13, ly + 6);
    ctx.restore();

    // 四个按钮
    this.#drawButton(ctx, BTN_MOVE,  '搬运', '#0e7490', '#0b5a72', '#9fe8f0', st === 'moving');
    this.#drawButton(ctx, BTN_START, '启动', '#0e9f5a', '#0b7d47', '#aef6c0', st === 'running');
    this.#drawButton(ctx, BTN_STOP,  '急停', '#d23a3a', '#a82c2c', '#ffd0d0', false);
    this.#drawButton(ctx, BTN_RESET, '复位', '#c99216', '#a8760f', '#ffe9b8', false);

    // 工序进度条（底部）
    const px = 16, py = H - 14, pw = W - 32, ph = 7;
    ctx.fillStyle = '#1d2631';
    ctx.fillRect(px, py, pw, ph);
    const fw = pw * Math.max(0, Math.min(1, this.progress));
    const pg = ctx.createLinearGradient(px, 0, px + pw, 0);
    pg.addColorStop(0, '#22d3ee'); pg.addColorStop(1, '#38bdf8');
    ctx.fillStyle = pg;
    ctx.fillRect(px, py, fw, ph);
    ctx.strokeStyle = 'rgba(120,140,160,.4)'; ctx.lineWidth = 1;
    ctx.strokeRect(px, py, pw, ph);
  }

  #drawButton(ctx, r, label, c0, c1, ring, active) {
    const w = r.x1 - r.x0, h = r.y1 - r.y0;
    const cx = (r.x0 + r.x1) / 2, cy = (r.y0 + r.y1) / 2;
    ctx.save();
    const grad = ctx.createLinearGradient(0, r.y0, 0, r.y1);
    grad.addColorStop(0, active ? c0 : '#2a3542');
    grad.addColorStop(1, active ? c1 : '#1d2631');
    ctx.fillStyle = grad;
    this.#roundRect(ctx, r.x0, r.y0, w, h, 14);
    ctx.fill();
    ctx.strokeStyle = active ? ring : 'rgba(120,140,160,.5)';
    ctx.lineWidth = 2.5;
    this.#roundRect(ctx, r.x0, r.y0, w, h, 14);
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = active ? '#ffffff' : '#8fa2b4';
    ctx.font = '700 25px "HarmonyOS Sans SC", system-ui, sans-serif';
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

  hitButton(uv) {
    if (!uv) return null;
    const x = uv.x * CW, y = (1 - uv.y) * CH;
    if (this.#inRect(x, y, BTN_MOVE))  return 'move';
    if (this.#inRect(x, y, BTN_START)) return 'start';
    if (this.#inRect(x, y, BTN_STOP))  return 'stop';
    if (this.#inRect(x, y, BTN_RESET)) return 'reset';
    return null;
  }
  #inRect(x, y, r) { return x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1; }

  setState(state, progress = this.progress) {
    this.state = state;
    this.progress = progress;
    this.#draw(this.ctx);
    this.texture.needsUpdate = true;
  }

  dispose() {
    if (this.mesh) { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.scene.remove(this.mesh); }
    if (this.texture) this.texture.dispose();
  }
}
