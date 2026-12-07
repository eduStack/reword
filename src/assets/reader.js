/* reader.js — 在线阅读器:加载纯文本 → 分章分页 → 翻页/目录/进度 */
(function () {
  'use strict';

  var root = document.querySelector('.reader');
  if (!root) return;

  var bookId = root.getAttribute('data-book-id');
  var lang = root.getAttribute('data-book-lang') || 'en';
  var isCJK = lang.indexOf('zh') === 0 || lang === 'ja' || lang === 'ko';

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

  var PAGE_CHARS = 7000;
  var PROGRESS_KEY = 'read-progress:' + bookId;
  var FONT_KEY = 'reader-font-size';
  var pages = [];      // 每页 = 段落数组 [{text, heading}]
  var chapters = [];   // {title, page}
  var current = 0;

  // ---------- 文本处理 ----------

  /** 去掉 Project Gutenberg 的头部/尾部样板文字 */
  function stripBoilerplate(text) {
    var startRe = /^\*\*\*\s*START OF (?:THE|THIS) PROJECT GUTENBERG EBOOK[^\n]*$/m;
    var endRe = /^\*\*\*\s*END OF (?:THE|THIS) PROJECT GUTENBERG EBOOK[^\n]*$/m;
    var s = text.match(startRe);
    var e = text.match(endRe);
    if (s && e && e.index > s.index) {
      return text.slice(s.index + s[0].length, e.index);
    }
    return text;
  }

  /** 拆分段落;段内换行按语言合并(中文直接连接,西文以空格连接) */
  function toParagraphs(text) {
    return text
      .replace(/\r\n?/g, '\n')
      .split(/\n[ \t]*\n+/)
      .map(function (p) {
        var lines = p.split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
        if (!lines.length) return null;
        return lines.join(isCJK ? '' : ' ');
      })
      .filter(Boolean);
  }

  var HEADINGS = [
    /^(?:CHAPTER|Chapter|Kapitel|Capitulo|Chapitre)\s+[IVXLCDM\d]+\b.{0,80}$/,
    /^(?:PROLOGUE|EPILOGUE|FOREWORD|PREFACE|INTRODUCTION|CONCLUSION)\.?$/,
    /^第[一二三四五六七八九十百千万零〇两\d]+[回章節节卷篇].{0,60}$/,
    /^[一二三四五六七八九十]{1,3}$/
  ];

  function isHeading(p) {
    if (p.length > 80) return false;
    return HEADINGS.some(function (re) { return re.test(p); });
  }

  /** 段落流 → 分页;同时记录章节标题所在页 */
  function paginate(paras) {
    var result = [];
    var chs = [];
    var page = [];
    var size = 0;

    paras.forEach(function (p) {
      var heading = isHeading(p);
      if (heading) chs.push({ title: p, page: result.length });

      var rest = p;
      while (rest.length > 0) {
        if (size >= PAGE_CHARS && page.length) {
          result.push(page);
          page = [];
          size = 0;
        }
        var room = PAGE_CHARS - size;
        if (rest.length <= room) {
          page.push({ text: rest, heading: heading && rest === p });
          size += rest.length;
          rest = '';
        } else {
          // 长段落按句子边界切块
          var cut = findSentenceCut(rest, room);
          page.push({ text: rest.slice(0, cut), heading: heading && rest === p });
          size += cut;
          rest = rest.slice(cut);
        }
      }
    });
    if (page.length) result.push(page);

    return { pages: result, chapters: chs };
  }

  function findSentenceCut(s, limit) {
    var best = -1;
    for (var i = Math.min(limit, s.length - 1); i > limit * 0.6; i--) {
      if (/[.!?;"”』」…)。!?…]/.test(s[i])) { best = i + 1; break; }
    }
    return best > 0 ? best : limit;
  }

  // ---------- 渲染 ----------

  function render() {
    var paras = pages[current] || [];
    pageEl.innerHTML = paras
      .map(function (p) {
        return p.heading
          ? '<p class="heading">' + esc(p.text) + '</p>'
          : '<p>' + esc(p.text) + '</p>';
      })
      .join('');
    var pct = pages.length ? ((current + 1) / pages.length) * 100 : 0;
    posEl.textContent = current + 1 + ' / ' + pages.length + ' · ' + Math.round(pct) + '%';
    barEl.style.width = pct + '%';
    btnPrev.disabled = current === 0;
    btnNext.disabled = current === pages.length - 1;
    mainEl.scrollTop = 0;
    markCurrentChapter();
    try {
      localStorage.setItem(
        PROGRESS_KEY,
        JSON.stringify({ page: current, pages: pages.length, pct: pct })
      );
    } catch (e) { /* 隐私模式下忽略 */ }
  }

  function esc(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function buildToc() {
    if (chapters.length < 2) {
      btnToc.style.display = 'none';
      return;
    }
    var html = '<h2>目录</h2><ol>';
    chapters.forEach(function (c, i) {
      html += '<li><a href="#" data-page="' + c.page + '">' + esc(c.title) + '</a></li>';
    });
    html += '</ol>';
    tocEl.innerHTML = html;
    tocEl.addEventListener('click', function (ev) {
      var a = ev.target.closest('a[data-page]');
      if (!a) return;
      ev.preventDefault();
      current = Math.min(pages.length - 1, Number(a.getAttribute('data-page')));
      render();
      toggleToc(false);
    });
  }

  function markCurrentChapter() {
    if (chapters.length < 2) return;
    var curIdx = -1;
    for (var i = 0; i < chapters.length; i++) {
      if (chapters[i].page <= current) curIdx = i;
      else break;
    }
    tocEl.querySelectorAll('a[data-page]').forEach(function (a) {
      a.classList.remove('current');
    });
    if (curIdx >= 0) {
      var el = tocEl.querySelector('a[data-page="' + chapters[curIdx].page + '"]');
      if (el) el.classList.add('current');
    }
  }

  function toggleToc(force) {
    var show = typeof force === 'boolean' ? force : tocEl.hidden;
    tocEl.hidden = !show;
  }

  function go(delta) {
    var next = current + delta;
    if (next < 0 || next >= pages.length) return;
    current = next;
    render();
  }

  // ---------- 事件 ----------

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
    px = Math.max(14, Math.min(26, px));
    document.documentElement.style.setProperty('--reader-font-size', px + 'px');
    try { localStorage.setItem(FONT_KEY, String(px)); } catch (e) {}
  }
  btnFontDec.addEventListener('click', function () {
    applyFont((parseFloat(getComputedStyle(pageEl).fontSize) || 19) - 1);
  });
  btnFontInc.addEventListener('click', function () {
    applyFont((parseFloat(getComputedStyle(pageEl).fontSize) || 19) + 1);
  });
  try {
    var savedFont = parseFloat(localStorage.getItem(FONT_KEY));
    if (savedFont) applyFont(savedFont);
  } catch (e) {}

  // ---------- 启动 ----------

  var url = (window.READER_BASE || '/') + 'assets/books/' + bookId + '.txt';
  fetch(url)
    .then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.text();
    })
    .then(function (text) {
      var paras = toParagraphs(stripBoilerplate(text));
      var r = paginate(paras);
      pages = r.pages;
      chapters = r.chapters;
      buildToc();

      // 恢复上次阅读进度
      var saved = null;
      try { saved = JSON.parse(localStorage.getItem(PROGRESS_KEY)); } catch (e) {}
      if (saved && saved.page >= 0 && saved.page < pages.length &&
          saved.pages === pages.length) {
        current = saved.page;
      }
      render();
    })
    .catch(function (err) {
      pageEl.innerHTML = '<p>文本加载失败:' + esc(err.message) + '</p>';
    });
})();
