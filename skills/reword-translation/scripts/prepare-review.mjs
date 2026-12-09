import { readFileSync } from 'node:fs';
import { checkChapter } from './check-chapter.mjs';
import { sha, json, need, errorCode, idNumber, isCli, workspace, privateFile, writeOutput, encoded } from './work-status.mjs';

function context(value) {
  need(value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).every(k => ['rules', 'samples', 'adjacent'].includes(k)) && Object.values(value).every(v => Array.isArray(v) && v.every(s => typeof s === 'string')), 'invalid_curated_context');
  return { rules: value.rules ?? [], samples: value.samples ?? [], adjacent: value.adjacent ?? [] };
}
export function prepareReview(source, draft, first, last, expected, chineseContext, bilingualContext) {
  need(checkChapter(source, draft, first, last, expected).ok, 'draft_structure_failed');
  const zh = context(chineseContext), bi = context(bilingualContext);
  const rows = json(draft), ids = rows.map(r => r.id), sourceRows = json(source).paragraphs.slice(idNumber(first), idNumber(last) + 1).map((p, i) => ({ id: ids[i], text: p.t, heading: p.h }));
  const meta = { source_sha256: sha(source), draft_sha256: sha(draft), first_id: first, last_id: last, assigned_ids: ids };
  const report = { source_sha256: meta.source_sha256, draft_sha256: meta.draft_sha256, reviewer_model: null, independence: { separate_from_translator: null, source_hidden_in_chinese_pass: null, limitations: [] }, coverage: { chinese_ids: [], bilingual_ids: [], unreviewed_ids: [] }, reading_observations: [], findings: [], limitations: [] };
  return {
    '01-chinese/metadata.json': encoded(meta), '01-chinese/candidate.json': draft, '01-chinese/context.json': encoded(zh),
    '01-chinese/task.md': '独立中文初读：仅提供本目录，隔离初译者、原文和历史审校。记录实际阅读 ID、中文自然度、节奏、对白及叙述声音；冻结观察后才接收第二阶段。未隔离须记录限制。不得改稿或发布。\n',
    '01-chinese/observations-template.json': encoded({ draft_sha256: meta.draft_sha256, chinese_ids: [], reading_observations: [], limitations: [] }),
    '02-bilingual/metadata.json': encoded(meta), '02-bilingual/candidate.json': draft, '02-bilingual/source.json': encoded(sourceRows), '02-bilingual/context.json': encoded(bi),
    '02-bilingual/task.md': '在已冻结中文初读观察后，逐段对照原文及上下文；核查忠实度、完整性、文学性、作者和人物声音、术语文化及连贯性。汇总实际覆盖、独立性及缺口，发现须有段落 ID、原文证据、唯一译文锚点、理由、分类、严重度、置信度和最小建议。findings 每项字段：id、paragraph_ids、classification、category、severity、confidence、source_evidence、target_anchor、reason、minimal_suggestion。区分 error / possible_issue / valid_alternative / preference。不得改稿或发布。缺失材料标 blocked。诊断告警在独立观察冻结后另行提供。\n',
    '02-bilingual/report-template.json': encoded(report)
  };
}
if (isCli(import.meta.url)) {
  try {
    need(process.argv.length === 11, 'usage');
    const [rootArg, sourcePath, draftPath, first, last, expected, zhPath, biPath, out] = process.argv.slice(2);
    const root = workspace(rootArg);
    const files = prepareReview(readFileSync(sourcePath), privateFile(root, draftPath), first, last, expected, json(privateFile(root, zhPath)), json(privateFile(root, biPath)));
    writeOutput(root, out, files);
    console.log(encoded({ ok: true, output: out, scope: 'Staged files only; operator must inspect curated context and control actual reviewer visibility.' }));
  } catch (e) { console.error(`prepare-review: ${errorCode(e)}; usage: node prepare-review.mjs WORKSPACE SOURCE DRAFT FIRST LAST SHA256 CHINESE_CONTEXT BILINGUAL_CONTEXT NEW_DIR; do not use output without COMPLETE`); process.exitCode = 2; }
}
