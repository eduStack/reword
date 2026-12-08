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

const HOST_INTERVAL = { 'www.aozora.gr.jp': 8000, 'www.fadedpage.com': 5000, 'www.wikidata.org': 3000 };
const DEFAULT_INTERVAL = 4000;
const BATCH = 15;
const REST = 60000;
const MAX_RUNTIME = 3 * 60 * 60 * 1000;
const HOST_CAP = { 'www.aozora.gr.jp': 700, 'www.fadedpage.com': 100, 'www.wikidata.org': 800 };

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
  return http.get(urlStr, { tries: 2, timeout: 60000 });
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
}

// ---------- 主流程 ----------

const STAGES = [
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

module.exports = { AOZORA_ROW, parseAozoraRows, parseFpRows, needsVerify };

if (require.main === module) {
  main().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
