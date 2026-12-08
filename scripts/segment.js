/**
 * segment.js — 把 book.txt 切分为结构化段落,供翻译与阅读器共用
 *
 * 输出 data/books/<id>/paras.json:
 *   {
 *     paragraphs: [{ t: 段落文本, h: 是否章节标题 }],
 *     chapters:   [{ i: 段落下标, title: 标题, n: 第几章(1起) }],
 *     stats:      { paragraphs, chars }
 *   }
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const CONFIG = JSON.parse(fs.readFileSync(path.join(ROOT, 'config.json'), 'utf8'));

const CHAPTER_RE = /^Chapter\s+([A-Za-z]+|\d+)\s*[.\-]?\s*$/i;
const ROMAN = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8, IX: 9, X: 10,
  XI: 11, XII: 12, XIII: 13, XIV: 14, XV: 15, XVI: 16, XVII: 17, XVIII: 18, XIX: 19, XX: 20 };
const ROMAN_RE = /^(X{0,2}(?:IX|IV|V?I{0,3}))$/;

function chapterNum(word) {
  const map = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
  const w = String(word).toLowerCase();
  if (/^\d+$/.test(w)) return Number(w);
  return map[w] || null;
}

function stripBoilerplate(text) {
  const startRe = /^\*{3}\s*START OF (?:THE|THIS) PROJECT GUTENBERG EBOOK[^\n]*$/m;
  const endRe = /^\*{3}\s*END OF (?:THE|THIS) PROJECT GUTENBERG EBOOK[^\n]*$/m;
  const s = text.match(startRe);
  const e = text.match(endRe);
  if (s && e && e.index > s.index) return text.slice(s.index + s[0].length, e.index);
  return text;
}

function main() {
  for (const entry of CONFIG.books) {
    const txtFile = path.join(ROOT, 'data', 'books', String(entry.id), 'book.txt');
    const outFile = path.join(ROOT, 'data', 'books', String(entry.id), 'paras.json');
    const text = stripBoilerplate(fs.readFileSync(txtFile, 'utf8'));
    const rawParas = text
      .replace(/\r\n?/g, '\n')
      .split(/\n[ \t]*\n+/)
      .map((p) => p.split('\n').map((l) => l.trim()).filter(Boolean).join(' '))
      .filter(Boolean);

    const paragraphs = [];
    const chapters = [];
    let curChapter = 0;
    let num = 0;

    for (const p of rawParas) {
      const m = p.match(CHAPTER_RE);
      const r = p.length <= 6 ? p.match(ROMAN_RE) : null;
      const romanN = r ? ROMAN[r[1]] : null;
      // 罗马数字章标记:仅按顺序接受(I, II, III …),避免误伤正文
      if (m || (romanN !== null && romanN === num + 1)) {
        num = m ? (chapterNum(m[1]) || num + 1) : romanN;
        curChapter = num;
        const title = `Chapter ${num}`;
        chapters.push({ i: paragraphs.length, title, n: num });
        paragraphs.push({ t: title, h: true, c: num });
        continue;
      }
      paragraphs.push({ t: p, h: false, c: curChapter || 1 });
    }

    const stats = { paragraphs: paragraphs.length, chars: text.length, chapters: chapters.length };
    fs.writeFileSync(outFile, JSON.stringify({ paragraphs, chapters, stats }, null, 1));
    console.log(`#${entry.id} ${entry.t}: ${stats.paragraphs} 段, ${stats.chars} 字符, ${stats.chapters} 章`);
    for (const ch of chapters) {
      const next = chapters.find((c) => c.n === ch.n + 1);
      const end = next ? next.i : paragraphs.length;
      console.log(`  第${ch.n}章 [段落 ${ch.i}..${end - 1}] ${end - ch.i} 段`);
    }
  }
}

main();
