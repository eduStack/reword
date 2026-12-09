import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { checkChapter } from './check-chapter.mjs';

const bytes = value => Buffer.from(JSON.stringify(value));
const source = bytes({ paragraphs: [
  { t: 'Chapter 1', h: true }, { t: 'He waited.', h: false },
  { t: '-----', h: false }, { t: 'She smiled.', h: false }
] });
const hash = createHash('sha256').update(source).digest('hex');
const rows = [ { id: 'p000001', text: '他等着。' }, { id: 'p000002', text: '※ ※ ※' } ];
const run = (candidate = rows, options = {}) => checkChapter(options.source ?? source,
  options.raw ?? bytes(candidate), options.first ?? 'p000001', options.last ?? 'p000002',
  options.hash ?? hash, options.final ?? false);
const fail = (r, error) => { assert.equal(r.ok, false); assert.ok(r.errors.some(e => e.includes(error)), r.errors.join(',')); };

test('valid frozen slice passes', () => { const r = run(); assert.equal(r.ok, true); assert.equal(r.expected_count, 2); });
test('missing row', () => fail(run(rows.slice(0, 1)), 'count_mismatch'));
test('extra row', () => fail(run([...rows, { id: 'p000003', text: '她笑了。' }]), 'id_mismatch_or_extra'));
test('duplicate ID', () => fail(run([rows[0], rows[0]]), 'id_mismatch'));
test('wrong order', () => fail(run([...rows].reverse()), 'id_mismatch'));
test('empty text', () => fail(run([{ ...rows[0], text: ' ' }, rows[1]]), 'empty_or_invalid_text'));
test('wrong text type', () => fail(run([{ ...rows[0], text: 3 }, rows[1]]), 'empty_or_invalid_text'));
test('unexpected row field', () => fail(run([{ ...rows[0], draft: true }, rows[1]]), 'invalid_row'));
test('wrong separator', () => fail(run([rows[0], { ...rows[1], text: '---' }]), 'invalid_scene_separator'));
test('changed source bytes', () => fail(run(rows, { source: Buffer.concat([source, Buffer.from('\n')]) }), 'source_sha256_mismatch'));
test('invalid range', () => fail(run(rows, { last: 'p000004' }), 'invalid_source_range'));
test('malformed ID', () => fail(run(rows, { first: '1' }), 'invalid_source_range'));
test('invalid candidate JSON', () => fail(run(rows, { raw: Buffer.from('{') }), 'invalid_candidate_json'));
test('wrong candidate shape', () => fail(run({ translations: rows }), 'invalid_candidate_array'));
test('final format passes clean text', () => assert.equal(run(rows, { final: true }).ok, true));
test('final flags markup and whitespace', () => {
  const r = run([{ ...rows[0], text: ' 他等着。[1]\n' }, rows[1]], { final: true });
  fail(r, 'whitespace_or_line_break'); fail(r, 'possible_markup');
});
test('structure check cannot detect semantic error', () => assert.equal(run([{ ...rows[0], text: '他走了。' }, rows[1]]).ok, true));
