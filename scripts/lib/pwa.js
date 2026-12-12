/**
 * pwa.js — 生成 PWA 需要的三样东西:清单 manifest.json、离线提示页 offline.html、service worker sw.js
 *
 * 由 build.js 在页面都生成之后调用。service worker 的源码在 src/service-worker.js,
 * 这里只把配置(基础路径、版本号、要预取的文件、当前版本的数据地址)填进去。
 *
 * 版本号取"外壳文件内容 + 当前数据地址"的哈希:没改内容的重复构建不会让读者的浏览器白更新一遍。
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { contentVersion } = require('./version');

/** 应用图标:四个 PNG(icon-192、icon-512、icon-maskable-512、apple-touch-icon)都由 src/assets/reword-logo.png 缩放而来;
 *  可遮罩的那张另把图案缩小、补底,免得被启动器的圆形/圆角裁掉。改 logo 时四个一并重做 */
const ICONS = [
  { file: 'icon-192.png', sizes: '192x192', purpose: 'any' },
  { file: 'icon-512.png', sizes: '512x512', purpose: 'any' },
  { file: 'icon-maskable-512.png', sizes: '512x512', purpose: 'maskable' }
];

/** 外壳文件(不含书稿数据):构建时给地址带上内容版本号,与原文、译文一样不会被旧缓存挡住 */
const SHELL_FILES = [
  'assets/style.css',
  'assets/catalog.js',
  'assets/reader.js',
  'assets/favicon.ico',
  'assets/icon-192.png',
  'assets/icon-512.png',
  'assets/icon-maskable-512.png',
  'assets/apple-touch-icon.png'
];

/** 页面取不到时在线等多久(毫秒)就改用缓存 */
const NAV_TIMEOUT = 4000;

const CONFIG_PLACEHOLDER = '__REWORD_SW_CONFIG__';

function buildManifest({ base, title, tagline, themeColor }) {
  // 清单文件用 .json 结尾:托管方按 application/json 发,.webmanifest 的类型没有把握
  const manifest = {
    id: base,
    name: `${title} — ${tagline}`,
    short_name: title,
    description: '公有领域图书的原文—中文对照阅读站:每本书提供原文、中文译文与逐段对照,可离线阅读。',
    lang: 'zh-CN',
    start_url: base,
    scope: base,
    display: 'standalone',
    background_color: themeColor, // 启动画面与状态栏用页面的纸色
    theme_color: themeColor,
    icons: ICONS.map((i) => ({ src: base + 'assets/' + i.file, sizes: i.sizes, type: 'image/png', purpose: i.purpose })),
    shortcuts: [
      { name: '书目', url: base },
      { name: '排行榜', url: base + 'rankings/' },
      { name: '关于', url: base + 'about/' }
    ]
  };
  return JSON.stringify(manifest, null, 1) + '\n';
}

/**
 * 写出 offline.html、manifest.json、sw.js。
 * assetFiles、dataFiles、coverFiles:相对基础路径、带 ?v= 的地址(与页面里写的完全一致)。
 * offlineHtml:离线提示页的完整 HTML(由 build.js 用站点骨架生成)。
 * themeColor:页面的底色(与 style.css 的 --paper 一致),用作启动画面与状态栏颜色。
 * title:应用名(主屏幕图标下面显示的名字),清单的 short_name 用它,name 用"应用名 — 标语"。
 * 返回 service worker 的版本号。
 */
function writePwaFiles({ siteDir, base, title, tagline, themeColor, offlineHtml, assetFiles = [], dataFiles = [], coverFiles = [] }) {
  fs.writeFileSync(path.join(siteDir, 'offline.html'), offlineHtml);
  fs.writeFileSync(path.join(siteDir, 'manifest.json'), buildManifest({ base, title, tagline, themeColor }));

  // 不带版本号、随每次部署可能变化的两样东西;其余文件的"版本"都在地址里
  const shell = ['manifest.json', 'offline.html'].map((file) => ({ file, hash: contentVersion(fs.readFileSync(path.join(siteDir, file))) }));
  // 所有带版本号的地址:service worker 激活时据此清掉上一版
  const current = assetFiles.concat(dataFiles, coverFiles).sort();
  const version = contentVersion(JSON.stringify({ base, shell, current }));

  const template = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'service-worker.js'), 'utf8');
  if (template.split(CONFIG_PLACEHOLDER).length !== 2) {
    throw new Error('src/service-worker.js 里应当恰好有一个 ' + CONFIG_PLACEHOLDER);
  }
  const config = {
    base,
    version,
    timeout: NAV_TIMEOUT,
    // 安装时预取:外壳 + 封面 + 首页(空串),装完立刻能离线打开。带 ?v= 的进数据缓存,其余进页面缓存
    precache: ['manifest.json', 'offline.html'].concat(assetFiles, coverFiles, ['']),
    current
  };
  fs.writeFileSync(path.join(siteDir, 'sw.js'), template.replace(CONFIG_PLACEHOLDER, JSON.stringify(config)));
  return version;
}

module.exports = { writePwaFiles, ICONS, SHELL_FILES };
