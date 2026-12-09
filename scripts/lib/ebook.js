/**
 * ebook.js — 生成中文译本下载:TXT 与 EPUB(零依赖,手写 ZIP 容器)
 *
 * buildEpub({ id, title, author, paragraphs, zh, cover })
 *   paragraphs: [{t,h,c}] 原文段落(用于章节切分)
 *   zh:         [string]   与 paragraphs 对齐的中文译文
 *   cover:      Buffer|null 封面 jpg
 *   返回 EPUB 文件的 Buffer
 *
 * buildTxt({ title, author, paragraphs, zh }) 返回 TXT 字符串
 */
'use strict';

// ---------- 极简 ZIP 写入器(仅 STORE,不压缩;EPUB 的 mimetype 要求不压缩) ----------
const crcTable = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

class ZipWriter {
  constructor() {
    this.chunks = [];
    this.entries = [];
    this.offset = 0;
  }
  add(name, data) {
    const nameBuf = Buffer.from(name, 'utf8');
    const crc = crc32(data);
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0); // local file header
    head.writeUInt16LE(20, 4);         // version needed
    head.writeUInt16LE(0x0800, 6);     // UTF-8 文件名
    head.writeUInt16LE(0, 8);          // method: store
    head.writeUInt16LE(0, 10);         // time
    head.writeUInt16LE(0x21, 12);      // date: 1980-01-01
    head.writeUInt32LE(crc, 14);
    head.writeUInt32LE(data.length, 18);
    head.writeUInt32LE(data.length, 22);
    head.writeUInt16LE(nameBuf.length, 26);
    this.chunks.push(head, nameBuf, data);
    this.entries.push({ nameBuf, crc, size: data.length, offset: this.offset });
    this.offset += 30 + nameBuf.length + data.length;
  }
  toBuffer() {
    const cd = [];
    let cdSize = 0;
    for (const e of this.entries) {
      const h = Buffer.alloc(46);
      h.writeUInt32LE(0x02014b50, 0); // central directory
      h.writeUInt16LE(20, 4);
      h.writeUInt16LE(20, 6);
      h.writeUInt16LE(0x0800, 8);
      h.writeUInt16LE(0, 10);
      h.writeUInt16LE(0, 12);
      h.writeUInt16LE(0x21, 14);
      h.writeUInt32LE(e.crc, 16);
      h.writeUInt32LE(e.size, 20);
      h.writeUInt32LE(e.size, 24);
      h.writeUInt16LE(e.nameBuf.length, 28);
      h.writeUInt32LE(e.offset, 42);
      cd.push(h, e.nameBuf);
      cdSize += 46 + e.nameBuf.length;
    }
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0); // end of central directory
    end.writeUInt16LE(this.entries.length, 8);
    end.writeUInt16LE(this.entries.length, 10);
    end.writeUInt32LE(cdSize, 12);
    end.writeUInt32LE(this.offset, 16);
    return Buffer.concat([...this.chunks, ...cd, end]);
  }
}

// ---------- 小工具 ----------
const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** 章序号 → 中文数字:第一章 … 第九章、第十章、第十一章 … 第二十章 … 第九十九章 */
const CN_DIGIT = '零一二三四五六七八九';
const chineseNum = (n) =>
  n < 10
    ? CN_DIGIT[n]
    : n < 20
      ? '十' + (n % 10 ? CN_DIGIT[n % 10] : '')
      : n < 100
        ? CN_DIGIT[Math.floor(n / 10)] + '十' + (n % 10 ? CN_DIGIT[n % 10] : '')
        : String(n);
const chapterName = (n) => '第' + chineseNum(n) + '章';

/** 把段落流切成:扉页段落 + 各章段落(章标题段落作为每章首段) */
function splitSections(paragraphs) {
  const sections = [];
  let front = [];
  let cur = null;
  paragraphs.forEach((p) => {
    if (p.h) {
      if (cur) sections.push(cur);
      cur = { n: p.c, paras: [p] };
    } else if (cur) {
      cur.paras.push(p);
    } else {
      front.push(p);
    }
  });
  if (cur) sections.push(cur);
  return { front, sections };
}

function xhtmlDoc(title, body) {
  return `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="zh-CN" lang="zh-CN">
<head><meta charset="utf-8"/><title>${esc(title)}</title><link rel="stylesheet" type="text/css" href="style.css"/></head>
<body>
${body}
</body>
</html>`;
}

const EPUB_CSS = `body{font-family:serif;line-height:1.8;margin:1em 5%;}
h1{font-size:1.4em;text-align:center;}
h2{font-size:1.2em;margin:1.2em 0 0.8em;text-align:center;}
p{margin:0 0 0.9em;text-indent:2em;}
p.noindent{text-indent:0;}
img.cover{display:block;max-width:80%;margin:1em auto;}
.note{color:#666;font-size:0.85em;text-align:center;text-indent:0;}
`;

// ---------- TXT ----------
function buildTxt({ title, originalTitle, author, paragraphs, zh }) {
  const { front, sections } = splitSections(paragraphs);
  const out = [];
  out.push(title);
  if (originalTitle && originalTitle !== title) out.push(originalTitle);
  out.push('作者:' + author);
  out.push('中文译本 · reword');
  out.push('');
  const pushParas = (paras) => {
    paras.forEach((p) => {
      const i = paragraphs.indexOf(p);
      out.push(zh[i] || p.t);
      out.push('');
    });
  };
  if (front.length) pushParas(front);
  sections.forEach((sec) => {
    out.push('==========');
    out.push(chapterName(sec.n));
    out.push('==========');
    out.push('');
    pushParas(sec.paras);
  });
  return out.join('\n');
}

// ---------- EPUB ----------
function buildEpub({ id, title, originalTitle, author, paragraphs, zh, cover }) {
  const { front, sections } = splitSections(paragraphs);
  const uid = `reword-${id}-zh`;
  const files = []; // [{name, data(Buffer)}]

  // 章节 XHTML
  const secFiles = [];
  let playOrder = 2;

  const frontBody =
    `<h1>${esc(title)}</h1>\n${originalTitle && originalTitle !== title ? `<p class="noindent note">${esc(originalTitle)}</p>\n` : ''}<p class="noindent note">${esc(author)}</p>\n` +
    (cover ? '<img class="cover" src="images/cover.jpg" alt="cover"/>\n' : '') +
    `<p class="note">中文译本 · reword</p>`;
  files.push({ name: 'OEBPS/title.xhtml', data: Buffer.from(xhtmlDoc(title, frontBody), 'utf8') });

  if (front.length) {
    const body = front.map((p) => `<p>${esc(zh[paragraphs.indexOf(p)] || p.t)}</p>`).join('\n');
    files.push({ name: 'OEBPS/sec0.xhtml', data: Buffer.from(xhtmlDoc('扉页', body), 'utf8') });
    secFiles.push({ file: 'sec0.xhtml', name: '扉页', order: playOrder++ });
  }

  sections.forEach((sec, k) => {
    const fname = `sec${k + 1}.xhtml`;
    const paras = sec.paras
      .map((p) => {
        const i = paragraphs.indexOf(p);
        return p.h
          ? `<h2>${esc(zh[i] || p.t)}</h2>`
          : `<p>${esc(zh[i] || p.t)}</p>`;
      })
      .join('\n');
    files.push({ name: 'OEBPS/' + fname, data: Buffer.from(xhtmlDoc(chapterName(sec.n), paras), 'utf8') });
    secFiles.push({ file: fname, name: chapterName(sec.n), order: playOrder++ });
  });

  files.push({ name: 'OEBPS/style.css', data: Buffer.from(EPUB_CSS, 'utf8') });

  // EPUB3 导航
  const navOl = secFiles
    .map((s) => `<li><a href="${s.file}">${esc(s.name)}</a></li>`)
    .join('\n');
  files.push({
    name: 'OEBPS/nav.xhtml',
    data: Buffer.from(
      xhtmlDoc('目录', `<nav epub:type="toc" id="toc">\n<h1>目录</h1>\n<ol>\n${navOl}\n</ol>\n</nav>`),
      'utf8'
    )
  });

  // EPUB2 兼容 ncx
  const navPoints = secFiles
    .map(
      (s) =>
        `<navPoint id="n${s.order}" playOrder="${s.order}"><navLabel><text>${esc(s.name)}</text></navLabel><content src="${s.file}"/></navPoint>`
    )
    .join('\n');
  files.push({
    name: 'OEBPS/toc.ncx',
    data: Buffer.from(
      `<?xml version="1.0" encoding="utf-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1" xml:lang="zh-CN">
<head><meta name="dtb:uid" content="${esc(uid)}"/></head>
<docTitle><text>${esc(title)}</text></docTitle>
<navMap>
<navPoint id="n1" playOrder="1"><navLabel><text>${esc(title)}</text></navLabel><content src="title.xhtml"/></navPoint>
${navPoints}
</navMap>
</ncx>`,
      'utf8'
    )
  });

  // OPF
  const manifest = [
    '<item id="title" href="title.xhtml" media-type="application/xhtml+xml"/>',
    ...secFiles.map((s) => `<item id="${s.file.replace(/\W/g, '_')}" href="${s.file}" media-type="application/xhtml+xml"/>`),
    '<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>',
    '<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>',
    '<item id="css" href="style.css" media-type="text/css"/>'
  ];
  if (cover) manifest.push('<item id="coverimg" href="images/cover.jpg" media-type="image/jpeg" properties="cover-image"/>');
  const spine = [
    '<itemref idref="title"/>',
    ...secFiles.map((s) => `<itemref idref="${s.file.replace(/\W/g, '_')}"/>`)
  ].join('\n');

  files.push({
    name: 'OEBPS/content.opf',
    data: Buffer.from(
      `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid" xml:lang="zh-CN">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:identifier id="uid">${esc(uid)}</dc:identifier>
<dc:title>${esc(title)}(中文译本)</dc:title>
<dc:creator>${esc(author)}</dc:creator>
<dc:language>zh-CN</dc:language>
<dc:publisher>reword</dc:publisher>
<dc:rights>原文为公有领域作品</dc:rights>
<meta property="dcterms:modified">2026-12-08T00:00:00Z</meta>
</metadata>
<manifest>
${manifest.join('\n')}
</manifest>
<spine toc="ncx">
${spine}
</spine>
</package>`,
      'utf8'
    )
  });

  files.push({
    name: 'META-INF/container.xml',
    data: Buffer.from(
      `<?xml version="1.0" encoding="utf-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
<rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>`,
      'utf8'
    )
  });

  if (cover) files.push({ name: 'OEBPS/images/cover.jpg', data: cover });

  // 打包:mimetype 必须第一个且不压缩
  const zip = new ZipWriter();
  zip.add('mimetype', Buffer.from('application/epub+zip', 'utf8'));
  for (const f of files) zip.add(f.name, f.data);
  return zip.toBuffer();
}

module.exports = { buildEpub, buildTxt };
