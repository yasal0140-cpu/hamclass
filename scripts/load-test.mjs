#!/usr/bin/env node
/**
 * Local staging load test for Phase 15 item 8.
 *
 * Staging only: refuses any API URL other than 127.0.0.1/localhost:3101 and
 * requires api/.env.staging.local. It inserts disposable synthetic learners
 * into `tutoring_staging` (never the development database) so each booking
 * uses a distinct learner, then measures:
 *
 * - public ad list, filtered ad search, and resource search under a
 *   concurrent read burst;
 * - one full class lifecycle per iteration: booking -> tutor confirm ->
 *   payment create -> signed webhook callback -> release;
 * - resource download authorization and file transfer.
 *
 * Distinct X-Forwarded-For values model separate client IPs for the per-IP
 * rate limits. The staging API must run with TRUST_PROXY=true (the staging
 * helper sets it). This is a local synthetic load, not a production benchmark.
 *
 * Usage:
 *   pnpm staging:reset
 *   pnpm staging:api          # separate terminal
 *   pnpm staging:load-test
 */
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const apiDir = path.join(root, 'api');
const envFile = path.join(apiDir, '.env.staging.local');
const evidencePath = path.join(
  root,
  'docs',
  'runbooks',
  'load-test-evidence.json',
);
const container = 'hamclass-db-staging';
const database = 'tutoring_staging';
const BASE = (process.env.API_URL || 'http://127.0.0.1:3101').replace(
  /\/$/,
  '',
);
const WEB_ORIGIN = process.env.CORS_ORIGIN || 'http://localhost:3100';

const READ_SECONDS = Number(process.env.LOAD_TEST_READ_SECONDS || 20);
const READ_CONCURRENCY = Number(process.env.LOAD_TEST_READ_CONCURRENCY || 20);
const WRITE_ITERATIONS = Number(process.env.LOAD_TEST_WRITE_ITERATIONS || 40);
const WRITE_CONCURRENCY = Number(process.env.LOAD_TEST_WRITE_CONCURRENCY || 8);
const DOWNLOAD_REQUESTS = Number(process.env.LOAD_TEST_DOWNLOAD_REQUESTS || 60);
const DOWNLOAD_CONCURRENCY = Number(
  process.env.LOAD_TEST_DOWNLOAD_CONCURRENCY || 10,
);
const READ_PACE_MS = 500;
const RESOURCE_ID = '00000000-0000-4000-8000-000000000201';
const RUN_ID = new Date().toISOString().replace(/[:.]/g, '-');
const SHORT_ID = crypto.randomBytes(4).toString('hex');
const STARTED_AT = new Date().toISOString();

const TARGETS = {
  'ad list': { prd: 2000, slo: 300 },
  'ad filtered search': { prd: 500, slo: 300 },
  'resource search': { prd: 500, slo: 300 },
  booking: { prd: null, slo: 500 },
  'booking confirm': { prd: null, slo: 500 },
  'payment create': { prd: null, slo: 500 },
  callback: { prd: null, slo: 500 },
  release: { prd: null, slo: 500 },
  'download authorization': { prd: null, slo: 300 },
  'download transfer': { prd: null, slo: null },
};

function strictestTarget(target) {
  const values = [target?.prd, target?.slo].filter(
    (value) => typeof value === 'number',
  );
  return values.length > 0 ? Math.min(...values) : null;
}

const checks = [];
const samples = new Map();

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function brief(value, limit = 300) {
  const text =
    typeof value === 'string' ? value : JSON.stringify(value ?? null);
  return text.length > limit ? `${text.slice(0, limit)}...` : text;
}

function readEnvFile(file) {
  const values = {};
  for (const rawLine of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const index = line.indexOf('=');
    if (index === -1) continue;
    values[line.slice(0, index).trim()] = line.slice(index + 1).trim();
  }
  return values;
}

function expect(name, condition, detail = '') {
  checks.push({ name, pass: Boolean(condition), detail });
  const mark = condition ? 'PASS' : 'FAIL';
  console.log(`[${mark}] ${name}${detail ? ` - ${detail}` : ''}`);
  if (!condition) {
    throw new Error(`Check failed: ${name}${detail ? ` (${detail})` : ''}`);
  }
}

function record(name, result) {
  if (!samples.has(name)) samples.set(name, []);
  samples.get(name).push(result);
}

function percentile(values, fraction) {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil(fraction * sorted.length) - 1),
  );
  return sorted[index];
}

function stats(name) {
  const rows = samples.get(name) ?? [];
  const successful = rows.filter((row) => row.ok);
  const values = successful.map((row) => row.ms);
  return {
    count: rows.length,
    successful: successful.length,
    errors: rows.length - successful.length,
    p50: percentile(values, 0.5),
    p95: percentile(values, 0.95),
    p99: percentile(values, 0.99),
    max: values.length > 0 ? Math.max(...values) : null,
    target: TARGETS[name],
  };
}

function cookieHeader(session) {
  return Object.entries(session.cookies)
    .map(([name, value]) => `${name}=${value}`)
    .join('; ');
}

function setCookies(session, response) {
  const raw = response.headers.getSetCookie
    ? response.headers.getSetCookie()
    : [];
  for (const line of raw) {
    const [pair] = line.split(';');
    const index = pair.indexOf('=');
    if (index === -1) continue;
    const name = pair.slice(0, index).trim();
    const value = pair.slice(index + 1).trim();
    if (value === '') delete session.cookies[name];
    else session.cookies[name] = value;
  }
}

async function api(
  session,
  method,
  route,
  { body, xff, headers = {}, timeoutMs = 15_000 } = {},
) {
  const requestHeaders = {
    Origin: WEB_ORIGIN,
    Referer: `${WEB_ORIGIN}/`,
    ...headers,
  };
  if (xff) requestHeaders['X-Forwarded-For'] = xff;
  if (body !== undefined) requestHeaders['Content-Type'] = 'application/json';
  if (session && cookieHeader(session)) {
    requestHeaders.Cookie = cookieHeader(session);
  }
  const started = performance.now();
  const response = await fetch(`${BASE}${route}`, {
    method,
    headers: requestHeaders,
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: 'manual',
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await response.text();
  let parsed = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }
  return {
    status: response.status,
    body: parsed,
    text,
    ms: performance.now() - started,
  };
}

async function fetchBinary(route, xff) {
  const started = performance.now();
  const headers = {
    Origin: WEB_ORIGIN,
    Referer: `${WEB_ORIGIN}/`,
    'X-Forwarded-For': xff,
  };
  const response = await fetch(
    route.startsWith('http') ? route : `${BASE}${route}`,
    {
      headers,
      redirect: 'manual',
      signal: AbortSignal.timeout(30_000),
    },
  );
  const buffer = Buffer.from(await response.arrayBuffer());
  return {
    status: response.status,
    bytes: buffer.length,
    ms: performance.now() - started,
  };
}

async function login(identifier, password, xff) {
  const session = { cookies: {} };
  const started = performance.now();
  const response = await fetch(`${BASE}/api/v1/users/login`, {
    method: 'POST',
    headers: {
      Origin: WEB_ORIGIN,
      Referer: `${WEB_ORIGIN}/`,
      'Content-Type': 'application/json',
      'X-Forwarded-For': xff,
    },
    body: JSON.stringify({ identifier, password }),
    signal: AbortSignal.timeout(15_000),
  });
  setCookies(session, response);
  const text = await response.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  return {
    session,
    status: response.status,
    body,
    ms: performance.now() - started,
  };
}

function psql(sql) {
  const result = spawnSync(
    'docker',
    [
      'exec',
      '-i',
      container,
      'psql',
      '-U',
      'postgres',
      '-d',
      database,
      '-v',
      'ON_ERROR_STOP=1',
      '-q',
      '-t',
      '-A',
      '-c',
      sql,
    ],
    { encoding: 'utf8' },
  );
  if (result.status !== 0) {
    throw new Error(
      `psql failed (is staging running? run "pnpm staging:reset"): ${
        result.stderr || result.stdout
      }`,
    );
  }
  return (result.stdout || '').trim();
}

function createSyntheticLearners(count) {
  const prefix = `loadtest_${SHORT_ID}_`;
  psql(`
    INSERT INTO "User" (
      "id", "email", "username", "name", "role", "emailVerified",
      "adultConfirmedAt", "status", "passwordHash", "universityId",
      "createdAt", "updatedAt"
    )
    SELECT
      gen_random_uuid(),
      '${prefix}' || i || '@staging.local',
      '${prefix}' || i,
      'Load Test Learner ' || i,
      'learner',
      true,
      now(),
      'active',
      seed."passwordHash",
      seed."universityId",
      now(),
      now()
    FROM "User" seed
    CROSS JOIN generate_series(1, ${count}) AS i
    WHERE seed."username" = 'learner_physics'
    ON CONFLICT ("username") DO NOTHING;
  `);
  psql(`
    INSERT INTO "UserRole" ("id", "userId", "roleId", "createdAt")
    SELECT gen_random_uuid(), u."id", r."id", now()
    FROM "User" u
    CROSS JOIN "Role" r
    WHERE u."username" LIKE '${prefix}%' AND r."name" = 'user'
    ON CONFLICT ("userId", "roleId") DO NOTHING;
  `);
  const countText = psql(
    `SELECT count(*) FROM "User" WHERE "username" LIKE '${prefix}%';`,
  )
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .pop();
  const inserted = Number(countText);
  return { prefix, inserted };
}

async function runPool(items, concurrency, worker) {
  let next = 0;
  const runners = Array.from({ length: concurrency }, async () => {
    while (true) {
      const index = next;
      next += 1;
      if (index >= items.length) return;
      await worker(items[index], index);
    }
  });
  await Promise.all(runners);
}

const readEndpoints = [
  {
    name: 'ad list',
    route: '/api/v1/ads?page=1&limit=12&sort=newest',
  },
  {
    name: 'ad filtered search',
    route: '/api/v1/ads?courseTitle=Calculus&sort=cheapest&page=1&limit=12',
  },
  {
    name: 'resource search',
    route: '/api/v1/resources/search?q=calculus&limit=12&sort=newest',
  },
];

async function main() {
  const parsed = new URL(BASE);
  if (
    !['127.0.0.1', 'localhost'].includes(parsed.hostname) ||
    parsed.port !== '3101'
  ) {
    throw new Error(
      `Refusing to load-test ${BASE}: this script is staging-only (127.0.0.1:3101).`,
    );
  }
  if (!fs.existsSync(envFile)) {
    throw new Error(
      'api/.env.staging.local is missing; run "pnpm staging:reset" first.',
    );
  }
  const stagingEnv = readEnvFile(envFile);
  if (stagingEnv.TRUST_PROXY !== 'true' && process.env.TRUST_PROXY !== 'true') {
    throw new Error(
      'TRUST_PROXY=true is required so X-Forwarded-For separates load-test clients; ' +
        'run "pnpm staging:reset" and restart "pnpm staging:api".',
    );
  }
  const webhookSecret =
    stagingEnv.PAYMENT_WEBHOOK_SECRET ||
    process.env.PAYMENT_WEBHOOK_SECRET ||
    '';
  if (!webhookSecret) {
    throw new Error(
      'PAYMENT_WEBHOOK_SECRET is missing; run "pnpm staging:reset" again.',
    );
  }

  console.log(`Staging load test ${RUN_ID}`);
  console.log(`API: ${BASE}`);
  console.log(
    `Read burst: ${READ_CONCURRENCY} workers x ${READ_SECONDS}s; ` +
      `write flows: ${WRITE_ITERATIONS} at concurrency ${WRITE_CONCURRENCY}.`,
  );

  const ready = await fetch(`${BASE}/health/ready`, {
    signal: AbortSignal.timeout(5000),
  }).catch(() => null);
  expect(
    'staging API is ready',
    ready?.status === 200,
    `status=${ready?.status ?? 'unreachable'}`,
  );

  const tutor = await login('tutor_math', 'tutor123', '10.0.0.1');
  expect(
    'tutor can log in',
    tutor.status < 300 && Boolean(tutor.session.cookies.session),
    `status=${tutor.status}`,
  );
  const learner = await login('learner_physics', 'learner123', '10.0.0.2');
  expect(
    'demo learner can log in',
    learner.status < 300 && Boolean(learner.session.cookies.session),
    `status=${learner.status}`,
  );

  const adsResponse = await api(null, 'GET', '/api/v1/ads?page=1&limit=50', {
    xff: '10.0.0.3',
  });
  const publishedAds = Array.isArray(adsResponse.body?.data)
    ? adsResponse.body.data.filter((ad) => ad.status === 'published')
    : [];
  expect(
    'seeded published ads are available',
    publishedAds.length > 0,
    `ads=${publishedAds.length}`,
  );

  const fixtures = createSyntheticLearners(WRITE_ITERATIONS);
  expect(
    'synthetic learners exist in staging',
    fixtures.inserted === WRITE_ITERATIONS,
    `inserted=${fixtures.inserted}/${WRITE_ITERATIONS}`,
  );

  const learnerSessions = [];
  for (let index = 0; index < WRITE_ITERATIONS; index += 1) {
    const username = `${fixtures.prefix}${index + 1}`;
    const auth = await login(
      username,
      'learner123',
      `10.10.${Math.floor(index / 250)}.${(index % 250) + 1}`,
    );
    expect(
      `synthetic learner ${index + 1} can log in`,
      auth.status < 300 && Boolean(auth.session.cookies.session),
      `status=${auth.status}`,
    );
    learnerSessions.push(auth.session);
  }

  const order = await api(learner.session, 'POST', '/api/v1/resources/orders', {
    body: {
      resourceId: RESOURCE_ID,
      idempotencyKey: `loadtest-order-${SHORT_ID}`,
    },
    xff: '10.0.0.10',
  });
  expect(
    'resource order is created',
    order.status < 300 && Boolean(order.body?.id),
    `status=${order.status} body=${brief(order.body)}`,
  );
  const resourcePayment = await api(
    learner.session,
    'POST',
    '/api/v1/payments',
    {
      body: {
        resourceOrderId: order.body.id,
        type: 'resource',
        idempotencyKey: `loadtest-resource-payment-${SHORT_ID}`,
      },
      xff: '10.0.0.11',
    },
  );
  expect(
    'resource payment is created',
    resourcePayment.status < 300 && Boolean(resourcePayment.body?.providerRef),
    `status=${resourcePayment.status} body=${brief(resourcePayment.body)}`,
  );
  const resourceCallback = await api(null, 'POST', '/api/v1/payments/webhook', {
    body: {
      provider: 'fake',
      providerRef: resourcePayment.body.providerRef,
      status: 'paid',
      idempotencyKey: `loadtest-resource-callback-${SHORT_ID}`,
    },
    headers: { 'x-payment-webhook-secret': webhookSecret },
    xff: '10.0.0.12',
  });
  expect(
    'resource callback settles the order',
    resourceCallback.status === 200,
    `status=${resourceCallback.status} body=${brief(resourceCallback.body)}`,
  );

  const baseStart = Date.now() + 90 * 24 * 60 * 60 * 1000;
  const writeItems = Array.from(
    { length: WRITE_ITERATIONS },
    (_, index) => index,
  );
  const readDeadline = Date.now() + READ_SECONDS * 1000;

  const readWorkers = Array.from(
    { length: READ_CONCURRENCY },
    async (_, workerIndex) => {
      const xff = `10.20.${Math.floor(workerIndex / 250)}.${(workerIndex % 250) + 1}`;
      while (Date.now() < readDeadline) {
        const started = Date.now();
        await Promise.all(
          readEndpoints.map(async (endpoint) => {
            try {
              const result = await api(null, 'GET', endpoint.route, { xff });
              record(endpoint.name, {
                ms: result.ms,
                status: result.status,
                ok: result.status >= 200 && result.status < 400,
              });
            } catch (error) {
              record(endpoint.name, {
                ms: Date.now() - started,
                status: 0,
                ok: false,
                error: error instanceof Error ? error.message : String(error),
              });
            }
          }),
        );
        const elapsed = Date.now() - started;
        if (elapsed < READ_PACE_MS) await sleep(READ_PACE_MS - elapsed);
      }
    },
  );

  const writeWorkers = runPool(writeItems, WRITE_CONCURRENCY, async (index) => {
    const xff = `10.30.${Math.floor(index / 250)}.${(index % 250) + 1}`;
    const session = learnerSessions[index];
    const ad = publishedAds[index % publishedAds.length];
    const startTime = new Date(baseStart + index * 2 * 60 * 60 * 1000);
    const endTime = new Date(startTime.getTime() + 60 * 60 * 1000);

    const booking = await api(session, 'POST', '/api/v1/bookings', {
      body: {
        adId: ad.id,
        startTime: startTime.toISOString(),
        endTime: endTime.toISOString(),
      },
      xff,
    });
    record('booking', {
      ms: booking.ms,
      status: booking.status,
      ok: booking.status < 300,
    });
    expect(
      `booking ${index + 1} is created`,
      booking.status < 300 && Boolean(booking.body?.id),
      `status=${booking.status} body=${brief(booking.body)}`,
    );

    const confirm = await api(
      tutor.session,
      'POST',
      `/api/v1/bookings/${booking.body.id}/confirm`,
      { xff },
    );
    record('booking confirm', {
      ms: confirm.ms,
      status: confirm.status,
      ok: confirm.status < 300,
    });
    expect(
      `booking ${index + 1} is confirmed`,
      confirm.status < 300,
      `status=${confirm.status} body=${brief(confirm.body)}`,
    );

    const payment = await api(session, 'POST', '/api/v1/payments', {
      body: {
        bookingId: booking.body.id,
        type: 'class',
        idempotencyKey: `loadtest-payment-${SHORT_ID}-${index + 1}`,
      },
      xff,
    });
    record('payment create', {
      ms: payment.ms,
      status: payment.status,
      ok: payment.status < 300,
    });
    expect(
      `payment ${index + 1} is created`,
      payment.status < 300 && Boolean(payment.body?.providerRef),
      `status=${payment.status} body=${brief(payment.body)}`,
    );

    const callback = await api(null, 'POST', '/api/v1/payments/webhook', {
      body: {
        provider: 'fake',
        providerRef: payment.body.providerRef,
        status: 'paid',
        idempotencyKey: `loadtest-callback-${SHORT_ID}-${index + 1}`,
      },
      headers: { 'x-payment-webhook-secret': webhookSecret },
      xff,
    });
    record('callback', {
      ms: callback.ms,
      status: callback.status,
      ok: callback.status === 200,
    });
    expect(
      `callback ${index + 1} settles the payment`,
      callback.status === 200,
      `status=${callback.status} body=${brief(callback.body)}`,
    );

    const release = await api(
      tutor.session,
      'POST',
      `/api/v1/payments/${payment.body.id}/release`,
      { xff },
    );
    record('release', {
      ms: release.ms,
      status: release.status,
      ok: release.status < 300 && release.body?.status === 'released',
    });
    expect(
      `payment ${index + 1} is released`,
      release.status < 300 && release.body?.status === 'released',
      `status=${release.status} paymentStatus=${release.body?.status}`,
    );
  });

  const downloadItems = Array.from(
    { length: DOWNLOAD_REQUESTS },
    (_, index) => index,
  );
  const downloadWorkers = runPool(
    downloadItems,
    DOWNLOAD_CONCURRENCY,
    async (index) => {
      const xff = `10.40.${Math.floor(index / 250)}.${(index % 250) + 1}`;
      const issued = await api(
        learner.session,
        'POST',
        `/api/v1/resources/orders/${order.body.id}/download-url`,
        { body: {}, xff },
      );
      record('download authorization', {
        ms: issued.ms,
        status: issued.status,
        ok: issued.status < 300 && typeof issued.body?.downloadUrl === 'string',
      });
      expect(
        `download URL ${index + 1} is issued`,
        issued.status < 300 && typeof issued.body?.downloadUrl === 'string',
        // Never copy the short-lived download token into logs or evidence.
        issued.status < 300
          ? `status=${issued.status}`
          : `status=${issued.status} body=${brief(issued.body)}`,
      );

      const download = await fetchBinary(issued.body.downloadUrl, xff);
      record('download transfer', {
        ms: download.ms,
        status: download.status,
        ok: download.status === 200 && download.bytes > 0,
      });
      expect(
        `download ${index + 1} returns the file`,
        download.status === 200 && download.bytes > 0,
        `status=${download.status} bytes=${download.bytes}`,
      );
    },
  );

  await Promise.all([...readWorkers, writeWorkers, downloadWorkers]);

  const results = {};
  for (const name of Object.keys(TARGETS)) {
    results[name] = stats(name);
  }

  let failed = 0;
  console.log('\nResults (milliseconds):');
  console.log(
    'name'.padEnd(24) +
      'n'.padStart(6) +
      'errors'.padStart(8) +
      'p50'.padStart(9) +
      'p95'.padStart(9) +
      'p99'.padStart(9) +
      'max'.padStart(9) +
      'target'.padStart(9) +
      '  result',
  );
  for (const [name, result] of Object.entries(results)) {
    const target = strictestTarget(result.target);
    const pass =
      result.errors === 0 &&
      result.p95 !== null &&
      (target === null || result.p95 <= target);
    if (!pass) failed += 1;
    console.log(
      name.padEnd(24) +
        String(result.count).padStart(6) +
        String(result.errors).padStart(8) +
        (result.p50?.toFixed(1) ?? '-').padStart(9) +
        (result.p95?.toFixed(1) ?? '-').padStart(9) +
        (result.p99?.toFixed(1) ?? '-').padStart(9) +
        (result.max?.toFixed(1) ?? '-').padStart(9) +
        (target === null ? '-' : String(target)).padStart(9) +
        `  ${pass ? 'PASS' : 'FAIL'}`,
    );
  }

  const sloMisses = Object.entries(results)
    .filter(
      ([, result]) =>
        result.target?.slo !== null &&
        result.p95 !== null &&
        result.p95 > result.target.slo,
    )
    .map(([name, result]) => ({
      name,
      p95: result.p95,
      slo: result.target.slo,
    }));

  return {
    environment: {
      baseUrl: BASE,
      database: `${container}/${database}`,
      objectStorage: 'api/private-storage/staging/resources',
      paymentProvider: 'fake',
      node: process.version,
      platform: process.platform,
      note: 'Local single-node staging with the mock payment provider; not production-equivalent.',
    },
    model: {
      pilotAssumption:
        'PRD proposes 200 active ads and 100 successful transactions/month; this drill exceeds the transaction rate in a short burst.',
      readConcurrency: READ_CONCURRENCY,
      readSeconds: READ_SECONDS,
      readPaceMs: READ_PACE_MS,
      writeIterations: WRITE_ITERATIONS,
      writeConcurrency: WRITE_CONCURRENCY,
      downloadRequests: DOWNLOAD_REQUESTS,
      downloadConcurrency: DOWNLOAD_CONCURRENCY,
      virtualIps:
        'Distinct X-Forwarded-For values model separate clients so per-IP rate limits are not the bottleneck; staging runs with TRUST_PROXY=true.',
    },
    fixtures: {
      publishedAds: publishedAds.length,
      syntheticLearners: fixtures.inserted,
      resourceOrderId: order.body.id,
      resourcePaymentId: resourcePayment.body.id,
      runPrefix: fixtures.prefix,
    },
    targets: TARGETS,
    results,
    summary: {
      status: failed === 0 ? 'completed' : 'failed',
      failedMetrics: failed,
      sloMisses,
    },
  };
}

const evidence = {
  runId: RUN_ID,
  startedAt: STARTED_AT,
  environment: {
    baseUrl: BASE,
    database: `${container}/${database}`,
    paymentProvider: 'fake',
    node: process.version,
    platform: process.platform,
  },
};

try {
  evidence.result = await main();
  evidence.summary = evidence.result.summary;
  evidence.completedAt = new Date().toISOString();
  evidence.knownLimitations = [
    'Local single-node PostgreSQL container and local filesystem storage, not hosted staging, managed PostgreSQL or a real CDN.',
    'The seeded dataset has 10 ads and 2 resources, below the PRD 200-active-ad pilot target; query plans and index behavior at that size are not proven.',
    'Synthetic learners are inserted directly into the disposable staging database with the seeded demo password hash; they are fixtures, not real users.',
    'The read burst runs for 20 seconds against a Windows host; p95 is a short synthetic peak, not a 24-hour or production measurement.',
    'The API process, PostgreSQL connection pool, outbox worker, and request logging share one host; no external load generator or APM is used.',
    'Payments use the mock fake provider, so provider gateway latency and real callback signatures are not exercised.',
    'Distinct X-Forwarded-For values simulate client IPs; a real NAT or proxy may share rate-limit buckets.',
    'Only API latency is measured; web SSR, browser rendering, and static assets are out of scope.',
  ];
} catch (error) {
  evidence.completedAt = new Date().toISOString();
  evidence.error = error instanceof Error ? error.message : String(error);
  evidence.summary = {
    status: 'failed',
    failedMetrics: null,
  };
  evidence.knownLimitations = [
    'The run failed before a complete result was available.',
  ];
}

evidence.checks = checks;
evidence.runs = Object.fromEntries(
  [...samples.entries()].map(([name, rows]) => [
    name,
    {
      total: rows.length,
      errors: rows.filter((row) => !row.ok).length,
      samples: rows.map((row) => ({
        ms: Number(row.ms.toFixed(2)),
        status: row.status,
        ok: row.ok,
      })),
    },
  ]),
);
evidence.completedAt = new Date().toISOString();
fs.mkdirSync(path.dirname(evidencePath), { recursive: true });
fs.writeFileSync(evidencePath, `${JSON.stringify(evidence, null, 2)}\n`);

console.log(
  `\nTotal: ${checks.length} checks, ${checks.filter((check) => check.pass).length} passed, ${checks.filter((check) => !check.pass).length} failed.`,
);
console.log(`Evidence: ${evidencePath}`);

if (evidence.summary.status !== 'completed') {
  process.exitCode = 1;
} else {
  console.log('Staging load test completed.');
}
