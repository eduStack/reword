/**
 * fetch.js — 从 gutenberg.org 抓取书目元数据(RDF)、正文(纯文本)、封面
 *
 * 用法: node scripts/fetch.js [--force]
 *   --force  忽略本地缓存,全部重新抓取
 *
 * 输出: data/books/<id>/{meta.json, book.txt, cover.jpg}
 *       data/catalog.json  (汇总书目,按热度排序)
 *
 * 说明: 采用 250ms 间隔限速 + 失败重试,遵守 Gutenberg 的抓取礼仪。
 */
const fs = require('fs');
const path = require('path');
const https = require('node:https');
const http = require('node:http');

const ROOT = path.join(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'data');
const BOOKS_DIR = path.join(DATA_DIR, 'books');
const CATALOG_FILE = path.join(DATA_DIR, 'catalog.json');
const CONFIG = JSON.parse(fs.readFileSync(path.join(ROOT, 'config.json'), 'utf8'));

const BASE = 'https://www.gutenberg.org';
const HEADERS = {
  'User-Agent': 'gutenberg-static-site/1.0 (personal, non-commercial; +github pages project)',
  'Accept': '*/*'
};
const DELAY_MS = 1200;        // 两本书之间的间隔
const SUB_DELAY_MS = 400;     // 同一本书内多个请求的间隔
const force = process.argv.includes('--force');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * 说明:本机网络环境下 Node 的 fetch 会优先尝试不互通的 IPv6 且不回退,
 * 因此这里用 node:https 并强制 family:4(IPv4),兼容 CI 与本地。
 */
function requestOnce(urlStr, timeoutMs) {
  return new Promise((resolve, reject) => {
    const url = new URL(urlStr);
    const lib = url.protocol === 'http:' ? http : https;
    const req = lib.get(
      url,
      { family: 4, timeout: timeoutMs, headers: HEADERS },
      (res) => {
        if ([301, 302, 303, 307, 308].includes(res.statusCode)) {
          res.resume();
          resolve({ redirect: new URL(res.headers.location, url).href });
          return;
        }
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => resolve({ status: res.statusCode, body: Buffer.concat(chunks) }));
      }
    );
    req.on('timeout', () => req.destroy(new Error('请求超时')));
    req.on('error', reject);
  });
}

async function getWithRedirects(url, timeoutMs) {
  let current = url;
  for (let i = 0; i < 5; i++) {
    const r = await requestOnce(current, timeoutMs);
    if (r.redirect) {
      current = r.redirect;
      continue;
    }
    return r;
  }
  throw new Error('重定向次数过多');
}

/** 带重试的 GET,返回 Buffer;404 返回 null;403/429/5xx 视为节流,等待后重试 */
async function getBuffer(url, { tries = 3, timeoutMs = 30000 } = {}) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await getWithRedirects(url, timeoutMs);
      if (r.status === 404) return null;
      if (r.status >= 200 && r.status < 300) return r.body;
      if (i === tries - 1) throw new Error(`HTTP ${r.status}`);
      const waitMs = r.status === 403 || r.status === 429 ? 45000 : 10000 * (i + 1);
      console.log(`    HTTP ${r.status}(节流),${Math.round(waitMs / 1000)}s 后重试…`);
      await sleep(waitMs);
    } catch (err) {
      if (i === tries - 1) throw err;
      await sleep(3000 * (i + 1));
    }
  }
  throw new Error('unreachable');
}

const decodeXmlEntities = (s) =>
  s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&amp;/g, '&');

const firstMatch = (re, xml) => {
  const m = re.exec(xml);
  return m ? decodeXmlEntities(m[1]).replace(/\s+/g, ' ').trim() : null;
};

/** 从 RDF 元数据中解析出结构化书目信息 */
function parseRdf(xml) {
  const title = firstMatch(/<dcterms:title>([\s\S]*?)<\/dcterms:title>/, xml);
  const author = firstMatch(
    /<pgterms:agent[^>]*>[\s\S]*?<pgterms:name>([\s\S]*?)<\/pgterms:name>/,
    xml
  );
  const lang = firstMatch(
    /<dcterms:language>\s*<rdf:value[^>]*>([^<]+)<\/rdf:value>/,
    xml
  );
  const issued = firstMatch(/<dcterms:issued[^>]*>([^<]+)<\/dcterms:issued>/, xml);
  const rights = firstMatch(/<dcterms:rights>([\s\S]*?)<\/dcterms:rights>/, xml);
  const downloads = firstMatch(/<pgterms:downloads[^>]*>(\d+)<\/pgterms:downloads>/, xml);

  // 主题词(LCSH);过滤掉国会图书馆分类号(如 "PR4034")
  const subjects = [];
  const subjectRe = /<dcterms:subject>\s*<rdf:Description>\s*<rdf:value[^>]*>([^<]+)<\/rdf:value>/g;
  let m;
  while ((m = subjectRe.exec(xml)) !== null) {
    const v = decodeXmlEntities(m[1]).replace(/\s+/g, ' ').trim();
    if (v && !/^[A-Z]{1,3}\d+/.test(v) && !subjects.includes(v)) subjects.push(v);
  }

  return {
    title: title || '未命名',
    author: author || '佚名',
    lang: (lang || 'en').trim(),
    year: issued ? issued.slice(0, 4) : '',
    subjects: subjects.slice(0, 8),
    downloads: downloads ? Number(downloads) : 0,
    rights: rights || 'Public domain in the USA.'
  };
}

async function fetchBook(entry) {
  const id = entry.id;
  const dir = path.join(BOOKS_DIR, String(id));
  const metaFile = path.join(dir, 'meta.json');
  const txtFile = path.join(dir, 'book.txt');
  const coverFile = path.join(dir, 'cover.jpg');

  // 缓存:元数据与正文齐全(或确认无正文)则跳过(除非 --force)
  if (!force && fs.existsSync(metaFile)) {
    const cached = JSON.parse(fs.readFileSync(metaFile, 'utf8'));
    if (fs.existsSync(txtFile) || cached.hasText === false) return cached;
  }

  fs.mkdirSync(dir, { recursive: true });

  // 1. RDF 元数据
  const rdfBuf = await getBuffer(`${BASE}/cache/epub/${id}/pg${id}.rdf`);
  if (!rdfBuf) throw new Error('RDF 404(书目不存在)');
  const meta = parseRdf(rdfBuf.toString('utf8'));
  meta.id = id;

  // 书名校验:config 里的期望片段若不在实际标题中,标记出来供人工复核
  if (entry.t) {
    const norm = (s) => s.toLowerCase().normalize('NFKD').replace(/\s+/g, ' ');
    meta.titleMismatch = !norm(meta.title).includes(norm(entry.t));
  }

  // 语言覆盖:个别 Gutenberg 书目的语言标记有误,以 config 为准
  if (entry.lang) meta.lang = entry.lang;

  await sleep(SUB_DELAY_MS);

  // 2. 正文纯文本(个别书目无纯文本版本,则本站不提供在线阅读)
  const txtBuf = await getBuffer(`${BASE}/cache/epub/${id}/pg${id}.txt`);
  meta.hasText = Boolean(txtBuf && txtBuf.length > 200);
  if (meta.hasText) fs.writeFileSync(txtFile, txtBuf);

  // 3. 封面(缺封面时用生成的占位图)
  await sleep(SUB_DELAY_MS);
  const coverBuf = await getBuffer(`${BASE}/cache/epub/${id}/pg${id}.cover.medium.jpg`);
  meta.hasCover = Boolean(coverBuf);
  if (meta.hasCover) fs.writeFileSync(coverFile, coverBuf);

  fs.writeFileSync(metaFile, JSON.stringify(meta, null, 2));
  return meta;
}

async function main() {
  fs.mkdirSync(BOOKS_DIR, { recursive: true });
  const results = [];
  const failures = [];
  const mismatches = [];

  console.log(`共 ${CONFIG.books.length} 本书,开始抓取…\n`);

  for (let i = 0; i < CONFIG.books.length; i++) {
    const entry = CONFIG.books[i];
    const progress = `[${String(i + 1).padStart(2)}/${CONFIG.books.length}]`;
    try {
      const meta = await fetchBook(entry);
      results.push(meta);
      const flag = meta.titleMismatch ? ' ⚠ 标题与预期不符' : '';
      const noText = meta.hasText ? '' : ' (无纯文本,跳过在线阅读)';
      console.log(`${progress} #${entry.id} ${meta.title} — ${meta.author}${flag}${noText}`);
      if (meta.titleMismatch) mismatches.push(meta);
      if (!meta.hasText) failures.push({ id: entry.id, reason: '无纯文本' });
    } catch (err) {
      failures.push({ id: entry.id, reason: err.message });
      console.error(`${progress} #${entry.id} 抓取失败: ${err.message}`);
    }
    await sleep(DELAY_MS);
  }

  // 按热度排序写汇总目录
  results.sort((a, b) => b.downloads - a.downloads);
  fs.writeFileSync(CATALOG_FILE, JSON.stringify(results, null, 2));

  console.log(`\n完成:成功 ${results.length} 本,失败 ${failures.length} 本`);
  if (mismatches.length) {
    console.log('\n⚠ 以下书目标题与 config.json 预期不符,请人工复核:');
    for (const m of mismatches) console.log(`  #${m.id} ${m.title} — ${m.author}`);
  }
  if (failures.length) {
    console.log('\n失败清单:');
    for (const f of failures) console.log(`  #${f.id} ${f.reason}`);
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('抓取中断:', err);
  process.exit(1);
});
