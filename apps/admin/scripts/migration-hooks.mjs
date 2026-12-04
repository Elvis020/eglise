import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  accessSync,
  chmodSync,
  constants,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync
} from 'node:fs';
import { join, resolve } from 'node:path';

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { encoding: 'utf8', ...options });

  if (result.error || result.status !== 0) {
    throw new Error(
      result.error?.message ||
        result.stderr?.trim() ||
        `${command} exited with status ${result.status}`
    );
  }

  return result.stdout?.replace(/\n$/, '') ?? '';
}

function git(...args) {
  return run('git', args);
}

function config(scope, key, path = false) {
  const result = spawnSync(
    'git',
    ['config', ...scope, ...(path ? ['--path'] : []), '--get-all', key],
    { encoding: 'utf8' }
  );

  if (result.status === 1) return [];
  if (result.status !== 0) throw new Error(result.stderr.trim() || `Cannot read ${key}`);

  return result.stdout.replace(/\n$/, '').split('\n');
}

function quote(value) {
  return `'${value.replaceAll("'", "'\\''")}'`;
}

function executable(path) {
  try {
    accessSync(path, constants.X_OK);

    return !lstatSync(path).isDirectory();
  } catch {
    return false;
  }
}

function hookContents(name, original, checker, configDir) {
  const oldHook = `${quote(original)}/${quote(name)}`;

  if (name === 'pre-commit') {
    return `#!/bin/sh\nif [ -x ${oldHook} ]; then\n  ${oldHook} "$@" || exit $?\nfi\n[ -n "${'${EGLISE_MIGRATION_CONFIG_DIR:-}'}" ] || EGLISE_MIGRATION_CONFIG_DIR=${quote(configDir)}\nexport EGLISE_MIGRATION_CONFIG_DIR\nexec node ${quote(checker)} check\n`;
  }

  return `#!/bin/sh\nif [ -x ${oldHook} ]; then\n  exec ${oldHook} "$@"\nfi\n`;
}

function createHook(directory, name, original, configDir) {
  const path = join(directory, name);

  const content = hookContents(name, original, join(directory, 'migration-check.mjs'), configDir);

  writeFileSync(path, content, { flag: 'wx' });
  chmodSync(path, 0o755);

  return { content };
}

function verifyInstalled(state, directory) {
  const localHooks = config(['--local'], 'core.hooksPath');
  const localAlias = config(['--local'], 'alias.add-checked');
  const activeHooks = config([], 'core.hooksPath');
  const activeAlias = config([], 'alias.add-checked');

  if (
    localHooks.length !== 1 ||
    localHooks[0] !== directory ||
    localAlias.length !== 1 ||
    localAlias[0] !== state.alias ||
    activeHooks.at(-1) !== directory ||
    activeAlias.at(-1) !== state.alias
  ) {
    throw new Error(
      'Installed Git configuration has changed or is overridden; refusing to overwrite it.'
    );
  }

  const entries = readdirSync(directory).sort();
  const expected = ['state.json', 'migration-check.mjs', ...Object.keys(state.hooks)].sort();

  if (JSON.stringify(entries) !== JSON.stringify(expected))
    throw new Error('Installed hook directory has changed; inspect it before continuing.');

  const checker = join(directory, 'migration-check.mjs');

  if (!lstatSync(checker).isFile() || hash(readFileSync(checker)) !== state.checkerHash) {
    throw new Error('Installed migration checker has changed; refusing to overwrite it.');
  }

  for (const [name, hook] of Object.entries(state.hooks)) {
    const path = join(directory, name);
    const info = lstatSync(path);
    const valid =
      info.isFile() && (info.mode & 0o777) === 0o755 && readFileSync(path, 'utf8') === hook.content;

    if (!valid) throw new Error(`Installed hook ${name} has changed; refusing to overwrite it.`);
  }
}

function hash(content) {
  return createHash('sha256').update(content).digest('hex');
}

function isDirectory(path) {
  return existsSync(path) && statSync(path).isDirectory();
}

function main() {
  const action = process.argv[2];

  if (!['install', 'uninstall'].includes(action) || process.argv.length !== 3)
    throw new Error('Usage: node migration-hooks.mjs install|uninstall');

  const root = git('rev-parse', '--show-toplevel');
  const commonDir = git('rev-parse', '--path-format=absolute', '--git-common-dir');
  const directory = join(commonDir, 'eglise-migration-hooks');
  const stateFile = join(directory, 'state.json');
  const existing = existsSync(stateFile) ? JSON.parse(readFileSync(stateFile, 'utf8')) : null;
  const source = join(root, 'apps/admin/scripts/migration-check.mjs');

  if (action === 'uninstall') {
    if (!existing) throw new Error('Migration hooks are not installed in this clone.');
    verifyInstalled(existing, directory);
    git('config', '--local', '--unset-all', 'core.hooksPath');

    for (const value of existing.previousHooks)
      git('config', '--local', '--add', 'core.hooksPath', value);

    git('config', '--local', '--unset-all', 'alias.add-checked');
    rmSync(directory, { recursive: true });
    console.log('Migration hooks uninstalled; previous hook configuration restored.');

    return;
  }

  if (existing) {
    verifyInstalled(existing, directory);
    const candidate = readFileSync(source);
    const trial = mkdtempSync(join(commonDir, 'eglise-migration-trial-'));

    try {
      writeFileSync(join(trial, 'migration-check.mjs'), candidate);
      createHook(trial, 'pre-commit', existing.original, existing.configDir);
      run('git', ['-c', `core.hooksPath=${trial}`, 'hook', 'run', 'pre-commit'], {
        cwd: root,
        stdio: 'inherit'
      });

      // A concurrent commit must see a complete checker throughout a refresh.
      renameSync(join(trial, 'migration-check.mjs'), join(directory, 'migration-check.mjs'));
    } finally {
      rmSync(trial, { recursive: true, force: true });
    }

    existing.checkerHash = hash(candidate);
    const originalDir = resolve(root, existing.original);

    for (const name of Object.keys(existing.hooks)) {
      if (name !== 'pre-commit' && !executable(join(originalDir, name))) {
        rmSync(join(directory, name));
        delete existing.hooks[name];
      }
    }

    if (isDirectory(originalDir)) {
      for (const name of readdirSync(originalDir)) {
        if (
          name.endsWith('.sample') ||
          existing.hooks[name] ||
          !executable(join(originalDir, name))
        )
          continue;

        existing.hooks[name] = createHook(directory, name, existing.original, existing.configDir);
      }
    }

    writeFileSync(stateFile, JSON.stringify(existing, null, 2) + '\n');
    console.log('Migration hooks are already installed; active hooks refreshed.');

    return;
  }

  if (existsSync(directory)) throw new Error(`Hook directory already exists: ${directory}`);
  if (config([], 'alias.add-checked').length)
    throw new Error('Git alias add-checked already exists; refusing to replace it.');

  const previousHooks = config(['--local'], 'core.hooksPath');
  const active = config([], 'core.hooksPath', true);
  const scope = spawnSync('git', ['config', '--show-scope', '--get', 'core.hooksPath'], {
    encoding: 'utf8'
  });

  if (scope.status === 0 && /^(worktree|command)\s/.test(scope.stdout))
    throw new Error(
      'A worktree or command override of core.hooksPath is active; remove it before installing.'
    );

  const original = active.at(-1) ?? join(commonDir, 'hooks');
  const originalDir = resolve(root, original);

  if (originalDir === directory)
    throw new Error('The effective hook directory would recurse into itself.');

  const names = new Set(['pre-commit']);

  if (isDirectory(originalDir)) {
    for (const name of readdirSync(originalDir)) {
      if (!name.endsWith('.sample') && executable(join(originalDir, name))) names.add(name);
    }
  }

  const configDir = join(root, 'apps/admin/supabase/.local');
  const alias = `!f() { cd "${'${GIT_PREFIX:-.}'}" || exit; [ -n "${'${EGLISE_MIGRATION_CONFIG_DIR:-}'}" ] || EGLISE_MIGRATION_CONFIG_DIR=${quote(configDir)}; export EGLISE_MIGRATION_CONFIG_DIR; node ${quote(join(directory, 'migration-check.mjs'))} add "$@"; }; f`;
  const candidate = readFileSync(source);
  const state = {
    previousHooks,
    alias,
    original,
    configDir,
    checkerHash: hash(candidate),
    hooks: {}
  };

  mkdirSync(directory);

  try {
    writeFileSync(join(directory, 'migration-check.mjs'), candidate, { flag: 'wx' });

    for (const name of names) {
      state.hooks[name] = createHook(directory, name, original, configDir);
    }

    writeFileSync(stateFile, JSON.stringify(state, null, 2) + '\n', { flag: 'wx' });
    run('git', ['-c', `core.hooksPath=${directory}`, 'hook', 'run', 'pre-commit'], {
      cwd: root,
      stdio: 'inherit'
    });
    git('config', '--local', '--replace-all', 'core.hooksPath', directory);
    git('config', '--local', 'alias.add-checked', alias);
    verifyInstalled(state, directory);
  } catch (error) {
    if (config(['--local'], 'core.hooksPath').join('\n') === directory) {
      git('config', '--local', '--unset-all', 'core.hooksPath');
      for (const value of previousHooks) git('config', '--local', '--add', 'core.hooksPath', value);
    }

    if (config(['--local'], 'alias.add-checked').join('\n') === alias)
      git('config', '--local', '--unset-all', 'alias.add-checked');
    rmSync(directory, { recursive: true, force: true });
    throw error;
  }

  console.log('Migration hooks installed. Use git add-checked -- <paths> for checked staging.');
}

try {
  main();
} catch (error) {
  console.error(`Migration hook setup: ${error.message}`);
  process.exitCode = 1;
}
