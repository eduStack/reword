/* catalog.js — 书目页的搜索、语言筛选与排序(增强已渲染好的卡片,无 JS 也能浏览) */
(function () {
  'use strict';

  var grid = document.getElementById('grid');
  if (!grid) return;

  var searchInput = document.getElementById('search');
  var langSelect = document.getElementById('lang-filter');
  var sortSelect = document.getElementById('sort');
  var countEl = document.getElementById('count');
  var emptyEl = document.getElementById('empty');
  var cards = Array.prototype.slice.call(grid.querySelectorAll('.card'));

  function apply() {
    var q = searchInput.value.trim().toLowerCase();
    var lang = langSelect.value;
    var sort = sortSelect.value;

    var visible = cards.filter(function (c) {
      if (lang && c.getAttribute('data-lang') !== lang) return false;
      if (q && c.getAttribute('data-search').indexOf(q) === -1) return false;
      return true;
    });

    var coll = new Intl.Collator('zh-Hans-CN', { sensitivity: 'base' });
    if (sort === 'title') {
      visible.sort(function (a, b) {
        return coll.compare(a.getAttribute('data-title'), b.getAttribute('data-title'));
      });
    } else if (sort === 'author') {
      visible.sort(function (a, b) {
        return coll.compare(a.getAttribute('data-author'), b.getAttribute('data-author'));
      });
    } else {
      visible.sort(function (a, b) {
        return Number(b.getAttribute('data-dl')) - Number(a.getAttribute('data-dl'));
      });
    }

    visible.forEach(function (c) {
      c.classList.remove('is-hidden');
      grid.appendChild(c); // 按排序后的顺序重新插入
    });
    cards.forEach(function (c) {
      if (visible.indexOf(c) === -1) c.classList.add('is-hidden');
    });

    countEl.textContent = '共 ' + visible.length + ' 本';
    emptyEl.hidden = visible.length !== 0;
  }

  var debounced = null;
  searchInput.addEventListener('input', function () {
    clearTimeout(debounced);
    debounced = setTimeout(apply, 120);
  });
  langSelect.addEventListener('change', apply);
  sortSelect.addEventListener('change', apply);

  apply();
})();
