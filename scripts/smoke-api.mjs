#!/usr/bin/env node
/**
 * Hamclass smoke test — runs against the REAL running API.
 *
 * Usage:
 *   1. Start PostgreSQL and the API:  pnpm dev:api
 *   2. Run:                           pnpm smoke:api
 *
 * Prints a PASS/FAIL table and exits non-zero if anything fails.
 * Set API_URL to target a different base (default http://127.0.0.1:3001).
 * The demo data must exist: run `pnpm demo:setup` first.
 */
const BASE = process.env.API_URL || 'http://127.0.0.1:3001';
const WEB_ORIGIN = process.env.SMOKE_WEB_ORIGIN || 'http://localhost:3000';
const OUTBOX = new URL('../api/.dev-outbox.log', import.meta.url);

const results = [];
let cookies = {}; // name -> { value, attrs }

function record(name, pass, detail = '') {
  results.push({ name, pass, detail });
  const mark = pass ? 'PASS' : 'FAIL';
  console.log(`[${mark}] ${name}${detail ? ` — ${detail}` : ''}`);
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function setCookies(response) {
  const raw = response.headers.getSetCookie
    ? response.headers.getSetCookie()
    : [];
  for (const line of raw) {
    const [pair] = line.split(';');
    const idx = pair.indexOf('=');
    const name = pair.slice(0, idx).trim();
    const value = pair.slice(idx + 1).trim();
    if (value === '') delete cookies[name];
    else cookies[name] = value;
  }
}

function cookieHeader() {
  return Object.entries(cookies)
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

async function call(
  path,
  { method = 'GET', body, role, origin, omitOrigin } = {},
) {
  const headers = {
    Referer: `${WEB_ORIGIN}/`,
  };
  if (!omitOrigin) headers.Origin = origin ?? WEB_ORIGIN;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (role) {
    for (const [k, v] of Object.entries(role.cookies)) {
      cookies[k] = v;
    }
  }
  const cookie = cookieHeader();
  if (cookie) headers.Cookie = cookie;
  const response = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: 'manual',
  });
  setCookies(response);
  let json = null;
  const text = await response.text();
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: response.status, body: json, text, response };
}

async function callForm(path, formData) {
  const headers = {
    Referer: `${WEB_ORIGIN}/`,
    Origin: WEB_ORIGIN,
  };
  const cookie = cookieHeader();
  if (cookie) headers.Cookie = cookie;
  const response = await fetch(`${BASE}${path}`, {
    method: 'POST',
    headers,
    body: formData,
    redirect: 'manual',
  });
  setCookies(response);
  let json = null;
  const text = await response.text();
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: response.status, body: json, text, response };
}

function snapshotCookies() {
  return { ...cookies };
}

function readOutboxLines() {
  try {
    return fs.readFileSync(OUTBOX, 'utf8').trim().split('\n').filter(Boolean);
  } catch {
    return [];
  }
}

async function waitForOutbox(predicate, timeoutMs = 12000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const lines = readOutboxLines();
    for (let i = lines.length - 1; i >= 0; i -= 1) {
      try {
        const message = JSON.parse(lines[i]);
        if (predicate(message)) return message;
      } catch {
        // ignore partial/corrupt dev outbox lines
      }
    }
    await sleep(250);
  }
  return null;
}

function readApiEnv(name) {
  try {
    const file = fs.readFileSync(
      new URL('../api/.env', import.meta.url),
      'utf8',
    );
    for (const line of file.split(/\r?\n/)) {
      const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (match && match[1] === name)
        return match[2].replace(/^['"]|['"]$/g, '');
    }
  } catch {
    // fall through
  }
  return '';
}

/** Mirrors api/src/mail/unsubscribe-token.ts for a real end-to-end check. */
function createUnsubscribeToken(userId, category) {
  const secret =
    readApiEnv('EMAIL_UNSUBSCRIBE_SECRET') ||
    readApiEnv('JWT_SECRET') ||
    process.env.JWT_SECRET;
  const payload = {
    userId,
    category,
    exp: Date.now() + 30 * 24 * 60 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = createHmac('sha256', secret)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${signature}`;
}

import fs from 'node:fs';
import { createHmac } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const requireFromApi = createRequire(
  new URL('../api/package.json', import.meta.url),
);
const sharp = requireFromApi('sharp');

// ---------------------------------------------------------------------------

async function main() {
  console.log(`Smoke-testing API at ${BASE}\n`);
  const stamp = Date.now().toString(36);
  const suffix = `${stamp}${Math.floor(Math.random() * 1e4)}`;

  // --- infrastructure ------------------------------------------------------
  let r = await call('/health');
  record('health endpoint', r.status === 200, `status=${r.status}`);
  r = await call('/health/live');
  record(
    'liveness probe',
    r.status === 200 && r.body?.status === 'ok',
    `status=${r.status}`,
  );
  r = await call('/health/ready');
  record(
    'readiness probe (database up)',
    r.status === 200 && r.body?.checks?.database === 'up',
    `status=${r.status}`,
  );
  const apiCsp = r.response.headers.get('content-security-policy') || '';
  record(
    'security headers: nosniff, frame deny, strict CSP',
    r.response.headers.get('x-content-type-options') === 'nosniff' &&
      r.response.headers.get('x-frame-options') === 'DENY' &&
      r.response.headers.get('referrer-policy') === 'no-referrer' &&
      apiCsp.includes("default-src 'none'") &&
      apiCsp.includes("frame-ancestors 'none'"),
    `csp=${apiCsp.slice(0, 60)}`,
  );

  r = await call('/api/v1/docs');
  record('Swagger UI (/api/v1/docs)', r.status === 200, `status=${r.status}`);
  record(
    'security headers: Swagger CSP allows its own scripts',
    (r.response.headers.get('content-security-policy') || '').includes(
      "script-src 'self' 'unsafe-inline'",
    ),
    `csp=${(r.response.headers.get('content-security-policy') || '').slice(0, 60)}`,
  );

  // Short alias used by README/DEMO. Follow the redirect manually because the
  // helper uses redirect: 'manual'.
  {
    const alias = await fetch(`${BASE}/docs`, { redirect: 'manual' });
    record(
      'Swagger UI short alias (/docs)',
      alias.status >= 200 && alias.status < 400,
      `status=${alias.status}`,
    );
  }

  r = await call('/api/v1/openapi.json');
  record(
    'OpenAPI JSON (/api/v1/openapi.json)',
    r.status === 200 && r.body && r.body.paths,
    `status=${r.status}`,
  );
  const openapi = r.body;

  // Avatar serving must not escape its storage directory via encoded segments.
  const traversal = await fetch(`${BASE}/api/v1/avatar/..%2F..%2Fapi%2F.env`, {
    redirect: 'manual',
  });
  const traversalText = await traversal.text();
  record(
    'avatar path traversal rejected',
    traversal.status >= 400 && !traversalText.includes('JWT_SECRET'),
    `status=${traversal.status}`,
  );

  // --- universities --------------------------------------------------------
  r = await call('/api/v1/universities');
  const unis = r.body || [];
  const slugs = new Set(unis.map((u) => u.slug));
  const requiredUniversities = [
    'university-of-tehran',
    'semnan-university',
    'sharif-university-of-technology',
    'amirkabir-university-of-technology',
    'iran-university-of-science-and-technology',
    'shahid-beheshti-university',
    'tarbiat-modares-university',
    'k-n-toosi-university-of-technology',
    'allameh-tabatabai-university',
    'kharazmi-university',
    'alzahra-university',
  ];
  const missing = requiredUniversities.filter((s) => !slugs.has(s));
  record(
    'public universities list (11 required present)',
    r.status === 200 && missing.length === 0,
    missing.length
      ? `missing: ${missing.join(', ')}`
      : `${unis.length} universities`,
  );

  r = await call('/api/universities?search=');
  record(
    'short university alias (/api/universities?search=)',
    r.status === 200 && Array.isArray(r.body) && r.body.length >= 11,
    `status=${r.status} count=${Array.isArray(r.body) ? r.body.length : 'n/a'}`,
  );

  // --- registration -> verify -> login -> protected -> logout ---------------
  const regCookies = cookies;
  cookies = {};
  const regEmail = `smoke_${suffix}@example.com`;
  const regUsername = `smoke_${suffix}`.slice(0, 32);
  const regPassword = `Str0ng!${suffix}Pass`;
  r = await call('/api/v1/users/register', {
    method: 'POST',
    body: {
      name: `Smoke User ${suffix}`,
      email: regEmail,
      username: regUsername,
      universityId: unis[0] ? unis[0].id : undefined,
      password: regPassword,
      adultConfirmed: true,
      termsAccepted: true,
      privacyAccepted: true,
    },
  });
  record(
    'register',
    r.status < 300,
    `status=${r.status} body=${JSON.stringify(r.body).slice(0, 200)}`,
  );

  const verificationMail = await waitForOutbox(
    (msg) =>
      msg.kind === 'email-verification' &&
      msg.to === regEmail &&
      Boolean(msg.token),
  );
  const verifyToken = verificationMail?.token ?? null;
  record(
    'verification link available from dev outbox',
    Boolean(verifyToken),
    verificationMail ? 'outbox worker delivered' : 'timed out',
  );

  r = await call(
    `/api/v1/email-verification/verify?token=${encodeURIComponent(verifyToken)}`,
    { method: 'POST' },
  );
  record(
    'verify email token',
    r.status < 300,
    `status=${r.status} ${JSON.stringify(r.body).slice(0, 150)}`,
  );

  r = await call('/api/v1/users/login', {
    method: 'POST',
    body: { identifier: regUsername, password: regPassword },
  });
  record(
    'login (registered user)',
    r.status < 300 && cookies['session'],
    `status=${r.status}`,
  );
  const regUserId = r.body && r.body.user ? r.body.user.id : undefined;
  const regSession = { session: cookies['session'] };

  r = await call('/api/v1/profile/me');
  record(
    'protected call with session cookie',
    r.status === 200,
    `status=${r.status}`,
  );

  // Profile editing must accept an explicitly cleared optional major field
  // (the settings form sends '' when the user removes their major).
  r = await call('/api/v1/profile/me', {
    method: 'PUT',
    body: { name: `Smoke User ${suffix}`, major: '' },
  });
  record(
    'profile edit: blank optional major accepted',
    r.status === 200 && r.body?.major === '',
    `status=${r.status} body=${JSON.stringify(r.body).slice(0, 180)}`,
  );

  // Avatar uploads: a real image succeeds and is served back; tiny or corrupt
  // images produce clear 400 validation errors instead of 500.
  const validPng = await sharp({
    create: {
      width: 120,
      height: 120,
      channels: 3,
      background: { r: 20, g: 120, b: 220 },
    },
  })
    .png()
    .toBuffer();
  let avatarForm = new FormData();
  avatarForm.append(
    'avatar',
    new Blob([validPng], { type: 'image/png' }),
    'avatar.png',
  );
  r = await callForm('/api/v1/avatar/upload', avatarForm);
  const avatarUrl = r.body?.avatarUrl;
  record(
    'avatar upload: valid image accepted',
    r.status < 300 &&
      typeof avatarUrl === 'string' &&
      avatarUrl.startsWith('/api/v1/avatar/'),
    `status=${r.status} body=${JSON.stringify(r.body).slice(0, 160)}`,
  );
  if (typeof avatarUrl === 'string') {
    const avatarResponse = await fetch(`${BASE}${avatarUrl}`);
    const avatarBytes = Buffer.from(await avatarResponse.arrayBuffer());
    record(
      'avatar upload: uploaded image is served with image content type',
      avatarResponse.status === 200 &&
        (avatarResponse.headers.get('content-type') || '').startsWith(
          'image/',
        ) &&
        avatarBytes.length > 0,
      `status=${avatarResponse.status} type=${avatarResponse.headers.get('content-type')} bytes=${avatarBytes.length}`,
    );
  } else {
    record(
      'avatar upload: uploaded image is served with image content type',
      false,
      'skipped: upload failed',
    );
  }

  const tinyPng = await sharp({
    create: {
      width: 10,
      height: 10,
      channels: 3,
      background: { r: 0, g: 0, b: 0 },
    },
  })
    .png()
    .toBuffer();
  avatarForm = new FormData();
  avatarForm.append(
    'avatar',
    new Blob([tinyPng], { type: 'image/png' }),
    'tiny.png',
  );
  r = await callForm('/api/v1/avatar/upload', avatarForm);
  record(
    'avatar upload: too-small image rejected with clear 400',
    r.status === 400 &&
      JSON.stringify(r.body).includes('Avatar must be at least 50x50 pixels'),
    `status=${r.status} body=${JSON.stringify(r.body).slice(0, 180)}`,
  );

  const corruptPng = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    Buffer.from('not-a-real-png-body'),
  ]);
  avatarForm = new FormData();
  avatarForm.append(
    'avatar',
    new Blob([corruptPng], { type: 'image/png' }),
    'corrupt.png',
  );
  r = await callForm('/api/v1/avatar/upload', avatarForm);
  record(
    'avatar upload: malformed image rejected with clear 400',
    r.status === 400 && JSON.stringify(r.body).includes('Invalid image file'),
    `status=${r.status} body=${JSON.stringify(r.body).slice(0, 180)}`,
  );

  // Cookie-authenticated state changes must come from the configured web
  // origin; missing or foreign origins are rejected before the handler.
  r = await call('/api/v1/users/logout', {
    method: 'POST',
    origin: 'https://evil.example',
  });
  record(
    'origin validation: cross-site logout rejected',
    r.status === 403,
    `status=${r.status}`,
  );
  r = await call('/api/v1/users/logout', { method: 'POST', omitOrigin: true });
  record(
    'origin validation: missing Origin rejected',
    r.status === 403,
    `status=${r.status}`,
  );
  r = await call('/api/v1/profile/me');
  record(
    'origin validation: session kept after rejected requests',
    r.status === 200,
    `status=${r.status}`,
  );

  // Account export (GDPR-style) must work with the user's own password while
  // the session is live.
  r = await call('/api/v1/users/me/export', {
    method: 'POST',
    body: { password: regPassword },
  });
  record(
    'registered user: account export',
    r.status < 300 &&
      r.body?.profile?.email === regEmail &&
      !JSON.stringify(r.body).includes('passwordHash'),
    `status=${r.status} keys=${Object.keys(r.body || {}).slice(0, 6).join(',')}`,
  );

  r = await call('/api/v1/users/logout', { method: 'POST' });
  record('logout', r.status < 300, `status=${r.status}`);
  r = await call('/api/v1/profile/me');
  record(
    'session invalid after logout',
    r.status === 401,
    `status=${r.status}`,
  );
  cookies = {};

  // --- demo accounts --------------------------------------------------------
  const demoAccounts = [
    { u: 'admin', p: 'admin123', expect: 'ok' },
    { u: 'tutor_math', p: 'tutor123', expect: 'ok' },
    { u: 'learner_physics', p: 'learner123', expect: 'ok' },
    { u: 'moderator', p: 'moderator123', expect: 'ok' },
    { u: 'support_agent', p: 'support123', expect: 'ok' },
    { u: 'finance_admin', p: 'finance123', expect: 'ok' },
    { u: 'unverified_user', p: 'unverified123', expect: 'reject' },
    { u: 'suspended_user', p: 'suspended123', expect: 'reject' },
  ];
  const sessions = {};
  let unverifiedLoginEmail = 'unverified@ut.ac.ir';
  for (const account of demoAccounts) {
    cookies = {};
    const res = await call('/api/v1/users/login', {
      method: 'POST',
      body: { identifier: account.u, password: account.p },
    });
    const loggedIn = res.status < 300 && cookies['session'];
    let pass;
    let detail = `status=${res.status}`;
    if (account.expect === 'ok') {
      pass = loggedIn;
    } else if (account.u === 'unverified_user') {
      if (typeof res.body?.email === 'string') {
        unverifiedLoginEmail = res.body.email;
      }
      pass =
        res.status === 403 &&
        res.body?.code === 'EMAIL_NOT_VERIFIED' &&
        res.body?.message === 'Email not verified' &&
        Boolean(res.body?.email);
      detail = `status=${res.status} code=${res.body?.code} message=${res.body?.message}`;
    } else if (account.u === 'suspended_user') {
      pass =
        res.status === 403 &&
        res.body?.code === 'ACCOUNT_SUSPENDED' &&
        res.body?.message === 'Account is suspended';
      detail = `status=${res.status} code=${res.body?.code} message=${res.body?.message}`;
    } else {
      pass = !loggedIn;
    }
    record(
      `login ${account.u} (expect ${account.expect})`,
      pass,
      detail,
    );
    if (loggedIn) {
      sessions[account.u] = {
        user: res.body && res.body.user,
        cookies: { session: cookies['session'] },
      };
    }
    // clear rate-limit headroom by spacing logins slightly
    await sleep(120);
  }

  // The unverified login response exposes the email for the resend action and
  // the resend endpoint stays generic (no account enumeration).
  cookies = {};
  r = await call('/api/v1/email-verification/resend', {
    method: 'POST',
    body: { email: unverifiedLoginEmail },
  });
  record(
    'unverified login: resend verification action',
    r.status < 300 &&
      r.body?.message ===
        'If the account can be verified, a verification email will be sent.',
    `status=${r.status} body=${JSON.stringify(r.body).slice(0, 160)}`,
  );

  const tutor = { cookies: sessions.tutor_math.cookies };
  const learner = { cookies: sessions.learner_physics.cookies };
  const admin = { cookies: sessions.admin.cookies };
  const moderator = { cookies: sessions.moderator.cookies };
  const support = { cookies: sessions.support_agent.cookies };
  const finance = { cookies: sessions.finance_admin.cookies };

  // --- tutor ad lifecycle ---------------------------------------------------
  cookies = tutor.cookies;
  const utId = unis[0] ? unis[0].id : undefined;
  // A short class starting ~30s out: the completion/review flow needs the
  // scheduled end time to have passed (the API enforces that), so the smoke
  // books a near-now slot and waits it out. The random offset keeps repeated
  // smoke runs from overlapping each other's slots (the DB forbids that).
  const slotOffsetMs = (25 + Math.floor(Math.random() * 40)) * 1000;
  const start = new Date(Date.now() + slotOffsetMs);
  const end = new Date(Date.now() + slotOffsetMs + 6 * 1000);

  r = await call('/api/v1/ads', {
    method: 'POST',
    body: {
      universityId: utId,
      courseTitle: `Smoke Test Ad ${suffix}`,
      description: 'Created by the smoke test.',
      topics: 'smoke, test',
      city: 'Tehran',
      level: 'Undergraduate',
      pricePerHour: 123000,
      deliveryMode: 'both',
    },
  });
  const ad = r.body;
  record(
    'tutor: create ad (draft)',
    r.status < 300 && ad && ad.id,
    `status=${r.status}`,
  );

  r = await call(`/api/v1/ads/${ad.id}/publish`, { method: 'POST' });
  record('tutor: publish ad', r.status < 300, `status=${r.status}`);

  r = await call(`/api/v1/ads/${ad.id}/pause`, { method: 'POST' });
  record('tutor: pause ad', r.status < 300, `status=${r.status}`);

  r = await call(`/api/v1/ads/${ad.id}/resume`, { method: 'POST' });
  record('tutor: resume ad', r.status < 300, `status=${r.status}`);

  r = await call(`/api/v1/ads/${ad.id}`, {
    method: 'PATCH',
    body: {
      pricePerHour: 130000,
      description: 'Edited by the smoke test.',
    },
  });
  record(
    'tutor: edit ad',
    r.status === 200 &&
      r.body?.pricePerHour === 130000 &&
      r.body?.description === 'Edited by the smoke test.',
    `status=${r.status} ${JSON.stringify(r.body).slice(0, 160)}`,
  );

  cookies = learner.cookies;
  r = await call(`/api/v1/ads/${ad.id}`, {
    method: 'PATCH',
    body: { pricePerHour: 90000 },
  });
  record(
    'learner: edit another user ad -> 403',
    r.status === 403,
    `status=${r.status}`,
  );
  cookies = tutor.cookies;

  // Ad soft-delete on a separate ad so the booking/review fixtures stay intact.
  r = await call('/api/v1/ads', {
    method: 'POST',
    body: {
      universityId: utId,
      courseTitle: `Smoke Delete Ad ${suffix}`,
      description: 'Created to verify ad delete.',
      topics: 'smoke, delete',
      city: 'Tehran',
      level: 'Undergraduate',
      pricePerHour: 123000,
      deliveryMode: 'both',
    },
  });
  const deleteAd = r.body;
  r = await call(`/api/v1/ads/${deleteAd.id}`, { method: 'DELETE' });
  record(
    'tutor: delete ad',
    r.status === 200 && r.body?.status === 'deleted',
    `status=${r.status} ${JSON.stringify(r.body).slice(0, 150)}`,
  );
  r = await call(`/api/v1/ads/${deleteAd.id}`);
  record(
    'deleted ad hidden from public detail',
    r.status === 404,
    `status=${r.status}`,
  );

  r = await call(
    `/api/v1/ads?courseTitle=${encodeURIComponent('Smoke Test Ad')}`,
  );
  record(
    'public ads list finds the ad',
    r.status === 200 &&
      r.body &&
      r.body.data &&
      r.body.data.some((a) => a.id === ad.id),
    `status=${r.status}`,
  );

  r = await call(
    `/api/v1/ads?courseTitle=${encodeURIComponent(
      `Smoke Test Ad ${suffix}`,
    )}&university=${encodeURIComponent(utId)}&deliveryMode=both&minPrice=100000&maxPrice=200000&sort=cheapest&page=1&limit=5`,
  );
  record(
    'guest: search/filter ads',
    r.status === 200 &&
      r.body?.data?.some((a) => a.id === ad.id) &&
      typeof r.body?.total === 'number',
    `status=${r.status} total=${r.body?.total}`,
  );

  r = await call(`/api/v1/ads/${ad.id}`);
  record(
    'public ad detail',
    r.status === 200 && r.body && r.body.id === ad.id,
    `status=${r.status}`,
  );

  r = await call(`/api/v1/profile/${sessions.tutor_math.user.id}`);
  record(
    'public profile minimizes personal data',
    r.status === 200 &&
      r.body &&
      !('email' in r.body) &&
      !('passwordHash' in r.body) &&
      !('payoutAccounts' in r.body) &&
      !('photo' in r.body),
    `status=${r.status}`,
  );

  // --- learner booking -> payment -> review ---------------------------------
  cookies = learner.cookies;
  r = await call('/api/v1/bookings', {
    method: 'POST',
    body: {
      adId: ad.id,
      startTime: start.toISOString(),
      endTime: end.toISOString(),
    },
  });
  const booking = r.body;
  record(
    'learner: booking request',
    r.status < 300 && booking && booking.id && booking.status === 'pending',
    `status=${r.status} ${JSON.stringify(booking).slice(0, 150)}`,
  );

  r = await call(`/api/v1/bookings/${booking.id}/confirm`, { method: 'POST' });
  record(
    'learner: accept own booking request -> 403',
    r.status === 403,
    `status=${r.status} ${JSON.stringify(r.body).slice(0, 120)}`,
  );

  r = await call(`/api/v1/bookings/${booking.id}/decline`, { method: 'POST' });
  record(
    'learner: decline booking request -> 403',
    r.status === 403,
    `status=${r.status} ${JSON.stringify(r.body).slice(0, 120)}`,
  );

  cookies = support.cookies;
  r = await call(`/api/v1/bookings/${booking.id}/confirm`, { method: 'POST' });
  record(
    'non-participant: accept booking -> 403',
    r.status === 403,
    `status=${r.status}`,
  );
  r = await call(`/api/v1/bookings/${booking.id}/decline`, { method: 'POST' });
  record(
    'non-participant: decline booking -> 403',
    r.status === 403,
    `status=${r.status}`,
  );
  r = await call(`/api/v1/bookings/${booking.id}`);
  record(
    'non-participant: view booking -> 403',
    r.status === 403,
    `status=${r.status}`,
  );

  cookies = tutor.cookies;
  r = await call(`/api/v1/bookings/${booking.id}/confirm`, { method: 'POST' });
  record(
    'tutor: accept booking',
    r.status < 300 && r.body?.status === 'confirmed',
    `status=${r.status} ${JSON.stringify(r.body).slice(0, 150)}`,
  );

  cookies = learner.cookies;
  const amount = booking.priceTotal;
  r = await call('/api/v1/payments', {
    method: 'POST',
    body: {
      bookingId: booking.id,
      type: 'class',
      amount,
      provider: 'mock',
    },
  });
  record(
    'payment schema: unknown provider field rejected',
    r.status === 400,
    `status=${r.status}`,
  );

  r = await call('/api/v1/payments', {
    method: 'POST',
    body: { bookingId: booking.id, type: 'class', amount },
  });
  const payment = r.body;
  record(
    'learner: create (mock) payment',
    r.status < 300 && payment && payment.id && payment.providerRef,
    `status=${r.status} ${JSON.stringify(payment).slice(0, 150)}`,
  );

  cookies = tutor.cookies;
  r = await call(`/api/v1/payments/${payment.id}/confirm`, {
    method: 'POST',
    body: { providerRef: payment.providerRef },
  });
  record(
    'tutor: confirm learner payment -> 403',
    r.status === 403,
    `status=${r.status} ${JSON.stringify(r.body).slice(0, 120)}`,
  );
  cookies = learner.cookies;

  r = await call(`/api/v1/payments/${payment.id}/confirm`, {
    method: 'POST',
    body: { providerRef: `fake_${payment.id}` },
  });
  record(
    'payment confirm: mismatched provider reference -> 400',
    r.status === 400,
    `status=${r.status} ${JSON.stringify(r.body).slice(0, 150)}`,
  );

  r = await call(`/api/v1/payments/${payment.id}/confirm`, {
    method: 'POST',
    body: { providerRef: payment.providerRef },
  });
  record(
    'learner: confirm payment with the issued provider reference',
    r.status < 300 && r.body?.status === 'held',
    `status=${r.status} ${JSON.stringify(r.body).slice(0, 150)}`,
  );

  r = await call(`/api/v1/payments/${payment.id}/simulate`, {
    method: 'POST',
    body: { scenario: 'success' },
  });
  record(
    'learner: payment simulate success (idempotent after confirm)',
    r.status < 300 && r.body?.status === 'held',
    `status=${r.status} ${JSON.stringify(r.body).slice(0, 150)}`,
  );

  // completion: either party can complete a paid booking; the learner can only
  // *confirm* completion after the scheduled end time has passed.
  cookies = tutor.cookies;
  r = await call(`/api/v1/bookings/${booking.id}/complete`, { method: 'POST' });
  record(
    'tutor: complete booking',
    r.status < 300,
    `status=${r.status} ${JSON.stringify(r.body).slice(0, 150)}`,
  );

  cookies = learner.cookies;
  r = await call('/api/v1/email-preferences', {
    method: 'PATCH',
    body: { category: 'review', enabled: false },
  });
  record(
    'email preferences: learner disables optional review mail',
    r.status === 200 && r.body?.enabled === false,
    `status=${r.status}`,
  );

  r = await call(`/api/v1/bookings/${booking.id}/confirm-completion`, {
    method: 'POST',
  });
  record(
    'learner: confirm completion (before end time -> 400)',
    r.status === 400,
    `status=${r.status} ${JSON.stringify(r.body).slice(0, 150)}`,
  );

  const waitMs = Math.max(0, end.getTime() - Date.now()) + 1500;
  console.log(
    `   waiting ${Math.round(waitMs / 1000)}s for the booking slot to end...`,
  );
  await sleep(waitMs);

  r = await call(`/api/v1/bookings/${booking.id}/confirm-completion`, {
    method: 'POST',
  });
  record(
    'learner: confirm completion after end time',
    r.status < 300,
    `status=${r.status} ${JSON.stringify(r.body).slice(0, 150)}`,
  );

  cookies = admin.cookies;
  r = await call('/api/v1/admin/outbox?status=skipped&limit=200');
  const skippedReview = (r.body?.messages || []).find(
    (message) =>
      message.dedupeKey === `review-reminder:${booking.id}` &&
      message.status === 'skipped',
  );
  record(
    'email preferences: opted-out review reminder skipped by outbox',
    r.status === 200 && Boolean(skippedReview),
    `status=${r.status} found=${Boolean(skippedReview)}`,
  );

  cookies = tutor.cookies;
  r = await call(`/api/v1/payments/${payment.id}/release`, { method: 'POST' });
  record(
    'tutor: release payment',
    r.status < 300 || r.status === 409 || r.status === 400,
    `status=${r.status} ${JSON.stringify(r.body).slice(0, 120)}`,
  );

  // Payout account verification is a finance action; the owner cannot activate
  // their own account.
  r = await call('/api/v1/payouts/accounts', {
    method: 'POST',
    body: {
      provider: 'smoke-bank',
      reference: 'IR820540102680020817909002',
      accountHolderName: 'Smoke Tutor',
    },
  });
  const payoutAccount = r.body;
  record(
    'tutor: create payout account (pending verification)',
    r.status < 300 &&
      payoutAccount?.id &&
      payoutAccount?.status === 'pending_verification',
    `status=${r.status} ${JSON.stringify(payoutAccount).slice(0, 150)}`,
  );

  r = await call(`/api/v1/payouts/accounts/${payoutAccount.id}/verify`, {
    method: 'POST',
  });
  record(
    'tutor: self-verify payout account -> 403',
    r.status === 403,
    `status=${r.status}`,
  );

  cookies = finance.cookies;
  r = await call(`/api/v1/payouts/accounts/${payoutAccount.id}/verify`, {
    method: 'POST',
  });
  record(
    'finance-admin: verify payout account',
    r.status < 300 && r.body?.status === 'active',
    `status=${r.status} ${JSON.stringify(r.body).slice(0, 150)}`,
  );

  cookies = learner.cookies;
  r = await call('/api/v1/bookings/expire-old?hours=2160', { method: 'POST' });
  record(
    'learner: expire old bookings -> 403',
    r.status === 403,
    `status=${r.status}`,
  );

  cookies = learner.cookies;
  r = await call('/api/v1/reviews', {
    method: 'POST',
    body: {
      bookingId: booking.id,
      tutorId: booking.tutorId,
      rating: 5,
      comment: 'Great session (smoke test).',
    },
  });
  const review = r.body;
  record(
    'learner: review tutor',
    r.status < 300 && review && review.id,
    `status=${r.status} ${JSON.stringify(review).slice(0, 150)}`,
  );

  cookies = tutor.cookies;
  r = await call(`/api/v1/reviews/${review.id}`, {
    method: 'PATCH',
    body: { rating: 3, comment: 'Tutor should not edit this review.' },
  });
  record(
    'non-author: edit review -> 403',
    r.status === 403,
    `status=${r.status} ${JSON.stringify(r.body).slice(0, 120)}`,
  );

  cookies = learner.cookies;
  r = await call(`/api/v1/reviews/${review.id}`, {
    method: 'PATCH',
    body: { rating: 4, comment: 'Updated smoke review.' },
  });
  record(
    'learner: edit own review',
    r.status === 200 &&
      r.body?.rating === 4 &&
      r.body?.comment === 'Updated smoke review.',
    `status=${r.status} ${JSON.stringify(r.body).slice(0, 140)}`,
  );

  // --- learner booking decline flow (separate ad) ---------------------------
  cookies = tutor.cookies;
  r = await call('/api/v1/ads', {
    method: 'POST',
    body: {
      universityId: utId,
      courseTitle: `Smoke Decline Ad ${suffix}`,
      description: 'Created for the decline flow.',
      topics: 'smoke, decline',
      city: 'Tehran',
      level: 'Undergraduate',
      pricePerHour: 150000,
      deliveryMode: 'online',
    },
  });
  const declineAd = r.body;
  r = await call(`/api/v1/ads/${declineAd.id}/publish`, { method: 'POST' });
  const declineStart = new Date(Date.now() + 3 * 60 * 60 * 1000);
  const declineEnd = new Date(declineStart.getTime() + 60 * 60 * 1000);
  cookies = learner.cookies;
  r = await call('/api/v1/bookings', {
    method: 'POST',
    body: {
      adId: declineAd.id,
      startTime: declineStart.toISOString(),
      endTime: declineEnd.toISOString(),
    },
  });
  const declineBooking = r.body;
  record(
    'learner: second booking request for decline flow',
    r.status < 300 && declineBooking?.id && declineBooking?.status === 'pending',
    `status=${r.status} ${JSON.stringify(declineBooking).slice(0, 140)}`,
  );
  cookies = tutor.cookies;
  r = await call(`/api/v1/bookings/${declineBooking.id}/decline`, {
    method: 'POST',
  });
  record(
    'tutor: decline booking request',
    r.status < 300 && r.body?.status === 'declined',
    `status=${r.status} ${JSON.stringify(r.body).slice(0, 140)}`,
  );

  // --- admin ----------------------------------------------------------------
  cookies = learner.cookies;
  r = await call('/api/v1/universities/suggest', {
    method: 'POST',
    body: {
      name: `Smoke University ${suffix}`,
      city: 'Tehran',
      reason: 'smoke test',
    },
  });
  const suggestion = r.body;
  record(
    'learner: university suggestion submitted',
    r.status < 300 && suggestion && suggestion.id,
    `status=${r.status}`,
  );

  cookies = admin.cookies;
  r = await call('/api/v1/universities/suggestions');
  record(
    'admin: university suggestion queue',
    r.status === 200 && Array.isArray(r.body),
    `status=${r.status}`,
  );
  if (suggestion && suggestion.id) {
    const rApprove = await call(
      `/api/v1/universities/suggestions/${suggestion.id}/approve`,
      {
        method: 'POST',
        body: {},
      },
    );
    record(
      'admin: approve university suggestion',
      rApprove.status < 300,
      `status=${rApprove.status}`,
    );
  }

  cookies = learner.cookies;
  r = await call('/api/v1/universities/suggest', {
    method: 'POST',
    body: {
      name: `Smoke Rejected University ${suffix}`,
      city: 'Tehran',
      reason: 'smoke reject test',
    },
  });
  const rejectedSuggestion = r.body;
  cookies = admin.cookies;
  if (rejectedSuggestion && rejectedSuggestion.id) {
    r = await call(
      `/api/v1/universities/suggestions/${rejectedSuggestion.id}/reject`,
      {
        method: 'POST',
        body: { reason: 'Duplicate smoke suggestion' },
      },
    );
    record(
      'admin: reject university suggestion',
      r.status < 300 && r.body?.status === 'rejected',
      `status=${r.status} ${JSON.stringify(r.body).slice(0, 140)}`,
    );
  } else {
    record(
      'admin: reject university suggestion',
      false,
      'failed to submit suggestion',
    );
  }

  cookies = learner.cookies;
  r = await call('/api/v1/reports', {
    method: 'POST',
    body: {
      targetType: 'ad',
      targetId: ad.id,
      category: 'other',
      explanation: 'smoke test report',
    },
  });
  const report = r.body;
  record(
    'learner: report ad',
    r.status < 300 && report && (report.id || r.body),
    `status=${r.status} ${JSON.stringify(report).slice(0, 120)}`,
  );

  cookies = moderator.cookies;
  r = await call('/api/v1/admin/moderation/queue');
  record('moderator: moderation queue', r.status === 200, `status=${r.status}`);

  r = await call('/api/v1/admin/reports');
  record('moderator: reports list', r.status === 200, `status=${r.status}`);

  r = await call(`/api/v1/admin/ads/${ad.id}/disable`, { method: 'POST' });
  record(
    'moderator: hide reported ad',
    r.status < 300 && r.body?.status === 'hidden',
    `status=${r.status} ${JSON.stringify(r.body).slice(0, 120)}`,
  );
  r = await call(`/api/v1/ads/${ad.id}/restore`, { method: 'POST' });
  record(
    'moderator: restore hidden ad',
    r.status < 300 && r.body?.status === 'published',
    `status=${r.status} ${JSON.stringify(r.body).slice(0, 120)}`,
  );

  cookies = admin.cookies;
  r = await call('/api/v1/admin/users');
  record('admin: user list', r.status === 200, `status=${r.status}`);

  r = await call('/api/v1/admin/metrics/pilot');
  record('admin: pilot metrics', r.status === 200, `status=${r.status}`);

  // settings service is exercised through /admin/commission; the API contract
  // field is `rate` (a wrong field name used to persist "undefined").
  cookies = admin.cookies;
  r = await call('/api/v1/admin/commission', {
    method: 'POST',
    body: { rate: 12 },
  });
  record(
    'admin: set commission (settings)',
    r.status < 300 && r.body && r.body.value === '12',
    `status=${r.status} ${JSON.stringify(r.body).slice(0, 120)}`,
  );

  // regression: an unvalidated body must not persist garbage again
  r = await call('/api/v1/admin/commission', {
    method: 'POST',
    body: { ratePercent: 99 },
  });
  record(
    'admin: wrong commission field rejected (400)',
    r.status === 400,
    `status=${r.status} ${JSON.stringify(r.body).slice(0, 120)}`,
  );

  // --- phase 13: admin console, roles and audit ------------------------------
  cookies = support.cookies;
  r = await call('/api/v1/admin/users/search?q=learner_physics');
  record(
    'support: user search',
    r.status === 200 && Array.isArray(r.body),
    `status=${r.status}`,
  );

  r = await call(
    `/api/v1/admin/users/${sessions.learner_physics.user.id}/profile`,
  );
  record(
    'support: user profile view (audited)',
    r.status === 200 && r.body && r.body.user,
    `status=${r.status}`,
  );

  r = await call(
    `/api/v1/admin/users/${sessions.learner_physics.user.id}/notes`,
    {
      method: 'POST',
      body: { body: `Identity checked by smoke run ${suffix}` },
    },
  );
  record(
    'support: internal note',
    r.status < 300 && r.body && r.body.id,
    `status=${r.status}`,
  );

  r = await call(
    `/api/v1/admin/users/${sessions.learner_physics.user.id}/suspend`,
    { method: 'POST', body: { reason: 'smoke wrong role' } },
  );
  record(
    'support: suspend user -> 403',
    r.status === 403,
    `status=${r.status}`,
  );

  r = await call('/api/v1/admin/finance/summary');
  record(
    'support: finance view -> 403',
    r.status === 403,
    `status=${r.status}`,
  );

  r = await call('/api/v1/admin/settings');
  record(
    'support: settings view -> 403',
    r.status === 403,
    `status=${r.status}`,
  );

  r = await call('/api/v1/admin/audit');
  record('support: audit view -> 403', r.status === 403, `status=${r.status}`);

  cookies = moderator.cookies;
  r = await call('/api/v1/admin/finance/summary');
  record(
    'moderator: finance view -> 403',
    r.status === 403,
    `status=${r.status}`,
  );

  r = await call('/api/v1/admin/settings', {
    method: 'POST',
    body: { key: 'currency_display', value: 'toman' },
  });
  record(
    'moderator: change setting -> 403',
    r.status === 403,
    `status=${r.status}`,
  );

  r = await call('/api/v1/admin/audit');
  record(
    'moderator: audit view -> 403',
    r.status === 403,
    `status=${r.status}`,
  );

  cookies = finance.cookies;
  const financePaths = [
    ['finance summary', '/api/v1/admin/finance/summary'],
    ['finance transactions', '/api/v1/admin/finance/transactions?limit=10'],
    ['finance ledger', '/api/v1/admin/finance/ledger?limit=10'],
    [
      'finance reconciliation',
      `/api/v1/admin/finance/reconciliation?date=${new Date().toISOString().slice(0, 10)}`,
    ],
    ['finance disputes', '/api/v1/admin/finance/disputes'],
    ['finance refunds', '/api/v1/admin/finance/refunds'],
    ['finance payouts', '/api/v1/admin/finance/payouts'],
  ];
  for (const [label, path] of financePaths) {
    r = await call(path);
    record(`finance-admin: ${label}`, r.status === 200, `status=${r.status}`);
  }

  r = await call('/api/v1/admin/exports/payments');
  record(
    'finance-admin: capped payments export',
    r.status === 200 &&
      r.body &&
      r.body.cap === 1000 &&
      r.body.rowCount <= 1000 &&
      typeof r.body.csv === 'string' &&
      !r.body.csv.includes('@'),
    `status=${r.status}`,
  );

  r = await call('/api/v1/admin/exports/users');
  record(
    'finance-admin: user export -> 403',
    r.status === 403,
    `status=${r.status}`,
  );

  r = await call('/api/v1/admin/audit');
  record(
    'finance-admin: audit view -> 403',
    r.status === 403,
    `status=${r.status}`,
  );

  r = await call('/api/v1/admin/users/search?q=learner');
  record(
    'finance-admin: user search -> 403',
    r.status === 403,
    `status=${r.status}`,
  );

  cookies = admin.cookies;

  if (regUserId) {
    r = await call(`/api/v1/admin/users/${regUserId}/suspend`, {
      method: 'POST',
      body: { reason: 'Phase 13 smoke suspension' },
    });
    record(
      'admin: suspend user with reason',
      r.status < 300 && r.body && r.body.status === 'suspended',
      `status=${r.status}`,
    );

    r = await call(`/api/v1/admin/users/${regUserId}/profile`);
    record(
      'admin: suspended user visible in profile',
      r.status === 200 && r.body.user.status === 'suspended',
      `status=${r.status}`,
    );

    r = await call(`/api/v1/admin/users/${regUserId}/activate`, {
      method: 'POST',
    });
    record(
      'admin: reactivate user',
      r.status < 300 && r.body && r.body.status === 'active',
      `status=${r.status}`,
    );
  } else {
    record(
      'admin: suspend user with reason',
      false,
      'missing registered user id',
    );
  }

  r = await call('/api/v1/admin/audit?limit=50&action=admin.user.view');
  record(
    'admin: view append-only audit events',
    r.status === 200 && Array.isArray(r.body) && r.body.length > 0,
    `status=${r.status}`,
  );

  r = await call('/api/v1/admin/exports/users');
  record(
    'admin: capped users export',
    r.status === 200 && r.body && r.body.cap === 1000,
    `status=${r.status}`,
  );

  r = await call('/api/v1/admin/settings');
  record(
    'admin: versioned settings list',
    r.status === 200 && r.body && r.body.effective && r.body.versions,
    `status=${r.status}`,
  );

  r = await call('/api/v1/admin/settings', {
    method: 'POST',
    body: { key: 'currency_display', value: 'toman' },
  });
  record(
    'admin: non-finance setting auto-approved with version',
    r.status < 300 &&
      r.body &&
      r.body.status === 'approved' &&
      r.body.version > 0,
    `status=${r.status} ${JSON.stringify(r.body).slice(0, 140)}`,
  );

  r = await call('/api/v1/admin/settings', {
    method: 'POST',
    body: { key: 'release_delay_hours', value: '48' },
  });
  const pendingFinanceVersion = r.body;
  record(
    'admin: finance setting requires second approval',
    r.status < 300 &&
      pendingFinanceVersion &&
      pendingFinanceVersion.status === 'pending',
    `status=${r.status} ${JSON.stringify(r.body).slice(0, 140)}`,
  );

  cookies = finance.cookies;
  if (pendingFinanceVersion && pendingFinanceVersion.id) {
    r = await call(
      `/api/v1/admin/settings/${encodeURIComponent(pendingFinanceVersion.id)}/approve`,
      { method: 'POST', body: {} },
    );
    record(
      'finance-admin: second approval of finance setting',
      r.status < 300 && r.body && r.body.status === 'approved',
      `status=${r.status}`,
    );
  } else {
    record(
      'finance-admin: second approval of finance setting',
      false,
      'missing pending version',
    );
  }

  r = await call('/api/v1/admin/settings', {
    method: 'POST',
    body: { key: 'commission_rate', value: '12' },
  });
  const selfApprovalCandidate = r.body;
  record(
    'finance-admin: creates pending commission change',
    r.status < 300 &&
      selfApprovalCandidate &&
      selfApprovalCandidate.status === 'pending',
    `status=${r.status}`,
  );

  if (selfApprovalCandidate && selfApprovalCandidate.id) {
    r = await call(
      `/api/v1/admin/settings/${encodeURIComponent(selfApprovalCandidate.id)}/approve`,
      { method: 'POST', body: {} },
    );
    record(
      'finance-admin: self-approval rejected (403)',
      r.status === 403,
      `status=${r.status}`,
    );

    cookies = admin.cookies;
    r = await call(
      `/api/v1/admin/settings/${encodeURIComponent(selfApprovalCandidate.id)}/approve`,
      { method: 'POST', body: {} },
    );
    record(
      'admin: approves finance change by a different actor',
      r.status < 300 && r.body && r.body.status === 'approved',
      `status=${r.status}`,
    );
  } else {
    record(
      'finance-admin: self-approval rejected (403)',
      false,
      'missing pending version',
    );
  }

  cookies = admin.cookies;
  r = await call('/api/v1/admin/settings', {
    method: 'POST',
    body: { key: 'checkout_paused', value: 'true' },
  });
  record(
    'admin: pause checkout',
    r.status < 300 && r.body && r.body.status === 'approved',
    `status=${r.status}`,
  );

  cookies = {};
  r = await call('/api/v1/admin/settings/effective');
  record(
    'anonymous: settings effective -> 401',
    r.status === 401,
    `status=${r.status}`,
  );
  r = await call('/api/v1/ads');
  record(
    'public browsing works while checkout is paused',
    r.status === 200 && r.body && Array.isArray(r.body.data),
    `status=${r.status}`,
  );

  cookies = admin.cookies;
  r = await call('/api/v1/admin/settings/effective');
  record(
    'admin: checkout pause effective',
    r.status === 200 &&
      r.body &&
      r.body.checkout_paused &&
      r.body.checkout_paused.value === 'true',
    `status=${r.status}`,
  );

  r = await call('/api/v1/admin/settings', {
    method: 'POST',
    body: { key: 'checkout_paused', value: 'false' },
  });
  record(
    'admin: resume checkout',
    r.status < 300 && r.body && r.body.value === 'false',
    `status=${r.status}`,
  );

  cookies = learner.cookies;
  r = await call('/api/v1/admin/settings');
  record(
    'learner: settings view -> 403',
    r.status === 403,
    `status=${r.status}`,
  );

  // --- resources ------------------------------------------------------------
  cookies = tutor.cookies;
  r = await call('/api/v1/resources/listings', {
    method: 'POST',
    body: {
      title: `Smoke Resource ${suffix}`,
      course: 'Smoke Course',
      type: 'notes',
      price: 10000,
      description: 'smoke test listing (draft)',
      universityId: utId,
      rightsAttested: true,
    },
  });
  const listing = r.body;
  record(
    'tutor: create resource draft',
    r.status < 300 && listing && listing.id,
    `status=${r.status} ${JSON.stringify(listing).slice(0, 150)}`,
  );

  cookies = undefined;
  cookies = {};
  r = await call('/api/v1/resources/search');
  record('public resource search', r.status === 200, `status=${r.status}`);

  cookies = moderator.cookies;
  r = await call('/api/v1/resources/moderation');
  record(
    'moderator: resource moderation queue',
    r.status === 200,
    `status=${r.status}`,
  );

  // --- notifications ----------------------------------------------------------
  cookies = learner.cookies;
  r = await call('/api/v1/notifications');
  record('learner: notifications list', r.status === 200, `status=${r.status}`);
  r = await call('/api/v1/notifications/unread');
  record(
    'learner: unread notifications',
    r.status === 200,
    `status=${r.status}`,
  );

  // --- access control ---------------------------------------------------------
  cookies = {};
  r = await call('/api/v1/ads/my');
  record('anonymous: my ads -> 401', r.status === 401, `status=${r.status}`);

  cookies = {};
  r = await call('/api/v1/profile/me');
  record('anonymous: profile -> 401', r.status === 401, `status=${r.status}`);

  r = await call('/api/v1/admin/users');
  record(
    'anonymous: admin users -> 401/403',
    r.status === 401 || r.status === 403,
    `status=${r.status}`,
  );

  cookies = learner.cookies;
  r = await call('/api/v1/admin/users');
  record('learner: admin users -> 403', r.status === 403, `status=${r.status}`);

  cookies = learner.cookies;
  r = await call(
    `/api/v1/admin/users/${sessions.learner_physics.user.id}/suspend`,
    {
      method: 'POST',
      body: { reason: 'smoke' },
    },
  );
  record(
    'learner: suspend user -> 403',
    r.status === 403,
    `status=${r.status}`,
  );

  cookies = learner.cookies;
  r = await call('/api/v1/admin/users');
  // learner must never see another user's data via admin endpoints
  record(
    'learner: admin endpoints never 500/200-with-data',
    r.status === 403,
    `status=${r.status}`,
  );

  // --- hardening regressions: wrong roles 401/403, never 500 ---------------
  const stubUuid = '00000000-0000-4000-8000-000000000000';
  const anonymousProtectedChecks = [
    ['POST', '/api/v1/ads', { body: {} }],
    ['POST', '/api/v1/bookings', { body: {} }],
    ['POST', '/api/v1/payments', { body: {} }],
    ['PUT', '/api/v1/profile/me', { body: {} }],
    ['POST', '/api/v1/avatar/upload', {}],
    ['POST', '/api/v1/users/me/export', { body: { password: 'x' } }],
    ['POST', '/api/v1/reports', { body: {} }],
    ['GET', `/api/v1/bookings/${booking.id}`, {}],
    ['POST', '/api/v1/reviews', { body: {} }],
  ];
  for (const [method, path, options] of anonymousProtectedChecks) {
    cookies = {};
    r = await call(path, { method, ...options });
    record(
      `anonymous: ${method} ${path.replace(/[0-9a-f-]{36}/gi, ':id')} -> 401`,
      r.status === 401,
      `status=${r.status}`,
    );
  }

  const forbiddenByRole = [
    {
      role: 'learner',
      cookies: learner.cookies,
      checks: [
        ['GET', '/api/v1/admin/reports'],
        ['GET', '/api/v1/admin/moderation/queue'],
        ['GET', '/api/v1/admin/queues/ads'],
        ['GET', '/api/v1/admin/finance/summary'],
        ['GET', '/api/v1/admin/audit'],
        ['GET', '/api/v1/admin/users/search?q=learner'],
        ['GET', '/api/v1/universities/suggestions'],
        ['GET', '/api/v1/admin/exports/payments'],
        ['POST', `/api/v1/admin/ads/${stubUuid}/disable`],
        ['POST', `/api/v1/admin/reports/${stubUuid}/resolve`],
        ['POST', `/api/v1/admin/users/${stubUuid}/suspend`],
        ['POST', `/api/v1/universities/suggestions/${stubUuid}/reject`],
        ['POST', `/api/v1/admin/universities/${stubUuid}/aliases`],
        ['POST', `/api/v1/admin/outbox/${stubUuid}/retry`],
        ['POST', `/api/v1/ads/${ad.id}/pause`],
      ],
    },
    {
      role: 'tutor',
      cookies: tutor.cookies,
      checks: [
        ['GET', '/api/v1/admin/users'],
        ['GET', '/api/v1/admin/queues/ads'],
        ['GET', '/api/v1/admin/finance/summary'],
        ['POST', `/api/v1/admin/reports/${stubUuid}/resolve`],
        ['POST', `/api/v1/admin/ads/${stubUuid}/disable`],
      ],
    },
    {
      role: 'support',
      cookies: support.cookies,
      checks: [
        ['GET', '/api/v1/admin/queues/ads'],
        ['POST', `/api/v1/admin/ads/${stubUuid}/disable`],
        ['POST', `/api/v1/admin/reports/${stubUuid}/resolve`],
        ['POST', `/api/v1/admin/users/${stubUuid}/role`],
        ['GET', '/api/v1/universities/suggestions'],
      ],
    },
    {
      role: 'moderator',
      cookies: moderator.cookies,
      checks: [
        ['GET', '/api/v1/admin/exports/payments'],
        ['GET', '/api/v1/admin/analytics/funnel?days=7'],
        ['POST', `/api/v1/admin/users/${stubUuid}/role`],
        ['GET', '/api/v1/universities/suggestions'],
        ['POST', `/api/v1/admin/outbox/${stubUuid}/retry`],
      ],
    },
    {
      role: 'finance-admin',
      cookies: finance.cookies,
      checks: [
        ['GET', '/api/v1/admin/queues/ads'],
        ['POST', `/api/v1/admin/ads/${stubUuid}/disable`],
        ['GET', '/api/v1/universities/suggestions'],
        ['POST', `/api/v1/admin/reports/${stubUuid}/resolve`],
      ],
    },
  ];
  for (const group of forbiddenByRole) {
    for (const [method, path] of group.checks) {
      cookies = group.cookies;
      r = await call(path, {
        method,
        ...(method === 'POST' ? { body: {} } : {}),
      });
      record(
        `wrong role: ${group.role} ${method} ${path.replace(
          /[0-9a-f-]{36}/gi,
          ':id',
        )} -> 403`,
        r.status === 403,
        `status=${r.status}`,
      );
    }
  }

  // Permission checks run before parameter pipes: a wrong role on a malformed
  // id must still receive 403, never 500.
  cookies = learner.cookies;
  r = await call('/api/v1/admin/ads/not-a-uuid/disable', {
    method: 'POST',
    body: {},
  });
  record(
    'wrong role: learner disable-ad with malformed id -> 403 not 500',
    r.status === 403,
    `status=${r.status}`,
  );

  // Malformed UUID path parameters must return 400, never 500.
  const invalidUuidChecks = [
    ['public profile', 'GET', '/api/v1/profile/not-a-uuid', null],
    ['course', 'GET', '/api/v1/courses/not-a-uuid', null],
    ['ad', 'GET', '/api/v1/ads/not-a-uuid', null],
    ['university', 'GET', '/api/v1/universities/not-a-uuid', null],
    [
      'review tutor stats',
      'GET',
      '/api/v1/reviews/tutor/not-a-uuid/stats',
      null,
    ],
    ['resource', 'GET', '/api/v1/resources/not-a-uuid', null],
    ['booking', 'GET', '/api/v1/bookings/not-a-uuid', learner.cookies],
    ['payment', 'GET', '/api/v1/payments/not-a-uuid', learner.cookies],
    [
      'notification read',
      'POST',
      '/api/v1/notifications/not-a-uuid/read',
      learner.cookies,
    ],
    [
      'admin user profile',
      'GET',
      '/api/v1/admin/users/not-a-uuid/profile',
      admin.cookies,
    ],
    [
      'admin user notes',
      'POST',
      '/api/v1/admin/users/not-a-uuid/notes',
      admin.cookies,
      { body: 'note body' },
    ],
    [
      'admin ad disable',
      'POST',
      '/api/v1/admin/ads/not-a-uuid/disable',
      admin.cookies,
      {},
    ],
    [
      'admin suggestion reject',
      'POST',
      '/api/v1/universities/suggestions/not-a-uuid/reject',
      admin.cookies,
      { reason: 'not a valid uuid' },
    ],
    [
      'admin outbox retry',
      'POST',
      '/api/v1/admin/outbox/not-a-uuid/retry',
      admin.cookies,
      {},
    ],
    ['user detail', 'GET', '/api/v1/users/not-a-uuid', admin.cookies],
    [
      'payout account verify',
      'POST',
      '/api/v1/payouts/accounts/not-a-uuid/verify',
      finance.cookies,
      {},
    ],
  ];
  for (const [
    label,
    method,
    path,
    roleCookies,
    requestBody,
  ] of invalidUuidChecks) {
    cookies = roleCookies || {};
    r = await call(path, {
      method,
      ...(method === 'POST' ? { body: requestBody ?? {} } : {}),
    });
    record(
      `invalid UUID: ${label} -> 400 not 500`,
      r.status === 400,
      `status=${r.status} body=${JSON.stringify(r.body).slice(0, 120)}`,
    );
  }

  // Valid but unknown UUIDs should return 404 from public resources.
  for (const [label, path] of [
    ['profile', `/api/v1/profile/${stubUuid}`],
    ['course', `/api/v1/courses/${stubUuid}`],
    ['ad', `/api/v1/ads/${stubUuid}`],
    ['university', `/api/v1/universities/${stubUuid}`],
  ]) {
    cookies = {};
    r = await call(path);
    record(
      `unknown UUID: ${label} -> 404 not 500`,
      r.status === 404,
      `status=${r.status}`,
    );
  }

  // --- university UUID filter -------------------------------------------------
  cookies = {};
  if (unis[0]) {
    r = await call(`/api/v1/ads?university=${unis[0].id}`);
    record(
      'ads filtered by university UUID',
      r.status === 200 && r.body && r.body.data && r.body.data.length > 0,
      `status=${r.status} count=${r.body && r.body.data ? r.body.data.length : 'n/a'}`,
    );
  }

  // --- phase 14: transactional outbox, bounce suppression, admin views ------
  cookies = admin.cookies;
  r = await call('/api/v1/admin/outbox?limit=20');
  const outboxBody = r.body || {};
  record(
    'admin: outbox stats and messages',
    r.status === 200 &&
      outboxBody.stats &&
      Array.isArray(outboxBody.messages) &&
      Array.isArray(outboxBody.suppressions),
    `status=${r.status} transport=${outboxBody.stats?.transport}`,
  );
  record(
    'admin: outbox never exposes payload/token/action URL',
    !JSON.stringify(outboxBody).includes('"data"') &&
      !JSON.stringify(outboxBody).includes('"token"') &&
      !JSON.stringify(outboxBody).includes('verify-email?token'),
  );

  r = await call('/api/v1/admin/outbox/templates');
  record(
    'admin: email template catalog',
    r.status === 200 && Array.isArray(r.body) && r.body.length >= 14,
    `status=${r.status} count=${Array.isArray(r.body) ? r.body.length : 'n/a'}`,
  );

  r = await call('/api/v1/admin/outbox/templates/booking-update/preview');
  record(
    'admin: RTL email preview',
    r.status === 200 &&
      typeof r.body?.subject === 'string' &&
      String(r.body?.html).includes('dir="rtl"'),
    `status=${r.status}`,
  );

  r = await call('/api/v1/admin/outbox/process', { method: 'POST' });
  record(
    'admin: outbox process now',
    r.status < 300 && typeof r.body?.claimed === 'number',
    `status=${r.status} ${JSON.stringify(r.body).slice(0, 80)}`,
  );

  // --- phase 14 item 3: optional-only email preferences/unsubscribe ---------
  cookies = {};
  r = await call('/api/v1/users/login', {
    method: 'POST',
    body: { identifier: regEmail, password: regPassword },
  });
  const prefUserId = r.body?.user?.id;
  const prefSession = snapshotCookies();
  record(
    'email preferences: registered user login',
    r.status < 300 && Boolean(prefUserId),
    `status=${r.status}`,
  );

  cookies = prefSession;
  r = await call('/api/v1/email-preferences');
  const prefCategories = Array.isArray(r.body?.categories)
    ? r.body.categories
    : [];
  const reviewPref = prefCategories.find((item) => item.category === 'review');
  const securityPref = prefCategories.find(
    (item) => item.category === 'security',
  );
  record(
    'email preferences: review optional, security essential',
    r.status === 200 &&
      reviewPref?.optional === true &&
      reviewPref?.enabled === true &&
      securityPref?.optional === false &&
      securityPref?.enabled === true,
    `status=${r.status}`,
  );

  r = await call('/api/v1/email-preferences', {
    method: 'PATCH',
    body: { category: 'security', enabled: false },
  });
  record(
    'email preferences: essential category opt-out -> 400',
    r.status === 400,
    `status=${r.status}`,
  );

  r = await call('/api/v1/email-preferences', {
    method: 'PATCH',
    body: { category: 'review', enabled: false },
  });
  record(
    'email preferences: disable optional review mail',
    r.status === 200 && r.body?.enabled === false,
    `status=${r.status}`,
  );

  const unsubscribeToken = createUnsubscribeToken(prefUserId, 'review');
  cookies = {};
  r = await call('/api/v1/email-preferences/unsubscribe', {
    method: 'POST',
    body: { token: unsubscribeToken },
  });
  record(
    'email preferences: signed one-click unsubscribe',
    r.status === 200 &&
      r.body?.category === 'review' &&
      typeof r.body?.email === 'string' &&
      !String(r.body.email).includes(regEmail.split('@')[0]),
    `status=${r.status}`,
  );

  const [unsubPayload, unsubSignature] = unsubscribeToken.split('.');
  const tamperedUnsubscribeToken = `${unsubPayload}.${
    unsubSignature[0] === 'a' ? 'b' : 'a'
  }${unsubSignature.slice(1)}`;
  r = await call('/api/v1/email-preferences/unsubscribe', {
    method: 'POST',
    body: { token: tamperedUnsubscribeToken },
  });
  record(
    'email preferences: tampered unsubscribe token -> 400',
    r.status === 400,
    `status=${r.status}`,
  );

  cookies = prefSession;
  r = await call('/api/v1/email-preferences');
  const reviewAfter = (r.body?.categories || []).find(
    (item) => item.category === 'review',
  );
  record(
    'email preferences: unsubscribe reflected in account',
    r.status === 200 && reviewAfter?.enabled === false,
    `status=${r.status}`,
  );

  r = await call('/api/v1/email-preferences', {
    method: 'PATCH',
    body: { category: 'review', enabled: true },
  });
  record(
    'email preferences: re-enable optional mail',
    r.status === 200 && r.body?.enabled === true,
    `status=${r.status}`,
  );

  // --- phase 14 item 4: privacy-reviewed funnel ----------------------------
  cookies = finance.cookies;
  r = await call('/api/v1/admin/analytics/funnel');
  record(
    'analytics: finance role cannot read funnel -> 403',
    r.status === 403,
    `status=${r.status}`,
  );

  cookies = admin.cookies;
  r = await call('/api/v1/admin/analytics/funnel?days=30');
  const funnelStages = Array.isArray(r.body?.stages) ? r.body.stages : [];
  const funnelCount = (name) =>
    funnelStages.find((stage) => stage.name === name)?.count ?? 0;
  record(
    'analytics: funnel returns all reviewed stages',
    r.status === 200 &&
      funnelStages.length === 15 &&
      funnelStages.every(
        (stage) =>
          typeof stage.name === 'string' && Number.isInteger(stage.count),
      ),
    `status=${r.status} stages=${funnelStages.length}`,
  );
  record(
    'analytics: real smoke flow recorded funnel events',
    funnelCount('signup_started') > 0 &&
      funnelCount('email_verified') > 0 &&
      funnelCount('ad_published') > 0 &&
      funnelCount('ad_viewed') > 0 &&
      funnelCount('booking_requested') > 0 &&
      funnelCount('booking_accepted') > 0 &&
      funnelCount('payment_verified') > 0 &&
      funnelCount('booking_released') > 0 &&
      funnelCount('review_submitted') > 0,
    `signup=${funnelCount('signup_started')} booking=${funnelCount(
      'booking_requested',
    )} payment=${funnelCount('payment_verified')} review=${funnelCount(
      'review_submitted',
    )}`,
  );
  record(
    'analytics: funnel response exposes counts, not private fields',
    funnelStages.every(
      (stage) =>
        Object.keys(stage).sort().join(',') === 'count,name,shareOfFirst',
    ) &&
      !('email' in r.body) &&
      !('userId' in r.body) &&
      !('events' in r.body),
    `status=${r.status}`,
  );

  // --- phase 14 item 5: operational outcomes -------------------------------
  cookies = learner.cookies;
  r = await call('/api/v1/admin/ops/outcomes');
  record(
    'ops outcomes: learner cannot read -> 403',
    r.status === 403,
    `status=${r.status}`,
  );

  cookies = undefined;
  cookies = {};
  r = await call('/api/v1/resources/downloads/not-a-real-token');
  record(
    'resource download: invalid token rejected (400)',
    r.status === 400,
    `status=${r.status}`,
  );

  cookies = admin.cookies;
  r = await call('/api/v1/admin/ops/outcomes?days=7');
  const opsTotals = Array.isArray(r.body?.totals) ? r.body.totals : [];
  const opsCount = (name) =>
    opsTotals.find((item) => item.name === name)?.total ?? 0;
  const queueKeys = Object.keys(r.body?.queues ?? {})
    .sort()
    .join(',');
  record(
    'ops outcomes: counts, recent events and queue ages',
    r.status === 200 &&
      queueKeys === 'ads,resources,reviews,supportReports' &&
      Array.isArray(r.body?.recent) &&
      r.body?.queues?.supportReports?.count >= 1,
    `status=${r.status} queues=${queueKeys}`,
  );
  record(
    'ops outcomes: real support and download failures recorded',
    opsCount('support_ticket_opened') > 0 &&
      opsCount('resource_download_failed') > 0,
    `support=${opsCount('support_ticket_opened')} download=${opsCount(
      'resource_download_failed',
    )}`,
  );
  const recentDetails = (r.body?.recent ?? [])
    .map((item) => item.details ?? '')
    .join(' ');
  record(
    'ops outcomes: stored details are sanitized',
    !/[\w.+-]+@[\w.-]+\.\w+|https?:\/\/|bearer\s+(?!\[redacted\])|(?:password|token|secret|session|card|cvv)\s*[=:]\s*(?!\[redacted\])/i.test(
      recentDetails,
    ),
    `recent=${(r.body?.recent ?? []).length}`,
  );

  cookies = support.cookies;
  r = await call('/api/v1/admin/outbox');
  record(
    'support: outbox requires email:manage -> 403',
    r.status === 403,
    `status=${r.status}`,
  );

  const webhookSecret =
    process.env.EMAIL_WEBHOOK_SECRET || 'dev-email-webhook-secret';
  const webhookCall = (kind, body, secret) =>
    fetch(`${BASE}/api/v1/email-events/${kind}`, {
      method: 'POST',
      headers: {
        Origin: WEB_ORIGIN,
        Referer: `${WEB_ORIGIN}/`,
        'Content-Type': 'application/json',
        ...(secret ? { 'x-email-webhook-secret': secret } : {}),
      },
      body: JSON.stringify(body),
    });

  let webhook = await webhookCall('bounce', { email: regEmail }, null);
  record(
    'email webhook: missing secret -> 401',
    webhook.status === 401,
    `status=${webhook.status}`,
  );
  webhook = await webhookCall('bounce', { email: regEmail }, 'wrong-secret');
  record(
    'email webhook: wrong secret -> 401',
    webhook.status === 401,
    `status=${webhook.status}`,
  );
  webhook = await webhookCall(
    'bounce',
    { email: regEmail, source: 'smoke', details: 'hard bounce' },
    webhookSecret,
  );
  record(
    'email webhook: hard bounce suppressed (202)',
    webhook.status === 202,
    `status=${webhook.status}`,
  );
  webhook = await webhookCall(
    'complaint',
    { email: regEmail, source: 'smoke', details: 'spam complaint' },
    webhookSecret,
  );
  record(
    'email webhook: complaint suppressed (202)',
    webhook.status === 202,
    `status=${webhook.status}`,
  );

  // Payment callbacks are public but must present the provider shared secret.
  const paymentWebhookSecret =
    process.env.PAYMENT_WEBHOOK_SECRET ||
    readApiEnv('PAYMENT_WEBHOOK_SECRET') ||
    'dev-payment-webhook-secret';
  const paymentWebhookCall = (secret) =>
    fetch(`${BASE}/api/v1/payments/webhook`, {
      method: 'POST',
      headers: {
        Origin: WEB_ORIGIN,
        'Content-Type': 'application/json',
        ...(secret ? { 'x-payment-webhook-secret': secret } : {}),
      },
      body: JSON.stringify({
        provider: 'fake',
        providerRef: `smoke_missing_${suffix}`,
        status: 'success',
      }),
      redirect: 'manual',
    });
  let paymentWebhook = await paymentWebhookCall(null);
  record(
    'payment webhook: missing secret -> 401',
    paymentWebhook.status === 401,
    `status=${paymentWebhook.status}`,
  );
  paymentWebhook = await paymentWebhookCall('wrong-secret');
  record(
    'payment webhook: wrong secret -> 401',
    paymentWebhook.status === 401,
    `status=${paymentWebhook.status}`,
  );
  paymentWebhook = await paymentWebhookCall(paymentWebhookSecret);
  record(
    'payment webhook: valid secret reaches provider lookup (404)',
    paymentWebhook.status === 404,
    `status=${paymentWebhook.status}`,
  );

  // A suppressed address must never receive the next transactional message.
  cookies = {};
  r = await call('/api/v1/users/password-reset', {
    method: 'POST',
    body: { email: regEmail },
  });
  record(
    'suppressed address: reset request still generic',
    r.status < 300,
    `status=${r.status}`,
  );
  await sleep(800);
  cookies = admin.cookies;
  r = await call('/api/v1/admin/outbox?status=suppressed&limit=50');
  const suppressedRows = Array.isArray(r.body?.messages) ? r.body.messages : [];
  record(
    'outbox: suppressed password-reset row recorded',
    r.status === 200 &&
      suppressedRows.some(
        (message) =>
          message.template === 'password-reset' &&
          message.status === 'suppressed' &&
          message.lastError?.includes('suppressed'),
      ),
    `status=${r.status} rows=${suppressedRows.length}`,
  );
  record(
    'outbox: suppressed message never hit the mail transport',
    !readOutboxLines().some((line) => {
      try {
        const message = JSON.parse(line);
        return message.kind === 'password-reset' && message.to === regEmail;
      } catch {
        return false;
      }
    }),
  );
  cookies = {};

  // --- OpenAPI GET sweep: every GET path must never 500 -----------------------
  const uuidStub = '00000000-0000-4000-8000-000000000000';
  const params = {
    adId: ad && ad.id,
    bookingId: booking && booking.id,
    tutorId: sessions.tutor_math.user.id,
    userId: sessions.learner_physics.user.id,
    learnerId: sessions.learner_physics.user.id,
    id: uuidStub,
  };
  const getPaths = Object.entries(openapi.paths)
    .filter(([, def]) => def.get)
    .map(([p]) => p);

  for (const p of getPaths) {
    // The OpenAPI document is generated with `ignoreGlobalPrefix: true`, so its
    // paths are relative (`/ads`) and use `{param}` placeholders; the real
    // routes live under /api/v1 except the un-prefixed /health probe.
    const concreteBase =
      p === '/health' || p.startsWith('/health/') ? p : `/api/v1${p}`;
    let concrete = concreteBase.replace(/\{([A-Za-z]+)\}/g, (_, name) => {
      const key = Object.keys(params).find(
        (k) => k.toLowerCase() === name.toLowerCase(),
      );
      return params[key] || uuidStub;
    });
    // sweep each GET endpoint with each role; any 500 is a bug
    const roleSets = [
      { name: 'anon', cookies: {} },
      { name: 'learner', cookies: learner.cookies },
      { name: 'tutor', cookies: tutor.cookies },
      { name: 'admin', cookies: admin.cookies },
      { name: 'moderator', cookies: moderator.cookies },
      { name: 'support', cookies: support.cookies },
      { name: 'finance', cookies: finance.cookies },
    ];
    for (const roleSet of roleSets) {
      cookies = roleSet.cookies;
      try {
        const res = await call(concrete);
        const pass = res.status !== 500 && res.status !== 404;
        // 404 acceptable only for stub ids (unknown entity), not routes
        const route404 =
          res.status === 404 &&
          (concrete.includes(uuidStub) || concrete.includes(ad.id));
        record(
          `GET ${p} [${roleSet.name}] no 500`,
          pass || route404,
          `status=${res.status}`,
        );
      } catch (e) {
        record(`GET ${p} [${roleSet.name}]`, false, `error=${e.message}`);
      }
      cookies = {};
    }
  }

  // --- summary ----------------------------------------------------------------
  const failed = results.filter((res) => !res.pass);
  console.log('\n================ SMOKE SUMMARY ================');
  console.log(
    `Total: ${results.length}  PASS: ${results.length - failed.length}  FAIL: ${failed.length}`,
  );
  if (failed.length) {
    console.log('\nFailed checks:');
    for (const f of failed) console.log(` - ${f.name} (${f.detail})`);
  }
  console.log('==============================================\n');
  process.exit(failed.length ? 1 : 0);
}

import('node:fs');
main().catch((e) => {
  console.error('Smoke test crashed:', e);
  process.exit(1);
});
