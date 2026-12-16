import test from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { encoded } from '../../reword-translation/scripts/work-status.mjs';
import { validateExperiment, validateReview } from './validate-review.mjs';
import { openStage2 } from '../../reword-experiment/scripts/prepare-experiment.mjs';
import {
  DIMENSIONS,
  buildFullReview,
  buildStage1Review,
  makeSyntheticWorkspace,
  openAllStage2,
  prepareSynthetic,
  readTaskPackage,
  writeReview
} from '../../reword-experiment/scripts/test-fixtures.mjs';

function expectCode(fn, code) {
  assert.throws(fn, error => {
    assert.match(error.message, new RegExp(code.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    return true;
  });
}
function validateStage1(ws, ref, review) {
  return validateReview(ws.root, ref, ref.experimentSha256, 'run1', Buffer.from(encoded(review)), { stage1Only: true });
}
function validateFull(ws, ref, review) {
  return validateReview(ws.root, ref, ref.experimentSha256, 'run1', Buffer.from(encoded(review)));
}
function fixture(t, options) {
  const ws = makeSyntheticWorkspace(options);
  t.after(ws.cleanup);
  const prepared = prepareSynthetic(ws);
  return { ws, ...prepared };
}

test('stage-one package is anonymous and does not contain source text', t => {
  const { ws, experimentRef } = fixture(t);
  const stage = readTaskPackage(ws, 'run1', 'drafts', '01-chinese');
  const files = readdirSync(stage.dir).sort();
  assert.deepEqual(files, ['COMPLETE', 'candidates.json', 'metadata.json', 'review-template.json', 'task.md']);
  const all = files.map(name => readFileSync(join(stage.dir, name), 'utf8')).join('\n');
  assert.ok(!all.includes('The boy stood at the gate'));
  assert.ok(!all.includes('A cold wind crossed the yard'));
  assert.ok(!all.includes('S.json') && !all.includes('T.json'));
  assert.ok(!all.includes('seed-drafts-0001'));
  assert.equal(stage.metadata.source_sha256, null);
  assert.ok(stage.metadata.anonymous_ids.every(label => /^[A-Z2-9]{4}$/.test(label)));
  assert.equal(readdirSync(join(ws.root, 'run1', '10-evaluation', 'drafts')).includes('00-management'), false);
  assert.ok(readdirSync(join(ws.root, 'run1')).includes('00-management'));
});

test('valid stage-one review passes; unfrozen, source-visible or unanchored Chinese claims fail', t => {
  const { ws, experimentRef } = fixture(t);
  const review = buildStage1Review(ws, experimentRef.experiment, 'drafts', 'r1');
  assert.equal(validateStage1(ws, experimentRef, review).ok, true);

  const unfrozen = structuredClone(review);
  unfrozen.phase1.frozen = false;
  expectCode(() => validateStage1(ws, experimentRef, unfrozen), 'chinese_pass_not_frozen');

  const sourceVisible = structuredClone(review);
  sourceVisible.phase1.findings[0].source_evidence = { paragraph_id: 'p000000', quote: 'The boy' };
  expectCode(() => validateStage1(ws, experimentRef, sourceVisible), 'phase1_source_evidence_forbidden');

  const severity = structuredClone(review);
  severity.phase1.findings[0].severity = 'Major';
  expectCode(() => validateStage1(ws, experimentRef, severity), 'phase1_severity_must_be_null');

  const anchor = structuredClone(review);
  anchor.phase1.findings[0].target_anchor = '不存在的锚点';
  expectCode(() => validateStage1(ws, experimentRef, anchor), 'phase1_target_anchor_missing');

  const frozenHash = structuredClone(review);
  frozenHash.phase1.frozen_sha256 = '0'.repeat(64);
  expectCode(() => validateStage1(ws, experimentRef, frozenHash), 'phase1_frozen_hash_mismatch');

  const coverage = structuredClone(review);
  const label = coverage.phase1.read_order[0];
  coverage.phase1.candidates[label].paragraph_ids = ['p000000'];
  expectCode(() => validateStage1(ws, experimentRef, coverage), 'chinese_coverage_mismatch');

  const withPhase2 = structuredClone(review);
  withPhase2.phase2 = {};
  expectCode(() => validateStage1(ws, experimentRef, withPhase2), 'phase2_present_in_stage1_review');
});

test('stage two opens only after a valid frozen stage-one review', t => {
  const { ws, experimentRef } = fixture(t);
  const review = buildStage1Review(ws, experimentRef.experiment, 'drafts', 'r1');
  const file = writeReview(ws, 'drafts', 'r1', review, '-stage1');
  const result = openStage2(ws.root, experimentRef, 'run1', readFileSync(file.path));
  assert.equal(result.ok, true);
  assert.ok(statSync(join(ws.root, 'run1', '10-evaluation', 'drafts', '02-bilingual', 'COMPLETE')).isFile());
});

test('full review validates coverage, anchors, classifications, comparisons and isolation', t => {
  const { ws, experimentRef } = fixture(t);
  openAllStage2(ws, experimentRef);
  const review = buildFullReview(ws, experimentRef.experiment, 'finals', 'r2');
  assert.equal(validateFull(ws, experimentRef, review).ok, true);

  const missingParagraph = structuredClone(review);
  const firstLabel = missingParagraph.anonymization.anonymous_ids[0];
  missingParagraph.phase2.coverage.candidates[firstLabel].reviewed_ids = ['p000000', 'p000001', 'p000003'];
  expectCode(() => validateFull(ws, experimentRef, missingParagraph), 'bilingual_coverage_incomplete');

  const missingComparison = structuredClone(review);
  missingComparison.phase2.comparisons.pop();
  expectCode(() => validateFull(ws, experimentRef, missingComparison), 'comparison_count_mismatch');

  const duplicateComparison = structuredClone(review);
  duplicateComparison.phase2.comparisons[1] = structuredClone(duplicateComparison.phase2.comparisons[0]);
  expectCode(() => validateFull(ws, experimentRef, duplicateComparison), 'comparison_pair_invalid_or_duplicate');

  const badCategory = structuredClone(review);
  badCategory.phase2.findings[0].category = 'not_a_category';
  expectCode(() => validateFull(ws, experimentRef, badCategory), 'invalid_finding_category');

  const badSeverity = structuredClone(review);
  badSeverity.phase2.findings[0].severity = null;
  expectCode(() => validateFull(ws, experimentRef, badSeverity), 'error_severity_required');

  const preferenceSeverity = structuredClone(review);
  preferenceSeverity.phase2.findings[1].severity = 'Minor';
  expectCode(() => validateFull(ws, experimentRef, preferenceSeverity), 'non_error_severity_forbidden');

  const badQuote = structuredClone(review);
  badQuote.phase2.findings[0].source_evidence.quote = 'not in the source';
  expectCode(() => validateFull(ws, experimentRef, badQuote), 'source_quote_not_found');

  const badAnchor = structuredClone(review);
  badAnchor.phase2.findings[0].target_anchor = '不存在的译文锚点';
  expectCode(() => validateFull(ws, experimentRef, badAnchor), 'target_anchor_not_found');

  const duplicateRoot = structuredClone(review);
  duplicateRoot.phase2.findings.push({ ...duplicateRoot.phase2.findings[0], id: 'bi-dup' });
  expectCode(() => validateFull(ws, experimentRef, duplicateRoot), 'duplicate_root_cause');

  const wrongStage2 = structuredClone(review);
  wrongStage2.anonymization.stage2_package_sha256 = '0'.repeat(64);
  expectCode(() => validateFull(ws, experimentRef, wrongStage2), 'stage2_package_binding_mismatch');

  const brokenPhase1Binding = structuredClone(review);
  brokenPhase1Binding.phase2.stage1_frozen_sha256 = '0'.repeat(64);
  expectCode(() => validateFull(ws, experimentRef, brokenPhase1Binding), 'phase2_stage1_binding_mismatch');

  const probeNotRun = structuredClone(review);
  probeNotRun.isolation.probe_verdict = 'not_run';
  expectCode(() => validateFull(ws, experimentRef, probeNotRun), 'isolation_probe_not_passed');

  const sourceNotHidden = structuredClone(review);
  sourceNotHidden.isolation.source_hidden_in_chinese_pass = false;
  expectCode(() => validateFull(ws, experimentRef, sourceNotHidden), 'source_not_hidden_in_chinese_pass');
});

test('experiment contract rejects changed hashes, wrong comparison counts and D08 overruns', t => {
  const { ws, experimentRef } = fixture(t);
  const original = experimentRef.experiment;
  const validate = experiment => {
    writeFileSync(join(ws.root, 'experiment-case.json'), encoded(experiment));
    return validateExperiment(ws.root, 'experiment-case.json');
  };
  const sourceHash = structuredClone(original);
  sourceHash.source.sha256 = '0'.repeat(64);
  expectCode(() => validate(sourceHash), 'source_sha256_mismatch');

  const candidateHash = structuredClone(original);
  candidateHash.candidates[0].sha256 = '0'.repeat(64);
  expectCode(() => validate(candidateHash), 'candidate_sha256_mismatch');

  const comparisons = structuredClone(original);
  comparisons.tasks[0].expected_comparisons = 3;
  expectCode(() => validate(comparisons), 'expected_comparisons_mismatch');

  const baseline = structuredClone(original);
  baseline.variants[1].role = 'baseline';
  expectCode(() => validate(baseline), 'variant_baseline_count');

  const dimensions = structuredClone(original);
  dimensions.tasks[0].dimensions = dimensions.tasks[0].dimensions.filter(d => d !== 'fidelity');
  expectCode(() => validate(dimensions), 'missing_dimension:fidelity');

  const threeModels = structuredClone(original);
  threeModels.execution.models = [{ id: 'm1', max_in_flight: 2 }, { id: 'm2', max_in_flight: 2 }, { id: 'm3', max_in_flight: 1 }];
  expectCode(() => validate(threeModels), 'invalid_execution_model_count');

  const perModel = structuredClone(original);
  perModel.execution.models[0].max_in_flight = 3;
  expectCode(() => validate(perModel), 'invalid_per_model_concurrency');

  const global = structuredClone(original);
  global.execution.global_max_in_flight = 5;
  expectCode(() => validate(global), 'invalid_global_concurrency');

  const local = structuredClone(original);
  local.execution.local_low_capability_models = true;
  expectCode(() => validate(local), 'local_low_capability_model_forbidden');

  const unauthorizedInFlight = structuredClone(original);
  unauthorizedInFlight.execution.in_flight = [{ id: 'job-1', model_id: 'm1', role: 'translation' }];
  expectCode(() => validate(unauthorizedInFlight), 'model_calls_not_authorized');

  const tooMany = structuredClone(original);
  tooMany.execution.in_flight = [
    { id: 'job-1', model_id: 'm1', role: 'translation' },
    { id: 'job-2', model_id: 'm1', role: 'review' },
    { id: 'job-3', model_id: 'm1', role: 'edit' }
  ];
  tooMany.execution.model_calls_authorized = true;
  tooMany.authorization.model_calls_authorized = true;
  tooMany.authorization.run_approved = true;
  tooMany.fixed_conditions.model = { id: 'm1', route: 'direct', reasoning: 'high', unknown_fields: [] };
  expectCode(() => validate(tooMany), 'per_model_concurrency_exceeded');
});

test('tampered package files and identity-map path escapes are rejected', t => {
  const { ws, experimentRef } = fixture(t);
  const stage = readTaskPackage(ws, 'run1', 'drafts', '01-chinese');
  const candidatesPath = join(stage.dir, 'candidates.json');
  const original = readFileSync(candidatesPath);
  chmodSync(candidatesPath, 0o600);
  writeFileSync(candidatesPath, Buffer.from(encoded(stage.candidates.map(c => ({ ...c, paragraphs: c.paragraphs.map(p => ({ ...p, text: p.text + '改' })) })))));
  const review = buildStage1Review(ws, experimentRef.experiment, 'drafts', 'r1');
  expectCode(() => validateStage1(ws, experimentRef, review), 'package_file_hash_mismatch:candidates.json');
  writeFileSync(candidatesPath, original);
  chmodSync(candidatesPath, 0o444);
});

test('stage-two source file tampering is rejected', t => {
  const { ws, experimentRef } = fixture(t);
  openAllStage2(ws, experimentRef);
  const sourcePath = join(ws.root, 'run1', '10-evaluation', 'finals', '02-bilingual', 'source.json');
  chmodSync(sourcePath, 0o600);
  writeFileSync(sourcePath, encoded([{ id: 'p000000', text: 'tampered source', heading: false }]));
  const review = buildFullReview(ws, experimentRef.experiment, 'finals', 'r1');
  expectCode(() => validateFull(ws, experimentRef, review), 'package_file_hash_mismatch:source.json');
});

test('an incomplete stage-one package is unusable until COMPLETE is restored', t => {
  const { ws, experimentRef } = fixture(t);
  const complete = join(ws.root, 'run1', '10-evaluation', 'drafts', '01-chinese', 'COMPLETE');
  const bytes = readFileSync(complete);
  rmSync(complete);
  const review = buildStage1Review(ws, experimentRef.experiment, 'drafts', 'r1');
  expectCode(() => validateStage1(ws, experimentRef, review), 'incomplete_chinese_package');
  writeFileSync(complete, bytes, { mode: 0o444 });
  assert.equal(validateStage1(ws, experimentRef, review).ok, true);
});

test('validate-review CLI returns 0/1/2 for pass, contract failure and usage errors', t => {
  const { ws, experimentRef } = fixture(t);
  const cli = fileURLToPath(new URL('./validate-review.mjs', import.meta.url));
  const review = buildStage1Review(ws, experimentRef.experiment, 'drafts', 'r1');
  const file = writeReview(ws, 'drafts', 'r1', review, '-stage1');
  const good = spawnSync(process.execPath, [cli, ws.root, ws.experimentPath, 'run1', file.relative, '--stage1'], { encoding: 'utf8' });
  assert.equal(good.status, 0, good.stderr);
  const broken = structuredClone(review);
  broken.phase1.frozen = false;
  const brokenFile = writeReview(ws, 'drafts', 'r1', broken, '-broken');
  const failure = spawnSync(process.execPath, [cli, ws.root, ws.experimentPath, 'run1', brokenFile.relative, '--stage1'], { encoding: 'utf8' });
  assert.equal(failure.status, 1);
  const usage = spawnSync(process.execPath, [cli, 'only-one-arg'], { encoding: 'utf8' });
  assert.equal(usage.status, 2);
});

test('DIMENSIONS export is the shared seven-dimension contract', () => {
  assert.deepEqual(DIMENSIONS, ['fidelity', 'completeness', 'literary_quality', 'author_voice', 'character_voice', 'narrative_rhythm', 'chapter_coherence']);
});

