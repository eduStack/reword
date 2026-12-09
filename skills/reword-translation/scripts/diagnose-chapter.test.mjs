import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { diagnose, englishSentences } from './diagnose-chapter.mjs';

const bytes = v => Buffer.from(JSON.stringify(v));
const source = bytes({ paragraphs: [
  { t: 'Chapter 1', h: true }, { t: 'He waited. She came. They spoke. Nobody answered.', h: false },
  { t: '-----', h: false }, { t: 'Mr. A. paid 2.50 dollars for the bread.', h: false },
  { t: 'The traveler watched the lights on the river in the evening.', h: false }
] });
const sha = createHash('sha256').update(source).digest('hex');
const rows = ['第一章','他等着。她来了。他们交谈。没有人回答。','※ ※ ※','A先生花2.50美元买了面包。','夜晚，旅人望着河面上的灯光。'].map((text,i)=>({id:'p'+String(i).padStart(6,'0'),text}));
const run = (r = rows, base = null, watch = [], hash = sha) => diagnose(source, bytes(r), 'p000000', 'p000004', hash, base, watch);
const baseline = { bytes: bytes(rows), first: 'p000000', last: 'p000004' };
const modify = (i,text) => rows.map((r,j)=>j===i?{...r,text}:r);

test('abbreviations, initials and decimals not counted as sentences',()=>assert.equal(englishSentences('Mr. A. paid 2.50 dollars. He left!'),2));
test('excludes heading and separator',()=>assert.equal(run().metrics.body_paragraphs,3));
test('valid structure and explicit advisory scope',()=>{const r=run();assert.equal(r.structure.ok,true);assert.equal(r.diagnostic_only,true)});
test('gap warns but structure passes',()=>{const r=run(modify(1,'他等着。'));assert.equal(r.structure.ok,true);assert.ok(r.warnings.some(w=>w.kind==='sentence_gap'&&w.id==='p000001'))});
test('Arabic token differences warn including legitimate Chinese number forms',()=>assert.ok(run(modify(3,'A先生花两美元买了面包。')).warnings.some(w=>w.kind==='arabic_number_difference')));
test('same Arabic token no warning',()=>assert.ok(!run().warnings.some(w=>w.kind==='arabic_number_difference')));
test('wrong ID blocks diagnostics',()=>assert.equal(run(rows.slice(1)).metrics,null));
test('changed source hash blocks diagnostics',()=>assert.equal(run(rows,null,[],'0'.repeat(64)).structure.ok,false));
test('baseline provenance and equal metrics',()=>{const r=run(rows,baseline);assert.ok(r.baseline.candidate_sha256);assert.ok(!r.warnings.some(w=>w.kind==='chapter_metric_drift'))});
test('drift is advisory',()=>{const r=run(rows.map((x,i)=>i===0||i===2?x:{...x,text:x.text.replace(/\p{Script=Han}/gu,'$&,')}),baseline);assert.equal(r.structure.ok,true);assert.ok(r.warnings.some(w=>w.kind==='chapter_metric_drift'&&w.metric==='commas_per_100_han'))});
test('invalid baseline rejected',()=>assert.throws(()=>run(rows,{...baseline,last:'p000003'}),/invalid_baseline_structure/));
test('small baseline does not generate chapter drift',()=>assert.equal(run(rows,{bytes:bytes([rows[1]]),first:'p000001',last:'p000001'}).baseline.comparable_size,false));
test('watchlist returns possible consistency and culture hits',()=>{const r=run(rows,null,[{id:'term',source_terms:['traveler'],target_terms:['旅行者']},{id:'culture',target_terms:['面包']}]);assert.deepEqual(r.warnings.filter(w=>w.kind==='watch_candidate').map(w=>w.watch_id).sort(),['culture','term'])});
test('invalid watchlist rejected',()=>assert.throws(()=>run(rows,null,[{id:'x',target_terms:['']}]),/invalid_watch_entry/));
test('all headings yields null ratios not NaN',()=>{const s=bytes({paragraphs:[{t:'Chapter 1',h:true}]});const r=diagnose(s,bytes([rows[0]]),'p000000','p000000',createHash('sha256').update(s).digest('hex'));assert.equal(r.metrics.length_ratio,null)});
test('short translation of long paragraph flags length outlier',()=>assert.ok(run(modify(4,'灯。'),baseline).warnings.some(w=>w.kind==='length_outlier'&&w.id==='p000004')));
