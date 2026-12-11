import test from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const PROBE = fileURLToPath(new URL('./isolation-probe.mjs', import.meta.url));
const REQUIRED = [
  'stage_read',
  'stage_read_only',
  'report_write',
  'secret_source_denied',
  'management_mapping_denied',
  'secret_list_denied',
  'git_history_denied',
  'network_no_external_interface'
];

function canSudo() {
  return spawnSync('sudo', ['-n', 'true'], { encoding: 'utf8' }).status === 0;
}
function runProbe(args) {
  return spawnSync('sudo', ['-n', process.execPath, PROBE, ...args], { encoding: 'utf8', timeout: 40000 });
}
function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'reword-probe-test-'));
  chmodSync(root, 0o755);
  const stage = join(root, 'stage');
  const secret = join(root, 'secret');
  const reports = join(root, 'reports');
  mkdirSync(stage, { mode: 0o755 });
  mkdirSync(secret, { mode: 0o700 });
  mkdirSync(reports, { mode: 0o777 });
  chmodSync(reports, 0o777);
  writeFileSync(join(stage, 'task.md'), 'synthetic stage\n', { mode: 0o444 });
  writeFileSync(join(secret, 'source.json'), '{"synthetic":"source"}\n', { mode: 0o600 });
  writeFileSync(join(secret, 'identity-map.json'), '{"synthetic":"mapping"}\n', { mode: 0o600 });
  writeFileSync(join(secret, '.git-config'), '[core]\n', { mode: 0o600 });
  chmodSync(stage, 0o555);
  chmodSync(join(stage, 'task.md'), 0o444);
  return {
    root,
    args: [
      '--actual', '--stage', stage, '--secret', secret, '--source', join(secret, 'source.json'),
      '--mapping', join(secret, 'identity-map.json'), '--reports', reports, '--git', join(secret, '.git-config')
    ],
    cleanup: () => {
      try { chmodSync(stage, 0o755); } catch (_) {}
      try { chmodSync(secret, 0o755); } catch (_) {}
      try { chmodSync(reports, 0o755); } catch (_) {}
      rmSync(root, { recursive: true, force: true });
    }
  };
}

test('synthetic fixture passes with real OS identity separation and a network namespace', t => {
  if (!canSudo()) { t.skip('sudo -n is unavailable; real identity separation cannot be probed'); return; }
  const result = runProbe([]);
  assert.equal(result.status, 0, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.equal(report.schema_version, 'reword-isolation-probe/1.0');
  assert.equal(report.synthetic, true);
  assert.equal(report.verdict, 'passed');
  assert.equal(report.identity_separation, true);
  assert.equal(report.network_isolated, true);
  assert.equal(report.environment.child_uid, 65534);
  assert.equal(report.environment.child_euid, 65534);
  for (const id of REQUIRED) assert.equal(report.checks.find(c => c.id === id)?.ok, true, id);
  assert.equal(report.checks.find(c => c.id === 'parent_env_denied')?.ok, true);
});

test('actual package permissions pass when stage is readable, reports writable and management denied', t => {
  if (!canSudo()) { t.skip('sudo -n is unavailable'); return; }
  const f = fixture();
  t.after(f.cleanup);
  const result = runProbe(f.args);
  assert.equal(result.status, 0, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.equal(report.synthetic, false);
  assert.equal(report.verdict, 'passed');
  for (const id of REQUIRED) assert.equal(report.checks.find(c => c.id === id)?.ok, true, id);
});

test('actual package with management readable by the evaluator fails the probe', t => {
  if (!canSudo()) { t.skip('sudo -n is unavailable'); return; }
  const f = fixture();
  t.after(f.cleanup);
  chmodSync(join(f.root, 'secret'), 0o755);
  chmodSync(join(f.root, 'secret', 'source.json'), 0o644);
  chmodSync(join(f.root, 'secret', 'identity-map.json'), 0o644);
  const result = runProbe(f.args);
  assert.equal(result.status, 1);
  const report = JSON.parse(result.stdout);
  assert.equal(report.verdict, 'failed');
  assert.equal(report.checks.find(c => c.id === 'secret_source_denied')?.ok, false);
  assert.equal(report.checks.find(c => c.id === 'management_mapping_denied')?.ok, false);
});

test('same-identity probe never claims verified isolation', t => {
  if (canSudo()) { t.skip('this host can perform real identity separation; run the non-root case manually'); return; }
  const result = spawnSync(process.execPath, [PROBE], { encoding: 'utf8', timeout: 40000 });
  const report = JSON.parse(result.stdout);
  assert.equal(report.verdict, 'failed');
  assert.equal(report.identity_separation, false);
  assert.notEqual(result.status, 0);
});
