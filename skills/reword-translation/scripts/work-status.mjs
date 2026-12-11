import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { checkChapter } from './check-chapter.mjs';

export const sha = bytes => createHash('sha256').update(bytes).digest('hex');
export const json = bytes => JSON.parse(bytes.toString('utf8'));
class ContractError extends Error {}
export const need = (condition, code) => { if (!condition) throw new ContractError(code); };
export const errorCode = e => e instanceof ContractError ? e.message : 'invalid_input_or_io_error';
export const nonempty = s => typeof s === 'string' && !!s.trim();
export const idNumber = s => typeof s === 'string' && /^p\d{6}$/.test(s) ? Number(s.slice(1)) : NaN;
export const paragraphId = n => `p${String(n).padStart(6, '0')}`;
export const isCli = url => !!process.argv[1] && url === pathToFileURL(process.argv[1]).href;
export const workspace = path => {
  const root = realpathSync(path);
  need(statSync(root).isDirectory(), 'invalid_workspace');
  for (let p = root; ; p = dirname(p)) {
    need(!existsSync(join(p, '.git')), 'workspace_inside_git_checkout');
    if (dirname(p) === p) break;
  }
  return root;
};
export function privateFile(root, name) {
  need(nonempty(name) && !isAbsolute(name) && !name.split(/[\\/]/).includes('..'), 'invalid_relative_path');
  const path = realpathSync(resolve(root, name)), rel = relative(root, path);
  need(rel && !isAbsolute(rel) && rel !== '..' && !rel.startsWith(`..${sep}`) && statSync(path).isFile(), 'file_outside_workspace');
  return readFileSync(path);
}
export function verifiedFile(root, ref) {
  need(ref && /^[a-f0-9]{64}$/.test(ref.sha256), 'missing_file_hash');
  const bytes = privateFile(root, ref.path);
  need(sha(bytes) === ref.sha256, 'file_hash_mismatch');
  return bytes;
}
export function writeOutput(root, name, files) {
  need(typeof name === 'string' && /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(name), 'invalid_output_name');
  const dir = join(root, name);
  mkdirSync(dir, { mode: 0o700 }); // exclusive; never overwrite a previous run
  for (const [path, bytes] of Object.entries(files)) {
    const target = join(dir, path);
    mkdirSync(dirname(target), { recursive: true, mode: 0o700 });
    writeFileSync(target, bytes, { flag: 'wx', mode: 0o600 });
  }
  writeFileSync(join(dir, 'COMPLETE'), 'complete\n', { flag: 'wx', mode: 0o600 });
}
export const encoded = value => JSON.stringify(value, null, 2) + '\n';
const versionKeys = ['guide_commit', 'skill_commit', 'kb_version', 'prompt_version', 'model_id'];
const states = ['pending', 'translated', 'reviewed', 'revised', 'unchanged', 'accepted', 'blocked'];
const actions = { pending: 'inspect_checkpoint_or_translate', translated: 'independent_review', reviewed: 'editorial_decision', revised: 'regression_and_acceptance', unchanged: 'chapter_acceptance', accepted: 'none', blocked: 'resolve_blocker' };
function reviewCoverage(root, report, sourceHash, draftHash, first, last, chapter) {
  need(report.source_sha256 === sourceHash && report.draft_sha256 === draftHash, 'review_version_mismatch');
  need(report.independence?.separate_from_translator === true, 'independence_not_declared');
  const expected = new Set(Array.from({ length: last - first + 1 }, (_, i) => paragraphId(first + i)));
  const complete = ids => Array.isArray(ids) && ids.length === expected.size && new Set(ids).size === expected.size && ids.every(id => expected.has(id));
  const noGaps = coverage => Array.isArray(coverage?.unreviewed_ids) && !coverage.unreviewed_ids.length;
  for (const key of ['chinese_ids', 'bilingual_ids']) need(complete(report.coverage?.[key]), 'review_coverage_incomplete');
  need(noGaps(report.coverage), 'review_has_gaps');
  const mode = chapter.review_mode ?? 'dual';
  need(['dual', 'combined'].includes(mode), 'invalid_review_mode');
  if (mode === 'combined') {
    need(nonempty(chapter.review_authorization), 'combined_review_not_authorized');
    need(report.review_mode === undefined || report.review_mode === 'combined', 'review_mode_mismatch');
    return;
  }
  need(report.review_mode === 'dual', 'review_mode_mismatch');
  need(report.independence.separate_review_contexts === true && report.independence.other_review_hidden_until_frozen === true && report.independence.source_hidden_in_chinese_pass === true, 'dual_independence_not_declared');
  for (const role of ['chinese', 'bilingual']) {
    const evidence = json(verifiedFile(root, report.reports?.[role]));
    need(evidence.review_role === role, 'review_role_mismatch');
    need(evidence.source_sha256 === sourceHash && evidence.draft_sha256 === draftHash, 'review_role_version_mismatch');
    need(evidence.independence?.separate_from_translator === true && evidence.independence.other_review_hidden_until_frozen === true && (role !== 'chinese' || evidence.independence.source_hidden_in_chinese_pass === true), 'review_role_independence_not_declared');
    need(complete(evidence.coverage?.reviewed_ids) && noGaps(evidence.coverage), 'review_role_coverage_incomplete');
  }
}
export function inspectWork(root, source, manifest) {
  const sourceHash = sha(source), parsed = json(source);
  need(Array.isArray(parsed.paragraphs), 'invalid_source');
  need(nonempty(manifest.work_id) && manifest.source_sha256 === sourceHash, 'source_or_work_mismatch');
  const versions = manifest.versions;
  need(versions && versionKeys.slice(0, 4).every(k => nonempty(versions[k])) && (versions.model_id === null || nonempty(versions.model_id)), 'missing_versions');
  need(Array.isArray(manifest.inputs), 'missing_input_refs');
  for (const role of ['guide', 'skill', 'kb', 'prompt']) need(manifest.inputs.some(x => x.role === role), 'missing_input_role');
  for (const ref of manifest.inputs) verifiedFile(root, ref);
  need(Array.isArray(manifest.chapters) && manifest.chapters.length, 'missing_chapters');
  let previous = -1;
  const chapterIds = new Set();
  const chapters = manifest.chapters.map(ch => {
    const first = idNumber(ch.first_id), last = idNumber(ch.last_id), state = ch.status;
    need(nonempty(ch.id) && !chapterIds.has(ch.id) && Number.isInteger(first) && Number.isInteger(last) && first > previous && last >= first && last < parsed.paragraphs.length && states.includes(state), 'invalid_chapter_manifest');
    previous = last; chapterIds.add(ch.id);
    const result = { id: ch.id, declared_status: state, evidence_ok: false, next_action: actions[state], error: null };
    try {
      if (state !== 'pending' || ch.record) {
        need(ch.versions && versionKeys.every(k => ch.versions[k] === versions[k]), 'checkpoint_versions_changed');
        verifiedFile(root, ch.record);
      }
      if (!['pending', 'blocked'].includes(state)) {
        const draft = verifiedFile(root, ch.draft);
        need(checkChapter(source, draft, ch.first_id, ch.last_id, sourceHash).ok, 'draft_structure_failed');
        if (state !== 'translated') reviewCoverage(root, json(verifiedFile(root, ch.review)), sourceHash, sha(draft), first, last, ch);
        if (['revised', 'unchanged', 'accepted'].includes(state)) {
          const current = verifiedFile(root, ch.current);
          need(checkChapter(source, current, ch.first_id, ch.last_id, sourceHash, state === 'accepted').ok, 'current_structure_failed');
          if (state === 'unchanged') need(sha(current) === sha(draft), 'unchanged_draft_mismatch');
        }
      }
      result.evidence_ok = true;
    } catch (e) { result.error = errorCode(e); result.next_action = 'verify_or_repair_checkpoint'; }
    return result;
  });
  return { ok: chapters.every(c => c.evidence_ok), work_id: manifest.work_id, source_sha256: sourceHash, chapters, next: chapters.find(c => !c.evidence_ok || c.declared_status !== 'accepted') ?? null, scope: 'Declared checkpoints and referenced evidence only; no semantic, approval or publication verdict. Inspect the chapter record before resuming.' };
}
if (isCli(import.meta.url)) {
  try {
    need(process.argv.length === 4, 'usage');
    const root = workspace(process.argv[2]);
    const result = inspectWork(root, readFileSync(process.argv[3]), json(privateFile(root, 'manifest.json')));
    console.log(encoded(result)); process.exitCode = result.ok ? 0 : 1;
  } catch (e) { console.error(`work-status: ${errorCode(e)}; usage: node work-status.mjs WORKSPACE SOURCE_JSON`); process.exitCode = 2; }
}
