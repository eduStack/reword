/**
 * catalog-job.js — 后台建目录任务:分批、慢速地拉取来源目录,并核验候选作品的元数据
 *
 * 只取**目录页与元数据**。不下载原书正文,不翻译——那两件事须由人单独发起。
 *
 * 用法:
 *   node scripts/catalog-job.js                  运行全部未完成的阶段
 *   node scripts/catalog-job.js --stage=aozora   只运行一个阶段:aozora | fadedpage | verify
 *   node scripts/catalog-job.js --limit=2        每个阶段本次最多处理 2 个单位(试运行)
 *   node scripts/catalog-job.js --dry-run        只打印计划,不发请求
 *
 * 后台运行示例:
 *   HTTPS_PROXY=http://… NO_PROXY=aozora.gr.jp,fadedpage.com \
 *     nohup node scripts/catalog-job.js > data/catalogs/job.out 2>&1 &
 *
 * 停止:新建空文件 data/catalogs/STOP。任务在当前请求结束后停下并保存进度,然后自行删除该文件。
 *       再次运行即从断点续作。
 * 进度:data/catalogs/journal.log;断点:data/catalogs/job-state.json
 *
 * 节奏:对每个站点按固定间隔顺序请求(青空文库 8 秒、Faded Page 5 秒、Wikidata 3 秒),
 *       每 15 次请求休息 1 分钟,单次运行最长 3 小时。
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const http = require('./lib/http');
const catalog = require('./catalog');

const DATA = catalog.SNAP;
const STOP_FILE = path.join(DATA, 'STOP');
const STATE_FILE = path.join(DATA, 'job-state.json');
const JOURNAL = path.join(DATA, 'journal.log');

const HOST_INTERVAL = {
  'www.aozora.gr.jp': 8000,
  'www.fadedpage.com': 5000,
  'www.wikidata.org': 3000,
  'www.gutenberg.org': 6000,
  'standardebooks.org': 5000
};
const DEFAULT_INTERVAL = 4000;
const BATCH = 15;
const REST = 60000;
const MAX_RUNTIME = 3 * 60 * 60 * 1000;
const HOST_CAP = { 'www.aozora.gr.jp': 700, 'www.fadedpage.com': 120, 'www.wikidata.org': 800, 'www.gutenberg.org': 120, 'standardebooks.org': 200 };

const WD_API = 'https://www.wikidata.org/w/api.php';
const WD_LANGS = 'en|zh|zh-hans|zh-hant|zh-cn|zh-tw|ja|de|fr|it|es|pt|pl|ru|nb|sv|da';
const SOURCE_ORDER = ['standardebooks', 'gutenberg', 'aozora', 'wikisource', 'fadedpage'];

// ---------- 参数与状态 ----------

const argv = process.argv.slice(2);
const opt = (name) => {
  const hit = argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : null;
};
const DRY = argv.includes('--dry-run');
const STAGE = opt('stage');
const LIMIT = Number(opt('limit')) || 0;

class StopRequested extends Error {}

const startedAt = Date.now();
const lastAt = {};
const hostCount = {};
let sinceRest = 0;
let state = catalog.exists(STATE_FILE) ? catalog.readJson(STATE_FILE) : {};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const saveState = () => catalog.writeJson(STATE_FILE, state);

function journal(line) {
  const text = `[${new Date().toISOString()}] ${line}`;
  fs.appendFileSync(JOURNAL, text + '\n');
  console.log(text);
}

function stopReason() {
  if (catalog.exists(STOP_FILE)) return '发现 STOP 文件';
  if (Date.now() - startedAt > MAX_RUNTIME) return '达到单次最长运行时间';
  return null;
}

/** 带节奏控制的一次请求:限速、按批休息、随时可停 */
async function paced(urlStr) {
  const url = new URL(urlStr);
  const why = stopReason();
  if (why) throw new StopRequested(why);
  if (sinceRest >= BATCH) {
    journal(`休息 ${REST / 1000} 秒`);
    await sleep(REST);
    sinceRest = 0;
  }
  const wait = (lastAt[url.hostname] || 0) + (HOST_INTERVAL[url.hostname] || DEFAULT_INTERVAL) - Date.now();
  if (wait > 0) await sleep(wait);
  const again = stopReason();
  if (again) throw new StopRequested(again);
  if ((hostCount[url.hostname] || 0) >= (HOST_CAP[url.hostname] || 400)) {
    throw new StopRequested(`${url.hostname} 达到单次请求上限`);
  }
  lastAt[url.hostname] = Date.now();
  sinceRest++;
  hostCount[url.hostname] = (hostCount[url.hostname] || 0) + 1;
  return http.get(urlStr, { tries: 3, timeout: 60000 });
}

// ---------- 文本小工具 ----------

const ENTITIES = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' };
const decodeEntities = (s) =>
  String(s).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, code) => {
    if (code[0] === '#') {
      const n = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : Number(code.slice(1));
      return Number.isFinite(n) ? String.fromCodePoint(n) : m;
    }
    return ENTITIES[code.toLowerCase()] != null ? ENTITIES[code.toLowerCase()] : m;
  });

const norm = (s) =>
  String(s)
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[　\s]+/g, ' ')
    .replace(/[«»“”‘’"'´]/g, '')
    .trim();
const normJa = (s) => String(s).replace(/[　\s]+/g, '').trim();
const slug = (s) =>
  norm(s)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** 书名是否相符:允许副标题差异,不允许不同作品 */
function titleMatch(found, wanted, ja) {
  if (ja) return normJa(found) === normJa(wanted);
  if (found === wanted) return true;
  return [found.startsWith(wanted + ' '), wanted.startsWith(found + ' '), found.startsWith(wanted + ':'), found.startsWith(wanted + ';'), found.startsWith(wanted + ',')].some(Boolean);
}

function surnameOf(w) {
  if (w.hints && w.hints.surname) return w.hints.surname;
  const parts = String(w.author.name).replace(/,/g, '').trim().split(/\s+/);
  return /^[\u3000-\u9fff\uff00-\uffef]/.test(w.author.name) ? w.author.name.replace(/\s/g, '') : parts[parts.length - 1];
}

// ---------- 阶段一:青空文库作品索引 ----------

const CELL = '([^<]*(?:<br\\s*\\/?>[^<]*)*)';
/** 一行 = 书名链接(可带副标题)+ 文字遣い + 著者 + 著者基本名 + 翻訳者;各栏可含 <br> 分隔的多项 */
const AOZORA_ROW = new RegExp(
  '<a href="(\\.\\.\\/cards\\/[^"]+\\/card\\d+\\.html)">([^<]+)<\\/a>(?:<br>([^<]*))?<\\/td>\\s*' +
    `<td[^>]*>${CELL}<\\/td>\\s*<td[^>]*>${CELL}<\\/td>\\s*<td[^>]*>${CELL}<\\/td>\\s*<td[^>]*>${CELL}<\\/td>`,
  'g'
);

function parseAozoraRows(html) {
  const clean = (s) => s.replace(/<br\s*\/?>/gi, ' / ').replace(/[　]+/g, ' ').trim();
  const out = [];
  for (const m of html.matchAll(AOZORA_ROW)) {
    const subtitle = clean(m[3] || '');
    const row = {
      card: m[1].replace('../', ''),
      title: m[2].replace(/[　\s]+/g, ' ').trim(),
      orthography: clean(m[4]),
      author: clean(m[5]),
      baseAuthor: clean(m[6]),
      translator: clean(m[7])
    };
    if (subtitle) row.subtitle = subtitle;
    out.push(row);
  }
  return out;
}

async function stageAozora() {
  const az = state.aozora || (state.aozora = { queue: null, visited: {}, failed: {}, works: {} });
  if (!az.queue) {
    const res = await paced('https://www.aozora.gr.jp/');
    const links = [...new Set([...res.body.toString('utf8').matchAll(/href="(index_pages\/sakuhin_[a-z0-9]+\.html)"/g)].map((m) => m[1].replace('index_pages/', '')))];
    az.queue = links;
    journal(`青空文库:入口 ${links.length} 页`);
    saveState();
  }
  let units = 0;
  while (az.queue.length) {
    if (LIMIT && units >= LIMIT) break;
    const page = az.queue.shift();
    if (az.visited[page]) continue;
    let html;
    try {
      html = (await paced('https://www.aozora.gr.jp/index_pages/' + page)).body.toString('utf8');
    } catch (err) {
      if (err instanceof StopRequested) throw err;
      az.failed[page] = (az.failed[page] || 0) + 1;
      journal(`青空文库:${page} 取得失败(${err.message})`);
      if (az.failed[page] < 3) az.queue.push(page);
      saveState();
      continue;
    }
    az.visited[page] = 1;
    const rows = parseAozoraRows(html);
    for (const r of rows) az.works[r.card] = r;
    const more = [...new Set([...html.matchAll(/href="(sakuhin_[a-z0-9]+\.html)"/g)].map((m) => m[1]))].filter(
      (p) => !az.visited[p] && !az.queue.includes(p)
    );
    az.queue.push(...more);
    units++;
    if (!rows.length) journal(`青空文库:${page} 未解析出行,需人工查看`);
    journal(`青空文库:${page} ${rows.length} 条;累计 ${Object.keys(az.works).length} 部;待取 ${az.queue.length} 页`);
    saveState();
  }
  const works = Object.values(az.works).sort((a, b) => a.title.localeCompare(b.title, 'ja'));
  catalog.writeJson(path.join(DATA, 'aozora', 'works.json'), works);
  if (!az.queue.length) {
    state.aozoraDone = true;
    journal(`青空文库:完成,共 ${works.length} 部`);
  }
  saveState();
}

// ---------- 阶段二:Faded Page 书目 ----------

const FP_ROW =
  /<tr><td><a href="\/csearch\.php\?author=[^"]*">([^<]*)<\/a><\/td><td><a href="\/showbook\.php\?pid=([\w]+)">([^<]*)<\/a><\/td><td>([^<]*)<\/td><\/tr>/g;

function parseFpRows(html) {
  return [...html.matchAll(FP_ROW)].map((m) => ({
    pid: m[2],
    title: decodeEntities(m[3]).trim(),
    author: decodeEntities(m[1]).trim(),
    year: /^\d{3,4}$/.test(m[4].trim()) ? Number(m[4]) : null
  }));
}

async function stageFadedPage() {
  const fp = state.fadedpage || (state.fadedpage = { next: 0, total: null, done: false, works: {} });
  let units = 0;
  while (!fp.done) {
    if (LIMIT && units >= LIMIT) break;
    let rows = [];
    let end = null;
    let total = null;
    try {
      // range 是起始行,n 是纳入的总数;页面会自报 "rows 1 through 250 of 9232 total books"
      const html = (await paced(`https://www.fadedpage.com/allbooks.php?range=${fp.next}&n=${fp.total || 99999}`)).body.toString('utf8');
      rows = parseFpRows(html);
      const m = html.match(/rows (\d+) through (\d+) of (\d+) total/);
      if (m) {
        end = Number(m[2]);
        total = Number(m[3]);
      }
    } catch (err) {
      if (err instanceof StopRequested) throw err;
      journal(`Faded Page:range=${fp.next} 取得失败(${err.message}),下次重试`);
      break;
    }
    for (const r of rows) fp.works[r.pid] = r;
    units++;
    if (!rows.length || (end != null && total != null && end >= total)) {
      fp.done = true;
    } else {
      fp.next = end != null ? end : fp.next + 250;
      fp.total = total || fp.total;
    }
    journal(`Faded Page:已取 ${Object.keys(fp.works).length} 本${end ? `(第 1–${end} 行)` : ''}${fp.done ? ',已到末页' : ''}`);
    saveState();
  }
  const works = Object.values(fp.works).sort((a, b) => a.title.localeCompare(b.title, 'en'));
  catalog.writeJson(path.join(DATA, 'fadedpage', 'works.json'), works);
  if (fp.done && !state.fadedpageDone) {
    state.fadedpageDone = true;
    journal(`Faded Page:完成,共 ${works.length} 本`);
  }
  saveState();
}

// ---------- 阶段三:核验候选作品 ----------

let ents = {};

async function wd(params) {
  const url = WD_API + '?' + new URLSearchParams({ format: 'json', ...params }).toString();
  for (let i = 0; i < 3; i++) {
    const res = await paced(url);
    if (res.status !== 200) {
      await sleep(10000);
      continue;
    }
    let j;
    try {
      j = JSON.parse(res.body.toString('utf8'));
    } catch (e) {
      await sleep(10000);
      continue;
    }
    // 被限流时返回空对象;成功的检索响应必带 searchinfo
    if (j.error || (params.action === 'wbsearchentities' && !('searchinfo' in j))) {
      await sleep(10000);
      continue;
    }
    return j;
  }
  throw new Error('Wikidata 暂不可用(可能被限流)');
}

async function wdSearch(term, lang) {
  const j = await wd({ action: 'wbsearchentities', search: term, language: lang, type: 'item', limit: 8 });
  return (j.search || []).map((x) => x.id);
}

async function wdGet(ids) {
  const missing = [...new Set(ids)].filter((id) => !ents[id]);
  for (let i = 0; i < missing.length; i += 50) {
    const j = await wd({ action: 'wbgetentities', ids: missing.slice(i, i + 50).join('|'), props: 'claims|labels', languages: WD_LANGS });
    Object.assign(ents, j.entities || {});
  }
}

const claimYears = (e, prop) =>
  [...new Set((e.claims[prop] || []).map((c) => c.mainsnak.datavalue && Number(c.mainsnak.datavalue.value.time.slice(1, 5))).filter(Number.isFinite))].sort();
const claimIds = (e, prop) => (e.claims[prop] || []).map((c) => c.mainsnak.datavalue && c.mainsnak.datavalue.value.id).filter(Boolean);
const labelText = (e) =>
  Object.values(e.labels || {})
    .map((l) => l.value.toLowerCase().replace(/\s+/g, ''))
    .join('|');

function needsVerify(w) {
  if (w.status !== 'candidate') return false;
  const checked = !!(w.evidence && w.evidence.wikidata);
  const located = (w.sources || []).length > 0;
  if (checked && located) return false;
  if (!checked && w.evidence && w.evidence.verifyTried >= 2) return false;
  return true;
}

function locateLocal(w, local) {
  const found = [];
  const title = w.titleNative;
  const sn = surnameOf(w).toLowerCase();
  const ja = w.lang === 'ja';

  if (local.se) {
    const ts = slug(title);
    const ss = slug(sn);
    for (const r of local.se.books) if (r.endsWith('_' + ts) && (!ss || r.includes(ss))) found.push({ source: 'standardebooks', ref: r });
  }
  for (const b of local.pg || []) if (titleMatch(norm(b.title), norm(title), ja) && b.authors.toLowerCase().includes(sn)) found.push({ source: 'gutenberg', ref: b.id });
  for (const b of local.az || []) if (normJa(b.title) === normJa(title) && (b.author + b.baseAuthor).includes(surnameOf(w))) found.push({ source: 'aozora', ref: b.card });
  for (const b of local.fp || []) if (titleMatch(norm(b.title), norm(title), ja) && b.author.toLowerCase().includes(sn)) found.push({ source: 'fadedpage', ref: b.pid });

  const seen = new Set();
  return found
    .filter((s) => !seen.has(s.source + ':' + s.ref) && seen.add(s.source + ':' + s.ref))
    .sort((a, b) => SOURCE_ORDER.indexOf(a.source) - SOURCE_ORDER.indexOf(b.source))
    .slice(0, 3);
}

async function locateWikisource(w) {
  const api = `https://${w.lang}.wikisource.org/w/api.php`;
  const res = await paced(api + '?' + new URLSearchParams({ action: 'query', list: 'search', srsearch: `"${w.titleNative}"`, srnamespace: '0', srlimit: '3', format: 'json' }).toString());
  if (res.status !== 200) return [];
  const head = norm(w.titleNative).split(' ')[0];
  return ((JSON.parse(res.body.toString('utf8')).query || {}).search || [])
    .filter((x) => norm(x.title).includes(head))
    .slice(0, 1)
    .map((x) => ({ source: 'wikisource', lang: w.lang, ref: x.title, note: '页面存在,内容完整性待确认' }));
}

async function verifyEntry(w, local) {
  const issues = [];
  const today = new Date().toISOString().slice(0, 10);
  w.evidence = w.evidence || {};

  if (!w.evidence.wikidata) {
    w.evidence.verifyTried = (w.evidence.verifyTried || 0) + 1;
    const hints = w.hints || {};
    const terms = hints.search && hints.search.length ? hints.search : [w.titleNative];
    const surname = (hints.surname || surnameOf(w)).toLowerCase().replace(/\s+/g, '');
    let hit = null;
    for (const term of terms) {
      const ids = await wdSearch(term, w.lang);
      await wdGet(ids);
      const withAuthor = ids.map((id) => ents[id]).filter((e) => e && claimIds(e, 'P50').length);
      await wdGet(withAuthor.flatMap((e) => claimIds(e, 'P50')));
      hit = withAuthor.find((e) => claimIds(e, 'P50').some((q) => ents[q] && labelText(ents[q]).includes(surname))) || null;
      if (hit) break;
    }
    if (!hit) {
      issues.push(`Wikidata 未匹配(检索:${terms.join(' / ')})`);
      w.issues = issues;
      return issues.join(';');
    }

    const authorIds = claimIds(hit, 'P50');
    const deaths = authorIds.flatMap((q) => (ents[q] ? claimYears(ents[q], 'P570') : []));
    const death = deaths.length ? Math.max(...deaths) : null;
    const manualDeath = w.author.deathYear;
    if (death != null && death !== manualDeath) {
      w.author.deathYearManual = manualDeath;
      w.author.deathYear = death;
      issues.push(`卒年由 Wikidata 更正(原 ${manualDeath} → ${death}),需复核`);
    }
    w.evidence.deathYear = death != null ? `Wikidata ${authorIds.join(',')} P570` : 'Wikidata 无卒年,沿用人工值';

    const pubs = claimYears(hit, 'P577');
    if (pubs.length) {
      const latest = pubs[pubs.length - 1];
      if (latest !== w.pubYear) {
        w.pubYearManual = w.pubYear;
        w.pubYear = latest;
        issues.push(`出版年与人工值不一致(原 ${w.pubYearManual},Wikidata ${pubs.join('/')}),取最晚值,需复核`);
      }
      w.evidence.pubYear = `Wikidata ${hit.id} P577`;
    } else issues.push('Wikidata 无出版年,沿用人工值');

    const zh = ['zh-hans', 'zh-cn', 'zh', 'zh-hant', 'zh-tw'].map((k) => hit.labels[k] && hit.labels[k].value).find(Boolean);
    if (!w.titleZh && zh) {
      w.titleZh = zh;
      w.titleZhFrom = 'Wikidata';
    }
    w.evidence.wikidata = hit.id;
    w.evidence.authorWikidata = authorIds;
  }

  if (!(w.sources || []).length) {
    let sources = locateLocal(w, local);
    if (!sources.length) {
      try {
        sources = await locateWikisource(w);
      } catch (err) {
        if (err instanceof StopRequested) throw err;
        issues.push(`Wikisource 检索失败(${err.message})`);
      }
    }
    if (sources.length) w.sources = sources;
  }
  if (!(w.sources || []).length) issues.push('来源未定位');

  w.evidence.checkedAt = today;
  w.status = w.evidence.wikidata && (w.sources || []).length ? 'verified' : 'candidate';
  w.issues = issues;
  return [
    `Wikidata ${w.evidence.wikidata || '未匹配'}`,
    `卒年 ${w.author.deathYear}`,
    `出版年 ${w.pubYear}`,
    '来源 ' + ((w.sources || []).map((s) => catalog.SOURCES[s.source] + ':' + s.ref).join(', ') || '未定位'),
    w.status === 'verified' ? '已核验' : '仍为候选'
  ].join(';') + (issues.length ? `;提示:${issues.join(';')}` : '');
}

async function stageVerify() {
  const works = catalog.loadWorks();
  const queue = works.filter(needsVerify);
  if (!queue.length) {
    journal('核验:没有待处理的作品');
    return;
  }
  const local = { pg: catalog.loadPg(), se: catalog.loadSe(), az: catalog.loadAozora(), fp: catalog.loadFadedPage() };
  let n = 0;
  for (const w of queue) {
    if (LIMIT && n >= LIMIT) break;
    try {
      journal('核验:' + w.titleNative + ' — ' + (await verifyEntry(w, local)));
    } catch (err) {
      if (err instanceof StopRequested) throw err;
      journal(`核验:${w.titleNative} 失败:${err.message};本阶段暂停,下次续作`);
      catalog.saveWorks(works);
      return;
    }
    n++;
    catalog.saveWorks(works);
  }
  catalog.build();
  await pullGutenbergDownloads(state.rankings || (state.rankings = {}));
  catalog.build();
}

// ---------- 阶段四:来源榜单 ----------

const RANK_DIR = path.join(DATA, 'rankings');
const PG_TOP_URL = 'https://www.gutenberg.org/browse/scores/top';
const AOZORA_RANK_URL = 'https://www.aozora.gr.jp/access_ranking/';
const FP_HOME_URL = 'https://www.fadedpage.com/';
const FP_TOP_URL = 'https://www.fadedpage.com/topdownloads.php?mode=title';
const FP_SEARCH_URL = 'https://www.fadedpage.com/csearc2.php';
const SE_POP_URL = 'https://standardebooks.org/ebooks?sort=popularity&per-page=48';

const today = () => new Date().toISOString().slice(0, 10);
const writeRank = (name, data) => catalog.writeJson(path.join(RANK_DIR, name + '.json'), data);

/** Gutenberg:近 30 天电子书与作者 Top 100(页面只静态给出 30 天榜) */
function parseGutenbergTop(html) {
  const out = { window: '近 30 天', books: [], authors: [] };
  for (const m of html.matchAll(/<h2 id="(books|authors)-last\d+">[^<]*<\/h2>\s*<ol[^>]*>([\s\S]*?)<\/ol>/g)) {
    const items = [...m[2].matchAll(/<li>([\s\S]*?)<\/li>/g)].map((x, i) => {
      const text = decodeEntities(x[1].replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
      const count = (text.match(/\(([\d,]+)\)\s*$/) || [])[1];
      const body = text.replace(/\s*\([\d,]+\)\s*$/, '').trim();
      const k = body.indexOf(' by ');
      return m[1] === 'books'
        ? { rank: i + 1, id: (x[1].match(/\/ebooks\/(\d+)/) || [])[1], title: k > 0 ? body.slice(0, k) : body, by: k > 0 ? body.slice(k + 4) : '', count: count ? Number(count.replace(/,/g, '')) : null }
        : { rank: i + 1, name: body, count: count ? Number(count.replace(/,/g, '')) : null };
    });
    if (items.length) out[m[1]] = items;
  }
  return out;
}

/** 青空文库访问榜:每行 = 名次、作品名、副題、著者名、アクセス数,并带图书卡片链接 */
function parseAozoraRanking(html) {
  const rows = [];
  for (const r of html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)) {
    const card = r[1].match(/cards\/\d+\/card\d+\.html/);
    const cells = [...r[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((c) =>
      decodeEntities(c[1].replace(/<[^>]+>/g, '')).replace(/[　\s]+/g, ' ').trim()
    );
    if (!card || cells.length < 4) continue;
    const rank = Number(cells[0]);
    const count = Number(cells[cells.length - 1]);
    if (!Number.isInteger(rank) || !Number.isInteger(count)) continue;
    const middle = cells.slice(1, -1);
    rows.push({ rank, title: middle[0] || '', subtitle: middle.length > 2 ? middle[1] : '', author: middle[middle.length - 1] || '', count, card: card[0] });
  }
  return rows;
}

/** Faded Page 累计下载榜:每行带累计下载量、书名、初版年份、作者 */
function parseFpTop(html) {
  const rows = [];
  for (const m of html.matchAll(
    /download-trend-chart\.php\?pid=(\w+)'>([\d,]+)<\/a><\/td>\s*<td><p class='book'><a href="\/showbook\.php\?pid=\w+">([^<]*)<\/a>\s*(?:\((\d{4})\))?,\s*<a href="\/csearch\.php\?author=[^"]*">([^<]*)<\/a>/g
  )) {
    rows.push({
      rank: rows.length + 1,
      pid: m[1],
      downloads: Number(m[2].replace(/,/g, '')),
      title: decodeEntities(m[3]),
      year: m[4] ? Number(m[4]) : null,
      author: decodeEntities(m[5])
    });
  }
  return rows;
}

/** Faded Page 首页"Lists"一栏里的书单名(获奖与经典书单) */
function parseFpListNames(home) {
  const i = home.indexOf('Lists:');
  const j = home.indexOf('</ul>', i);
  if (i < 0 || j < 0) return [];
  return [...home.slice(i, j).matchAll(/href='\/csearch\.php\?tags=([^']+)'[^>]*>([^<]+)<\/a>/g)].map((m) =>
    decodeEntities(m[2]).trim()
  );
}

async function pullGutenbergTop(rk) {
  if (rk.gutenbergTop) return;
  const out = parseGutenbergTop((await paced(PG_TOP_URL)).body.toString('utf8'));
  if (!out.books.length) throw new Error('Gutenberg 榜单页未解析出条目');
  out.fetchedAt = today();
  rk.gutenbergTop = true;
  writeRank('gutenberg-top', out);
  journal(`榜单:Gutenberg 近 30 天电子书 ${out.books.length} 条、作者 ${out.authors.length} 条`);
}

/** 青空文库的访问榜已停更(页面标注 2023-01-05 最后更新),最新可用的是 2022 年全年榜 */
async function pullAozoraRanking(rk) {
  if (rk.aozora) return;
  const out = {
    fetchedAt: today(),
    period: '2022-01-01 至 2022-12-31',
    note: '青空文库的访问排行榜已停更(页面标注 2023-01-05 最后更新),最新可用为 2022 年全年榜',
    xhtml: [],
    text: []
  };
  out.xhtml = parseAozoraRanking((await paced(AOZORA_RANK_URL + '2022_xhtml.html')).body.toString('utf8'));
  out.text = parseAozoraRanking((await paced(AOZORA_RANK_URL + '2022_txt.html')).body.toString('utf8'));
  if (!out.xhtml.length) throw new Error('青空文库榜单页未解析出行');
  rk.aozora = true;
  writeRank('aozora-2022', out);
  journal(`榜单:青空文库 2022 年榜 XHTML 版 ${out.xhtml.length} 条、文本版 ${out.text.length} 条`);
}

async function pullFadedPage(rk) {
  if (!rk.fpTop) {
    const rows = parseFpTop((await paced(FP_TOP_URL)).body.toString('utf8'));
    if (!rows.length) throw new Error('Faded Page 下载榜未解析出行');
    rk.fpTop = true;
    writeRank('fadedpage-top', { fetchedAt: today(), note: '自 2015 年 12 月起的累计下载', rows });
    journal(`榜单:Faded Page 累计下载 ${rows.length} 本`);
  }

  // 获奖与经典书单:结果由站内检索接口以 JSON 返回
  const names = parseFpListNames((await paced(FP_HOME_URL)).body.toString('utf8'));
  if (!names.length) throw new Error('Faded Page 首页未解析出书单名');
  rk.fpLists = rk.fpLists || {};
  for (const name of names) {
    if (rk.fpLists[name] || (LIMIT && Object.keys(rk.fpLists).length >= LIMIT)) continue;
    const rows = [];
    for (let range = 0; ; range += 500) {
      const res = await http.post(FP_SEARCH_URL, { tags: name, range: String(range), n: '500' }, { tries: 2 });
      if (res.status !== 200) throw new Error(`Faded Page 书单接口 HTTP ${res.status}`);
      const j = JSON.parse(res.body.toString('utf8'));
      const part = j.rows || [];
      rows.push(...part.map((b) => ({ pid: String(b.pid), title: b.title, year: b.first_publication || null, lang: b.lang || '' })));
      if (!part.length || rows.length >= (j.nrows || 0)) break;
    }
    rk.fpLists[name] = rows;
    saveState();
    journal(`榜单:Faded Page 书单「${name}」${rows.length} 本`);
  }
  writeRank('fadedpage-lists', { fetchedAt: today(), lists: rk.fpLists });
}

/** Standard Ebooks 书目列表页:每条含仓库代号、书名、作者 */
function parseSePage(html) {
  const out = [];
  for (const m of html.matchAll(/about="\/ebooks\/([a-z0-9.-]+\/[a-z0-9.-]+)"[\s\S]*?(?=typeof="schema:Book"|$)/g)) {
    const name = m[0].match(/<span property="schema:name">([^<]*)<\/span>/);
    const author = m[0].match(/class="author"[\s\S]*?<a [^>]*>(?:\s*<span[^>]*>)?([^<]*)/);
    out.push({
      repo: m[1].replace('/', '_'),
      title: name ? decodeEntities(name[1]).trim() : '',
      by: author ? decodeEntities(author[1]).trim() : ''
    });
  }
  return out;
}

/** Standard Ebooks 全站人气排序 */
async function pullSePopularity(rk) {
  rk.se = rk.se || { page: 1, items: [], done: false };
  const writeSe = () =>
    writeRank('standardebooks-popularity', {
      fetchedAt: today(),
      note: rk.se.done ? '全站人气排序' : '人气排序(尚未取完)',
      order: rk.se.items.map((it, i) => ({ rank: i + 1, ...it }))
    });
  let units = 0;
  while (!rk.se.done) {
    if (LIMIT && units >= LIMIT) break;
    const html = (await paced(SE_POP_URL + '&page=' + rk.se.page)).body.toString('utf8');
    const found = parseSePage(html);
    for (const it of found) if (!rk.se.items.some((x) => x.repo === it.repo)) rk.se.items.push(it);
    // 超出末页时该站会一直返回最后一页,所以以页面自己给出的最大页码为准停止
    const lastPage = Math.max(0, ...[...html.matchAll(/[?&]page=(\d+)/g)].map((m) => Number(m[1])));
    units++;
    if (!found.length || rk.se.page >= lastPage || rk.se.page >= 200) rk.se.done = true;
    else rk.se.page++;
    saveState();
    if (rk.se.page % 10 === 0) writeSe();
  }
  if (rk.se.items.length) writeSe();
  if (rk.se.done && !rk.seLogged) {
    rk.seLogged = true;
    journal(`榜单:Standard Ebooks 人气排序共 ${rk.se.items.length} 种`);
  }
  saveState();
}

/** 目录里已定位到 Gutenberg 的书,逐本取累计下载数 */
async function pullGutenbergDownloads(rk) {
  rk.downloads = rk.downloads || {};
  let units = 0;
  for (const w of catalog.loadWorks()) {
    for (const s of w.sources || []) {
      if (s.source !== 'gutenberg' || rk.downloads[String(s.ref)] != null) continue;
      if (LIMIT && units >= LIMIT) return saveState();
      const id = String(s.ref);
      try {
        const res = await paced(`https://www.gutenberg.org/cache/epub/${id}/pg${id}.rdf`);
        const m = res.status === 200 ? res.body.toString('utf8').match(/<pgterms:downloads[^>]*>(\d+)<\/pgterms:downloads>/) : null;
        rk.downloads[id] = m ? Number(m[1]) : null;
        units++;
      } catch (err) {
        if (err instanceof StopRequested) throw err;
        journal(`榜单:Gutenberg #${id} 的下载数取得失败(${err.message}),下次重试`);
        return saveState();
      }
    }
  }
  writeRank('gutenberg-downloads', { fetchedAt: today(), downloads: rk.downloads });
  saveState();
}

async function stageRankings() {
  const rk = state.rankings || (state.rankings = {});
  const steps = [
    ['gutenbergTop', () => pullGutenbergTop(rk)],
    ['aozora', () => pullAozoraRanking(rk)],
    ['fp', () => pullFadedPage(rk)],
    ['se', () => pullSePopularity(rk)],
    ['downloads', () => pullGutenbergDownloads(rk)]
  ];
  for (const [name, run] of steps) {
    await run();
    saveState();
  }
  if (rk.gutenbergTop && rk.aozora && rk.fpTop && rk.se && rk.se.done && !(LIMIT && Object.keys(rk.fpLists || {}).length < 8)) {
    state.rankingsDone = true;
    journal('榜单:各来源榜单均已取到');
    saveState();
  }
  catalog.build();
}

// ---------- 主流程 ----------

const STAGES = [
  { key: 'rankings', title: '来源榜单', done: () => !!state.rankingsDone, pending: () => (state.rankings ? '部分已完成' : '全部'), run: stageRankings },
  { key: 'aozora', title: '青空文库作品索引', done: () => !!state.aozoraDone, pending: () => (state.aozora && state.aozora.queue ? state.aozora.queue.length + ' 页' : '全部'), run: stageAozora },
  { key: 'fadedpage', title: 'Faded Page 书目', done: () => !!state.fadedpageDone, pending: () => (state.fadedpage ? Math.max(1, Math.ceil(((state.fadedpage.total || 9400) - state.fadedpage.next) / 250)) + ' 页' : '全部'), run: stageFadedPage },
  {
    key: 'verify',
    title: '核验候选作品',
    done: () => catalog.loadWorks().filter(needsVerify).length === 0,
    pending: () => catalog.loadWorks().filter(needsVerify).length + ' 部',
    run: stageVerify
  }
];

async function main() {
  http.setRate(1000);
  if (DRY) {
    for (const s of STAGES) console.log(`${s.key.padEnd(10)} ${s.done() ? '已完成' : '待处理 ' + s.pending()}  ${s.title}`);
    return;
  }
  if (catalog.exists(STOP_FILE)) {
    console.log('存在 STOP 文件,任务不启动。删除该文件后重新运行即可续作。');
    return;
  }
  const todo = STAGES.filter((s) => (!STAGE || s.key === STAGE) && !s.done());
  if (!todo.length) {
    console.log(STAGE ? `阶段 ${STAGE} 已完成。` : '各阶段均已完成。');
    return;
  }
  journal(`启动;待运行:${todo.map((s) => s.key).join(' → ')}${LIMIT ? `(试运行,每阶段最多 ${LIMIT})` : ''}`);
  try {
    for (const s of todo) await s.run();
    catalog.build();
    journal('本次计划内的阶段已全部完成');
  } catch (err) {
    if (err instanceof StopRequested) {
      saveState();
      journal(`已停止:${err.message}。进度已保存,重新运行可续作。`);
      fs.rmSync(STOP_FILE, { force: true });
    } else {
      saveState();
      journal(`异常中止:${err.message}`);
      console.error(err.stack);
      process.exitCode = 1;
    }
  }
}

module.exports = { AOZORA_ROW, parseAozoraRows, parseFpRows, needsVerify, parseGutenbergTop, parseAozoraRanking, parseFpTop, parseFpListNames, parseSePage };

if (require.main === module) {
  main().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
