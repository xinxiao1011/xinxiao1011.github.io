#!/usr/bin/env node
/*
 * 资料中心 · 导入器
 * ---------------------------------------------------------------
 * 把两处来源里的文档收进 digital-twin/docs/，供界面「资料中心」面板浏览：
 *
 *   ① 桌面 / 数字孪生文件夹
 *        · 8 条分流程 Markdown + 00_流程总览 + README
 *        · flow_data.json / 流程总览.html
 *        · 任务日志/（86 轮 Markdown + 00_任务日志总览 + tasklog.json + 任务日志.html）
 *   ② WorkBuddy/（只收文档类 .md）
 *        · 交接日志、问题总结、digital-twin/README、各会话 .workbuddy/memory/*.md
 *
 * 产物：
 *   docs/files/<id>.<ext>   原件拷贝（id 为纯 ASCII，避免中文路径在 URL 里的编码问题）
 *   docs/index.json         分组 + 标题 + 来源 + 摘要，界面只读这一个文件
 *
 * 用法：
 *   node tools/import_docs.js
 * 新增轮次 / 改了文档后重跑即可，docs/ 会被整体重建。
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'docs');
const OUT_FILES = path.join(OUT, 'files');

const FLOW_DIR = 'C:/Users/MECHREVO/Desktop/数字孪生文件夹';
const TL_DIR = path.join(FLOW_DIR, '任务日志');
const WB_DIR = 'C:/Users/MECHREVO/WorkBuddy';

// 目录名黑名单：代码依赖、版本库、会话备份、以及本产物目录
const SKIP_NAMES = new Set([
  'node_modules', '.git', 'workspace', 'sessions', 'storecache_backup',
  'docs', 'frames', 'nx_fix', 'lib', 'models', '.modify_backup_meta',
]);

const GROUPS = [
  { key: 'flow', name: '分流程文档', desc: '8 条分流程逐段动作表 + 关键帧关节角' },
  { key: 'flowdata', name: '流程数据 / 网页', desc: 'flow_data.json、流程总览.html' },
  { key: 'tasklog', name: '任务日志', desc: '86 轮任务记录（正文 + 补充记录）' },
  { key: 'tasklogdata', name: '日志数据 / 网页', desc: 'tasklog.json、任务日志.html' },
  { key: 'project', name: '项目文档', desc: 'WorkBuddy 下的交接日志、成果总结与逐日记忆' },
];

/* ---------------- 工具 ---------------- */
function walk(dir, hit, depth = 0) {
  if (depth > 6) return;
  let list;
  try { list = fs.readdirSync(dir, { withFileTypes: true }); } catch (_) { return; }
  for (const e of list) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (SKIP_NAMES.has(e.name)) continue;
      walk(p, hit, depth + 1);
    } else {
      hit(p, e.name);
    }
  }
}

/** 首行 `# 标题` 作标题，没有就退回文件名 */
function pickTitle(file, base) {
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
  return base.replace(/\.(md|json|html?)$/i, '').replace(/_/g, ' ');
}

/** 纯文本摘要（粗剥 markdown 标记） */
function excerpt(file, ext) {
  if (ext === '.html') return '网页存档，可直接翻阅';
  let text = '';
  try { text = fs.readFileSync(file, 'utf8'); } catch (_) { return ''; }
  if (ext === '.json') return `JSON 数据 · ${(text.length / 1024).toFixed(0)} KB`;
  const plain = text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/^\s*\|.*$/gm, ' ')      // 表格行不进取样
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

/* ---------------- 采集 ---------------- */
const raw = [];
function add(file, group, sub, srcLabel) {
  const ext = path.extname(file).toLowerCase();
  if (!['.md', '.json', '.html', '.htm'].includes(ext)) return;
  // json / html 这类数据与自包含网页单独成组，不和正文文档混在一起
  const isData = ext === '.json' || ext === '.html' || ext === '.htm';
  const g = isData && group === 'flow' ? 'flowdata'
    : isData && group === 'tasklog' ? 'tasklogdata' : group;
  const base = path.basename(file);
  const [ok, on] = orderOf(base);
  raw.push({
    src: file,
    ext: ext === '.htm' ? '.html' : ext,
    group: g,
    sub: sub || '',
    srcLabel,
    title: pickTitle(file, base),
    order: ok * 10000 + on,
    excerpt: excerpt(file, ext),
    size: 0,
    mtime: 0,
  });
}

// ①-a 分流程文档（根目录）
walk(FLOW_DIR, (p, name) => {
  if (path.dirname(p) === path.normalize(FLOW_DIR) && /\.(md|json|html?)$/i.test(name)) {
    add(p, 'flow', '', '桌面/数字孪生文件夹');
  }
});
// ①-b 任务日志
walk(TL_DIR, (p, name) => {
  if (!/\.(md|json|html?)$/i.test(name)) return;
  const sub = path.dirname(p).toLowerCase() === path.normalize(TL_DIR).toLowerCase() ? '总览' : 'rounds';
  add(p, 'tasklog', sub, '桌面/数字孪生文件夹/任务日志' + (sub === 'rounds' ? '/rounds' : ''));
});
// ② WorkBuddy 文档
walk(WB_DIR, (p, name) => {
  if (!/\.md$/i.test(name)) return;
  const rel = path.relative(WB_DIR, p).split(path.sep);
  const isMem = rel.includes('memory');
  const sub = isMem ? (rel[0] + ' · memory') : (rel.length > 1 ? rel[0] : '根目录');
  add(p, 'project', sub, 'WorkBuddy/' + rel.slice(0, -1).join('/'));
});

/* ---------------- 落地 ---------------- */
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT_FILES, { recursive: true });

const GIDX = new Map(GROUPS.map((g, i) => [g.key, i]));
raw.sort((a, b) => {
  const ga = GIDX.get(a.group) - GIDX.get(b.group);
  if (ga) return ga;
  if (a.group === 'project') return a.sub.localeCompare(b.sub, 'zh') || a.title.localeCompare(b.title, 'zh');
  return a.order - b.order || a.title.localeCompare(b.title, 'zh');
});

const items = [];
let n = 0;
for (const r of raw) {
  n += 1;
  const id = 'd' + String(n).padStart(4, '0');
  const file = id + r.ext;
  try {
    fs.copyFileSync(r.src, path.join(OUT_FILES, file));
    const st = fs.statSync(r.src);
    r.size = st.size;
    r.mtime = st.mtime.toISOString();
  } catch (e) {
    console.warn('拷贝失败：' + r.src + ' → ' + e.message);
    continue;
  }
  items.push({
    id, title: r.title, group: r.group, sub: r.sub,
    ext: r.ext.replace('.', ''), file,
    size: r.size, mtime: r.mtime,
    src: r.srcLabel + '/' + path.basename(r.src),
    excerpt: r.excerpt,
  });
}

const groups = GROUPS.map(g => ({
  ...g,
  count: items.filter(i => i.group === g.key).length,
})).filter(g => g.count > 0);

const index = {
  generatedAt: new Date().toISOString(),
  total: items.length,
  bytes: items.reduce((s, i) => s + i.size, 0),
  sources: [
    { label: '桌面/数字孪生文件夹', path: FLOW_DIR },
    { label: 'WorkBuddy（文档类）', path: WB_DIR },
  ],
  groups,
  items,
};
fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(index, null, 1), 'utf8');

console.log('资料中心导入完成');
console.log('  条目 ' + items.length + ' 份 / ' + (index.bytes / 1024 / 1024).toFixed(2) + ' MB');
groups.forEach(g => console.log('  · ' + g.name.padEnd(10, ' ') + g.count + ' 份'));
console.log('  索引 ' + path.join(OUT, 'index.json'));
