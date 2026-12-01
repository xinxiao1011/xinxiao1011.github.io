// 本地静态服务器：用于在浏览器预览数字孪生（ES 模块需要 http 访问）
//
// 第 42 轮：加「构建指纹」——JS 的 import 说明符统一追加 ?v=<build>。
// 第 49 轮（用户反馈"截图里改了、我这边刷新还是旧的"）补两处漏洞：
//   ① index.html 里 `<script src="./js/app.js">` 之前**没有**版本号 —— 浏览器缓存里的
//      旧 app.js 会一直命中，它再去 import 旧 build 的 viewer.js，整页就永远停在旧版；
//      现在 HTML 也在服务端改写，把 .js/.css 引用统一加上 ?v=<build>。
//   ② BUILD 之前是启动时算一次，之后改文件不重启服务就永远不变；现在每次请求按 mtime 现算
//      （1 秒缓存），改完刷新就换新指纹，不依赖重启。
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = __dirname;
const PORT = process.env.PORT || 8137;
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.md': 'text/markdown; charset=utf-8', '.py': 'text/plain; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8', '.csv': 'text/csv; charset=utf-8',
  '.stl': 'model/stl', '.gltf': 'model/gltf+json',
};

// 构建指纹：js/ 与 styles.css 的最新 mtime（每次请求现算，1 秒内复用）
let _b = { at: 0, v: '0' };
function buildId() {
  const now = Date.now();
  if (now - _b.at < 1000) return _b.v;
  let t = 0;
  const walk = d => {
    let list = [];
    try { list = fs.readdirSync(d, { withFileTypes: true }); } catch (_) { return; }
    list.forEach(e => {
      const f = path.join(d, e.name);
      if (e.isDirectory()) walk(f);
      else if (/\.(js|css)$/.test(e.name)) {
        try { t = Math.max(t, fs.statSync(f).mtimeMs); } catch (_) { }
      }
    });
  };
  walk(path.join(ROOT, 'js'));
  try { t = Math.max(t, fs.statSync(path.join(ROOT, 'styles.css')).mtimeMs); } catch (_) { }
  _b = { at: now, v: Math.round(t).toString(36) };
  return _b.v;
}

// 给相对 import 加版本号
const bust = (js, B) => js
  .replace(/(\bfrom\s*)(['"])(\.{1,2}\/[^'"?]+\.js)\2/g, (m, a, q, u) => `${a}${q}${u}?v=${B}${q}`)
  .replace(/(\bimport\s*\(\s*)(['"])(\.{1,2}\/[^'"?]+\.js)\2/g, (m, a, q, u) => `${a}${q}${u}?v=${B}${q}`)
  .replace(/(\bimport\s+)(['"])(\.{1,2}\/[^'"?]+\.js)\2/g, (m, a, q, u) => `${a}${q}${u}?v=${B}${q}`);

/** HTML 改写：所有本地 .js/.css 引用加 ?v=<build>，并在副标题里打出 build 号（便于肉眼确认是否新版） */
function bustHtml(html, B) {
  let out = html.replace(/(\b(?:src|href)=)(['"])(\.\/[^'"?]+\.(?:js|css))\2/g,
    (m, a, q, u) => `${a}${q}${u}?v=${B}${q}`);
  // 副标题打版本号：用户一眼就能看出页面是新是旧
  out = out.replace(/(<div class="sub">)([^<]*)(<\/div>)/,
    (m, a, txt, c) => `${a}${txt} · build ${B}${c}`);
  // 注入版本号 + 「发现新版本」提示：改了代码而页面没刷时，右下角会自己冒按钮
  out = out.replace('</head>', `<script>window.__BUILD='${B}';</script>\n</head>`);
  out = out.replace('</body>', `<script>
(function(){
  var B = window.__BUILD || '';
  setInterval(function(){
    fetch('/__build?t=' + Date.now(), { cache: 'no-store' })
      .then(function(r){ return r.json(); })
      .then(function(d){
        if (!d || !d.build || d.build === B) return;
        if (document.getElementById('__newbuild')) return;
        var b = document.createElement('button');
        b.id = '__newbuild';
        b.textContent = '发现新版本 · 点击刷新';
        b.style.cssText = 'position:fixed;right:16px;bottom:96px;z-index:99;padding:10px 14px;border-radius:10px;' +
          'border:1px solid #22d3ee;background:#0e2434;color:#7ee7ff;font:12px/1.4 system-ui,sans-serif;cursor:pointer;' +
          'box-shadow:0 8px 24px rgba(0,0,0,.5)';
        b.onclick = function(){ location.reload(); };
        document.body.appendChild(b);
      }).catch(function(){});
  }, 15000);
})();
</script>
</body>`);
  return out;
}

const NO_CACHE = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
  'Pragma': 'no-cache',
  'Expires': '0',
};

http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/__build') {                       // 版本查询（页面轮询用）
    res.writeHead(200, Object.assign({ 'Content-Type': 'application/json; charset=utf-8' }, NO_CACHE));
    res.end(JSON.stringify({ build: buildId() }));
    return;
  }
  if (p === '/') p = '/index.html';
  const file = path.join(ROOT, p);
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404, Object.assign({ 'Content-Type': 'text/plain; charset=utf-8' }, NO_CACHE));
    res.end('404');
    return;
  }
  const ext = path.extname(file);
  const type = MIME[ext] || 'application/octet-stream';
  const B = buildId();
  const head = Object.assign({ 'Content-Type': type, 'X-Build': B }, NO_CACHE);

  // 第 122 轮：资料中心归档件（docs/files/）与模型（models/）原样返回。
  // 之前不分青红皂白给所有 .js 加 ?v=、给所有 .html 注入刷新脚本，
  // 会把归档的源码/存档网页改得跟原件不一致。
  const isArchive = p.startsWith('/docs/files/') || p.startsWith('/models/');

  if (ext === '.js' && !isArchive) {
    res.writeHead(200, head);
    res.end(bust(fs.readFileSync(file, 'utf8'), B));
    return;
  }
  if (ext === '.html' && !isArchive) {
    res.writeHead(200, head);
    res.end(bustHtml(fs.readFileSync(file, 'utf8'), B));
    return;
  }
  res.writeHead(200, head);
  fs.createReadStream(file).pipe(res);
}).listen(PORT, () => console.log(`digital-twin server on http://127.0.0.1:${PORT}  build=${buildId()}`));
