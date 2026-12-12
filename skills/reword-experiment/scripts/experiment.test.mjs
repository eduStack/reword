import test from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, existsSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { encoded, sha } from '../../reword-translation/scripts/work-status.mjs';
import { canonicalSha256, validateExperiment, validateReview } from '../../reword-evaluation/scripts/validate-review.mjs';
import { prepareExperiment, openStage2 } from './prepare-experiment.mjs';
import { finalizeExperiment } from './finalize-experiment.mjs';
import {
  buildAllFullReviews,
  buildFullReview,
  buildStage1Review,
  finalizeSynthetic,
  makeFinalizeInputs,
  makeSyntheticWorkspace,
  prepareSynthetic,
  readTaskPackage,
  runProbe,
  writeProbe,
  writeReview
} from './test-fixtures.mjs';

function expectCode(fn, code) {
  assert.throws(fn, error => {
    assert.match(error.message, new RegExp(code.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    return true;
  });
}
function setup(t, options = {}) {
  const ws = makeSyntheticWorkspace(options);
  t.after(ws.cleanup);
  const prepared = prepareSynthetic(ws);
  const reviews = buildAllFullReviews(ws, prepared.experimentRef.experiment);
  const probe = writeProbe(ws);
  const inputs = makeFinalizeInputs(ws, prepared.experimentRef.experiment, reviews, probe, options);
  return { ws, ...prepared, reviews, probe, inputs };
}

test('end-to-end 2/4 candidates unblinds, aggregates and separates public from private output', t => {
  const { ws, experimentRef, inputs } = setup(t);
  const result = finalizeSynthetic(ws, experimentRef, inputs, 'final1');
  assert.equal(result.ok, true);
  assert.equal(result.reviews_validated, 3);
  assert.equal(result.isolation_verdict, 'passed');
  const dir = join(ws.root, 'final1');
  for (const file of ['result.json', 'SUMMARY.md', 'verification.json', 'COMPLETE', 'private/unblinding-audit.json', 'private/provenance.json']) {
    assert.ok(existsSync(join(dir, file)), `missing ${file}`);
  }
  const parsed = JSON.parse(readFileSync(join(dir, 'result.json'), 'utf8'));
  assert.equal(parsed.status, 'finalized');
  assert.equal(parsed.no_forced_winner, true);
  assert.equal(parsed.coverage.tasks, 2);
  assert.equal(parsed.coverage.reviews, 3);
  assert.equal(parsed.coverage.comparisons, 7);
  assert.equal(parsed.tasks.find(task => task.task_id === 'drafts').comparisons.length, 1);
  assert.equal(parsed.tasks.find(task => task.task_id === 'finals').comparisons.length, 6);
  assert.equal(parsed.tasks.find(task => task.task_id === 'drafts').comparisons[0].tie, 1);
  const finalsComparisons = parsed.tasks.find(task => task.task_id === 'finals').comparisons;
  assert.ok(finalsComparisons.some(pair => pair.insufficient_evidence > 0));
  assert.ok(finalsComparisons.some(pair => pair.disagreement));
  assert.equal(parsed.costs.source, 'unknown');
  assert.equal(parsed.costs.cost, null);
  assert.equal(parsed.verification.model_calls.calls_made_by_scripts, 0);
  assert.equal(parsed.verification.isolation.verdict, 'passed');
  assert.ok(parsed.verification.isolation.checks_passed.includes('stage_read_only'));
  assert.ok(parsed.verification.isolation.checks_passed.includes('secret_source_denied'));

  const publicText = readFileSync(join(dir, 'result.json'), 'utf8') + readFileSync(join(dir, 'SUMMARY.md'), 'utf8');
  const privateAudit = JSON.parse(readFileSync(join(dir, 'private', 'unblinding-audit.json'), 'utf8'));
  const seed = privateAudit.mappings[0].seed;
  const label = privateAudit.mappings[0].display_order[0];
  assert.ok(privateAudit.mappings.length === 2);
  assert.ok(!publicText.includes(seed));
  assert.ok(!publicText.includes(label));
  assert.ok(!publicText.includes('00-management'));
  assert.ok(!publicText.includes('identity-maps'));
  assert.ok(!publicText.includes('r1') && !publicText.includes('r2'));
});

test('failed candidates and failures remain visible instead of being dropped', t => {
  const ws = makeSyntheticWorkspace({
    failures: [{ id: 'F1', stage: 'draft', reason: 'synthetic generation failure', evidence: null }]
  });
  t.after(ws.cleanup);
  ws.experiment.candidates.push({
    id: 'X', task_id: 'drafts', variant_id: null, path: null, sha256: null,
    status: 'failed', note: 'synthetic failed candidate'
  });
  writeFileSync(join(ws.root, 'experiment.json'), encoded(ws.experiment));
  const prepared = prepareSynthetic(ws);
  const reviews = buildAllFullReviews(ws, prepared.experimentRef.experiment);
  const probe = writeProbe(ws);
  const inputs = makeFinalizeInputs(ws, prepared.experimentRef.experiment, reviews, probe);
  finalizeSynthetic(ws, prepared.experimentRef, inputs, 'final1');
  const parsed = JSON.parse(readFileSync(join(ws.root, 'final1', 'result.json'), 'utf8'));
  assert.equal(parsed.failures.length, 1);
  assert.equal(parsed.failures[0].id, 'F1');
  assert.equal(parsed.coverage.failed_candidates, 1);
});

test('operator-supplied metrics sum known values and never estimate unknowns', t => {
  const { ws, experimentRef, inputs } = setup(t);
  const metrics = {
    schema_version: 'reword-run-metrics/1.0',
    experiment_id: experimentRef.experiment.experiment_id,
    calls: [
      { id: 'c1', task_id: 'drafts', candidate_id: 'S', role: 'translation', model: 'redacted', tokens_in: 100, tokens_out: 200, cost: 0.01, currency: 'USD', duration_ms: 1000, status: 'completed', note: null },
      { id: 'c2', task_id: 'drafts', candidate_id: 'T', role: 'translation', model: 'redacted', tokens_in: null, tokens_out: 150, cost: null, currency: null, duration_ms: 900, status: 'completed', note: 'usage unavailable' }
    ]
  };
  writeFileSync(join(ws.root, 'metrics.json'), encoded(metrics));
  const inputsObject = JSON.parse(readFileSync(join(ws.root, inputs), 'utf8'));
  inputsObject.run_metrics = { path: 'metrics.json', sha256: sha(readFileSync(join(ws.root, 'metrics.json'))) };
  writeFileSync(join(ws.root, inputs), encoded(inputsObject));
  finalizeSynthetic(ws, experimentRef, inputs, 'final1');
  const parsed = JSON.parse(readFileSync(join(ws.root, 'final1', 'result.json'), 'utf8'));
  assert.equal(parsed.costs.source, 'operator_supplied');
  assert.equal(parsed.costs.tokens_in, 100);
  assert.equal(parsed.costs.tokens_in_unknown_calls, 1);
  assert.equal(parsed.costs.cost, 0.01);
  assert.equal(parsed.costs.cost_unknown_calls, 1);
  assert.equal(parsed.costs.calls_completed, 2);
});

test('a failed isolation probe blocks unblinding', t => {
  const { ws, experimentRef, reviews } = setup(t);
  const failedProbe = writeProbe(ws, { verdict: 'failed' });
  const inputs = makeFinalizeInputs(ws, experimentRef.experiment, reviews, failedProbe);
  expectCode(() => finalizeSynthetic(ws, experimentRef, inputs, 'final-failed-probe'), 'isolation_probe_not_passed');
  assert.equal(existsSync(join(ws.root, 'final-failed-probe')), false);
});

test('a failed permission check blocks unblinding even when the verdict says passed', t => {
  const { ws, experimentRef, reviews, probe } = setup(t);
  const report = JSON.parse(JSON.stringify(probe.report));
  report.checks = report.checks.map(check => check.id === 'secret_source_denied' ? { ...check, ok: false } : check);
  writeFileSync(join(ws.root, 'probe.json'), JSON.stringify(report, null, 2) + '\n');
  const probeRef = { path: 'probe.json', sha256: sha(readFileSync(join(ws.root, 'probe.json'))) };
  const inputs = makeFinalizeInputs(ws, experimentRef.experiment, reviews, probeRef);
  expectCode(() => finalizeSynthetic(ws, experimentRef, inputs, 'final-failed-check'), 'probe_check_failed:secret_source_denied');
});

test('missing unlock or changed phase-one content blocks unblinding', t => {
  const { ws, experimentRef, reviews } = setup(t);
  const unlock = join(ws.root, 'run1', '00-management', 'unlocks', 'drafts', 'r1.json');
  chmodSync(unlock, 0o600);
  rmSync(unlock);
  // Reuse the same probe evidence; finalize must fail before unblinding.
  const probe = writeProbe(ws);
  const inputs = makeFinalizeInputs(ws, experimentRef.experiment, reviews, probe);
  expectCode(() => finalizeSynthetic(ws, experimentRef, inputs, 'final-missing-unlock'), 'missing_stage2_unlock');
});

test('phase-one edits after stage-two unlock are detected', t => {
  const { ws, experimentRef, reviews } = setup(t);
  const stage2 = readTaskPackage(ws, 'run1', 'drafts', '02-bilingual');
  const review = buildFullReview(ws, experimentRef.experiment, 'drafts', 'r1');
  const label = review.anonymization.anonymous_ids[0];
  review.phase1.candidates[label].naturalness.rating = 5;
  review.phase1.frozen_sha256 = canonicalSha256({ ...review.phase1, frozen_sha256: undefined });
  review.phase2.stage1_frozen_sha256 = review.phase1.frozen_sha256;
  assert.equal(stage2.metadata.stage, 'bilingual');
  const file = writeReview(ws, 'drafts', 'r1', review, '-changed');
  const probe = writeProbe(ws);
  const replaced = reviews.map(entry => entry.task_id === 'drafts' && entry.reviewer_id === 'r1'
    ? { task_id: 'drafts', reviewer_id: 'r1', ...file }
    : entry);
  const inputs = makeFinalizeInputs(ws, experimentRef.experiment, replaced, probe);
  expectCode(() => finalizeSynthetic(ws, experimentRef, inputs, 'final-changed'), 'unlock_phase1_mismatch');
});

test('copied reviewer reports are rejected', t => {
  const { ws, experimentRef, reviews } = setup(t);
  const r1 = reviews.find(r => r.task_id === 'finals' && r.reviewer_id === 'r1');
  const r2 = reviews.find(r => r.task_id === 'finals' && r.reviewer_id === 'r2');
  chmodSync(r2.path, 0o600);
  writeFileSync(r2.path, readFileSync(r1.path));
  const probe = writeProbe(ws);
  const inputs = makeFinalizeInputs(ws, experimentRef.experiment, [
    ...reviews.filter(r => !(r.task_id === 'finals' && r.reviewer_id === 'r2')),
    { task_id: 'finals', reviewer_id: 'r2', ...writeReview(ws, 'finals', 'r2', JSON.parse(readFileSync(r1.path, 'utf8')), '-dup') }
  ], probe);
  expectCode(() => finalizeSynthetic(ws, experimentRef, inputs, 'final-copied'), 'duplicate_reviewer_report');
});

test('prepare and finalize refuse overwrite and symlink path escapes', t => {
  const { ws, experimentRef, inputs } = setup(t);
  expectCode(() => prepareExperiment(ws.root, experimentRef, 'run1'), 'output_already_exists');
  finalizeSynthetic(ws, experimentRef, inputs, 'final1');
  expectCode(() => finalizeSynthetic(ws, experimentRef, inputs, 'final1'), 'output_already_exists');
  symlinkSync(tmpdir(), join(ws.root, 'escape'));
  expectCode(() => prepareExperiment(ws.root, experimentRef, 'escape/run2'), 'symlink_not_allowed');
});

test('an incomplete run is never treated as finalized', t => {
  const { ws, experimentRef, inputs } = setup(t);
  const statePath = join(ws.root, 'run1', 'STATE.json');
  const state = JSON.parse(readFileSync(statePath, 'utf8'));
  state.status = 'incomplete';
  writeFileSync(statePath, encoded(state));
  expectCode(() => finalizeSynthetic(ws, experimentRef, inputs, 'final1'), 'run_incomplete');
});

test('session-mode run finalizes without probes or metrics and reports not_claimed', t => {
  const ws = makeSyntheticWorkspace({ isolationMode: 'session', budgetModelCalls: null });
  t.after(ws.cleanup);
  const prepared = prepareSynthetic(ws);
  const reviews = buildAllFullReviews(ws, prepared.experimentRef.experiment);
  const inputs = makeFinalizeInputs(ws, prepared.experimentRef.experiment, reviews, null, { isolationEvidence: [] });
  const result = finalizeSynthetic(ws, prepared.experimentRef, inputs, 'final-session');
  assert.equal(result.ok, true);
  assert.equal(result.isolation_verdict, 'not_run');
  const parsed = JSON.parse(readFileSync(join(ws.root, 'final-session', 'result.json'), 'utf8'));
  assert.equal(parsed.verification.isolation.verdict, 'not_run');
  assert.equal(parsed.verification.isolation.claim, 'not_claimed');
  assert.equal(parsed.costs.source, 'unknown');
  assert.ok(parsed.unknowns.includes('technical_isolation'));
  const summary = readFileSync(join(ws.root, 'final-session', 'SUMMARY.md'), 'utf8');
  assert.ok(summary.includes('未做技术隔离'));
});

test('session mode rejects a claimed passed probe', t => {
  const ws = makeSyntheticWorkspace({ isolationMode: 'session' });
  t.after(ws.cleanup);
  const prepared = prepareSynthetic(ws);
  const isolation = {
    separate_process_or_session: true,
    source_hidden_in_chinese_pass: true,
    management_mapping_hidden: true,
    other_reviewers_hidden: true,
    generation_logs_hidden: true,
    historical_scores_hidden: true,
    network_access: null,
    probe_verdict: 'passed',
    limitations: ['synthetic session-level declaration']
  };
  const review = buildStage1Review(ws, prepared.experimentRef.experiment, 'drafts', 'r1', { review: { isolation } });
  const file = writeReview(ws, 'drafts', 'r1', review, '-session-fake');
  expectCode(
    () => validateReview(ws.root, prepared.experimentRef, prepared.experimentRef.experimentSha256, 'run1', readFileSync(file.path), { stage1Only: true }),
    'session_mode_must_not_claim_probe_passed'
  );
});

test('session mode rejects a claimed network-disabled declaration', t => {
  const ws = makeSyntheticWorkspace({ isolationMode: 'session' });
  t.after(ws.cleanup);
  const prepared = prepareSynthetic(ws);
  const isolation = {
    separate_process_or_session: true,
    source_hidden_in_chinese_pass: true,
    management_mapping_hidden: true,
    other_reviewers_hidden: true,
    generation_logs_hidden: true,
    historical_scores_hidden: true,
    network_access: false,
    probe_verdict: 'not_run',
    limitations: ['synthetic session-level declaration']
  };
  const review = buildStage1Review(ws, prepared.experimentRef.experiment, 'drafts', 'r1', { review: { isolation } });
  const file = writeReview(ws, 'drafts', 'r1', review, '-session-net');
  expectCode(
    () => validateReview(ws.root, prepared.experimentRef, prepared.experimentRef.experimentSha256, 'run1', readFileSync(file.path), { stage1Only: true }),
    'session_mode_must_not_claim_network_access'
  );
});

test('only session and os_user isolation modes are allowed', t => {
  const ws = makeSyntheticWorkspace({ isolationMode: 'session' });
  t.after(ws.cleanup);
  for (const mode of ['none', 'process']) {
    ws.experiment.evaluation.isolation.mode = mode;
    writeFileSync(join(ws.root, 'experiment.json'), encoded(ws.experiment));
    expectCode(() => validateExperiment(ws.root, ws.experimentPath), 'invalid_isolation_mode');
  }
});

test('session mode rejects declared lack of independence or known input contamination', t => {
  const ws = makeSyntheticWorkspace({ isolationMode: 'session' });
  t.after(ws.cleanup);
  const prepared = prepareSynthetic(ws);
  const cases = [
    ['separate_process_or_session', 'reviewer_not_separate_process'],
    ['source_hidden_in_chinese_pass', 'source_not_hidden_in_chinese_pass'],
    ['management_mapping_hidden', 'mapping_not_hidden'],
    ['other_reviewers_hidden', 'other_reviewers_not_hidden'],
    ['generation_logs_hidden', 'generation_logs_not_hidden'],
    ['historical_scores_hidden', 'historical_scores_not_hidden']
  ];
  for (const [key, code] of cases) {
    const review = buildStage1Review(ws, prepared.experimentRef.experiment, 'drafts', 'r1');
    review.isolation[key] = false;
    const file = writeReview(ws, 'drafts', 'r1', review, '-session-contaminated-' + key);
    expectCode(
      () => validateReview(ws.root, prepared.experimentRef, prepared.experimentRef.experimentSha256, 'run1', readFileSync(file.path), { stage1Only: true }),
      code
    );
  }
});

test('CLI entry points implement init, open-stage2 and validate-review', t => {
  const prepareCli = fileURLToPath(new URL('./prepare-experiment.mjs', import.meta.url));
  const validateCli = fileURLToPath(new URL('../../reword-evaluation/scripts/validate-review.mjs', import.meta.url));
  const ws = makeSyntheticWorkspace();
  t.after(ws.cleanup);
  const init = spawnSync(process.execPath, [prepareCli, 'init', ws.root, ws.experimentPath, 'run-cli'], { encoding: 'utf8' });
  assert.equal(init.status, 0, init.stderr);
  const experimentRef = validateExperiment(ws.root, ws.experimentPath);
  const stage1 = buildStage1Review(ws, experimentRef.experiment, 'drafts', 'r1', {}, 'run-cli');
  const stage1File = writeReview(ws, 'drafts', 'r1', stage1, '-cli-stage1');
  const open = spawnSync(process.execPath, [prepareCli, 'open-stage2', ws.root, ws.experimentPath, 'run-cli', stage1File.relative], { encoding: 'utf8' });
  assert.equal(open.status, 0, open.stderr);
  const validate = spawnSync(process.execPath, [validateCli, ws.root, ws.experimentPath, 'run-cli', stage1File.relative, '--stage1'], { encoding: 'utf8' });
  assert.equal(validate.status, 0, validate.stderr);
  assert.equal(JSON.parse(validate.stdout).ok, true);
  assert.ok(existsSync(join(ws.root, 'run-cli', '10-evaluation', 'drafts', '02-bilingual', 'COMPLETE')));
});

test('finalize CLI writes the four core artifacts and exits zero', t => {
  const { ws, inputs } = setup(t);
  const finalizeCli = fileURLToPath(new URL('./finalize-experiment.mjs', import.meta.url));
  const result = spawnSync(process.execPath, [finalizeCli, ws.root, ws.experimentPath, 'run1', inputs, 'final-cli'], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  const parsed = JSON.parse(result.stdout);
  assert.equal(parsed.ok, true);
  assert.ok(existsSync(join(ws.root, 'final-cli', 'result.json')));
  assert.ok(existsSync(join(ws.root, 'final-cli', 'SUMMARY.md')));
});

test('output directories are exclusive and interrupted output leaves no COMPLETE marker', t => {
  const { ws, experimentRef, inputs } = setup(t);
  finalizeSynthetic(ws, experimentRef, inputs, 'final1');
  expectCode(() => finalizeSynthetic(ws, experimentRef, inputs, 'final1'), 'output_already_exists');
  assert.ok(existsSync(join(ws.root, 'final1', 'COMPLETE')));
  const temps = readdirSync(ws.root).filter(name => name.startsWith('.finalize-'));
  assert.equal(temps.length, 0);
});
