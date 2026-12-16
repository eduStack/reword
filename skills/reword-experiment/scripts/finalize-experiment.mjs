import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { encoded, json, sha, workspace } from '../../reword-translation/scripts/work-status.mjs';
import {
  SCHEMAS,
  errorCode,
  isCli,
  isContractError,
  isHash,
  isIsoDate,
  loadPreparedRun,
  need,
  nonempty,
  readInside,
  resolveInside,
  validateExperiment,
  validateReview,
  verifyFileRef
} from '../../reword-evaluation/scripts/validate-review.mjs';
import {
  deriveDisplayOrderForTask,
  deriveLabelsForTask
} from './prepare-experiment.mjs';

export const RESULT_SCHEMA = 'reword-result/1.0';
export const VERIFICATION_SCHEMA = 'reword-verification/1.0';
export const AUDIT_SCHEMA = 'reword-unblinding-audit/1.0';
export const RUN_METRICS_SCHEMA = 'reword-run-metrics/1.0';
export const CHANGE_METRICS_SCHEMA = 'reword-change-metrics/1.0';
const PROBE_SCHEMA = 'reword-isolation-probe/1.0';
const IDENTITY_MAP_SCHEMA = 'reword-identity-map/1.0';
const UNLOCK_SCHEMA = 'reword-stage2-unlock/1.0';
const REQUIRED_PROBE_CHECKS = [
  'stage_read',
  'stage_read_only',
  'report_write',
  'secret_source_denied',
  'management_mapping_denied',
  'git_history_denied',
  'network_no_external_interface'
];

function isoNow() { return new Date().toISOString(); }
function assertKeys(value, allowed, code) {
  need(value && typeof value === 'object' && !Array.isArray(value), code);
  for (const key of Object.keys(value)) need(allowed.includes(key), `${code}:unknown_key_${key}`);
}
function assertStringArray(value, code, { nonemptyArray = false } = {}) {
  need(Array.isArray(value) && (!nonemptyArray || value.length), code);
  need(value.every(s => nonempty(s)), code);
}
function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}
function sumKnown(records, key) {
  const values = records.map(r => r[key]).filter(v => v !== null && v !== undefined);
  const unknown = records.length - values.length;
  return { value: values.length ? values.reduce((a, b) => a + b, 0) : null, unknown };
}

function validateProbe(probe, { requireActual }) {
  assertKeys(probe, ['schema_version', 'synthetic', 'verdict', 'identity_separation', 'network_isolated', 'environment', 'checks', 'scope', 'created_at'], 'invalid_isolation_probe');
  need(probe.schema_version === PROBE_SCHEMA, 'unsupported_probe_schema');
  need(typeof probe.synthetic === 'boolean', 'invalid_probe_synthetic_flag');
  need(probe.verdict === 'passed', 'isolation_probe_not_passed');
  need(probe.identity_separation === true, 'isolation_identity_separation_missing');
  need(probe.network_isolated === true, 'isolation_network_missing');
  need(isIsoDate(probe.created_at), 'invalid_probe_created_at');
  need(nonempty(probe.scope), 'missing_probe_scope');
  assertKeys(probe.environment, ['platform', 'node', 'parent_uid', 'parent_euid', 'child_uid', 'child_euid', 'unshare_available', 'setpriv_available', 'network_namespace'], 'invalid_probe_environment');
  need(probe.environment.network_namespace === true, 'probe_network_namespace_missing');
  need(Number.isInteger(probe.environment.child_uid) && Number.isInteger(probe.environment.child_euid), 'invalid_probe_child_identity');
  need(probe.environment.child_uid !== probe.environment.parent_uid, 'probe_identity_not_separated');
  need(Array.isArray(probe.checks), 'invalid_probe_checks');
  const checks = new Map();
  for (const check of probe.checks) {
    assertKeys(check, ['id', 'ok', 'expected', 'detail'], 'invalid_probe_check');
    need(nonempty(check.id) && typeof check.ok === 'boolean' && nonempty(check.expected), 'invalid_probe_check');
    need(check.detail === null || nonempty(check.detail), 'invalid_probe_check_detail');
    checks.set(check.id, check);
  }
  for (const id of REQUIRED_PROBE_CHECKS) need(checks.get(id)?.ok === true, `probe_check_failed:${id}`);
  if (probe.identity_separation) need(checks.get('parent_env_denied')?.ok === true, 'probe_check_failed:parent_env_denied');
  if (requireActual) need(probe.synthetic === false, 'synthetic_probe_cannot_verify_model_run');
  return {
    synthetic: probe.synthetic,
    verdict: probe.verdict,
    identity_separation: probe.identity_separation,
    network_isolated: probe.network_isolated,
    checks_passed: [...checks.values()].filter(c => c.ok).map(c => c.id).sort(),
    scope: probe.scope
  };
}

function validateIdentityMap(root, map, experimentRef, task, stage1Meta) {
  assertKeys(map, ['schema_version', 'experiment_id', 'task_id', 'seed', 'created_at', 'display_order', 'candidates', 'package_sha256'], 'invalid_identity_map');
  need(map.schema_version === IDENTITY_MAP_SCHEMA, 'unsupported_identity_map_schema');
  need(map.experiment_id === experimentRef.experiment.experiment_id, 'identity_map_experiment_mismatch');
  need(map.task_id === task.id, 'identity_map_task_mismatch');
  need(nonempty(map.seed) && /^[A-Za-z0-9._-]{6,128}$/.test(map.seed), 'invalid_identity_map_seed');
  need(isIsoDate(map.created_at), 'invalid_identity_map_created_at');
  need(map.package_sha256 === stage1Meta.meta.package_sha256, 'identity_map_package_mismatch');
  need(Array.isArray(map.candidates) && map.candidates.length === task.candidate_ids.length, 'identity_map_candidate_count');
  need(Array.isArray(map.display_order) && map.display_order.length === map.candidates.length, 'identity_map_display_order');
  const seenAnonymous = new Set(), seenCandidate = new Set();
  const byCandidate = new Map();
  for (const entry of map.candidates) {
    assertKeys(entry, ['anonymous_id', 'candidate_id', 'anonymous_sha256', 'candidate_sha256', 'path', 'variant_id'], 'invalid_identity_entry');
    need(task.candidate_ids.includes(entry.candidate_id), 'identity_map_unknown_candidate');
    need(!seenCandidate.has(entry.candidate_id) && !seenAnonymous.has(entry.anonymous_id), 'identity_map_not_one_to_one');
    seenCandidate.add(entry.candidate_id); seenAnonymous.add(entry.anonymous_id); byCandidate.set(entry.candidate_id, entry);
    const experimentCandidate = experimentRef.experiment.candidates.find(c => c.id === entry.candidate_id);
    need(experimentCandidate && experimentCandidate.status === 'ready', 'identity_map_candidate_not_ready');
    need(entry.candidate_sha256 === experimentCandidate.sha256, 'identity_map_candidate_hash_mismatch');
    need(entry.path === experimentCandidate.path, 'identity_map_candidate_path_mismatch');
    need(entry.variant_id === experimentCandidate.variant_id, 'identity_map_variant_mismatch');
    need(entry.anonymous_sha256 === stage1Meta.meta.candidate_hashes[entry.anonymous_id], 'identity_map_anonymous_hash_mismatch');
    need(isHash(entry.anonymous_sha256) && isHash(entry.candidate_sha256), 'identity_map_invalid_hash');
  }
  need(seenAnonymous.size === stage1Meta.meta.anonymous_ids.length, 'identity_map_anonymous_count');
  for (const label of stage1Meta.meta.anonymous_ids) need(seenAnonymous.has(label), 'identity_map_missing_anonymous_id');
  const derived = deriveLabelsForTask(map.seed, task);
  for (const candidateId of task.candidate_ids) {
    need(derived[candidateId] === byCandidate.get(candidateId).anonymous_id, 'identity_map_label_not_reproducible');
  }
  const derivedOrder = deriveDisplayOrderForTask(map.seed, task);
  need(JSON.stringify(derivedOrder) === JSON.stringify(map.display_order), 'identity_map_order_not_reproducible');
  need(JSON.stringify(map.display_order) === JSON.stringify(stage1Meta.meta.display_order), 'identity_map_package_order_mismatch');
  return { map, byCandidate, anonymousToCandidate: new Map([...byCandidate.values()].map(e => [e.anonymous_id, e.candidate_id])) };
}

function validateUnlock(root, runDir, task, reviewerId, validation) {
  const path = `00-management/unlocks/${task.id}/${reviewerId}.json`;
  const bytes = readInside(root, join(runDir, path), 'missing_stage2_unlock');
  const unlock = json(bytes);
  assertKeys(unlock, ['schema_version', 'experiment_id', 'task_id', 'reviewer_id', 'stage1_review_sha256', 'phase1_frozen_sha256', 'stage1_package_sha256', 'unlocked_at'], 'invalid_stage2_unlock');
  need(unlock.schema_version === UNLOCK_SCHEMA, 'unsupported_unlock_schema');
  need(unlock.experiment_id === validation.experiment_id, 'unlock_experiment_mismatch');
  need(unlock.task_id === task.id && unlock.reviewer_id === reviewerId, 'unlock_identity_mismatch');
  need(unlock.phase1_frozen_sha256 === validation.phase1_frozen_sha256, 'unlock_phase1_mismatch');
  need(unlock.stage1_package_sha256 === validation.stage1_package_sha256, 'unlock_stage1_package_mismatch');
  need(isHash(unlock.stage1_review_sha256) && isIsoDate(unlock.unlocked_at), 'invalid_unlock_record');
  const frozenPath = `00-management/stage1-reviews/${task.id}/${reviewerId}.json`;
  const frozenBytes = readInside(root, join(runDir, frozenPath), 'missing_frozen_stage1_review');
  need(sha(frozenBytes) === unlock.stage1_review_sha256, 'frozen_stage1_review_hash_mismatch');
  const frozen = json(frozenBytes);
  need(frozen.phase1?.frozen_sha256 === validation.phase1_frozen_sha256, 'frozen_stage1_review_changed');
  return { path, sha256: sha(bytes), unlock, frozen_path: frozenPath, frozen_sha256: sha(frozenBytes) };
}

function validateRunMetrics(root, ref, experimentId) {
  if (!ref) return null;
  const bytes = verifyFileRef(root, ref, 'invalid_run_metrics_ref');
  const metrics = json(bytes);
  assertKeys(metrics, ['schema_version', 'experiment_id', 'calls'], 'invalid_run_metrics');
  need(metrics.schema_version === RUN_METRICS_SCHEMA, 'unsupported_run_metrics_schema');
  need(metrics.experiment_id === experimentId, 'run_metrics_experiment_mismatch');
  need(Array.isArray(metrics.calls), 'invalid_run_metrics_calls');
  const currencies = new Set();
  for (const call of metrics.calls) {
    assertKeys(call, ['id', 'task_id', 'candidate_id', 'role', 'model', 'tokens_in', 'tokens_out', 'cost', 'currency', 'duration_ms', 'status', 'note'], 'invalid_run_metric_call');
    need(nonempty(call.id) && nonempty(call.task_id) && nonempty(call.role), 'invalid_run_metric_call');
    need(['completed', 'failed'].includes(call.status), 'invalid_run_metric_status');
    for (const key of ['tokens_in', 'tokens_out', 'duration_ms']) need(call[key] === null || (Number.isInteger(call[key]) && call[key] >= 0), `invalid_run_metric:${key}`);
    need(call.cost === null || (typeof call.cost === 'number' && call.cost >= 0), 'invalid_run_metric:cost');
    need(call.currency === null || nonempty(call.currency), 'invalid_run_metric:currency');
    if (call.cost !== null) currencies.add(call.currency);
    need(call.note === null || nonempty(call.note), 'invalid_run_metric:note');
  }
  need(currencies.size <= 1, 'run_metrics_currency_mismatch');
  return metrics;
}

function validateChanges(root, ref, experimentId) {
  if (!ref) return null;
  const bytes = verifyFileRef(root, ref, 'invalid_change_metrics_ref');
  const changes = json(bytes);
  assertKeys(changes, ['schema_version', 'experiment_id', 'tasks'], 'invalid_change_metrics');
  need(changes.schema_version === CHANGE_METRICS_SCHEMA, 'unsupported_change_metrics_schema');
  need(changes.experiment_id === experimentId, 'change_metrics_experiment_mismatch');
  need(Array.isArray(changes.tasks), 'invalid_change_metrics_tasks');
  for (const task of changes.tasks) {
    assertKeys(task, ['task_id', 'candidate_id', 'changed_paragraph_ids', 'unchanged_paragraph_ids', 'revision_benefits', 'residual_issues', 'new_defects'], 'invalid_change_task');
    need(nonempty(task.task_id) && nonempty(task.candidate_id), 'invalid_change_task');
    assertStringArray(task.changed_paragraph_ids, 'invalid_changed_paragraph_ids');
    assertStringArray(task.unchanged_paragraph_ids, 'invalid_unchanged_paragraph_ids');
    need(task.revision_benefits === null || Array.isArray(task.revision_benefits), 'invalid_revision_benefits');
    need(task.residual_issues === null || Array.isArray(task.residual_issues), 'invalid_residual_issues');
    need(task.new_defects === null || Array.isArray(task.new_defects), 'invalid_new_defects');
  }
  return changes;
}

function aggregateCosts(metrics) {
  if (!metrics) {
    return {
      source: 'unknown',
      calls_total: null, calls_completed: null, calls_failed: null,
      tokens_in: null, tokens_out: null, cost: null, currency: null, duration_ms: null,
      note: 'No run metrics were supplied; values are not estimated.'
    };
  }
  const completed = metrics.calls.filter(c => c.status === 'completed');
  const failed = metrics.calls.filter(c => c.status === 'failed');
  const tokensIn = sumKnown(metrics.calls, 'tokens_in');
  const tokensOut = sumKnown(metrics.calls, 'tokens_out');
  const cost = sumKnown(metrics.calls, 'cost');
  const duration = sumKnown(metrics.calls, 'duration_ms');
  const currency = metrics.calls.find(c => c.currency !== null)?.currency ?? null;
  return {
    source: 'operator_supplied',
    calls_total: metrics.calls.length,
    calls_completed: completed.length,
    calls_failed: failed.length,
    tokens_in: tokensIn.value,
    tokens_in_unknown_calls: tokensIn.unknown,
    tokens_out: tokensOut.value,
    tokens_out_unknown_calls: tokensOut.unknown,
    cost: cost.value,
    cost_unknown_calls: cost.unknown,
    currency,
    duration_ms: duration.value,
    duration_unknown_calls: duration.unknown,
    note: 'Only operator-supplied values are summed; unknown values are counted, never estimated.'
  };
}

function aggregateReviewData(experimentRef, run, reviewEntries, mappings) {
  const tasks = [];
  for (const task of experimentRef.experiment.tasks) {
    const mapping = mappings.get(task.id);
    const entries = reviewEntries.filter(e => e.task_id === task.id);
    const reviewByReviewer = new Map(entries.map(e => [e.reviewer_id, e]));
    const candidates = new Map();
    for (const candidateId of task.candidate_ids) {
      candidates.set(candidateId, {
        candidate_id: candidateId,
        errors: { total: 0, Critical: 0, Major: 0, Minor: 0, by_category: {} },
        possible_issues: 0,
        valid_alternatives: 0,
        preferences: 0,
        dimensions: {},
        reviewer_error_counts: {},
        root_causes: []
      });
    }
    for (const dimension of task.dimensions) {
      for (const candidateId of task.candidate_ids) {
        candidates.get(candidateId).dimensions[dimension] = { values: [], by_reviewer: {} };
      }
    }
    for (const entry of entries) {
      for (const finding of entry.review.phase2.findings) {
        const candidateId = mapping.anonymousToCandidate.get(finding.candidate);
        const record = candidates.get(candidateId);
        if (finding.classification === 'error') {
          record.errors.total++;
          record.errors[finding.severity]++;
          record.errors.by_category[finding.category] = (record.errors.by_category[finding.category] ?? 0) + 1;
          record.reviewer_error_counts[entry.reviewer_alias] = (record.reviewer_error_counts[entry.reviewer_alias] ?? 0) + 1;
          record.root_causes.push({
            reviewer: entry.reviewer_alias,
            root_cause_key: finding.root_cause_key,
            paragraph_ids: finding.paragraph_ids,
            severity: finding.severity,
            category: finding.category
          });
        } else if (finding.classification === 'possible_issue') record.possible_issues++;
        else if (finding.classification === 'valid_alternative') record.valid_alternatives++;
        else if (finding.classification === 'preference') record.preferences++;
      }
      for (const label of entry.review.anonymization.anonymous_ids) {
        const candidateId = mapping.anonymousToCandidate.get(label);
        for (const dimension of task.dimensions) {
          const rating = entry.review.phase2.dimensions[label][dimension].rating;
          candidates.get(candidateId).dimensions[dimension].values.push(rating);
          candidates.get(candidateId).dimensions[dimension].by_reviewer[entry.reviewer_alias] = rating;
        }
      }
    }
    const groupRecords = [...candidates.values()].map(record => {
      const dimensions = {};
      for (const dimension of task.dimensions) {
        const values = record.dimensions[dimension].values;
        dimensions[dimension] = {
          n: values.length,
          median: median(values),
          min: values.length ? Math.min(...values) : null,
          max: values.length ? Math.max(...values) : null,
          by_reviewer: record.dimensions[dimension].by_reviewer
        };
      }
      const rootCauseCounts = new Map();
      for (const item of record.root_causes) rootCauseCounts.set(item.root_cause_key, (rootCauseCounts.get(item.root_cause_key) ?? 0) + 1);
      const crossReviewer = [...rootCauseCounts.values()].filter(count => count > 1).length;
      return {
        candidate_id: record.candidate_id,
        errors: {
          total: record.errors.total,
          Critical: record.errors.Critical,
          Major: record.errors.Major,
          Minor: record.errors.Minor,
          by_category: record.errors.by_category
        },
        possible_issues: record.possible_issues,
        valid_alternatives: record.valid_alternatives,
        preferences: record.preferences,
        dimensions,
        cross_reviewer_confirmed_root_causes: crossReviewer,
        single_reviewer_root_causes: rootCauseCounts.size - crossReviewer,
        reviewer_error_counts: record.reviewer_error_counts,
        root_causes: record.root_causes.map(item => ({
          ...item,
          root_cause_key: `rc_${sha(Buffer.from(item.root_cause_key)).slice(0, 12)}`
        }))
      };
    });

    const comparisons = [];
    const pairMap = new Map();
    for (const entry of entries) {
      for (const comparison of entry.review.phase2.comparisons) {
        const leftId = mapping.anonymousToCandidate.get(comparison.left);
        const rightId = mapping.anonymousToCandidate.get(comparison.right);
        const [firstId, secondId] = [leftId, rightId].sort();
        const key = `${firstId}|${secondId}`;
        if (!pairMap.has(key)) pairMap.set(key, {
          pair: [firstId, secondId],
          outcomes: Object.fromEntries(task.candidate_ids.map(id => [id, 0])),
          tie: 0,
          insufficient_evidence: 0,
          votes: []
        });
        const pair = pairMap.get(key);
        const preference = comparison.preference === 'left' ? leftId
          : comparison.preference === 'right' ? rightId
            : comparison.preference;
        if (preference === 'tie') pair.tie++;
        else if (preference === 'insufficient_evidence') pair.insufficient_evidence++;
        else pair.outcomes[preference]++;
        pair.votes.push({ reviewer: entry.reviewer_alias, preference, rationale: comparison.rationale });
      }
    }
    for (const pair of pairMap.values()) {
      const outcomes = [...task.candidate_ids.filter(id => pair.outcomes[id] > 0).map(id => `${id}:${pair.outcomes[id]}`)].join(',');
      const distinct = pair.votes.map(v => v.preference).filter((v, i, a) => a.indexOf(v) === i);
      comparisons.push({
        ...pair,
        votes: pair.votes.map(vote => ({ reviewer: vote.reviewer, preference: vote.preference })),
        outcomes_text: outcomes || 'none',
        disagreement: distinct.length > 1
      });
    }

    tasks.push({
      task_id: task.id,
      phase: task.phase,
      candidate_ids: task.candidate_ids,
      reviewer_count: entries.length,
      candidates: groupRecords,
      comparisons
    });
  }
  return tasks;
}

function containsPrivateToken(text, token) {
  if (!nonempty(token)) return false;
  if (token.includes('/') || token.includes('\\') || token.length >= 24) return text.includes(token);
  const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^A-Za-z0-9._-])${escaped}([^A-Za-z0-9._-]|$)`).test(text);
}
function publicSafetyCheck(resultJson, summary, privateTokens) {
  const text = resultJson + '\n' + summary;
  for (const token of privateTokens) need(!containsPrivateToken(text, token), `public_output_contains_private_token:${token}`);
  for (const forbidden of ['00-management', 'identity-maps', 'stage1-reviews', 'unlocks/', 'reviewer_id']) {
    need(!text.includes(forbidden), `public_output_contains_private_marker:${forbidden}`);
  }
}

const DIMENSION_LABELS = {
  fidelity: '忠实度',
  completeness: '完整性',
  literary_quality: '中文文学性',
  author_voice: '作者声音',
  character_voice: '人物声音',
  narrative_rhythm: '叙事节奏',
  chapter_coherence: '章节连贯'
};
function summaryMarkdown(experimentRef, tasks, costs, failures, verification, changes) {
  const experiment = experimentRef.experiment;
  const lines = [
    `# ${experiment.experiment_id} · 实验结果摘要`,
    '',
    `状态：finalized（程序化解盲与统计完成，等待负责人验收）`,
    '',
    '## 研究问题',
    '',
    experiment.hypothesis,
    '',
    '## 范围与核验',
    '',
    `- 底本：作品 ${experiment.source.work_id}，段落 ${experiment.source.first_id}–${experiment.source.last_id}（${experiment.source.paragraph_count} 段）。`,
    `- 任务数：${experiment.tasks.length}；评价者数：${experiment.evaluation.reviewers.length}；隔离结论：${verification.isolation.verdict}${verification.isolation.claim === 'not_claimed' ? '（流程级声明，未做技术隔离/探针，不声称 OS 或网络隔离）' : ''}（${verification.isolation.scope}）。`,
    `- 模型调用授权：${experiment.authorization.model_calls_authorized ? '是' : '否'}；实验计量记录：${costs.source === 'unknown' ? '未知，不估造' : '由运行计量文件提供'}。`,
    `- 程序校验：${verification.reviews.validated}/${verification.reviews.expected} 份评价报告通过；匿名映射复算：${verification.unblinding.mapping_verified ? '通过' : '失败'}。`,
    '',
    '## 候选错误与文学维度',
    ''
  ];
  for (const task of tasks) {
    lines.push(`### 任务 ${task.task_id}（${task.phase}，${task.reviewer_count} 位评价者）`, '');
    lines.push('| 候选 | Critical | Major | Minor | 疑似 | 合理替代 | 偏好 | 跨评价者确认根因 |');
    lines.push('|---|---:|---:|---:|---:|---:|---:|---:|');
    for (const candidate of task.candidates) {
      lines.push(`| ${candidate.candidate_id} | ${candidate.errors.Critical} | ${candidate.errors.Major} | ${candidate.errors.Minor} | ${candidate.possible_issues} | ${candidate.valid_alternatives} | ${candidate.preferences} | ${candidate.cross_reviewer_confirmed_root_causes} |`);
    }
    lines.push('', '七维评价中位数（仅描述，不作综合分）：', '');
    const dimensions = experiment.tasks.find(t => t.id === task.task_id).dimensions;
    lines.push(`| 候选 | ${dimensions.map(d => DIMENSION_LABELS[d] ?? d).join(' | ')} |`);
    lines.push(`|---|${dimensions.map(() => '---:').join('|')}|`);
    for (const candidate of task.candidates) {
      lines.push(`| ${candidate.candidate_id} | ${dimensions.map(d => candidate.dimensions[d].median ?? '—').join(' | ')} |`);
    }
    lines.push('', '两两比较（跨评价者投票；允许平局与证据不足）：', '');
    lines.push('| 比较 | 结果 | 平局 | 证据不足 | 评价者分歧 |');
    lines.push('|---|---|---:|---:|---|');
    for (const pair of task.comparisons) {
      lines.push(`| ${pair.pair[0]} vs ${pair.pair[1]} | ${pair.outcomes_text} | ${pair.tie} | ${pair.insufficient_evidence} | ${pair.disagreement ? '是' : '否'} |`);
    }
    lines.push('');
  }
  lines.push('## 成本与失败', '');
  if (costs.source === 'unknown') lines.push('- 未提供运行计量；token、费用和耗时为 unknown，不估造。');
  else lines.push(`- 调用 ${costs.calls_total} 次（完成 ${costs.calls_completed}，失败 ${costs.calls_failed}）；token 输入 ${costs.tokens_in ?? 'unknown'}，输出 ${costs.tokens_out ?? 'unknown'}；费用 ${costs.cost ?? 'unknown'} ${costs.currency ?? ''}；耗时 ${costs.duration_ms ?? 'unknown'} ms。`);
  if (!failures.length) lines.push('- 未记录候选失败。');
  else for (const failure of failures) lines.push(`- 失败保留：${failure.id}（${failure.stage}）：${failure.reason}`);
  lines.push('', '## 改动与残留', '');
  if (!changes) lines.push('- 未提供改动数据集；初稿/终稿改动、未改段残留及新引入缺陷为 unknown，不作推断。');
  else lines.push('- 改动数据集已提供；残留与新增缺陷按报告原样列入 result.json，不作自动裁决。');
  lines.push('', '## 限制', '');
  for (const limitation of verification.limitations) lines.push(`- ${limitation}`);
  lines.push('', '## 待负责人决策', '');
  lines.push('- 本摘要不使用单一加权总分，不强制优胜者；请结合各机制的错误、文学维度、偏好、成本、失败和限制裁决。');
  lines.push('- 模型评价不等于真实读者体验或专业人工审定；单章、单模型、单次生成及评价主观性限制外推。');
  lines.push('- 本摘要不含身份映射、私有路径、评价者身份或完整评价证据；完整材料保留在私有工作区。');
  lines.push('');
  return lines.join('\n');
}

function validateInputs(root, experimentRef, inputs) {
  assertKeys(inputs, ['schema_version', 'experiment_id', 'created_at', 'reviews', 'isolation_evidence', 'run_metrics', 'changes', 'notes'], 'invalid_finalize_inputs');
  need(inputs.schema_version === SCHEMAS.finalizeInputs, 'unsupported_finalize_inputs_schema');
  need(inputs.experiment_id === experimentRef.experiment.experiment_id, 'finalize_inputs_experiment_mismatch');
  need(isIsoDate(inputs.created_at), 'invalid_finalize_inputs_created_at');
  need(nonempty(inputs.notes), 'missing_finalize_inputs_notes');
  need(Array.isArray(inputs.reviews) && inputs.reviews.length, 'missing_reviews');
  const sessionIsolation = experimentRef.experiment.evaluation.isolation.mode === 'session';
  need(Array.isArray(inputs.isolation_evidence) && (sessionIsolation || inputs.isolation_evidence.length), 'missing_isolation_evidence');
  const refKeys = ['task_id', 'reviewer_id', 'path', 'sha256'];
  for (const ref of [...inputs.reviews, ...inputs.isolation_evidence]) {
    assertKeys(ref, refKeys, 'invalid_finalize_ref');
    need(nonempty(ref.task_id) && nonempty(ref.reviewer_id) && isHash(ref.sha256), 'invalid_finalize_ref');
    verifyFileRef(root, { path: ref.path, sha256: ref.sha256 }, 'finalize_ref_invalid');
  }
  return inputs;
}

export function finalizeExperiment(root, experimentRef, runDir, inputsRef, outDir) {
  const experiment = experimentRef.experiment;
  const sessionIsolation = experiment.evaluation.isolation.mode === 'session';
  const inputsBytes = readInside(root, inputsRef);
  const inputs = validateInputs(root, experimentRef, json(inputsBytes));
  const finalOut = resolveInside(root, outDir, 'output_path_escape');
  need(!existsSync(finalOut), 'output_already_exists');
  const run = loadPreparedRun(root, experimentRef, experimentRef.experimentSha256, runDir);
  need(run.state.status !== 'incomplete' && run.state.status !== 'blocked', 'run_not_ready_for_finalize');
  for (const [taskId, record] of run.tasks) need(record.record.stage2_status === 'open', `stage2_not_open:${taskId}`);

  const expectedPairs = [];
  for (const task of experiment.tasks) for (const reviewerId of task.reviewers) expectedPairs.push(`${task.id}|${reviewerId}`);
  const reviewRefs = inputs.reviews.map(ref => `${ref.task_id}|${ref.reviewer_id}`);
  need(JSON.stringify([...reviewRefs].sort()) === JSON.stringify([...expectedPairs].sort()), 'review_coverage_mismatch');
  const evidenceRefs = inputs.isolation_evidence.map(ref => `${ref.task_id}|${ref.reviewer_id}`);
  if (!sessionIsolation || inputs.isolation_evidence.length) {
    need(JSON.stringify([...evidenceRefs].sort()) === JSON.stringify([...expectedPairs].sort()), 'isolation_evidence_coverage_mismatch');
  }
  need(new Set(reviewRefs).size === reviewRefs.length, 'duplicate_review_ref');
  need(new Set(evidenceRefs).size === evidenceRefs.length, 'duplicate_isolation_ref');

  const experimentSnapshotPath = '00-management/experiment.snapshot.json';
  const sourceSnapshotPath = '00-management/source.snapshot.json';
  const experimentSnapshot = readInside(root, join(runDir, experimentSnapshotPath), 'missing_experiment_snapshot');
  const sourceSnapshot = readInside(root, join(runDir, sourceSnapshotPath), 'missing_source_snapshot');
  need(sha(experimentSnapshot) === experimentRef.experimentSha256, 'experiment_snapshot_changed');
  need(sha(sourceSnapshot) === experiment.source.sha256, 'source_snapshot_changed');

  const mappings = new Map();
  for (const task of experiment.tasks) {
    const mapPath = `00-management/identity-maps/${task.id}.json`;
    const map = json(readInside(root, join(runDir, mapPath), 'missing_identity_map'));
    mappings.set(task.id, validateIdentityMap(root, map, experimentRef, task, run.tasks.get(task.id).stage1Meta));
    const taskRun = run.tasks.get(task.id);
    need(JSON.stringify(taskRun.stage1Meta.meta.display_order) === JSON.stringify(taskRun.stage2Meta.meta.display_order), 'stage_display_order_mismatch');
    for (const label of taskRun.stage1Meta.meta.anonymous_ids) {
      need(taskRun.stage1Meta.meta.candidate_hashes[label] === taskRun.stage2Meta.meta.candidate_hashes[label], `stage_candidate_mismatch:${label}`);
    }
  }

  const reviewEntries = [];
  const reviewHashes = new Set();
  const probes = [];
  for (const task of experiment.tasks) {
    for (const reviewerId of task.reviewers) {
      const ref = inputs.reviews.find(r => r.task_id === task.id && r.reviewer_id === reviewerId);
      const bytes = readInside(root, ref.path);
      need(sha(bytes) === ref.sha256, `review_hash_changed:${task.id}:${reviewerId}`);
      need(!reviewHashes.has(ref.sha256), `duplicate_reviewer_report:${task.id}:${reviewerId}`);
      reviewHashes.add(ref.sha256);
      const validation = validateReview(root, experimentRef, experimentRef.experimentSha256, runDir, bytes);
      need(validation.task_id === task.id && validation.reviewer_id === reviewerId, 'review_identity_mismatch');
      const unlock = validateUnlock(root, runDir, task, reviewerId, validation);
      const review = json(bytes);
      const reviewerAlias = `reviewer_${task.reviewers.indexOf(reviewerId) + 1}`;
      reviewEntries.push({
        task_id: task.id,
        reviewer_id: reviewerId,
        reviewer_alias: reviewerAlias,
        path: ref.path,
        sha256: ref.sha256,
        review,
        validation,
        unlock
      });
      const probeRef = inputs.isolation_evidence.find(r => r.task_id === task.id && r.reviewer_id === reviewerId);
      if (probeRef) {
        const probe = json(readInside(root, probeRef.path));
        const probeSummary = validateProbe(probe, { requireActual: experiment.authorization.model_calls_authorized });
        probes.push({ ...probeSummary, task_id: task.id, reviewer_id: reviewerId, path: probeRef.path, sha256: probeRef.sha256 });
      }
    }
  }

  const runMetrics = validateRunMetrics(root, inputs.run_metrics, experiment.experiment_id);
  const changes = validateChanges(root, inputs.changes, experiment.experiment_id);
  const costs = aggregateCosts(runMetrics);
  const tasks = aggregateReviewData(experimentRef, run, reviewEntries, new Map([...mappings].map(([taskId, value]) => [taskId, value])));
  const reviewerCount = experiment.evaluation.reviewers.length;
  const verification = {
    schema_version: VERIFICATION_SCHEMA,
    experiment_id: experiment.experiment_id,
    created_at: isoNow(),
    isolation: probes.length === 0 ? {
      verdict: 'not_run',
      claim: 'not_claimed',
      scope: 'session_level_procedural_isolation_not_technically_verified',
      synthetic: null,
      identity_separation: null,
      network_isolated: null,
      probes: 0,
      checks_passed: []
    } : {
      verdict: 'passed',
      claim: 'technically_probed',
      scope: probes.every(p => p.synthetic) ? 'synthetic_fixture_plus_real_os_probe' : 'operator_probe',
      synthetic: probes.every(p => p.synthetic),
      identity_separation: probes.every(p => p.identity_separation),
      network_isolated: probes.every(p => p.network_isolated),
      probes: probes.length,
      checks_passed: [...new Set(probes.flatMap(p => p.checks_passed))].sort()
    },
    reviews: { expected: expectedPairs.length, validated: reviewEntries.length, reviewer_count: reviewerCount },
    unblinding: {
      mapping_verified: true,
      one_to_one: true,
      seed_recomputed: true,
      package_hashes_verified: true
    },
    model_calls: {
      authorized: experiment.authorization.model_calls_authorized,
      calls_made_by_scripts: 0,
      note: 'These scripts make no model calls and no external network requests. Actual model execution is outside this batch.'
    },
    contract_scope: 'Programmatic validation of declared contracts and evidence only; it does not prove cognitive depth, semantic correctness or professional acceptance.'
  };
  const limitations = [
    '程序校验只验证声明、覆盖、锚点、哈希和比较组合，不能证明评价者真的逐段阅读。',
    ...(probes.length === 0 ? ['未执行技术隔离探针；流程级独立会话声明不等于 OS/网络隔离通过（not_claimed）。'] : []),
    '模型评价不等于真实读者体验或专业人工审定；单章、单模型、单次生成及主观性限制外推。',
    '未提供可靠真值时不声称审校召回率；未提供运行计量时不估造 token、费用或耗时。',
    ...experiment.evaluation.reviewers.flatMap(reviewer => reviewer.limitations),
    ...reviewEntries.flatMap(entry => entry.review.limitations),
    ...reviewEntries.flatMap(entry => entry.review.phase2.limitations)
  ];
  const unknowns = [];
  if (costs.source === 'unknown') unknowns.push('costs');
  if (!changes) unknowns.push('draft_final_changes');
  if (!experiment.fixed_conditions.model.id) unknowns.push('model_identity');
  if (probes.length === 0) unknowns.push('technical_isolation');
  const result = {
    schema_version: RESULT_SCHEMA,
    experiment_id: experiment.experiment_id,
    status: 'finalized',
    experiment: {
      hypothesis: experiment.hypothesis,
      purpose: experiment.purpose,
      source: {
        work_id: experiment.source.work_id,
        first_id: experiment.source.first_id,
        last_id: experiment.source.last_id,
        paragraph_count: experiment.source.paragraph_count,
        source_sha256: experiment.source.sha256
      },
      variants: experiment.variants.map(variant => ({
        ...variant,
        mechanism: Object.fromEntries(Object.entries(variant.mechanism).filter(([key]) => key !== 'notes'))
      })),
      fixed_conditions: {
        guide_version: experiment.fixed_conditions.guide_version,
        skill_version: experiment.fixed_conditions.skill_version,
        kb_version: experiment.fixed_conditions.kb_version,
        prompt_version: experiment.fixed_conditions.prompt_version,
        language_pair: experiment.fixed_conditions.language_pair,
        model: {
          id: experiment.fixed_conditions.model.id ? 'redacted' : null,
          route: experiment.fixed_conditions.model.route ? 'redacted' : null,
          reasoning: experiment.fixed_conditions.model.reasoning ? 'redacted' : null,
          unknown_fields: experiment.fixed_conditions.model.unknown_fields
        },
        slicing: experiment.fixed_conditions.slicing
      },
      tasks: experiment.tasks.map(task => ({
        id: task.id,
        phase: task.phase,
        candidate_ids: task.candidate_ids,
        expected_comparisons: task.expected_comparisons,
        reviewers: task.reviewers.length
      })),
      authorization: {
        implementation_approved: experiment.authorization.implementation_approved,
        run_approved: experiment.authorization.run_approved,
        model_calls_authorized: experiment.authorization.model_calls_authorized
      }
    },
    verification,
    coverage: {
      tasks: experiment.tasks.length,
      candidates: experiment.candidates.filter(c => c.status === 'ready').length,
      failed_candidates: experiment.candidates.filter(c => c.status === 'failed').length,
      reviews: reviewEntries.length,
      comparisons: tasks.reduce((sum, task) => sum + task.comparisons.length, 0),
      reviewer_count: reviewerCount
    },
    tasks,
    failures: experiment.failures.map(failure => ({ id: failure.id, stage: failure.stage, reason: failure.reason })),
    costs,
    changes,
    limitations: [...new Set(limitations)],
    unknowns,
    no_forced_winner: true,
    scope: 'Single-batch, single-model mechanism evidence only; no production change, publication, or professional human acceptance is claimed.'
  };

  const summary = summaryMarkdown(experimentRef, tasks, costs, experiment.failures, { ...verification, limitations: result.limitations }, changes);
  const privateAudit = {
    schema_version: AUDIT_SCHEMA,
    experiment_id: experiment.experiment_id,
    created_at: isoNow(),
    mappings: [...mappings.entries()].map(([taskId, value]) => ({
      task_id: taskId,
      seed: value.map.seed,
      display_order: value.map.display_order,
      package_sha256: value.map.package_sha256,
      candidates: value.map.candidates
    })),
    reviews: reviewEntries.map(entry => ({
      task_id: entry.task_id,
      reviewer_id: entry.reviewer_id,
      reviewer_alias: entry.reviewer_alias,
      path: entry.path,
      sha256: entry.sha256,
      unlock_path: entry.unlock.path,
      unlock_sha256: entry.unlock.sha256,
      frozen_stage1_path: entry.unlock.frozen_path,
      frozen_stage1_sha256: entry.unlock.frozen_sha256,
      phase1_frozen_sha256: entry.validation.phase1_frozen_sha256
    })),
    probes: probes.map(probe => ({ task_id: probe.task_id, reviewer_id: probe.reviewer_id, path: probe.path, sha256: probe.sha256, synthetic: probe.synthetic })),
    per_reviewer: reviewEntries.map(entry => {
      const errorCounts = {};
      for (const finding of entry.review.phase2.findings.filter(f => f.classification === 'error')) {
        const candidateId = mappings.get(entry.task_id).anonymousToCandidate.get(finding.candidate);
        errorCounts[candidateId] = (errorCounts[candidateId] ?? 0) + 1;
      }
      return { task_id: entry.task_id, reviewer_id: entry.reviewer_id, error_counts: errorCounts };
    }),
    inputs_sha256: sha(inputsBytes)
  };
  const privateTokens = [
    ...mappings.values().flatMap(value => [value.map.seed, ...value.map.display_order]),
    ...probes.map(probe => probe.path),
    ...reviewEntries.flatMap(entry => [entry.reviewer_id, entry.path])
  ];
  const resultJson = encoded(result);
  publicSafetyCheck(resultJson, summary, privateTokens);

  const tempName = `.finalize-${randomBytes(8).toString('hex')}`;
  const tempDir = join(root, tempName);
  mkdirSync(dirname(finalOut), { recursive: true, mode: 0o700 });
  mkdirSync(tempDir, { mode: 0o700 });
  try {
    const privateDir = join(tempDir, 'private');
    mkdirSync(privateDir, { mode: 0o700 });
    writeFileSync(join(tempDir, 'result.json'), resultJson, { flag: 'wx', mode: 0o600 });
    writeFileSync(join(tempDir, 'SUMMARY.md'), summary, { flag: 'wx', mode: 0o600 });
    writeFileSync(join(tempDir, 'verification.json'), encoded(verification), { flag: 'wx', mode: 0o600 });
    writeFileSync(join(privateDir, 'unblinding-audit.json'), encoded(privateAudit), { flag: 'wx', mode: 0o600 });
    writeFileSync(join(privateDir, 'provenance.json'), encoded({
      schema_version: 'reword-provenance/1.0',
      experiment_id: experiment.experiment_id,
      created_at: isoNow(),
      run_dir: runDir,
      inputs: inputsRef,
      output_dir: outDir,
      workspace: root,
      command: process.argv.join(' ')
    }), { flag: 'wx', mode: 0o600 });
    writeFileSync(join(tempDir, 'COMPLETE'), 'complete\n', { flag: 'wx', mode: 0o600 });
    renameSync(tempDir, finalOut);
  } catch (e) {
    rmSync(tempDir, { recursive: true, force: true });
    throw e;
  }
  return {
    ok: true,
    scope: 'Programmatic unblinding and aggregation only; no model calls, no production change, no professional acceptance.',
    experiment_id: experiment.experiment_id,
    output_dir: outDir,
    reviews_validated: reviewEntries.length,
    isolation_verdict: verification.isolation.verdict,
    result: 'result.json',
    summary: 'SUMMARY.md'
  };
}

if (isCli(import.meta.url)) {
  try {
    need(process.argv.length === 7, 'usage');
    const [rootArg, experimentPath, runDir, inputsPath, outDir] = process.argv.slice(2);
    const root = workspace(rootArg);
    const experimentRef = validateExperiment(root, experimentPath);
    const result = finalizeExperiment(root, experimentRef, runDir, inputsPath, outDir);
    console.log(encoded(result));
    process.exitCode = 0;
  } catch (e) {
    console.error(`finalize-experiment: ${errorCode(e)}; usage: node finalize-experiment.mjs WORKSPACE EXPERIMENT_JSON RUN_DIR INPUTS_JSON NEW_OUTPUT_DIR`);
    process.exitCode = e instanceof Error && e.message === 'usage' ? 2 : (isContractError(e) ? 1 : 2);
  }
}
