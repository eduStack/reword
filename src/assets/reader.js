/* reader.js — 在线阅读器:原文 / 译文 / 双语对照 三种模式 */
(function () {
  'use strict';

  var root = document.querySelector('.reader');
  if (!root) return;

  var bookId = root.getAttribute('data-book-id');
  var lang = root.getAttribute('data-book-lang') || 'en';
  var BASE = window.READER_BASE || '/';
  // 原文、译文的地址由构建给出,带内容版本号(译文修订后地址就变)。页面是旧缓存、没有这份地址时,退回不带版本号的旧地址
  var DATA = window.READER_DATA || {
    en: BASE + 'assets/books/' + bookId + '.json',
    zh: BASE + 'assets/translations/' + bookId + '.zh.json'
  };
  // 读的是哪一版译文:地址里的 ?v=;随进度一起记下
  var zhVer = (/[?&]v=([0-9a-f]+)/.exec(DATA.zh || '') || [])[1] || null;

  var pageEl = document.getElementById('reader-page');
  var posEl = document.getElementById('reader-pos');
  var barEl = document.getElementById('progress-bar');
  var tocEl = document.getElementById('toc');
  var btnPrev = document.getElementById('btn-prev');
  var btnNext = document.getElementById('btn-next');
  var btnToc = document.getElementById('btn-toc');
  var btnFontDec = document.getElementById('btn-font-dec');
  var btnFontInc = document.getElementById('btn-font-inc');
  var mainEl = document.getElementById('reader-main');
  var tabsEl = document.getElementById('mode-tabs');

  var FONT_KEY = 'reader-font-size';
  var MODE_KEY = 'reader-mode';
  var PROG_KEY = 'read-progress:' + bookId;

  var enParas = [];   // [{t,h}]
  var zhParas = null; // [string] 或 null
  var chapters = [];  // {i,title,n}
  var mode = 'both';
  var pages = [];     // 每页 = [{en,zh,h,pi,part}],pi 是这一条对应的原文段号
  var current = 0;
  var readMax = -1;   // 读到过的最远原文段号

  function pageChars() {
    // 窄屏每页放更少的字,减少单页滚动量
    var narrow = window.innerWidth < 640;
    if (mode === 'zh') return narrow ? 2000 : 2600;
    if (mode === 'both') return narrow ? 4200 : 5200;
    return narrow ? 5500 : 7000;
  }

  // ---------- 数据加载 ----------
  function fetchJSON(url) {
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    });
  }

  Promise.all([
    fetchJSON(DATA.en),
    DATA.zh ? fetchJSON(DATA.zh).catch(function () { return null; }) : Promise.resolve(null)
  ]).then(function (res) {
    enParas = res[0].paragraphs;
    chapters = res[0].chapters || [];
    zhParas = res[1];
    keepOffline([{ url: DATA.en, body: res[0] }].concat(res[1] ? [{ url: DATA.zh, body: res[1] }] : []));
    init();
  }).catch(showLoadError);

  function showLoadError(err) {
    var msg = !navigator.onLine
      ? '现在是离线状态,这本书还没有存到本机。联网后打开一次,之后不用联网也能读。'
      : '加载失败(' + esc(err.message) + '),请检查网络后重试。';
    pageEl.innerHTML = '<p>' + msg + '</p><p><button class="btn" id="btn-retry" type="button">重试</button></p>';
    document.getElementById('btn-retry').addEventListener('click', function () { location.reload(); });
  }

  /**
   * 把已经取到的数据交给 service worker 存一份。第一次打开时页面还没受它控制,取数不经过它的缓存,
   * 不这样的话这本书要等第二次打开才能离线读。
   */
  function keepOffline(entries) {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.ready.then(function (reg) {
      var worker = navigator.serviceWorker.controller || reg.active;
      if (worker) worker.postMessage({ type: 'reword-cache-data', entries: entries });
    }).catch(function () {});
  }

  // ---------- 初始化 ----------
  function init() {
    // 模式:URL 参数 > localStorage > 默认(有译文则双语,否则原文)
    var q = /[?&]mode=(en|zh|both)/.exec(location.search);
    var savedMode = localStorage.getItem(MODE_KEY);
    if (q) mode = q[1];
    else if (savedMode) mode = savedMode;
    else mode = zhParas ? 'both' : 'en';
    if (!zhParas && mode !== 'en') mode = 'en';
    pageEl.setAttribute('lang', lang);
    updateTabs();

    buildToc();

    var saved = null;
    try { saved = JSON.parse(localStorage.getItem(PROG_KEY)); } catch (e) {}
    if (saved && typeof saved.readMax === 'number') readMax = saved.readMax;
    paginate();
    current = restorePosition(saved);
    render();

    var savedFont = parseFloat(localStorage.getItem(FONT_KEY));
    if (savedFont) applyFont(savedFont);
  }

  // ---------- 分页 ----------
  function paginate() {
    pages = [];
    var page = [];
    var size = 0;
    var limit = pageChars();

    enParas.forEach(function (p, i) {
      var en = p.t;
      var zh = zhParas ? zhParas[i] : '';
      var h = !!p.h;
      var cost = en.length + (mode !== 'en' ? zh.length * 2 : 0);
      var part = 0;    // 超长段落被切成几片时,记这是第几片

      if (cost > limit && page.length) {
        pages.push(page); page = []; size = 0;
      }
      // 长段落按句子边界切块
      var restEn = en, restZh = zh;
      while (restEn.length > limit && page.length >= 0) {
        var cut = findCut(restEn, limit);
        var frac = cut / restEn.length;
        var zcut = Math.max(1, Math.round(restZh.length * frac)) || restZh.length;
        page.push({ en: restEn.slice(0, cut), zh: restZh.slice(0, zcut), h: h && restEn === en, pi: i, part: part });
        pages.push(page); page = []; size = 0;
        restEn = restEn.slice(cut); restZh = restZh.slice(zcut);
        h = false;
        part++;
      }
      if (restEn.length) {
        page.push({ en: restEn, zh: restZh, h: h, pi: i, part: part });
        size += restEn.length + (mode !== 'en' ? restZh.length * 2 : 0);
        if (size >= limit) { pages.push(page); page = []; size = 0; }
      }
    });
    if (page.length) pages.push(page);
  }

  /** 包含"原文第 pi 段的第 part 片"的页是第几页。目标本身不在页里(空段落等)时,给它在后面最近的条目所在的页 */
  function pageOfItem(pi, part) {
    for (var p = 0; p < pages.length; p++) {
      var items = pages[p];
      for (var k = 0; k < items.length; k++) {
        if (items[k].pi === pi && items[k].part === part) return p;
        if (items[k].pi > pi || (items[k].pi === pi && items[k].part > part)) return p;
      }
    }
    return pages.length - 1;
  }

  /**
   * 恢复上次读到的位置。进度记的是"页首是原文第几段",不记页码:分页会随译文长短、窗口宽度变,
   * 段号却不变(译文与原文逐段对应),所以译文修订后仍落在原来的段落。
   * 旧记录只有页码,按页数比例折算;页数没变时结果与原来一致。
   */
  function restorePosition(saved) {
    if (!saved || saved.mode !== mode) return 0;
    if (saved.para != null) return pageOfItem(saved.para, saved.part || 0);
    if (saved.pages > 0 && saved.page >= 0) {
      return Math.max(0, Math.min(pages.length - 1, Math.round((saved.page / saved.pages) * pages.length)));
    }
    return 0;
  }

  function findCut(s, limit) {
    var best = -1;
    for (var i = Math.min(limit, s.length - 1); i > limit * 0.55; i--) {
      if (/[.!?;"”…。!?.!?]/.test(s[i])) { best = i + 1; break; }
    }
    return best > 0 ? best : limit;
  }

  // ---------- 渲染 ----------
  function render() {
    var html = '';
    (pages[current] || []).forEach(function (it) {
      var enCls = it.h ? 'en heading-en' : 'en';
      var zhCls = it.h ? 'zh heading' : 'zh';
      if (mode === 'en') {
        html += '<p class="' + (it.h ? 'heading' : '') + '">' + esc(it.en) + '</p>';
      } else if (mode === 'zh') {
        html += '<p class="' + (it.h ? 'heading' : '') + '">' + esc(it.zh || it.en) + '</p>';
      } else {
        if (it.zh) html += '<p class="' + zhCls + '">' + esc(it.zh) + '</p>';
        html += '<p class="' + enCls + '">' + esc(it.en) + '</p>';
      }
    });
    pageEl.innerHTML = html || '<p>(空白页)</p>';

    var pct = pages.length ? ((current + 1) / pages.length) * 100 : 0;
    posEl.textContent = (current + 1) + ' / ' + pages.length + ' · ' + Math.round(pct) + '%';
    barEl.style.width = pct + '%';
    btnPrev.disabled = current === 0;
    btnNext.disabled = current === pages.length - 1;
    mainEl.scrollTop = 0;
    markChapter();
    saveProgress();
  }

  function saveProgress() {
    var items = pages[current] || [];
    var first = items[0];
    var last = items[items.length - 1];
    if (last) readMax = Math.max(readMax, last.pi);
    try {
      localStorage.setItem(PROG_KEY, JSON.stringify({
        para: first ? first.pi : 0,   // 页首的原文段号
        part: first ? first.part : 0,
        mode: mode,
        zhVer: zhVer,
        readMax: readMax
      }));
    } catch (e) {}
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  // ---------- 目录 ----------
  var CN_DIGITS = '〇一二三四五六七八九';
  function cnNum(n) {
    if (n < 10) return CN_DIGITS[n];
    var tens = Math.floor(n / 10), ones = n % 10;
    return (tens > 1 ? CN_DIGITS[tens] : '') + '十' + (ones ? CN_DIGITS[ones] : '');
  }

  /** 英文章题"Chapter N"显示为"第N章 · Chapter N";其它语种的章题保持原样 */
  function chapterTitle(c) {
    if (lang !== 'en') return c.title;
    var m = /^Chapter\s+(\d+)$/i.exec(c.title);
    return m ? '第' + cnNum(Number(m[1])) + '章 · Chapter ' + m[1] : c.title;
  }

  function buildToc() {
    if (!chapters.length) { btnToc.style.display = 'none'; return; }
    var html = '<h2>目录</h2><ol>';
    chapters.forEach(function (c) {
      var title = chapterTitle(c);
      html += '<li><a href="#" data-i="' + c.i + '">' + esc(title) + '</a></li>';
    });
    html += '</ol>';
    tocEl.innerHTML = html;
    tocEl.addEventListener('click', function (ev) {
      var a = ev.target.closest('a[data-i]');
      if (!a) return;
      ev.preventDefault();
      gotoPara(Number(a.getAttribute('data-i')));
      toggleToc(false);
    });
  }

  function gotoPara(pi) {
    // 按原文段号找到包含这一段的页(不能按"每页几条"去数:超长段落会被切成几片)
    current = pageOfItem(pi, 0);
    render();
  }

  function markChapter() {
    if (!chapters.length) return;
    // 当前页首条对应的原文段号
    var items = pages[current];
    var para = items && items.length ? items[0].pi : 0;
    var cur = null;
    chapters.forEach(function (c) { if (c.i <= para) cur = c; });
    var links = tocEl.querySelectorAll('a[data-i]');
    links.forEach(function (a) { a.classList.remove('current'); });
    if (cur) {
      var el = tocEl.querySelector('a[data-i="' + cur.i + '"]');
      if (el) el.classList.add('current');
    }
  }

  function toggleToc(force) {
    var show = typeof force === 'boolean' ? force : tocEl.hidden;
    tocEl.hidden = !show;
  }

  // ---------- 模式切换 ----------
  function setMode(m) {
    if (m === 'zh' && !zhParas) return;
    mode = m;
    try {
      localStorage.setItem(MODE_KEY, m);
      localStorage.removeItem(PROG_KEY); // 换模式后从头开始(或按比例定位)
    } catch (e) {}
    updateTabs();
    paginate();
    current = 0;
    render();
  }

  function updateTabs() {
    tabsEl.querySelectorAll('button').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-mode') === mode);
    });
  }

  tabsEl.addEventListener('click', function (ev) {
    var b = ev.target.closest('button[data-mode]');
    if (b) setMode(b.getAttribute('data-mode'));
  });

  // ---------- 事件 ----------
  function go(d) {
    var next = current + d;
    if (next < 0 || next >= pages.length) return;
    current = next;
    render();
  }

  btnPrev.addEventListener('click', function () { go(-1); });
  btnNext.addEventListener('click', function () { go(1); });
  btnToc.addEventListener('click', function () { toggleToc(); });
  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'ArrowLeft') go(-1);
    else if (ev.key === 'ArrowRight') go(1);
    else if (ev.key === 't' || ev.key === 'T') toggleToc();
  });
  document.querySelector('.progress').addEventListener('click', function (ev) {
    var rect = this.getBoundingClientRect();
    var frac = (ev.clientX - rect.left) / rect.width;
    current = Math.max(0, Math.min(pages.length - 1, Math.floor(frac * pages.length)));
    render();
  });

  function applyFont(px) {
    px = Math.max(14, Math.min(28, px));
    document.documentElement.style.setProperty('--reader-font-size', px + 'px');
    try { localStorage.setItem(FONT_KEY, String(px)); } catch (e) {}
  }
  btnFontDec.addEventListener('click', function () {
    applyFont((parseFloat(getComputedStyle(pageEl).fontSize) || 18) - 1);
  });
  btnFontInc.addEventListener('click', function () {
    applyFont((parseFloat(getComputedStyle(pageEl).fontSize) || 18) + 1);
  });
})();
