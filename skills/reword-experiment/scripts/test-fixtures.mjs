import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { encoded, sha } from '../../reword-translation/scripts/work-status.mjs';
import { canonicalSha256, validateExperiment } from '../../reword-evaluation/scripts/validate-review.mjs';
import { prepareExperiment, openStage2 } from './prepare-experiment.mjs';
import { finalizeExperiment } from './finalize-experiment.mjs';

export const DIMENSIONS = ['fidelity', 'completeness', 'literary_quality', 'author_voice', 'character_voice', 'narrative_rhythm', 'chapter_coherence'];
const FIXED_TIME = '2026-12-11T08:00:00.000Z';
const FIXED_IDS = ['p000000', 'p000001', 'p000002', 'p000003'];

function sourceDocument() {
  return {
    paragraphs: [
      { t: 'The boy stood at the gate and waited for the carriage.', h: true },
      { t: 'A cold wind crossed the yard.', h: false },
      { t: '---', h: false },
      { t: '"You are late," said the woman.', h: false }
    ]
  };
}
function candidateRows(id) {
  return [
    `${id}男孩站在门口，等着马车。`,
    `${id}一阵冷风掠过院子。`,
    '※ ※ ※',
    `${id}“你来晚了，”女人说。`
  ].map((text, index) => ({ id: FIXED_IDS[index], text }));
}
function writeJson(path, value) {
  writeFileSync(path, encoded(value));
}

export function makeSyntheticWorkspace(options = {}) {
  const draftIds = options.draftIds ?? ['S', 'T'];
  const finalIds = options.finalIds ?? ['A', 'B', 'C', 'D'];
  const reviewers = options.reviewers ?? { drafts: ['r1'], finals: ['r1', 'r2'] };
  const failures = options.failures ?? [];
  const modelCallsAuthorized = options.modelCallsAuthorized ?? false;
  const isolationMode = options.isolationMode ?? 'os_user';
  const sessionIsolation = isolationMode === 'session';
  const root = mkdtempSync(join(tmpdir(), 'reword-tl-test-'));
  const source = sourceDocument();
  const sourceBytes = Buffer.from(encoded(source));
  const sourceSha = sha(sourceBytes);
  writeFileSync(join(root, 'source.json'), sourceBytes);

  const candidates = [];
  for (const id of [...draftIds, ...finalIds]) {
    const bytes = Buffer.from(encoded(candidateRows(id)));
    writeFileSync(join(root, `${id}.json`), bytes);
    candidates.push({
      id,
      task_id: draftIds.includes(id) ? 'drafts' : 'finals',
      variant_id: finalIds.includes(id) ? id : null,
      path: `${id}.json`,
      sha256: sha(bytes),
      status: 'ready',
      note: 'synthetic candidate'
    });
  }
  const variants = finalIds.map((id, index) => ({
    id,
    role: index === 0 ? 'baseline' : 'variant',
    description: `synthetic variant ${id}`,
    mechanism: { context: index === 1 ? 'enhanced' : 'standard', review: index === 2 ? 'combined' : 'dual', edit: index === 3 ? 'findings_only' : 'active' }
  }));
  const allReviewers = [...new Set([...(reviewers.drafts ?? []), ...(reviewers.finals ?? [])])];
  const tasks = [];
  if (draftIds.length) tasks.push({
    id: 'drafts', phase: 'draft', candidate_ids: draftIds, reviewers: reviewers.drafts ?? [],
    expected_comparisons: draftIds.length * (draftIds.length - 1) / 2,
    dimensions: DIMENSIONS, random_seed: 'seed-drafts-0001', anonymous: true, note: 'synthetic drafts'
  });
  if (finalIds.length) tasks.push({
    id: 'finals', phase: 'final', candidate_ids: finalIds, reviewers: reviewers.finals ?? [],
    expected_comparisons: finalIds.length * (finalIds.length - 1) / 2,
    dimensions: DIMENSIONS, random_seed: 'seed-finals-0001', anonymous: true, note: 'synthetic finals'
  });
  const experiment = {
    schema_version: 'reword-experiment/1.0',
    experiment_id: options.experimentId ?? 'TL-B01-SYNTHETIC',
    status: 'prepared',
    purpose: 'Synthetic fixture for TL-B01 engineering tests.',
    authorization: {
      implementation_approved: true,
      run_approved: modelCallsAuthorized,
      model_calls_authorized: modelCallsAuthorized,
      approved_by: 'synthetic-fixture',
      approved_at: FIXED_TIME,
      scope: ['synthetic'],
      notes: 'No real model calls are authorized or made.'
    },
    hypothesis: 'Synthetic mechanism comparison only.',
    source: { work_id: 'synthetic-1400', path: 'source.json', sha256: sourceSha, first_id: FIXED_IDS[0], last_id: FIXED_IDS[3], paragraph_count: 4 },
    fixed_conditions: {
      guide_version: 'V3.0-synthetic', skill_version: 'v0.4-synthetic', kb_version: 'kb-synthetic',
      prompt_version: 'prompt-synthetic', language_pair: 'en-zh',
      model: { id: null, route: null, reasoning: null, unknown_fields: ['id', 'route', 'reasoning'] },
      slicing: 'synthetic four-paragraph slice', notes: 'synthetic only'
    },
    variants,
    candidates,
    tasks,
    evaluation: {
      phases: ['chinese', 'bilingual'],
      dimensions: DIMENSIONS,
      classifications: ['error', 'possible_issue', 'valid_alternative', 'preference'],
      severities: ['Critical', 'Major', 'Minor'],
      confidences: ['high', 'medium', 'low'],
      reviewers: allReviewers.map(id => ({
        id, kind: 'independent_evaluator', model: null, separate_model_from_generator: null,
        same_model_disclosure: 'synthetic fixture does not identify a reviewer model',
        limitations: ['synthetic reviewer fixture']
      })),
      comparison_policy: { allow_tie: true, allow_insufficient_evidence: true },
      isolation: {
        required: true, mode: isolationMode, source_hidden_in_chinese_pass: true,
        management_mapping_hidden: true, reviewers_isolated: true,
        network_isolated: sessionIsolation ? null : true,
        git_history_hidden: sessionIsolation ? null : true
      }
    },
    execution: {
      models: [{ id: 'm1', max_in_flight: 2 }], global_max_in_flight: 4,
      local_low_capability_models: false, in_flight: [], model_calls_authorized: modelCallsAuthorized
    },
    budget: { model_calls: options.budgetModelCalls ?? 0, tokens: null, cost: null, currency: null, notes: 'synthetic; no calls' },
    stop_conditions: ['synthetic stop condition'],
    failures,
    created_at: FIXED_TIME,
    extensions: {}
  };
  writeJson(join(root, 'experiment.json'), experiment);
  return {
    root,
    source,
    sourceSha,
    ids: FIXED_IDS,
    texts: Object.fromEntries([...draftIds, ...finalIds].map(id => [id, candidateRows(id)])),
    experiment,
    experimentPath: 'experiment.json',
    cleanup: () => rmSync(root, { recursive: true, force: true })
  };
}

export function prepareSynthetic(ws, dir = 'run1') {
  const experimentRef = validateExperiment(ws.root, ws.experimentPath);
  const result = prepareExperiment(ws.root, experimentRef, dir);
  return { experimentRef, result, runDir: dir };
}

export function readTaskPackage(ws, runDir, taskId, stage) {
  const dir = join(ws.root, runDir, '10-evaluation', taskId, stage);
  return {
    dir,
    metadata: JSON.parse(readFileSync(join(dir, 'metadata.json'), 'utf8')),
    candidates: JSON.parse(readFileSync(join(dir, 'candidates.json'), 'utf8'))
  };
}

export function buildStage1Review(ws, experiment, taskId, reviewerId, overrides = {}, runDir = 'run1') {
  const task = experiment.tasks.find(t => t.id === taskId);
  const stage = readTaskPackage(ws, runDir, taskId, '01-chinese');
  const byLabel = Object.fromEntries(stage.candidates.map(c => [c.anonymous_id, c.paragraphs]));
  const phase1 = {
    frozen: true,
    frozen_at: FIXED_TIME,
    read_complete: true,
    read_order: stage.metadata.display_order,
    candidates: Object.fromEntries(stage.metadata.anonymous_ids.map(label => [label, {
      read: true,
      paragraph_ids: FIXED_IDS,
      naturalness: { rating: 4, evidence: `synthetic naturalness ${label}`, confidence: 'high' },
      literary_quality: { rating: 4, evidence: `synthetic literary ${label}`, confidence: 'high' },
      author_voice: { rating: 4, evidence: `synthetic author ${label}`, confidence: 'high' },
      character_voice: { rating: 4, evidence: `synthetic character ${label}`, confidence: 'high' },
      narrative_rhythm: { rating: 4, evidence: `synthetic rhythm ${label}`, confidence: 'high' },
      chapter_coherence: { rating: 4, evidence: `synthetic coherence ${label}`, confidence: 'high' },
      notes: `synthetic notes ${label}`
    }])),
    experience_notes: ['synthetic Chinese read'],
    findings: [{
      id: 'zh-1',
      candidate: stage.metadata.anonymous_ids[0],
      paragraph_ids: [FIXED_IDS[0]],
      classification: 'possible_issue',
      category: 'naturalness',
      severity: null,
      confidence: 'medium',
      source_evidence: null,
      target_anchor: byLabel[stage.metadata.anonymous_ids[0]][0].text.slice(0, 4),
      reason: 'synthetic Chinese-phase possible issue',
      root_cause_key: `zh-${taskId}-${reviewerId}`
    }],
    limitations: [],
    frozen_sha256: null
  };
  Object.assign(phase1, overrides.phase1 ?? {});
  phase1.frozen_sha256 = canonicalSha256({ ...phase1, frozen_sha256: undefined });
  const review = {
    schema_version: 'reword-review/1.0',
    review_id: `review-${taskId}-${reviewerId}`,
    experiment_id: experiment.experiment_id,
    task_id: taskId,
    reviewer_id: reviewerId,
    created_at: FIXED_TIME,
    anonymization: {
      stage1_package_sha256: stage.metadata.package_sha256,
      stage2_package_sha256: null,
      anonymous_ids: stage.metadata.anonymous_ids,
      display_order: stage.metadata.display_order,
      candidate_hashes: stage.metadata.candidate_hashes
    },
    isolation: {
      separate_process_or_session: true,
      source_hidden_in_chinese_pass: true,
      management_mapping_hidden: true,
      other_reviewers_hidden: true,
      generation_logs_hidden: true,
      historical_scores_hidden: true,
      network_access: experiment.evaluation.isolation.mode === 'session' ? null : false,
      probe_verdict: experiment.evaluation.isolation.mode === 'session' ? 'not_run' : 'passed',
      limitations: experiment.evaluation.isolation.mode === 'session' ? ['synthetic session-level declaration'] : []
    },
    phase1,
    phase2: null,
    limitations: [],
    extensions: {}
  };
  Object.assign(review, overrides.review ?? {});
  return review;
}

export function writeReview(ws, taskId, reviewerId, review, suffix = '') {
  const dir = join(ws.root, 'reports', taskId, reviewerId);
  mkdirSync(dir, { recursive: true });
  const path = join(dir, `review${suffix}.json`);
  writeFileSync(path, encoded(review));
  return { path, relative: path.slice(ws.root.length + 1), sha256: sha(readFileSync(path)) };
}

export function openAllStage2(ws, experimentRef, runDir = 'run1') {
  const entries = [];
  for (const task of experimentRef.experiment.tasks) {
    for (const reviewerId of task.reviewers) {
      const review = buildStage1Review(ws, experimentRef.experiment, task.id, reviewerId);
      const file = writeReview(ws, task.id, reviewerId, review, '-stage1');
      const result = openStage2(ws.root, experimentRef, runDir, readFileSync(file.path));
      entries.push({ task_id: task.id, reviewer_id: reviewerId, stage1: review, stage1_file: file, unlock: result });
    }
  }
  return entries;
}

function defaultPreference(task, left, right, reviewerId, index) {
  if (task.candidate_ids.length === 2) return 'tie';
  if (index % 4 === 0) return 'insufficient_evidence';
  if (index % 3 === 0) return 'tie';
  return (index + (reviewerId === 'r2' ? 1 : 0)) % 2 === 0 ? 'left' : 'right';
}

export function buildFullReview(ws, experiment, taskId, reviewerId, overrides = {}, runDir = 'run1') {
  const task = experiment.tasks.find(t => t.id === taskId);
  const stage1 = buildStage1Review(ws, experiment, taskId, reviewerId, overrides, runDir);
  const stage2 = readTaskPackage(ws, runDir, taskId, '02-bilingual');
  const byLabel = Object.fromEntries(stage2.candidates.map(c => [c.anonymous_id, c.paragraphs]));
  const labels = stage2.metadata.anonymous_ids;
  const findings = [{
    id: 'bi-1',
    candidate: labels[1],
    paragraph_ids: [FIXED_IDS[0]],
    classification: 'error',
    category: 'fidelity',
    severity: 'Major',
    confidence: 'high',
    source_evidence: { paragraph_id: FIXED_IDS[0], quote: 'waited for the carriage' },
    target_anchor: byLabel[labels[1]][0].text.slice(0, 4),
    reason: 'synthetic bilingual mismatch',
    root_cause_key: `bi-${taskId}-${reviewerId}`
  }];
  if (reviewerId === 'r2') findings.push({
    id: 'bi-2',
    candidate: labels[0],
    paragraph_ids: [FIXED_IDS[3]],
    classification: 'preference',
    category: 'character_voice',
    severity: null,
    confidence: 'low',
    source_evidence: { paragraph_id: FIXED_IDS[3], quote: 'said the woman' },
    target_anchor: byLabel[labels[0]][3].text.slice(-3),
    reason: 'synthetic preference',
    root_cause_key: `bi-preference-${taskId}`
  });
  const comparisons = [];
  let index = 0;
  for (let i = 0; i < stage2.metadata.display_order.length; i++) {
    for (let j = i + 1; j < stage2.metadata.display_order.length; j++) {
      const left = stage2.metadata.display_order[i];
      const right = stage2.metadata.display_order[j];
      const preference = defaultPreference(task, left, right, reviewerId, index++);
      const evidenceCandidate = preference === 'left' ? left : preference === 'right' ? right : null;
      comparisons.push({
        left,
        right,
        preference,
        dimensions: Object.fromEntries(task.dimensions.map(dimension => [dimension, preference])),
        rationale: `synthetic comparison ${left}/${right}`,
        evidence: evidenceCandidate
          ? [{ candidate: evidenceCandidate, paragraph_id: FIXED_IDS[0], quote: byLabel[evidenceCandidate][0].text.slice(0, 4) }]
          : []
      });
    }
  }
  const full = JSON.parse(JSON.stringify(stage1));
  full.anonymization.stage2_package_sha256 = stage2.metadata.package_sha256;
  full.phase2 = {
    started_at: FIXED_TIME,
    source_sha256: experiment.source.sha256,
    stage1_frozen_sha256: stage1.phase1.frozen_sha256,
    coverage: {
      method: 'synthetic full pass',
      candidates: Object.fromEntries(labels.map(label => [label, { reviewed_ids: FIXED_IDS, unreviewed_ids: [] }]))
    },
    findings,
    dimensions: Object.fromEntries(labels.map((label, labelIndex) => [label, Object.fromEntries(
      task.dimensions.map((dimension, dimensionIndex) => [dimension, {
        rating: 3 + ((labelIndex + dimensionIndex) % 3),
        evidence: `synthetic ${dimension} evidence`,
        confidence: 'medium'
      }])
    )])),
    comparisons,
    limitations: []
  };
  Object.assign(full.phase2, overrides.phase2 ?? {});
  return full;
}

export function runProbe(ws) {
  const script = fileURLToPath(new URL('./isolation-probe.mjs', import.meta.url));
  const attempts = [
    ['sudo', ['-n', process.execPath, script]],
    [process.execPath, [script]]
  ];
  let last = null;
  for (const [command, args] of attempts) {
    const result = spawnSync(command, args, { encoding: 'utf8', timeout: 40000 });
    last = result;
    if (result.status === 0 && result.stdout.trim()) {
      const bytes = Buffer.from(result.stdout);
      writeFileSync(join(ws.root, 'probe.json'), bytes);
      return { path: 'probe.json', sha256: sha(bytes), report: JSON.parse(result.stdout) };
    }
  }
  throw new Error(`isolation_probe_failed:${last?.status}:${(last?.stderr || last?.stdout || '').slice(0, 300)}`);
}

export function writeProbe(ws, overrides = {}) {
  const bytes = Buffer.from(JSON.stringify({ ...runProbe(ws).report, ...overrides }, null, 2) + '\n');
  writeFileSync(join(ws.root, 'probe.json'), bytes);
  return { path: 'probe.json', sha256: sha(bytes), report: JSON.parse(bytes) };
}

export function makeFinalizeInputs(ws, experiment, reviewFiles, probe, options = {}) {
  const reviews = reviewFiles.map(file => ({
    task_id: file.task_id,
    reviewer_id: file.reviewer_id,
    path: file.relative,
    sha256: file.sha256
  }));
  const isolationEvidence = options.isolationEvidence ?? (probe ? reviewFiles.map(file => ({
    task_id: file.task_id,
    reviewer_id: file.reviewer_id,
    path: probe.path,
    sha256: probe.sha256
  })) : []);
  const inputs = {
    schema_version: 'reword-finalize-inputs/1.0',
    experiment_id: experiment.experiment_id,
    created_at: FIXED_TIME,
    reviews,
    isolation_evidence: isolationEvidence,
    run_metrics: options.runMetrics ?? null,
    changes: options.changes ?? null,
    notes: 'synthetic fixture'
  };
  writeJson(join(ws.root, 'inputs.json'), inputs);
  return 'inputs.json';
}

export function finalizeSynthetic(ws, experimentRef, inputsPath, outDir = 'final1', runDir = 'run1') {
  return finalizeExperiment(ws.root, experimentRef, runDir, inputsPath, outDir);
}

export function buildAllFullReviews(ws, experiment, runDir = 'run1') {
  const stage1Files = [];
  for (const task of experiment.tasks) {
    for (const reviewerId of task.reviewers) {
      const review = buildStage1Review(ws, experiment, task.id, reviewerId);
      const file = writeReview(ws, task.id, reviewerId, review, '-stage1');
      openStage2(ws.root, validateExperiment(ws.root, ws.experimentPath), runDir, readFileSync(file.path));
      stage1Files.push({ task_id: task.id, reviewer_id: reviewerId });
    }
  }
  const files = [];
  for (const entry of stage1Files) {
    const review = buildFullReview(ws, experiment, entry.task_id, entry.reviewer_id);
    files.push({ task_id: entry.task_id, reviewer_id: entry.reviewer_id, ...writeReview(ws, entry.task_id, entry.reviewer_id, review, '-full') });
  }
  return files;
}
