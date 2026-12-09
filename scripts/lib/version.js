/**
 * version.js — 给构建产物算"内容版本号"
 *
 * 版本号取内容的 SHA-256 前 10 位:内容不变,版本号就不变;改动一个字,版本号就变。
 * 站点用它给原文、译文、封面的地址带上 ?v=版本号,于是同一个地址永远对应同一份内容,
 * 浏览器和 service worker 可以放心长期缓存;译文修订后地址自然变成新的,读者一打开就是新版。
 */
'use strict';

const crypto = require('node:crypto');

/** 文本或缓冲区的内容版本号(10 位十六进制) */
function contentVersion(data) {
  return crypto.createHash('sha256').update(data).digest('hex').slice(0, 10);
}

module.exports = { contentVersion };
