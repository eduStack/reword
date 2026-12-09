import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { checkChapter } from './check-chapter.mjs';

// English-to-Simplified-Chinese heuristics, not a quality score or acceptance gate.
const chars = s => Array.from(s.replace(/\s/gu, '')).length;
const count = (s, re) => (s.match(re) || []).length;
const ratio = (a, b) => b ? a / b : null;
const median = values => {
  if (!values.length) return null;
  const a = [...values].sort((x, y) => x - y), i = Math.floor(a.length / 2);
  return a.length % 2 ? a[i] : (a[i - 1] + a[i]) / 2;
};
export function englishSentences(s) {
  return count(s.replace(/\d+(?:[.,]\d+)+/gu, '0')
    .replace(/\b(?:Mr|Mrs|Ms|Dr|St|Sr|Jr|Prof)\./giu, 'abbr')
    .replace(/\b[A-Z]\.(?=\s|[A-Z]|$)/gu, 'initial'), /[.!?]+/gu);
}
const chineseSentences = s => count(s, /[。！？!?]+/gu);
const numericTokens = s => (s.normalize('NFKC').match(/\d+(?:[.,]\d+)*/gu) || []).map(v => v.replace(/,(?=\d{3}(?:\D|$))/gu, ''));
function difference(a, b) {
  const remaining = [...b], missing = [];
  for (const v of a) {
    const i = remaining.indexOf(v);
    if (i < 0) missing.push(v); else remaining.splice(i, 1);
  }
  return missing;
}
function rowsFor(sourceBytes, candidateBytes, firstId) {
  const source = JSON.parse(sourceBytes.toString('utf8')).paragraphs;
  const offset = Number(firstId.slice(1));
  return JSON.parse(candidateBytes.toString('utf8')).flatMap((r, i) => {
    const p = source[offset + i];
    if (p.h || /^-{3,}$/.test(p.t.trim())) return [];
    return [{ id: r.id, source: p.t, target: r.text, source_chars: chars(p.t), target_chars: chars(r.text),
      han: count(r.text, /\p{Script=Han}/gu), commas: count(r.text, /[，,]/gu),
      source_sentences: englishSentences(p.t), target_sentences: chineseSentences(r.text) }];
  });
}
function metrics(rows) {
  const sum = k => rows.reduce((a, r) => a + r[k], 0);
  const sourceChars = sum('source_chars'), han = sum('han');
  return { body_paragraphs: rows.length, source_chars: sourceChars, target_chars: sum('target_chars'), han_chars: han,
    length_ratio: ratio(sum('target_chars'), sourceChars), sentence_ratio: ratio(sum('target_sentences'), sum('source_sentences')),
    commas_per_100_han: ratio(100 * sum('commas'), han),
    median_long_paragraph_ratio: median(rows.filter(r => r.source_chars >= 40).map(r => r.target_chars / r.source_chars)) };
}
function comparable(m) { return m.body_paragraphs >= 3 && m.source_chars >= 100 && m.han_chars >= 30; }
function validateWatch(watch) {
  if (!Array.isArray(watch)) throw Error('watch_must_be_array');
  const ids = new Set();
  for (const w of watch) {
    if (!w || typeof w.id !== 'string' || !w.id.trim() || ids.has(w.id) ||
        !Array.isArray(w.target_terms) || !w.target_terms.length || w.target_terms.some(t => typeof t !== 'string' || !t.trim()) ||
        (w.source_terms !== undefined && (!Array.isArray(w.source_terms) || !w.source_terms.length || w.source_terms.some(t => typeof t !== 'string' || !t.trim())))) throw Error('invalid_watch_entry');
    ids.add(w.id);
  }
}
export function diagnose(source, candidate, first, last, sha, baseline = null, watch = []) {
  const structure = checkChapter(source, candidate, first, last, sha);
  const report = { structure, diagnostic_only: true, language_pair: 'en-zh-Hans', metrics: null, baseline: null, warnings: [], notes: [] };
  if (!structure.ok) return report;
  validateWatch(watch);
  const rows = rowsFor(source, candidate, first), current = metrics(rows);
  report.metrics = current;
  report.notes.push('Heuristic punctuation counts, Arabic digits and literal matches only; no semantic, voice or cultural verdict. Valid sentence restructuring and Chinese number forms can trigger warnings. Headings and scene separators excluded; inspect other special forms separately.');
  let lengthRef = current.median_long_paragraph_ratio;
  if (baseline) {
    const check = checkChapter(source, baseline.bytes, baseline.first, baseline.last, sha);
    if (!check.ok) throw Error('invalid_baseline_structure');
    const m = metrics(rowsFor(source, baseline.bytes, baseline.first));
    report.baseline = { candidate_sha256: check.candidate_sha256, first_id: baseline.first, last_id: baseline.last, metrics: m, comparable_size: comparable(m) && comparable(current) };
    if (report.baseline.comparable_size) {
      if (m.median_long_paragraph_ratio !== null) lengthRef = m.median_long_paragraph_ratio;
      for (const key of ['length_ratio', 'sentence_ratio', 'commas_per_100_han']) {
        const a = current[key], b = m[key];
        if (a !== null && b !== null && ((b === 0 && a > 0) || (b > 0 && (a / b < 2 / 3 || a / b > 1.5)))) report.warnings.push({ kind: 'chapter_metric_drift', metric: key, current: a, reference: b });
      }
    } else report.notes.push('Baseline or current sample too small for chapter drift warnings; no comparability claim.');
  } else report.notes.push('No accepted baseline supplied; length outliers use current-chapter median, not an independent style reference.');
  for (const r of rows) {
    const flag = (kind, fields = {}) => report.warnings.push({ id: r.id, kind, ...fields });
    if (r.source_sentences - r.target_sentences >= 2) flag('sentence_gap', { source_count: r.source_sentences, target_count: r.target_sentences });
    const lr = r.target_chars / r.source_chars;
    if (r.source_chars >= 40 && lengthRef > 0 && (lr < 0.5 * lengthRef || lr > 2 * lengthRef)) flag('length_outlier', { ratio: lr, reference: lengthRef });
    const sn = numericTokens(r.source), tn = numericTokens(r.target);
    if (difference(sn, tn).length || difference(tn, sn).length) flag('arabic_number_difference', { source_tokens: sn, target_tokens: tn });
    for (const w of watch) {
      const hit = w.target_terms.some(t => r.target.includes(t));
      if (w.source_terms === undefined ? hit : w.source_terms.some(t => r.source.toLowerCase().includes(t.toLowerCase())) && !hit) flag('watch_candidate', { watch_id: w.id });
    }
  }
  return report;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [source, candidate, first, last, sha, ...options] = process.argv.slice(2);
  try {
    if (!source || !candidate || !first || !last || !sha) throw Error('missing_arguments');
    let baseline = null, watch = null;
    while (options.length) {
      const key = options.shift();
      if (key === '--baseline' && !baseline && options.length >= 3) {
        const [file, start, end] = options.splice(0, 3);
        baseline = { bytes: readFileSync(file), first: start, last: end };
      } else if (key === '--watch' && watch === null && options.length) {
        watch = JSON.parse(readFileSync(options.shift(), 'utf8'));
        validateWatch(watch);
      } else throw Error('invalid_arguments');
    }
    const report = diagnose(readFileSync(source), readFileSync(candidate), first, last, sha, baseline, watch ?? []);
    console.log(JSON.stringify(report, null, 2));
    process.exitCode = report.structure.ok ? 0 : 1;
  } catch {
    console.error('Usage: node diagnose-chapter.mjs SOURCE_JSON CANDIDATE_JSON FIRST_ID LAST_ID SOURCE_SHA256 [--baseline FILE FIRST_ID LAST_ID] [--watch FILE]; input or diagnostic failed; no files modified.');
    process.exitCode = 2;
  }
}
