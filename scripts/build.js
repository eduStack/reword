/**
 * build.js — 用 data/ 里的书目数据生成纯静态网站到 site/
 *
 * 用法: node scripts/build.js [--base=/gutenberg/]
 *   --base  站点的子路径(GitHub Pages 项目站点为 /<仓库名>/),
 *           本地预览默认 "/"
 *
 * 页面结构:
 *   index.html               书目总览(服务端渲染卡片 + 前端搜索/筛选/排序)
 *   books/<id>/index.html    书籍详情(元数据、下载链接)
 *   read/<id>/index.html     在线阅读器(前端按需加载纯文本并分页)
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'data');
const SRC_ASSETS = path.join(ROOT, 'src', 'assets');
const SITE_DIR = path.join(ROOT, 'site');
const CONFIG = JSON.parse(fs.readFileSync(path.join(ROOT, 'config.json'), 'utf8'));

// ---------- 参数 ----------
const baseArg = (process.argv.find((a) => a.startsWith('--base=')) || '').split('=')[1];
const BASE = normalizeBase(baseArg || CONFIG.basePath || '/');

function normalizeBase(p) {
  if (!p || p === '/') return '/';
  return '/' + p.replace(/^\/+|\/+$/g, '') + '/';
}

// ---------- 小工具 ----------
const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const u = (p) => BASE + p.replace(/^\//, '');

const LANG_NAMES = {
  en: '英语', zh: '中文', de: '德语', fr: '法语', it: '意大利语', es: '西班牙语',
  pt: '葡萄牙语', ru: '俄语', nl: '荷兰语', sv: '瑞典语', da: '丹麦语', fi: '芬兰语',
  la: '拉丁语', grc: '古希腊语', el: '现代希腊语', pl: '波兰语', hu: '匈牙利语',
  cs: '捷克语', no: '挪威语', is: '冰岛语', ga: '爱尔兰语', cy: '威尔士语',
  eo: '世界语', he: '希伯来语', ar: '阿拉伯语', ja: '日语', ko: '韩语',
  tr: '土耳其语', id: '印尼语'
};
const langName = (code) => LANG_NAMES[code] || code;

/** 归一化搜索串:小写 + 去变音符号,供前端子串匹配 */
const searchNorm = (s) =>
  String(s ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

// ---------- 模板 ----------
function layout({ title, content, extraHead = '', bodyClass = '' }) {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(CONFIG.siteTagline)}">
<link rel="icon" href="${u('assets/favicon.svg')}" type="image/svg+xml">
<link rel="stylesheet" href="${u('assets/style.css')}">
${extraHead}
</head>
<body class="${bodyClass}">
<header class="site-header">
  <div class="wrap">
    <a class="site-title" href="${u('')}">${esc(CONFIG.siteTitle)}</a>
    <span class="site-tagline">${esc(CONFIG.siteTagline)}</span>
  </div>
</header>
${content}
<footer class="site-footer">
  <div class="wrap">
    <p>书目数据与文本来自 <a href="https://www.gutenberg.org" rel="noopener" target="_blank">Project Gutenberg</a>(美国公有领域作品)。</p>
    <p>本站为静态镜像与阅读界面,电子书文件由 Gutenberg 官方服务器提供。</p>
  </div>
</footer>
</body>
</html>`;
}

/** 占位封面 SVG(书无封面时使用) */
function placeholderCover(id, title) {
  const palettes = [
    ['#8b5e3c', '#f3e5d0'], ['#3c6e71', '#dff2f4'], ['#7d5ba6', '#efe6f7'],
    ['#a64d4d', '#f9e8e8'], ['#4a6b3d', '#e9f2e2'], ['#b07d2b', '#f9f0dc']
  ];
  const [bg, fg] = palettes[id % palettes.length];
  const glyph = [...title.trim()][0] || '书';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="360" viewBox="0 0 240 360">
<rect width="240" height="360" rx="8" fill="${bg}"/>
<rect x="20" y="24" width="6" height="312" rx="3" fill="rgba(255,255,255,.35)"/>
<text x="130" y="205" font-size="96" fill="${fg}" text-anchor="middle"
  font-family="Georgia, 'Songti SC', 'Noto Serif CJK SC', serif">${esc(glyph)}</text>
</svg>`;
}

function bookCard(meta, coverExt) {
  const href = u(`books/${meta.id}/`);
  const search = searchNorm(`${meta.title} ${meta.author} ${meta.subjects.join(' ')}`);
  return `<a class="card" href="${href}"
  data-search="${esc(search)}" data-lang="${esc(meta.lang)}"
  data-title="${esc(meta.title)}" data-author="${esc(meta.author)}" data-dl="${meta.downloads}">
<div class="cover"><img loading="lazy" src="${u(`assets/covers/${meta.id}.${coverExt}`)}" alt="${esc(meta.title)} 封面"><span class="badge">${esc(langName(meta.lang))}</span></div>
<h3 class="card-title" title="${esc(meta.title)}">${esc(meta.title)}</h3>
<p class="card-author">${esc(meta.author)}</p>
</a>`;
}

function buildIndexPage(catalog) {
  const cards = catalog
    .map((m) => bookCard(m, m.hasCover ? 'jpg' : 'svg'))
    .join('\n');
  const langs = [...new Set(catalog.map((m) => m.lang))].sort();

  const content = `<main class="wrap">
<section class="toolbar">
  <input id="search" class="search" type="search" placeholder="搜索书名 / 作者 / 主题…" autocomplete="off">
  <select id="lang-filter" class="select">
    <option value="">全部语言</option>
    ${langs.map((l) => `<option value="${esc(l)}">${esc(langName(l))}</option>`).join('')}
  </select>
  <select id="sort" class="select">
    <option value="downloads">按热度排序</option>
    <option value="title">按书名排序</option>
    <option value="author">按作者排序</option>
  </select>
  <span id="count" class="count" aria-live="polite"></span>
</section>
<section id="grid" class="grid">${cards}</section>
<p id="empty" class="empty" hidden>没有匹配的书籍。</p>
</main>
<script src="${u('assets/catalog.js')}"></script>`;

  return layout({
    title: `${CONFIG.siteTitle} — ${CONFIG.siteTagline}`,
    content
  });
}

function buildDetailPage(meta) {
  const readLink = meta.hasText
    ? `<a class="btn btn-primary" href="${u(`read/${meta.id}/`)}" id="btn-read">开始阅读</a>`
    : `<span class="btn btn-disabled" title="该书无纯文本版本">暂无在线阅读</span>`;

  const downloads = [
    ['EPUB', `${meta.id}.epub.noimages`, '大多数阅读器'],
    ['Kindle', `${meta.id}.kf8.images`, 'Kindle 设备'],
    ['纯文本 TXT', `cache/epub/${meta.id}/pg${meta.id}.txt`, '通用']
  ]
    .map(
      ([label, p, note]) =>
        `<a class="dl-item" href="https://www.gutenberg.org/ebooks/${p}" rel="noopener" target="_blank">
          <span class="dl-label">${label}</span><span class="dl-note">${note}</span>
        </a>`
    )
    .join('');

  const content = `<main class="wrap detail">
<nav class="breadcrumb"><a href="${u('')}">← 返回书目</a></nav>
<article class="detail-card">
  <div class="detail-cover">
    <img src="${u(`assets/covers/${meta.id}.${meta.hasCover ? 'jpg' : 'svg'}`)}" alt="${esc(meta.title)} 封面">
  </div>
  <div class="detail-info">
    <h1>${esc(meta.title)}</h1>
    <p class="detail-author">${esc(meta.author)}</p>
    <dl class="meta-list">
      <div><dt>语言</dt><dd>${esc(langName(meta.lang))}</dd></div>
      <div><dt>收录年份</dt><dd>${esc(meta.year || '—')}</dd></div>
      <div><dt>热度</dt><dd>${meta.downloads.toLocaleString('zh-CN')} 次下载</dd></div>
      <div><dt>版权</dt><dd>${esc(meta.rights)}</dd></div>
    </dl>
    ${
      meta.subjects.length
        ? `<div class="subjects">${meta.subjects.map((s) => `<span class="chip">${esc(s)}</span>`).join('')}</div>`
        : ''
    }
    <div class="actions">${readLink}
      <a class="btn" href="https://www.gutenberg.org/ebooks/${meta.id}" rel="noopener" target="_blank">在 Gutenberg 查看</a>
    </div>
    <section class="downloads">
      <h2>下载电子书</h2>
      <div class="dl-list">${downloads}</div>
    </section>
  </div>
</article>
</main>
<script>
// 若有本地阅读进度,把按钮改为"继续阅读"
(function () {
  var saved = null;
  try { saved = JSON.parse(localStorage.getItem('read-progress:${meta.id}')); } catch (e) {}
  var btn = document.getElementById('btn-read');
  if (saved && saved.pct > 1 && btn) {
    btn.textContent = '继续阅读 · 已读 ' + Math.round(saved.pct) + '%';
  }
})();
</script>`;

  return layout({ title: `${meta.title} — ${CONFIG.siteTitle}`, content });
}

function buildReaderPage(meta) {
  const content = `<div class="reader" data-book-id="${meta.id}" data-book-lang="${esc(meta.lang)}">
<header class="reader-bar">
  <a class="reader-back" href="${u(`books/${meta.id}/`)}">← ${esc(meta.title)}</a>
  <div class="reader-tools">
    <button id="btn-toc" class="tool" title="目录 (T)">目录</button>
    <button id="btn-font-dec" class="tool" title="减小字号">A−</button>
    <button id="btn-font-inc" class="tool" title="增大字号">A+</button>
    <span id="reader-pos" class="tool tool-static">…</span>
  </div>
</header>
<nav id="toc" class="toc" hidden></nav>
<main id="reader-main" class="reader-main"><div id="reader-page" class="reader-page"><p>正在加载文本…</p></div></main>
<footer class="reader-nav">
  <button id="btn-prev" class="btn">上一页</button>
  <div class="progress"><div id="progress-bar" class="progress-bar"></div></div>
  <button id="btn-next" class="btn btn-primary">下一页</button>
</footer>
</div>
<script>window.READER_BASE = ${JSON.stringify(BASE)};</script>
<script src="${u('assets/reader.js')}"></script>`;

  return layout({
    title: `阅读:${meta.title} — ${CONFIG.siteTitle}`,
    content,
    bodyClass: 'reader-body'
  });
}

// ---------- 构建 ----------
function dirSize(p) {
  let total = 0;
  for (const e of fs.readdirSync(p, { withFileTypes: true })) {
    const full = path.join(p, e.name);
    total += e.isDirectory() ? dirSize(full) : fs.statSync(full).size;
  }
  return total;
}

function main() {
  const catalogFile = path.join(DATA_DIR, 'catalog.json');
  if (!fs.existsSync(catalogFile)) {
    console.error('找不到 data/catalog.json,请先运行: npm run fetch');
    process.exit(1);
  }
  const catalog = JSON.parse(fs.readFileSync(catalogFile, 'utf8')).filter((m) => m.hasText);
  if (!catalog.length) {
    console.error('catalog.json 中没有可用书籍。');
    process.exit(1);
  }

  fs.rmSync(SITE_DIR, { recursive: true, force: true });

  // 静态资源
  fs.mkdirSync(path.join(SITE_DIR, 'assets'), { recursive: true });
  for (const f of ['style.css', 'catalog.js', 'reader.js', 'favicon.svg']) {
    fs.copyFileSync(path.join(SRC_ASSETS, f), path.join(SITE_DIR, 'assets', f));
  }

  // 书籍文本与封面
  fs.mkdirSync(path.join(SITE_DIR, 'assets', 'books'), { recursive: true });
  fs.mkdirSync(path.join(SITE_DIR, 'assets', 'covers'), { recursive: true });
  for (const m of catalog) {
    fs.copyFileSync(
      path.join(DATA_DIR, 'books', String(m.id), 'book.txt'),
      path.join(SITE_DIR, 'assets', 'books', `${m.id}.txt`)
    );
    if (m.hasCover) {
      fs.copyFileSync(
        path.join(DATA_DIR, 'books', String(m.id), 'cover.jpg'),
        path.join(SITE_DIR, 'assets', 'covers', `${m.id}.jpg`)
      );
    } else {
      fs.writeFileSync(
        path.join(SITE_DIR, 'assets', 'covers', `${m.id}.svg`),
        placeholderCover(m.id, m.title)
      );
    }
  }

  // 页面
  fs.writeFileSync(path.join(SITE_DIR, 'index.html'), buildIndexPage(catalog));
  let pages = 1;
  for (const m of catalog) {
    fs.mkdirSync(path.join(SITE_DIR, 'books', String(m.id)), { recursive: true });
    fs.writeFileSync(path.join(SITE_DIR, `books/${m.id}/index.html`), buildDetailPage(m));
    fs.mkdirSync(path.join(SITE_DIR, 'read', String(m.id)), { recursive: true });
    fs.writeFileSync(path.join(SITE_DIR, `read/${m.id}/index.html`), buildReaderPage(m));
    pages += 2;
  }
  fs.writeFileSync(path.join(SITE_DIR, '.nojekyll'), '');

  const sizeMB = (dirSize(SITE_DIR) / 1024 / 1024).toFixed(1);
  console.log(`构建完成:${catalog.length} 本书,${pages} 个页面,站点体积 ${sizeMB} MB`);
  console.log(`  基础路径: ${BASE === '/' ? '/(根路径,适合本地预览)' : BASE}`);
  console.log(`  本地预览: npm run preview`);
}

main();
