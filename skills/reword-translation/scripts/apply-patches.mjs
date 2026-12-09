import { readFileSync } from 'node:fs';
import { checkChapter } from './check-chapter.mjs';
import { sha, json, need, errorCode, nonempty, isCli, workspace, privateFile, writeOutput, encoded } from './work-status.mjs';

export function applyPatches(source, draft, first, last, expected, plan) {
  need(checkChapter(source, draft, first, last, expected).ok, 'draft_structure_failed');
  need(plan?.source_sha256 === sha(source) && plan.draft_sha256 === sha(draft), 'patch_version_mismatch');
  need(Array.isArray(plan.patches) && plan.patches.length, 'no_patches');
  const rows = json(draft), byId = new Map(rows.map(r => [r.id, r])), groups = new Map();
  for (const p of plan.patches) {
    need(nonempty(p.finding_id) && ['accept', 'edit'].includes(p.decision) && byId.has(p.paragraph_id) && nonempty(p.old_anchor) && typeof p.replacement === 'string' && p.old_anchor !== p.replacement, 'invalid_patch');
    const original = byId.get(p.paragraph_id).text, start = original.indexOf(p.old_anchor);
    need(start >= 0 && original.indexOf(p.old_anchor, start + 1) === -1, 'anchor_missing_or_ambiguous');
    const entry = { finding_id: p.finding_id, decision: p.decision, paragraph_id: p.paragraph_id, old_anchor: p.old_anchor, replacement: p.replacement, start, end: start + p.old_anchor.length };
    if (!groups.has(p.paragraph_id)) groups.set(p.paragraph_id, []);
    groups.get(p.paragraph_id).push(entry);
  }
  for (const [id, patches] of groups) {
    patches.sort((a, b) => a.start - b.start);
    need(patches.every((p, i) => !i || p.start >= patches[i - 1].end), 'overlapping_patches');
    const row = byId.get(id), before = row.text;
    for (const p of [...patches].reverse()) row.text = row.text.slice(0, p.start) + p.replacement + row.text.slice(p.end);
    need(row.text !== before, 'net_unchanged_patch');
  }
  const candidate = Buffer.from(encoded(rows));
  const structure = checkChapter(source, candidate, first, last, expected);
  need(structure.ok, 'revised_structure_failed');
  const report = { source_sha256: sha(source), draft_sha256: sha(draft), result_sha256: sha(candidate), changed_ids: rows.filter(r => groups.has(r.id)).map(r => r.id), applied_patches: [...groups.values()].flat(), structure, regression_status: 'pending', scope: 'Application only; editor must verify source, context and regression before closure.' };
  return { candidate, report };
}
if (isCli(import.meta.url)) {
  try {
    need(process.argv.length === 10, 'usage');
    const [rootArg, sourcePath, draftPath, first, last, expected, planPath, out] = process.argv.slice(2);
    const root = workspace(rootArg);
    const { candidate, report } = applyPatches(readFileSync(sourcePath), privateFile(root, draftPath), first, last, expected, json(privateFile(root, planPath)));
    writeOutput(root, out, { 'candidate.json': candidate, 'patch-report.json': encoded(report) });
    console.log(encoded({ ok: true, output: out, changed_ids: report.changed_ids, result_sha256: report.result_sha256, regression_status: 'pending' }));
  } catch (e) { console.error(`apply-patches: ${errorCode(e)}; usage: node apply-patches.mjs WORKSPACE SOURCE DRAFT FIRST LAST SHA256 PLAN NEW_DIR; do not use output without COMPLETE`); process.exitCode = 2; }
}
