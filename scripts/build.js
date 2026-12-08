/**
 * build.js — 用 data/ 里的书目数据生成纯静态网站到 site/
 *
 * 用法: node scripts/build.js [--base=/reword/]
 *
 * 页面结构(仿 Project Gutenberg 经典版式):
 *   index.html               首页:搜索 + 最新发布书目列表
 *   books/<id>/index.html    图书详情:书目记录表 + 在线阅读入口 + 下载
 *   read/<id>/index.html     在线阅读器:原文 / 译文 / 双语对照三种模式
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

// ---------- 模板 ----------
function layout({ title, content }) {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<link rel="icon" href="${u('assets/favicon.svg')}" type="image/svg+xml">
<link rel="stylesheet" href="${u('assets/style.css')}">
</head>
<body>
<header class="pg-header">
  <div class="wrap">
    <div class="pg-logo"><a href="${u('')}">${esc(CONFIG.siteTitle)}</a></div>
    <div class="pg-tagline">${esc(CONFIG.siteTagline)}</div>
  </div>
</header>
${content}
<footer class="pg-footer">
  <div class="wrap">
    <p><strong>${esc(CONFIG.siteTitle)}</strong> — 本站收录的所有图书均为<strong>公有领域(Public Domain)作品</strong>,原文来源包括 <a href="https://www.gutenberg.org" rel="noopener" target="_blank">Project Gutenberg</a> 等公有领域书目。</p>
    <p>本站收录公有领域(Public Domain)图书,提供英文原文、中文译文与逐段双语对照阅读。部分英文电子书文件由 gutenberg.org 官方服务器提供。</p>
  </div>
</footer>
</body>
</html>`;
}

function searchBox() {
  return `<form class="pg-search" action="${u('')}" method="get" onsubmit="return false">
  <input id="search" type="search" placeholder="搜索书名、作者…" autocomplete="off">
  <button type="submit">搜索</button>
</form>`;
}

/** 首页:PG 经典式“最新发布”列表 */
function buildIndexPage(catalog) {
  const items = catalog
    .map((m, i) => {
      const href = u(`books/${m.id}/`);
      const dl = `下载:<a href="https://www.gutenberg.org/ebooks/${m.id}.epub.noimages" target="_blank" rel="noopener">英文 EPUB</a> · <a href="https://www.gutenberg.org/ebooks/${m.id}.kf8.images" target="_blank" rel="noopener">Kindle</a> · <a href="https://www.gutenberg.org/cache/epub/${m.id}/pg${m.id}.txt" target="_blank" rel="noopener">英文 TXT</a>${m.hasZh ? ` · <a href="${u(`downloads/${m.id}.epub`)}">中文 EPUB</a> · <a href="${u(`downloads/${m.id}.zh.txt`)}">中文 TXT</a>` : ''}`;
      return `<li class="pg-book">
  <span class="pg-book-num">${i + 1}.</span>
  <a class="pg-book-cover" href="${href}"><img src="${u(`assets/covers/${m.id}.${m.hasCover ? 'jpg' : 'svg'}`)}" alt=""></a>
  <span class="pg-book-info">
    <a class="pg-book-title" href="${href}">${esc(m.title)}</a>
    <span class="pg-book-author">— ${esc(m.author)}</span>
    <span class="pg-book-meta">语言:英语 · 编号 #${m.id} · 已附中文全译</span>
    <span class="pg-book-dl">${dl}</span>
  </span>
</li>`;
    })
    .join('\n');

  const content = `<div class="wrap pg-main">
<div class="pg-searchbar">${searchBox()}</div>
<nav class="pg-nav">
  <a href="${u('')}">最新发布</a>
  <a href="https://www.gutenberg.org/ebooks/" target="_blank" rel="noopener">Gutenberg 书目</a>
  <a href="https://www.gutenberg.org/browse/scores/top" target="_blank" rel="noopener">Gutenberg 热门榜</a>
</nav>
<div class="pg-cols">
  <main class="pg-content">
    <h2>最新发布</h2>
    <ul class="pg-booklist">${items}</ul>
    <h2>关于本站</h2>
    <p>本站收录<strong>公有领域</strong>经典图书(原文来源包括 Project Gutenberg 等),提供<strong>英文原文、中文全译、逐段双语对照</strong>三种在线阅读方式。</p>
  </main>
  <aside class="pg-side">
    <h3>在线阅读</h3>
    <ul class="pg-sidelinks">
      ${catalog.map((m) => `<li><a href="${u(`read/${m.id}/?mode=both`)}">${esc(m.title)}<br><small>双语对照</small></a></li>`).join('\n      ')}
    </ul>
  </aside>
</div>
</div>
<script src="${u('assets/catalog.js')}"></script>`;

  return layout({ title: `${CONFIG.siteTitle} — ${CONFIG.siteTagline}`, content });
}

/** 图书详情页:书目记录 + 三种阅读入口 + 下载表 */
function buildDetailPage(meta) {
  const hasZh = !!meta.hasZh; // 由 main() 在合并译文时设置
  const readBase = u(`read/${meta.id}/`);

  const biblio = [
    ['作者', esc(meta.author)],
    ['书名', esc(meta.title)],
    ['语言', '英语(附中文全译)'],
    ['主题', esc(meta.subjects.slice(0, 3).join('; ') || '—')],
    ['电子书编号', `#${meta.id}`],
    ['发布日期', esc(meta.year || '—')],
    ['版权状态', '美国公有领域(Public domain)'],
    ['下载次数', `${Number(meta.downloads).toLocaleString('zh-CN')}`]
  ]
    .map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`)
    .join('\n');

  const downloads = [
    ['EPUB(无插图)', `https://www.gutenberg.org/ebooks/${meta.id}.epub.noimages`, '适合大多数阅读器'],
    ['Kindle', `https://www.gutenberg.org/ebooks/${meta.id}.kf8.images`, 'MOBI/AZW3 格式'],
    ['Plain Text UTF-8', `https://www.gutenberg.org/cache/epub/${meta.id}/pg${meta.id}.txt`, '纯文本']
  ]
    .map(
      ([label, href, note]) =>
        `<tr><td><a href="${href}" target="_blank" rel="noopener">${label}</a></td><td>${note}</td><td><a href="${href}" target="_blank" rel="noopener">下载</a></td></tr>`
    )
    .join('\n');

  const content = `<div class="wrap pg-main">
<div class="pg-crumb"><a href="${u('')}">首页</a> &gt; ${esc(meta.title)}</div>
<h1 class="pg-booktitle">${esc(meta.title)} <span class="pg-booktitle-by">by ${esc(meta.author)}</span></h1>

<div class="pg-detail">
  <div class="pg-detail-body">
    <h2>在线阅读</h2>
    <div class="read-modes">
      <a class="read-mode" href="${readBase}?mode=en"><strong>英文原文</strong><small>The Great Gatsby, original text</small></a>
      <a class="read-mode" href="${readBase}?mode=zh"><strong>中文译文</strong><small>中文全译 · 逐段对应</small></a>
      <a class="read-mode read-mode-primary" href="${readBase}?mode=both"><strong>双语对照</strong><small>左右互照 · 推荐</small></a>
    </div>

    <h2>书目记录</h2>
    <table class="biblio">${biblio}</table>

    <h2>下载本书 <small>(英文原文,由 gutenberg.org 提供)</small></h2>
    <table class="dl-table">
      <tr><th>格式</th><th>说明</th><th></th></tr>
      ${downloads}
    </table>
    ${hasZh ? `<h2>下载中文译本 <small>(由 reword 生成)</small></h2>
    <table class="dl-table">
      <tr><th>格式</th><th>说明</th><th></th></tr>
      <tr><td><a href="${u(`downloads/${meta.id}.epub`)}">EPUB</a></td><td>电子书,含封面与章节目录</td><td><a href="${u(`downloads/${meta.id}.epub`)}">下载</a></td></tr>
      <tr><td><a href="${u(`downloads/${meta.id}.zh.txt`)}">Plain Text UTF-8</a></td><td>纯文本</td><td><a href="${u(`downloads/${meta.id}.zh.txt`)}">下载</a></td></tr>
    </table>` : ''}
    <p class="pg-note">中文译文版权归 reword 所有,仅供学习交流;译文如有疑义,以英文原文为准。</p>
  </div>
  <div class="pg-detail-cover">
    <img src="${u(`assets/covers/${meta.id}.${meta.hasCover ? 'jpg' : 'svg'}`)}" alt="${esc(meta.title)} 封面">
    <a class="pg-readcta" href="${readBase}?mode=both">开始阅读 →</a>
  </div>
</div>
</div>`;

  return layout({ title: `${meta.title} by ${meta.author} — ${CONFIG.siteTitle}`, content });
}

/** 阅读器页 */
function buildReaderPage(meta) {
  const content = `<div class="reader" data-book-id="${meta.id}">
<header class="reader-bar">
  <a class="reader-back" href="${u(`books/${meta.id}/`)}">‹ ${esc(meta.title)}</a>
  <nav class="mode-tabs" id="mode-tabs">
    <button data-mode="en" title="English original">原文</button>
    <button data-mode="zh" title="中文译文">译文</button>
    <button data-mode="both" title="中英对照">双语</button>
  </nav>
  <div class="reader-tools">
    <button id="btn-toc" class="tool" title="目录 (T)">目录</button>
    <button id="btn-font-dec" class="tool" title="减小字号">A−</button>
    <button id="btn-font-inc" class="tool" title="增大字号">A+</button>
  </div>
</header>
<nav id="toc" class="toc" hidden></nav>
<main id="reader-main" class="reader-main">
  <div id="reader-page" class="reader-page"><p>正在加载…</p></div>
</main>
<footer class="reader-nav">
  <button id="btn-prev" class="btn">上一页</button>
  <div class="progress"><div id="progress-bar" class="progress-bar"></div></div>
  <span id="reader-pos" class="tool tool-static">…</span>
  <button id="btn-next" class="btn btn-primary">下一页</button>
</footer>
</div>
<script>window.READER_BASE = ${JSON.stringify(BASE)};</script>
<script src="${u('assets/reader.js')}"></script>`;

  return layout({ title: `阅读:${meta.title} — ${CONFIG.siteTitle}`, content });
}

// ---------- 构建 ----------
function main() {
  const catalogFile = path.join(DATA_DIR, 'catalog.json');
  if (!fs.existsSync(catalogFile)) {
    console.error('找不到 data/catalog.json,请先运行: npm run fetch && npm run segment');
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

  // 段落数据与译文
  fs.mkdirSync(path.join(SITE_DIR, 'assets', 'books'), { recursive: true });
  fs.mkdirSync(path.join(SITE_DIR, 'assets', 'translations'), { recursive: true });
  fs.mkdirSync(path.join(SITE_DIR, 'assets', 'covers'), { recursive: true });

  for (const m of catalog) {
    const bookDir = path.join(DATA_DIR, 'books', String(m.id));
    const parasFile = path.join(bookDir, 'paras.json');
    if (!fs.existsSync(parasFile)) {
      console.error(`缺少 ${parasFile},请先运行 node scripts/segment.js`);
      process.exit(1);
    }
    fs.copyFileSync(parasFile, path.join(SITE_DIR, 'assets', 'books', `${m.id}.json`));

    // 合并译文(若有);译文入库,放在仓库根 translations/ 目录
    let zh = null;
    const transDir = path.join(ROOT, 'translations', String(m.id));
    if (fs.existsSync(transDir)) {
      const parts = fs.readdirSync(transDir).filter((f) => f.endsWith('.json')).sort();
      if (parts.length) {
        zh = [].concat(...parts.map((f) => JSON.parse(fs.readFileSync(path.join(transDir, f), 'utf8'))));
        const en = JSON.parse(fs.readFileSync(parasFile, 'utf8'));
        if (zh.length !== en.paragraphs.length) {
          console.error(`⚠ 译文段落数(${zh.length})与原文(${en.paragraphs.length})不符: #${m.id}`);
          process.exit(1);
        }
        fs.writeFileSync(path.join(SITE_DIR, 'assets', 'translations', `${m.id}.zh.json`), JSON.stringify(zh));
        m.hasZh = true;
      }
    }

    // 生成中文译本下载(TXT + EPUB)
    if (zh) {
      const ebook = require('./lib/ebook.js');
      const { paragraphs } = JSON.parse(fs.readFileSync(parasFile, 'utf8'));
      const coverBuf = m.hasCover ? fs.readFileSync(path.join(bookDir, 'cover.jpg')) : null;
      const dlDir = path.join(SITE_DIR, 'downloads');
      fs.mkdirSync(dlDir, { recursive: true });
      fs.writeFileSync(path.join(dlDir, `${m.id}.zh.txt`), ebook.buildTxt({ title: m.title, author: m.author, paragraphs, zh }), 'utf8');
      fs.writeFileSync(path.join(dlDir, `${m.id}.epub`), ebook.buildEpub({ id: m.id, title: m.title, author: m.author, paragraphs, zh, cover: coverBuf }));
    }

    if (m.hasCover) {
      fs.copyFileSync(path.join(bookDir, 'cover.jpg'), path.join(SITE_DIR, 'assets', 'covers', `${m.id}.jpg`));
    } else {
      fs.writeFileSync(
        path.join(SITE_DIR, 'assets', 'covers', `${m.id}.svg`),
        `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="360"><rect width="240" height="360" rx="6" fill="#7a1f1f"/><text x="120" y="190" font-size="20" fill="#f5efe0" text-anchor="middle" font-family="serif">${esc(m.title)}</text></svg>`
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
  console.log(`  基础路径: ${BASE === '/' ? '/(根路径)' : BASE}`);
  console.log(`  本地预览: npm run preview`);
}

function dirSize(p) {
  let total = 0;
  for (const e of fs.readdirSync(p, { withFileTypes: true })) {
    const full = path.join(p, e.name);
    total += e.isDirectory() ? dirSize(full) : fs.statSync(full).size;
  }
  return total;
}

main();
