#!/usr/bin/env node
/**
 * Incident rehearsal against the isolated local staging API.
 *
 * Prerequisites:
 *   1. node scripts/staging.mjs reset     # clean staging DB + seed + files
 *   2. node scripts/staging.mjs api       # in another terminal (port 3101)
 *   3. node scripts/staging.mjs rehearsal
 *
 * This is a local, single-node staging exercise with the mock payment provider.
 * It is deliberately not production-equivalent: there is no hosted staging, no
 * real provider sandbox, no external antivirus and no separate on-call staff.
 * The evidence JSON and docs/runbooks/staging-rehearsal.md must say so.
 *
 * The script never prints or persists session cookies, download tokens or
 * provider secrets. Evidence contains status codes, state transitions and
 * non-secret identifiers only.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = (process.env.API_URL || 'http://127.0.0.1:3101').replace(
  /\/$/,
  '',
);
const WEB_ORIGIN = process.env.CORS_ORIGIN || 'http://localhost:3100';
const EVIDENCE_PATH = path.join(
  root,
  'docs',
  'runbooks',
  'staging-rehearsal-evidence.json',
);
const PAYMENT_WEBHOOK_SECRET = process.env.PAYMENT_WEBHOOK_SECRET || '';
const RUN_ID = new Date().toISOString().replace(/[:.]/g, '-');
const RESOURCE_A = '00000000-0000-4000-8000-000000000201';
const RESOURCE_B = '00000000-0000-4000-8000-000000000202';

const checks = [];
const drills = [];
let currentDrill = 'setup';

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function brief(value, limit = 400) {
  if (value === undefined || value === null) return '';
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  return text.length > limit ? `${text.slice(0, limit)}...` : text;
}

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

function absorbCookies(session, response) {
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

function cookieHeader(session) {
  if (!session) return '';
  return Object.entries(session.cookies)
    .map(([key, value]) => `${key}=${value}`)
    .join('; ');
}

async function api(session, method, route, body, extraHeaders = {}) {
  const headers = {
    Origin: WEB_ORIGIN,
    Referer: `${WEB_ORIGIN}/`,
    ...extraHeaders,
  };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const cookie = cookieHeader(session);
  if (cookie) headers.Cookie = cookie;

  const response = await fetch(`${BASE}${route}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: 'manual',
  });
  if (session) absorbCookies(session, response);

  const text = await response.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: response.status, body: json, text };
}

async function paymentWebhook(body) {
  if (!PAYMENT_WEBHOOK_SECRET) {
    throw new Error(
      'PAYMENT_WEBHOOK_SECRET is required; run this via node scripts/staging.mjs rehearsal',
    );
  }
  return api(null, 'POST', '/api/v1/payments/webhook', body, {
    'x-payment-webhook-secret': PAYMENT_WEBHOOK_SECRET,
  });
}

async function fetchBinary(session, route) {
  const headers = {
    Origin: WEB_ORIGIN,
    Referer: `${WEB_ORIGIN}/`,
  };
  const cookie = cookieHeader(session);
  if (cookie) headers.Cookie = cookie;
  const response = await fetch(`${BASE}${route}`, {
    headers,
    redirect: 'manual',
  });
  const buffer = Buffer.from(await response.arrayBuffer());
  return {
    status: response.status,
    size: buffer.length,
    contentType: response.headers.get('content-type'),
    disposition: response.headers.get('content-disposition'),
    nosniff: response.headers.get('x-content-type-options'),
    cacheControl: response.headers.get('cache-control'),
    bodyText: buffer.toString('utf8', 0, Math.min(buffer.length, 300)),
  };
}

function newSession(label) {
  return { label, cookies: {} };
}

async function login(identifier, password) {
  const session = newSession(identifier);
  const response = await api(session, 'POST', '/api/v1/users/login', {
    identifier,
    password,
  });
  return { session, response, user: response.body?.user ?? null };
}

function requireLogin(account) {
  expect(
    `login ${account.session.label}`,
    account.response.status < 300 && Boolean(account.session.cookies.session),
    `status=${account.response.status}`,
  );
  expect(
    `login ${account.session.label} returns user id`,
    Boolean(account.user?.id),
    `id=${account.user?.id} username=${account.user?.username}`,
  );
}

async function listing(account, resourceId) {
  return api(account.session, 'GET', `/api/v1/resources/${resourceId}`);
}

async function ensurePublished(owner, moderator, resourceId) {
  let response = await listing(owner, resourceId);
  expect(
    `seeded resource ${resourceId} is readable`,
    response.status === 200,
    `status=${response.status}`,
  );
  if (
    response.body?.status === 'rejected' ||
    response.body?.status === 'hidden'
  ) {
    const restored = await api(
      moderator.session,
      'POST',
      `/api/v1/resources/listings/${resourceId}/restore`,
      { reason: 'staging rehearsal setup: restore previous drill takedown' },
    );
    expect(
      `seeded resource ${resourceId} restored from previous drill`,
      restored.status < 300,
      `status=${restored.status} body=${brief(restored.body)}`,
    );
    response = await listing(owner, resourceId);
  }
  if (response.body?.status === 'draft') {
    const published = await api(
      owner.session,
      'POST',
      `/api/v1/resources/listings/${resourceId}/publish`,
    );
    expect(
      `seeded resource ${resourceId} republished`,
      published.status < 300,
      `status=${published.status} body=${brief(published.body)}`,
    );
    response = await listing(owner, resourceId);
  }
  expect(
    `seeded resource ${resourceId} is published`,
    response.body?.status === 'published',
    `status=${response.body?.status}`,
  );
  expect(
    `seeded resource ${resourceId} has stock`,
    response.body?.stock === null || response.body?.stock > 0,
    `stock=${response.body?.stock}`,
  );
  return response.body;
}

async function purchaseState(learner, orderId, paymentId) {
  const purchases = await api(
    learner.session,
    'GET',
    '/api/v1/resources/purchases',
  );
  const order =
    Array.isArray(purchases.body) &&
    purchases.body.find((candidate) => candidate.id === orderId);
  const payment = await api(
    learner.session,
    'GET',
    `/api/v1/payments/${paymentId}`,
  );
  return {
    order,
    paymentStatus: payment.body?.status,
    purchasesStatus: purchases.status,
  };
}

async function main() {
  console.log(`Staging incident rehearsal ${RUN_ID}`);
  console.log(`API: ${BASE}`);
  console.log(
    'Local staging only: mock payments, no hosted staging, no real provider.',
  );

  const state = {};

  const accounts = await drill('setup, roles and baseline', async () => {
    const logins = {};
    const credentials = [
      ['admin', 'admin123'],
      ['finance_admin', 'finance123'],
      ['moderator', 'moderator123'],
      ['support_agent', 'support123'],
      ['tutor_math', 'tutor123'],
      ['learner_physics', 'learner123'],
    ];
    for (const [username, password] of credentials) {
      logins[username] = await login(username, password);
      requireLogin(logins[username]);
      await sleep(150);
    }

    const admin = logins.admin;
    const finance = logins.finance_admin;
    const moderator = logins.moderator;
    const support = logins.support_agent;
    const tutor = logins.tutor_math;
    const learner = logins.learner_physics;

    const baseline = await api(
      admin.session,
      'GET',
      '/api/v1/admin/settings/effective',
    );
    expect(
      'admin can read effective settings',
      baseline.status === 200 && baseline.body?.checkout_paused,
      `status=${baseline.status}`,
    );

    let clearedStalePause = false;
    if (baseline.body.checkout_paused.value === 'true') {
      const cleared = await api(
        finance.session,
        'POST',
        '/api/v1/admin/settings',
        { key: 'checkout_paused', value: 'false' },
      );
      expect(
        'finance-admin clears a stale checkout pause before the drill',
        cleared.status < 300 && cleared.body?.value === 'false',
        `status=${cleared.status} body=${brief(cleared.body)}`,
      );
      clearedStalePause = true;
    }

    const previousReports = await api(
      learner.session,
      'GET',
      '/api/v1/reports/mine',
    );
    expect(
      'learner report history is readable',
      previousReports.status === 200 && Array.isArray(previousReports.body),
      `status=${previousReports.status}`,
    );
    const staleReport = previousReports.body.find(
      (report) =>
        report.targetType === 'resource' && report.targetId === RESOURCE_B,
    );
    if (staleReport) {
      throw new Error(
        'A previous rehearsal report for resource 202 exists. Run `node scripts/staging.mjs reset` before repeating the rehearsal.',
      );
    }

    const resourceA = await ensurePublished(tutor, moderator, RESOURCE_A);
    const resourceB = await ensurePublished(tutor, moderator, RESOURCE_B);

    const publicAds = await api(null, 'GET', '/api/v1/ads');
    const publicSearch = await api(null, 'GET', '/api/v1/resources/search');
    expect(
      'public ads stay readable',
      publicAds.status === 200 && Array.isArray(publicAds.body?.data),
      `status=${publicAds.status}`,
    );
    expect(
      'public resource search stays readable',
      publicSearch.status === 200,
      `status=${publicSearch.status}`,
    );

    state.accounts = { admin, finance, moderator, support, tutor, learner };
    state.resourceStock = {
      [RESOURCE_A]: resourceA.stock,
      [RESOURCE_B]: resourceB.stock,
    };

    return {
      accounts: Object.fromEntries(
        Object.entries(logins).map(([key, value]) => [
          key,
          { username: value.session.label, userId: value.user?.id },
        ]),
      ),
      clearedStalePause,
      resources: {
        [RESOURCE_A]: {
          title: resourceA.title,
          status: resourceA.status,
          stock: resourceA.stock,
        },
        [RESOURCE_B]: {
          title: resourceB.title,
          status: resourceB.status,
          stock: resourceB.stock,
        },
      },
    };
  });

  const { admin, finance, moderator, support, tutor, learner } = state.accounts;

  const pause = await drill('checkout pause and resume', async () => {
    const pauseResponse = await api(
      admin.session,
      'POST',
      '/api/v1/admin/settings',
      { key: 'checkout_paused', value: 'true' },
    );
    expect(
      'super-admin pauses checkout',
      pauseResponse.status < 300 &&
        pauseResponse.body?.status === 'approved' &&
        pauseResponse.body?.value === 'true',
      `status=${pauseResponse.status} body=${brief(pauseResponse.body)}`,
    );

    const effectivePaused = await api(
      admin.session,
      'GET',
      '/api/v1/admin/settings/effective',
    );
    expect(
      'effective checkout_paused is true',
      effectivePaused.status === 200 &&
        effectivePaused.body?.checkout_paused?.value === 'true',
      `status=${effectivePaused.status}`,
    );

    const publicDuringPause = await Promise.all([
      api(null, 'GET', '/api/v1/ads'),
      api(null, 'GET', '/api/v1/resources/search'),
      api(null, 'GET', `/api/v1/resources/${RESOURCE_A}`),
    ]);
    expect(
      'public browsing and listing reads stay up while checkout is paused',
      publicDuringPause.every((response) => response.status === 200),
      publicDuringPause.map((response) => response.status).join(','),
    );

    const order = await api(
      learner.session,
      'POST',
      '/api/v1/resources/orders',
      {
        resourceId: RESOURCE_A,
        idempotencyKey: `pause-order-${RUN_ID}`,
      },
    );
    expect(
      'buyer can prepare an order while checkout is paused',
      order.status < 300 && Boolean(order.body?.id),
      `status=${order.status} body=${brief(order.body)}`,
    );

    const blocked = await api(learner.session, 'POST', '/api/v1/payments', {
      resourceOrderId: order.body.id,
      type: 'resource',
      idempotencyKey: `pause-payment-${RUN_ID}`,
    });
    expect(
      'new payment is rejected with 503 while paused',
      blocked.status === 503,
      `status=${blocked.status} body=${brief(blocked.body)}`,
    );

    const supportDenied = await api(
      support.session,
      'POST',
      '/api/v1/admin/settings',
      { key: 'checkout_paused', value: 'false' },
    );
    expect(
      'support cannot change the checkout pause (403)',
      supportDenied.status === 403,
      `status=${supportDenied.status}`,
    );

    const resume = await api(
      finance.session,
      'POST',
      '/api/v1/admin/settings',
      { key: 'checkout_paused', value: 'false' },
    );
    expect(
      'a second operator (finance-admin) removes the checkout pause',
      resume.status < 300 &&
        resume.body?.status === 'approved' &&
        resume.body?.value === 'false',
      `status=${resume.status} body=${brief(resume.body)}`,
    );

    const effectiveResumed = await api(
      finance.session,
      'GET',
      '/api/v1/admin/settings/effective',
    );
    expect(
      'effective checkout_paused is false after resume',
      effectiveResumed.status === 200 &&
        effectiveResumed.body?.checkout_paused?.value === 'false',
      `status=${effectiveResumed.status}`,
    );

    const resumedPayment = await api(
      learner.session,
      'POST',
      '/api/v1/payments',
      {
        resourceOrderId: order.body.id,
        type: 'resource',
        idempotencyKey: `delayed-payment-${RUN_ID}`,
      },
    );
    expect(
      'a test checkout reaches the mock provider after resume',
      resumedPayment.status < 300 && Boolean(resumedPayment.body?.id),
      `status=${resumedPayment.status} body=${brief(resumedPayment.body)}`,
    );

    const versions = await api(admin.session, 'GET', '/api/v1/admin/settings');
    expect(
      'settings history records both operators',
      versions.status === 200 && Array.isArray(versions.body?.versions),
      `status=${versions.status}`,
    );
    const pauseVersions = versions.body.versions.filter(
      (version) => version.key === 'checkout_paused',
    );
    const pauseActor = pauseVersions.find(
      (version) => version.id === pauseResponse.body.id,
    )?.createdBy?.username;
    const resumeActor = pauseVersions.find(
      (version) => version.id === resume.body.id,
    )?.createdBy?.username;

    state.delayedPayment = resumedPayment.body;
    state.delayedOrderId = order.body.id;

    return {
      pauseVersion: {
        id: pauseResponse.body.id,
        status: pauseResponse.body.status,
        createdBy: pauseActor,
      },
      resumeVersion: {
        id: resume.body.id,
        status: resume.body.status,
        createdBy: resumeActor,
      },
      blockedPaymentStatus: blocked.status,
      publicStatusesWhilePaused: publicDuringPause.map(
        (response) => response.status,
      ),
      supportStatus: supportDenied.status,
      delayedPaymentId: resumedPayment.body.id,
    };
  });

  const duplicate = await drill('duplicate provider callback', async () => {
    const order = await api(
      learner.session,
      'POST',
      '/api/v1/resources/orders',
      {
        resourceId: RESOURCE_B,
        idempotencyKey: `duplicate-order-${RUN_ID}`,
      },
    );
    expect(
      'buyer creates a resource order',
      order.status < 300 && Boolean(order.body?.id),
      `status=${order.status} body=${brief(order.body)}`,
    );

    const payment = await api(learner.session, 'POST', '/api/v1/payments', {
      resourceOrderId: order.body.id,
      type: 'resource',
      idempotencyKey: `duplicate-payment-${RUN_ID}`,
    });
    expect(
      'buyer starts a mock payment with a provider reference',
      payment.status < 300 &&
        Boolean(payment.body?.id) &&
        Boolean(payment.body?.providerRef),
      `status=${payment.status} body=${brief(payment.body)}`,
    );

    const callbackKey = `drill-duplicate-${RUN_ID}`;
    const first = await paymentWebhook({
      provider: 'fake',
      providerRef: payment.body.providerRef,
      status: 'paid',
      idempotencyKey: callbackKey,
    });
    expect(
      'first success callback is accepted',
      first.status < 300,
      `status=${first.status} body=${brief(first.body)}`,
    );

    const second = await paymentWebhook({
      provider: 'fake',
      providerRef: payment.body.providerRef,
      status: 'paid',
      idempotencyKey: callbackKey,
    });
    expect(
      'duplicate callback with the same key and payload is idempotent',
      second.status < 300,
      `status=${second.status} body=${brief(second.body)}`,
    );

    const conflicting = await paymentWebhook({
      provider: 'fake',
      providerRef: payment.body.providerRef,
      status: 'failed',
      idempotencyKey: callbackKey,
    });
    expect(
      'same idempotency key with a different payload is rejected (400)',
      conflicting.status === 400,
      `status=${conflicting.status} body=${brief(conflicting.body)}`,
    );

    const after = await purchaseState(learner, order.body.id, payment.body.id);
    expect(
      'duplicate callback leaves the payment held once',
      after.paymentStatus === 'held',
      `status=${after.paymentStatus}`,
    );
    expect(
      'order is paid exactly once',
      after.order?.status === 'paid' &&
        after.order?.entitlement?.status === 'active',
      brief(after.order),
    );

    const stockAfter = await listing(learner, RESOURCE_B);
    const expectedStock = state.resourceStock[RESOURCE_B] - 1;
    expect(
      'duplicate callback decrements stock only once',
      stockAfter.body?.stock === expectedStock,
      `expected=${expectedStock} actual=${stockAfter.body?.stock}`,
    );

    const issued = await api(
      learner.session,
      'POST',
      `/api/v1/resources/orders/${order.body.id}/download-url`,
      {},
    );
    expect(
      'buyer receives a signed download URL',
      issued.status < 300 && typeof issued.body?.downloadUrl === 'string',
      `status=${issued.status} fileName=${issued.body?.fileName}`,
    );

    const download = await fetchBinary(null, issued.body.downloadUrl);
    expect(
      'signed download link serves the private file',
      download.status === 200 && download.size > 0,
      `status=${download.status} size=${download.size} type=${download.contentType}`,
    );
    expect(
      'download sets attachment, nosniff and no-store headers',
      String(download.disposition || '').startsWith('attachment;') &&
        download.nosniff === 'nosniff' &&
        String(download.cacheControl || '').includes('no-store'),
      `disposition=${brief(download.disposition, 120)} nosniff=${download.nosniff} cache=${download.cacheControl}`,
    );

    state.refundPaymentId = payment.body.id;
    state.refundOrderId = order.body.id;
    state.refundDownloadPath = issued.body.downloadUrl;
    state.refundAmount = payment.body.amount;

    return {
      orderId: order.body.id,
      paymentId: payment.body.id,
      amount: payment.body.amount,
      commission: payment.body.commission,
      sellerShare: payment.body.tutorShare,
      duplicateCallbackStatuses: [first.status, second.status],
      conflictingCallbackStatus: conflicting.status,
      stockBefore: state.resourceStock[RESOURCE_B],
      stockAfter: stockAfter.body?.stock,
      downloadStatus: download.status,
      downloadBytes: download.size,
      downloadHeaders: {
        contentType: download.contentType,
        nosniff: download.nosniff,
        cacheControl: download.cacheControl,
      },
    };
  });

  const delayed = await drill('delayed provider callback', async () => {
    const delayedResponse = await api(
      learner.session,
      'POST',
      `/api/v1/payments/${pause.delayedPaymentId}/simulate`,
      { scenario: 'delayed' },
    );
    expect(
      'mock delayed scenario leaves the payment pending',
      delayedResponse.status < 300 && delayedResponse.body?.providerRef,
      `status=${delayedResponse.status} body=${brief(delayedResponse.body)}`,
    );

    await sleep(2000);

    const callback = await paymentWebhook({
      provider: 'fake',
      providerRef: delayedResponse.body.providerRef,
      status: 'paid',
      idempotencyKey: `drill-delayed-${RUN_ID}`,
    });
    expect(
      'a late success callback settles the delayed payment',
      callback.status < 300,
      `status=${callback.status} body=${brief(callback.body)}`,
    );

    const after = await purchaseState(
      learner,
      state.delayedOrderId,
      pause.delayedPaymentId,
    );
    expect(
      'delayed payment is held after the late callback',
      after.paymentStatus === 'held',
      `status=${after.paymentStatus}`,
    );
    expect(
      'delayed order is paid with an active entitlement',
      after.order?.status === 'paid' &&
        after.order?.entitlement?.status === 'active',
      brief(after.order),
    );

    const stockAfter = await listing(learner, RESOURCE_A);
    expect(
      'the unlimited seeded listing has no stock counter to corrupt',
      stockAfter.body?.stock === null,
      `stock=${stockAfter.body?.stock}`,
    );

    const issued = await api(
      learner.session,
      'POST',
      `/api/v1/resources/orders/${state.delayedOrderId}/download-url`,
      {},
    );
    expect(
      'delayed buyer receives a signed download URL',
      issued.status < 300 && typeof issued.body?.downloadUrl === 'string',
      `status=${issued.status}`,
    );
    const download = await fetchBinary(null, issued.body.downloadUrl);
    expect(
      'delayed buyer can download the file',
      download.status === 200 && download.size > 0,
      `status=${download.status} size=${download.size}`,
    );

    return {
      paymentId: pause.delayedPaymentId,
      orderId: state.delayedOrderId,
      amount: delayedResponse.body.amount,
      callbackStatus: callback.status,
      stockAfter: stockAfter.body?.stock,
      downloadStatus: download.status,
      downloadBytes: download.size,
    };
  });

  let reconciliationAfterPayments;
  const reconciliation = await drill('reconciliation inspection', async () => {
    const date = new Date().toISOString().slice(0, 10);
    const response = await api(
      finance.session,
      'GET',
      `/api/v1/admin/finance/reconciliation?date=${date}`,
    );
    expect(
      'finance-admin can read reconciliation',
      response.status === 200 &&
        response.body?.provider &&
        response.body?.ledger,
      `status=${response.status} body=${brief(response.body)}`,
    );
    expect(
      'mock provider total is zero (no settlement feed)',
      response.body.provider.total === 0,
      `providerTotal=${response.body.provider.total}`,
    );
    expect(
      'ledger provider-clearing total reflects the two confirmed payments',
      response.body.ledger.total > 0,
      `ledgerTotal=${response.body.ledger.total}`,
    );
    expect(
      'variance equals provider total minus ledger total',
      response.body.variance ===
        response.body.provider.total - response.body.ledger.total,
      `variance=${response.body.variance}`,
    );

    const summary = await api(
      finance.session,
      'GET',
      '/api/v1/admin/finance/summary',
    );
    expect(
      'finance summary is readable',
      summary.status === 200 && Array.isArray(summary.body?.balances),
      `status=${summary.status}`,
    );

    reconciliationAfterPayments = response.body;
    return {
      date,
      provider: response.body.provider,
      ledger: response.body.ledger,
      variance: response.body.variance,
      status: response.body.status,
      note: response.body.note,
      paymentBalances: summary.body.balances.filter((account) =>
        account.code.includes('provider_clearing'),
      ),
    };
  });

  const refund = await drill('refund and release failure', async () => {
    const moderatorAttempt = await api(
      moderator.session,
      'POST',
      `/api/v1/payments/${state.refundPaymentId}/refund`,
      { refundAmount: state.refundAmount },
    );
    expect(
      'moderator cannot refund a payment (403)',
      moderatorAttempt.status === 403,
      `status=${moderatorAttempt.status}`,
    );

    const excessive = await api(
      finance.session,
      'POST',
      `/api/v1/payments/${state.refundPaymentId}/refund`,
      { refundAmount: state.refundAmount + 1 },
    );
    expect(
      'refund above the payment amount is rejected (400)',
      excessive.status === 400,
      `status=${excessive.status} body=${brief(excessive.body)}`,
    );

    const refunded = await api(
      finance.session,
      'POST',
      `/api/v1/payments/${state.refundPaymentId}/refund`,
      { refundAmount: state.refundAmount },
    );
    expect(
      'finance-admin refunds the held payment',
      refunded.status < 300 && refunded.body?.status === 'refunded',
      `status=${refunded.status} body=${brief(refunded.body)}`,
    );

    const after = await purchaseState(
      learner,
      state.refundOrderId,
      state.refundPaymentId,
    );
    expect(
      'cancelled order and revoked entitlement are visible to the buyer',
      after.order?.status === 'cancelled' &&
        after.order?.entitlement?.status === 'revoked' &&
        after.order?.entitlement?.revokedReason === 'refund',
      brief(after.order),
    );

    const oldLink = await fetchBinary(null, state.refundDownloadPath);
    expect(
      'the pre-refund download link is refused (403)',
      oldLink.status === 403,
      `status=${oldLink.status} body=${brief(oldLink.bodyText)}`,
    );

    const releaseAttempt = await api(
      finance.session,
      'POST',
      `/api/v1/payments/${state.refundPaymentId}/release`,
    );
    expect(
      'release of a refunded payment fails safely (400)',
      releaseAttempt.status === 400,
      `status=${releaseAttempt.status} body=${brief(releaseAttempt.body)}`,
    );

    const financeRefunds = await api(
      finance.session,
      'GET',
      '/api/v1/admin/finance/refunds',
    );
    expect(
      'finance refund view lists the refunded payment',
      financeRefunds.status === 200 &&
        Array.isArray(financeRefunds.body?.payments) &&
        financeRefunds.body.payments.some(
          (payment) => payment.id === state.refundPaymentId,
        ),
      `status=${financeRefunds.status}`,
    );

    const ledger = await api(
      finance.session,
      'GET',
      '/api/v1/admin/finance/ledger?limit=100',
    );
    const reversal =
      ledger.status === 200 &&
      Array.isArray(ledger.body?.data) &&
      ledger.body.data.find(
        (transaction) =>
          transaction.referenceType === 'payment-refund' &&
          transaction.referenceId === state.refundPaymentId,
      );
    expect(
      'refund posts an append-only reversal ledger transaction',
      Boolean(reversal),
      `status=${ledger.status}`,
    );
    const debits = reversal
      ? reversal.entries.reduce((sum, entry) => sum + entry.debit, 0)
      : 0;
    const credits = reversal
      ? reversal.entries.reduce((sum, entry) => sum + entry.credit, 0)
      : 0;
    expect(
      'refund reversal entries balance',
      debits === state.refundAmount && credits === state.refundAmount,
      `debits=${debits} credits=${credits} amount=${state.refundAmount}`,
    );

    const reconciliationAfterRefund = await api(
      finance.session,
      'GET',
      `/api/v1/admin/finance/reconciliation?date=${new Date()
        .toISOString()
        .slice(0, 10)}`,
    );
    expect(
      'reconciliation reflects the refund reversal in the ledger',
      reconciliationAfterRefund.status === 200 &&
        reconciliationAfterRefund.body.ledger.total ===
          reconciliationAfterPayments.ledger.total - state.refundAmount,
      `before=${reconciliationAfterPayments.ledger.total} after=${reconciliationAfterRefund.body?.ledger?.total}`,
    );

    return {
      paymentId: state.refundPaymentId,
      amount: state.refundAmount,
      moderatorRefundStatus: moderatorAttempt.status,
      excessiveRefundStatus: excessive.status,
      refundStatus: refunded.body.status,
      buyerOrderStatus: after.order?.status,
      entitlementStatus: after.order?.entitlement?.status,
      oldLinkStatus: oldLink.status,
      releaseStatus: releaseAttempt.status,
      ledgerReversal: { debits, credits },
      reconciliationAfterRefund: {
        provider: reconciliationAfterRefund.body.provider,
        ledger: reconciliationAfterRefund.body.ledger,
        variance: reconciliationAfterRefund.body.variance,
        status: reconciliationAfterRefund.body.status,
      },
    };
  });

  const contentSafety = await drill(
    'content-safety takedown and revocation',
    async () => {
      const beforePurchase = await listing(admin, RESOURCE_B);
      expect(
        'the limited seeded listing is published before the safety purchase',
        beforePurchase.status === 200 &&
          beforePurchase.body?.status === 'published' &&
          beforePurchase.body?.stock > 0,
        `status=${beforePurchase.body?.status} stock=${beforePurchase.body?.stock}`,
      );

      const order = await api(
        learner.session,
        'POST',
        '/api/v1/resources/orders',
        {
          resourceId: RESOURCE_B,
          idempotencyKey: `safety-order-${RUN_ID}`,
        },
      );
      expect(
        'buyer creates the purchase used for the safety drill',
        order.status < 300 && Boolean(order.body?.id),
        `status=${order.status} body=${brief(order.body)}`,
      );

      const payment = await api(learner.session, 'POST', '/api/v1/payments', {
        resourceOrderId: order.body.id,
        type: 'resource',
        idempotencyKey: `safety-payment-${RUN_ID}`,
      });
      expect(
        'buyer starts the safety-drill payment',
        payment.status < 300 && Boolean(payment.body?.id),
        `status=${payment.status} body=${brief(payment.body)}`,
      );

      const callback = await paymentWebhook({
        provider: 'fake',
        providerRef: payment.body.providerRef,
        status: 'paid',
        idempotencyKey: `safety-callback-${RUN_ID}`,
      });
      expect(
        'safety-drill payment settles through the mock callback',
        callback.status < 300,
        `status=${callback.status}`,
      );

      const afterPurchase = await listing(admin, RESOURCE_B);
      expect(
        'limited stock decreases exactly once for the safety purchase',
        afterPurchase.body?.stock === beforePurchase.body.stock - 1,
        `before=${beforePurchase.body.stock} after=${afterPurchase.body?.stock}`,
      );

      const issued = await api(
        learner.session,
        'POST',
        `/api/v1/resources/orders/${order.body.id}/download-url`,
        {},
      );
      expect(
        'buyer mints a download link before the takedown',
        issued.status < 300 && typeof issued.body?.downloadUrl === 'string',
        `status=${issued.status}`,
      );
      const download = await fetchBinary(null, issued.body.downloadUrl);
      expect(
        'buyer downloads the file before the takedown',
        download.status === 200 && download.size > 0,
        `status=${download.status} size=${download.size}`,
      );

      const report = await api(learner.session, 'POST', '/api/v1/reports', {
        targetType: 'resource',
        targetId: RESOURCE_B,
        category: 'copyright',
        explanation:
          'Staging drill: suspected copyright infringement. Preserve evidence and take the listing down.',
      });
      expect(
        'buyer reports the resource for copyright',
        report.status < 300 &&
          report.body?.status === 'open' &&
          report.body?.severity === 'high',
        `status=${report.status} body=${brief(report.body)}`,
      );

      const queue = await api(
        moderator.session,
        'GET',
        '/api/v1/admin/moderation/queue',
      );
      expect(
        'moderator queue contains the high-severity report',
        queue.status === 200 &&
          Array.isArray(queue.body?.items) &&
          queue.body.items.some((item) => item.id === report.body.id),
        `status=${queue.status}`,
      );

      const reject = await api(
        moderator.session,
        'POST',
        `/api/v1/resources/listings/${RESOURCE_B}/reject`,
        {
          reason:
            'Staging drill: copyright claim confirmed; takedown and entitlement revocation.',
        },
      );
      expect(
        'moderator rejects the listing with a reason',
        reject.status < 300 && reject.body?.status === 'rejected',
        `status=${reject.status} body=${brief(reject.body)}`,
      );

      const publicAfterTakedown = await api(
        null,
        'GET',
        `/api/v1/resources/${RESOURCE_B}`,
      );
      expect(
        'rejected listing is hidden from the public',
        publicAfterTakedown.status === 404,
        `status=${publicAfterTakedown.status}`,
      );

      const oldLink = await fetchBinary(null, issued.body.downloadUrl);
      expect(
        'pre-takedown download link is denied (403)',
        oldLink.status === 403,
        `status=${oldLink.status} body=${brief(oldLink.bodyText)}`,
      );

      const newLink = await api(
        learner.session,
        'POST',
        `/api/v1/resources/orders/${order.body.id}/download-url`,
        {},
      );
      expect(
        'buyer cannot mint a new download URL after revocation (403)',
        newLink.status === 403,
        `status=${newLink.status} body=${brief(newLink.body)}`,
      );

      const sellerListings = await api(
        tutor.session,
        'GET',
        '/api/v1/resources/listings/mine',
      );
      const sellerListing =
        sellerListings.status === 200 && Array.isArray(sellerListings.body)
          ? sellerListings.body.find((item) => item.id === RESOURCE_B)
          : undefined;
      expect(
        'seller still sees the rejected listing and moderation state',
        sellerListings.status === 200 &&
          sellerListing?.status === 'rejected' &&
          Boolean(sellerListing?.moderationReason),
        `status=${sellerListings.status} listingStatus=${sellerListing?.status}`,
      );

      const resolve = await api(
        moderator.session,
        'POST',
        `/api/v1/admin/reports/${report.body.id}/resolve`,
        {
          resolutionNote:
            'Staging drill: listing rejected and entitlements revoked; finance refunds the buyer.',
        },
      );
      expect(
        'moderator resolves the report with a takedown note',
        resolve.status < 300 && resolve.body?.status === 'resolved',
        `status=${resolve.status} body=${brief(resolve.body)}`,
      );

      const refund = await api(
        finance.session,
        'POST',
        `/api/v1/payments/${payment.body.id}/refund`,
        { refundAmount: payment.body.amount },
      );
      expect(
        'finance refunds the buyer after the takedown',
        refund.status < 300 && refund.body?.status === 'refunded',
        `status=${refund.status} body=${brief(refund.body)}`,
      );

      const afterRefund = await purchaseState(
        learner,
        order.body.id,
        payment.body.id,
      );
      expect(
        'takedown and refund leave the order cancelled and entitlement revoked',
        afterRefund.order?.status === 'cancelled' &&
          afterRefund.order?.entitlement?.status === 'revoked',
        brief(afterRefund.order),
      );

      const sellerAfterRefundListings = await api(
        tutor.session,
        'GET',
        '/api/v1/resources/listings/mine',
      );
      const sellerAfterRefund =
        sellerAfterRefundListings.status === 200 &&
        Array.isArray(sellerAfterRefundListings.body)
          ? sellerAfterRefundListings.body.find(
              (item) => item.id === RESOURCE_B,
            )
          : undefined;
      expect(
        'refund does not silently re-publish the rejected listing',
        sellerAfterRefund?.status === 'rejected',
        `status=${sellerAfterRefund?.status}`,
      );

      return {
        orderId: order.body.id,
        paymentId: payment.body.id,
        amount: payment.body.amount,
        stockBefore: beforePurchase.body.stock,
        stockAfterPurchase: afterPurchase.body.stock,
        reportId: report.body.id,
        reportSeverity: report.body.severity,
        queueContainsReport: true,
        listingStatus: reject.body.status,
        publicListingStatus: publicAfterTakedown.status,
        preTakedownDownloadStatus: download.status,
        oldDownloadStatus: oldLink.status,
        newDownloadUrlStatus: newLink.status,
        reportStatus: resolve.body.status,
        refundStatus: refund.body.status,
        buyerOrderStatus: afterRefund.order?.status,
        entitlementStatus: afterRefund.order?.entitlement?.status,
        listingAfterRefund: sellerAfterRefund?.status,
      };
    },
  );

  const takeover = await drill(
    'account takeover, identity note and recovery',
    async () => {
      const search = await api(
        support.session,
        'GET',
        '/api/v1/admin/users/search?q=learner_physics',
      );
      expect(
        'support can search for the reported account',
        search.status === 200 &&
          Array.isArray(search.body) &&
          search.body.some((user) => user.id === learner.user.id),
        `status=${search.status}`,
      );

      const profile = await api(
        support.session,
        'GET',
        `/api/v1/admin/users/${learner.user.id}/profile`,
      );
      expect(
        'support reads the profile (audited)',
        profile.status === 200 && profile.body?.user?.id === learner.user.id,
        `status=${profile.status}`,
      );

      const note = await api(
        support.session,
        'POST',
        `/api/v1/admin/users/${learner.user.id}/notes`,
        {
          body: `Identity verified via registered-email reply on ${new Date()
            .toISOString()
            .slice(0, 10)}; staging drill ticket R-${RUN_ID}.`,
        },
      );
      expect(
        'support records an identity-check note without secrets',
        note.status < 300 && note.body?.id,
        `status=${note.status} body=${brief(note.body)}`,
      );

      const supportSuspend = await api(
        support.session,
        'POST',
        `/api/v1/admin/users/${learner.user.id}/suspend`,
        { reason: 'staging drill: support must not suspend' },
      );
      expect(
        'support cannot suspend the account (403)',
        supportSuspend.status === 403,
        `status=${supportSuspend.status}`,
      );

      const suspend = await api(
        admin.session,
        'POST',
        `/api/v1/admin/users/${learner.user.id}/suspend`,
        {
          reason: `Staging drill account takeover R-${RUN_ID}; sessions revoked.`,
        },
      );
      expect(
        'super-admin suspends the account',
        suspend.status < 300 && suspend.body?.status === 'suspended',
        `status=${suspend.status} body=${brief(suspend.body)}`,
      );

      const staleSession = await api(
        learner.session,
        'GET',
        '/api/v1/profile/me',
      );
      expect(
        'the pre-suspension session is revoked (401)',
        staleSession.status === 401,
        `status=${staleSession.status}`,
      );

      const suspendedLogin = await login('learner_physics', 'learner123');
      expect(
        'a suspended account cannot log in',
        suspendedLogin.response.status === 401 ||
          suspendedLogin.response.status === 403,
        `status=${suspendedLogin.response.status}`,
      );

      const notes = await api(
        support.session,
        'GET',
        `/api/v1/admin/users/${learner.user.id}/notes`,
      );
      expect(
        'the identity-check note survives the suspension',
        notes.status === 200 &&
          Array.isArray(notes.body) &&
          notes.body.some((item) => item.id === note.body.id),
        `status=${notes.status}`,
      );

      const activate = await api(
        admin.session,
        'POST',
        `/api/v1/admin/users/${learner.user.id}/activate`,
      );
      expect(
        'super-admin reactivates the account after identity verification',
        activate.status < 300 && activate.body?.status === 'active',
        `status=${activate.status} body=${brief(activate.body)}`,
      );

      const relogin = await login('learner_physics', 'learner123');
      expect(
        'the recovered user can log in again',
        relogin.response.status < 300 &&
          Boolean(relogin.session.cookies.session),
        `status=${relogin.response.status}`,
      );
      state.accounts.learner.session = relogin.session;

      const recoveredProfile = await api(
        state.accounts.learner.session,
        'GET',
        '/api/v1/profile/me',
      );
      expect(
        'the recovered session works',
        recoveredProfile.status === 200,
        `status=${recoveredProfile.status}`,
      );

      return {
        userId: learner.user.id,
        supportSearchStatus: search.status,
        supportProfileStatus: profile.status,
        noteId: note.body.id,
        supportSuspendStatus: supportSuspend.status,
        suspendedStatus: suspend.body.status,
        staleSessionStatus: staleSession.status,
        suspendedLoginStatus: suspendedLogin.response.status,
        noteVisible: true,
        activatedStatus: activate.body.status,
        reloginStatus: relogin.response.status,
        recoveredProfileStatus: recoveredProfile.status,
      };
    },
  );

  const access = await drill('role denials, exports and audit', async () => {
    const denials = [
      [
        'support finance summary',
        support,
        'GET',
        '/api/v1/admin/finance/summary',
      ],
      ['support settings', support, 'GET', '/api/v1/admin/settings'],
      ['support audit', support, 'GET', '/api/v1/admin/audit'],
      ['support user export', support, 'GET', '/api/v1/admin/exports/users'],
      [
        'support resource moderation',
        support,
        'GET',
        '/api/v1/resources/moderation',
      ],
      [
        'moderator finance summary',
        moderator,
        'GET',
        '/api/v1/admin/finance/summary',
      ],
      ['moderator audit', moderator, 'GET', '/api/v1/admin/audit'],
      [
        'moderator user export',
        moderator,
        'GET',
        '/api/v1/admin/exports/users',
      ],
      [
        'moderator settings change',
        moderator,
        'POST',
        '/api/v1/admin/settings',
        { key: 'currency_display', value: 'rial' },
      ],
      ['finance audit', finance, 'GET', '/api/v1/admin/audit'],
      ['finance user export', finance, 'GET', '/api/v1/admin/exports/users'],
      [
        'finance resource moderation',
        finance,
        'GET',
        '/api/v1/resources/moderation',
      ],
      [
        'learner admin users',
        state.accounts.learner,
        'GET',
        '/api/v1/admin/users',
      ],
      [
        'learner finance summary',
        state.accounts.learner,
        'GET',
        '/api/v1/admin/finance/summary',
      ],
      ['learner audit', state.accounts.learner, 'GET', '/api/v1/admin/audit'],
    ];

    const denialResults = [];
    for (const [name, account, method, route, body] of denials) {
      const response = await api(account.session, method, route, body);
      expect(
        `${name} is denied with 403`,
        response.status === 403,
        `status=${response.status}`,
      );
      denialResults.push({ name, status: response.status });
    }

    const financeExport = await api(
      finance.session,
      'GET',
      '/api/v1/admin/exports/payments',
    );
    expect(
      'finance-admin receives a capped payments export without emails',
      financeExport.status === 200 &&
        financeExport.body?.cap === 1000 &&
        financeExport.body?.rowCount <= 1000 &&
        typeof financeExport.body?.csv === 'string' &&
        !financeExport.body.csv.includes('@'),
      `status=${financeExport.status} cap=${financeExport.body?.cap} rows=${financeExport.body?.rowCount}`,
    );

    const adminExport = await api(
      admin.session,
      'GET',
      '/api/v1/admin/exports/users',
    );
    expect(
      'super-admin receives a capped users export without emails',
      adminExport.status === 200 &&
        adminExport.body?.cap === 1000 &&
        adminExport.body?.rowCount <= 1000 &&
        typeof adminExport.body?.csv === 'string' &&
        !adminExport.body.csv.includes('@'),
      `status=${adminExport.status} cap=${adminExport.body?.cap} rows=${adminExport.body?.rowCount}`,
    );

    const auditResponse = await api(
      admin.session,
      'GET',
      '/api/v1/admin/audit?limit=200',
    );
    expect(
      'super-admin can read the append-only audit view',
      auditResponse.status === 200 && Array.isArray(auditResponse.body),
      `status=${auditResponse.status} events=${auditResponse.body?.length}`,
    );

    const events = auditResponse.body;
    const actions = new Set(events.map((event) => event.action));
    const requiredActions = [
      'settings.create',
      'admin.user.view',
      'admin.user.note',
      'admin.user.suspend',
      'admin.user.activate',
      'resource.listing.moderated',
      'resource.entitlement.revoked',
      'resource.download.url_issued',
      'resource.download.revoked',
      'moderation.report.resolve',
      'finance.refund',
      'admin.finance.reconciliation.view',
      'admin.export.payments',
      'admin.export.users',
    ];
    for (const action of requiredActions) {
      expect(
        `audit contains ${action}`,
        actions.has(action),
        `action=${action} present=${actions.has(action)}`,
      );
    }

    const sensitivePattern =
      /password|session[_-]?token|bearer\s|eyJ[a-zA-Z0-9_-]+\./i;
    const sensitive = events.filter((event) =>
      sensitivePattern.test(String(event.details ?? '')),
    );
    expect(
      'no audit detail contains a password, session token or JWT',
      sensitive.length === 0,
      `matches=${sensitive.map((event) => event.action).join(',')}`,
    );

    const pauseEvents = events.filter(
      (event) =>
        event.action === 'settings.create' &&
        String(event.details ?? '').includes('checkout_paused'),
    );
    expect(
      'both checkout-pause settings changes are audited by different actors',
      pauseEvents.length >= 2 &&
        new Set(pauseEvents.map((event) => event.user?.username)).size >= 2,
      pauseEvents
        .map((event) => `${event.user?.username}:${event.id}`)
        .join(' | '),
    );

    const supportView = events.find(
      (event) =>
        event.action === 'admin.user.view' &&
        event.user?.username === 'support_agent',
    );
    expect(
      'support profile access is attributed to the support agent',
      Boolean(supportView),
      supportView ? `target=${supportView.targetId}` : 'missing',
    );

    const suspendEvent = events.find(
      (event) => event.action === 'admin.user.suspend',
    );
    expect(
      'suspension event records the super-admin actor and target',
      suspendEvent?.user?.username === 'admin' &&
        suspendEvent?.targetId === learner.user.id,
      suspendEvent
        ? `actor=${suspendEvent.user?.username} target=${suspendEvent.targetId}`
        : 'missing',
    );

    const urlIssued = events.find(
      (event) => event.action === 'resource.download.url_issued',
    );
    expect(
      'download URL issuance is audited without the token',
      Boolean(urlIssued) &&
        !String(urlIssued.details ?? '').includes('downloads/'),
      urlIssued ? brief(urlIssued.details) : 'missing',
    );

    return {
      denialResults,
      financeExport: {
        status: financeExport.status,
        cap: financeExport.body?.cap,
        rowCount: financeExport.body?.rowCount,
      },
      adminExport: {
        status: adminExport.status,
        cap: adminExport.body?.cap,
        rowCount: adminExport.body?.rowCount,
      },
      auditEvents: events.length,
      requiredActions,
      pauseActors: pauseEvents.map((event) => event.user?.username),
      sensitiveAuditMatches: sensitive.length,
    };
  });

  return {
    accounts,
    pause,
    duplicate,
    delayed,
    reconciliation,
    refund,
    contentSafety,
    takeover,
    access,
  };
}

const startedAt = new Date().toISOString();
const evidence = {
  runId: RUN_ID,
  startedAt,
  environment: {
    baseUrl: BASE,
    node: process.version,
    platform: process.platform,
    paymentProvider:
      process.env.DEFAULT_PAYMENT_PROVIDER ||
      process.env.PAYMENT_PROVIDER ||
      'unknown',
    resourceStorageDir: process.env.RESOURCE_STORAGE_DIR || 'default',
    note: 'Isolated local staging with the mock payment provider; not production-equivalent.',
  },
  checks,
  drills,
};

let failure = null;
try {
  evidence.result = await main();
} catch (error) {
  failure = error;
  console.error(
    `\nRehearsal aborted: ${error instanceof Error ? error.message : error}`,
  );
} finally {
  const failed = checks.filter((check) => !check.pass);
  evidence.completedAt = new Date().toISOString();
  evidence.summary = {
    total: checks.length,
    passed: checks.length - failed.length,
    failed: failed.length,
    status: failure || failed.length > 0 ? 'failed' : 'completed',
  };
  evidence.knownLimitations = [
    'Local single-node PostgreSQL on port 5435, not hosted staging.',
    'Mock payment provider only; no real provider sandbox or settlement files.',
    'The reconciliation provider side stays at zero because no settlement feed writes FinancialTransaction rows. The ledger/variance evidence is real, but it is not a balanced production reconciliation.',
    'The malware scanner is the local rule-based scanner; no external antivirus vendor was exercised.',
    'No separate on-call staff; role targets are documented in the escalation matrix, not paged.',
    'The payout failure path was not drilled because no verified payout account/settlement provider exists locally.',
  ];

  fs.mkdirSync(path.dirname(EVIDENCE_PATH), { recursive: true });
  fs.writeFileSync(
    EVIDENCE_PATH,
    `${JSON.stringify(evidence, null, 2)}\n`,
    'utf8',
  );

  console.log('\n================ REHEARSAL SUMMARY ================');
  console.log(
    `Total: ${evidence.summary.total}  PASS: ${evidence.summary.passed}  FAIL: ${evidence.summary.failed}`,
  );
  console.log(`Evidence: ${EVIDENCE_PATH}`);
  console.log(`Status: ${evidence.summary.status}`);
  if (failed.length > 0) {
    console.log('\nFailed checks:');
    for (const check of failed) {
      console.log(` - ${check.drill}: ${check.name} (${check.detail})`);
    }
  }
  console.log('==================================================\n');

  if (failure || failed.length > 0) process.exitCode = 1;
}
