import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const migrationDir = 'apps/admin/supabase/migrations';
const scripts = 'apps/admin/scripts';
const sourceScripts = fileURLToPath(new URL('../scripts/', import.meta.url));
const first = '202610050001';
const second = '20261203103000';
const pending = '20261203113000';

let temp: string;
let repo: string;
let env: NodeJS.ProcessEnv;

function run(program: string, args: string[], cwd = repo, extraEnv: NodeJS.ProcessEnv = {}) {
  const result = spawnSync(program, args, {
    cwd,
    env: { ...env, ...extraEnv },
    encoding: 'utf8',
    timeout: 15000
  });

  if (result.error) throw result.error;

  return { status: result.status, output: result.stdout + result.stderr };
}

function git(...args: string[]) {
  const result = run('git', args);

  expect(result.status, result.output).toBe(0);

  return result.output.trim();
}

function hooks(command: 'install' | 'uninstall') {
  return run(process.execPath, [join(repo, scripts, 'migration-hooks.mjs'), command]);
}

function check() {
  return run(process.execPath, [join(repo, scripts, 'migration-check.mjs'), 'check']);
}

function writeMigration(version: string, name = 'test') {
  const path = `${migrationDir}/${version}_${name}.sql`;

  writeFileSync(join(repo, path), 'select 1;\n');

  return path;
}

function record(...versions: string[]) {
  writeFileSync(join(temp, 'versions'), versions.join('\n') + '\n');
}

beforeEach(() => {
  temp = mkdtempSync(join(tmpdir(), 'eglise git checks-'));
  repo = join(temp, 'checkout');
  env = {
    HOME: temp,
    PATH: temp + ':' + process.env.PATH,
    TMPDIR: temp,
    LC_ALL: 'C',
    GIT_CONFIG_NOSYSTEM: '1'
  };

  mkdirSync(join(repo, scripts), { recursive: true });
  mkdirSync(join(repo, migrationDir), { recursive: true });

  for (const file of ['migration-check.mjs', 'migration-hooks.mjs']) {
    copyFileSync(join(sourceScripts, file), join(repo, scripts, file));
  }

  // Substitute only the database client. The commits, index operations and hooks use real Git.
  writeFileSync(
    join(temp, 'psql'),
    '#!/bin/sh\nbase=$(dirname "$0")\necho query >> "$base/calls"\nif test -f "$base/offline"; then exit 2; fi\ncat "$base/versions"\n',
    { mode: 0o755 }
  );

  git('init', '--quiet');
  git('config', 'user.name', 'Test');
  git('config', 'user.email', 'test@example.invalid');
  writeFileSync(join(repo, 'README'), 'initial\n');
  writeMigration(first);
  writeMigration(second);
  record(first, second);
  git('add', '.');
  git('commit', '--quiet', '-m', 'fixture');
});

afterEach(() => {
  rmSync(temp, { recursive: true, force: true });
});

describe('migration checks in a Git checkout', { timeout: 30000 }, () => {
  it('checks historical versions on code-only commits and distinguishes an unreadable ledger', () => {
    expect(hooks('install').status).toBe(0);
    writeFileSync(join(repo, 'README'), 'change\n');
    git('add', 'README');

    for (const missing of [first, second]) {
      record(missing === first ? second : first);
      const result = run('git', ['commit', '-m', 'pending']);

      expect(result.status).not.toBe(0);
      expect(result.output).toContain(missing + '_test.sql');
    }

    record();
    const empty = check();

    expect(empty.status).not.toBe(0);
    expect(empty.output).toContain(first + '_test.sql');
    expect(empty.output).toContain(second + '_test.sql');

    writeFileSync(join(temp, 'offline'), '');
    const offline = check();

    expect(offline.status).not.toBe(0);
    expect(offline.output).not.toContain(first + '_test.sql');
    rmSync(join(temp, 'offline'));
    record(first, second, pending);
    git('commit', '-m', 'all versions recorded');
  });

  it('uses the commit-specific index for path-only, amend, intent-to-add and alternate-index commits', () => {
    expect(hooks('install').status).toBe(0);
    const migration = writeMigration(pending);

    git('add', '-N', '--', migration);
    writeFileSync(join(repo, 'README'), 'only this file\n');
    git('commit', '--only', '-m', 'README only', '--', 'README');
    git('commit', '--amend', '--no-edit');
    expect(git('ls-tree', '-r', '--name-only', 'HEAD')).not.toContain(migration);
    const all = run('git', ['commit', '-am', 'include intent-to-add']);

    expect(all.status).not.toBe(0);
    expect(all.output).toContain(pending);

    const alternate = { GIT_INDEX_FILE: join(temp, 'alternate-index') };

    expect(run('git', ['read-tree', 'HEAD'], repo, alternate).status).toBe(0);
    expect(run('git', ['add', '--', migration], repo, alternate).status).toBe(0);
    const modified = run('git', ['commit', '-m', 'alternate'], repo, alternate);

    expect(modified.status).not.toBe(0);
    expect(modified.output).toContain(pending);
  });

  it('previews just the requested paths from a subdirectory and preserves partial staging on failure', () => {
    expect(hooks('install').status).toBe(0);
    const migration = writeMigration(pending);
    const from = join(repo, 'apps/admin');
    const partial = 'select 2;\n';

    writeFileSync(join(repo, migrationDir, first + '_test.sql'), partial);
    git('add', '--', `${migrationDir}/${first}_test.sql`);
    writeFileSync(join(repo, migrationDir, first + '_test.sql'), 'select 3;\n');
    writeFileSync(join(repo, 'README'), 'new text\n');
    const subset = run('git', ['add-checked', '--', '../../README'], from);

    expect(subset.status, subset.output).toBe(0);
    expect(git('show', ':README')).toBe('new text');
    expect(git('show', `:${migrationDir}/${first}_test.sql`)).toBe(partial.trim());
    const indexBefore = readFileSync(join(repo, '.git/index'));
    const failed = run(
      'git',
      ['add-checked', '--', `supabase/migrations/${pending}_test.sql`],
      from
    );

    expect(failed.status).not.toBe(0);
    expect(failed.output).toContain(pending);
    expect(readFileSync(join(repo, '.git/index'))).toEqual(indexBefore);
    expect(git('ls-files', '--', migration)).toBe('');
    record(first, second, pending);
    expect(run('git', ['add-checked', '--', migration]).status).toBe(0);
    expect(git('ls-files', '--', migration)).toBe(migration);
  });

  it('rejects duplicate versions, malformed filenames and symlinks', () => {
    const duplicate = writeMigration(first, 'copy');

    git('add', '--', duplicate);
    expect(check().status).not.toBe(0);
    git('restore', '--staged', '--', duplicate);

    for (const name of ['invalid.sql', pending + '_symlink.sql']) {
      const relative = `${migrationDir}/${name}`;

      if (name.startsWith(pending)) {
        symlinkSync(first + '_test.sql', join(repo, relative));
      } else {
        writeFileSync(join(repo, relative), 'select 1;\n');
      }

      git('add', '--', relative);
      const result = check();

      expect(result.status).not.toBe(0);
      expect(result.output).toContain(name);
      git('restore', '--staged', '--', relative);
    }

    rmSync(join(repo, migrationDir), { recursive: true });
    symlinkSync('../../scripts', join(repo, migrationDir));
    git('add', '-A', '--', migrationDir);
    const replacedDirectory = check();

    expect(replacedDirectory.status).not.toBe(0);
    expect(replacedDirectory.output).toContain(migrationDir);
  });

  it('chains inherited hooks once, propagates an identity failure and restores the inherited configuration', () => {
    const original = join(temp, 'identity hooks');
    const log = join(repo, '.git', 'identity-calls');

    mkdirSync(original);
    writeFileSync(
      join(original, 'pre-commit'),
      '#!/bin/sh\necho run >> .git/identity-calls\ntest ! -f .git/reject\n',
      { mode: 0o755 }
    );
    writeFileSync(join(original, 'helper.sh'), 'echo run >> .git/post-calls\n');
    writeFileSync(join(original, 'post-commit'), '#!/bin/sh\n. "$(dirname "$0")/helper.sh"\n', {
      mode: 0o755
    });
    git('config', '--global', 'core.hooksPath', original);
    expect(hooks('install').status).toBe(0);
    expect(hooks('install').status).toBe(0);
    // Installers may probe the hook before activation. Count only the following commits.
    writeFileSync(log, '');
    writeFileSync(join(temp, 'calls'), '');
    writeFileSync(join(repo, '.git/reject'), '');
    expect(run('git', ['commit', '--allow-empty', '-m', 'reject']).status).not.toBe(0);
    expect(readFileSync(join(temp, 'calls'), 'utf8')).toBe('');
    rmSync(join(repo, '.git/reject'));
    git('commit', '--allow-empty', '-m', 'allow');
    expect(readFileSync(log, 'utf8')).toBe('run\nrun\n');
    expect(readFileSync(join(repo, '.git/post-calls'), 'utf8')).toBe('run\n');
    expect(readFileSync(join(temp, 'calls'), 'utf8')).toBe('query\n');
    expect(hooks('uninstall').status).toBe(0);
    expect(git('config', '--get', 'core.hooksPath')).toBe(original);
    expect(run('git', ['config', '--local', '--get', 'core.hooksPath']).status).toBe(1);
    expect(run('git', ['config', '--local', '--get', 'alias.add-checked']).status).toBe(1);
  });

  it('keeps checking older checkouts and restores an explicit disabled hook directory', () => {
    git('config', '--local', 'core.hooksPath', '/dev/null');
    expect(hooks('install').status).toBe(0);
    rmSync(join(repo, scripts, 'migration-check.mjs'));
    writeFileSync(join(repo, 'README'), 'work on older branch\n');
    git('add-checked', '--', 'README');
    git('commit', '-m', 'works without the checkout copy');
    record(second);
    const failed = run('git', ['commit', '--allow-empty', '-m', 'missing older migration']);

    expect(failed.status).not.toBe(0);
    expect(failed.output).toContain(first + '_test.sql');
    expect(hooks('uninstall').status).toBe(0);
    expect(git('config', '--get', 'core.hooksPath')).toBe('/dev/null');
  });

  it('leaves prior Git settings in place if database verification fails during installation', () => {
    const original = join(temp, 'custom-hooks');

    mkdirSync(original);
    git('config', '--local', 'core.hooksPath', original);
    writeFileSync(join(temp, 'offline'), '');
    expect(hooks('install').status).not.toBe(0);
    expect(git('config', '--local', '--get', 'core.hooksPath')).toBe(original);
    expect(run('git', ['config', '--local', '--get', 'alias.add-checked']).status).toBe(1);
  });

  it('checks the previous hook before activation from the admin subdirectory', () => {
    const previous = join(temp, 'identity');
    const args = [join(repo, scripts, 'migration-hooks.mjs'), 'install'];

    mkdirSync(previous);
    writeFileSync(join(previous, 'pre-commit'), '#!/bin/sh\nexit 7\n', { mode: 0o755 });
    git('config', '--global', 'core.hooksPath', previous);
    expect(run(process.execPath, args, join(repo, 'apps/admin')).status).not.toBe(0);
    expect(git('config', '--get', 'core.hooksPath')).toBe(previous);
    expect(run('git', ['config', '--local', '--get', 'alias.add-checked']).status).toBe(1);
    writeFileSync(join(previous, 'pre-commit'), '#!/bin/sh\nexit 0\n');
    const installed = run(process.execPath, args, join(repo, 'apps/admin'));

    expect(installed.status, installed.output).toBe(0);
    expect(git('rev-parse', '--git-path', 'hooks')).toContain(join(repo, '.git'));
  });
});
