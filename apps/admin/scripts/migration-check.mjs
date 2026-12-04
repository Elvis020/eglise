#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const migrationDirectory = 'apps/admin/supabase/migrations/';
const applyCommand = 'supabase --workdir apps/admin migration up --local';

function git(args, options = {}) {
  return execFileSync('git', args, {
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
    ...options
  });
}

function withTemporaryIndex(callback) {
  let indexPath;

  try {
    indexPath = process.env.GIT_INDEX_FILE || git(['rev-parse', '--git-path', 'index']).trim();
  } catch {
    throw new Error('Cannot locate the Git index. Run this command inside a Git repository.');
  }

  const temporaryDirectory = mkdtempSync(join(tmpdir(), 'eglise-migration-check-'));
  const temporaryIndex = join(temporaryDirectory, 'index');
  const env = { ...process.env, GIT_INDEX_FILE: temporaryIndex };
  const temporaryGit = (args) =>
    git(['-c', `core.hooksPath=${temporaryDirectory}`, ...args], { env });

  try {
    if (existsSync(resolve(indexPath))) {
      copyFileSync(resolve(indexPath), temporaryIndex);
    } else {
      temporaryGit(['read-tree', '--empty']);
    }

    return callback(temporaryGit);
  } finally {
    rmSync(temporaryDirectory, { recursive: true, force: true });
  }
}

function checkMigrations(temporaryGit) {
  let entries;

  try {
    const tree = temporaryGit(['write-tree']).trim();

    const directory = temporaryGit([
      'ls-tree',
      '-z',
      '--full-tree',
      tree,
      '--',
      migrationDirectory.slice(0, -1)
    ]);

    if (directory && !directory.startsWith('040000 tree ')) {
      throw new Error(
        `${migrationDirectory.slice(0, -1)}: migration directory must be a directory`
      );
    }

    entries = temporaryGit(['ls-tree', '-r', '-z', '--full-tree', tree, '--', migrationDirectory]);
  } catch (error) {
    if (error.message.includes('migration directory must be a directory')) throw error;

    throw new Error('Cannot read the proposed Git index. Resolve index errors and try again.');
  }

  const versions = new Map();
  const problems = [];

  for (const entry of entries.split('\0').filter(Boolean)) {
    const match = /^(\d+) (\w+) ([0-9a-f]+)\t([\s\S]+)$/.exec(entry);

    if (!match) {
      throw new Error('Cannot parse the proposed Git index.');
    }

    const [, mode, , , path] = match;

    if (!path.endsWith('.sql')) continue;

    const filename = basename(path);
    const version = /^(\d{12}|\d{14})_.+\.sql$/.exec(filename)?.[1];

    if (!['100644', '100755'].includes(mode)) {
      problems.push(`${path}: migration must be a regular file`);
    }

    if (!version || path !== `${migrationDirectory}${filename}`) {
      problems.push(`${path}: malformed migration filename`);
    } else if (versions.has(version)) {
      problems.push(`${path} and ${versions.get(version)}: duplicate version ${version}`);
    } else {
      versions.set(version, path);
    }
  }

  if (problems.length) {
    throw new Error(`Invalid migrations in the proposed commit:\n${problems.join('\n')}`);
  }

  const psqlEnv = Object.fromEntries(
    Object.entries(process.env).filter(([key]) => {
      const upper = key.toUpperCase();

      return !upper.startsWith('PG') || ['PGSERVICEFILE', 'PGPASSFILE'].includes(upper);
    })
  );

  const localDirectory = process.env.EGLISE_MIGRATION_CONFIG_DIR
    ? resolve(process.env.EGLISE_MIGRATION_CONFIG_DIR)
    : resolve(dirname(fileURLToPath(import.meta.url)), '../supabase/.local');

  for (const [variable, filename] of [
    ['PGSERVICEFILE', 'pg_service.conf'],
    ['PGPASSFILE', 'pgpass']
  ]) {
    const fallback = join(localDirectory, filename);

    if (!psqlEnv[variable] && existsSync(fallback)) psqlEnv[variable] = fallback;
  }

  psqlEnv.PGCONNECT_TIMEOUT = '5';
  psqlEnv.PGOPTIONS = '-c statement_timeout=5000';

  let output;

  try {
    output = execFileSync(
      'psql',
      [
        '-X',
        '-w',
        '-A',
        '-t',
        '-q',
        '-v',
        'ON_ERROR_STOP=1',
        '-d',
        'service=eglise_dev',
        '-c',
        'SELECT version FROM supabase_migrations.schema_migrations'
      ],
      {
        encoding: 'utf8',
        env: psqlEnv,
        timeout: 12000,
        maxBuffer: 16 * 1024 * 1024,
        stdio: ['ignore', 'pipe', 'pipe']
      }
    );
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw new Error('Cannot verify migrations: psql is not installed or not on PATH.');
    }

    if (error.code === 'ETIMEDOUT') {
      throw new Error('Cannot verify migrations: the database check timed out.');
    }

    const detail = String(error.stderr || '');

    if (/definition of service|service file.*(not found|could not be opened)/i.test(detail)) {
      throw new Error(
        'Cannot verify migrations: PostgreSQL service eglise_dev is not configured. Check the local service file.'
      );
    }

    if (/permission denied|relation .* does not exist|schema .* does not exist/i.test(detail)) {
      throw new Error(
        'Cannot verify migrations: the migration ledger is missing or unreadable. Check the local database and ledger permissions.'
      );
    }

    throw new Error(
      'Cannot verify migrations: cannot connect to PostgreSQL service eglise_dev. Check its configuration and the local database.'
    );
  }

  const applied = new Set(
    output
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
  );
  const missing = [...versions]
    .filter(([version]) => !applied.has(version))
    .map(([, path]) => path);

  if (missing.length) {
    throw new Error(
      `Migrations missing from the development database:\n${missing.join('\n')}\nApply them with: ${applyCommand}\nIf the CLI flags an older pending migration, review migration ordering and whether --include-all is appropriate.`
    );
  }

  return versions.size;
}

function checkedAdd(paths) {
  const hasSeparator = paths[0] === '--';

  if (hasSeparator) paths = paths.slice(1);
  if (!paths.length || (!hasSeparator && paths.some((path) => path.startsWith('-')))) {
    throw new Error(
      'Usage: migration-check.mjs add -- <pathspecs> (ordinary noninteractive paths only).'
    );
  }

  withTemporaryIndex((temporaryGit) => {
    try {
      temporaryGit(['add', '--', ...paths]);
    } catch (error) {
      throw new Error(`Git staging failed: ${String(error.stderr || '').trim()}`);
    }

    checkMigrations(temporaryGit);
    execFileSync('git', ['add', '--', ...paths], { stdio: 'inherit' });
  });
}

try {
  const [command, ...args] = process.argv.slice(2);

  if (command === 'check' && args.length === 0) {
    const count = withTemporaryIndex(checkMigrations);

    console.log(`Verified ${count} migration versions on eglise_dev.`);
  } else if (command === 'add') {
    checkedAdd(args);
  } else {
    throw new Error('Usage: migration-check.mjs check | add -- <pathspecs>');
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
