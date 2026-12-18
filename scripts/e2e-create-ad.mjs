#!/usr/bin/env node
/**
 * Browser-level end-to-end test for creating a tutoring ad.
 *
 * Usage:
 *   1. Start the real app: pnpm db:up, pnpm demo:setup, pnpm dev:api, pnpm dev:web
 *   2. Run: pnpm e2e:create-ad
 *
 * Uses Playwright driving a locally installed Chromium/Edge/Chrome (set
 * BROWSER_EXECUTABLE to override). If no browser binary is available the
 * script exits with a clear message instead of silently passing.
 */
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const requireFromApi = createRequire(
  new URL('../api/package.json', import.meta.url),
);
const { Client } = requireFromApi('pg');
const { chromium } = requireFromApi('playwright');

const WEB_URL = process.env.WEB_URL || 'http://localhost:3000';
const DB_URL =
  process.env.DATABASE_URL ||
  'postgresql://postgres:tutoring123@127.0.0.1:5434/tutoring';
const SHOT_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  'e2e-artifacts',
);

const results = [];
function record(name, pass, detail = '') {
  results.push({ name, pass, detail });
  console.log(
    `[${pass ? 'PASS' : 'FAIL'}] ${name}${detail ? ` — ${detail}` : ''}`,
  );
}

function findBrowserExecutable() {
  const candidates = [
    process.env.BROWSER_EXECUTABLE,
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
  ].filter(Boolean);
  return candidates.find((candidate) => fs.existsSync(candidate)) || null;
}

async function waitForReact(page) {
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll('input, textarea, select, form')].some(
        (el) => Object.keys(el).some((key) => key.startsWith('__reactProps')),
      ),
    null,
    { timeout: 60000 },
  );
}

function printTable() {
  console.log('\n=== E2E create-ad results ===');
  const width = Math.max(...results.map((r) => r.name.length), 10);
  for (const r of results) {
    console.log(
      `${r.pass ? 'PASS' : 'FAIL'} | ${r.name.padEnd(width)} | ${r.detail}`,
    );
  }
  const passed = results.filter((r) => r.pass).length;
  console.log(`\n${passed}/${results.length} checks passed`);
}

async function main() {
  const executablePath = findBrowserExecutable();
  if (!executablePath) {
    console.error(
      'No Chromium/Edge/Chrome executable found. Run `pnpm exec playwright install chromium` or set BROWSER_EXECUTABLE.',
    );
    process.exit(2);
  }

  fs.mkdirSync(SHOT_DIR, { recursive: true });
  const suffix = Date.now().toString(36).slice(-5);
  const courseTitle = `E2E Ad ${suffix}`;

  const browser = await chromium.launch({ executablePath, headless: true });
  const context = await browser.newContext({
    baseURL: WEB_URL,
    locale: 'fa-IR',
  });
  const page = await context.newPage();

  const consoleErrors = [];
  const cspViolations = [];
  const failedRequests = [];
  const adRequests = [];

  page.on('console', (message) => {
    const text = message.text();
    if (message.type() === 'error') {
      consoleErrors.push({ text, url: message.location().url || '' });
    }
    if (/content security policy|csp/i.test(text)) cspViolations.push(text);
  });
  page.on('pageerror', (error) => {
    consoleErrors.push({ text: `pageerror: ${error.message}`, url: '' });
  });
  page.on('response', async (response) => {
    const url = response.url();
    if (!url.includes('/api/v1/ads') && !url.includes('/api/v1/users/login')) {
      return;
    }
    let body = '';
    try {
      body = await response.text();
    } catch {
      body = '<unreadable>';
    }
    const entry = {
      method: response.request().method(),
      url,
      status: response.status(),
      body: body.slice(0, 1500),
      responseCsp: response.headers()['content-security-policy'] || '',
      requestBody: response.request().postData() || '',
      requestHeaders: response.request().headers(),
    };
    if (
      url.includes('/api/v1/ads') &&
      response.request().method() === 'POST' &&
      !url.includes('/publish') &&
      !url.includes('/pause') &&
      !url.includes('/resume')
    ) {
      adRequests.push(entry);
    }
    if (response.status() >= 400) failedRequests.push(entry);
  });
  page.on('requestfailed', (request) => {
    failedRequests.push({
      method: request.method(),
      url: request.url(),
      status: 'NETWORK_ERROR',
      body: request.failure()?.errorText || 'request failed',
    });
  });

  try {
    // --- log in through the real UI ----------------------------------------
    await page.goto('/login', { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.locator('#login-identifier').waitFor({ timeout: 60000 });
    await page.waitForLoadState('networkidle');
    await waitForReact(page);
    await page.waitForTimeout(300);
    await page.locator('#login-identifier').fill('tutor_math');
    await page.locator('#login-password').fill('tutor123');
    await page.locator('button[type="submit"]').click();
    await page.waitForURL((url) => !url.pathname.startsWith('/login'), {
      timeout: 60000,
    });
    record('login as tutor_math via UI', true, page.url());

    // --- open create-ad page ----------------------------------------------
    await page.goto('/ad/create', {
      waitUntil: 'domcontentloaded',
      timeout: 120000,
    });
    await page.locator('#universityId').waitFor({ timeout: 60000 });
    await page.waitForLoadState('networkidle');
    await waitForReact(page);
    await page.waitForTimeout(300);
    await page.waitForFunction(
      () => {
        const select = document.querySelector('#universityId');
        return select && select.options.length > 1 && select.options[1].value;
      },
      null,
      { timeout: 60000 },
    );

    // --- per-field client-side validation errors --------------------------
    await page.locator('form button[type="submit"]').click();
    await page
      .locator('#courseTitle-error')
      .waitFor({ timeout: 10000 })
      .catch(() => {});
    const titleErrorText =
      (await page
        .locator('#courseTitle-error')
        .textContent()
        .catch(() => ''))?.trim() || '';
    const priceErrorText =
      (await page
        .locator('#pricePerHourToman-error')
        .textContent()
        .catch(() => ''))?.trim() || '';
    const universityErrorVisible = await page
      .getByText('دانشگاه تأییدشده انتخاب کنید.')
      .first()
      .isVisible()
      .catch(() => false);
    record(
      'empty create-ad form shows per-field Persian validation errors',
      titleErrorText.includes('عنوان درس باید دست‌کم ۲ نویسه باشد') &&
        priceErrorText.includes('قیمت باید عدد صحیح بزرگ‌تر از صفر باشد') &&
        universityErrorVisible,
      `title=${titleErrorText} price=${priceErrorText} university=${universityErrorVisible}`,
    );

    // Prefer the seeded University of Tehran when present.
    const tehranValue = await page
      .locator('#universityId option')
      .evaluateAll((options) => {
        const match = options.find((option) =>
          (option.textContent || '').includes('دانشگاه تهران'),
        );
        return match ? match.value : '';
      });
    const universityId = tehranValue || (await page.locator('#universityId option').nth(1).getAttribute('value'));
    await page.locator('#universityId').selectOption(universityId || '');
    const selectedUniversityId = await page.locator('#universityId').inputValue();
    record(
      'university select submits a UUID',
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        selectedUniversityId,
      ),
      selectedUniversityId,
    );

    await page.locator('#courseTitle').fill(courseTitle);
    // A normal round toman amount like 50,000 toman (500,000 rial).
    await page.locator('#pricePerHourToman').fill('50000');

    const nativeValidity = await page.locator('#pricePerHourToman').evaluate((el) => ({
      valid: el.checkValidity(),
      message: el.validationMessage,
      stepMismatch: el.validity.stepMismatch,
    }));
    record(
      'price input accepts a normal round toman amount',
      nativeValidity.valid,
      nativeValidity.valid
        ? 'valid'
        : `stepMismatch=${nativeValidity.stepMismatch} message=${nativeValidity.message}`,
    );

    // Exercise the in-person delivery mode + required city as a real user can.
    await page.getByRole('button', { name: 'حضوری', exact: true }).click();
    await page.locator('#city').fill('تهران');
    await page.locator('#description').fill('E2E description for create ad.');
    await page.locator('#topics').fill('ریاضی، فیزیک');
    await page.locator('#availabilityText').fill('آخر هفته‌ها');
    await page.locator('#level').fill('دانشگاهی');

    const submit = page.locator('form button[type="submit"]');
    const createResponsePromise = page
      .waitForResponse(
        (response) => {
          const request = response.request();
          return (
            request.method() === 'POST' &&
            response.url().includes('/api/v1/ads') &&
            !response.url().includes('/publish') &&
            !response.url().includes('/pause') &&
            !response.url().includes('/resume')
          );
        },
        { timeout: 20000 },
      )
      .catch(() => null);
    await submit.click();
    await createResponsePromise;
    await page
      .getByText('آگهی ثبت شد.')
      .first()
      .waitFor({ timeout: 10000 })
      .catch(() => {});
    await page.waitForTimeout(300);

    const alertText = await page
      .locator('#main-content [role="alert"]')
      .filter({ hasText: /\S/ })
      .first()
      .textContent()
      .catch(() => null);
    const successVisible = await page
      .getByText('آگهی ثبت شد.')
      .first()
      .isVisible()
      .catch(() => false);

    record(
      'create ad succeeds in UI',
      successVisible && !alertText,
      alertText
        ? `alert=${alertText.trim()}`
        : `success=${successVisible} adRequests=${adRequests.length}`,
    );

    if (!successVisible || alertText) {
      await page.screenshot({
        path: path.join(SHOT_DIR, 'create-ad-failure.png'),
        fullPage: true,
      });
    }

    for (const request of adRequests) {
      console.log(
        `\n[ad POST] status=${request.status} requestBody=${request.requestBody}\n` +
          `  requestOrigin=${request.requestHeaders.origin || '(none)'} referer=${request.requestHeaders.referer || '(none)'}\n` +
          `  response=${request.body}`,
      );
    }
    if (adRequests.length === 0) {
      console.log(
        '\n[ad POST] no POST /api/v1/ads request was sent by the browser',
      );
    }
    for (const request of failedRequests) {
      if (
        request.url.includes('/api/v1/ads') &&
        request.method === 'POST' &&
        !request.url.includes('/publish')
      ) {
        continue;
      }
      if (request.status === 'NETWORK_ERROR' && /universities/.test(request.url)) {
        continue;
      }
      console.log(
        `\n[failed request] ${request.method} ${request.url} status=${request.status}\n  body=${request.body}`,
      );
    }
    // The project ships no favicon, so Chromium logs one benign 404 for
    // /favicon.ico on every page load. Report it but do not treat it as an
    // application error; every other console error still fails the check.
    const isFavicon404 = (entry) =>
      entry.url.endsWith('/favicon.ico') && /\b404\b/.test(entry.text);
    const faviconErrors = consoleErrors.filter(isFavicon404);
    const appConsoleErrors = consoleErrors.filter(
      (entry) => !isFavicon404(entry),
    );
    const formatConsole = (entry) =>
      entry.url ? `${entry.text} (${entry.url})` : entry.text;
    if (faviconErrors.length) {
      console.log(
        `\n[benign favicon 404]\n${faviconErrors.map(formatConsole).join('\n')}`,
      );
    }
    if (appConsoleErrors.length) {
      console.log(
        `\n[console errors]\n${appConsoleErrors.map(formatConsole).join('\n')}`,
      );
    }
    if (cspViolations.length) {
      console.log(`\n[CSP violations]\n${cspViolations.join('\n')}`);
    }

    const adPost = adRequests[adRequests.length - 1];
    let adPostBody = null;
    try {
      adPostBody = adPost ? JSON.parse(adPost.body) : null;
    } catch {
      adPostBody = null;
    }
    record(
      'create ad POST returned HTTP 201 with an ad id',
      adPost?.status === 201 && Boolean(adPostBody?.id),
      adPost
        ? `status=${adPost.status} body=${adPost.body.slice(0, 200)}`
        : 'no POST captured',
    );
    record(
      'no browser console errors during create-ad flow',
      appConsoleErrors.length === 0,
      appConsoleErrors.length
        ? appConsoleErrors.slice(0, 3).map(formatConsole).join(' | ')
        : faviconErrors.length
          ? 'clean (ignored 1 benign /favicon.ico 404)'
          : 'clean',
    );
    record(
      'no CSP violations during create-ad flow',
      cspViolations.length === 0,
      cspViolations.length ? cspViolations.slice(0, 3).join(' | ') : 'clean',
    );

    // --- My Ads page -------------------------------------------------------
    if (successVisible) {
      await page.goto('/dashboard/my-ads', {
        waitUntil: 'domcontentloaded',
        timeout: 120000,
      });
      await page.waitForLoadState('networkidle');
      const appears = await page
        .getByText(courseTitle)
        .first()
        .waitFor({ timeout: 30000 })
        .then(() => true)
        .catch(() => false);
      record('new ad appears in My Ads', appears, courseTitle);

      // --- database assertion ---------------------------------------------
      const client = new Client({ connectionString: DB_URL });
      await client.connect();
      try {
        const { rows } = await client.query(
          `SELECT a."courseTitle", a."pricePerHour", a."deliveryMode", a.city, a.status, u.username
           FROM "Ad" a JOIN "User" u ON u.id = a."userId"
           WHERE a."courseTitle" = $1 ORDER BY a."createdAt" DESC LIMIT 1`,
          [courseTitle],
        );
        const row = rows[0];
        record(
          'new ad persisted in PostgreSQL',
          Boolean(
            row &&
              row.username === 'tutor_math' &&
              row.pricePerHour === 500000 &&
              row.deliveryMode === 'in_person' &&
              row.city === 'تهران' &&
              row.status === 'draft',
          ),
          row ? JSON.stringify(row) : 'not found',
        );
      } finally {
        await client.end();
      }
    } else {
      record('new ad appears in My Ads', false, 'skipped: create failed');
      record('new ad persisted in PostgreSQL', false, 'skipped: create failed');
    }
  } finally {
    await browser.close();
  }

  printTable();
  if (results.some((r) => !r.pass)) process.exit(1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
