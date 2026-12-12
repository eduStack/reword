import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { encoded, json, sha, workspace } from '../../reword-translation/scripts/work-status.mjs';
import {
  SCHEMAS,
  anonymousCandidateHash,
  assertRelativePath,
  canonicalSha256,
  errorCode,
  isCli,
  isContractError,
  need,
  nonempty,
  resolveInside,
  validateExperiment,
  validateReview
} from '../../reword-evaluation/scripts/validate-review.mjs';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const RUN_STATE_SCHEMA = 'reword-run-state/1.0';
const IDENTITY_MAP_SCHEMA = 'reword-identity-map/1.0';
const UNLOCK_SCHEMA = 'reword-stage2-unlock/1.0';

function isoNow() {
  return new Date().toISOString();
}
function safeTaskDir(runRoot, taskId) {
  assertRelativePath(taskId, 'invalid_task_id');
  const path = join(runRoot, '10-evaluation', taskId);
  const rel = resolve(path).slice(resolve(runRoot).length + 1);
  need(rel === join('10-evaluation', taskId), 'task_path_escape');
  return path;
}
function makeDir(path, mode = 0o700) {
  need(!existsSync(path), 'output_already_exists');
  mkdirSync(path, { mode });
  return path;
}
function writeExclusive(path, bytes, mode = 0o600) {
  need(!existsSync(path), 'output_already_exists');
  writeFileSync(path, bytes, { flag: 'wx', mode });
}
function writeJson(path, value, mode = 0o600) {
  writeExclusive(path, encoded(value), mode);
}
function deriveLabel(seed, taskId, candidateId, salt) {
  const digest = sha(Buffer.from(`${seed}:label:${taskId}:${candidateId}:${salt}`));
  let label = '';
  for (let i = 0; i < 4; i++) label += ALPHABET[parseInt(digest.slice(i * 2, i * 2 + 2), 16) % ALPHABET.length];
  return label;
}
function labelsFor(seed, task) {
  const used = new Set();
  const map = new Map();
  for (const candidateId of task.candidate_ids) {
    let salt = 0;
    let label = deriveLabel(seed, task.id, candidateId, salt);
    while (used.has(label)) label = deriveLabel(seed, task.id, candidateId, ++salt);
    used.add(label);
    map.set(candidateId, label);
  }
  return map;
}
function displayOrder(seed, task, labels) {
  const key = label => sha(Buffer.from(`${seed}:order:${task.id}:${label}`));
  return [...labels].sort((a, b) => key(a).localeCompare(key(b)));
}
function packagePayload(meta) {
  const { package_sha256, ...payload } = meta;
  return payload;
}
function stage1TaskText(task, labels, order, sessionIsolation = false) {
  return [
    '# 匿名评价 · 第一阶段：中文盲读',
    '',
    `任务：${task.id}（${task.phase}）`,
    `候选数：${labels.size}。匿名编号与展示顺序见 metadata.json。`,
    '',
    '本目录是当前阶段唯一允许读取的材料。不得查找或读取英文原著、其他译本、生成记录、身份映射、历史评分、其他评价者报告或仓库研究材料。',
    '',
    '工作顺序：',
    '1. 按 metadata.display_order 完整阅读每份中文稿，记录实际阅读的段落 ID。',
    '2. 对每份候选记录自然度、中文文学性、作者声音、人物声音、叙事节奏、章节连贯性，并给出证据。',
    '3. 本阶段没有原文，不得提出 error，也不得填写 source_evidence 或严重度；可以提出有译文锚点的 possible_issue、valid_alternative 或 preference。',
    '4. 完成 phase1 后冻结，写入报告目录中的 review.json。冻结后不得再修改 phase1；将 phase1.frozen_sha256 一并保存。',
    '5. 在 stage1 记录校验通过并解冻第二阶段之前，不得进入双语核查。',
    '',
    sessionIsolation
      ? '禁止改稿、重译、发布或把本目录内容复制到其他位置。本次采用流程级独立会话：只使用本目录指定材料；不要求 OS、独立 UID、网络隔离或探针，也不声称技术强制隔离。实际覆盖与缺口必须如实记录；无法保持独立会话时标记 blocked，不得冒称独立或盲评。'
      : '禁止改稿、重译、发布或把本目录内容复制到其他位置。实际隔离、覆盖与缺口必须如实记录；无法隔离时标记 blocked，不得冒称盲评。',
    ''
  ].join('\n');
}
function stage2TaskText(task, labels, order, sessionIsolation = false) {
  return [
    '# 匿名评价 · 第二阶段：双语逐段核查',
    '',
    `任务：${task.id}（${task.phase}）`,
    `候选数：${labels.size}。匿名编号与展示顺序见 metadata.json；它们与第一阶段相同。`,
    '',
    '本阶段开放英文原著，用于逐段双语核查。不得读取生成记录、身份映射、历史评分、其他评价者报告或仓库研究材料；不得与其他评价者交流。',
    '',
    '工作顺序：',
    '1. 保留第一阶段已冻结的 phase1 原样，不得修改；phase2.stage1_frozen_sha256 必须等于 phase1.frozen_sha256。',
    '2. 逐段对照原文与每份候选，覆盖全部段落 ID；记录实际覆盖，缺口补审。',
    '3. 区分 error / possible_issue / valid_alternative / preference；确认错误才能赋 Critical/Major/Minor，严重度与置信度分开。合理译法与偏好不计错误。',
    '4. 每条发现必须有原文证据（段落 ID 与逐字引文）、唯一译文锚点、理由及去重后的根因键。',
    '5. 完成七维评价（忠实度、完整性、中文文学性、作者声音、人物声音、叙事节奏、章节连贯性）及全部预定两两比较；允许平局或证据不足。',
    '6. 冻结并写入报告目录中的 review.json。不得按评价结果改稿或重译。',
    '',
    sessionIsolation
      ? '程序校验只检查声明与覆盖，不证明认知阅读、语义正确或专业审定。本次采用流程级独立会话：只使用本目录指定材料；不要求 OS、网络隔离或探针，也不声称技术强制隔离。实际覆盖、污染与限制必须如实记录。'
      : '程序校验只检查声明与覆盖，不证明认知阅读、语义正确或专业审定。实际隔离、覆盖与限制必须如实记录。',
    ''
  ].join('\n');
}
function reviewTemplate(stage, experiment, task, meta) {
  const sessionIsolation = experiment.evaluation.isolation.mode === 'session';
  const base = {
    schema_version: SCHEMAS.review,
    review_id: '<fill-review-id>',
    experiment_id: experiment.experiment_id,
    task_id: task.id,
    reviewer_id: '<fill-reviewer-id>',
    created_at: '<fill-ISO-8601>',
    anonymization: {
      stage1_package_sha256: '<copy-from-01-chinese/metadata.json>',
      stage2_package_sha256: stage === 'bilingual' ? '<copy-from-02-bilingual/metadata.json>' : null,
      anonymous_ids: meta.anonymous_ids,
      display_order: meta.display_order,
      candidate_hashes: meta.candidate_hashes
    },
    isolation: {
      separate_process_or_session: true,
      source_hidden_in_chinese_pass: true,
      management_mapping_hidden: true,
      other_reviewers_hidden: true,
      generation_logs_hidden: true,
      historical_scores_hidden: true,
      network_access: sessionIsolation ? null : false,
      probe_verdict: sessionIsolation ? 'not_run' : '<passed-or-not_run>',
      limitations: sessionIsolation ? ['流程级独立会话；未执行技术隔离探针，不声称 OS/网络隔离。'] : []
    },
    phase1: {
      frozen: false,
      frozen_at: null,
      read_complete: false,
      read_order: meta.display_order,
      candidates: Object.fromEntries(meta.anonymous_ids.map(label => [label, {
        read: false,
        paragraph_ids: [],
        naturalness: { rating: null, evidence: '', confidence: '' },
        literary_quality: { rating: null, evidence: '', confidence: '' },
        author_voice: { rating: null, evidence: '', confidence: '' },
        character_voice: { rating: null, evidence: '', confidence: '' },
        narrative_rhythm: { rating: null, evidence: '', confidence: '' },
        chapter_coherence: { rating: null, evidence: '', confidence: '' },
        notes: ''
      }])),
      experience_notes: [],
      findings: [],
      limitations: [],
      frozen_sha256: null
    },
    phase2: null,
    limitations: [],
    extensions: {}
  };
  if (stage === 'bilingual') {
    base.phase2 = {
      started_at: '<fill-ISO-8601-after-phase1-freeze>',
      source_sha256: meta.source_sha256,
      stage1_frozen_sha256: '<copy-phase1-frozen_sha256>',
      coverage: {
        method: '<describe actual method; batches are allowed but gaps must be rechecked>',
        candidates: Object.fromEntries(meta.anonymous_ids.map(label => [label, { reviewed_ids: [], unreviewed_ids: [] }]))
      },
      findings: [],
      dimensions: Object.fromEntries(meta.anonymous_ids.map(label => [label, Object.fromEntries(
        task.dimensions.map(dimension => [dimension, { rating: null, evidence: '', confidence: '' }])
      )])),
      comparisons: [],
      limitations: []
    };
  }
  return base;
}
function metadataFileHashes(dir, stage) {
  return {
    candidates_sha256: sha(readFileSync(join(dir, 'candidates.json'))),
    task_sha256: sha(readFileSync(join(dir, 'task.md'))),
    template_sha256: sha(readFileSync(join(dir, 'review-template.json'))),
    source_sha256: stage === 'bilingual' ? sha(readFileSync(join(dir, 'source.json'))) : null
  };
}
function writePackage(dir, experiment, task, stage, candidates, sourceRows, sourceHash) {
  mkdirSync(dir, { mode: 0o755 });
  const candidatesJson = candidates.map(candidate => ({
    anonymous_id: candidate.anonymous_id,
    paragraphs: candidate.paragraphs
  }));
  writeExclusive(join(dir, 'candidates.json'), encoded(candidatesJson), 0o444);
  const sessionIsolation = experiment.evaluation.isolation.mode === 'session';
  writeExclusive(join(dir, 'task.md'), stage === 'chinese'
    ? stage1TaskText(task, new Map(candidates.map(c => [c.anonymous_id, c.anonymous_id])), null, sessionIsolation)
    : stage2TaskText(task, new Map(candidates.map(c => [c.anonymous_id, c.anonymous_id])), null, sessionIsolation), 0o444);
  if (stage === 'bilingual') {
    writeExclusive(join(dir, 'source.json'), encoded(sourceRows), 0o444);
  }
  const meta = {
    schema_version: SCHEMAS.anonymousPackage,
    experiment_id: experiment.experiment_id,
    task_id: task.id,
    stage,
    candidate_count: candidates.length,
    anonymous_ids: candidates.map(c => c.anonymous_id),
    display_order: candidates.map(c => c.anonymous_id),
    candidate_hashes: Object.fromEntries(candidates.map(c => [c.anonymous_id, anonymousCandidateHash(c.paragraphs)])),
    paragraph_ids: sourceRows.map(row => row.id),
    source_sha256: stage === 'bilingual' ? sourceHash : null,
    files: null,
    package_sha256: null
  };
  const template = reviewTemplate(stage, experiment, task, meta);
  writeExclusive(join(dir, 'review-template.json'), encoded(template), 0o444);
  meta.files = metadataFileHashes(dir, stage);
  meta.package_sha256 = canonicalSha256(packagePayload(meta));
  writeExclusive(join(dir, 'metadata.json'), encoded(meta), 0o444);
  writeExclusive(join(dir, 'COMPLETE'), 'complete\n', 0o444);
  return meta;
}
function validateTaskCandidates(experimentRef, task) {
  const rows = task.candidate_ids.map(id => {
    const candidate = experimentRef.candidates.get(id);
    need(candidate, `missing_ready_candidate:${id}`);
    return candidate;
  });
  return rows;
}
function validateAnonymousCandidates(candidates, range) {
  for (const candidate of candidates) {
    need(candidate.paragraphs.length === range.ids.length, 'candidate_paragraph_count_mismatch');
    candidate.paragraphs.forEach((row, i) => {
      need(Object.keys(row).sort().join(',') === 'id,text' && row.id === range.ids[i] && nonempty(row.text), 'candidate_paragraph_invalid');
    });
  }
}

export function prepareExperiment(root, experimentRef, newDir) {
  const experiment = experimentRef.experiment;
  need(['prepared', 'running'].includes(experiment.status), 'experiment_not_preparable');
  need(experiment.authorization.implementation_approved === true, 'implementation_not_approved');
  assertRelativePath(newDir, 'invalid_output_name');
  const runRoot = makeDir(resolveInside(root, newDir, 'output_path_escape'), 0o755);
  const now = isoNow();
  const state = {
    schema_version: RUN_STATE_SCHEMA,
    experiment_id: experiment.experiment_id,
    experiment_sha256: experimentRef.experimentSha256,
    status: 'incomplete',
    created_at: now,
    updated_at: now,
    tasks: experiment.tasks.map(task => ({
      task_id: task.id,
      stage1_status: 'pending',
      stage2_status: 'locked',
      stage1_package_sha256: null,
      stage2_package_sha256: null
    }))
  };
  writeJson(join(runRoot, 'STATE.json'), state, 0o600);
  const management = makeDir(join(runRoot, '00-management'), 0o700);
  writeExclusive(join(management, 'experiment.snapshot.json'), experimentRef.experimentBytes, 0o600);
  writeExclusive(join(management, 'source.snapshot.json'), experimentRef.sourceBytes, 0o600);
  mkdirSync(join(management, 'identity-maps'), { mode: 0o700 });
  mkdirSync(join(management, 'unlocks'), { mode: 0o700 });
  mkdirSync(join(runRoot, '10-evaluation'), { mode: 0o755 });
  mkdirSync(join(runRoot, 'reports'), { mode: 0o700 });

  const manifest = { schema_version: 'reword-package-manifest/1.0', experiment_id: experiment.experiment_id, tasks: [] };
  const stateTasks = new Map(state.tasks.map(record => [record.task_id, record]));
  for (const task of experiment.tasks) {
    const candidateRows = validateTaskCandidates(experimentRef, task);
    const seed = task.random_seed ?? randomBytes(16).toString('hex');
    const labels = labelsFor(seed, task);
    const labelToCandidate = new Map();
    for (const [candidateId, label] of labels) labelToCandidate.set(label, candidateId);
    const order = displayOrder(seed, task, [...labels.values()]);
    const anonymous = order.map(label => {
      const candidateId = labelToCandidate.get(label);
      const candidate = experimentRef.candidates.get(candidateId);
      return { anonymous_id: label, candidate_id: candidateId, paragraphs: candidate.rows };
    });
    validateAnonymousCandidates(anonymous, experimentRef.range);
    const taskDir = safeTaskDir(runRoot, task.id);
    mkdirSync(taskDir, { mode: 0o755 });
    const stage1Dir = join(taskDir, '01-chinese');
    const stage1Meta = writePackage(stage1Dir, experiment, task, 'chinese', anonymous, experimentRef.sourceRows, experiment.source.sha256);
    writeJson(join(management, 'identity-maps', `${task.id}.json`), {
      schema_version: IDENTITY_MAP_SCHEMA,
      experiment_id: experiment.experiment_id,
      task_id: task.id,
      seed,
      created_at: now,
      display_order: order,
      candidates: order.map(label => {
        const candidateId = labelToCandidate.get(label);
        const candidate = experimentRef.candidates.get(candidateId);
        return {
          anonymous_id: label,
          candidate_id: candidateId,
          anonymous_sha256: anonymousCandidateHash(candidate.rows),
          candidate_sha256: candidate.sha256,
          path: experiment.candidates.find(c => c.id === candidateId).path,
          variant_id: candidate.variant_id
        };
      }),
      package_sha256: stage1Meta.package_sha256
    }, 0o600);
    const record = stateTasks.get(task.id);
    record.stage1_status = 'ready';
    record.stage1_package_sha256 = stage1Meta.package_sha256;
    manifest.tasks.push({
      task_id: task.id,
      stage1_package_sha256: stage1Meta.package_sha256,
      identity_map: `00-management/identity-maps/${task.id}.json`
    });
  }
  writeJson(join(management, 'package-manifest.json'), manifest, 0o600);
  state.status = 'stage1_ready';
  state.updated_at = isoNow();
  writeFileSync(join(runRoot, 'STATE.json'), encoded(state), { mode: 0o600 });
  return {
    ok: true,
    scope: 'Stage-one anonymous packages only. Source text is not present. Open stage two only after a frozen stage-one review validates.',
    run_dir: newDir,
    experiment_id: experiment.experiment_id,
    stage1_ready: state.tasks.map(t => t.task_id),
    note: 'The identity map and seed remain in 00-management and must not be exposed to evaluators.'
  };
}

export function openStage2(root, experimentRef, runDir, reviewBytes) {
  const experiment = experimentRef.experiment;
  const runRoot = resolveInside(root, runDir, 'run_dir_outside_workspace');
  const state = json(readFileSync(join(runRoot, 'STATE.json')));
  need(state.experiment_id === experiment.experiment_id && state.experiment_sha256 === experimentRef.experimentSha256, 'run_experiment_mismatch');
  need(state.status !== 'incomplete', 'run_incomplete');
  const stage1 = validateReview(root, experimentRef, experimentRef.experimentSha256, runDir, reviewBytes, { stage1Only: true });
  const task = experiment.tasks.find(t => t.id === stage1.task_id);
  need(task, 'unknown_review_task');
  const record = state.tasks.find(t => t.task_id === task.id);
  need(record, 'missing_run_task');
  const taskDir = safeTaskDir(runRoot, task.id);
  const stage2Dir = join(taskDir, '02-bilingual');
  const unlockDir = join(runRoot, '00-management', 'unlocks', task.id);
  if (!existsSync(unlockDir)) mkdirSync(unlockDir, { recursive: true, mode: 0o700 });
  const frozenDir = join(runRoot, '00-management', 'stage1-reviews', task.id);
  if (!existsSync(frozenDir)) mkdirSync(frozenDir, { recursive: true, mode: 0o700 });
  const frozenPath = join(frozenDir, `${stage1.reviewer_id}.json`);
  if (!existsSync(frozenPath)) writeExclusive(frozenPath, reviewBytes, 0o600);
  else need(sha(readFileSync(frozenPath)) === sha(reviewBytes), 'stage1_frozen_review_changed');
  const unlockPath = join(unlockDir, `${stage1.reviewer_id}.json`);
  const unlock = {
    schema_version: UNLOCK_SCHEMA,
    experiment_id: experiment.experiment_id,
    task_id: task.id,
    reviewer_id: stage1.reviewer_id,
    stage1_review_sha256: sha(reviewBytes),
    phase1_frozen_sha256: stage1.phase1_frozen_sha256,
    stage1_package_sha256: stage1.stage1_package_sha256,
    unlocked_at: isoNow()
  };
  if (existsSync(unlockPath)) {
    const previous = json(readFileSync(unlockPath));
    need(previous.phase1_frozen_sha256 === unlock.phase1_frozen_sha256
      && previous.stage1_review_sha256 === unlock.stage1_review_sha256, 'stage1_review_changed_after_unlock');
    need(existsSync(stage2Dir), 'stage2_missing_after_unlock');
    return { ok: true, already_unlocked: true, task_id: task.id, reviewer_id: stage1.reviewer_id, stage2_dir: join('10-evaluation', task.id, '02-bilingual') };
  }

  if (!existsSync(stage2Dir)) {
    const stage1Meta = json(readFileSync(join(taskDir, '01-chinese', 'metadata.json')));
    const identity = json(readFileSync(join(runRoot, '00-management', 'identity-maps', `${task.id}.json`)));
    const stage1Candidates = json(readFileSync(join(taskDir, '01-chinese', 'candidates.json')));
    const anonymous = stage1Candidates.map(candidate => ({
      anonymous_id: candidate.anonymous_id,
      paragraphs: candidate.paragraphs
    }));
    validateAnonymousCandidates(anonymous, experimentRef.range);
    const stage2Meta = writePackage(stage2Dir, experiment, task, 'bilingual', anonymous, experimentRef.sourceRows, experiment.source.sha256);
    need(stage2Meta.package_sha256 !== stage1Meta.package_sha256, 'stage_hashes_must_differ');
    need(JSON.stringify(stage2Meta.display_order) === JSON.stringify(identity.display_order), 'stage2_order_mismatch');
    record.stage2_status = 'open';
    record.stage2_package_sha256 = stage2Meta.package_sha256;
  } else {
    const meta = json(readFileSync(join(stage2Dir, 'metadata.json')));
    need(meta.package_sha256 && existsSync(join(stage2Dir, 'COMPLETE')), 'stage2_package_incomplete');
    record.stage2_status = 'open';
    record.stage2_package_sha256 = meta.package_sha256;
  }
  writeJson(unlockPath, unlock, 0o600);
  state.updated_at = isoNow();
  state.status = state.tasks.every(t => t.stage2_status === 'open') ? 'stage2_ready' : 'stage1_ready';
  writeFileSync(join(runRoot, 'STATE.json'), encoded(state), { mode: 0o600 });
  return {
    ok: true,
    task_id: task.id,
    reviewer_id: stage1.reviewer_id,
    phase1_frozen_sha256: stage1.phase1_frozen_sha256,
    stage2_dir: join('10-evaluation', task.id, '02-bilingual'),
    scope: 'Stage two opened only after the stage-one review validated and froze. Do not expose the management directory.'
  };
}

export function readRunState(root, runDir) {
  const runRoot = resolveInside(root, runDir, 'run_dir_outside_workspace');
  return json(readFileSync(join(runRoot, 'STATE.json')));
}

export function deriveLabelsForTask(seed, task) {
  return Object.fromEntries(labelsFor(seed, task));
}

export function deriveDisplayOrderForTask(seed, task) {
  const labels = labelsFor(seed, task);
  return displayOrder(seed, task, [...labels.values()]);
}

if (isCli(import.meta.url)) {
  try {
    const [command, ...args] = process.argv.slice(2);
    need(command === 'init' || command === 'open-stage2', 'usage');
    if (command === 'init') {
      need(args.length === 3, 'usage');
      const [rootArg, experimentPath, newDir] = args;
      const root = workspace(rootArg);
      const experimentRef = validateExperiment(root, experimentPath);
      const result = prepareExperiment(root, experimentRef, newDir);
      console.log(encoded(result));
      process.exitCode = 0;
    } else {
      need(args.length === 4, 'usage');
      const [rootArg, experimentPath, runDir, reviewPath] = args;
      const root = workspace(rootArg);
      const experimentRef = validateExperiment(root, experimentPath);
      const reviewBytes = readFileSync(resolveInside(root, reviewPath));
      const result = openStage2(root, experimentRef, runDir, reviewBytes);
      console.log(encoded(result));
      process.exitCode = 0;
    }
  } catch (e) {
    console.error(`prepare-experiment: ${errorCode(e)}; usage: node prepare-experiment.mjs init WORKSPACE EXPERIMENT_JSON NEW_DIR | open-stage2 WORKSPACE EXPERIMENT_JSON RUN_DIR STAGE1_REVIEW_JSON`);
    process.exitCode = e instanceof Error && e.message === 'usage' ? 2 : (isContractError(e) ? 1 : 2);
  }
}
