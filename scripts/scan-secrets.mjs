#!/usr/bin/env node
/**
 * High-confidence secret scan for tracked files.
 *
 * This is intentionally narrow: it looks for credential formats that are
 * almost never false positives and for real (non-placeholder) values in
 * tracked .env files. It does not replace a full history/image scanner; CI and
 * release pipelines should also run gitleaks/trufflehog and an image scanner.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';

const ROOT = new URL('..', import.meta.url);
const MAX_BYTES = 1024 * 1024;
const SKIP_EXTENSIONS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.webp',
  '.ico',
  '.pdf',
  '.zip',
  '.woff',
  '.woff2',
  '.ttf',
  '.eot',
  '.mp4',
  '.webm',
]);
const SKIP_FILES = new Set(['pnpm-lock.yaml']);

const PATTERNS = [
  { name: 'private key', regex: /-----BEGIN (?:RSA |EC |OPENSSH |PGP )?PRIVATE KEY-----/ },
  { name: 'AWS access key', regex: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/ },
  { name: 'GitHub token', regex: /\bgh[pousr]_[A-Za-z0-9]{36,}\b/ },
  { name: 'Slack token', regex: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/ },
  { name: 'Stripe live key', regex: /\bsk_live_[A-Za-z0-9]{16,}\b/ },
  { name: 'Google API key', regex: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { name: 'SendGrid key', regex: /\bSG\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\b/ },
];

const PLACEHOLDER = /^(?:|change[-_ ]?me|replace.*|set[_-]?via.*|dev[-_].*|example.*|test.*|local[-_].*|your[-_].*|x{3,}|\*{3,})$/i;
const SECRET_KEY = /(?:SECRET|TOKEN|PASSWORD|PASS|API_KEY|ACCESS_KEY|PRIVATE_KEY|MERCHANT_ID)$/i;

function trackedFiles() {
  return execFileSync('git', ['ls-files', '-z'], { cwd: ROOT, encoding: 'utf8' })
    .split('\0')
    .filter(Boolean);
}

function scanEnvFile(file) {
  const findings = [];
  const text = readFileSync(new URL(file, ROOT), 'utf8');
  text.split(/\r?\n/).forEach((line, index) => {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (!match) return;
    const [, key, raw] = match;
    if (!SECRET_KEY.test(key)) return;
    const value = raw.replace(/^['"]|['"]$/g, '');
    if (PLACEHOLDER.test(value)) return;
    findings.push({
      file,
      line: index + 1,
      name: `non-placeholder ${key}`,
    });
  });
  return findings;
}

const findings = [];
for (const file of trackedFiles()) {
  const lower = file.toLowerCase();
  const extension = lower.slice(lower.lastIndexOf('.'));
  if (SKIP_FILES.has(file) || SKIP_EXTENSIONS.has(extension)) continue;

  if (/(^|\/)\.env(?:\.|$)/.test(file)) {
    // Example files are documentation; only flag actual local env files.
    if (!file.endsWith('.example') && !file.endsWith('.local')) {
      findings.push({ file, line: 0, name: 'tracked environment file' });
    }
    if (!file.endsWith('.example')) {
      findings.push(...scanEnvFile(file));
    }
    continue;
  }

  let size = 0;
  try {
    size = statSync(new URL(file, ROOT)).size;
  } catch {
    continue;
  }
  if (size > MAX_BYTES) continue;
  const text = readFileSync(new URL(file, ROOT), 'utf8');
  const lines = text.split(/\r?\n/);
  for (let index = 0; index < lines.length; index += 1) {
    for (const pattern of PATTERNS) {
      if (pattern.regex.test(lines[index])) {
        findings.push({ file, line: index + 1, name: pattern.name });
      }
    }
  }
}

if (findings.length) {
  console.error('Potential secrets found in tracked files:');
  for (const finding of findings) {
    console.error(
      ` - ${finding.file}${finding.line ? `:${finding.line}` : ''} (${finding.name})`,
    );
  }
  process.exit(1);
}

console.log(`Secret scan passed: ${trackedFiles().length} tracked files checked.`);
