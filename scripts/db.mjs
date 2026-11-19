#!/usr/bin/env node
/**
 * Small Docker/Prisma helper used by the root package scripts so the commands
 * behave the same in PowerShell, cmd, and POSIX shells.
 *
 * Usage: node scripts/db.mjs <up|down|reset|logs|psql|demo-setup>
 */
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const command = process.argv[2];

function run(cmd, args, options = {}) {
  const result = spawnSync(cmd, args, {
    cwd: root,
    stdio: 'inherit',
    ...options,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

function docker(args) {
  run('docker', ['compose', ...args]);
}

function runPnpm(args) {
  if (process.platform === 'win32') {
    // pnpm is a .cmd shim; Node cannot spawn it directly without a shell.
    const command = ['pnpm', ...args].join(' ');
    run(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', command]);
    return;
  }
  run('pnpm', args);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForHealthy(timeoutSeconds = 120) {
  const deadline = Date.now() + timeoutSeconds * 1000;
  process.stdout.write('Waiting for hamclass-db to become healthy');
  while (Date.now() < deadline) {
    const result = spawnSync(
      'docker',
      ['inspect', '--format', '{{.State.Health.Status}}', 'hamclass-db'],
      { cwd: root, encoding: 'utf8' },
    );
    const status = (result.stdout || '').trim();
    if (status === 'healthy') {
      process.stdout.write(' ... healthy\n');
      return;
    }
    process.stdout.write('.');
    await sleep(1000);
  }
  console.error(
    `\nDatabase did not become healthy within ${timeoutSeconds}s. Run "pnpm db:logs".`,
  );
  process.exit(1);
}

async function dbUp() {
  docker(['up', '-d', 'db']);
  await waitForHealthy();
}

switch (command) {
  case 'up':
    await dbUp();
    break;
  case 'down':
    docker(['down']);
    break;
  case 'reset':
    console.log('Removing the named volume and all local database data...');
    docker(['down', '-v']);
    await dbUp();
    runPnpm(['db:migrate']);
    runPnpm(['db:seed']);
    break;
  case 'demo-setup':
    await dbUp();
    runPnpm(['db:migrate']);
    runPnpm(['db:seed']);
    break;
  case 'logs':
    docker(['logs', '-f', 'db']);
    break;
  case 'psql':
    docker(['exec', 'db', 'psql', '-U', 'postgres', '-d', 'tutoring']);
    break;
  default:
    console.error(
      'Usage: node scripts/db.mjs <up|down|reset|logs|psql|demo-setup>',
    );
    process.exit(1);
}
