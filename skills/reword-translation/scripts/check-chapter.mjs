import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const id = n => `p${String(n).padStart(6, '0')}`;
const parseId = value => typeof value === 'string' && /^p\d{6}$/.test(value) ? Number(value.slice(1)) : NaN;

// Read-only structural check. Never repairs or writes a translation.
export function checkChapter(sourceBytes, candidateBytes, firstId, lastId, expectedSha, final = false) {
  const errors = [];
  const result = { ok: false, phase: final ? 'final' : 'draft', first_id: firstId, last_id: lastId,
    source_sha256: sha256(sourceBytes), candidate_sha256: sha256(candidateBytes),
    expected_count: null, actual_count: null, errors,
    scope: 'structure and selected format checks only; not semantic or publication acceptance' };
  if (!/^[a-f0-9]{64}$/.test(expectedSha) || result.source_sha256 !== expectedSha) {
    errors.push('source_sha256_mismatch');
    return result;
  }
  let source, candidate;
  try { source = JSON.parse(sourceBytes.toString('utf8')); } catch { errors.push('invalid_source_json'); }
  try { candidate = JSON.parse(candidateBytes.toString('utf8')); } catch { errors.push('invalid_candidate_json'); }
  if (errors.length) return result;
  if (!Array.isArray(source?.paragraphs)) errors.push('invalid_source_paragraphs');
  if (!Array.isArray(candidate)) errors.push('invalid_candidate_array');
  if (errors.length) return result;
  const first = parseId(firstId), last = parseId(lastId);
  if (!Number.isInteger(first) || !Number.isInteger(last) || first > last || last >= source.paragraphs.length) {
    errors.push('invalid_source_range');
    return result;
  }
  result.expected_count = last - first + 1;
  result.actual_count = candidate.length;
  if (candidate.length !== result.expected_count) errors.push('count_mismatch');
  for (let i = first; i <= last; i++) {
    const p = source.paragraphs[i];
    if (!p || typeof p.t !== 'string' || !p.t.trim() || typeof p.h !== 'boolean') errors.push(`${id(i)}:invalid_source_paragraph`);
  }
  for (let i = 0; i < candidate.length; i++) {
    const row = candidate[i], expected = id(first + i);
    if (!row || typeof row !== 'object' || Array.isArray(row) || Object.keys(row).sort().join(',') !== 'id,text') {
      errors.push(`${expected}:invalid_row`);
      continue;
    }
    if (row.id !== expected || i >= result.expected_count) errors.push(`${expected}:id_mismatch_or_extra`);
    if (typeof row.text !== 'string' || !row.text.trim()) {
      errors.push(`${expected}:empty_or_invalid_text`);
      continue;
    }
    const p = source.paragraphs[first + i];
    if (typeof p?.t === 'string' && /^-{3,}$/.test(p.t.trim()) && row.text !== '※ ※ ※') errors.push(`${expected}:invalid_scene_separator`);
    if (final) {
      if (row.text !== row.text.trim() || /[\r\n]/.test(row.text)) errors.push(`${expected}:whitespace_or_line_break`);
      if (/\[\d+\]|\*\*|^\s*#{1,6}\s|^\s*\||```/.test(row.text)) errors.push(`${expected}:possible_markup`);
    }
  }
  result.ok = errors.length === 0;
  return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [source, candidate, first, last, hash, mode, ...extra] = process.argv.slice(2);
  if (!source || !candidate || !first || !last || !hash || (mode !== undefined && mode !== '--final') || extra.length) {
    console.error('Usage: node check-chapter.mjs SOURCE_JSON CANDIDATE_JSON FIRST_ID LAST_ID SOURCE_SHA256 [--final]');
    process.exitCode = 2;
  } else {
    try {
      const result = checkChapter(readFileSync(source), readFileSync(candidate), first, last, hash, mode === '--final');
      console.log(JSON.stringify(result, null, 2));
      process.exitCode = result.ok ? 0 : 1;
    } catch {
      console.error('Input read or check failed; no files modified.');
      process.exitCode = 2;
    }
  }
}
