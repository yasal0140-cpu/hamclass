#!/usr/bin/env node
/**
 * Restore, rollback and migration-recovery drill against local staging.
 *
 * Prerequisites:
 *   1. node scripts/staging.mjs reset     # clean staging DB + seed + files
 *   2. node scripts/staging.mjs api       # in another terminal (port 3101)
 *   3. node scripts/restore-drill.mjs
 *
 * The drill:
 *   - creates a paid download and records its database/object-storage state
 *   - takes a custom-format pg_dump and a copy of the staging resource files
 *   - writes a post-backup order
 *   - applies a simulated incompatible migration and a deliberately failing
 *     migration in a temporary migrations directory
 *   - verifies the running artifact breaks and readiness stays green
 *   - deletes the resource files to simulate object-storage loss
 *   - restores the database and files, then verifies counts, hashes,
 *     download authorization, probes, migrations and append-only triggers
 *
 * This is local, single-node staging with the mock payment provider, not a
 * hosted or production-equivalent restore. Evidence contains ids, statuses,
 * hashes and timings only: no cookies, tokens, download URLs or file contents.
 */
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const apiDir = path.join(root, 'api');
const container = 'hamclass-db-staging';
const database = 'tutoring_staging';
const BASE = (process.env.API_URL || 'http://127.0.0.1:3101').replace(
  /\/$/,
  '',
);
const WEB_ORIGIN = process.env.CORS_ORIGIN || 'http://localhost:3100';
const STAGING_ENV_PATH = path.join(apiDir, '.env.staging.local');
const STORAGE_DIR = path.join(apiDir, 'private-storage', 'staging');
const EVIDENCE_PATH = path.join(
  root,
  'docs',
  'runbooks',
  'restore-drill-evidence.json',
);
const RESOURCE_A = '00000000-0000-4000-8000-000000000201';
const RESOURCE_B = '00000000-0000-4000-8000-000000000202';
const RUN_ID = new Date().toISOString().replace(/[:.]/g, '-');
const WORK_DIR = path.join(os.tmpdir(), 'hamclass-restore-drill', RUN_ID);
const STARTED_AT = new Date().toISOString();

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function sha256(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

function sha256File(file) {
  return sha256(fs.readFileSync(file));
}

function brief(value, limit = 400) {
  if (value === undefined || value === null) return '';
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  return text.length > limit ? `${text.slice(0, limit)}...` : text;
}

function readEnvFile(file) {
  const values = {};
  if (!fs.existsSync(file)) return values;
  for (const rawLine of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const index = line.indexOf('=');
    if (index === -1) continue;
    values[line.slice(0, index).trim()] = line.slice(index + 1).trim();
  }
  return values;
}

const stagingEnv = readEnvFile(STAGING_ENV_PATH);
const PAYMENT_WEBHOOK_SECRET =
  process.env.PAYMENT_WEBHOOK_SECRET || stagingEnv.PAYMENT_WEBHOOK_SECRET || '';
const DATABASE_URL =
  process.env.DATABASE_URL ||
  stagingEnv.DATABASE_URL ||
  'postgresql://postgres:tutoring123@127.0.0.1:5435/tutoring_staging';

const checks = [];
const drills = [];
let currentDrill = 'setup';

function expect(name, condition, detail = '') {
  const pass = Boolean(condition);
  checks.push({ drill: currentDrill, name, pass, detail: brief(detail) });
  console.log(
    `[${pass ? 'PASS' : 'FAIL'}] ${currentDrill}: ${name}${
      detail ? ` - ${brief(detail)}` : ''
    }`,
  );
  if (!pass) {
    throw new Error(
      `Check failed: ${name}${detail ? ` (${brief(detail)})` : ''}`,
    );
  }
}

async function drill(name, fn) {
  currentDrill = name;
  const startedAt = new Date().toISOString();
  console.log(`\n=== ${name} ===`);
  try {
    const data = await fn();
    drills.push({
      name,
      status: 'completed',
      startedAt,
      completedAt: new Date().toISOString(),
      data,
    });
    return data;
  } catch (error) {
    drills.push({
      name,
      status: 'failed',
      startedAt,
      completedAt: new Date().toISOString(),
      error: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
}

function docker(args, options = {}) {
  return spawnSync('docker', args, {
    cwd: root,
    encoding: 'utf8',
    ...options,
  });
}

function dockerMust(args, options = {}) {
  const result = docker(args, options);
  if (result.status !== 0) {
    throw new Error(
      `docker ${args.join(' ')} failed: ${(result.stderr || result.stdout || '').trim()}`,
    );
  }
  return result;
}

function psql(sql) {
  const result = dockerMust(
    [
      'exec',
      '-i',
      container,
      'psql',
      '-U',
      'postgres',
      '-d',
      database,
      '-t',
      '-A',
      '-v',
      'ON_ERROR_STOP=1',
    ],
    { input: sql },
  );
  return result.stdout.trim();
}

function scalar(sql) {
  return Number(psql(sql));
}

function runPnpm(args, extraEnv = {}) {
  const env = { ...process.env, ...stagingEnv, ...extraEnv };
  const command = ['pnpm', ...args]
    .map((part) => (/\s/.test(part) ? `"${part}"` : part))
    .join(' ');
  return spawnSync(
    process.env.ComSpec || 'cmd.exe',
    ['/d', '/s', '/c', command],
    {
      cwd: root,
      env,
      encoding: 'utf8',
    },
  );
}

function walkFiles(dir, prefix = '') {
  if (!fs.existsSync(dir)) return [];
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const absolute = path.join(dir, entry.name);
    const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      files.push(...walkFiles(absolute, relative));
    } else if (entry.isFile()) {
      files.push({ path: relative, absolute });
    }
  }
  return files.sort((a, b) => a.path.localeCompare(b.path));
}

function storageSnapshot(dir) {
  return walkFiles(dir).map((file) => {
    const buffer = fs.readFileSync(file.absolute);
    return {
      path: file.path,
      bytes: buffer.length,
      sha256: sha256(buffer),
    };
  });
}

function snapshotsMatch(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}

async function api(session, method, route, body, extraHeaders = {}) {
  const headers = {
    Origin: WEB_ORIGIN,
    Referer: `${WEB_ORIGIN}/`,
    ...extraHeaders,
  };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const cookie = session
    ? Object.entries(session.cookies)
        .map(([key, value]) => `${key}=${value}`)
        .join('; ')
    : '';
  if (cookie) headers.Cookie = cookie;

  const response = await fetch(`${BASE}${route}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: 'manual',
  });

  if (session) {
    const lines =
      typeof response.headers.getSetCookie === 'function'
        ? response.headers.getSetCookie()
        : [];
    for (const line of lines) {
      const [pair] = line.split(';');
      const index = pair.indexOf('=');
      if (index === -1) continue;
      const key = pair.slice(0, index).trim();
      const value = pair.slice(index + 1).trim();
      if (value === '') delete session.cookies[key];
      else session.cookies[key] = value;
    }
  }

  const text = await response.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: response.status, body: json, text };
}

async function login(identifier, password) {
  const session = { label: identifier, cookies: {} };
  const response = await api(session, 'POST', '/api/v1/users/login', {
    identifier,
    password,
  });
  return { session, response, user: response.body?.user ?? null };
}

// Dropping and recreating the database under a live API leaves pooled
// connections stale ("Server has closed the connection") until each one is
// replaced. A real recovery also restarts the app; keep the API running here
// and retry the first post-restore reads instead.
async function apiAfterRestore(session, method, route, body, attempts = 8) {
  let result;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    result = await api(session, method, route, body);
    if (result.status < 500) return { ...result, attempts: attempt };
    if (attempt < attempts) await sleep(1000);
  }
  return { ...result, attempts };
}

async function loginAfterRestore(identifier, password, attempts = 8) {
  const session = { label: identifier, cookies: {} };
  const response = await apiAfterRestore(
    session,
    'POST',
    '/api/v1/users/login',
    { identifier, password },
    attempts,
  );
  return {
    session,
    response,
    user: response.body?.user ?? null,
    attempts: response.attempts,
  };
}

function paymentWebhook(body) {
  if (!PAYMENT_WEBHOOK_SECRET) {
    throw new Error(
      'PAYMENT_WEBHOOK_SECRET is missing; run "node scripts/staging.mjs reset" first',
    );
  }
  return api(null, 'POST', '/api/v1/payments/webhook', body, {
    'x-payment-webhook-secret': PAYMENT_WEBHOOK_SECRET,
  });
}

async function fetchBinary(route) {
  const url = route.startsWith('http') ? route : `${BASE}${route}`;
  const response = await fetch(url, {
    headers: { Origin: WEB_ORIGIN, Referer: `${WEB_ORIGIN}/` },
    redirect: 'manual',
  });
  const buffer = Buffer.from(await response.arrayBuffer());
  return {
    status: response.status,
    size: buffer.length,
    sha256: sha256(buffer),
    contentType: response.headers.get('content-type'),
    disposition: response.headers.get('content-disposition'),
    bodyText: buffer.toString('utf8', 0, Math.min(buffer.length, 200)),
  };
}

async function waitForReady(timeoutMs = 90_000) {
  const deadline = Date.now() + timeoutMs;
  let last = 'no response';
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${BASE}/health/ready`, {
        signal: AbortSignal.timeout(3000),
      });
      const body = await response.json().catch(() => null);
      if (response.status === 200 && body?.checks?.database === 'up') {
        return { status: response.status, body };
      }
      last = `status=${response.status}`;
    } catch (error) {
      last = error instanceof Error ? error.message : String(error);
    }
    await sleep(1000);
  }
  throw new Error(
    `API readiness did not recover within ${timeoutMs}ms: ${last}`,
  );
}

function dataCounts() {
  const raw = psql(`
    SELECT json_build_object(
      'users', (SELECT count(*) FROM "User"),
      'payments', (SELECT count(*) FROM "Payment"),
      'resourceOrders', (SELECT count(*) FROM "ResourceOrder"),
      'financialTransactions', (SELECT count(*) FROM "FinancialTransaction"),
      'ledgerPostings', (SELECT count(*) FROM "LedgerPosting"),
      'auditLogs', (SELECT count(*) FROM "AuditLog")
    );
  `);
  return JSON.parse(raw);
}

function migrationState() {
  return {
    applied: scalar(
      'SELECT count(*) FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL;',
    ),
    failed: scalar(
      'SELECT count(*) FROM "_prisma_migrations" WHERE finished_at IS NULL AND rolled_back_at IS NULL;',
    ),
  };
}

function triggerNames() {
  return psql(`
    SELECT string_agg(tgname, ',' ORDER BY tgname)
    FROM pg_trigger
    WHERE tgname IN (
      'AuditLog_append_only',
      'LedgerPosting_append_only',
      'LedgerTransaction_append_only',
      'FinancialTransaction_append_only'
    );
  `);
}

function backupDatabase() {
  fs.mkdirSync(WORK_DIR, { recursive: true });
  const remote = `/tmp/hamclass-restore-${RUN_ID}.dump`;
  const local = path.join(WORK_DIR, 'database.dump');
  const startedAt = new Date().toISOString();
  const started = Date.now();
  dockerMust([
    'exec',
    container,
    'pg_dump',
    '-U',
    'postgres',
    '-d',
    database,
    '--format=custom',
    '--no-owner',
    '--file',
    remote,
  ]);
  dockerMust(['cp', `${container}:${remote}`, local]);
  const bytes = fs.statSync(local).size;
  return {
    remote,
    local,
    bytes,
    sha256: sha256File(local),
    startedAt,
    durationMs: Date.now() - started,
  };
}

function restoreDatabase(backup) {
  const started = Date.now();
  let lastError = '';
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const drop = docker([
      'exec',
      container,
      'dropdb',
      '-U',
      'postgres',
      '--force',
      database,
    ]);
    if (drop.status === 0) {
      dockerMust(['exec', container, 'createdb', '-U', 'postgres', database]);
      dockerMust([
        'exec',
        container,
        'pg_restore',
        '-U',
        'postgres',
        '--no-owner',
        '--dbname',
        database,
        backup.remote,
      ]);
      return { durationMs: Date.now() - started, attempts: attempt };
    }
    lastError = (drop.stderr || drop.stdout || '').trim();
    spawnSync('cmd.exe', ['/d', '/s', '/c', 'timeout /t 2 /nobreak >nul']);
  }
  throw new Error(`Could not drop the staging database: ${lastError}`);
}

async function main() {
  if (!fs.existsSync(STAGING_ENV_PATH)) {
    throw new Error(
      'api/.env.staging.local is missing; run "node scripts/staging.mjs reset" first',
    );
  }
  if (!PAYMENT_WEBHOOK_SECRET) {
    throw new Error(
      'PAYMENT_WEBHOOK_SECRET is missing from api/.env.staging.local; run "node scripts/staging.mjs reset" again',
    );
  }
  fs.mkdirSync(WORK_DIR, { recursive: true });
  const backupStorageDir = path.join(WORK_DIR, 'storage');
  const state = {};

  const baseline = await drill('baseline and pre-backup purchase', async () => {
    const ready = await waitForReady(30_000);
    expect(
      'staging API is ready before the drill',
      ready.status === 200 && ready.body?.checks?.database === 'up',
      brief(ready.body),
    );

    const learner = await login('learner_physics', 'learner123');
    expect(
      'demo learner can log in',
      learner.response.status < 300 && Boolean(learner.session.cookies.session),
      `status=${learner.response.status}`,
    );

    const order = await api(
      learner.session,
      'POST',
      '/api/v1/resources/orders',
      {
        resourceId: RESOURCE_B,
        idempotencyKey: `restore-order-${RUN_ID}`,
      },
    );
    expect(
      'pre-backup order is created',
      order.status < 300 && Boolean(order.body?.id),
      `status=${order.status} body=${brief(order.body)}`,
    );

    const payment = await api(learner.session, 'POST', '/api/v1/payments', {
      resourceOrderId: order.body.id,
      type: 'resource',
      idempotencyKey: `restore-payment-${RUN_ID}`,
    });
    expect(
      'pre-backup payment reaches the mock provider',
      payment.status < 300 && Boolean(payment.body?.providerRef),
      `status=${payment.status} body=${brief(payment.body)}`,
    );

    const callback = await paymentWebhook({
      provider: 'fake',
      providerRef: payment.body.providerRef,
      status: 'paid',
      idempotencyKey: `restore-callback-${RUN_ID}`,
    });
    expect(
      'pre-backup payment settles',
      callback.status < 300,
      `status=${callback.status} body=${brief(callback.body)}`,
    );

    const purchases = await api(
      learner.session,
      'GET',
      '/api/v1/resources/purchases',
    );
    const purchased = Array.isArray(purchases.body)
      ? purchases.body.find((item) => item.id === order.body.id)
      : undefined;
    expect(
      'pre-backup purchase has an active entitlement',
      purchased?.status === 'paid' &&
        purchased?.entitlement?.status === 'active',
      `status=${purchases.status} order=${purchased?.status} entitlement=${purchased?.entitlement?.status}`,
    );

    const issued = await api(
      learner.session,
      'POST',
      `/api/v1/resources/orders/${order.body.id}/download-url`,
      {},
    );
    expect(
      'pre-backup download URL is issued',
      issued.status < 300 && typeof issued.body?.downloadUrl === 'string',
      `status=${issued.status} body=${brief(issued.body)}`,
    );
    const download = await fetchBinary(issued.body.downloadUrl);
    expect(
      'pre-backup file downloads with a stable hash',
      download.status === 200 && download.size > 0,
      `status=${download.status} bytes=${download.size} sha256=${download.sha256}`,
    );

    const paymentRead = await api(
      learner.session,
      'GET',
      `/api/v1/payments/${payment.body.id}`,
    );
    expect(
      'payment read works before the incompatible deploy',
      paymentRead.status === 200,
      `status=${paymentRead.status}`,
    );

    const storage = storageSnapshot(STORAGE_DIR);
    expect(
      'staging resource storage contains files',
      storage.length > 0,
      `files=${storage.length}`,
    );

    state.learner = learner;
    state.orderId = order.body.id;
    state.paymentId = payment.body.id;
    state.downloadPath = issued.body.downloadUrl;
    state.downloadSha256 = download.sha256;
    state.beforeCounts = dataCounts();
    state.beforeMigrations = migrationState();
    state.beforeTriggers = triggerNames();
    state.beforeStorage = storage;

    return {
      orderId: state.orderId,
      paymentId: state.paymentId,
      downloadBytes: download.size,
      downloadSha256: download.sha256,
      storageFiles: storage.length,
      counts: state.beforeCounts,
      migrations: state.beforeMigrations,
      triggers: state.beforeTriggers,
    };
  });

  const backup = await drill('database and object-storage backup', async () => {
    const databaseBackup = backupDatabase();
    fs.cpSync(STORAGE_DIR, backupStorageDir, { recursive: true });
    const backupStorage = storageSnapshot(backupStorageDir);
    state.backupRemote = databaseBackup.remote;
    state.backupLocal = databaseBackup.local;
    expect(
      'database backup is non-empty',
      databaseBackup.bytes > 0,
      `bytes=${databaseBackup.bytes} sha256=${databaseBackup.sha256}`,
    );
    expect(
      'object-storage backup matches the live files',
      snapshotsMatch(backupStorage, state.beforeStorage),
      `files=${backupStorage.length}`,
    );

    return {
      database: {
        bytes: databaseBackup.bytes,
        sha256: databaseBackup.sha256,
        durationMs: databaseBackup.durationMs,
      },
      storage: {
        files: backupStorage.length,
        bytes: backupStorage.reduce((total, file) => total + file.bytes, 0),
        filesWithHashes: backupStorage,
      },
    };
  });

  const postBackup = await drill('post-backup write', async () => {
    const order = await api(
      state.learner.session,
      'POST',
      '/api/v1/resources/orders',
      {
        resourceId: RESOURCE_A,
        idempotencyKey: `restore-post-backup-${RUN_ID}`,
      },
    );
    expect(
      'post-backup order is created',
      order.status < 300 && Boolean(order.body?.id),
      `status=${order.status}`,
    );
    const counts = dataCounts();
    expect(
      'post-backup write increases the order count',
      counts.resourceOrders === state.beforeCounts.resourceOrders + 1,
      `before=${state.beforeCounts.resourceOrders} after=${counts.resourceOrders}`,
    );
    state.postBackupOrderId = order.body.id;
    return {
      orderId: order.body.id,
      counts,
    };
  });

  const incompatible = await drill(
    'incompatible deploy and failed migration',
    async () => {
      const tempMigrations = path.join(WORK_DIR, 'migrations');
      const tempSchema = path.join(WORK_DIR, 'schema.prisma');
      fs.cpSync(path.join(apiDir, 'prisma', 'migrations'), tempMigrations, {
        recursive: true,
      });
      fs.copyFileSync(path.join(apiDir, 'prisma', 'schema.prisma'), tempSchema);

      const incompatibleDir = path.join(
        tempMigrations,
        '20261205120000_drill_incompatible',
      );
      fs.mkdirSync(incompatibleDir, { recursive: true });
      fs.writeFileSync(
        path.join(incompatibleDir, 'migration.sql'),
        'ALTER TABLE "Payment" DROP COLUMN "gatewayFee";\n',
      );

      const failedDir = path.join(
        tempMigrations,
        '20261205120100_drill_failed',
      );
      fs.mkdirSync(failedDir, { recursive: true });
      fs.writeFileSync(
        path.join(failedDir, 'migration.sql'),
        'ALTER TABLE "DrillTableThatDoesNotExist" ADD COLUMN "x" text;\n',
      );

      const deploy = runPnpm(
        [
          '--filter',
          'api',
          'exec',
          'prisma',
          'migrate',
          'deploy',
          '--schema',
          tempSchema,
        ],
        { DATABASE_URL },
      );
      const deployOutput = `${deploy.stdout || ''}\n${deploy.stderr || ''}`;
      expect(
        'deliberately failing migration returns a non-zero exit code',
        deploy.status !== 0,
        `exit=${deploy.status}`,
      );
      expect(
        'Prisma records a failed migration',
        migrationState().failed >= 1,
        `failed=${migrationState().failed}`,
      );

      const gatewayFeeColumns = scalar(`
        SELECT count(*) FROM information_schema.columns
        WHERE table_name = 'Payment' AND column_name = 'gatewayFee';
      `);
      expect(
        'incompatible migration removed the Payment.gatewayFee column',
        gatewayFeeColumns === 0,
        `columns=${gatewayFeeColumns}`,
      );

      const ready = await waitForReady(15_000);
      expect(
        'readiness stays green during an incompatible schema',
        ready.status === 200,
        `status=${ready.status}`,
      );

      const paymentRead = await api(
        state.learner.session,
        'GET',
        `/api/v1/payments/${state.paymentId}`,
      );
      expect(
        'old application artifact fails after the incompatible migration',
        paymentRead.status >= 500,
        `status=${paymentRead.status} body=${brief(paymentRead.body)}`,
      );

      return {
        deployExitCode: deploy.status,
        failedMigrations: migrationState().failed,
        droppedColumn: 'Payment.gatewayFee',
        readyDuringIncompatibleSchema: ready.status,
        oldArtifactStatus: paymentRead.status,
        deployOutputTail: brief(
          deployOutput
            .split(/\r?\n/)
            .filter((line) => line.trim())
            .slice(-4)
            .join(' | '),
          500,
        ),
      };
    },
  );

  const objectLoss = await drill('object-storage loss', async () => {
    fs.rmSync(STORAGE_DIR, { recursive: true, force: true });
    const download = await fetchBinary(state.downloadPath);
    expect(
      'signed download fails when the private file is missing',
      download.status >= 400,
      `status=${download.status} body=${brief(download.bodyText)}`,
    );
    return {
      deletedFiles: state.beforeStorage.length,
      downloadStatus: download.status,
    };
  });

  const recovery = await drill(
    'database and object-storage restore',
    async () => {
      const restore = restoreDatabase({ remote: state.backupRemote });
      fs.rmSync(STORAGE_DIR, { recursive: true, force: true });
      fs.cpSync(backupStorageDir, STORAGE_DIR, { recursive: true });
      const ready = await waitForReady(120_000);
      const afterStorage = storageSnapshot(STORAGE_DIR);

      expect(
        'restored database is ready',
        ready.status === 200 && ready.body?.checks?.database === 'up',
        brief(ready.body),
      );
      expect(
        'restored object storage matches the backup hashes',
        snapshotsMatch(afterStorage, state.beforeStorage),
        `files=${afterStorage.length}`,
      );

      const afterCounts = dataCounts();
      expect(
        'restored row counts match the pre-backup counts',
        JSON.stringify(afterCounts) === JSON.stringify(state.beforeCounts),
        `before=${brief(state.beforeCounts)} after=${brief(afterCounts)}`,
      );

      const afterMigrations = migrationState();
      expect(
        'restored migration table has no failed rows',
        afterMigrations.failed === 0 &&
          afterMigrations.applied === state.beforeMigrations.applied,
        `before=${brief(state.beforeMigrations)} after=${brief(afterMigrations)}`,
      );

      const afterTriggers = triggerNames();
      expect(
        'restored database keeps the append-only finance triggers',
        afterTriggers.includes('FinancialTransaction_append_only') &&
          afterTriggers.includes('AuditLog_append_only') &&
          afterTriggers.includes('LedgerPosting_append_only'),
        `triggers=${afterTriggers}`,
      );

      const learner = await loginAfterRestore('learner_physics', 'learner123');
      expect(
        'learner can log in after the restore',
        learner.response.status < 300 &&
          Boolean(learner.session.cookies.session),
        `status=${learner.response.status} attempts=${learner.attempts}`,
      );

      const paymentRead = await apiAfterRestore(
        learner.session,
        'GET',
        `/api/v1/payments/${state.paymentId}`,
      );
      expect(
        'payment read works after the rollback/restore',
        paymentRead.status === 200,
        `status=${paymentRead.status} attempts=${paymentRead.attempts}`,
      );

      const purchases = await apiAfterRestore(
        learner.session,
        'GET',
        '/api/v1/resources/purchases',
      );
      const purchased = Array.isArray(purchases.body)
        ? purchases.body.find((item) => item.id === state.orderId)
        : undefined;
      const rolledBack = Array.isArray(purchases.body)
        ? purchases.body.find((item) => item.id === state.postBackupOrderId)
        : undefined;
      expect(
        'pre-backup purchase survives the restore',
        purchased?.status === 'paid' &&
          purchased?.entitlement?.status === 'active',
        `status=${purchased?.status} entitlement=${purchased?.entitlement?.status}`,
      );
      expect(
        'post-backup write is rolled back by the restore',
        !rolledBack,
        `postBackupOrderId=${state.postBackupOrderId}`,
      );

      const issued = await apiAfterRestore(
        learner.session,
        'POST',
        `/api/v1/resources/orders/${state.orderId}/download-url`,
        {},
      );
      expect(
        'download URL can be minted after the restore',
        issued.status < 300 && typeof issued.body?.downloadUrl === 'string',
        `status=${issued.status} attempts=${issued.attempts}`,
      );
      const download = await fetchBinary(issued.body.downloadUrl);
      expect(
        'restored file downloads with the original hash',
        download.status === 200 && download.sha256 === state.downloadSha256,
        `status=${download.status} bytes=${download.size} sha256=${download.sha256}`,
      );

      const migrate = runPnpm(
        ['--filter', 'api', 'exec', 'prisma', 'migrate', 'deploy'],
        { DATABASE_URL },
      );
      expect(
        'the real migration chain applies cleanly after recovery',
        migrate.status === 0,
        `exit=${migrate.status}`,
      );
      const status = runPnpm(
        ['--filter', 'api', 'exec', 'prisma', 'migrate', 'status'],
        { DATABASE_URL },
      );
      expect(
        'Prisma migration status is clean after recovery',
        status.status === 0,
        `exit=${status.status}`,
      );

      return {
        restore,
        ready,
        storageFiles: afterStorage.length,
        counts: afterCounts,
        migrations: afterMigrations,
        triggers: afterTriggers,
        preBackupOrderStatus: purchased?.status,
        preBackupEntitlementStatus: purchased?.entitlement?.status,
        postBackupOrderPresent: Boolean(rolledBack),
        loginRecoveryAttempts: learner.attempts,
        paymentReadRecoveryAttempts: paymentRead.attempts,
        purchasesRecoveryAttempts: purchases.attempts,
        downloadUrlRecoveryAttempts: issued.attempts,
        downloadStatus: download.status,
        downloadBytes: download.size,
        downloadSha256: download.sha256,
        migrateDeployExitCode: migrate.status,
        migrateStatusExitCode: status.status,
      };
    },
  );

  return {
    baseline,
    backup,
    postBackup,
    incompatible,
    objectLoss,
    recovery,
    workDir: WORK_DIR,
  };
}

const evidence = {
  runId: RUN_ID,
  startedAt: STARTED_AT,
  environment: {
    baseUrl: BASE,
    database: `${container}/${database}`,
    objectStorage: 'api/private-storage/staging/resources',
    paymentProvider: 'fake',
    node: process.version,
    platform: process.platform,
    note: 'Local single-node staging with the mock payment provider; not production-equivalent.',
  },
};

try {
  evidence.result = await main();
  evidence.completedAt = new Date().toISOString();
  evidence.summary = {
    total: checks.length,
    passed: checks.filter((check) => check.pass).length,
    failed: checks.filter((check) => !check.pass).length,
    status: 'completed',
  };
  evidence.knownLimitations = [
    'Local single-node PostgreSQL container and local filesystem storage, not hosted staging, managed PostgreSQL or an S3-compatible bucket.',
    'The backup is a plaintext custom-format pg_dump in the OS temp directory; it is not encrypted, shipped off-host, scheduled or retained.',
    'The drill restores into the same staging database after dropping it; production should rehearse an out-of-place restore before switching traffic.',
    'The incompatible deploy is simulated by dropping a column in a temporary migration directory; no previous release artifact was rebuilt or redeployed.',
    'Avatars share the development directory and are not deleted in this drill; only staging resource files are exercised as object storage.',
    'No real payment provider, settlement feed, antivirus vendor or on-call pager is involved.',
  ];
} catch (error) {
  evidence.completedAt = new Date().toISOString();
  evidence.error = error instanceof Error ? error.message : String(error);
  evidence.summary = {
    total: checks.length,
    passed: checks.filter((check) => check.pass).length,
    failed: checks.filter((check) => !check.pass).length || 1,
    status: 'failed',
  };
} finally {
  evidence.checks = checks;
  evidence.drills = drills;
  fs.mkdirSync(path.dirname(EVIDENCE_PATH), { recursive: true });
  fs.writeFileSync(EVIDENCE_PATH, `${JSON.stringify(evidence, null, 2)}\n`);
  console.log('\n================ DRILL SUMMARY ================');
  console.log(
    `Total: ${evidence.summary.total}  PASS: ${evidence.summary.passed}  FAIL: ${evidence.summary.failed}`,
  );
  console.log(`Evidence: ${EVIDENCE_PATH}`);
  console.log(`Backup workspace (not committed): ${WORK_DIR}`);
  console.log('==============================================');
}

if (evidence.summary.status !== 'completed') {
  process.exit(1);
}
