/**
 * catalog.js — 本地目录索引:来源目录快照 + 候选作品注册表 + 版权预判
 *
 * 命令行用法:
 *   node scripts/catalog.js fetch           下载来源目录快照(Gutenberg 官方目录、Standard Ebooks 仓库清单)
 *   node scripts/catalog.js build           校验 catalog/works.json,生成 catalog/index.json 与 catalog/INDEX.md
 *   node scripts/catalog.js check <workKey> 显示一部作品的版权判定
 *   node scripts/catalog.js find <关键词>    在来源目录快照中按书名/作者检索
 *
 * 目录:
 *   catalog/works.json   候选作品注册表(入库;人工增补,后台任务只做核验与补全)
 *   catalog/INDEX.md     生成的人读索引;catalog/index.json 为机器可读版
 *   data/catalogs/       来源目录快照(不入库,可由 fetch 与 catalog-job 重建)
 *
 * 网络说明:直连强制 IPv4;设置了 HTTPS_PROXY 等环境变量时走 HTTP 代理。
 * 本模块也被 scripts/catalog-job.js(后台建目录任务)调用。
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const http = require('./lib/http');
const copyright = require('./lib/copyright');

const ROOT = path.join(__dirname, '..');
const DIR = path.join(ROOT, 'catalog');
const SNAP = path.join(ROOT, 'data', 'catalogs');

const PG_CATALOG_URL = 'https://www.gutenberg.org/cache/epub/feeds/pg_catalog.csv';
const SE_REPOS_API = 'https://api.github.com/orgs/standardebooks/repos';

const SOURCES = {
  gutenberg: 'PG',
  standardebooks: 'SE',
  aozora: '青空',
  wikisource: 'WS',
  fadedpage: 'FP',
  dta: 'DTA',
  textgrid: 'TextGrid',
  liberliber: 'LL',
  runeberg: 'Runeberg',
  gallica: 'Gallica'
};

const LANG_NAMES = {
  en: '英语', ja: '日语', it: '意大利语', de: '德语', nb: '挪威语', no: '挪威语', sv: '瑞典语', da: '丹麦语',
  pl: '波兰语', ru: '俄语', es: '西班牙语', pt: '葡萄牙语', fr: '法语', la: '拉丁语', fi: '芬兰语',
  is: '冰岛语', hu: '匈牙利语', cs: '捷克语', nl: '荷兰语', el: '希腊语', ga: '爱尔兰语'
};

const STATUS_NAMES = {
  candidate: '候选', verified: '已核验', downloaded: '已下载', translating: '翻译中', translated: '已翻译', published: '已上线'
};

// ---------- 小工具 ----------

const exists = (p) => fs.existsSync(p);
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

/** 先写临时文件再改名,避免中断造成半截文件 */
function writeAtomic(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, data);
  fs.renameSync(tmp, file);
}
const writeJson = (file, data, indent = 1) => writeAtomic(file, JSON.stringify(data, null, indent) + '\n');

// ---------- 来源目录快照 ----------

async function fetchSnapshots() {
  const stamp = new Date().toISOString().slice(0, 10);

  console.log('下载 Project Gutenberg 官方目录…');
  const pg = await http.get(PG_CATALOG_URL, { timeout: 180000, tries: 2 });
  if (pg.status !== 200) throw new Error(`Gutenberg 目录 HTTP ${pg.status}`);
  writeAtomic(path.join(SNAP, 'gutenberg', 'pg_catalog.csv'), pg.body);
  console.log(`  pg_catalog.csv  ${(pg.body.length / 1024 / 1024).toFixed(1)} MB`);

  console.log('下载 Standard Ebooks 仓库清单…');
  const repos = [];
  for (let page = 1; page <= 30; page++) {
    const res = await http.get(`${SE_REPOS_API}?per_page=100&page=${page}&type=public`, {
      headers: { Accept: 'application/vnd.github+json' },
      tries: 3
    });
    if (res.status !== 200) throw new Error(`GitHub API HTTP ${res.status}`);
    const arr = JSON.parse(res.body.toString('utf8'));
    if (!Array.isArray(arr)) throw new Error('GitHub API 返回异常: ' + (arr.message || ''));
    repos.push(...arr.map((r) => r.name));
    if (arr.length < 100) break;
  }
  const books = repos.filter((n) => n.includes('_')).sort();
  writeJson(path.join(SNAP, 'standardebooks', 'repos.json'), { fetchedAt: stamp, total: repos.length, books });
  console.log(`  仓库 ${repos.length} 个,其中书目 ${books.length} 种`);
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (c !== '\r') field += c;
  }
  if (field !== '' || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

/** 解析 Gutenberg 官方目录。Authors 字段形如 "Jefferson, Thomas, 1743-1826",自带生卒年 */
function loadPg() {
  const file = path.join(SNAP, 'gutenberg', 'pg_catalog.csv');
  if (!exists(file)) return null;
  const [head, ...rows] = parseCsv(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
  const idx = Object.fromEntries(head.map((h, i) => [h.trim(), i]));
  const pick = (r, name) => {
    const i = idx[name];
    return i === undefined || r[i] == null ? '' : r[i];
  };
  return rows
    .filter((r) => r.length === head.length && /^\d+$/.test(String(r[0])) && pick(r, 'Type') === 'Text')
    .map((r) => ({
      id: String(r[0]),
      title: pick(r, 'Title'),
      lang: pick(r, 'Language'),
      authors: pick(r, 'Authors')
    }));
}

/** 从 "姓, 名, 1843-1926" 中取最晚的去世年(多人作品取最晚者,从严) */
function latestDeathYear(authors) {
  const years = [...String(authors).matchAll(/(\d{3,4})-(\d{3,4})/g)]
    .map((m) => Number(m[2]))
    .filter((y) => y > 1500 && y < 2200);
  return years.length ? Math.max(...years) : null;
}

function loadSe() {
  const file = path.join(SNAP, 'standardebooks', 'repos.json');
  return exists(file) ? readJson(file) : null;
}

/** 青空文库全部作品索引(由后台任务生成):[{card, title, orthography, author, baseAuthor, translator}] */
function loadAozora() {
  const file = path.join(SNAP, 'aozora', 'works.json');
  return exists(file) ? readJson(file) : null;
}

/** Faded Page 全部书目(由后台任务生成):[{pid, title, author, year}] */
function loadFadedPage() {
  const file = path.join(SNAP, 'fadedpage', 'works.json');
  return exists(file) ? readJson(file) : null;
}

// ---------- 检索 ----------

const FIND_TARGETS = [
  {
    key: 'pg',
    label: 'Project Gutenberg',
    load: loadPg,
    search: (d, q) => d.filter((b) => b.title.toLowerCase().includes(q) || b.authors.toLowerCase().includes(q)),
    line: (b) => `PG:${b.id}  ${b.title} — ${b.authors} [${b.lang}]`
  },
  {
    key: 'se',
    label: 'Standard Ebooks',
    load: () => loadSe() && loadSe().books.map((name) => ({ name })),
    search: (d, q) => d.filter((b) => b.name.toLowerCase().includes(q)),
    line: (b) => `SE:${b.name}`
  },
  {
    key: 'aozora',
    label: '青空文库',
    load: loadAozora,
    search: (d, q) => d.filter((b) => b.title.toLowerCase().includes(q) || b.author.includes(q)),
    line: (b) => `青空:${b.card}  ${b.title} — ${b.author}${b.translator ? '(译:' + b.translator + ')' : ''}`
  },
  {
    key: 'fp',
    label: 'Faded Page',
    load: loadFadedPage,
    search: (d, q) => d.filter((b) => b.title.toLowerCase().includes(q) || b.author.toLowerCase().includes(q)),
    line: (b) => `FP:${b.pid}  ${b.title} — ${b.author}(${b.year || '?'})`
  }
];

function cmdFind(query) {
  const q = query.toLowerCase();
  for (const t of FIND_TARGETS) {
    const data = t.load();
    if (!data) {
      console.log(`${t.label}:快照不存在`);
      continue;
    }
    const hits = t.search(data, q).slice(0, 15);
    console.log(`${t.label}(共 ${data.length} 条,显示 ${hits.length} 条):`);
    for (const b of hits) console.log('  ' + t.line(b));
  }
}

// ---------- 注册表 ----------

function loadWorks() {
  const file = path.join(DIR, 'works.json');
  if (!exists(file)) throw new Error('找不到 catalog/works.json');
  return readJson(file);
}

function saveWorks(works) {
  writeJson(path.join(DIR, 'works.json'), works, 1);
}

function validate(works) {
  const errors = [];
  const seen = new Set();
  for (const w of works) {
    const tag = w.workKey || '(无 workKey)';
    if (!w.workKey || !/^[a-z0-9-]+$/.test(w.workKey)) errors.push(`${tag}: workKey 只能是小写字母、数字与连字符`);
    if (seen.has(w.workKey)) errors.push(`${tag}: workKey 重复`);
    seen.add(w.workKey);
    if (!w.titleNative) errors.push(`${tag}: 缺少原文书名`);
    if (!w.author || !w.author.name) errors.push(`${tag}: 缺少作者`);
    if (!Number.isInteger(w.author && w.author.deathYear)) errors.push(`${tag}: 缺少作者卒年(版权判定必需)`);
    if (!Number.isInteger(w.pubYear)) errors.push(`${tag}: 缺少出版年(版权判定必需)`);
    if (!LANG_NAMES[w.lang]) errors.push(`${tag}: 未知语种 ${w.lang}`);
    for (const s of w.sources || []) if (!SOURCES[s.source]) errors.push(`${tag}: 未知来源 ${s.source}`);
    if (!w.status || !STATUS_NAMES[w.status]) errors.push(`${tag}: 未知状态 ${w.status}`);
  }
  return errors;
}

function evaluateAll(works) {
  return works.map((w) => ({
    ...w,
    copyright: copyright.evaluate({ deathYear: w.author && w.author.deathYear, pubYear: w.pubYear })
  }));
}

const cell = (s) => String(s == null ? '' : s).replace(/\|/g, '\\|').replace(/\n/g, ' ');

function sourceLabel(s) {
  if (s.source === 'wikisource') return `WS(${s.lang || 'en'})${s.ref ? ':' + s.ref : ''}`;
  return `${SOURCES[s.source]}${s.ref ? ':' + s.ref : ''}`;
}

function rightLabel(c) {
  if (c.status === 'pd') return '可入库';
  if (c.status === 'unknown') return '信息不全';
  const blocked = [];
  if (c.us.status === 'protected') blocked.push('美国线');
  if (c.cn.status === 'protected') blocked.push('中国线');
  return `受限(${blocked.join('、')})`;
}

function renderMarkdown(list) {
  const now = new Date().toISOString().slice(0, 10);
  const year = new Date().getFullYear();
  const ok = list.filter((w) => w.copyright.status === 'pd').length;
  const blocked = list.filter((w) => w.copyright.status === 'protected');
  const snaps = [
    ['Project Gutenberg', loadPg() && loadPg().length + ' 条'],
    ['Standard Ebooks', loadSe() && loadSe().books.length + ' 种'],
    ['青空文库', loadAozora() && loadAozora().length + ' 部'],
    ['Faded Page', loadFadedPage() && loadFadedPage().length + ' 本']
  ]
    .map(([n, c]) => `${n} ${c || '未取'}`)
    .join(';');

  const out = [];
  out.push('# reword 目录索引');
  out.push('');
  out.push(`> 生成于 ${now},由 \`node scripts/catalog.js build\` 从 \`catalog/works.json\` 生成,请勿手改。`);
  out.push('');
  out.push('## 口径');
  out.push('');
  out.push('- 本站收录**公有领域**作品的原文,逐步翻译为中文;原文语种不限于英语。');
  out.push(`- 版权取**美国 ∩ 中国**从严:${year} 年起可用 = 出版年 ≤ ${year - 96} 且作者 ≤ ${year - 51} 年去世。`);
  out.push('- 表中版权与"可入库年份"是按卒年、出版年的机械计算;数字化版本的许可与平台规约另行核验。');
  out.push('- "核验"一栏:Wikidata 表示卒年与出版年已交叉核对;**待核验**表示仍是人工估值。');
  out.push('- "优先"是选题优先级(3 最高);被美国线或中国线挡住的作品标为 0。"中译缺口"是初步印象,未经检索核实。');
  out.push('');
  out.push('## 概况');
  out.push('');
  out.push(`- 收录 ${list.length} 部:现在可入库 ${ok} 部;受限 ${blocked.length} 部。`);
  const byStatus = {};
  for (const w of list) byStatus[w.status] = (byStatus[w.status] || 0) + 1;
  out.push('- 状态:' + Object.keys(STATUS_NAMES).filter((k) => byStatus[k]).map((k) => `${STATUS_NAMES[k]} ${byStatus[k]}`).join(' · '));
  const verified = list.filter((w) => w.evidence && w.evidence.wikidata).length;
  out.push(`- 已交叉核对 ${verified} 部,待核验 ${list.length - verified} 部。`);
  if (blocked.length) {
    const next = blocked
      .slice()
      .sort((a, b) => a.copyright.availableYear - b.copyright.availableYear)
      .slice(0, 6)
      .map((w) => `${w.titleNative}(${w.copyright.availableYear})`)
      .join('、');
    out.push(`- 受限作品中最早可入库的:${next}。`);
  }
  out.push(`- 来源目录快照(data/catalogs,不入库):${snaps}。`);
  out.push('');

  const langs = [...new Set(list.map((w) => w.lang))].sort((a, b) => a.localeCompare(b));
  for (const lang of langs) {
    out.push(`## ${LANG_NAMES[lang]}(${lang})`);
    out.push('');
    out.push('| 优先 | 作品 | 作者(卒年) | 出版 | 版权 | 可入库 | 来源 | 核验 | 状态 | 中译缺口 |');
    out.push('|:-:|---|---|---|---|---|---|---|---|---|');
    const issues = [];
    const rows = list
      .filter((x) => x.lang === lang)
      .sort((a, b) => (b.tier || 0) - (a.tier || 0) || String(a.titleNative).localeCompare(String(b.titleNative), 'zh'));
    for (const w of rows) {
      const title = w.titleZh ? `${w.titleZh}<br>${cell(w.titleNative)}` : cell(w.titleNative);
      const avail = w.copyright.status === 'pd' ? '现在' : w.copyright.availableYear || '—';
      const src = (w.sources || []).map(sourceLabel).join('<br>') || '待定位';
      const verifiedTag = w.evidence && w.evidence.wikidata ? 'Wikidata' : '待核验';
      out.push(
        `| ${w.tier == null ? '' : w.tier} | ${title} | ${cell(w.author.name)}(${w.author.deathYear}) | ${w.pubYear} | ${rightLabel(w.copyright)} | ${avail} | ${src} | ${verifiedTag} | ${STATUS_NAMES[w.status]} | ${cell(w.gap || '')} |`
      );
      if (w.issues && w.issues.length) issues.push(`- ${w.titleNative}:${w.issues.join(';')}`);
    }
    out.push('');
    if (issues.length) out.push('待处理:', '', ...issues, '');
  }
  return out.join('\n');
}

function build() {
  const works = loadWorks();
  const errors = validate(works);
  if (errors.length) {
    console.error('works.json 校验未通过:');
    for (const e of errors) console.error('  - ' + e);
    process.exitCode = 1;
    return false;
  }
  const list = evaluateAll(works);
  writeJson(path.join(DIR, 'index.json'), list);
  writeAtomic(path.join(DIR, 'INDEX.md'), renderMarkdown(list));
  const ok = list.filter((w) => w.copyright.status === 'pd').length;
  console.log(`目录索引已生成:${list.length} 部,现在可入库 ${ok} 部,受限 ${list.length - ok} 部`);
  return true;
}

function cmdCheck(key) {
  const w = loadWorks().find((x) => x.workKey === key);
  if (!w) {
    console.error(`找不到 workKey 为 "${key}" 的作品`);
    process.exitCode = 1;
    return;
  }
  const c = copyright.evaluate({ deathYear: w.author && w.author.deathYear, pubYear: w.pubYear });
  console.log(`${w.titleNative} — ${w.author && w.author.name}(卒年 ${w.author && w.author.deathYear});出版年 ${w.pubYear}`);
  console.log(`  结论:${c.status === 'pd' ? '可入库' : c.status === 'protected' ? '受限' : '信息不全'}`);
  for (const k of ['us', 'cn', 'eu', 'jp', 'ca']) {
    console.log(`  ${k.padEnd(3)} ${c[k].status.padEnd(9)} ${c[k].basis}${c[k].pdYear ? ';公版起始年 ' + c[k].pdYear : ''}`);
  }
  if (c.availableYear) console.log(`  美国与中国均为公版的起始年份:${c.availableYear}`);
  if (w.evidence) console.log('  依据:' + JSON.stringify(w.evidence));
}

async function main() {
  const [cmd, arg] = process.argv.slice(2);
  switch (cmd) {
    case 'fetch':
      await fetchSnapshots();
      break;
    case 'build':
      build();
      break;
    case 'check':
      cmdCheck(arg || '');
      break;
    case 'find':
      if (!arg) {
        console.error('用法: node scripts/catalog.js find <关键词>');
        process.exitCode = 1;
      } else cmdFind(arg);
      break;
    default:
      console.log('用法: node scripts/catalog.js fetch | build | check <workKey> | find <关键词>');
      if (cmd) process.exitCode = 1;
  }
}

module.exports = {
  ROOT, DIR, SNAP, SOURCES, LANG_NAMES, STATUS_NAMES,
  exists, readJson, writeAtomic, writeJson,
  loadPg, loadSe, loadAozora, loadFadedPage, latestDeathYear,
  loadWorks, saveWorks, validate, evaluateAll, build
};

if (require.main === module) {
  main().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
