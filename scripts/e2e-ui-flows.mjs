#!/usr/bin/env node
/**
 * Browser-level regression checks for UI error states and profile editing.
 *
 * Usage:
 *   1. Start the real app: pnpm db:up, pnpm demo:setup, pnpm dev:api, pnpm dev:web
 *   2. Run: pnpm e2e:ui  (or pnpm e2e to run both browser suites)
 *
 * Uses Playwright with a locally installed Chromium/Edge/Chrome (set
 * BROWSER_EXECUTABLE to override). Exits with a clear message if no browser
 * binary is available.
 */
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const requireFromApi = createRequire(
  new URL('../api/package.json', import.meta.url),
);
const { chromium } = requireFromApi('playwright');
const sharp = requireFromApi('sharp');

const WEB_URL = process.env.WEB_URL || 'http://localhost:3000';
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
  console.log('\n=== E2E UI flow results ===');
  const width = Math.max(...results.map((r) => r.name.length), 10);
  for (const r of results) {
    console.log(
      `${r.pass ? 'PASS' : 'FAIL'} | ${r.name.padEnd(width)} | ${r.detail}`,
    );
  }
  const passed = results.filter((r) => r.pass).length;
  console.log(`\n${passed}/${results.length} checks passed`);
}

async function gotoApp(page, path) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await page.goto(path, {
        waitUntil: 'domcontentloaded',
        timeout: 120000,
      });
    } catch (error) {
      if (attempt === 2 || !String(error).includes('ERR_ABORTED')) throw error;
      await page.waitForTimeout(300);
    }
  }
}

function attachDiagnostics(page, diagnostics) {
  const currentPath = () => {
    try {
      return new URL(page.url()).pathname;
    } catch {
      return '';
    }
  };
  page.on('pageerror', (error) => {
    diagnostics.pageErrors.push(`${currentPath()}: ${error.message}`);
  });
  page.on('console', (message) => {
    const text = message.text();
    if (message.type() === 'error' && !/favicon/i.test(text)) {
      diagnostics.consoleErrors.push(text);
    }
    if (/content security policy|csp/i.test(text)) {
      diagnostics.cspViolations.push(`${currentPath()}: ${text}`);
    }
  });
}

async function apiCall(context, path, { method = 'GET', data } = {}) {
  return context.request.fetch(path, {
    method,
    headers: { Origin: WEB_URL },
    ...(data !== undefined ? { data } : {}),
  });
}

async function readJson(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

async function waitText(page, marker, timeout = 15000) {
  return page
    .waitForFunction(
      (text) =>
        Boolean(document.body && document.body.innerText.includes(text)),
      marker,
      { timeout },
    )
    .then(() => true)
    .catch(() => false);
}

async function bodyText(page) {
  try {
    return await page.locator('body').innerText({ timeout: 10000 });
  } catch {
    return '';
  }
}

async function clickAndWaitForResponse(
  page,
  locator,
  method,
  urlPart,
  timeout = 30000,
) {
  const responsePromise = page.waitForResponse(
    (response) =>
      response.url().includes(urlPart) &&
      response.request().method() === method,
    { timeout },
  );
  await locator.click();
  return responsePromise;
}

function cardForHeading(page, title) {
  return page
    .getByRole('heading', { name: title, exact: true })
    .locator("xpath=ancestor::div[contains(@class,'rounded-card')][1]");
}

const PLACEHOLDER_MARKERS = [
  'به‌زودی',
  'در دست ساخت',
  'Coming soon',
  'این بخش به‌زودی',
];

function containsPlaceholder(text) {
  return PLACEHOLDER_MARKERS.some((marker) => text.includes(marker));
}

async function openRoleSession(
  browser,
  attach,
  identifier,
  password,
) {
  const context = await browser.newContext({
    baseURL: WEB_URL,
    locale: 'fa-IR',
  });
  const page = await context.newPage();
  attach(page);
  await gotoApp(page, '/login');
  await page.locator('#login-identifier').waitFor({ timeout: 60000 });
  await page.waitForLoadState('networkidle').catch(() => {});
  await waitForReact(page);
  await page.waitForTimeout(300);
  const login = await submitLogin(page, identifier, password);
  await page
    .waitForURL((url) => !url.pathname.startsWith('/login'), {
      timeout: 30000,
    })
    .catch(() => {});
  const leftLogin = !new URL(page.url()).pathname.startsWith('/login');
  return { context, page, login, leftLogin };
}

function formatFailures(failures) {
  if (!failures.length) return 'all checks passed';
  const shown = failures.slice(0, 4).join(' | ');
  return failures.length > 4 ? `${shown} (+${failures.length - 4} more)` : shown;
}

async function visitPath(page, path, { waitText, timeout = 15000 } = {}) {
  let status = null;
  let error = null;
  try {
    const response = await gotoApp(page, path);
    status = response ? response.status() : null;
  } catch (requestError) {
    error = String(requestError);
  }
  await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
  if (!error && waitText) {
    const markers = Array.isArray(waitText) ? waitText : [waitText];
    for (const marker of markers) {
      await page
        .waitForFunction(
          (text) =>
            Boolean(document.body && document.body.innerText.includes(text)),
          marker,
          { timeout },
        )
        .catch(() => {});
    }
  }
  await page.waitForTimeout(350);
  let text = '';
  try {
    text = await page.locator('body').innerText({ timeout: 10000 });
  } catch {
    text = '';
  }
  let pathname = '';
  let url = '';
  try {
    url = page.url();
    pathname = new URL(url).pathname;
  } catch {
    pathname = '';
  }
  return { status, error, url, pathname, text };
}

async function runPageSweep(page, items) {
  const failures = [];
  for (const item of items) {
    const result = await visitPath(page, item.path, {
      waitText: item.waitText,
    });
    if (result.status !== 200) {
      failures.push(
        `${item.path} status=${result.status}${result.error ? ` (${result.error})` : ''}`,
      );
    }
    if (item.expectedPath && result.pathname !== item.expectedPath) {
      failures.push(`${item.path} pathname=${result.pathname}`);
    }
    for (const marker of item.includes || []) {
      if (!result.text.includes(marker)) {
        failures.push(`${item.path} missing "${marker}"`);
      }
    }
    if ((item.absent || []).some((marker) => result.text.includes(marker))) {
      failures.push(`${item.path} still shows placeholder text`);
    }
  }
  return failures;
}

const SEEDED_ADS = [
  {
    id: '00000000-0000-4000-8000-000000000100',
    title: 'Calculus II Private Tutoring',
    published: true,
  },
  {
    id: '00000000-0000-4000-8000-000000000101',
    title: 'Classical Mechanics Help',
    published: true,
  },
  {
    id: '00000000-0000-4000-8000-000000000102',
    title: 'English Conversation Practice',
    published: true,
  },
  {
    id: '00000000-0000-4000-8000-000000000103',
    title: 'Introduction to Programming',
    published: true,
  },
  {
    id: '00000000-0000-4000-8000-000000000104',
    title: 'Statistics and Probability',
    published: true,
  },
  {
    id: '00000000-0000-4000-8000-000000000105',
    title: 'Organic Chemistry Review',
    published: true,
  },
  {
    id: '00000000-0000-4000-8000-000000000106',
    title: 'Linear Algebra Essentials',
    published: true,
  },
  {
    id: '00000000-0000-4000-8000-000000000107',
    title: 'Calculus II Exam Prep',
    published: true,
  },
  {
    id: '00000000-0000-4000-8000-000000000108',
    title: 'Paused Ad - Advanced Calculus',
    published: false,
    notice:
      'این آگهی در حال حاضر متوقف است و در فهرست عمومی نمایش داده نمی‌شود.',
  },
  {
    id: '00000000-0000-4000-8000-000000000109',
    title: 'Hidden Ad - Discrete Math',
    published: false,
    notice:
      'این آگهی توسط مدیریت مخفی شده و برای عموم نمایش داده نمی‌شود.',
  },
];

const SEEDED_BOOKINGS = [
  {
    id: '00000000-0000-4000-8000-000000000301',
    title: 'Calculus II Private Tutoring',
    status: 'تکمیل‌شده',
  },
  {
    id: '00000000-0000-4000-8000-000000000302',
    title: 'Classical Mechanics Help',
    status: 'در انتظار',
  },
  {
    id: '00000000-0000-4000-8000-000000000303',
    title: 'English Conversation Practice',
    status: 'تأییدشده',
  },
  {
    id: '00000000-0000-4000-8000-000000000304',
    title: 'Introduction to Programming',
    status: 'در انتظار پرداخت',
  },
  {
    id: '00000000-0000-4000-8000-000000000305',
    title: 'Statistics and Probability',
    status: 'پرداخت‌شده',
  },
  {
    id: '00000000-0000-4000-8000-000000000306',
    title: 'Organic Chemistry Review',
    status: 'پیشنهاد متقابل',
  },
  {
    id: '00000000-0000-4000-8000-000000000307',
    title: 'Linear Algebra Essentials',
    status: 'ردشده',
  },
  {
    id: '00000000-0000-4000-8000-000000000308',
    title: 'Calculus II Exam Prep',
    status: 'لغوشده',
  },
];

async function submitLogin(page, identifier, password) {
  const responsePromise = page.waitForResponse(
    (response) =>
      response.url().includes('/api/v1/users/login') &&
      response.request().method() === 'POST',
    { timeout: 30000 },
  );
  await page.locator('#login-identifier').fill(identifier);
  await page.locator('#login-password').fill(password);
  await page.locator('form button[type="submit"]').click();
  const response = await responsePromise;
  let body = {};
  try {
    body = await response.json();
  } catch {
    body = {};
  }
  return { status: response.status(), body };
}

const UNIVERSITY_ID = 'eaffe8a7-0e38-4f5b-a6b4-f76cbaa84e1f';
const TUTOR_ID = '00000000-0000-4000-8000-000000000002';
const LEARNER_ID = '00000000-0000-4000-8000-000000000003';
const AD_100_ID = '00000000-0000-4000-8000-000000000100';
const RESOURCE_201_ID = '00000000-0000-4000-8000-000000000201';
const BOOKING_305_ID = '00000000-0000-4000-8000-000000000305';
const BOOKING_310_ID = '00000000-0000-4000-8000-000000000310';
const SEEDED_MANUAL_PAYMENT_TRACKING = 'seed-tracking-406';

async function runStep(name, fn) {
  try {
    const outcome = await fn();
    if (typeof outcome === 'boolean') {
      record(name, outcome, '');
      return;
    }
    if (outcome && typeof outcome === 'object') {
      record(name, Boolean(outcome.pass), outcome.detail || '');
      return;
    }
    record(name, false, 'no result returned');
  } catch (error) {
    const message = String(error).split('\n')[0].slice(0, 280);
    record(name, false, `exception: ${message}`);
  }
}

async function createAdThroughApi(context, title) {
  const response = await apiCall(context, '/api/v1/ads', {
    method: 'POST',
    data: {
      universityId: UNIVERSITY_ID,
      courseTitle: title,
      pricePerHour: 150000,
      deliveryMode: 'online',
      description: 'Automated end-to-end check ad.',
      topics: 'E2E',
    },
  });
  return { response, body: await readJson(response) };
}

async function runTutorChecks(page, context, learnerSession) {
  await runStep('tutor dashboard pages load seeded data without placeholders', async () => {
    const items = [
      {
        path: '/dashboard/my-ads',
        waitText: 'آگهی‌های من',
        includes: [
          'Calculus II Private Tutoring',
          'Paused Ad - Advanced Calculus',
          'Hidden Ad - Discrete Math',
          'حذف آگهی',
        ],
      },
      {
        path: '/dashboard/requests-received',
        waitText: 'درخواست‌های دریافتی',
        includes: ['Classical Mechanics Help', 'پذیرش درخواست', 'رد درخواست'],
      },
      { path: '/dashboard/requests-sent', waitText: 'درخواست‌های ارسال‌شده' },
      {
        path: '/dashboard/my-classes',
        waitText: 'کلاس‌های من',
        includes: [
          'English Conversation Practice',
          'Statistics and Probability',
          'Introduction to Programming',
          'تأییدشده',
          'پرداخت‌شده',
          'تکمیل‌شده',
        ],
      },
      {
        path: '/dashboard/my-resources',
        waitText: 'منابع من',
        includes: ['جزوه دست‌نویس حسابان ۲ (متن اصل خودم)'],
      },
      { path: '/dashboard/purchases', waitText: 'خریدهای من' },
      {
        path: '/dashboard/transactions',
        waitText: 'تراکنش‌ها',
        includes: ['پرداخت‌ها', 'دفتر کل'],
      },
      { path: '/dashboard/settings', waitText: 'تنظیمات' },
      { path: '/ad/create', waitText: 'ثبت آگهی تدریس' },
      { path: '/resource/create', waitText: 'ثبت منبع آموزشی' },
      { path: '/report', waitText: 'گزارش تخلف' },
    ];
    const failures = [];
    for (const item of items) {
      const result = await visitPath(page, item.path, {
        waitText: item.waitText,
      });
      if (result.status !== 200) {
        failures.push(
          `${item.path} status=${result.status}${result.error ? ` (${result.error})` : ''}`,
        );
      }
      if (containsPlaceholder(result.text)) {
        failures.push(`${item.path} still shows placeholder text`);
      }
      for (const marker of item.includes || []) {
        if (!result.text.includes(marker)) {
          failures.push(`${item.path} missing "${marker}"`);
        }
      }
    }
    return { pass: failures.length === 0, detail: formatFailures(failures) };
  });

  await runStep('tutor my-ads publish/pause/resume/delete flow works in UI', async () => {
    const title = `E2E Lifecycle Ad ${Date.now().toString(36)}`;
    const created = await createAdThroughApi(context, title);
    if (created.response.status() >= 300 || !created.body?.id) {
      return {
        pass: false,
        detail: `create status=${created.response.status()} body=${JSON.stringify(created.body).slice(0, 140)}`,
      };
    }
    const adId = created.body.id;
    await gotoApp(page, '/dashboard/my-ads');
    const listed = await waitText(page, title, 20000);
    if (!listed) {
      return { pass: false, detail: `ad ${adId} not listed in my-ads` };
    }
    const card = cardForHeading(page, title);
    const publishResp = await clickAndWaitForResponse(
      page,
      card.getByRole('button', { name: 'انتشار آگهی', exact: true }),
      'POST',
      `/api/v1/ads/${adId}/publish`,
    );
    const publishedNotice = await waitText(page, 'آگهی منتشر شد.');
    const canPause = await card
      .getByRole('button', { name: 'توقف آگهی', exact: true })
      .waitFor({ timeout: 15000 })
      .then(() => true)
      .catch(() => false);
    if (publishResp.status() >= 300 || !publishedNotice || !canPause) {
      return {
        pass: false,
        detail: `publish status=${publishResp.status()} notice=${publishedNotice} pauseButton=${canPause}`,
      };
    }
    const pauseResp = await clickAndWaitForResponse(
      page,
      card.getByRole('button', { name: 'توقف آگهی', exact: true }),
      'POST',
      `/api/v1/ads/${adId}/pause`,
    );
    const pausedNotice = await waitText(page, 'آگهی متوقف شد.');
    const canResume = await card
      .getByRole('button', { name: 'ازسرگیری آگهی', exact: true })
      .waitFor({ timeout: 15000 })
      .then(() => true)
      .catch(() => false);
    if (pauseResp.status() >= 300 || !pausedNotice || !canResume) {
      return {
        pass: false,
        detail: `pause status=${pauseResp.status()} notice=${pausedNotice} resumeButton=${canResume}`,
      };
    }
    const resumeResp = await clickAndWaitForResponse(
      page,
      card.getByRole('button', { name: 'ازسرگیری آگهی', exact: true }),
      'POST',
      `/api/v1/ads/${adId}/resume`,
    );
    const resumedNotice = await waitText(page, 'آگهی دوباره منتشر شد.');
    const canPauseAgain = await card
      .getByRole('button', { name: 'توقف آگهی', exact: true })
      .waitFor({ timeout: 15000 })
      .then(() => true)
      .catch(() => false);
    if (resumeResp.status() >= 300 || !resumedNotice || !canPauseAgain) {
      return {
        pass: false,
        detail: `resume status=${resumeResp.status()} notice=${resumedNotice} pauseButton=${canPauseAgain}`,
      };
    }
    page.once('dialog', (dialog) => dialog.accept());
    const deleteResp = await clickAndWaitForResponse(
      page,
      card.getByRole('button', { name: 'حذف آگهی', exact: true }),
      'DELETE',
      `/api/v1/ads/${adId}`,
    );
    const deletedNotice = await waitText(page, 'آگهی حذف شد.');
    const removed = await page
      .waitForFunction(
        (value) =>
          ![...document.querySelectorAll('h3')].some(
            (el) => el.textContent.trim() === value,
          ),
        title,
        { timeout: 15000 },
      )
      .then(() => true)
      .catch(() => false);
    const afterDelete = await apiCall(context, `/api/v1/ads/${adId}`);
    return {
      pass:
        deleteResp.status() < 300 &&
        deletedNotice &&
        removed &&
        afterDelete.status() === 404,
      detail: `delete=${deleteResp.status()} getAfter=${afterDelete.status()} notice=${deletedNotice} removed=${removed}`,
    };
  });

  await runStep('fresh pending booking is accepted through tutor inbox UI', async () => {
    const title = `E2E Booking Ad ${Date.now().toString(36)}`;
    const created = await createAdThroughApi(context, title);
    if (created.response.status() >= 300 || !created.body?.id) {
      return {
        pass: false,
        detail: `create status=${created.response.status()} body=${JSON.stringify(created.body).slice(0, 140)}`,
      };
    }
    const adId = created.body.id;
    const publishResp = await apiCall(context, `/api/v1/ads/${adId}/publish`, {
      method: 'POST',
    });
    if (publishResp.status() >= 300) {
      return {
        pass: false,
        detail: `publish status=${publishResp.status()}`,
      };
    }
    const dayOffset = 30 + (Math.floor(Date.now() / 1000) % 300);
    const start = new Date(Date.now() + dayOffset * 24 * 3600 * 1000);
    start.setUTCHours(10, 0, 0, 0);
    const end = new Date(start.getTime() + 3600 * 1000);
    const bookingResp = await apiCall(learnerSession.context, '/api/v1/bookings', {
      method: 'POST',
      data: {
        adId,
        startTime: start.toISOString(),
        endTime: end.toISOString(),
      },
    });
    const booking = await readJson(bookingResp);
    if (bookingResp.status() >= 300 || !booking?.id) {
      return {
        pass: false,
        detail: `booking status=${bookingResp.status()} body=${JSON.stringify(booking).slice(0, 140)}`,
      };
    }
    const bookingId = booking.id;
    await gotoApp(page, '/dashboard/requests-received');
    const listed = await waitText(page, title, 20000);
    if (!listed) {
      return { pass: false, detail: `booking ${bookingId} not listed in inbox` };
    }
    const card = cardForHeading(page, title);
    const acceptResp = await clickAndWaitForResponse(
      page,
      card.getByRole('button', { name: 'پذیرش درخواست', exact: true }),
      'POST',
      `/api/v1/bookings/${bookingId}/confirm`,
    );
    const cardConfirmed = await page
      .waitForFunction(
        (value) => {
          const heading = [...document.querySelectorAll('h2')].find(
            (el) => el.textContent.trim() === value,
          );
          const targetCard = heading?.closest('div.rounded-card');
          return Boolean(
            targetCard && targetCard.innerText.includes('تأییدشده'),
          );
        },
        title,
        { timeout: 20000 },
      )
      .then(() => true)
      .catch(() => false);
    await gotoApp(page, `/booking/${bookingId}`);
    await page.waitForLoadState('networkidle').catch(() => {});
    const detailTitle = await waitText(page, title, 20000);
    const detailText = await bodyText(page);
    const detailConfirmed = detailText.includes('تأییدشده');
    return {
      pass:
        acceptResp.status() < 300 &&
        cardConfirmed &&
        detailTitle &&
        detailConfirmed,
      detail: `accept=${acceptResp.status()} cardConfirmed=${cardConfirmed} detailTitle=${detailTitle} detailConfirmed=${detailConfirmed}`,
    };
  });

  await runStep('report form submits through UI', async () => {
    await gotoApp(
      page,
      `/report?targetType=ad&targetId=${AD_100_ID}`,
    );
    await page.locator('#explanation').waitFor({ timeout: 30000 });
    await page.waitForLoadState('networkidle').catch(() => {});
    await page
      .locator('#explanation')
      .fill('گزارش خودکار پایان‌به‌پایان برای بررسی');
    const resp = await clickAndWaitForResponse(
      page,
      page.getByRole('button', { name: 'ارسال گزارش', exact: true }),
      'POST',
      '/api/v1/reports',
    );
    const notice = await waitText(
      page,
      'گزارش شما ثبت شد و بررسی خواهد شد.',
    );
    return {
      pass: resp.status() < 300 && notice,
      detail: `status=${resp.status()} notice=${notice}`,
    };
  });
}

async function runLearnerChecks(session) {
  const { page } = session;

  await runStep('learner dashboard pages show seeded bookings, purchases and ledger', async () => {
    const items = [
      { path: '/dashboard/my-ads', waitText: 'آگهی‌های من' },
      {
        path: '/dashboard/requests-sent',
        waitText: 'درخواست‌های ارسال‌شده',
        includes: [
          'Calculus II Private Tutoring',
          'Classical Mechanics Help',
          'English Conversation Practice',
          'Introduction to Programming',
          'Statistics and Probability',
          'Organic Chemistry Review',
          'Linear Algebra Essentials',
          'Calculus II Exam Prep',
          'در انتظار',
          'تأییدشده',
          'در انتظار پرداخت',
          'پرداخت‌شده',
          'پیشنهاد متقابل',
          'ردشده',
          'لغوشده',
          'تکمیل‌شده',
        ],
      },
      { path: '/dashboard/requests-received', waitText: 'درخواست‌های دریافتی' },
      {
        path: '/dashboard/my-classes',
        waitText: 'کلاس‌های من',
        includes: [
          'English Conversation Practice',
          'Introduction to Programming',
          'Statistics and Probability',
          'Calculus II Private Tutoring',
          'تأییدشده',
          'در انتظار پرداخت',
          'پرداخت‌شده',
          'تکمیل‌شده',
        ],
      },
      { path: '/dashboard/my-resources', waitText: 'منابع من' },
      {
        path: '/dashboard/purchases',
        waitText: 'خریدهای من',
        includes: [
          'جزوه دست‌نویس حسابان ۲ (متن اصل خودم)',
          'دانلود',
        ],
      },
      {
        path: '/dashboard/transactions',
        waitText: 'تراکنش‌ها',
        includes: [
          'پرداخت‌ها',
          'دفتر کل',
          'Statistics and Probability',
          'جزوه دست‌نویس حسابان ۲ (متن اصل خودم)',
        ],
      },
      { path: '/dashboard/settings', waitText: 'تنظیمات' },
      { path: '/profile/settings', waitText: 'تنظیمات نمایه' },
      {
        path: '/resource',
        waitText: 'بازار منابع آموزشی',
        includes: [
          'جزوه دست‌نویس حسابان ۲ (متن اصل خودم)',
          'نمودارهای مکانیک کلاسیک (ساخته خودم)',
        ],
      },
      {
        path: `/resource/${RESOURCE_201_ID}`,
        waitText: 'جزوه دست‌نویس حسابان ۲ (متن اصل خودم)',
        includes: ['خرید'],
      },
      { path: `/profile/${TUTOR_ID}`, waitText: 'Ali Rezaei' },
      {
        path: `/booking/${BOOKING_305_ID}`,
        waitText: 'Statistics and Probability',
        includes: ['پرداخت‌شده'],
      },
    ];
    const failures = [];
    for (const item of items) {
      const result = await visitPath(page, item.path, {
        waitText: item.waitText,
      });
      if (result.status !== 200) {
        failures.push(
          `${item.path} status=${result.status}${result.error ? ` (${result.error})` : ''}`,
        );
      }
      if (containsPlaceholder(result.text)) {
        failures.push(`${item.path} still shows placeholder text`);
      }
      for (const marker of item.includes || []) {
        if (!result.text.includes(marker)) {
          failures.push(`${item.path} missing "${marker}"`);
        }
      }
    }
    return { pass: failures.length === 0, detail: formatFailures(failures) };
  });

  await runStep('learner ad detail request CTA opens booking form', async () => {
    const detail = await visitPath(page, `/ad/${AD_100_ID}`, {
      waitText: 'Calculus II Private Tutoring',
    });
    if (detail.status !== 200) {
      return { pass: false, detail: `ad status=${detail.status}` };
    }
    const link = page
      .getByRole('link', { name: 'درخواست کلاس', exact: true })
      .first();
    if (!(await link.count())) {
      return { pass: false, detail: 'request link missing on ad detail' };
    }
    await link.click();
    await page
      .waitForURL(
        (url) =>
          url.pathname === '/booking' && url.searchParams.get('id') === AD_100_ID,
        { timeout: 15000 },
      )
      .catch(() => {});
    await page.waitForLoadState('networkidle').catch(() => {});
    const titleShown = await waitText(
      page,
      'Calculus II Private Tutoring',
      15000,
    );
    const text = await bodyText(page);
    const url = new URL(page.url());
    return {
      pass:
        url.pathname === '/booking' &&
        url.searchParams.get('id') === AD_100_ID &&
        titleShown &&
        text.includes('تاریخ شروع (شمسی)'),
      detail: `url=${url.pathname}${url.search} title=${titleShown} form=${text.includes('تاریخ شروع (شمسی)')}`,
    };
  });
}

async function runManualCardChecks(browser, attach, tutorContext, learnerSession) {
  const learnerPage = learnerSession.page;
  const learnerContext = learnerSession.context;

  await runStep(
    'manual card flow: card details, learner submit, finance reject, retry and confirm with ledger',
    async () => {
      const title = `E2E Manual Card Ad ${Date.now().toString(36)}`;
      const created = await createAdThroughApi(tutorContext, title);
      if (created.response.status() >= 300 || !created.body?.id) {
        return {
          pass: false,
          detail: `create status=${created.response.status()} body=${JSON.stringify(created.body).slice(0, 140)}`,
        };
      }
      const adId = created.body.id;
      const published = await apiCall(tutorContext, `/api/v1/ads/${adId}/publish`, {
        method: 'POST',
      });
      if (published.status() >= 300) {
        return { pass: false, detail: `publish status=${published.status()}` };
      }

      const dayOffset =
        400 + (Math.floor(Date.now() / 1000) % 50000);
      const start = new Date(Date.now() + dayOffset * 24 * 3600 * 1000);
      start.setUTCHours(10, 0, 0, 0);
      const end = new Date(start.getTime() + 3600 * 1000);
      const bookingResp = await apiCall(learnerContext, '/api/v1/bookings', {
        method: 'POST',
        data: {
          adId,
          startTime: start.toISOString(),
          endTime: end.toISOString(),
        },
      });
      const booking = await readJson(bookingResp);
      if (bookingResp.status() >= 300 || !booking?.id) {
        return {
          pass: false,
          detail: `booking status=${bookingResp.status()} body=${JSON.stringify(booking).slice(0, 140)}`,
        };
      }
      const bookingId = booking.id;
      const accepted = await apiCall(
        tutorContext,
        `/api/v1/bookings/${bookingId}/confirm`,
        { method: 'POST' },
      );
      if (accepted.status() >= 300) {
        return {
          pass: false,
          detail: `accept status=${accepted.status()}`,
        };
      }

      await gotoApp(learnerPage, `/booking/${bookingId}`);
      const detailsShown = await waitText(
        learnerPage,
        'پرداخت کارت به کارت',
        20000,
      );
      await learnerPage.waitForLoadState('networkidle').catch(() => {});
      const initialText = await bodyText(learnerPage);
      const cardShown = initialText.includes('6037 0000 0000 0000');
      const holderShown = initialText.includes('[نام صاحب کارت]');
      const paidButton = learnerPage.getByRole('button', {
        name: 'پرداخت کردم',
        exact: true,
      });
      const paidButtonShown = await paidButton.isVisible().catch(() => false);
      if (
        !detailsShown ||
        !cardShown ||
        !holderShown ||
        !paidButtonShown
      ) {
        return {
          pass: false,
          detail: `details=${detailsShown} card=${cardShown} holder=${holderShown} paidButton=${paidButtonShown}`,
        };
      }

      const tracking1 = `E2E-${Date.now().toString(36)}-1`;
      await learnerPage.locator('#manual-card-tracking').fill(tracking1);
      const submit1Promise = learnerPage.waitForResponse(
        (response) =>
          response.url().includes('/api/v1/payments/manual-card') &&
          response.request().method() === 'POST',
        { timeout: 30000 },
      );
      await paidButton.click();
      const submit1 = await submit1Promise;
      const submit1Body = await readJson(submit1);
      const submit1StatusShown = await waitText(
        learnerPage,
        'در انتظار تأیید پرداخت',
        15000,
      );
      const submit1Text = await bodyText(learnerPage);
      const awaiting1 =
        submit1StatusShown &&
        submit1Text.includes('در انتظار تأیید کارشناس مالی');
      const submit1FormHidden = !submit1Text.includes('پرداخت کردم');
      if (
        submit1.status() >= 300 ||
        !submit1Body?.id ||
        !awaiting1 ||
        !submit1FormHidden
      ) {
        return {
          pass: false,
          detail: `submit1=${submit1.status()} awaiting=${awaiting1} statusLabel=${submit1StatusShown} formHidden=${submit1FormHidden}`,
        };
      }

      const finance = await openRoleSession(
        browser,
        attach,
        'finance_admin',
        'finance123',
      );
      try {
        const financePage = finance.page;
        const financeLoggedIn =
          finance.login.status < 300 && finance.leftLogin;
        await gotoApp(financePage, '/admin/finance');
        await waitText(financePage, 'مالی و تسویه', 20000);
        await financePage.waitForLoadState('networkidle').catch(() => {});
        await financePage.waitForTimeout(500);
        const manualTab = financePage
          .locator('button[aria-pressed]')
          .filter({ hasText: 'کارت به کارت' })
          .first();
        const tabResp = await clickAndWaitForResponse(
          financePage,
          manualTab,
          'GET',
          '/api/v1/admin/finance/manual-card',
        );
        const expectedRow1 = `tr[data-payment-tracking="${tracking1}"]`;
        await financePage
          .waitForFunction(
            (selector) => Boolean(document.querySelector(selector)),
            expectedRow1,
            { timeout: 15000 },
          )
          .catch(() => {});
        const seededRowText = await financePage
          .locator(
            `tr[data-payment-tracking="${SEEDED_MANUAL_PAYMENT_TRACKING}"]`,
          )
          .innerText()
          .catch(() => '');
        const seededRowShown = seededRowText.includes('در انتظار');
        const row1 = financePage.locator(expectedRow1);
        const row1Visible = await row1.isVisible().catch(() => false);
        if (
          !financeLoggedIn ||
          tabResp.status() !== 200 ||
          !seededRowShown ||
          !row1Visible
        ) {
          return {
            pass: false,
            detail: `financeLogin=${financeLoggedIn} tab=${tabResp.status()} seededRow=${seededRowShown} freshRow=${row1Visible}`,
          };
        }

        financePage.once('dialog', (dialog) => dialog.accept());
        const rejectRespPromise = financePage.waitForResponse(
          (response) =>
            response.url().includes('/api/v1/admin/finance/manual-card/') &&
            response.url().endsWith('/reject') &&
            response.request().method() === 'POST',
          { timeout: 30000 },
        );
        const rejectReloadPromise = financePage.waitForResponse(
          (response) =>
            response.url().endsWith('/api/v1/admin/finance/manual-card') &&
            response.request().method() === 'GET',
          { timeout: 30000 },
        );
        await row1.getByRole('button', { name: 'رد پرداخت', exact: true }).click();
        const rejectResp = await rejectRespPromise;
        await rejectReloadPromise;
        const rejectedNotice = await waitText(
          financePage,
          'پرداخت کارت به کارت رد شد.',
          15000,
        );
        const row1Cancelled = await financePage
          .waitForFunction(
            (selector) => {
              const row = document.querySelector(selector);
              return Boolean(row && row.innerText.includes('لغوشده'));
            },
            expectedRow1,
            { timeout: 15000 },
          )
          .then(() => true)
          .catch(() => false);
        if (rejectResp.status() >= 300 || !rejectedNotice || !row1Cancelled) {
          return {
            pass: false,
            detail: `reject=${rejectResp.status()} notice=${rejectedNotice} rowCancelled=${row1Cancelled}`,
          };
        }

        await gotoApp(learnerPage, `/booking/${bookingId}`);
        const retryReady = await waitText(learnerPage, 'پرداخت کارت به کارت', 20000);
        const cancelledNotice = await waitText(
          learnerPage,
          'پرداخت قبلی رد شد',
          15000,
        );
        const tracking2 = `E2E-${Date.now().toString(36)}-2`;
        const trackingInput = learnerPage.locator('#manual-card-tracking');
        await trackingInput.waitFor({ timeout: 15000 });
        await trackingInput.fill(tracking2);
        const submit2Promise = learnerPage.waitForResponse(
          (response) =>
            response.url().includes('/api/v1/payments/manual-card') &&
            response.request().method() === 'POST',
          { timeout: 30000 },
        );
        await learnerPage
          .getByRole('button', { name: 'پرداخت کردم', exact: true })
          .click();
        const submit2 = await submit2Promise;
        const submit2Body = await readJson(submit2);
        const submit2StatusShown = await waitText(
          learnerPage,
          'در انتظار تأیید پرداخت',
          15000,
        );
        const submit2Text = await bodyText(learnerPage);
        const awaiting2 =
          submit2StatusShown &&
          submit2Text.includes('در انتظار تأیید کارشناس مالی') &&
          !submit2Text.includes('پرداخت کردم');
        if (
          !retryReady ||
          !cancelledNotice ||
          submit2.status() >= 300 ||
          !submit2Body?.id ||
          !awaiting2
        ) {
          return {
            pass: false,
            detail: `retryReady=${retryReady} cancelledNotice=${cancelledNotice} submit2=${submit2.status()} awaiting=${awaiting2} statusLabel=${submit2StatusShown}`,
          };
        }

        const summaryTab = financePage
          .locator('button[aria-pressed]')
          .filter({ hasText: 'موجودی و خلاصه' })
          .first();
        await clickAndWaitForResponse(
          financePage,
          summaryTab,
          'GET',
          '/api/v1/admin/finance/summary',
        );
        const manualTabAgain = financePage
          .locator('button[aria-pressed]')
          .filter({ hasText: 'کارت به کارت' })
          .first();
        const retryTabResp = await clickAndWaitForResponse(
          financePage,
          manualTabAgain,
          'GET',
          '/api/v1/admin/finance/manual-card',
        );
        const expectedRow2 = `tr[data-payment-tracking="${tracking2}"]`;
        await financePage
          .waitForFunction(
            (selector) => Boolean(document.querySelector(selector)),
            expectedRow2,
            { timeout: 15000 },
          )
          .catch(() => {});
        const row2 = financePage.locator(expectedRow2);
        const row2Visible = await row2.isVisible().catch(() => false);
        if (retryTabResp.status() !== 200 || !row2Visible) {
          return {
            pass: false,
            detail: `retryTab=${retryTabResp.status()} retryRow=${row2Visible}`,
          };
        }

        financePage.once('dialog', (dialog) => dialog.accept());
        const confirmRespPromise = financePage.waitForResponse(
          (response) =>
            response.url().includes('/api/v1/admin/finance/manual-card/') &&
            response.url().endsWith('/confirm') &&
            response.request().method() === 'POST',
          { timeout: 30000 },
        );
        const confirmReloadPromise = financePage.waitForResponse(
          (response) =>
            response.url().endsWith('/api/v1/admin/finance/manual-card') &&
            response.request().method() === 'GET',
          { timeout: 30000 },
        );
        await row2
          .getByRole('button', { name: 'تأیید پرداخت', exact: true })
          .click();
        const confirmResp = await confirmRespPromise;
        await confirmReloadPromise;
        const confirmedNotice = await waitText(
          financePage,
          'پرداخت کارت به کارت تأیید شد.',
          15000,
        );
        const row2Held = await financePage
          .waitForFunction(
            (selector) => {
              const row = document.querySelector(selector);
              return Boolean(
                row && row.innerText.includes('در انتظار آزادسازی'),
              );
            },
            expectedRow2,
            { timeout: 15000 },
          )
          .then(() => true)
          .catch(() => false);
        if (confirmResp.status() >= 300 || !confirmedNotice || !row2Held) {
          return {
            pass: false,
            detail: `confirm=${confirmResp.status()} notice=${confirmedNotice} rowHeld=${row2Held}`,
          };
        }

        const paymentResp = await apiCall(
          learnerContext,
          `/api/v1/payments/booking/${bookingId}`,
        );
        const paymentBody = await readJson(paymentResp);
        const bookingAfter = await apiCall(
          learnerContext,
          `/api/v1/bookings/${bookingId}`,
        );
        const bookingAfterBody = await readJson(bookingAfter);
        const ledgerResp = await apiCall(
          finance.context,
          '/api/v1/admin/finance/ledger?limit=100',
        );
        const ledgerBody = await readJson(ledgerResp);
        const confirmTx = Array.isArray(ledgerBody?.data)
          ? ledgerBody.data.find(
              (tx) => tx.idempotencyKey === `payment-confirm:${paymentBody?.id}`,
            )
          : null;
        const entries = Array.isArray(confirmTx?.entries)
          ? confirmTx.entries
          : [];
        const clearingDebit = entries
          .filter((entry) => entry.account?.code === 'provider_clearing')
          .reduce((sum, entry) => sum + entry.debit, 0);
        const commissionCredit = entries
          .filter((entry) => entry.account?.code === 'platform_commission')
          .reduce((sum, entry) => sum + entry.credit, 0);
        const tutorCredit = entries
          .filter(
            (entry) => entry.account?.code === `tutor_pending:${TUTOR_ID}`,
          )
          .reduce((sum, entry) => sum + entry.credit, 0);
        const expectedAmount = paymentBody?.amount ?? 0;
        const expectedCommission = paymentBody?.commission ?? 0;
        const expectedTutorShare = paymentBody?.tutorShare ?? 0;
        const ledgerOk =
          Boolean(confirmTx) &&
          entries.length === 3 &&
          clearingDebit === expectedAmount &&
          commissionCredit === expectedCommission &&
          tutorCredit === expectedTutorShare &&
          expectedAmount === expectedCommission + expectedTutorShare &&
          expectedCommission === Math.round(expectedAmount * 0.12);

        await gotoApp(learnerPage, `/booking/${bookingId}`);
        const paidShown = await waitText(learnerPage, 'پرداخت‌شده', 20000);
        const finalText = await bodyText(learnerPage);
        const formHidden = !finalText.includes('پرداخت کردم');
        const backendOk =
          paymentResp.status() === 200 &&
          paymentBody?.status === 'held' &&
          paymentBody?.provider === 'manual_card' &&
          paymentBody?.trackingCode === tracking2 &&
          bookingAfter.status() === 200 &&
          bookingAfterBody?.status === 'paid';
        return {
          pass:
            backendOk &&
            ledgerOk &&
            paidShown &&
            formHidden &&
            submit1Body.id === submit2Body.id,
          detail: `backend=${backendOk} ledger=${ledgerOk} paidUI=${paidShown} formHidden=${formHidden} amount=${expectedAmount} commission=${expectedCommission} tutor=${expectedTutorShare} clearing=${clearingDebit} commissionLedger=${commissionCredit} tutorLedger=${tutorCredit}`,
        };
      } finally {
        await finance.context.close().catch(() => {});
      }
    },
  );
}

async function runAdminChecks(browser, attach, diagnostics) {
  const session = await openRoleSession(
    browser,
    attach,
    'admin',
    'admin123',
  );
  const { page, context } = session;
  await runStep('admin login via UI', async () => ({
    pass: session.login.status < 300 && session.leftLogin,
    detail: `status=${session.login.status} url=${page.url()}`,
  }));

  await runStep('all admin pages render with real data', async () => {
    const items = [
      {
        path: '/admin',
        waitText: 'نمای کلی',
        includes: [
          'کاربران و پشتیبانی',
          'صف‌های بازبینی',
          'مالی و تسویه',
          'رویدادهای حسابرسی',
          'دانشگاه‌ها',
        ],
      },
      {
        path: '/admin/users',
        waitText: 'کاربران',
        includes: ['جست‌وجوی نام کاربری، نام یا ایمیل'],
      },
      {
        path: '/admin/queues',
        waitText: 'صف‌های بازبینی',
        includes: ['آگهی‌ها', 'منابع', 'نظرات', 'گزارش‌ها'],
      },
      {
        path: '/admin/settings',
        waitText: 'تنظیمات نسخه‌دار',
        includes: ['مقادیر مؤثر'],
      },
      {
        path: '/admin/finance',
        waitText: 'مالی و تسویه',
        includes: ['موجودی و خلاصه', 'تراکنش‌ها', 'دفتر کل'],
      },
      {
        path: '/admin/audit',
        waitText: 'رویدادهای حسابرسی',
        includes: ['فیلتر دقیق action'],
      },
      {
        path: '/admin/universities',
        waitText: 'مدیریت دانشگاه‌ها',
        includes: ['دانشگاه تهران'],
      },
      {
        path: '/admin/resources',
        waitText: 'مدیریت منابع',
        includes: ['جزوه دست‌نویس حسابان ۲ (متن اصل خودم)'],
      },
      {
        path: '/admin/outbox',
        waitText: 'ایمیل تراکنشی و صندوق ارسال',
        includes: ['در انتظار/تلاش مجدد'],
      },
      {
        path: '/admin/analytics',
        waitText: 'قیف رویدادهای محصول',
      },
      {
        path: '/admin/ops',
        waitText: 'مشاهدات عملیاتی',
      },
    ];
    const failures = [];
    for (const item of items) {
      const result = await visitPath(page, item.path, {
        waitText: item.waitText,
      });
      if (result.status !== 200) {
        failures.push(
          `${item.path} status=${result.status}${result.error ? ` (${result.error})` : ''}`,
        );
      }
      if (result.pathname !== item.path) {
        failures.push(`${item.path} pathname=${result.pathname}`);
      }
      if (containsPlaceholder(result.text)) {
        failures.push(`${item.path} still shows placeholder text`);
      }
      for (const marker of item.includes || []) {
        if (!result.text.includes(marker)) {
          failures.push(`${item.path} missing "${marker}"`);
        }
      }
    }
    return { pass: failures.length === 0, detail: formatFailures(failures) };
  });

  await runStep('admin finance tabs load without errors', async () => {
    await visitPath(page, '/admin/finance', {
      waitText: 'موجودی حساب‌های دفتر کل',
    });
    const tabs = [
      ['موجودی و خلاصه', '/api/v1/admin/finance/summary'],
      ['تراکنش‌ها', '/api/v1/admin/finance/transactions'],
      ['دفتر کل', '/api/v1/admin/finance/ledger'],
      ['مغایرت‌گیری', '/api/v1/admin/finance/reconciliation'],
      ['اختلاف‌ها', '/api/v1/admin/finance/disputes'],
      ['بازپرداخت‌ها', '/api/v1/admin/finance/refunds'],
      ['تسویه‌ها', '/api/v1/admin/finance/payouts'],
      ['کارت به کارت', '/api/v1/admin/finance/manual-card'],
    ];
    const failures = [];
    for (const [label, endpoint] of tabs) {
      const button = page
        .locator('button[aria-pressed]')
        .filter({ hasText: label })
        .first();
      let status = 200;
      const alreadyActive = (await button.getAttribute('aria-pressed')) === 'true';
      if (!alreadyActive) {
        const resp = await clickAndWaitForResponse(page, button, 'GET', endpoint);
        status = resp.status();
        await page
          .waitForLoadState('networkidle', { timeout: 15000 })
          .catch(() => {});
        await page.waitForTimeout(250);
      }
      const pressed = await button.getAttribute('aria-pressed');
      const alerts = (
        await page.locator('[role="alert"]').allInnerTexts().catch(() => [])
      )
        .map((text) => text.trim())
        .filter(Boolean);
      if (status !== 200 || pressed !== 'true' || alerts.length) {
        failures.push(
          `${label}: status=${status} pressed=${pressed} alerts=${alerts.join(' ').slice(0, 60)}`,
        );
      }
      if (label === 'موجودی و خلاصه') {
        const text = await bodyText(page);
        if (!text.includes('موجودی حساب‌های دفتر کل')) {
          failures.push(`${label}: summary content missing`);
        }
      }
    }
    return { pass: failures.length === 0, detail: formatFailures(failures) };
  });

  await runStep('admin moderation queues show seeded data', async () => {
    await visitPath(page, '/admin/queues', {
      waitText: 'صف‌های بازبینی',
    });
    await waitText(page, 'Hidden Ad - Discrete Math', 20000);
    const tabs = [
      ['آگهی‌ها', '/api/v1/admin/queues/ads', 'Hidden Ad - Discrete Math'],
      [
        'منابع',
        '/api/v1/admin/queues/resources',
        'جزوه پیش‌نویس ریاضی عمومی ۱',
      ],
      [
        'نظرات',
        '/api/v1/admin/queues/reviews',
        'نمونه نظر مخفی‌شده برای صف بازبینی مدیریت.',
      ],
      ['گزارش‌ها', '/api/v1/admin/reports', AD_100_ID],
    ];
    const failures = [];
    for (const [label, endpoint, expected] of tabs) {
      const button = page
        .locator('button[aria-pressed]')
        .filter({ hasText: label })
        .first();
      let status = 200;
      const alreadyActive = (await button.getAttribute('aria-pressed')) === 'true';
      if (!alreadyActive) {
        const resp = await clickAndWaitForResponse(page, button, 'GET', endpoint);
        status = resp.status();
        await page
          .waitForLoadState('networkidle', { timeout: 15000 })
          .catch(() => {});
        await page.waitForTimeout(300);
      }
      const pressed = await button.getAttribute('aria-pressed');
      const text = await bodyText(page);
      const hasExpected = expected ? text.includes(expected) : true;
      if (status !== 200 || pressed !== 'true' || !hasExpected) {
        failures.push(
          `${label}: status=${status} pressed=${pressed} hasExpected=${expected ? text.includes(expected) : 'n/a'}`,
        );
      }
    }
    return { pass: failures.length === 0, detail: formatFailures(failures) };
  });

  await runStep('admin user search finds seeded accounts', async () => {
    await gotoApp(page, '/admin/users');
    const input = page.getByPlaceholder('مثلاً tutor_math');
    await input.waitFor({ timeout: 30000 });
    await page.waitForLoadState('networkidle').catch(() => {});
    await input.fill('tutor_math');
    const resp = await clickAndWaitForResponse(
      page,
      page.getByRole('button', { name: 'جست‌وجو', exact: true }),
      'GET',
      '/api/v1/admin/users/search',
    );
    const found = await waitText(page, 'tutor_math');
    const text = await bodyText(page);
    return {
      pass: resp.status() === 200 && found && text.includes('Ali Rezaei'),
      detail: `status=${resp.status()} username=${text.includes('tutor_math')} name=${text.includes('Ali Rezaei')}`,
    };
  });

  await context.close();
}

async function runGuestChecks(browser, attach) {
  const context = await browser.newContext({
    baseURL: WEB_URL,
    locale: 'fa-IR',
  });
  const page = await context.newPage();
  attach(page);

  await runStep('guest public pages render without placeholders', async () => {
    const items = [
      {
        path: '/',
        waitText: 'یادگیری با همراهی مدرس',
        includes: [
          'جست‌وجوی مدرس',
          'ثبت آگهی تدریس',
          'بازار منابع آموزشی',
        ],
      },
      {
        path: '/search',
        waitText: 'جست‌وجوی مدرس',
        includes: ['نام درس', 'حداقل قیمت (تومان)', 'مرتب‌سازی'],
      },
      {
        path: '/resource',
        waitText: 'بازار منابع آموزشی',
        includes: [
          'جزوه دست‌نویس حسابان ۲ (متن اصل خودم)',
          'نمودارهای مکانیک کلاسیک (ساخته خودم)',
        ],
      },
      {
        path: `/resource/${RESOURCE_201_ID}`,
        waitText: 'جزوه دست‌نویس حسابان ۲ (متن اصل خودم)',
        includes: ['خرید'],
      },
      {
        path: '/policies',
        waitText: 'سیاست‌ها و راهنما',
      },
      { path: '/login', waitText: 'خوش آمدید' },
      { path: '/register', waitText: 'ساخت حساب' },
      {
        path: '/forgot-password',
        waitText: 'بازنشانی گذرواژه با ایمیل در این نسخه غیرفعال است',
        includes: [
          'تماس با پشتیبانی',
          'نشانی ایمیل پشتیبانی:',
          'yasal0140@gmail.com',
        ],
      },
      { path: `/profile/${TUTOR_ID}`, waitText: 'Ali Rezaei' },
      {
        path: `/booking?id=${AD_100_ID}`,
        waitText: 'Calculus II Private Tutoring',
        includes: ['درخواست کلاس', 'تاریخ شروع (شمسی)'],
      },
      {
        path: `/report?targetType=ad&targetId=${AD_100_ID}`,
        waitText: 'گزارش تخلف',
        includes: ['ارسال گزارش'],
      },
    ];
    const failures = [];
    for (const item of items) {
      const result = await visitPath(page, item.path, {
        waitText: item.waitText,
      });
      if (result.status !== 200) {
        failures.push(
          `${item.path} status=${result.status}${result.error ? ` (${result.error})` : ''}`,
        );
      }
      if (containsPlaceholder(result.text)) {
        failures.push(`${item.path} still shows placeholder text`);
      }
      for (const marker of item.includes || []) {
        if (!result.text.includes(marker)) {
          failures.push(`${item.path} missing "${marker}"`);
        }
      }
    }
    return { pass: failures.length === 0, detail: formatFailures(failures) };
  });

  await runStep('guest can open every seeded ad detail (published, paused, hidden)', async () => {
    const failures = [];
    for (const ad of SEEDED_ADS) {
      const result = await visitPath(page, `/ad/${ad.id}`, {
        waitText: ad.title,
      });
      if (result.status !== 200) {
        failures.push(`ad ${ad.id} status=${result.status}`);
        continue;
      }
      const markers = [
        ad.title,
        'Ali Rezaei',
        'نظرهای ثبت‌شده',
        'قیمت هر ساعت',
      ];
      for (const marker of markers) {
        if (!result.text.includes(marker)) {
          failures.push(`ad ${ad.id} missing "${marker}"`);
        }
      }
      if (containsPlaceholder(result.text)) {
        failures.push(`ad ${ad.id} placeholder text`);
      }
      if (ad.id === AD_100_ID && !result.text.includes('5/5')) {
        failures.push('ad 100 seeded review not shown');
      }
      const requestLink = page.locator(
        `a[href="/booking?id=${encodeURIComponent(ad.id)}"]`,
      );
      if (ad.published) {
        if (!(await requestLink.count())) {
          failures.push(`ad ${ad.id} missing request-class link`);
        }
      } else {
        if (await requestLink.count()) {
          failures.push(`ad ${ad.id} shows request link while not published`);
        }
        if (!result.text.includes(ad.notice)) {
          failures.push(`ad ${ad.id} missing status notice`);
        }
        const disabled = await page
          .getByRole('button', { name: 'درخواست کلاس', exact: true })
          .isDisabled()
          .catch(() => false);
        if (!disabled) {
          failures.push(`ad ${ad.id} request button is not disabled`);
        }
      }
    }
    return { pass: failures.length === 0, detail: formatFailures(failures) };
  });

  await runStep('missing ad detail shows friendly not-found message', async () => {
    const result = await visitPath(
      page,
      '/ad/00000000-0000-4000-8000-000000000999',
      { waitText: 'این آگهی پیدا نشد.' },
    );
    return {
      pass:
        result.status === 200 &&
        result.text.includes('این آگهی پیدا نشد.'),
      detail: `status=${result.status} notFound=${result.text.includes('این آگهی پیدا نشد.')}`,
    };
  });

  await runStep('guest home featured ad link opens ad detail', async () => {
    const home = await visitPath(page, '/', {
      waitText: 'یادگیری با همراهی مدرس',
    });
    if (home.status !== 200) {
      return { pass: false, detail: `home status=${home.status}` };
    }
    const adLink = page
      .locator('main a[href^="/ad/"]:not([href="/ad/create"])')
      .first();
    if (!(await adLink.count())) {
      return { pass: false, detail: 'no featured ad link on home' };
    }
    await adLink.click();
    await page
      .waitForURL(/\/ad\/[0-9a-f-]{36}$/, { timeout: 15000 })
      .catch(() => {});
    await page.waitForLoadState('networkidle').catch(() => {});
    const titleShown = await waitText(page, 'درخواست کلاس', 15000);
    const text = await bodyText(page);
    const pathname = new URL(page.url()).pathname;
    return {
      pass:
        /^\/ad\/[0-9a-f-]{36}$/.test(pathname) &&
        titleShown &&
        text.includes('نظرهای ثبت‌شده'),
      detail: `url=${pathname} requestButton=${titleShown} reviews=${text.includes('نظرهای ثبت‌شده')}`,
    };
  });

  await runStep('guest search from header finds seeded ad and opens it', async () => {
    await gotoApp(page, '/');
    await page.locator('header a[href="/search"]').first().click();
    await page.waitForURL('**/search', { timeout: 15000 }).catch(() => {});
    await page.waitForLoadState('networkidle').catch(() => {});
    const input = page.locator('#search-course');
    await input.waitFor({ timeout: 30000 });
    await waitForReact(page);
    await input.fill('Calculus');
    const resp = await clickAndWaitForResponse(
      page,
      page.locator('form button[type="submit"]').first(),
      'GET',
      '/api/v1/ads?',
    );
    const found = await waitText(page, 'Calculus II Private Tutoring', 20000);
    const resultLink = page
      .locator(`a[href="/ad/${AD_100_ID}"]`)
      .first();
    const linkVisible = await resultLink.isVisible().catch(() => false);
    if (resp.status() !== 200 || !found || !linkVisible) {
      return {
        pass: false,
        detail: `search=${resp.status()} found=${found} link=${linkVisible}`,
      };
    }
    await resultLink.click();
    await page
      .waitForURL(`**/ad/${AD_100_ID}`, { timeout: 15000 })
      .catch(() => {});
    await page.waitForLoadState('networkidle').catch(() => {});
    const detailShown = await waitText(
      page,
      'Calculus II Private Tutoring',
      15000,
    );
    return {
      pass:
        new URL(page.url()).pathname === `/ad/${AD_100_ID}` && detailShown,
      detail: `url=${new URL(page.url()).pathname} detail=${detailShown}`,
    };
  });

  await runStep('guest footer policies link navigates to policies page', async () => {
    await gotoApp(page, '/');
    await page.waitForLoadState('networkidle').catch(() => {});
    const policyLink = page.locator('footer a[href="/policies"]').first();
    if (!(await policyLink.count())) {
      return { pass: false, detail: 'footer policies link missing' };
    }
    await policyLink.click();
    await page.waitForURL('**/policies', { timeout: 15000 }).catch(() => {});
    await page.waitForLoadState('networkidle').catch(() => {});
    const loaded = await waitText(page, 'سیاست‌ها و راهنما', 15000);
    return {
      pass: new URL(page.url()).pathname === '/policies' && loaded,
      detail: `url=${new URL(page.url()).pathname} loaded=${loaded}`,
    };
  });

  await runStep('guest footer support link uses configured mailto and address', async () => {
    const failures = [];
    for (const path of ['/', '/search', '/policies']) {
      await gotoApp(page, path);
      await page.waitForLoadState('networkidle').catch(() => {});
      const supportLink = page
        .locator('footer a[href="mailto:yasal0140@gmail.com"]')
        .first();
      if (!(await supportLink.count())) {
        failures.push(`${path} missing footer mailto support link`);
        continue;
      }
      const text = (await supportLink.innerText()).replace(/\s+/g, ' ').trim();
      if (!text.includes('پشتیبانی')) {
        failures.push(`${path} support link label missing`);
      }
      if (!text.includes('yasal0140@gmail.com')) {
        failures.push(`${path} support email address not visible (${text})`);
      }
      const href = await supportLink.getAttribute('href');
      if (href !== 'mailto:yasal0140@gmail.com') {
        failures.push(`${path} unexpected support href=${href}`);
      }
    }

    await gotoApp(page, '/forgot-password');
    await page.waitForLoadState('networkidle').catch(() => {});
    const forgotMailto = page
      .locator('a[href="mailto:yasal0140@gmail.com"]')
      .first();
    if (!(await forgotMailto.count())) {
      failures.push('/forgot-password missing mailto support link');
    } else {
      const forgotText = await bodyText(page);
      if (!forgotText.includes('yasal0140@gmail.com')) {
        failures.push('/forgot-password does not display support address');
      }
    }
    return { pass: failures.length === 0, detail: formatFailures(failures) };
  });

  await runStep('legal disclaimer text is absent from public pages', async () => {
    const disclaimers = [
      'این توضیحات برای پروژه درسی است و مشاوره حقوقی نیست',
      'مشاوره حقوقی',
      'پروژه درسی',
      'تراکنش واقعی نیستند',
      'شبیه‌سازی',
      'نمونه‌ای برای پروژه',
    ];
    const failures = [];
    for (const path of [
      '/',
      '/policies',
      '/resource/00000000-0000-4000-8000-000000000201',
    ]) {
      await gotoApp(page, path);
      await page.waitForLoadState('networkidle').catch(() => {});
      const text = await bodyText(page);
      const footerText = await page
        .locator('footer')
        .innerText()
        .catch(() => '');
      for (const phrase of disclaimers) {
        if (text.includes(phrase)) {
          failures.push(`${path} still contains "${phrase}"`);
        }
        if (footerText.includes(phrase)) {
          failures.push(`${path} footer still contains "${phrase}"`);
        }
      }
    }
    return { pass: failures.length === 0, detail: formatFailures(failures) };
  });

  await context.close();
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
  const browser = await chromium.launch({ executablePath, headless: true });
  const context = await browser.newContext({
    baseURL: WEB_URL,
    locale: 'fa-IR',
  });
  const page = await context.newPage();

  const diagnostics = {
    pageErrors: [],
    consoleErrors: [],
    cspViolations: [],
  };
  const attach = (targetPage) => attachDiagnostics(targetPage, diagnostics);
  attach(page);

  try {
    // --- login page: verification off, forgot-password hidden when no mail --
    await page.goto('/login', {
      waitUntil: 'domcontentloaded',
      timeout: 120000,
    });
    await page.locator('#login-identifier').waitFor({ timeout: 60000 });
    await page.waitForLoadState('networkidle');
    await waitForReact(page);
    await page.waitForTimeout(300);

    const forgotLinkVisible = await page
      .getByRole('link', { name: 'گذرواژه را فراموش کرده‌اید؟' })
      .isVisible()
      .catch(() => false);
    record(
      'login: forgot-password link hidden when email delivery is not configured',
      !forgotLinkVisible,
      `visible=${forgotLinkVisible}`,
    );

    // unverified_user is treated like any other demo account by default.
    const unverifiedLogin = await submitLogin(
      page,
      'unverified_user',
      'unverified123',
    );
    await page
      .waitForURL((url) => !url.pathname.startsWith('/login'), {
        timeout: 30000,
      })
      .catch(() => {});
    const unverifiedLeftLogin = !new URL(page.url()).pathname.startsWith(
      '/login',
    );
    const resendButtonShown = await page
      .getByRole('button', { name: 'ارسال دوباره ایمیل تأیید' })
      .isVisible()
      .catch(() => false);
    record(
      'unverified_user logs in normally (verification off by default)',
      unverifiedLogin.status < 300 &&
        unverifiedLeftLogin &&
        !resendButtonShown,
      `status=${unverifiedLogin.status} url=${page.url()} resend=${resendButtonShown}`,
    );

    const seededManualDetail = await visitPath(page, `/booking/${BOOKING_310_ID}`, {
      waitText: 'در انتظار تأیید کارشناس مالی',
    });
    const seededManualClasses = await visitPath(page, '/dashboard/my-classes', {
      waitText: 'کلاس‌های من',
    });
    record(
      'seeded manual-card booking 310 awaits finance confirmation',
      seededManualDetail.status === 200 &&
        seededManualDetail.text.includes('در انتظار تأیید کارشناس مالی') &&
        !seededManualDetail.text.includes('پرداخت کردم') &&
        seededManualClasses.status === 200 &&
        seededManualClasses.text.includes('Calculus II Private Tutoring') &&
        seededManualClasses.text.includes('در انتظار تأیید پرداخت'),
      `detail=${seededManualDetail.status} classes=${seededManualClasses.status} awaitingClass=${seededManualClasses.text.includes('در انتظار تأیید پرداخت')}`,
    );

    await context.clearCookies();
    await page.waitForTimeout(300);
    await gotoApp(page, '/login');
    await page.locator('#login-identifier').waitFor({ timeout: 60000 });
    await page.waitForLoadState('networkidle');
    await waitForReact(page);

    // --- suspended login: clear suspended message, no resend action --------
    const suspendedLogin = await submitLogin(
      page,
      'suspended_user',
      'suspended123',
    );
    await page
      .getByText('این حساب غیرفعال شده است', { exact: false })
      .first()
      .waitFor({ timeout: 15000 })
      .catch(() => {});
    const suspendedVisible = await page
      .getByText('این حساب غیرفعال شده است', { exact: false })
      .first()
      .isVisible()
      .catch(() => false);
    const resendAfterSuspended = await page
      .getByRole('button', { name: 'ارسال دوباره ایمیل تأیید' })
      .isVisible()
      .catch(() => false);
    record(
      'suspended login shows clear Persian message without resend action',
      suspendedLogin.status === 403 &&
        suspendedLogin.body?.code === 'ACCOUNT_SUSPENDED' &&
        suspendedVisible &&
        !resendAfterSuspended,
      `status=${suspendedLogin.status} code=${suspendedLogin.body?.code} message=${suspendedVisible} resend=${resendAfterSuspended}`,
    );

    // --- tutor login + profile editing / avatar error handling -------------
    const tutorLogin = await submitLogin(page, 'tutor_math', 'tutor123');
    await page
      .waitForURL((url) => !url.pathname.startsWith('/login'), {
        timeout: 30000,
      })
      .catch(() => {});
    record(
      'tutor_math login via UI',
      tutorLogin.status < 300 &&
        !new URL(page.url()).pathname.startsWith('/login'),
      page.url(),
    );

    await page.waitForTimeout(300);
    await gotoApp(page, '/profile/settings');
    await page.locator('#name').waitFor({ timeout: 60000 });
    await page.waitForLoadState('networkidle');
    await waitForReact(page);
    await page
      .waitForFunction(
        () => {
          const el = document.querySelector('#name');
          return el && el.value && el.value.trim().length > 0;
        },
        null,
        { timeout: 30000 },
      )
      .catch(() => {});
    const originalUsername = await page.locator('#username').inputValue();
    const originalMajor = await page.locator('#major').inputValue();

    // A field-level API validation error is shown next to the field in Persian.
    await page.locator('#username').fill('x');
    const invalidSavePromise = page.waitForResponse(
      (response) =>
        response.url().includes('/api/v1/profile/me') &&
        response.request().method() === 'PUT',
      { timeout: 30000 },
    );
    await page.locator('form button[type="submit"]').click();
    const invalidSave = await invalidSavePromise;
    await page
      .locator('#username-error')
      .waitFor({ timeout: 15000 })
      .catch(() => {});
    const fieldErrorText =
      (await page
        .locator('#username-error')
        .textContent()
        .catch(() => ''))?.trim() || '';
    record(
      'profile edit validation error appears per-field in Persian',
      invalidSave.status() === 400 &&
        fieldErrorText.includes('نام کاربری') &&
        fieldErrorText.includes('کوتاه‌تر از حد مجاز'),
      `status=${invalidSave.status()} error=${fieldErrorText}`,
    );

    // Clearing the optional major saves successfully.
    await page.locator('#username').fill(originalUsername);
    await page.locator('#major').fill('');
    const blankMajorSavePromise = page.waitForResponse(
      (response) =>
        response.url().includes('/api/v1/profile/me') &&
        response.request().method() === 'PUT',
      { timeout: 30000 },
    );
    await page.locator('form button[type="submit"]').click();
    const blankMajorSave = await blankMajorSavePromise;
    let blankMajorBody = {};
    try {
      blankMajorBody = await blankMajorSave.json();
    } catch {
      blankMajorBody = {};
    }
    await page
      .getByText('نمایه ذخیره شد', { exact: false })
      .first()
      .waitFor({ timeout: 15000 })
      .catch(() => {});
    const savedVisible = await page
      .getByText('نمایه ذخیره شد', { exact: false })
      .first()
      .isVisible()
      .catch(() => false);
    record(
      'profile edit accepts blank optional major in UI',
      blankMajorSave.status() === 200 &&
        blankMajorBody?.major === '' &&
        savedVisible,
      `status=${blankMajorSave.status()} major=${JSON.stringify(blankMajorBody?.major)} saved=${savedVisible}`,
    );

    if (originalMajor) {
      await page.locator('#major').fill(originalMajor);
      const restorePromise = page.waitForResponse(
        (response) =>
          response.url().includes('/api/v1/profile/me') &&
          response.request().method() === 'PUT',
        { timeout: 30000 },
      );
      await page.locator('form button[type="submit"]').click();
      const restoreResponse = await restorePromise;
      record(
        'profile edit restored original major for clean demo state',
        restoreResponse.status() === 200,
        `status=${restoreResponse.status()}`,
      );
    }

    // A tiny image surfaces the Persian avatar validation error from the API.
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
    const avatarResponsePromise = page.waitForResponse(
      (response) =>
        response.url().includes('/api/v1/avatar/upload') &&
        response.request().method() === 'POST',
      { timeout: 30000 },
    );
    await page.locator('#avatarInput').setInputFiles({
      name: 'tiny.png',
      mimeType: 'image/png',
      buffer: tinyPng,
    });
    const avatarResponse = await avatarResponsePromise;
    await page
      .getByText('ابعاد تصویر باید', { exact: false })
      .first()
      .waitFor({ timeout: 15000 })
      .catch(() => {});
    const avatarErrorVisible = await page
      .getByText('ابعاد تصویر باید', { exact: false })
      .first()
      .isVisible()
      .catch(() => false);
    record(
      'avatar upload validation error shown in Persian in UI',
      avatarResponse.status() === 400 && avatarErrorVisible,
      `status=${avatarResponse.status()} visible=${avatarErrorVisible}`,
    );

    const learnerSession = await openRoleSession(
      browser,
      attach,
      'learner_physics',
      'learner123',
    );
    record(
      'learner_physics login via UI',
      learnerSession.login.status < 300 && learnerSession.leftLogin,
      `status=${learnerSession.login.status} url=${learnerSession.page.url()}`,
    );

    await runTutorChecks(page, context, learnerSession);
    await runManualCardChecks(browser, attach, context, learnerSession);

    // Return to profile settings before logging out through the UI.
    await gotoApp(page, '/profile/settings');
    await page.locator('#name').waitFor({ timeout: 60000 });
    await page.waitForLoadState('networkidle').catch(() => {});
    await waitForReact(page);

    // Logout through the profile settings UI.
    const logoutResponsePromise = page.waitForResponse(
      (response) =>
        response.url().includes('/api/v1/users/logout') &&
        response.request().method() === 'POST',
      { timeout: 30000 },
    );
    await page.getByRole('button', { name: 'خروج', exact: true }).click();
    const logoutResponse = await logoutResponsePromise;
    await page
      .waitForURL((url) => url.pathname.startsWith('/login'), {
        timeout: 30000,
      })
      .catch(() => {});
    record(
      'logout via UI returns to login',
      logoutResponse.status() < 300 &&
        new URL(page.url()).pathname.startsWith('/login'),
      `status=${logoutResponse.status()} url=${page.url()}`,
    );

    await runLearnerChecks(learnerSession);
    await learnerSession.context.close();
    await runAdminChecks(browser, attach, diagnostics);
    await runGuestChecks(browser, attach);

    record(
      'no uncaught page errors during UI flows',
      diagnostics.pageErrors.length === 0,
      diagnostics.pageErrors.length
        ? diagnostics.pageErrors.slice(0, 3).join(' | ')
        : 'clean',
    );
    record(
      'no CSP violations during UI flows',
      diagnostics.cspViolations.length === 0,
      diagnostics.cspViolations.length
        ? diagnostics.cspViolations.slice(0, 3).join(' | ')
        : 'clean',
    );
    if (diagnostics.consoleErrors.length) {
      console.log(
        `\n[console errors observed (expected 4xx responses included)]\n${diagnostics.consoleErrors.join('\n')}`,
      );
    }
  } catch (error) {
    record('UI flow completed without exception', false, String(error));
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
