import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { checkChapter } from '../../reword-translation/scripts/check-chapter.mjs';
import { encoded, json, sha, workspace } from '../../reword-translation/scripts/work-status.mjs';

export const SCHEMAS = {
  experiment: 'reword-experiment/1.0',
  review: 'reword-review/1.0',
  anonymousPackage: 'reword-anonymous-package/1.0',
  finalizeInputs: 'reword-finalize-inputs/1.0'
};

export const DIMENSIONS = [
  'fidelity',
  'completeness',
  'literary_quality',
  'author_voice',
  'character_voice',
  'narrative_rhythm',
  'chapter_coherence'
];
export const CHINESE_DIMENSIONS = [
  'naturalness',
  'literary_quality',
  'author_voice',
  'character_voice',
  'narrative_rhythm',
  'chapter_coherence'
];
export const CLASSIFICATIONS = ['error', 'possible_issue', 'valid_alternative', 'preference'];
export const CATEGORIES = [
  'fidelity', 'completeness', 'literary_quality', 'author_voice', 'character_voice',
  'narrative_rhythm', 'chapter_coherence', 'naturalness', 'culture', 'continuity', 'other'
];
export const SEVERITIES = ['Critical', 'Major', 'Minor'];
export const CONFIDENCES = ['high', 'medium', 'low'];
export const PREFERENCE_VALUES = ['left', 'right', 'tie', 'insufficient_evidence'];
const FINDING_KEYS = [
  'id', 'candidate', 'paragraph_ids', 'classification', 'category', 'severity',
  'confidence', 'source_evidence', 'target_anchor', 'reason', 'root_cause_key'
];

class ContractError extends Error {}
export const need = (condition, code) => { if (!condition) throw new ContractError(code); };
export const errorCode = e => e instanceof ContractError ? e.message : 'invalid_input_or_io_error';
export const isContractError = e => e instanceof ContractError;
export const isCli = url => !!process.argv[1] && url === pathToFileURL(process.argv[1]).href;
export const nonempty = s => typeof s === 'string' && !!s.trim();
export const isHash = s => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s);
export const isIsoDate = s => nonempty(s) && !Number.isNaN(Date.parse(s));
export const paragraphId = n => `p${String(n).padStart(6, '0')}`;
export const idNumber = s => typeof s === 'string' && /^p\d{6}$/.test(s) ? Number(s.slice(1)) : NaN;

function canonical(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  return `{${Object.keys(value).filter(k => value[k] !== undefined).sort()
    .map(k => `${JSON.stringify(k)}:${canonical(value[k])}`).join(',')}}`;
}
export const canonicalSha256 = value => sha(Buffer.from(canonical(value)));

function assertObject(value, code) {
  need(value && typeof value === 'object' && !Array.isArray(value), code);
  return value;
}
function assertKeys(value, allowed, code) {
  assertObject(value, code);
  for (const key of Object.keys(value)) need(allowed.includes(key), `${code}:unknown_key_${key}`);
}
function assertStringArray(value, code, { nonemptyArray = false, pattern = null } = {}) {
  need(Array.isArray(value) && (!nonemptyArray || value.length > 0), code);
  need(value.every(s => nonempty(s) && (!pattern || pattern.test(s))), code);
  need(new Set(value).size === value.length, `${code}:duplicate`);
}
function assertId(value, code) {
  need(typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(value), code);
}

export function assertRelativePath(value, code = 'invalid_relative_path') {
  need(nonempty(value) && !isAbsolute(value) && !value.split(/[\\/]/).includes('..'), code);
  need(!value.split(/[\\/]/).includes(''), code);
}
export function resolveInside(root, value, code = 'path_outside_workspace') {
  assertRelativePath(value, 'invalid_relative_path');
  const target = resolve(root, value);
  const rel = relative(root, target);
  need(rel && !isAbsolute(rel) && rel !== '..' && !rel.startsWith(`..${sep}`), code);
  let cursor = root;
  for (const part of rel.split(sep)) {
    cursor = join(cursor, part);
    if (existsSync(cursor)) need(!lstatSync(cursor).isSymbolicLink(), 'symlink_not_allowed');
  }
  return target;
}
export function readInside(root, value, code = 'missing_file') {
  const target = resolveInside(root, value);
  need(existsSync(target) && statSync(target).isFile(), code);
  return readFileSync(target);
}
export function verifyFileRef(root, ref, code = 'file_ref_invalid') {
  assertKeys(ref, ['path', 'sha256'], code);
  need(isHash(ref.sha256), `${code}:missing_sha256`);
  const bytes = readInside(root, ref.path);
  need(sha(bytes) === ref.sha256, `${code}:hash_mismatch`);
  return bytes;
}
export function writeNewFile(dir, name, bytes, mode = 0o600) {
  assertRelativePath(name);
  const target = join(dir, name);
  const parent = resolve(target, '..');
  need(parent === resolve(dir) || parent.startsWith(`${resolve(dir)}${sep}`), 'output_path_escape');
  need(!existsSync(target), 'output_already_exists');
  mkdirSync(parent, { recursive: true, mode: 0o700 });
  writeFileSync(target, bytes, { flag: 'wx', mode });
}

export function makeExclusiveDir(root, name) {
  assertRelativePath(name, 'invalid_output_name');
  const target = resolveInside(root, name, 'output_path_escape');
  need(!existsSync(target), 'output_already_exists');
  mkdirSync(target, { mode: 0o700 });
  return target;
}
export function listFiles(dir) {
  need(existsSync(dir) && statSync(dir).isDirectory(), 'missing_directory');
  return readdirSync(dir).sort();
}

function normalizeEvidenceText(value) {
  return value.replace(/\s+/g, ' ').trim();
}
function containsAnchor(text, anchor) {
  if (typeof text !== 'string' || typeof anchor !== 'string' || !anchor) return false;
  return text.includes(anchor) || normalizeEvidenceText(text).includes(normalizeEvidenceText(anchor));
}

function sourceText(sourceRows, paragraphIdValue) {
  const row = sourceRows.find(r => r.id === paragraphIdValue);
  return row ? row.text : null;
}
function candidateText(candidate, paragraphIdValue) {
  const row = candidate.paragraphs.find(r => r.id === paragraphIdValue);
  return row ? row.text : null;
}

function assertRange(source, firstId, lastId, code) {
  const first = idNumber(firstId), last = idNumber(lastId);
  need(Number.isInteger(first) && Number.isInteger(last) && first <= last && last < source.paragraphs.length, code);
  return { first, last, ids: Array.from({ length: last - first + 1 }, (_, i) => paragraphId(first + i)) };
}

function validateSource(source, experiment) {
  assertKeys(source, ['paragraphs'], 'invalid_source');
  need(Array.isArray(source.paragraphs), 'invalid_source');
  const range = assertRange(source, experiment.source.first_id, experiment.source.last_id, 'invalid_source_range');
  need(experiment.source.paragraph_count === range.ids.length, 'source_paragraph_count_mismatch');
  for (const id of range.ids) {
    const row = source.paragraphs[idNumber(id)];
    need(row && typeof row.t === 'string' && !!row.t.trim() && typeof row.h === 'boolean', `invalid_source_paragraph:${id}`);
  }
  return range;
}

function parseCandidate(bytes, id, range, sourceBytes, sourceHash) {
  let rows;
  try { rows = json(bytes); } catch { throw new ContractError(`invalid_candidate_json:${id}`); }
  need(Array.isArray(rows) && rows.length === range.ids.length, `candidate_count_mismatch:${id}`);
  rows.forEach((row, i) => {
    need(row && typeof row === 'object' && !Array.isArray(row)
      && Object.keys(row).sort().join(',') === 'id,text'
      && row.id === range.ids[i]
      && typeof row.text === 'string' && !!row.text.trim(), `candidate_row_invalid:${id}:${range.ids[i]}`);
  });
  const check = checkChapter(sourceBytes, bytes, range.ids[0], range.ids[range.ids.length - 1], sourceHash);
  need(check.ok, `candidate_structure_failed:${id}:${check.errors.join(',')}`);
  return { id, rows, sha256: sha(bytes) };
}

export function validateExperiment(root, experimentRef) {
  const experimentBytes = readInside(root, experimentRef);
  let experiment;
  try { experiment = json(experimentBytes); } catch { throw new ContractError('invalid_experiment_json'); }
  assertKeys(experiment, [
    'schema_version', 'experiment_id', 'status', 'purpose', 'authorization', 'hypothesis',
    'source', 'fixed_conditions', 'variants', 'candidates', 'tasks', 'evaluation',
    'execution', 'budget', 'stop_conditions', 'failures', 'created_at', 'extensions'
  ], 'invalid_experiment');
  need(experiment.schema_version === SCHEMAS.experiment, 'unsupported_experiment_schema');
  assertId(experiment.experiment_id, 'invalid_experiment_id');
  need(['prepared', 'running', 'awaiting_review', 'reviewed', 'finalized', 'blocked'].includes(experiment.status), 'invalid_experiment_status');
  need(nonempty(experiment.purpose), 'missing_purpose');
  need(nonempty(experiment.hypothesis), 'missing_hypothesis');
  need(isIsoDate(experiment.created_at), 'invalid_created_at');
  need(experiment.extensions === undefined || (typeof experiment.extensions === 'object' && !Array.isArray(experiment.extensions)), 'invalid_extensions');

  const auth = assertObject(experiment.authorization, 'invalid_authorization');
  assertKeys(auth, ['implementation_approved', 'run_approved', 'model_calls_authorized', 'approved_by', 'approved_at', 'scope', 'notes'], 'invalid_authorization');
  need(auth.implementation_approved === true, 'implementation_not_approved');
  need(typeof auth.run_approved === 'boolean' && typeof auth.model_calls_authorized === 'boolean', 'invalid_authorization_flags');
  need(nonempty(auth.approved_by) && isIsoDate(auth.approved_at), 'missing_authorization_record');
  assertStringArray(auth.scope, 'invalid_authorization_scope', { nonemptyArray: true });
  need(nonempty(auth.notes), 'missing_authorization_notes');
  need(!auth.model_calls_authorized || auth.run_approved, 'model_calls_without_run_approval');

  const sourceMeta = assertObject(experiment.source, 'invalid_source_meta');
  assertKeys(sourceMeta, ['work_id', 'path', 'sha256', 'first_id', 'last_id', 'paragraph_count'], 'invalid_source_meta');
  assertId(sourceMeta.work_id, 'invalid_work_id');
  need(isHash(sourceMeta.sha256), 'invalid_source_sha256');
  const sourceBytes = readInside(root, sourceMeta.path, 'missing_source');
  need(sha(sourceBytes) === sourceMeta.sha256, 'source_sha256_mismatch');
  let source;
  try { source = json(sourceBytes); } catch { throw new ContractError('invalid_source_json'); }
  const range = validateSource(source, experiment);

  const fixed = assertObject(experiment.fixed_conditions, 'invalid_fixed_conditions');
  assertKeys(fixed, ['guide_version', 'skill_version', 'kb_version', 'prompt_version', 'language_pair', 'model', 'slicing', 'notes'], 'invalid_fixed_conditions');
  for (const key of ['guide_version', 'skill_version', 'kb_version', 'prompt_version', 'language_pair', 'slicing', 'notes']) {
    need(nonempty(fixed[key]), `missing_fixed_condition:${key}`);
  }
  const model = assertObject(fixed.model, 'invalid_model_record');
  assertKeys(model, ['id', 'route', 'reasoning', 'unknown_fields'], 'invalid_model_record');
  need(model.id === null || nonempty(model.id), 'invalid_model_id');
  need(model.route === null || nonempty(model.route), 'invalid_model_route');
  need(model.reasoning === null || nonempty(model.reasoning), 'invalid_model_reasoning');
  assertStringArray(model.unknown_fields, 'invalid_model_unknown_fields');
  if (auth.model_calls_authorized) {
    const isolationMode = experiment.evaluation?.isolation?.mode;
    if (isolationMode === 'session') {
      // Visible configuration is recorded; unobservable route/backend details remain unknown.
      need(nonempty(model.id) && nonempty(model.reasoning), 'model_configuration_not_frozen');
      need(model.unknown_fields.every(field => ['route', 'backend', 'provider_route'].includes(field)), 'invalid_model_unknown_fields');
    } else {
      need(nonempty(model.id) && nonempty(model.route) && nonempty(model.reasoning) && model.unknown_fields.length === 0, 'model_configuration_not_frozen');
    }
  }

  need(Array.isArray(experiment.variants) && experiment.variants.length >= 2, 'invalid_variants');
  const variantIds = new Set();
  let baselines = 0;
  for (const variant of experiment.variants) {
    assertKeys(variant, ['id', 'role', 'description', 'mechanism'], 'invalid_variant');
    assertId(variant.id, 'invalid_variant_id');
    need(!variantIds.has(variant.id), 'duplicate_variant_id');
    variantIds.add(variant.id);
    need(['baseline', 'variant'].includes(variant.role), 'invalid_variant_role');
    if (variant.role === 'baseline') baselines++;
    need(nonempty(variant.description), 'missing_variant_description');
    assertObject(variant.mechanism, 'invalid_variant_mechanism');
    for (const [key, value] of Object.entries(variant.mechanism)) {
      need(['context', 'review', 'edit', 'voice_review', 'notes'].includes(key) && nonempty(value), 'invalid_variant_mechanism');
    }
  }
  need(baselines === 1, 'variant_baseline_count');

  need(Array.isArray(experiment.candidates) && experiment.candidates.length >= 2, 'invalid_candidates');
  const candidateIds = new Set();
  const candidates = new Map();
  for (const candidate of experiment.candidates) {
    assertKeys(candidate, ['id', 'task_id', 'variant_id', 'path', 'sha256', 'status', 'note'], 'invalid_candidate');
    assertId(candidate.id, 'invalid_candidate_id');
    assertId(candidate.task_id, 'invalid_candidate_task');
    need(!candidateIds.has(candidate.id), 'duplicate_candidate_id');
    candidateIds.add(candidate.id);
    if (candidate.variant_id !== null) {
      assertId(candidate.variant_id, 'invalid_candidate_variant');
      need(variantIds.has(candidate.variant_id), 'unknown_candidate_variant');
    }
    need(['ready', 'failed'].includes(candidate.status), 'invalid_candidate_status');
    need(nonempty(candidate.note), 'missing_candidate_note');
    if (candidate.status === 'failed') {
      need(candidate.path === null && candidate.sha256 === null, 'failed_candidate_must_not_have_artifact');
      continue;
    }
    need(isHash(candidate.sha256), `invalid_candidate_sha256:${candidate.id}`);
    const bytes = readInside(root, candidate.path, `missing_candidate:${candidate.id}`);
    need(sha(bytes) === candidate.sha256, `candidate_sha256_mismatch:${candidate.id}`);
    candidates.set(candidate.id, { ...parseCandidate(bytes, candidate.id, range, sourceBytes, sourceMeta.sha256), variant_id: candidate.variant_id });
  }

  need(Array.isArray(experiment.tasks) && experiment.tasks.length >= 1, 'invalid_tasks');
  const taskIds = new Set();
  const tasks = new Map();
  for (const task of experiment.tasks) {
    assertKeys(task, ['id', 'phase', 'candidate_ids', 'reviewers', 'expected_comparisons', 'dimensions', 'random_seed', 'anonymous', 'note'], 'invalid_task');
    assertId(task.id, 'invalid_task_id');
    need(!taskIds.has(task.id), 'duplicate_task_id');
    taskIds.add(task.id);
    need(['draft', 'final', 'other'].includes(task.phase), 'invalid_task_phase');
    assertStringArray(task.candidate_ids, 'invalid_task_candidates', { nonemptyArray: true, pattern: /^[A-Za-z0-9][A-Za-z0-9._-]{0,15}$/ });
    need(task.candidate_ids.length >= 2, 'task_requires_two_candidates');
    assertStringArray(task.reviewers, 'invalid_task_reviewers', { nonemptyArray: true, pattern: /^[A-Za-z0-9][A-Za-z0-9._-]{0,31}$/ });
    for (const id of task.candidate_ids) {
      need(candidateIds.has(id), `unknown_task_candidate:${id}`);
      const candidate = experiment.candidates.find(c => c.id === id);
      need(candidate.task_id === task.id, `candidate_task_mismatch:${id}`);
    }
    need(task.expected_comparisons === task.candidate_ids.length * (task.candidate_ids.length - 1) / 2, 'expected_comparisons_mismatch');
    assertStringArray(task.dimensions, 'invalid_task_dimensions', { nonemptyArray: true });
    for (const dimension of DIMENSIONS) need(task.dimensions.includes(dimension), `missing_dimension:${dimension}`);
    need(task.random_seed === null || (typeof task.random_seed === 'string' && /^[A-Za-z0-9._-]{6,128}$/.test(task.random_seed)), 'invalid_random_seed');
    need(task.anonymous === true, 'anonymous_display_required');
    need(nonempty(task.note), 'missing_task_note');
    tasks.set(task.id, task);
  }
  for (const candidate of experiment.candidates) need(taskIds.has(candidate.task_id), `unknown_candidate_task:${candidate.id}`);

  const evaluation = assertObject(experiment.evaluation, 'invalid_evaluation');
  assertKeys(evaluation, ['phases', 'dimensions', 'classifications', 'severities', 'confidences', 'reviewers', 'comparison_policy', 'isolation'], 'invalid_evaluation');
  need(JSON.stringify(evaluation.phases) === JSON.stringify(['chinese', 'bilingual']), 'invalid_evaluation_phases');
  assertStringArray(evaluation.dimensions, 'invalid_evaluation_dimensions', { nonemptyArray: true });
  for (const dimension of DIMENSIONS) need(evaluation.dimensions.includes(dimension), `missing_evaluation_dimension:${dimension}`);
  for (const [key, expected] of [['classifications', CLASSIFICATIONS], ['severities', SEVERITIES], ['confidences', CONFIDENCES]]) {
    assertStringArray(evaluation[key], `invalid_${key}`);
    for (const value of expected) need(evaluation[key].includes(value), `missing_${key}:${value}`);
  }
  const policy = assertObject(evaluation.comparison_policy, 'invalid_comparison_policy');
  assertKeys(policy, ['allow_tie', 'allow_insufficient_evidence'], 'invalid_comparison_policy');
  need(policy.allow_tie === true && policy.allow_insufficient_evidence === true, 'comparison_policy_missing_uncertainty');
  const isolation = assertObject(evaluation.isolation, 'invalid_evaluation_isolation');
  assertKeys(isolation, ['required', 'mode', 'source_hidden_in_chinese_pass', 'management_mapping_hidden', 'reviewers_isolated', 'network_isolated', 'git_history_hidden'], 'invalid_evaluation_isolation');
  need(isolation.required === true, 'isolation_required');
  need(['os_user', 'session'].includes(isolation.mode), 'invalid_isolation_mode');
  const strictIsolation = isolation.mode === 'os_user';
  for (const key of ['source_hidden_in_chinese_pass', 'management_mapping_hidden', 'reviewers_isolated']) {
    need(isolation[key] === true, `isolation_not_required:${key}`);
  }
  if (strictIsolation) {
    for (const key of ['network_isolated', 'git_history_hidden']) {
      need(isolation[key] === true, `isolation_not_required:${key}`);
    }
  } else {
    // Session-level declarations are procedural, not technically enforced.
    need(isolation.network_isolated === null, 'session_mode_must_not_claim_network_isolation');
    need(isolation.git_history_hidden === true || isolation.git_history_hidden === null, 'invalid_git_history_declaration');
  }

  need(Array.isArray(evaluation.reviewers) && evaluation.reviewers.length >= 1, 'invalid_reviewers');
  const reviewerIds = new Set();
  for (const reviewer of evaluation.reviewers) {
    assertKeys(reviewer, ['id', 'kind', 'model', 'separate_model_from_generator', 'same_model_disclosure', 'limitations'], 'invalid_reviewer');
    assertId(reviewer.id, 'invalid_reviewer_id');
    need(!reviewerIds.has(reviewer.id), 'duplicate_reviewer_id');
    reviewerIds.add(reviewer.id);
    need(reviewer.kind === 'independent_evaluator', 'invalid_reviewer_kind');
    need(reviewer.model === null || nonempty(reviewer.model), 'invalid_reviewer_model');
    need(reviewer.separate_model_from_generator === null || typeof reviewer.separate_model_from_generator === 'boolean', 'invalid_reviewer_separation');
    if (reviewer.separate_model_from_generator === false) need(nonempty(reviewer.same_model_disclosure), 'same_model_disclosure_required');
    if (reviewer.model === null) need(nonempty(reviewer.same_model_disclosure), 'unknown_reviewer_model_disclosure_required');
    assertStringArray(reviewer.limitations, 'invalid_reviewer_limitations');
  }
  for (const task of experiment.tasks) for (const id of task.reviewers) need(reviewerIds.has(id), `unknown_task_reviewer:${id}`);

  const execution = assertObject(experiment.execution, 'invalid_execution');
  assertKeys(execution, ['models', 'global_max_in_flight', 'local_low_capability_models', 'in_flight', 'model_calls_authorized'], 'invalid_execution');
  const sessionExecution = experiment.evaluation?.isolation?.mode === 'session';
  need(Array.isArray(execution.models) && execution.models.length >= 1 && (sessionExecution || execution.models.length <= 2), 'invalid_execution_model_count');
  const executionModelIds = new Set();
  for (const record of execution.models) {
    assertKeys(record, ['id', 'max_in_flight'], 'invalid_execution_model');
    assertId(record.id, 'invalid_execution_model_id');
    need(!executionModelIds.has(record.id), 'duplicate_execution_model_id');
    executionModelIds.add(record.id);
    need(Number.isInteger(record.max_in_flight) && record.max_in_flight >= 1 && (sessionExecution || record.max_in_flight <= 2), 'invalid_per_model_concurrency');
  }
  need(Number.isInteger(execution.global_max_in_flight) && execution.global_max_in_flight >= 1 && (sessionExecution || execution.global_max_in_flight <= 4), 'invalid_global_concurrency');
  need(execution.local_low_capability_models === false, 'local_low_capability_model_forbidden');
  need(execution.model_calls_authorized === auth.model_calls_authorized, 'execution_authorization_mismatch');
  need(Array.isArray(execution.in_flight), 'invalid_in_flight');
  need(execution.in_flight.length <= execution.global_max_in_flight, 'global_concurrency_exceeded');
  const perModel = new Map();
  const inFlightIds = new Set();
  for (const record of execution.in_flight) {
    assertKeys(record, ['id', 'model_id', 'role'], 'invalid_in_flight_task');
    assertId(record.id, 'invalid_in_flight_task_id');
    need(!inFlightIds.has(record.id), 'duplicate_in_flight_task_id');
    inFlightIds.add(record.id);
    need(executionModelIds.has(record.model_id), 'unknown_in_flight_model');
    need(['translation', 'review', 'edit', 'evaluation', 'regression', 'other'].includes(record.role), 'invalid_in_flight_role');
    const count = (perModel.get(record.model_id) ?? 0) + 1;
    perModel.set(record.model_id, count);
    const modelRecord = execution.models.find(m => m.id === record.model_id);
    need(count <= modelRecord.max_in_flight, 'per_model_concurrency_exceeded');
  }
  if (!execution.model_calls_authorized) need(execution.in_flight.length === 0, 'model_calls_not_authorized');

  const budget = assertObject(experiment.budget, 'invalid_budget');
  assertKeys(budget, ['model_calls', 'tokens', 'cost', 'currency', 'notes'], 'invalid_budget');
  const sessionBudget = experiment.evaluation?.isolation?.mode === 'session';
  need(sessionBudget
    ? (budget.model_calls === null || (Number.isInteger(budget.model_calls) && budget.model_calls >= 0))
    : (Number.isInteger(budget.model_calls) && budget.model_calls >= 0), 'invalid_budget_model_calls');
  need(budget.tokens === null || (Number.isInteger(budget.tokens) && budget.tokens >= 0), 'invalid_budget_tokens');
  need(budget.cost === null || (typeof budget.cost === 'number' && budget.cost >= 0), 'invalid_budget_cost');
  need(budget.currency === null || nonempty(budget.currency), 'invalid_budget_currency');
  need(nonempty(budget.notes), 'missing_budget_notes');
  if (!auth.model_calls_authorized) need(budget.model_calls === 0 || (sessionBudget && budget.model_calls === null), 'budget_calls_without_authorization');

  assertStringArray(experiment.stop_conditions, 'invalid_stop_conditions', { nonemptyArray: true });
  need(Array.isArray(experiment.failures), 'invalid_failures');
  const failureIds = new Set();
  for (const failure of experiment.failures) {
    assertKeys(failure, ['id', 'stage', 'reason', 'evidence'], 'invalid_failure');
    assertId(failure.id, 'invalid_failure_id');
    need(!failureIds.has(failure.id), 'duplicate_failure_id');
    failureIds.add(failure.id);
    need(nonempty(failure.stage) && nonempty(failure.reason), 'invalid_failure');
    need(failure.evidence === null || nonempty(failure.evidence), 'invalid_failure_evidence');
  }

  return {
    experiment,
    experimentBytes,
    experimentSha256: sha(experimentBytes),
    source,
    sourceBytes,
    sourceRows: range.ids.map(id => ({ id, text: source.paragraphs[idNumber(id)].t, heading: source.paragraphs[idNumber(id)].h })),
    range,
    candidates,
    tasks,
    reviewerIds
  };
}

function assertPackageMeta(meta, stage, task, range, sourceHash, dir) {
  assertKeys(meta, [
    'schema_version', 'experiment_id', 'task_id', 'stage', 'candidate_count', 'anonymous_ids',
    'display_order', 'candidate_hashes', 'paragraph_ids', 'source_sha256', 'files', 'package_sha256'
  ], 'invalid_package_metadata');
  need(meta.schema_version === SCHEMAS.anonymousPackage, 'unsupported_package_schema');
  need(meta.experiment_id === undefined || nonempty(meta.experiment_id), 'invalid_package_experiment');
  need(meta.task_id === task.id, 'package_task_mismatch');
  need(meta.stage === stage, 'package_stage_mismatch');
  need(meta.candidate_count === task.candidate_ids.length, 'package_candidate_count_mismatch');
  need(Array.isArray(meta.anonymous_ids) && meta.anonymous_ids.length === meta.candidate_count, 'invalid_anonymous_ids');
  need(new Set(meta.anonymous_ids).size === meta.anonymous_ids.length, 'duplicate_anonymous_ids');
  need(Array.isArray(meta.display_order) && meta.display_order.length === meta.anonymous_ids.length, 'invalid_display_order');
  need(JSON.stringify([...meta.display_order].sort()) === JSON.stringify([...meta.anonymous_ids].sort()), 'display_order_not_permutation');
  need(meta.candidate_hashes && typeof meta.candidate_hashes === 'object' && !Array.isArray(meta.candidate_hashes), 'invalid_package_candidate_hashes');
  need(Object.keys(meta.candidate_hashes).sort().join(',') === [...meta.anonymous_ids].sort().join(','), 'package_candidate_hashes_mismatch');
  for (const hash of Object.values(meta.candidate_hashes)) need(isHash(hash), 'invalid_package_candidate_hash');
  need(JSON.stringify(meta.paragraph_ids) === JSON.stringify(range.ids), 'package_paragraph_ids_mismatch');
  need(meta.source_sha256 === (stage === 'bilingual' ? sourceHash : null), 'package_source_binding_mismatch');
  assertKeys(meta.files, ['candidates_sha256', 'task_sha256', 'template_sha256', 'source_sha256'], 'invalid_package_files');
  for (const key of ['candidates_sha256', 'task_sha256', 'template_sha256']) need(isHash(meta.files[key]), `invalid_package_file_hash:${key}`);
  if (stage === 'chinese') need(meta.files.source_sha256 === null, 'chinese_package_must_not_bind_source_file');
  else need(isHash(meta.files.source_sha256), 'invalid_package_file_hash:source_sha256');
  const payload = {
    schema_version: meta.schema_version,
    experiment_id: meta.experiment_id,
    task_id: meta.task_id,
    stage: meta.stage,
    candidate_count: meta.candidate_count,
    anonymous_ids: meta.anonymous_ids,
    display_order: meta.display_order,
    candidate_hashes: meta.candidate_hashes,
    paragraph_ids: meta.paragraph_ids,
    source_sha256: meta.source_sha256,
    files: meta.files
  };
  need(canonicalSha256(payload) === meta.package_sha256, 'package_hash_mismatch');
  for (const [name, key] of [['candidates.json', 'candidates_sha256'], ['task.md', 'task_sha256'], ['review-template.json', 'template_sha256']]) {
    const path = join(dir, name);
    need(existsSync(path) && statSync(path).isFile(), `missing_package_file:${name}`);
    need(sha(readFileSync(path)) === meta.files[key], `package_file_hash_mismatch:${name}`);
  }
  if (stage === 'bilingual') {
    const path = join(dir, 'source.json');
    need(existsSync(path) && statSync(path).isFile(), 'missing_package_file:source.json');
    need(sha(readFileSync(path)) === meta.files.source_sha256, 'package_file_hash_mismatch:source.json');
  }
  return payload;
}

function loadRunState(root, experimentRef, runDir) {
  const experiment = experimentRef.experiment;
  const runRoot = resolveInside(root, runDir, 'run_dir_outside_workspace');
  need(existsSync(runRoot) && statSync(runRoot).isDirectory(), 'missing_run_dir');
  const statePath = join(runRoot, 'STATE.json');
  need(existsSync(statePath), 'missing_run_state');
  const state = json(readFileSync(statePath));
  assertKeys(state, ['schema_version', 'experiment_id', 'experiment_sha256', 'status', 'created_at', 'updated_at', 'tasks'], 'invalid_run_state');
  need(state.experiment_id === experiment.experiment_id, 'run_experiment_mismatch');
  need(state.experiment_sha256 === experimentRef.experimentSha256, 'experiment_changed_since_prepare');
  need(state.status !== 'incomplete', 'run_incomplete');
  need(Array.isArray(state.tasks) && state.tasks.length === experiment.tasks.length, 'run_tasks_mismatch');
  const byId = new Map();
  for (const record of state.tasks) {
    assertKeys(record, ['task_id', 'stage1_status', 'stage2_status', 'stage1_package_sha256', 'stage2_package_sha256'], 'invalid_run_task');
    const task = experiment.tasks.find(t => t.id === record.task_id);
    need(task, `unknown_run_task:${record.task_id}`);
    need(!byId.has(record.task_id), 'duplicate_run_task');
    need(['pending', 'ready', 'blocked'].includes(record.stage1_status), 'invalid_stage1_status');
    need(['locked', 'open', 'blocked'].includes(record.stage2_status), 'invalid_stage2_status');
    byId.set(record.task_id, record);
  }
  const tasks = new Map();
  for (const task of experiment.tasks) {
    const record = byId.get(task.id);
    const stage1Dir = join(runRoot, '10-evaluation', task.id, '01-chinese');
    const stage2Dir = join(runRoot, '10-evaluation', task.id, '02-bilingual');
    const stage1Meta = readPackageMeta(stage1Dir, 'chinese', task, experimentRef.range, experiment.source.sha256, experiment.experiment_id);
    need(record.stage1_package_sha256 === stage1Meta.meta.package_sha256, 'run_stage1_package_mismatch');
    let stage2Meta = null;
    if (record.stage2_status === 'open') {
      stage2Meta = readPackageMeta(stage2Dir, 'bilingual', task, experimentRef.range, experiment.source.sha256, experiment.experiment_id);
      need(record.stage2_package_sha256 === stage2Meta.meta.package_sha256, 'run_stage2_package_mismatch');
    }
    tasks.set(task.id, { task, record, stage1Dir, stage2Dir, stage1Meta, stage2Meta });
  }
  return { runRoot, state, tasks };
}

function readPackageMeta(dir, stage, task, range, sourceHash, experimentId) {
  need(existsSync(dir) && statSync(dir).isDirectory(), `missing_${stage}_package`);
  const metaPath = join(dir, 'metadata.json');
  need(existsSync(metaPath), `missing_${stage}_metadata`);
  const meta = json(readFileSync(metaPath));
  need(meta.experiment_id === experimentId, `package_experiment_mismatch:${stage}`);
  assertPackageMeta(meta, stage, task, range, sourceHash, dir);
  const files = listFiles(dir);
  need(files.includes('COMPLETE'), `incomplete_${stage}_package`);
  const candidates = json(readFileSync(join(dir, 'candidates.json')));
  need(Array.isArray(candidates) && candidates.length === task.candidate_ids.length, `invalid_${stage}_candidates`);
  const seen = new Set();
  for (const candidate of candidates) {
    assertKeys(candidate, ['anonymous_id', 'paragraphs'], `invalid_${stage}_candidate`);
    need(meta.anonymous_ids.includes(candidate.anonymous_id) && !seen.has(candidate.anonymous_id), `unknown_${stage}_candidate`);
    seen.add(candidate.anonymous_id);
    need(Array.isArray(candidate.paragraphs) && candidate.paragraphs.length === range.ids.length, `candidate_paragraph_count_mismatch:${stage}`);
    candidate.paragraphs.forEach((row, i) => {
      need(row && Object.keys(row).sort().join(',') === 'id,text' && row.id === range.ids[i]
        && nonempty(row.text), `candidate_paragraph_invalid:${stage}:${candidate.anonymous_id}:${range.ids[i]}`);
    });
    need(sha(Buffer.from(canonical(candidate.paragraphs))) === meta.candidate_hashes[candidate.anonymous_id], `package_candidate_hash_mismatch:${stage}:${candidate.anonymous_id}`);
  }
  return { meta, candidates, dir };
}

function validateRating(record, code) {
  assertKeys(record, ['rating', 'evidence', 'confidence'], code);
  need(Number.isInteger(record.rating) && record.rating >= 1 && record.rating <= 5, `${code}:invalid_rating`);
  need(nonempty(record.evidence), `${code}:missing_evidence`);
  need(CONFIDENCES.includes(record.confidence), `${code}:invalid_confidence`);
}

function validatePhase1(phase1, context) {
  const { meta, candidates, task, range } = context;
  assertKeys(phase1, ['frozen', 'frozen_at', 'read_complete', 'read_order', 'candidates', 'experience_notes', 'findings', 'limitations', 'frozen_sha256'], 'invalid_phase1');
  need(phase1.frozen === true, 'chinese_pass_not_frozen');
  need(isIsoDate(phase1.frozen_at), 'invalid_phase1_frozen_at');
  need(phase1.read_complete === true, 'chinese_pass_incomplete');
  need(JSON.stringify(phase1.read_order) === JSON.stringify(meta.display_order), 'chinese_read_order_mismatch');
  assertKeys(phase1.candidates, meta.anonymous_ids, 'invalid_phase1_candidates');
  for (const label of meta.anonymous_ids) {
    const record = phase1.candidates[label];
    assertKeys(record, ['read', 'paragraph_ids', ...CHINESE_DIMENSIONS, 'notes'], `invalid_phase1_candidate:${label}`);
    need(record.read === true, `chinese_candidate_not_read:${label}`);
    need(JSON.stringify(record.paragraph_ids) === JSON.stringify(range.ids), `chinese_coverage_mismatch:${label}`);
    for (const dimension of CHINESE_DIMENSIONS) validateRating(record[dimension], `phase1_rating:${label}:${dimension}`);
    need(nonempty(record.notes), `phase1_candidate_notes_missing:${label}`);
    const candidate = candidates.find(c => c.anonymous_id === label);
    // The Chinese pass has no source, so findings must not claim source errors.
    for (const finding of phase1.findings.filter(f => f.candidate === label)) {
      need(['possible_issue', 'valid_alternative', 'preference'].includes(finding.classification), `phase1_classification_invalid:${label}`);
      need(finding.severity === null, `phase1_severity_must_be_null:${label}`);
      need(finding.source_evidence === null, `phase1_source_evidence_forbidden:${label}`);
      need(candidate.paragraphs.some(p => containsAnchor(p.text, finding.target_anchor)), `phase1_target_anchor_missing:${label}:${finding.id}`);
    }
  }
  assertStringArray(phase1.experience_notes, 'invalid_experience_notes');
  assertStringArray(phase1.limitations, 'invalid_phase1_limitations');
  validateFindings(phase1.findings, { ...context, phase: 'chinese' });
  need(isHash(phase1.frozen_sha256), 'missing_phase1_frozen_sha256');
  const recomputed = canonicalSha256({ ...phase1, frozen_sha256: undefined });
  need(recomputed === phase1.frozen_sha256, 'phase1_frozen_hash_mismatch');
  return recomputed;
}

function validateFindings(findings, context) {
  const { phase, meta, candidates, sourceRows } = context;
  need(Array.isArray(findings), `invalid_findings:${phase}`);
  const seen = new Set();
  for (const finding of findings) {
    assertKeys(finding, FINDING_KEYS, `invalid_finding:${phase}`);
    assertId(finding.id, `invalid_finding_id:${phase}`);
    need(meta.anonymous_ids.includes(finding.candidate), `unknown_finding_candidate:${phase}`);
    assertStringArray(finding.paragraph_ids, `invalid_finding_paragraphs:${phase}`, { nonemptyArray: true, pattern: /^p\d{6}$/ });
    need(CLASSIFICATIONS.includes(finding.classification), `invalid_finding_classification:${phase}`);
    need(CATEGORIES.includes(finding.category), `invalid_finding_category:${phase}`);
    need(CONFIDENCES.includes(finding.confidence), `invalid_finding_confidence:${phase}`);
    need(nonempty(finding.reason) && nonempty(finding.root_cause_key), `invalid_finding_reason:${phase}`);
    need(/^[A-Za-z0-9._:-]{1,128}$/.test(finding.root_cause_key), `invalid_root_cause_key:${phase}`);
    const candidate = candidates.find(c => c.anonymous_id === finding.candidate);
    need(finding.paragraph_ids.every(id => candidate.paragraphs.some(p => p.id === id)), `finding_paragraph_out_of_scope:${phase}:${finding.id}`);
    const dedupe = `${finding.candidate}|${finding.root_cause_key}`;
    need(!seen.has(dedupe), `duplicate_root_cause:${phase}:${finding.candidate}:${finding.root_cause_key}`);
    seen.add(dedupe);
    if (phase === 'chinese') {
      need(finding.source_evidence === null, `chinese_source_evidence_forbidden:${finding.id}`);
      need(finding.severity === null, `chinese_severity_forbidden:${finding.id}`);
    } else {
      need(finding.source_evidence && typeof finding.source_evidence === 'object' && !Array.isArray(finding.source_evidence), `missing_source_evidence:${finding.id}`);
      assertKeys(finding.source_evidence, ['paragraph_id', 'quote'], `invalid_source_evidence:${finding.id}`);
      need(finding.paragraph_ids.includes(finding.source_evidence.paragraph_id), `source_evidence_paragraph_mismatch:${finding.id}`);
      need(nonempty(finding.source_evidence.quote), `missing_source_quote:${finding.id}`);
      const original = sourceText(sourceRows, finding.source_evidence.paragraph_id);
      need(original !== null && containsAnchor(original, finding.source_evidence.quote), `source_quote_not_found:${finding.id}`);
      if (finding.classification === 'error') {
        need(SEVERITIES.includes(finding.severity), `error_severity_required:${finding.id}`);
      } else {
        need(finding.severity === null, `non_error_severity_forbidden:${finding.id}`);
      }
    }
    need(nonempty(finding.target_anchor), `missing_target_anchor:${finding.id}`);
    need(candidate.paragraphs.some(p => finding.paragraph_ids.includes(p.id) && containsAnchor(p.text, finding.target_anchor)), `target_anchor_not_found:${finding.id}`);
  }
}

function validateDimensions(dimensions, context) {
  const { meta, task } = context;
  assertKeys(dimensions, meta.anonymous_ids, 'invalid_phase2_dimensions');
  for (const label of meta.anonymous_ids) {
    assertKeys(dimensions[label], task.dimensions, `invalid_dimension_set:${label}`);
    for (const dimension of task.dimensions) validateRating(dimensions[label][dimension], `phase2_rating:${label}:${dimension}`);
  }
}

function pairKey(left, right) {
  return [left, right].sort().join('|');
}

function validateComparisons(comparisons, context) {
  const { meta, task, candidates } = context;
  need(Array.isArray(comparisons) && comparisons.length === task.expected_comparisons, 'comparison_count_mismatch');
  const expected = new Set();
  for (let i = 0; i < task.candidate_ids.length; i++) {
    for (let j = i + 1; j < task.candidate_ids.length; j++) {
      expected.add(pairKey(meta.display_order[i], meta.display_order[j]));
    }
  }
  const seen = new Set();
  for (const comparison of comparisons) {
    assertKeys(comparison, ['left', 'right', 'preference', 'dimensions', 'rationale', 'evidence'], 'invalid_comparison');
    need(meta.anonymous_ids.includes(comparison.left) && meta.anonymous_ids.includes(comparison.right) && comparison.left !== comparison.right, 'invalid_comparison_pair');
    need(PREFERENCE_VALUES.includes(comparison.preference), 'invalid_comparison_preference');
    assertKeys(comparison.dimensions, task.dimensions, 'invalid_comparison_dimensions');
    for (const dimension of task.dimensions) need(PREFERENCE_VALUES.includes(comparison.dimensions[dimension]), `invalid_comparison_dimension:${dimension}`);
    need(nonempty(comparison.rationale), 'missing_comparison_rationale');
    need(Array.isArray(comparison.evidence), 'invalid_comparison_evidence');
    const key = pairKey(comparison.left, comparison.right);
    need(expected.has(key) && !seen.has(key), `comparison_pair_invalid_or_duplicate:${key}`);
    seen.add(key);
    for (const evidence of comparison.evidence) {
      assertKeys(evidence, ['candidate', 'paragraph_id', 'quote'], 'invalid_comparison_evidence');
      need([comparison.left, comparison.right].includes(evidence.candidate), 'comparison_evidence_candidate_mismatch');
      const candidate = candidates.find(c => c.anonymous_id === evidence.candidate);
      const row = candidate.paragraphs.find(p => p.id === evidence.paragraph_id);
      need(row && containsAnchor(row.text, evidence.quote), 'comparison_evidence_not_found');
    }
    if (['left', 'right'].includes(comparison.preference)) need(comparison.evidence.length > 0, 'comparison_evidence_required');
  }
  need(seen.size === expected.size, 'comparison_coverage_incomplete');
}

function validateIsolation(isolation, stage, experimentMode) {
  need(['os_user', 'session'].includes(experimentMode), 'invalid_isolation_mode');
  assertKeys(isolation, [
    'separate_process_or_session', 'source_hidden_in_chinese_pass', 'management_mapping_hidden',
    'other_reviewers_hidden', 'generation_logs_hidden', 'historical_scores_hidden',
    'network_access', 'probe_verdict', 'limitations'
  ], 'invalid_review_isolation');
  need(isolation.separate_process_or_session === true, 'reviewer_not_separate_process');
  need(isolation.source_hidden_in_chinese_pass === true, 'source_not_hidden_in_chinese_pass');
  need(isolation.management_mapping_hidden === true, 'mapping_not_hidden');
  need(isolation.other_reviewers_hidden === true, 'other_reviewers_not_hidden');
  need(isolation.generation_logs_hidden === true, 'generation_logs_not_hidden');
  need(isolation.historical_scores_hidden === true, 'historical_scores_not_hidden');
  const strictIsolation = experimentMode === 'os_user';
  if (strictIsolation) {
    need(isolation.network_access === false, 'network_access_not_disabled');
    need(['passed', 'not_run'].includes(isolation.probe_verdict), 'invalid_probe_verdict');
    if (stage === 'bilingual') need(isolation.probe_verdict === 'passed', 'isolation_probe_not_passed');
  } else {
    need(isolation.network_access === null, 'session_mode_must_not_claim_network_access');
    need(isolation.probe_verdict === 'not_run', 'session_mode_must_not_claim_probe_passed');
  }
  assertStringArray(isolation.limitations, 'invalid_isolation_limitations');
  if (!strictIsolation) need(isolation.limitations.length > 0, 'session_mode_limitations_required');
}

export function validateReview(root, experimentRef, experimentSha256, runDir, reviewBytes, { stage1Only = false } = {}) {
  let review;
  try { review = json(reviewBytes); } catch { throw new ContractError('invalid_review_json'); }
  assertKeys(review, [
    'schema_version', 'review_id', 'experiment_id', 'task_id', 'reviewer_id', 'created_at',
    'anonymization', 'isolation', 'phase1', 'phase2', 'limitations', 'extensions'
  ], 'invalid_review');
  need(review.schema_version === SCHEMAS.review, 'unsupported_review_schema');
  assertId(review.review_id, 'invalid_review_id');
  need(review.experiment_id === experimentRef.experiment.experiment_id, 'review_experiment_mismatch');
  const task = experimentRef.tasks.get(review.task_id);
  need(task, 'review_task_unknown');
  need(task.reviewers.includes(review.reviewer_id), 'reviewer_not_authorized_for_task');
  need(isIsoDate(review.created_at), 'invalid_review_created_at');
  need(review.extensions === undefined || (typeof review.extensions === 'object' && !Array.isArray(review.extensions)), 'invalid_review_extensions');
  assertStringArray(review.limitations, 'invalid_review_limitations');
  validateIsolation(review.isolation, stage1Only ? 'chinese' : 'bilingual', experimentRef.experiment.evaluation.isolation.mode);

  const run = loadRunState(root, { ...experimentRef, experimentSha256 }, runDir);
  const taskRun = run.tasks.get(task.id);
  need(taskRun, 'missing_task_run');
  const anonymization = review.anonymization;
  assertKeys(anonymization, ['stage1_package_sha256', 'stage2_package_sha256', 'anonymous_ids', 'display_order', 'candidate_hashes'], 'invalid_anonymization');
  need(anonymization.stage1_package_sha256 === taskRun.stage1Meta.meta.package_sha256, 'stage1_package_binding_mismatch');
  need(JSON.stringify(anonymization.anonymous_ids) === JSON.stringify(taskRun.stage1Meta.meta.anonymous_ids), 'anonymous_ids_mismatch');
  need(JSON.stringify(anonymization.display_order) === JSON.stringify(taskRun.stage1Meta.meta.display_order), 'display_order_mismatch');
  need(canonical(anonymization.candidate_hashes) === canonical(taskRun.stage1Meta.meta.candidate_hashes), 'candidate_hashes_mismatch');

  const context = {
    meta: taskRun.stage1Meta.meta,
    candidates: taskRun.stage1Meta.candidates,
    task,
    range: experimentRef.range,
    sourceRows: experimentRef.sourceRows
  };
  const phase1Hash = validatePhase1(review.phase1, context);

  if (stage1Only) {
    need(review.phase2 === null || review.phase2 === undefined, 'phase2_present_in_stage1_review');
    return {
      ok: true,
      scope: 'Stage-one Chinese review only; no source was available to the reviewer and no bilingual claims are validated.',
      experiment_id: review.experiment_id,
      task_id: review.task_id,
      reviewer_id: review.reviewer_id,
      stage1_package_sha256: taskRun.stage1Meta.meta.package_sha256,
      phase1_frozen_sha256: phase1Hash,
      coverage: { candidates: taskRun.stage1Meta.meta.candidate_count, paragraphs: experimentRef.range.ids.length }
    };
  }

  need(taskRun.stage2Meta, 'stage2_not_open');
  need(anonymization.stage2_package_sha256 === taskRun.stage2Meta.meta.package_sha256, 'stage2_package_binding_mismatch');
  const phase2 = review.phase2;
  assertKeys(phase2, ['started_at', 'source_sha256', 'stage1_frozen_sha256', 'coverage', 'findings', 'dimensions', 'comparisons', 'limitations'], 'invalid_phase2');
  need(isIsoDate(phase2.started_at), 'invalid_phase2_started_at');
  need(phase2.source_sha256 === experimentRef.experiment.source.sha256, 'phase2_source_hash_mismatch');
  need(phase2.stage1_frozen_sha256 === phase1Hash, 'phase2_stage1_binding_mismatch');
  assertKeys(phase2.coverage, ['method', 'candidates'], 'invalid_phase2_coverage');
  need(nonempty(phase2.coverage.method), 'missing_coverage_method');
  assertKeys(phase2.coverage.candidates, taskRun.stage2Meta.meta.anonymous_ids, 'invalid_phase2_coverage_candidates');
  for (const label of taskRun.stage2Meta.meta.anonymous_ids) {
    const coverage = phase2.coverage.candidates[label];
    assertKeys(coverage, ['reviewed_ids', 'unreviewed_ids'], `invalid_phase2_coverage:${label}`);
    need(JSON.stringify(coverage.reviewed_ids) === JSON.stringify(experimentRef.range.ids), `bilingual_coverage_incomplete:${label}`);
    need(Array.isArray(coverage.unreviewed_ids) && coverage.unreviewed_ids.length === 0, `bilingual_coverage_gap:${label}`);
  }
  validateFindings(phase2.findings, {
    ...context,
    meta: taskRun.stage2Meta.meta,
    candidates: taskRun.stage2Meta.candidates,
    phase: 'bilingual'
  });
  validateDimensions(phase2.dimensions, { meta: taskRun.stage2Meta.meta, task });
  validateComparisons(phase2.comparisons, {
    meta: taskRun.stage2Meta.meta,
    task,
    candidates: taskRun.stage2Meta.candidates
  });
  assertStringArray(phase2.limitations, 'invalid_phase2_limitations');

  return {
    ok: true,
    scope: 'Programmatic contract validation only; coverage is declarative, not proof of cognitive reading, semantic correctness or professional acceptance.',
    experiment_id: review.experiment_id,
    task_id: review.task_id,
    reviewer_id: review.reviewer_id,
    stage1_package_sha256: taskRun.stage1Meta.meta.package_sha256,
    stage2_package_sha256: taskRun.stage2Meta.meta.package_sha256,
    phase1_frozen_sha256: phase1Hash,
    coverage: {
      candidates: taskRun.stage2Meta.meta.candidate_count,
      paragraphs: experimentRef.range.ids.length,
      comparisons: phase2.comparisons.length
    }
  };
}

export function validateReviewFile(root, experimentRef, experimentSha256, runDir, reviewPath, options = {}) {
  const bytes = readInside(root, reviewPath);
  return { bytes, result: validateReview(root, experimentRef, experimentSha256, runDir, bytes, options) };
}

export function loadPreparedRun(root, experimentRef, experimentSha256, runDir) {
  return loadRunState(root, { ...experimentRef, experimentSha256 }, runDir);
}

export const anonymousCandidateHash = paragraphs => sha(Buffer.from(canonical(paragraphs)));
export { canonical };

if (isCli(import.meta.url)) {
  try {
    const args = process.argv.slice(2);
    need(args.length === 4 || (args.length === 5 && args[4] === '--stage1'), 'usage');
    const [rootArg, experimentPath, runDir, reviewPath] = args;
    const root = workspace(rootArg);
    const experimentRef = validateExperiment(root, experimentPath);
    const experimentSha256 = experimentRef.experimentSha256;
    const { result } = validateReviewFile(root, experimentRef, experimentSha256, runDir, reviewPath, { stage1Only: args[4] === '--stage1' });
    console.log(encoded(result));
    process.exitCode = 0;
  } catch (e) {
    console.error(`validate-review: ${errorCode(e)}; usage: node validate-review.mjs WORKSPACE EXPERIMENT_JSON RUN_DIR REVIEW_JSON [--stage1]`);
    process.exitCode = e instanceof ContractError && e.message !== 'usage' ? 1 : 2;
  }
}
