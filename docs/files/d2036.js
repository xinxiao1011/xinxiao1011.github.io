// 通用 GLB 单体查看器：按包围盒自动布机位，出 6 张正交/轴测图
const puppeteer = require('puppeteer-core'), http = require('http'), path = require('path'), fs = require('fs');
const ROOT = 'C:/Users/MECHREVO/WorkBuddy/2026-11-16-16-57-46/digital-twin';
const GLB = process.argv[2] || 'models/unload_arm_stl.glb';
const TAG = process.argv[3] || 'stl';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
const server = http.createServer((q, s) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => {
    if (e) { s.writeHead(404); return s.end('nf'); }
    s.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); s.end(d);
  });
});
const wait = ms => new Promise(r => setTimeout(r, ms));

const HTML = `<!doctype html><html><head><meta charset="utf-8"><style>
html,body{margin:0;height:100%;background:#0f1216;overflow:hidden}canvas{display:block}
</style>
<script type="importmap">{"imports":{"three":"/lib/three.module.min.js","three/addons/":"/lib/jsm/"}}</script>
</head><body><script type="module">
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
const W = innerWidth, H = innerHeight;
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(W, H); renderer.setPixelRatio(1);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x0f1216);
scene.add(new THREE.HemisphereLight(0xffffff, 0x333844, 2.2));
const d1 = new THREE.DirectionalLight(0xffffff, 2.4); d1.position.set(1, 1.6, 1.2); scene.add(d1);
const d2 = new THREE.DirectionalLight(0xffffff, 1.2); d2.position.set(-1.2, 0.8, -1); scene.add(d2);
const camera = new THREE.PerspectiveCamera(35, W / H, 0.01, 100000);
const loader = new GLTFLoader();
window.__m = null;
loader.load('/${GLB}', g => {
  const o = g.scene; scene.add(o);
  const bb = new THREE.Box3().setFromObject(o);
  const c = bb.getCenter(new THREE.Vector3()), s = bb.getSize(new THREE.Vector3());
  window.__info = { center: [c.x, c.y, c.z], size: [s.x, s.y, s.z], min: [bb.min.x, bb.min.y, bb.min.z], max: [bb.max.x, bb.max.y, bb.max.z] };
  const R = Math.max(s.x, s.y, s.z);
  window.__cam = (dx, dy, dz, zoom) => {
    const k = R * (zoom || 1.7);
    camera.position.set(c.x + dx * k, c.y + dy * k, c.z + dz * k);
    camera.lookAt(c); camera.updateMatrixWorld(true);
    renderer.render(scene, camera);
  };
  // 地面网格帮助判断朝向
  const grid = new THREE.GridHelper(R * 3, 20, 0x223044, 0x1a2230);
  grid.position.set(c.x, bb.min.y - R * 0.02, c.z); scene.add(grid);
  window.__ready = true;
  renderer.render(scene, camera);
}, undefined, e => { window.__err = String(e); });
window.addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); });
</script></body></html>`;

(async () => {
  const tmp = path.join(ROOT, '_checks/_view.html');
  fs.mkdirSync(path.join(ROOT, '_checks'), { recursive: true });
  fs.writeFileSync(tmp, HTML, 'utf-8');
  await new Promise(r => server.listen(9342, r));
  const b = await puppeteer.launch({
    executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    headless: 'new', protocolTimeout: 900000,
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-sandbox']
  });
  const pg = await b.newPage(); await pg.setViewport({ width: 900, height: 780 });
  const errs = []; pg.on('pageerror', e => errs.push(e.message));
  pg.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await pg.goto('http://127.0.0.1:9342/_checks/_view.html?v=' + Date.now(), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__ready || window.__err, { timeout: 120000 });
  const err = await pg.evaluate(() => window.__err || null);
  if (err) { console.log('加载失败', err); await b.close(); server.close(); return; }
  const info = await pg.evaluate(() => window.__info);
  console.log('bbox min', info.min.map(v => +v.toFixed(2)), 'max', info.max.map(v => +v.toFixed(2)));
  console.log('size   ', info.size.map(v => +v.toFixed(2)), 'center', info.center.map(v => +v.toFixed(2)));
  const views = [
    ['front', 0, 0.12, 1], ['back', 0, 0.1, -1], ['left', -1, 0.12, 0], ['right', 1, 0.12, 0],
    ['top', 0.001, 1, 0.001], ['iso', 0.85, 0.62, 0.85],
  ];
  for (const [n, dx, dy, dz] of views) {
    await pg.evaluate(([a, b2, c2]) => window.__cam(a, b2, c2, 1.55), [dx, dy, dz]);
    await wait(240);
    await pg.screenshot({ path: path.join(ROOT, `_checks/${TAG}_${n}.png`) });
    console.log('  shot', `${TAG}_${n}`);
  }
  console.log('pageerror:', errs.length ? errs.join('\n') : '无');
  await b.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
