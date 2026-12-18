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

  const pageErrors = [];
  const consoleErrors = [];
  const cspViolations = [];
  page.on('pageerror', (error) => {
    pageErrors.push(error.message);
  });
  page.on('console', (message) => {
    const text = message.text();
    if (message.type() === 'error') consoleErrors.push(text);
    if (/content security policy|csp/i.test(text)) cspViolations.push(text);
  });

  try {
    // --- unverified login: distinct message + resend verification action ---
    await page.goto('/login', {
      waitUntil: 'domcontentloaded',
      timeout: 120000,
    });
    await page.locator('#login-identifier').waitFor({ timeout: 60000 });
    await page.waitForLoadState('networkidle');
    await waitForReact(page);
    await page.waitForTimeout(300);

    const unverifiedLogin = await submitLogin(
      page,
      'unverified_user',
      'unverified123',
    );
    await page
      .getByText('ایمیل حساب شما هنوز تأیید نشده است', { exact: false })
      .first()
      .waitFor({ timeout: 15000 })
      .catch(() => {});
    const unverifiedVisible = await page
      .getByText('ایمیل حساب شما هنوز تأیید نشده است', { exact: false })
      .first()
      .isVisible()
      .catch(() => false);
    const resendButton = page.getByRole('button', {
      name: 'ارسال دوباره ایمیل تأیید',
    });
    const resendVisible = await resendButton.isVisible().catch(() => false);
    record(
      'unverified login shows Persian verify-email message and resend action',
      unverifiedLogin.status === 403 &&
        unverifiedLogin.body?.code === 'EMAIL_NOT_VERIFIED' &&
        unverifiedVisible &&
        resendVisible,
      `status=${unverifiedLogin.status} code=${unverifiedLogin.body?.code} message=${unverifiedVisible} resend=${resendVisible}`,
    );

    if (resendVisible) {
      const resendResponsePromise = page.waitForResponse(
        (response) =>
          response.url().includes('/api/v1/email-verification/resend') &&
          response.request().method() === 'POST',
        { timeout: 30000 },
      );
      await resendButton.click();
      const resendResponse = await resendResponsePromise;
      let resendBody = {};
      try {
        resendBody = await resendResponse.json();
      } catch {
        resendBody = {};
      }
      await page
        .getByText('اگر این حساب قابل تأیید باشد', { exact: false })
        .first()
        .waitFor({ timeout: 15000 })
        .catch(() => {});
      const resentVisible = await page
        .getByText('اگر این حساب قابل تأیید باشد', { exact: false })
        .first()
        .isVisible()
        .catch(() => false);
      record(
        'resend verification action returns generic confirmation in Persian',
        resendResponse.status() === 201 &&
          typeof resendBody?.message === 'string' &&
          resentVisible,
        `status=${resendResponse.status()} message=${resentVisible}`,
      );
    } else {
      record(
        'resend verification action returns generic confirmation in Persian',
        false,
        'resend button not visible',
      );
    }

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

    await page.goto('/profile/settings', {
      waitUntil: 'domcontentloaded',
      timeout: 120000,
    });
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

    record(
      'no uncaught page errors during UI flows',
      pageErrors.length === 0,
      pageErrors.length ? pageErrors.slice(0, 3).join(' | ') : 'clean',
    );
    record(
      'no CSP violations during UI flows',
      cspViolations.length === 0,
      cspViolations.length ? cspViolations.slice(0, 3).join(' | ') : 'clean',
    );
    if (consoleErrors.length) {
      console.log(
        `\n[console errors observed (expected 4xx responses included)]\n${consoleErrors.join('\n')}`,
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
