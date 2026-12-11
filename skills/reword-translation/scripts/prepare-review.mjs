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
  const report = role => ({ source_sha256: meta.source_sha256, draft_sha256: meta.draft_sha256, review_role: role, reviewer_model: null, independence: { separate_from_translator: null, other_review_hidden_until_frozen: null, ...(role === 'chinese' ? { source_hidden_in_chinese_pass: null } : {}), limitations: [] }, coverage: { reviewed_ids: [], unreviewed_ids: [] }, reading_observations: [], findings: [], limitations: [] });
  return {
    '01-chinese/metadata.json': encoded(meta), '01-chinese/candidate.json': draft, '01-chinese/context.json': encoded(zh),
    '01-chinese/task.md': '独立中文文学盲读：只提供本目录，不见原文、初译推理、其他译本及另一审校者的发现。完整阅读中文稿，记录实际阅读 ID、自然度、节奏、对白、人物和叙述声音及阅读体验。有具体译文锚点的疑似问题亦可提出，不判断原文忠实度；source_evidence 为 null。区分 error / possible_issue / valid_alternative / preference；Critical 为破坏重要语义或结构的重大错误，Major 为显著质量损失，Minor 为轻微缺陷；严重度与置信度分开，合理替代及偏好通常不赋严重度。findings 字段：id、paragraph_ids、classification、category、severity、confidence、source_evidence、target_anchor、reason、minimal_suggestion。独立冻结报告，不接收双语包或其他审校意见。记录真实隔离及缺口，不得改稿或发布。\n',
    '01-chinese/report-template.json': encoded(report('chinese')),
    '02-bilingual/metadata.json': encoded(meta), '02-bilingual/candidate.json': draft, '02-bilingual/source.json': encoded(sourceRows), '02-bilingual/context.json': encoded(bi),
    '02-bilingual/task.md': '独立双语文学审校：只提供本目录，不见中文审校发现、初译推理或其他译本。逐段对照原文及上下文，核查忠实度、完整性、文学功能、作者和人物声音、术语文化及连贯性。记录实际覆盖和隔离；有依据的疑似问题亦可提出。findings 字段：id、paragraph_ids、classification、category、severity、confidence、source_evidence、target_anchor、reason、minimal_suggestion。区分 error / possible_issue / valid_alternative / preference；Critical 为破坏重要语义或结构的重大错误，Major 为显著质量损失，Minor 为轻微缺陷；严重度与置信度分开，合理替代及偏好通常不赋严重度。独立冻结报告，缺失材料标 blocked，不得改稿或发布。诊断告警在两方冻结后另交编辑。\n',
    '02-bilingual/report-template.json': encoded(report('bilingual'))
  };
}
if (isCli(import.meta.url)) {
  try {
    need(process.argv.length === 11, 'usage');
    const [rootArg, sourcePath, draftPath, first, last, expected, zhPath, biPath, out] = process.argv.slice(2);
    const root = workspace(rootArg);
    const files = prepareReview(readFileSync(sourcePath), privateFile(root, draftPath), first, last, expected, json(privateFile(root, zhPath)), json(privateFile(root, biPath)));
    writeOutput(root, out, files);
    console.log(encoded({ ok: true, output: out, scope: 'Separate task packages only; operator must inspect curated context and isolate both reviewers and their findings.' }));
  } catch (e) { console.error(`prepare-review: ${errorCode(e)}; usage: node prepare-review.mjs WORKSPACE SOURCE DRAFT FIRST LAST SHA256 CHINESE_CONTEXT BILINGUAL_CONTEXT NEW_DIR; do not use output without COMPLETE`); process.exitCode = 2; }
}
