#!/usr/bin/env node
/*
 * 资料中心 · 导入器 v2（全量）
 * ---------------------------------------------------------------
 * v1（tools/legacy/import_docs_v1.js）只收 .md/.json/.html 三类文档。
 * v3 追加：项目包根目录（digital-twin 的上一级）里的交接日志、成果总结
 *         与包内 .workbuddy/memory 一并收进「项目文档」组，不再漏。
 *         另把 .log 纳入文本类（联调日志可检索）。
 * v2 把「磁盘上跟这个数字孪生有关的文件」整体收进来，分 9 组：
 *
 *   ① 分流程文档      桌面/数字孪生文件夹/*.md
 *   ② 流程数据 / 网页 flow_data.json、流程总览.html
 *   ③ 任务日志        任务日志/rounds/*.md + 总览
 *   ④ 日志数据 / 网页 tasklog.json、任务日志.html
 *   ⑤ 项目文档        WorkBuddy 下的交接日志、成果总结、各会话 memory
 *   ⑥ 工程代码        js/ 主程序、tools/ 建模与校验脚本、构建配置
 *   ⑦ 质检归档        tools/qa 探针脚本 + _checks/_sheet/_scratch 逐轮截图
 *   ⑧ 渲染图          项目根目录整机截图、桌面参考图
 *   ⑨ 3D 资产         models/*.glb|stl|blend、D:\WorkBuddy 源 STL（只登记不复制）
 *
 * 落地策略：
 *   · 文本类（md/json/html/js/py/css/txt…）复制到 docs/files/，可全文检索
 *   · 图片、模型等二进制走「原地引用」，index.json 里存相对 URL，不重复占盘
 *   · 项目外的文件（桌面、D 盘）本地服务器访问不到 → 只登记元信息，界面标注路径
 *
 * 用法：node tools/import_docs.js      （docs/ 每次整体重建）
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'docs');
const OUT_FILES = path.join(OUT, 'files');

const FLOW_DIR = 'C:/Users/MECHREVO/Desktop/数字孪生文件夹';
const TL_DIR = path.join(FLOW_DIR, '任务日志');
const WB_DIR = 'C:/Users/MECHREVO/WorkBuddy';
const ASSET_DIRS = ['D:/WorkBuddy/芯片', 'D:/WorkBuddy'];   // D 盘几何源（只登记清单）

// 父目录（完整项目包根）里的交接日志 / 成果总结 / 会话记忆 —— 不在 digital-twin 里，v3 起一并收
const PROJECT_DIR = path.dirname(ROOT);

// 工程代码扫描时跳过的目录：依赖、版本库、产物、模型（模型单独登记）
const SKIP_DIRS = new Set([
  'node_modules', '.git', '.modify_backup_meta', 'docs', 'lib', 'models',
  'frames', 'stl_src', 'storecache_backup', 'workspace', 'sessions', 'dist',
  '_docs',                       // tools/qa/_docs：自检截图输出目录，别把自检图也收进来
]);

const GROUPS = [
  { key: 'flow', name: '分流程文档', desc: '10 条分流程逐段动作表 + 关键帧关节角' },
  { key: 'flowdata', name: '流程数据 / 网页', desc: 'flow_data.json、流程总览.html' },
  { key: 'tasklog', name: '任务日志', desc: '逐轮任务记录（第 1 ~ 173 轮，含 2026-11-30 补录 10 轮）' },
  { key: 'tasklogdata', name: '日志数据 / 网页', desc: 'tasklog.json、任务日志.html' },
  { key: 'project', name: '项目文档', desc: '交接日志、成果总结与逐日记忆（含项目包根目录）', subs: true },
  { key: 'code', name: '工程代码', desc: '主程序 js/、建模与校验脚本 tools/、构建配置', subs: true },
  { key: 'qa', name: '质检归档', desc: 'qa 探针脚本与逐轮校验截图（量大，默认收起）', subs: true, lazy: true, collapsed: true },
  { key: 'media', name: '渲染图 / 对照图', desc: '整机截图、视角校验图（默认收起）', subs: true, lazy: true, collapsed: true },
  { key: 'assets', name: '3D 资产清单', desc: 'GLB / STL / BLEND 模型，原地打开不复制', subs: true },
];

const TEXT_EXT = new Set(['.md', '.json', '.html', '.htm', '.js', '.mjs', '.py', '.css', '.txt', '.csv', '.sh', '.bat', '.ps1', '.glsl', '.yml', '.yaml', '.toml', '.log']);
const IMG_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg', '.bmp']);
const ASSET_EXT = new Set(['.glb', '.gltf', '.stl', '.blend', '.npy', '.ply', '.obj', '.fbx', '.3dm', '.step', '.stp']);

const raw = [];

/* ---------------- 工具 ---------------- */
function walk(dir, hit, depth = 0, maxDepth = 8) {
  if (depth > maxDepth) return;
  let list;
  try { list = fs.readdirSync(dir, { withFileTypes: true }); } catch (_) { return; }
  for (const e of list) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (SKIP_DIRS.has(e.name)) continue;
      walk(p, hit, depth + 1, maxDepth);
    } else {
      hit(p, e.name);
    }
  }
}

/** 首行 `# 标题` 作标题（只对 .md 生效，避免把 Python 的 `# 注释` 当标题）；否则退回文件名 */
function cleanName(base) {
  return base.replace(/\.[^.]+$/, '').replace(/[_\s]+/g, ' ').trim();
}

function pickTitle(file, base) {
  if (path.extname(file).toLowerCase() !== '.md') return cleanName(base);
  let head = '';
  try {
    const fd = fs.openSync(file, 'r');
    const buf = Buffer.alloc(4096);
    const n = fs.readSync(fd, buf, 0, 4096, 0);
    fs.closeSync(fd);
    head = buf.slice(0, n).toString('utf8');
  } catch (_) { }
  const m = head.match(/^\uFEFF?#{1,2}\s+(.+?)\s*$/m);
  if (m) return m[1].replace(/\s*[|｜]\s*$/, '').trim();
  return cleanName(base);
}

/** 纯文本摘要（粗剥 markdown / 注释标记） */
function excerpt(file, ext) {
  if (ext === '.html' || ext === '.htm') return '网页存档，可直接翻阅';
  if (!TEXT_EXT.has(ext)) return '';
  let text = '';
  try { text = fs.readFileSync(file, 'utf8'); } catch (_) { return ''; }
  if (ext === '.json') return `JSON 数据 · ${(text.length / 1024).toFixed(0)} KB`;
  const plain = text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/^\s*\|.*$/gm, ' ')
    .replace(/[#>*`_~-]+/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  return plain.slice(0, 110);
}

/** 排序键：早期①~⑥ → 0xx；第 NNN 轮 → 1000+N；分流程 00~08 → 序号 */
function orderOf(name) {
  let m = name.match(/^早期\s*0*(\d+)/);
  if (m) return [0, +m[1]];
  m = name.match(/^第\s*0*(\d+)\s*轮/);
  if (m) return [1, +m[1]];
  m = name.match(/^(\d+)[_\.\-]/);
  if (m) return [2, +m[1]];
  return [3, 0];
}

const encPath = p => p.split('/').map(s => encodeURIComponent(s)).join('/');
const insideRoot = p => {
  const rel = path.relative(ROOT, p);
  return rel && !rel.startsWith('..') && !path.isAbsolute(rel);
};

/* ---------------- 采集 ---------------- */

/** 文本类：复制进 docs/files，按 ext 分流到数据组 */
function addText(file, group, sub, srcLabel, rank) {
  const ext = path.extname(file).toLowerCase();
  if (!TEXT_EXT.has(ext)) return;
  const isData = ext === '.json' || ext === '.html' || ext === '.htm';
  const g = isData && group === 'flow' ? 'flowdata'
    : isData && group === 'tasklog' ? 'tasklogdata' : group;
  const base = path.basename(file);
  const [ok, on] = orderOf(base);
  raw.push({
    kind: 'text',
    srcPath: file,
    ext: ext === '.htm' ? '.html' : ext,
    group: g,
    sub: sub || '',
    rank: rank == null ? 9 : rank,
    srcLabel,
    title: pickTitle(file, base),
    order: ok * 10000 + on,
    excerpt: excerpt(file, ext),
  });
}

/** 二进制（图片 / 模型）：项目内走原地引用；项目外只登记路径 */
function addLink(file, group, sub, srcLabel, rank) {
  const ext = path.extname(file).toLowerCase();
  const base = path.basename(file);
  const rel = insideRoot(file) ? path.relative(ROOT, file).split(path.sep).join('/') : '';
  let st = { size: 0, mtimeMs: 0 };
  try { st = fs.statSync(file); } catch (_) { }
  raw.push({
    kind: 'link',
    srcPath: file,
    ext,
    group,
    sub: sub || '',
    rank: rank == null ? 9 : rank,
    srcLabel,
    title: cleanName(base),
    url: rel ? encPath(rel) : '',
    size: st.size,
    mtime: new Date(st.mtimeMs || Date.now()).toISOString(),
    order: -st.mtimeMs,                       // 新文件在前
    excerpt: rel || file.replace(/\//g, '\\'),
  });
}

// ①-a 分流程文档（桌面根目录）
walk(FLOW_DIR, (p, name) => {
  if (path.dirname(p) !== path.normalize(FLOW_DIR)) return;
  if (/\.(md|json|html?)$/i.test(name)) addText(p, 'flow', '', '桌面/数字孪生文件夹');
}, 0, 1);

// ①-b 任务日志
walk(TL_DIR, (p, name) => {
  if (!/\.(md|json|html?)$/i.test(name)) return;
  const sub = path.dirname(p).toLowerCase() === path.normalize(TL_DIR).toLowerCase() ? '总览' : 'rounds';
  addText(p, 'tasklog', sub, '桌面/数字孪生文件夹/任务日志' + (sub === 'rounds' ? '/rounds' : ''));
});

// ② WorkBuddy 下的 .md：主会话（本项目所在会话）全收；其他会话只收与数字孪生相关的
const SESSION = path.basename(path.dirname(ROOT));
const REL_RE = /数字孪生|芯片|机械臂|IRB\s?1200|工作台|点胶|夹爪|吸盘|工件|三色灯|HMI|装配体|流水线/;

walk(WB_DIR, (p, name) => {
  if (!/\.md$/i.test(name)) return;
  const rel = path.relative(WB_DIR, p).split(path.sep);
  if (rel[0] !== SESSION && rel.length > 2) {
    let head = '';
    try { head = fs.readFileSync(p, 'utf8').slice(0, 8000); } catch (_) { }
    if (!REL_RE.test(head)) return;          // 跟数字孪生无关的会话记录，不收
  }
  const isMem = rel.includes('memory');
  const sub = isMem ? (rel[0] + ' · memory')
    : rel.length > 2 ? rel.slice(0, 2).join('/')
      : rel.length > 1 ? rel[0] : '根目录';
  addText(p, 'project', sub, 'WorkBuddy/' + rel.slice(0, -1).join('/'));
}, 0, 6);

// ②-b 项目包根：交接日志、成果总结、包内 .workbuddy/memory（v3 补）
walk(PROJECT_DIR, (p, name) => {
  const rel = path.relative(PROJECT_DIR, p).split(path.sep);
  if (rel[0] === path.basename(ROOT)) return;        // digital-twin 内部由 ③ 单独扫，别重复
  if (!/\.(md|txt|json|html?)$/i.test(name)) return;
  const sub = rel.length > 2 ? rel.slice(0, 2).join('/')
    : rel.length > 1 ? rel[0] : '项目包根';
  addText(p, 'project', sub,
    '芯片工作台数字孪生_完整项目/' + rel.slice(0, -1).join('/'), 0);
}, 0, 4);

// ③ 工程代码 + 图片：项目根 / js/ / tools/（含 qa 探针脚本）
walk(ROOT, (p, name) => {
  const ext = path.extname(name).toLowerCase();
  const rel = path.relative(ROOT, p).split(path.sep).join('/');
  if (/^package-lock\.json$/i.test(name)) return;          // 依赖锁文件，无阅读价值
  if (/\.bak\d*\./i.test(name)) return;                     // 手工备份
  if (/^models\//.test(rel) || /^docs\//.test(rel)) return;

  if (ext === '.md') {                                      // 项目内的 README 归项目文档
    addText(p, 'project', 'digital-twin', 'digital-twin/' + (path.dirname(rel) === '.' ? '' : path.dirname(rel)));
    return;
  }
  if (IMG_EXT.has(ext)) {                                   // 图片分到 质检归档 / 渲染图
    const dpath = path.dirname(rel);
    const dir = dpath === '.' ? [] : dpath.split('/');
    const isQA = /^_checks/.test(rel) || /^_sheet/.test(rel) || /^tools\/qa/.test(rel);
    const sub = dir.length === 0 ? '根目录'
      : dir.length > 2 ? dir.slice(0, 3).join('/') : dir.join('/');
    addLink(p, isQA ? 'qa' : 'media', sub, 'digital-twin/' + (dpath === '.' ? '.' : dpath));
    return;
  }
  if (!TEXT_EXT.has(ext)) return;
  if (rel === 'index.html') return;                         // 界面本体，不算资料
  const sub = rel.startsWith('js/') ? '主程序 js/'
    : rel.startsWith('tools/qa') ? 'tools/qa 探针脚本'
      : rel.startsWith('tools/legacy') ? 'tools/legacy 旧脚本'
        : rel.startsWith('tools/') && rel.split('/').length === 2 ? 'tools/ 建模脚本'
          : rel.startsWith('tools/') ? 'tools/' + rel.split('/')[1]
            : '项目根';
  // 组内顺序：主程序 → 建模脚本 → 探针脚本 → 旧脚本 → 根目录杂项
  const rank = sub === '主程序 js/' ? 0
    : sub === 'tools/ 建模脚本' ? 1
      : sub === 'tools/qa 探针脚本' ? 2
        : sub === 'tools/legacy 旧脚本' ? 3 : 4;
  addText(p, 'code', sub, 'digital-twin/' + (path.dirname(rel) === '.' ? '' : path.dirname(rel)), rank);
}, 0, 5);

// ④ 3D 资产清单：项目 models/ + D 盘几何源
walk(path.join(ROOT, 'models'), (p, name) => {
  const ext = path.extname(name).toLowerCase();
  if (!ASSET_EXT.has(ext) && ext !== '.json') return;
  const rel = path.relative(path.join(ROOT, 'models'), p).split(path.sep);
  addLink(p, 'assets', rel.length > 1 ? 'models/' + rel[0] : 'models/', 'digital-twin/models', 0);
}, 0, 3);

for (const dir of ASSET_DIRS) {
  let list = [];
  try { list = fs.readdirSync(dir, { withFileTypes: true }); } catch (_) { continue; }
  for (const e of list) {
    if (!e.isFile()) continue;
    const ext = path.extname(e.name).toLowerCase();
    if (!ASSET_EXT.has(ext)) continue;
    addLink(path.join(dir, e.name), 'assets', 'D 盘几何源（项目外，仅登记）',
      '（项目外）' + dir.replace(/\\/g, '/'), 1);
  }
}

/* ---------------- 落地 ---------------- */
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT_FILES, { recursive: true });

const GIDX = new Map(GROUPS.map((g, i) => [g.key, i]));
raw.sort((a, b) => {
  const ga = GIDX.get(a.group) - GIDX.get(b.group);
  if (ga) return ga;
  const ra = a.rank == null ? 9 : a.rank;
  const rb = b.rank == null ? 9 : b.rank;
  if (ra !== rb) return ra - rb;                 // 组内优先级（主程序 / 建模脚本 / …）
  if (a.sub !== b.sub) return a.sub < b.sub ? -1 : 1;
  return a.order - b.order || a.title.localeCompare(b.title, 'zh');
});

const items = [];
let n = 0;
let copiedBytes = 0;
let linkedBytes = 0;

for (const r of raw) {
  n += 1;
  const id = 'd' + String(n).padStart(4, '0');
  const item = {
    id,
    title: r.title,
    group: r.group,
    sub: r.sub,
    ext: r.ext.replace('.', ''),
    size: 0,
    mtime: '',
    src: r.srcLabel + '/' + path.basename(r.srcPath),
  };

  if (r.kind === 'text') {
    const file = id + r.ext;
    try {
      fs.copyFileSync(r.srcPath, path.join(OUT_FILES, file));
      const st = fs.statSync(r.srcPath);
      item.size = st.size;
      item.mtime = st.mtime.toISOString();
      copiedBytes += st.size;
    } catch (e) {
      console.warn('拷贝失败：' + r.srcPath + ' → ' + e.message);
      continue;
    }
    item.url = 'docs/files/' + encPath(file);
    item.excerpt = r.excerpt;
  } else {
    item.size = r.size || 0;
    item.mtime = r.mtime;
    item.url = r.url || '';
    item.link = true;
    item.excerpt = r.excerpt;
    if (r.group === 'assets') linkedBytes += item.size;
  }
  items.push(item);
}

const totalBytes = items.reduce((s, i) => s + i.size, 0);   // 含原地引用的图片与模型
const groups = GROUPS.map(g => {
  const list = items.filter(i => i.group === g.key);
  return {
    ...g,
    count: list.length,
    bytes: list.reduce((s, i) => s + i.size, 0),
  };
}).filter(g => g.count > 0);

const index = {
  generatedAt: new Date().toISOString(),
  version: 3,
  total: items.length,
  bytes: totalBytes,
  copiedBytes,
  sources: [
    { label: '桌面/数字孪生文件夹', path: FLOW_DIR },
    { label: 'WorkBuddy（文档类）', path: WB_DIR },
    { label: 'digital-twin 工程', path: ROOT },
    { label: 'D 盘几何源（只登记）', path: 'D:/WorkBuddy' },
  ],
  groups,
  items,
};
fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(index, null, 1), 'utf8');

/* ---------------- 报告 ---------------- */
const mb = b => (b / 1048576).toFixed(2) + ' MB';
console.log('资料中心导入完成（v2 全量）');
console.log('  条目 ' + items.length + ' 份 / 引用数据 ' + mb(totalBytes)
  + '（其中复制 ' + mb(copiedBytes) + '）');
groups.forEach(g => {
  console.log('  · ' + g.name.padEnd(12, ' ') + String(g.count).padStart(5) + ' 份  '
    + mb(g.bytes).padStart(12, ' '));
});
console.log('  索引 ' + path.join(OUT, 'index.json'));
