/**
 * build.js — 用仓库内的作品数据生成静态站点(构建不联网)
 *
 * 用法: node scripts/build.js [--base=/reword/]
 *
 * 输入(均在仓库内):
 *   works/<id>/meta.json        作品元数据:来源、版权依据、许可、下载链接
 *   works/<id>/original.json    原文段落 {paragraphs:[{t,h,c}], chapters, stats}
 *   works/<id>/cover.jpg        封面(可选)
 *   translations/<id>/chNN.json 中文译文(可选;须与原文逐段对齐)
 *   src/data/sources.json       "来源"页的数据
 *   src/pages/about.html        "关于"页的正文片段
 *   src/assets/*                样式与前端脚本
 *
 * 门禁:作品的版权判定不是"美国 ∩ 中国均为公有领域"时,构建直接失败;
 *       译文段数与原文不一致时同样失败。
 *
 * 输出到 site/:
 *   index.html  sources/index.html  about/index.html
 *   books/<id>/index.html  read/<id>/index.html
 *   assets/books/<id>.json  assets/translations/<id>.zh.json  downloads/<id>.{epub,zh.txt}
 *   manifest.json  offline.html  sw.js          PWA:清单、离线提示页、service worker(由 lib/pwa.js 生成)
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const copyright = require('./lib/copyright');
const { LANG_NAMES } = require('./catalog');
const { buildEpub, buildTxt } = require('./lib/ebook');
const { contentVersion } = require('./lib/version');
const { writePwaFiles, SHELL_FILES } = require('./lib/pwa');

const ROOT = path.join(__dirname, '..');
const WORKS_DIR = path.join(ROOT, 'works');
const TRANS_DIR = path.join(ROOT, 'translations');
const SRC_DATA = path.join(ROOT, 'src', 'data');
const SRC_PAGES = path.join(ROOT, 'src', 'pages');
const SITE_DIR = path.join(ROOT, 'site');
const CONFIG = JSON.parse(fs.readFileSync(path.join(ROOT, 'config.json'), 'utf8'));
const SOURCES = JSON.parse(fs.readFileSync(path.join(SRC_DATA, 'sources.json'), 'utf8'));

// ---------- 参数与小工具 ----------
const baseArg = (process.argv.find((a) => a.startsWith('--base=')) || '').split('=')[1];
const BASE = (() => {
  const p = baseArg || CONFIG.basePath || '/';
  if (!p || p === '/') return '/';
  return '/' + p.replace(/^\/+|\/+$/g, '') + '/';
})();
const u = (p) => BASE + p.replace(/^\//, '');
// 纸色:页面底色,也是 PWA 的启动画面与状态栏颜色(与 style.css 的 --paper 一致)
const PAPER = '#fdfcf8';
// 应用名:添加到主屏幕后图标下面显示的名字,也是安装提示里显示的名字。页眉和标签页标题用的仍是站点名称(siteTitle)
const APP_NAME = CONFIG.appName || CONFIG.siteTitle;

// 样式、脚本等外壳文件的地址也带版本号(main() 里复制文件时算出来):部署之后地址一变,
// 浏览器内存里和缓存里的旧样式、旧脚本就不会再被拿来配新页面
const ASSET_VER = {};
const asset = (file) => BASE + (ASSET_VER[file] ? versioned(file, ASSET_VER[file]) : file);
const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const langName = (code) => LANG_NAMES[code] || code;

/** 来源的显示名:以中文名为主,拉丁文名放在后面 */
function sourceLabel(s) {
  if (!s) return '';
  return /[一-鿿]/.test(s.nameZh || '') ? `${s.nameZh}(${s.name})` : s.name;
}

// ---------- 读取作品 ----------
function loadTranslation(id, expected) {
  const dir = path.join(TRANS_DIR, id);
  if (!fs.existsSync(dir)) return [];
  const parts = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
  if (!parts.length) return [];
  const zh = [].concat(...parts.map((f) => readJson(path.join(dir, f))));
  if (zh.length !== expected) {
    throw new Error(`译文段数(${zh.length})与原文(${expected})不一致:${id}`);
  }
  return zh;
}

function loadWorks() {
  const works = [];
  for (const e of fs.readdirSync(WORKS_DIR, { withFileTypes: true })) {
    if (!e.isDirectory()) continue;
    const dir = path.join(WORKS_DIR, e.name);
    const metaFile = path.join(dir, 'meta.json');
    if (!fs.existsSync(metaFile)) continue;
    const m = readJson(metaFile);
    if (m.published === false) continue;
    if (m.id !== e.name) throw new Error(`works/${e.name}/meta.json 的 id 应为 "${e.name}",实际是 "${m.id}"`);
    if (!fs.existsSync(path.join(dir, 'original.json'))) throw new Error(`works/${e.name} 缺少 original.json`);

    const original = readJson(path.join(dir, 'original.json'));
    if (!Array.isArray(original.paragraphs) || !original.paragraphs.length) {
      throw new Error(`works/${e.name}/original.json 没有段落`);
    }

    // 版权门禁:美国与中国须均为公有领域
    const c = copyright.evaluate({ deathYear: m.authorDeathYear, pubYear: m.pubYear });
    if (c.status !== 'pd') {
      throw new Error(`拒绝上线:${m.title} 的版权判定为「${c.status === 'protected' ? '仍受保护' : '信息不全'}」(${c.basis})`);
    }

    const zh = loadTranslation(m.id, original.paragraphs.length);
    works.push({
      ...m,
      dir,
      original,
      zh,
      hasZh: zh.length > 0,
      cover: fs.existsSync(path.join(dir, 'cover.jpg')) ? 'jpg' : null,
      copyright: c
    });
  }
  if (!works.length) throw new Error('works/ 下没有可上线的作品');
  return works.sort((a, b) => (b.pubYear || 0) - (a.pubYear || 0) || String(a.title).localeCompare(String(b.title)));
}

// ---------- 页面骨架 ----------
function layout({ title, content, reader = false }) {
  const nav = reader
    ? ''
    : `<nav class="pg-nav">
  <a href="${u('')}">书目</a>
  <a href="${u('rankings/')}">排行榜</a>
  <a href="${u('sources/')}">来源</a>
  <a href="${u('about/')}">关于</a>
</nav>`;
  const footer = reader
    ? ''
    : `<footer class="pg-footer">
  <div class="wrap">
    <p><strong>${esc(CONFIG.siteTitle)}</strong> 收录<strong>公有领域</strong>图书,提供原文、中文译文与逐段对照;原文语种不限于英语。</p>
    <p>原著均属公有领域(按美国与中国中较严者执行)。数字化文本取自 Project Gutenberg、Standard Ebooks、青空文库等来源,许可按来源分别适用;详见<a href="${u('sources/')}">来源</a>一页。译文如与原文有出入,以原文为准。</p>
  </div>
</footer>`;
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(CONFIG.siteTagline)}">
<!-- 标签页图标:一个 ICO 里装了 16–256 共七种尺寸,浏览器自己挑;地址带版本号,换了图标能及时更新 -->
<link rel="icon" href="${asset('assets/favicon.ico')}" sizes="any">
<link rel="manifest" href="${u('manifest.json')}">
<meta name="theme-color" content="${PAPER}">
<link rel="apple-touch-icon" href="${u('assets/apple-touch-icon.png')}">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<meta name="apple-mobile-web-app-title" content="${esc(APP_NAME)}">
<link rel="stylesheet" href="${asset('assets/style.css')}">
</head>
<body${reader ? ' class="reader-body"' : ''}>
${reader ? '' : `<header class="pg-header">
  <div class="wrap">
    <div class="pg-logo"><a href="${u('')}">${esc(CONFIG.siteTitle)}</a></div>
    <div class="pg-tagline">${esc(CONFIG.siteTagline)}</div>
  </div>
</header>
${nav}`}
${content}
${footer}
<script>
// PWA:注册 service worker(离线阅读、添加到主屏幕后秒开)。本地预览的 localhost 上同样可用
if ('serviceWorker' in navigator) {
  window.addEventListener('load', function () {
    navigator.serviceWorker.register(${JSON.stringify(u('sw.js'))}, { scope: ${JSON.stringify(BASE)} }).catch(function () {});
  });
}
</script>
</body>
</html>`;
}

// 原文、译文、封面的地址:相对基础路径、不带开头的斜杠。页面里写的和 service worker 拿到的必须是同一串
const bookFile = (w) => `assets/books/${w.id}.json`;
const zhFile = (w) => `assets/translations/${w.id}.zh.json`;
const coverFile = (w) => `assets/covers/${w.id}.${w.cover || 'svg'}`;
const versioned = (file, ver) => `${file}?v=${ver}`;

const coverSrc = (w) => BASE + (w.coverVer ? versioned(coverFile(w), w.coverVer) : coverFile(w));

/**
 * 阅读页取原文、译文的地址。地址带内容版本号(lib/version.js):内容变了地址就变,
 * 所以译文修订后读者不会被浏览器或 service worker 里的旧缓存挡住。
 */
function readerData(w) {
  return {
    en: BASE + versioned(bookFile(w), w.dataVer.en),
    zh: w.dataVer.zh ? BASE + versioned(zhFile(w), w.dataVer.zh) : null
  };
}

// ---------- 书目页 ----------
function buildIndexPage(works) {
  const items = works
    .map((w) => {
      const src = SOURCES.find((s) => s.id === (w.source && w.source.id));
      const title = w.titleZh && w.titleZh !== w.title ? `${esc(w.titleZh)}<span class="pg-book-native">${esc(w.title)}</span>` : esc(w.title);
      const links = w.hasZh
        ? `<a href="${u(`read/${w.id}/`)}?mode=both">对照</a> · <a href="${u(`read/${w.id}/`)}?mode=zh">中文</a> · <a href="${u(`read/${w.id}/`)}?mode=en">原文</a>`
        : `<a href="${u(`read/${w.id}/`)}?mode=en">阅读原文</a>`;
      return `<li class="pg-book">
  <a class="pg-book-cover" href="${u(`books/${w.id}/`)}"><img loading="lazy" src="${coverSrc(w)}" alt=""></a>
  <span class="pg-book-info">
    <a class="pg-book-title" href="${u(`books/${w.id}/`)}">${title}</a>
    <span class="pg-book-author">${esc(w.author)}</span>
    <span class="pg-book-meta">原文:${esc(langName(w.lang))} · 初版 ${w.pubYear} · 来源:${esc(sourceLabel(src))}</span>
    <span class="pg-book-dl">${links}${w.hasZh ? ` · <a href="${u(`downloads/${w.id}.epub`)}">中文 EPUB</a> · <a href="${u(`downloads/${w.id}.zh.txt`)}">中文 TXT</a>` : ''}</span>
  </span>
</li>`;
    })
    .join('\n');

  const content = `<div class="wrap pg-main">
<div class="pg-searchbar">
  <form class="pg-search" onsubmit="return false">
    <input id="search" type="search" placeholder="搜索书名、作者…" autocomplete="off">
    <button type="submit">搜索</button>
  </form>
</div>
<div class="pg-cols">
  <main class="pg-content">
    <h2>书目</h2>
    <ul class="pg-booklist">${items}</ul>
  </main>
  <aside class="pg-side">
    <h3>原文—中文</h3>
    <p>每本书都有原文、中文、对照三种读法,逐段对应,随时切换。</p>
    <h3>收录范围</h3>
    <p>只收在美国与中国均已进入公有领域的作品;<a href="${u('about/')}">口径说明</a>。</p>
    <h3>来源</h3>
    <ul class="pg-sidelinks">
      ${SOURCES.filter((s) => s.on).map((s) => `<li><a href="${u('sources/')}">${esc(sourceLabel(s))}</a></li>`).join('\n      ')}
      <li><a href="${u('sources/')}">全部来源 ›</a></li>
    </ul>
  </aside>
</div>
</div>
<script src="${asset('assets/catalog.js')}"></script>`;

  return layout({ title: `${CONFIG.siteTitle} — ${CONFIG.siteTagline}`, content });
}

// ---------- 详情页 ----------
function buildDetailPage(w) {
  const readBase = u(`read/${w.id}/`);
  const src = SOURCES.find((s) => s.id === (w.source && w.source.id));
  const srcUrl = (w.source && w.source.url) || (src && src.url) || '';
  const lang = langName(w.lang);

  const modes = w.hasZh
    ? `<a class="read-mode" href="${readBase}?mode=en"><strong>原文</strong><small>${esc(lang)}</small></a>
      <a class="read-mode" href="${readBase}?mode=zh"><strong>中文</strong><small>与原文逐段对应</small></a>
      <a class="read-mode read-mode-primary" href="${readBase}?mode=both"><strong>对照</strong><small>中文在上,原文在下</small></a>`
    : `<a class="read-mode read-mode-primary" href="${readBase}?mode=en"><strong>阅读原文</strong><small>${esc(lang)} · 中文译文准备中</small></a>`;

  const biblio = [
    ['原文书名', esc(w.title)],
    w.titleZh && w.titleZh !== w.title ? ['中文书名', esc(w.titleZh)] : null,
    ['作者', `${esc(w.author)}(卒于 ${w.authorDeathYear})`],
    ['原文语种', esc(lang)],
    ['初版', String(w.pubYear)],
    [
      '来源',
      `${srcUrl ? `<a href="${esc(srcUrl)}" target="_blank" rel="noopener">${esc(sourceLabel(src))}</a>` : esc(sourceLabel(src))}${w.source && w.source.ref ? ` · ${esc(w.source.ref)}` : ''}`
    ],
    ['版权', `公有领域。${esc(w.copyright.us.basis)};${esc(w.copyright.cn.basis)}。`]
  ]
    .filter(Boolean)
    .map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`)
    .join('\n');

  const tables = [];
  if (Array.isArray(w.originalDownloads) && w.originalDownloads.length) {
    const rows = w.originalDownloads
      .map(([label, href, note]) => `<tr><td><a href="${esc(href)}" target="_blank" rel="noopener">${esc(label)}</a></td><td>${esc(note || '')}</td><td><a href="${esc(href)}" target="_blank" rel="noopener">下载</a></td></tr>`)
      .join('\n');
    tables.push(`<h2>原文下载 <small>(由来源平台提供)</small></h2>
    <table class="dl-table">
      <tr><th>格式</th><th>说明</th><th></th></tr>
      ${rows}
    </table>`);
  }
  if (w.hasZh) {
    tables.push(`<h2>中文译本下载 <small>(TXT 与 EPUB)</small></h2>
    <table class="dl-table">
      <tr><th>格式</th><th>说明</th><th></th></tr>
      <tr><td>EPUB</td><td>含封面与章节目录</td><td><a href="${u(`downloads/${w.id}.epub`)}">下载</a></td></tr>
      <tr><td>纯文本</td><td>UTF-8</td><td><a href="${u(`downloads/${w.id}.zh.txt`)}">下载</a></td></tr>
    </table>`);
  }

  const licenseLines = [
    w.attribution ? `<li>${esc(w.attribution)}</li>` : '',
    src ? `<li>来源平台的许可:${esc(sourceLabel(src))} — ${esc(src.license)}。</li>` : '',
    w.hasZh ? `<li>${esc(w.translationLicense || '中文译文版权归 reword 所有;译文如与原文有出入,以原文为准。')}</li>` : ''
  ].filter(Boolean).join('\n');

  const content = `<div class="wrap pg-main">
<div class="pg-crumb"><a href="${u('')}">书目</a> &gt; ${esc(w.titleZh || w.title)}</div>
<h1 class="pg-booktitle">${esc(w.titleZh || w.title)}${w.titleZh && w.titleZh !== w.title ? ` <span class="pg-booktitle-by">${esc(w.title)}</span>` : ''}</h1>
<p class="pg-bookauthor">${esc(w.author)} · 原文:${esc(lang)} · 初版 ${w.pubYear}</p>

<div class="pg-detail">
  <div class="pg-detail-body">
    <h2>阅读</h2>
    <div class="read-modes">${modes}</div>

    <h2>书目信息</h2>
    <table class="biblio">${biblio}</table>

    ${tables.join('\n')}

    ${(licenseLines && `<h2>来源与许可</h2>
    <ul class="attr">${licenseLines}</ul>`) || ''}
  </div>
  <div class="pg-detail-cover">
    <img src="${coverSrc(w)}" alt="${esc(w.title)} 封面">
    <a class="pg-readcta" href="${readBase}?mode=${w.hasZh ? 'both' : 'en'}">${w.hasZh ? '对照阅读' : '阅读原文'} →</a>
  </div>
</div>
</div>`;

  return layout({ title: `${w.titleZh || w.title} — ${CONFIG.siteTitle}`, content });
}

// ---------- 阅读页 ----------
function buildReaderPage(w) {
  const content = `<div class="reader" data-book-id="${esc(w.id)}" data-book-lang="${esc(w.lang)}">
<header class="reader-bar">
  <a class="reader-back" href="${u(`books/${w.id}/`)}" aria-label="返回《${esc(w.titleZh || w.title)}》详情页">‹ <span class="reader-back-title">${esc(w.titleZh || w.title)}</span></a>
  <nav class="mode-tabs" id="mode-tabs">
    <button data-mode="en" title="${esc(langName(w.lang))}原文">原文</button>
    ${w.hasZh ? `<button data-mode="zh" title="中文译文">中文</button>
    <button data-mode="both" title="逐段对照">对照</button>` : ''}
  </nav>
  <div class="reader-tools">
    <button id="btn-toc" class="tool" title="目录 (T)">目录</button>
    <button id="btn-font-dec" class="tool" title="减小字号">A−</button>
    <button id="btn-font-inc" class="tool" title="增大字号">A+</button>
  </div>
</header>
<div class="reader-stage">
<nav id="toc" class="toc" hidden></nav>
<main id="reader-main" class="reader-main">
  <div id="reader-page" class="reader-page"><p>正在加载…</p></div>
</main>
</div>
<footer class="reader-nav">
  <div class="progress"><div id="progress-bar" class="progress-bar"></div></div>
  <div class="reader-nav-inner">
    <button id="btn-prev" class="btn">上一页</button>
    <span id="reader-pos" class="tool tool-static">…</span>
    <button id="btn-next" class="btn btn-primary">下一页</button>
  </div>
</footer>
</div>
<script>window.READER_BASE = ${JSON.stringify(BASE)};window.READER_DATA = ${JSON.stringify(readerData(w))};</script>
<script src="${asset('assets/reader.js')}"></script>`;

  return layout({ title: `阅读:${w.titleZh || w.title} — ${CONFIG.siteTitle}`, content, reader: true });
}

// ---------- 离线提示页 ----------
// 断网时打开一个没存到本机的页面,service worker 就显示这一页(见 src/service-worker.js)
function buildOfflinePage() {
  const content = `<div class="wrap pg-main">
<main class="pg-content">
<h2>现在是离线状态</h2>
<p>这一页还没有存到本机。联网后打开一次,以后不用联网也能看。</p>
<p>打开过的书都可以离线阅读,从<a href="${u('')}">书目</a>进入。</p>
</main>
</div>`;
  return layout({ title: `离线 — ${CONFIG.siteTitle}`, content });
}

// ---------- 来源页与关于页 ----------
function buildSourcesPage() {
  const cards = SOURCES.map(
    (s) => `<section class="source-card">
  <h3>${esc(sourceLabel(s))} <span class="status${s.on ? ' status-on' : ''}">${esc(s.status)}</span></h3>
  <dl>
    <dt>地区</dt><dd>${esc(s.region)}</dd>
    <dt>语种</dt><dd>${esc(s.langs)}</dd>
    <dt>规模</dt><dd>${esc(s.scale)}</dd>
    <dt>文本质量</dt><dd>${esc(s.quality)}</dd>
    <dt>许可</dt><dd>${esc(s.license)}</dd>
    <dt>获取方式</dt><dd>${esc(s.access)}</dd>
    <dt>网址</dt><dd><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.url.replace(/^https?:\/\//, ''))}</a></dd>
  </dl>
</section>`
  ).join('\n');

  const content = `<div class="wrap pg-main">
<main class="pg-content">
<h2>来源</h2>
<p>reword 的原文取自下列公有领域书目平台,Project Gutenberg 是其中之一。各平台的收录范围、文本质量、许可与获取方式各不相同;每一本书的页面都会注明它取自哪里、依据什么许可。</p>
<p>接入状态:<strong>已接入</strong>指站内已有取自该平台的书;<strong>目录已建</strong>与<strong>目录入库中</strong>指已在本地建立该书目的索引,尚未接入正文;<strong>已调研</strong>指许可与获取方式已核实;<strong>调研中</strong>指资料尚待补全。</p>
${cards}
</main>
</div>`;
  return layout({ title: `来源 — ${CONFIG.siteTitle}`, content });
}

function buildAboutPage() {
  const file = path.join(SRC_PAGES, 'about.html');
  if (!fs.existsSync(file)) return null;
  const frag = fs.readFileSync(file, 'utf8').replace(/\{base\}/g, BASE);
  const content = `<div class="wrap pg-main">
<main class="pg-content">
${frag}
</main>
</div>`;
  return layout({ title: `关于 — ${CONFIG.siteTitle}`, content });
}

// ---------- 排行榜页(数据由 node scripts/catalog.js export-rankings 导出) ----------
function buildRankingsPage(works) {
  const file = path.join(SRC_DATA, 'rankings.json');
  if (!fs.existsSync(file)) return null;
  const data = readJson(file);
  const onsite = new Map(); // "来源:编号" → 本站已上线的作品
  // 站点作品元数据用单个 source{id, ref};兼容目录注册表的 sources[{source, ref}] 写法
  for (const w of works) {
    for (const s of w.sources || (w.source ? [w.source] : [])) {
      const platform = s.id || s.source;
      const key = platform === 'standardebooks' ? String(s.ref).replace('_', '/') : s.ref;
      onsite.set(`${platform}:${key}`, w);
    }
  }
  const sections = data.charts
    .map((c) => {
      const head = c.countName ? ['名次', '作品', '作者', c.countName] : ['名次', '作品', '作者'];
      const rows = c.rows
        .map((x) => {
          const w = onsite.get(`${c.source}:${x.ref}`);
          const title = w
            ? `<a href="${u(`books/${w.id}/`)}">${esc(x.title)}</a><span class="rank-onsite">本站</span>`
            : x.url
            ? `<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.title)}</a>`
            : esc(x.title);
          const cells = [String(x.rank), title, `${esc(x.by || '')}${x.year ? `(${x.year})` : ''}`];
          if (c.countName) cells.push(x.count == null ? '' : Number(x.count).toLocaleString('zh-CN'));
          return `<tr><td class="c-rank">${cells[0]}</td><td>${cells[1]}</td><td class="c-by">${cells[2]}</td>${c.countName ? `<td class="c-count">${cells[3]}</td>` : ''}</tr>`;
        })
        .join('\n');
      return `<section class="rank-chart" id="${esc(c.source)}">
  <h2>${esc(c.heading)}<small>${esc(c.label)}</small></h2>
  <p class="rank-note">${esc(c.note || '')}${c.fetchedAt ? `${c.note ? ' ' : ''}数据取于 ${esc(c.fetchedAt)}。` : ''}</p>
  <table class="rank">
    <thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead>
    <tbody>
${rows}
    </tbody>
  </table>
</section>`;
    })
    .join('\n');

  const content = `<div class="wrap pg-main">
<main class="pg-content">
<h2 id="rank-top">排行榜</h2>
<p>下面是各来源平台自己的排行榜,每个来源只列总榜前 100。它们反映的是各站读者的访问或下载热度,不是本站的评选,也不等于文学价值。</p>
<p class="rank-jump">${data.charts.map((c) => `<a href="#${esc(c.source)}">${esc(c.heading)}</a>`).join(' · ')} · <a href="#rank-top">回到顶部 ↑</a></p>
${sections}
</main>
</div>`;
  return layout({ title: `排行榜 — ${CONFIG.siteTitle}`, content });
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
  const works = loadWorks();

  fs.rmSync(SITE_DIR, { recursive: true, force: true });
  for (const d of ['assets', 'assets/books', 'assets/translations', 'assets/covers', 'downloads']) {
    fs.mkdirSync(path.join(SITE_DIR, d), { recursive: true });
  }
  // 样式、脚本、图标等外壳文件:src/ 下与 site/ 下同路径(清单里列着,lib/pwa.js 与这里共用一份)
  const assetFiles = [];
  for (const f of SHELL_FILES) {
    const bytes = fs.readFileSync(path.join(ROOT, 'src', f));
    fs.writeFileSync(path.join(SITE_DIR, f), bytes);
    ASSET_VER[f] = contentVersion(bytes);
    assetFiles.push(versioned(f, ASSET_VER[f]));
  }

  // 带版本号的原文、译文、封面地址:交给 service worker,它据此在版本更替后清掉旧文件
  const dataFiles = [];
  const coverFiles = [];
  for (const w of works) {
    const { paragraphs } = w.original;
    // 版本号与写出去的文件出自同一份文本
    const enText = JSON.stringify(w.original);
    const zhText = w.hasZh ? JSON.stringify(w.zh) : null;
    w.dataVer = { en: contentVersion(enText), zh: zhText ? contentVersion(zhText) : null };
    dataFiles.push(versioned(bookFile(w), w.dataVer.en));
    if (w.dataVer.zh) dataFiles.push(versioned(zhFile(w), w.dataVer.zh));
    fs.writeFileSync(path.join(SITE_DIR, bookFile(w)), enText);
    if (w.hasZh) {
      fs.writeFileSync(path.join(SITE_DIR, zhFile(w)), zhText);
      const common = { title: w.titleZh || w.title, originalTitle: w.title, author: w.author, paragraphs, zh: w.zh };
      fs.writeFileSync(path.join(SITE_DIR, 'downloads', `${w.id}.zh.txt`), buildTxt(common), 'utf8');
      const cover = w.cover ? fs.readFileSync(path.join(w.dir, 'cover.jpg')) : null;
      fs.writeFileSync(path.join(SITE_DIR, 'downloads', `${w.id}.epub`), buildEpub({ id: w.id, ...common, cover }));
    }
    if (w.cover) {
      const jpg = fs.readFileSync(path.join(w.dir, 'cover.jpg'));
      w.coverVer = contentVersion(jpg);
      fs.writeFileSync(path.join(SITE_DIR, coverFile(w)), jpg);
    } else {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="360"><rect width="240" height="360" rx="6" fill="#7a1f1f"/><text x="120" y="190" font-size="20" fill="#f5efe0" text-anchor="middle" font-family="serif">${esc(w.titleZh || w.title)}</text></svg>`;
      w.coverVer = contentVersion(svg);
      fs.writeFileSync(path.join(SITE_DIR, coverFile(w)), svg);
    }
    coverFiles.push(versioned(coverFile(w), w.coverVer));

    fs.mkdirSync(path.join(SITE_DIR, 'books', w.id), { recursive: true });
    fs.writeFileSync(path.join(SITE_DIR, 'books', w.id, 'index.html'), buildDetailPage(w));
    fs.mkdirSync(path.join(SITE_DIR, 'read', w.id), { recursive: true });
    fs.writeFileSync(path.join(SITE_DIR, 'read', w.id, 'index.html'), buildReaderPage(w));
  }

  fs.writeFileSync(path.join(SITE_DIR, 'index.html'), buildIndexPage(works));

  // PWA:清单、离线提示页、service worker(要等外壳文件和首页都落盘之后)
  const swVersion = writePwaFiles({
    siteDir: SITE_DIR,
    base: BASE,
    title: APP_NAME,
    tagline: CONFIG.siteTagline,
    themeColor: PAPER,
    offlineHtml: buildOfflinePage(),
    assetFiles,
    dataFiles,
    coverFiles
  });
  console.log(`  PWA:manifest.json、offline.html、sw.js 已生成(service worker 版本 ${swVersion})`);
  fs.mkdirSync(path.join(SITE_DIR, 'sources'), { recursive: true });
  fs.writeFileSync(path.join(SITE_DIR, 'sources', 'index.html'), buildSourcesPage());
  const rankingsPage = buildRankingsPage(works);
  if (rankingsPage) {
    fs.mkdirSync(path.join(SITE_DIR, 'rankings'), { recursive: true });
    fs.writeFileSync(path.join(SITE_DIR, 'rankings', 'index.html'), rankingsPage);
  }
  const about = buildAboutPage();
  if (about) {
    fs.mkdirSync(path.join(SITE_DIR, 'about'), { recursive: true });
    fs.writeFileSync(path.join(SITE_DIR, 'about', 'index.html'), about);
  }
  fs.writeFileSync(path.join(SITE_DIR, '.nojekyll'), '');

  console.log(`构建完成:${works.length} 部作品(${works.filter((w) => w.hasZh).length} 部有中文译文),站点体积 ${(dirSize(SITE_DIR) / 1024 / 1024).toFixed(1)} MB`);
  console.log(`  基础路径:${BASE === '/' ? '/(根路径)' : BASE}`);
  for (const w of works) console.log(`  ${w.id}  ${w.title}${w.hasZh ? ' · 有译文' : ''} · ${w.copyright.us.basis};${w.copyright.cn.basis}`);
}

main();
