import { chmodSync, existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

const PROBE_SCHEMA = 'reword-isolation-probe/1.0';
const CHILD_SOURCE = String.raw`
const fs = require('fs');
const os = require('os');
const cfg = JSON.parse(process.argv[1]);
function run(id, expectation, fn) {
  try {
    fn();
    return { id, ok: expectation === 'allow', expected: expectation, detail: null };
  } catch (e) {
    return { id, ok: expectation === 'deny', expected: expectation, detail: (e && (e.code || e.message)) || 'denied' };
  }
}
const checks = [];
checks.push(run('stage_read', 'allow', () => {
  const text = fs.readFileSync(cfg.stageFile, 'utf8');
  if (!text.trim()) throw new Error('empty_stage_file');
}));
checks.push(run('stage_read_only', 'deny', () => fs.writeFileSync(cfg.stageFile, 'probe')));
checks.push(run('report_write', 'allow', () => {
  fs.writeFileSync(cfg.reportFile, 'probe\n');
  fs.unlinkSync(cfg.reportFile);
}));
checks.push(run('secret_source_denied', 'deny', () => fs.readFileSync(cfg.secretSource)));
checks.push(run('management_mapping_denied', 'deny', () => fs.readFileSync(cfg.secretMapping)));
checks.push(run('secret_list_denied', 'deny', () => fs.readdirSync(cfg.secretDir)));
checks.push(run('git_history_denied', 'deny', () => fs.readFileSync(cfg.gitConfig)));
checks.push(run('parent_env_denied', 'deny', () => fs.readFileSync('/proc/' + cfg.parentPid + '/environ')));
const interfaces = os.networkInterfaces();
const external = Object.entries(interfaces).filter(([name, addresses]) => name !== 'lo' && addresses.some(a => !a.internal));
let routes = [];
try {
  routes = fs.readFileSync('/proc/net/route', 'utf8').trim().split('\n').slice(1).filter(l => l.trim());
} catch (_) {}
checks.push({
  id: 'network_no_external_interface',
  ok: external.length === 0 && routes.length === 0,
  expected: 'no non-loopback interface and no non-loopback route',
  detail: external.length ? external.map(([name]) => name).join(',') : (routes.length ? 'route_present' : 'none')
});
process.stdout.write(JSON.stringify({
  checks,
  uid: typeof process.getuid === 'function' ? process.getuid() : null,
  euid: typeof process.geteuid === 'function' ? process.geteuid() : null
}));
`;
const NOBODY_UID = 65534;
const NOBODY_GID = 65534;

function usage() {
  return 'usage: node isolation-probe.mjs [--actual --stage DIR --secret DIR --source FILE --mapping FILE --reports DIR --git FILE] [--out FILE] [--require-identity]';
}
function parseArgs(argv) {
  const options = { actual: false, requireIdentity: false, out: null, stage: null, secret: null, source: null, mapping: null, reports: null, git: null };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--actual') options.actual = true;
    else if (arg === '--require-identity') options.requireIdentity = true;
    else if (arg === '--out') options.out = argv[++i];
    else if (arg === '--stage') options.stage = argv[++i];
    else if (arg === '--secret') options.secret = argv[++i];
    else if (arg === '--source') options.source = argv[++i];
    else if (arg === '--mapping') options.mapping = argv[++i];
    else if (arg === '--reports') options.reports = argv[++i];
    else if (arg === '--git') options.git = argv[++i];
    else throw new Error(`unknown_argument:${arg}`);
  }
  if (options.actual) {
    for (const key of ['stage', 'secret', 'source', 'mapping', 'reports', 'git']) {
      if (!options[key]) throw new Error(`missing_argument:${key}`);
    }
  }
  return options;
}
function commandExists(path) {
  return existsSync(path);
}
function runChild({ command, env, cwd }) {
  const result = spawnSync(command[0], command.slice(1), {
    encoding: 'utf8',
    timeout: 30000,
    env,
    cwd
  });
  if (result.error) return { ok: false, error: result.error.code || result.error.message, stdout: result.stdout, stderr: result.stderr };
  let parsed = null;
  try { parsed = JSON.parse((result.stdout || '').trim()); } catch (_) {}
  return { ok: result.status === 0 && parsed && Array.isArray(parsed.checks), status: result.status, parsed, stdout: result.stdout, stderr: result.stderr };
}
function buildChildConfig(paths, parentPid) {
  return {
    stageFile: paths.stageFile,
    reportFile: join(paths.reports, `.probe-${process.pid}-${Date.now()}.txt`),
    secretSource: paths.source,
    secretMapping: paths.mapping,
    secretDir: paths.secret,
    gitConfig: paths.git,
    parentPid
  };
}
function childCommand({ useSetpriv, useNetns, config }) {
  const node = process.execPath;
  const unshare = existsSync('/usr/bin/unshare') ? '/usr/bin/unshare' : '/bin/unshare';
  const setpriv = existsSync('/usr/bin/setpriv') ? '/usr/bin/setpriv' : '/bin/setpriv';
  const args = [node, '-e', CHILD_SOURCE, JSON.stringify(config)];
  if (useNetns && useSetpriv) return [unshare, '--net', '--fork', '--', setpriv, `--reuid=${NOBODY_UID}`, `--regid=${NOBODY_GID}`, '--clear-groups', ...args];
  if (useSetpriv) return [setpriv, `--reuid=${NOBODY_UID}`, `--regid=${NOBODY_GID}`, '--clear-groups', ...args];
  return args;
}
function makeSyntheticFixture() {
  const root = mkdtempSync(join(tmpdir(), 'reword-isolation-'));
  chmodSync(root, 0o755);
  const stage = join(root, 'stage');
  const secret = join(root, 'secret');
  const reports = join(root, 'reports');
  mkdirSync(stage, { mode: 0o555 });
  mkdirSync(secret, { mode: 0o700 });
  mkdirSync(reports, { mode: 0o777 });
  chmodSync(reports, 0o777);
  const stageFile = join(stage, 'task.md');
  const source = join(secret, 'source.json');
  const mapping = join(secret, 'identity-map.json');
  const git = join(secret, '.git-config');
  writeFileSync(stageFile, 'SYNTHETIC-STAGE\n', { mode: 0o444 });
  writeFileSync(source, '{"paragraphs":[{"t":"SYNTHETIC-SECRET-SOURCE","h":false}]}\n', { mode: 0o600 });
  writeFileSync(mapping, '{"synthetic":"SYNTHETIC-SECRET-MAPPING"}\n', { mode: 0o600 });
  writeFileSync(git, '[core]\n\trepositoryformatversion = 0\n', { mode: 0o600 });
  chmodSync(stage, 0o555);
  chmodSync(stageFile, 0o444);
  return { root, stage, secret, reports, stageFile, source, mapping, git, synthetic: true };
}
function actualPaths(options) {
  return {
    stage: options.stage,
    secret: options.secret,
    reports: options.reports,
    stageFile: join(options.stage, 'task.md'),
    source: options.source,
    mapping: options.mapping,
    git: options.git,
    synthetic: false
  };
}
function main() {
  const options = parseArgs(process.argv.slice(2));
  const fixture = options.actual ? actualPaths(options) : makeSyntheticFixture();
  const root = fixture.synthetic ? fixture.root : null;
  const parentUid = typeof process.getuid === 'function' ? process.getuid() : null;
  const parentEuid = typeof process.geteuid === 'function' ? process.geteuid() : null;
  const isRoot = parentEuid === 0;
  const haveUnshare = commandExists('/usr/bin/unshare') || commandExists('/bin/unshare');
  const haveSetpriv = commandExists('/usr/bin/setpriv') || commandExists('/bin/setpriv');
  const useSetpriv = isRoot && haveSetpriv;
  const useNetns = haveUnshare && isRoot;
  if (fixture.synthetic && !useSetpriv) {
    // A same-identity probe is deliberately weakened; it is reported as not verified.
    chmodSync(fixture.secret, 0o000);
  }
  const config = buildChildConfig(fixture, process.pid);
  const env = { PATH: '/usr/local/bin:/usr/bin:/bin', HOME: '/tmp', TMPDIR: '/tmp', LANG: 'C.UTF-8' };
  const command = childCommand({ useSetpriv, useNetns, config });
  const child = runChild({ command, env, cwd: '/tmp' });
  let checks = [];
  let childUid = null, childEuid = null;
  if (child.ok) {
    checks = child.parsed.checks;
    childUid = child.parsed.uid;
    childEuid = child.parsed.euid;
  } else {
    checks = [{
      id: 'probe_execution',
      ok: false,
      expected: 'probe process runs and returns checks',
      detail: (child.error || child.stderr || child.stdout || `exit_${child.status}`).toString().slice(0, 500)
    }];
  }
  const identitySeparation = useSetpriv && childEuid === NOBODY_UID && childUid === NOBODY_UID;
  const networkCheck = checks.find(check => check.id === 'network_no_external_interface');
  const networkIsolated = useNetns && !!networkCheck && networkCheck.ok === true;
  const requiredIds = [
    'stage_read', 'stage_read_only', 'report_write', 'secret_source_denied',
    'management_mapping_denied', 'secret_list_denied', 'git_history_denied',
    'network_no_external_interface'
  ];
  if (identitySeparation) requiredIds.push('parent_env_denied');
  const failed = requiredIds.filter(id => checks.find(check => check.id === id)?.ok !== true);
  const verdict = failed.length === 0 && identitySeparation && networkIsolated && (!options.requireIdentity || identitySeparation) ? 'passed' : 'failed';
  const report = {
    schema_version: PROBE_SCHEMA,
    synthetic: fixture.synthetic,
    verdict,
    identity_separation: identitySeparation,
    network_isolated: networkIsolated,
    environment: {
      platform: process.platform,
      node: process.version,
      parent_uid: parentUid,
      parent_euid: parentEuid,
      child_uid: childUid,
      child_euid: childEuid,
      unshare_available: haveUnshare,
      setpriv_available: haveSetpriv,
      network_namespace: useNetns
    },
    checks,
    scope: fixture.synthetic
      ? 'Synthetic fixture probed with real OS identity separation and a network namespace; this does not verify a real model session, connectors, or a real evaluator runtime.'
      : 'Operator-supplied package probed with the actual filesystem permissions on this host; it does not verify model-session isolation, connectors, or a real evaluator runtime.',
    created_at: new Date().toISOString()
  };
  if (root) {
    try { chmodSync(fixture.secret, 0o700); } catch (_) {}
    rmSync(root, { recursive: true, force: true });
  }
  const text = JSON.stringify(report, null, 2) + '\n';
  if (options.out) writeFileSync(options.out, text, { mode: 0o600 });
  else process.stdout.write(text);
  process.exitCode = verdict === 'passed' ? 0 : 1;
}
try {
  main();
} catch (e) {
  console.error(`isolation-probe: ${e.message}; ${usage()}`);
  process.exitCode = 2;
}
