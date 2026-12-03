/* ============================================================
 * 资料中心（第 85 轮）
 * ------------------------------------------------------------
 * 把「桌面/数字孪生文件夹」与「WorkBuddy」里的文档接进界面：
 *   · 顶栏「资料中心」按钮打开全屏抽屉
 *   · 左侧按分组列出全部条目（8 条流程 / 86 轮日志 / 项目文档 / 数据网页）
 *   · 右侧阅读区：Markdown 自渲染（含表格、代码、引用）、JSON 高亮、HTML 内嵌
 *   · 标题即时过滤 + 正文全文检索（首次检索会把 md 拉下来缓存）
 * 索引与原件由 tools/import_docs.js 生成到 docs/，本模块只读。
 * ============================================================ */
const $ = id => document.getElementById(id);

let IDX = null;
const byId = new Map();
const cache = new Map();      // id -> 原文
let curId = null;
let activeGroup = '';
let query = '';
let ftHits = null;            // [{id, snip}]
let ftTimer = 0;
let ftSeq = 0;

/* ---------------- 文本转义 / Markdown → HTML ---------------- */
function esc(s) {
  return String(s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function inlineMd(s) {
  s = s.replace(/`([^`]+)`/g, (m, a) => '<code>' + a + '</code>');
  s = s.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
  s = s.replace(/(^|[^*\w])\*([^*\s][^*]*?)\*/g, '$1<i>$2</i>');
  s = s.replace(/~~([^~]+)~~/g, '<s>$1</s>');
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g,
    '<a href="$2" target="_blank" rel="noreferrer">$1</a>');
  return s;
}

const CJK = /[\u3000-\u303f\u4e00-\u9fa5\uff00-\uffef]$/;

/** 段落内换行合并：中文之间不加空格，英文之间加一个空格 */
function joinLines(arr) {
  let s = '';
  for (const raw of arr) {
    const t = raw.replace(/\s+$/, '');
    if (!s) s = t;
    else if (CJK.test(s) || CJK.test(t.charAt(0))) s += t;
    else s += ' ' + t;
  }
  return s;
}

const isSepRow = l => /\|/.test(l) && /^[\s|:\-]+$/.test(l) && /-/.test(l);

function cellsOf(line) {
  let s = line.trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|')) s = s.slice(0, -1);
  return s.split('|').map(x => x.trim());
}

function mdList(nodes) {
  if (!nodes.length) return '';
  const tag = nodes[0].ordered ? 'ol' : 'ul';
  let h = '<' + tag + '>';
  for (const n of nodes) {
    h += '<li>' + inlineMd(esc(n.text)) + (n.children ? mdList(n.children) : '') + '</li>';
  }
  return h + '</' + tag + '>';
}

function md2html(src) {
  const lines = String(src).replace(/\r\n?/g, '\n').split('\n');
  const out = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];

    // 围栏代码块
    let m = line.match(/^\s*```([\w+-]*)\s*$/);
    if (m) {
      const lang = m[1]; const buf = []; i++;
      while (i < lines.length && !/^\s*```/.test(lines[i])) buf.push(lines[i++]);
      i++;
      out.push('<pre class="md-code"' + (lang ? ' data-lang="' + esc(lang) + '"' : '') +
        '><code>' + esc(buf.join('\n')) + '</code></pre>');
      continue;
    }
    if (!line.trim()) { i++; continue; }

    // 分隔线
    if (/^\s*([-*_])\s*\1\s*\1[\s\-*_]*$/.test(line)) { out.push('<hr>'); i++; continue; }

    // 标题
    m = line.match(/^(#{1,6})\s+(.*?)\s*$/);
    if (m) {
      const lv = m[1].length;
      out.push('<h' + lv + '>' + inlineMd(esc(m[2])) + '</h' + lv + '>');
      i++; continue;
    }

    // 表格
    if (line.includes('|') && i + 1 < lines.length && isSepRow(lines[i + 1])) {
      const th = cellsOf(line).map(c => '<th>' + inlineMd(esc(c)) + '</th>').join('');
      const al = cellsOf(lines[i + 1]).map(c => /^:-+:$/.test(c) ? 'center' : /-+:$/.test(c) ? 'right' : 'left');
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].trim() && lines[i].includes('|')) {
        const td = cellsOf(lines[i]).map((c, k) =>
          '<td class="ta-' + (al[k] || 'left') + '">' + inlineMd(esc(c)) + '</td>').join('');
        rows.push('<tr>' + td + '</tr>');
        i++;
      }
      out.push('<div class="md-table"><table><thead><tr>' + th + '</tr></thead><tbody>' +
        rows.join('') + '</tbody></table></div>');
      continue;
    }

    // 引用块
    if (/^\s*>/.test(line)) {
      const buf = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) buf.push(lines[i++].replace(/^\s*>\s?/, ''));
      out.push('<blockquote>' + md2html(buf.join('\n')) + '</blockquote>');
      continue;
    }

    // 列表（支持缩进嵌套）
    if (/^\s*([-*+]|\d+[.)])\s+/.test(line)) {
      const roots = []; const stack = [];
      while (i < lines.length) {
        if (!lines[i].trim()) {
          if (i + 1 < lines.length && /^\s*([-*+]|\d+[.)])\s+/.test(lines[i + 1])) { i++; continue; }
          break;
        }
        const lm = lines[i].match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/);
        if (!lm) break;
        const indent = lm[1].replace(/\t/g, '    ').length;
        const node = { indent, ordered: /\d/.test(lm[2]), text: lm[3], children: null, parent: null };
        while (stack.length && stack[stack.length - 1].indent >= indent) stack.pop();
        if (stack.length) {
          const p = stack[stack.length - 1];
          (p.children || (p.children = [])).push(node);
        } else roots.push(node);
        stack.push(node);
        i++;
      }
      out.push(mdList(roots));
      continue;
    }

    // 段落
    const buf = [];
    while (i < lines.length && lines[i].trim()
      && !/^\s*(```|>|#{1,6}\s|([-*+]|\d+[.)])\s)/.test(lines[i])
      && !(lines[i].includes('|') && i + 1 < lines.length && isSepRow(lines[i + 1]))) {
      buf.push(lines[i++]);
    }
    if (buf.length) out.push('<p>' + inlineMd(esc(joinLines(buf))) + '</p>');
  }
  return out.join('\n');
}

/* ---------------- JSON 轻高亮 ---------------- */
function json2html(text) {
  let t = esc(text);
  t = t.replace(/"((?:[^"\\]|\\.)*)"(\s*:)?/g, (m, body, colon) =>
    colon
      ? '<span class="j-k">"' + body + '"</span>' + colon
      : '<span class="j-s">"' + body + '"</span>');
  t = t.replace(/\b(true|false|null)\b/g, '<span class="j-b">$1</span>');
  return t;
}

/* ---------------- 列表渲染 ---------------- */
const PAGE = 40;                  // 每组首屏条数：全量 4800+，一次性铺 DOM 会卡
const LIMIT = new Map();          // 组 -> 当前已展示条数
const COLLAPSED = new Set();      // 默认收起的分组

const BADGE = {
  json: 'JSON', html: 'HTML', js: 'JS', mjs: 'JS', py: 'PY', css: 'CSS', txt: 'TXT',
  csv: 'CSV', sh: 'SH', bat: 'BAT', ps1: 'PS1',
  png: 'IMG', jpg: 'IMG', jpeg: 'IMG', webp: 'IMG', gif: 'IMG', svg: 'SVG', bmp: 'IMG',
  glb: 'GLB', gltf: 'GLB', stl: 'STL', blend: 'BLEND', npy: 'NPY', ply: 'PLY',
  obj: 'OBJ', fbx: 'FBX', stp: 'STEP', step: 'STEP',
};

function matchQuery(it) {
  if (!query) return true;
  const q = query.toLowerCase();
  return it.title.toLowerCase().includes(q)
    || (it.excerpt || '').toLowerCase().includes(q)
    || it.src.toLowerCase().includes(q);
}

function rowHtml(it, snip) {
  const badge = BADGE[it.ext] || '';
  return '<div class="doc-row' + (it.id === curId ? ' is-active' : '') + '" data-id="' + it.id + '">'
    + '<div class="doc-row-t">' + esc(it.title)
    + (badge ? '<i class="doc-tag">' + badge + '</i>' : '') + '</div>'
    + '<div class="doc-row-s">' + esc(snip || it.excerpt || it.src) + '</div>'
    + '</div>';
}

function renderList() {
  const box = $('doc-list');
  if (!IDX) { box.innerHTML = '<div class="doc-empty">索引加载中…</div>'; return; }
  const keep = box.scrollTop;      // 全量 4800+ 条，重渲染后保持滚动位置，别把人弹回顶部

  if (query) {
    const hitIds = new Set((ftHits || []).map(h => h.id));
    const snips = new Map((ftHits || []).map(h => [h.id, '正文命中 · ' + h.snip]));
    const list = IDX.items.filter(it => matchQuery(it) || hitIds.has(it.id));
    const cap = LIMIT.get('__q') || 80;
    box.innerHTML = '<div class="doc-group-h"><span>' + (ftHits ? '检索结果' : '标题匹配')
      + '</span><b>' + list.length + '</b></div>'
      + (list.length
        ? list.slice(0, cap).map(it => rowHtml(it, snips.get(it.id))).join('')
        + (list.length > cap ? '<button class="doc-more" data-more="__q">显示更多 · 还有 '
          + (list.length - cap) + ' 项</button>' : '')
        : '<div class="doc-empty">没有匹配的文档</div>');
    box.scrollTop = keep;
    return;
  }

  let h = '';
  for (const g of IDX.groups) {
    if (activeGroup && activeGroup !== g.key) continue;
    const items = IDX.items.filter(it => it.group === g.key);
    if (!items.length) continue;

    const shut = COLLAPSED.has(g.key);
    h += '<div class="doc-group' + (shut ? ' is-collapsed' : '') + '">'
      + '<div class="doc-group-h" data-g="' + g.key + '">'
      + '<span>' + (shut ? '▸ ' : '▾ ') + esc(g.name) + '</span><b>' + items.length + '</b></div>'
      + (g.desc ? '<div class="doc-sub-desc">' + esc(g.desc) + '</div>' : '');
    if (shut) { h += '</div>'; continue; }

    const cap = LIMIT.get(g.key) || PAGE;
    const slice = items.slice(0, cap);

    if (g.subs) {                       // 大分组按来源目录再分一层
      const order = [];
      const map = new Map();
      for (const it of slice) {
        const k = it.sub || '其他';
        if (!map.has(k)) { map.set(k, []); order.push(k); }
        map.get(k).push(it);
      }
      for (const k of order) {
        h += '<div class="doc-sub">' + esc(k) + '<b>' + map.get(k).length + '</b></div>'
          + map.get(k).map(it => rowHtml(it)).join('');
      }
    } else {
      h += slice.map(it => rowHtml(it)).join('');
    }

    if (items.length > cap) {
      h += '<button class="doc-more" data-more="' + g.key + '">显示更多 · 还有 '
        + (items.length - cap) + ' 项</button>';
    }
    h += '</div>';
  }
  box.innerHTML = h || '<div class="doc-empty">没有条目</div>';
  box.scrollTop = keep;
}

/* ---------------- 阅读区 ---------------- */
function fmtSize(n) {
  if (!n && n !== 0) return '';
  return n >= 1073741824 ? (n / 1073741824).toFixed(2) + ' GB'
    : n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB'
      : n >= 1024 ? (n / 1024).toFixed(0) + ' KB' : n + ' B';
}

const IMG_EXT = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'bmp']);
const BIN_EXT = new Set(['glb', 'gltf', 'stl', 'blend', 'npy', 'ply', 'obj', 'fbx', 'stp', 'step', '3dm',
  // 第 176 轮：总库导入后新增的二进制类型，按「资产卡」展示，避免当文本读成乱码
  'prt', 'pdf', 'mp4', 'mov', 'avi', 'webm', 'zip', '7z', 'rar', 'exe', 'dll',
  'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx']);
const CODE_EXT = new Set(['js', 'mjs', 'py', 'css', 'txt', 'csv', 'sh', 'bat', 'ps1', 'glsl', 'yml', 'yaml', 'toml',
  'cmd', 'xml', 'reg', 'log', 'ini', 'conf']);

async function loadText(it) {
  if (cache.has(it.id)) return cache.get(it.id);
  const r = await fetch(it.url);
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const t = await r.text();
  cache.set(it.id, t);
  return t;
}

function metaRow(it, g) {
  const tail = it.url
    ? '<a href="' + it.url + '" target="_blank" rel="noreferrer">单独打开 ↗</a>'
    : '<span class="doc-warn">项目外文件 · 需在资源管理器打开</span>';
  return '<div class="doc-meta"><h2>' + esc(it.title) + '</h2>'
    + '<div class="doc-meta-row">'
    + '<span class="doc-chip">' + esc(g ? g.name : it.group) + '</span>'
    + '<span>' + esc(it.src) + '</span>'
    + (it.size ? '<span>' + fmtSize(it.size) + '</span>' : '')
    + (it.mtime ? '<span>' + String(it.mtime).slice(0, 10) + '</span>' : '')
    + tail
    + '</div></div><div class="doc-body"></div>';
}

async function openDoc(id) {
  const it = byId.get(id);
  if (!it) return;
  curId = id;
  renderList();
  const view = $('doc-view');
  const g = IDX.groups.find(x => x.key === it.group);
  view.innerHTML = metaRow(it, g);
  const body = view.querySelector('.doc-body');
  view.scrollTop = 0;

  // 图片：直接看图
  if (IMG_EXT.has(it.ext)) {
    if (!it.url) {
      body.innerHTML = '<div class="doc-note">该图片在项目目录外，未纳入本地服务范围：<br>'
        + esc(it.excerpt) + '</div>';
      return;
    }
    body.innerHTML = '<figure class="doc-figure"><img class="doc-img" src="' + it.url
      + '" alt="' + esc(it.title) + '" loading="lazy">'
      + '<figcaption>' + esc(it.excerpt) + ' · ' + fmtSize(it.size) + '</figcaption></figure>';
    return;
  }

  // 3D 资产：浏览器不能直接读，给信息卡
  if (BIN_EXT.has(it.ext)) {
    body.innerHTML = '<div class="doc-asset">'
      + '<div class="doc-asset-ico">' + esc((it.ext || '').toUpperCase()) + '</div>'
      + '<div class="doc-asset-main"><b>' + esc(it.title) + '</b>'
      + '<div class="doc-asset-row"><span>体积 ' + fmtSize(it.size) + '</span>'
      + '<span>修改 ' + String(it.mtime).slice(0, 10) + '</span></div>'
      + '<div class="doc-asset-path">' + esc(it.excerpt) + '</div>'
      + (it.url ? '<a class="doc-asset-btn" href="' + it.url + '" target="_blank" rel="noreferrer">在服务器中打开 ↗</a>'
        : '<div class="doc-note">该模型在项目目录之外，界面无法直接读取，请用资源管理器打开。</div>')
      + '</div></div>';
    return;
  }

  try {
    if (it.ext === 'html') {
      body.innerHTML = '<iframe class="doc-frame" src="' + it.url + '" title="' + esc(it.title) + '"></iframe>';
      return;
    }
    const text = await loadText(it);
    if (it.ext === 'json') {
      const cap = 160000;
      const cut = text.length > cap;
      body.innerHTML = '<pre class="doc-json">' + json2html(cut ? text.slice(0, cap) : text) + '</pre>'
        + (cut ? '<div class="doc-note">文件较大（' + fmtSize(it.size) + '），此处显示前 160 KB，' +
          '完整内容请点上方「单独打开」。</div>' : '');
      return;
    }
    if (CODE_EXT.has(it.ext)) {
      const cap = 200000;
      const cut = text.length > cap;
      body.innerHTML = '<pre class="doc-code" data-lang="' + it.ext + '"><code>'
        + esc(cut ? text.slice(0, cap) : text) + '</code></pre>'
        + (cut ? '<div class="doc-note">文件较大，此处显示前 200 KB。</div>' : '');
      return;
    }
    body.innerHTML = '<article class="md">' + md2html(text) + '</article>';
  } catch (e) {
    body.innerHTML = '<div class="doc-empty">读取失败：' + esc(e.message) + '</div>';
  }
}

/* ---------------- 全文检索 ---------------- */
const FT_EXT = new Set(['md', 'js', 'mjs', 'py', 'css', 'txt', 'json', 'html']);

async function runFullText(q) {
  const seq = ++ftSeq;
  const needle = q.toLowerCase();
  const todo = IDX.items
    .filter(it => FT_EXT.has(it.ext) && it.url && it.size < 400000 && !cache.has(it.id))
    .slice(0, 1600);
  let k = 0;
  const worker = async () => {
    while (k < todo.length) {
      const it = todo[k++];
      try { cache.set(it.id, await (await fetch(it.url)).text()); }
      catch (_) { cache.set(it.id, ''); }
    }
  };
  await Promise.all(Array.from({ length: 8 }, worker));
  if (seq !== ftSeq || !query) return;

  const res = [];
  for (const it of IDX.items) {
    if (!FT_EXT.has(it.ext)) continue;
    const txt = cache.get(it.id) || '';
    const at = txt.toLowerCase().indexOf(needle);
    if (at >= 0) res.push({ id: it.id, snip: txt.slice(Math.max(0, at - 24), at + 76).replace(/\s+/g, ' ') });
  }
  ftHits = res.slice(0, 60);
  renderList();
}

/* ---------------- 抽屉开关 ---------------- */
let opened = false;

function setOpen(v) {
  opened = v;
  const d = $('doc-drawer');
  d.classList.toggle('is-open', v);
  document.body.classList.toggle('doc-open', v);
  const btn = $('btn-docs');
  if (btn) btn.classList.toggle('on', v);
  if (v && !curId && IDX && IDX.items.length) {
    openDoc(IDX.items[0].id);
  }
  if (v) setTimeout(() => $('doc-search').focus(), 60);
}

/* ---------------- 初始化 ---------------- */
export async function initDocs() {
  const btn = $('btn-docs');
  /* 第 178 轮：索引改为「首次点开资料中心才下载」。
     docs/index.json 有 9.67 MB —— 启动就拉的话，慢网络（GitHub Pages）下首屏会被
     拖到十几分钟；改成懒加载后，首屏只下模型和脚本。 */
  if (btn) btn.addEventListener('click', () => { openDocs(); });
  $('doc-close').addEventListener('click', () => setOpen(false));
  $('doc-drawer').addEventListener('click', e => {
    if (e.target.id === 'doc-drawer') setOpen(false);
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && opened) setOpen(false);
  });

  // 分组折叠 / 展开、加载更多
  $('doc-list').addEventListener('click', e => {
    const more = e.target.closest('.doc-more');
    if (more) {
      const k = more.dataset.more;
      const step = k === '__q' ? 120 : 200;
      const cur = LIMIT.get(k) || (k === '__q' ? 80 : PAGE);
      LIMIT.set(k, cur + step);
      renderList();
      return;
    }
    const gh = e.target.closest('.doc-group-h');
    if (gh) {
      const k = gh.dataset.g;
      if (e.shiftKey) {                    // Shift 点标题：只看这一组
        activeGroup = activeGroup === k ? '' : k;
      } else if (COLLAPSED.has(k)) {
        COLLAPSED.delete(k);
      } else {
        COLLAPSED.add(k);
      }
      renderList();
      return;
    }
    const row = e.target.closest('.doc-row');
    if (row) openDoc(row.dataset.id);
  });

  // 搜索
  const input = $('doc-search');
  input.addEventListener('input', () => {
    query = input.value.trim();
    ftHits = null;
    renderList();
    clearTimeout(ftTimer);
    if (query.length >= 2) {
      ftTimer = setTimeout(() => runFullText(query), 320);
    }
  });

  // 支持 index.html#docs 直接打开资料中心（方便收藏 / 外链）
  if (location.hash === '#docs') openDocs(true);
}

/** 把 docs/index.json 拉下来并填好分组 / 计数（首次点开资料中心时才调用） */
async function loadIndex() {
  try {
    IDX = await (await fetch('docs/index.json')).json();
  } catch (e) {
    /* 第 187 轮：发布版仓库不再携带 docs/（只公开网页本身），索引缺失时直接隐藏入口，
     * 不让访客点开一个空抽屉。 */
    $('doc-stat').textContent = '索引缺失';
    renderList();
    console.warn('[资料中心] docs/index.json 读取失败（发布版未附带 docs/）', e);
    const btn0 = $('btn-docs');
    if (btn0) btn0.style.display = 'none';
    if (opened) setOpen(false);
    return;
  }
  IDX.items.forEach(it => byId.set(it.id, it));
  IDX.groups.forEach(g => { if (g.collapsed) COLLAPSED.add(g.key); });
  const cnt = $('doc-count');
  if (cnt) cnt.textContent = IDX.total;
  $('doc-stat').textContent = IDX.total + ' 份 · ' + IDX.groups.length + ' 组 · 引用 '
    + fmtSize(IDX.bytes);
  renderList();
  console.log('[资料中心] 已载入 ' + IDX.total + ' 份资料，引用数据 ' + fmtSize(IDX.bytes));
}

/** 打开 / 关闭资料中心；首次打开时才下载索引（9.67 MB 不占首屏） */
async function openDocs(force) {
  const v = force === true ? true : !opened;
  setOpen(v);
  if (v && !IDX) {
    await loadIndex();
    if (!curId && IDX && IDX.items.length) openDoc(IDX.items[0].id);
    renderList();
  }
}
