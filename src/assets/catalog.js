/* catalog.js — 首页搜索(过滤书目列表;无 JS 时仍可浏览) */
(function () {
  'use strict';
  var input = document.getElementById('search');
  if (!input) return;
  var items = Array.prototype.slice.call(document.querySelectorAll('.pg-book'));
  input.addEventListener('input', function () {
    var q = input.value.trim().toLowerCase();
    items.forEach(function (li) {
      li.classList.toggle('is-hidden', q && li.textContent.toLowerCase().indexOf(q) === -1);
    });
  });
  input.addEventListener('keydown', function (ev) {
    if (ev.key === 'Enter') {
      var first = items.filter(function (li) { return !li.classList.contains('is-hidden'); })[0];
      var a = first && first.querySelector('.pg-book-title');
      if (a) location.href = a.href;
    }
  });
})();
