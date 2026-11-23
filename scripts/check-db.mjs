#!/usr/bin/env node
/**
 * Database-level acceptance checks for the Docker PostgreSQL used locally.
 *
 * Run after `pnpm demo:setup`. Prints PASS/FAIL and exits non-zero on failure.
 * It reads DATABASE_URL from api/.env (same file as Prisma) unless the
 * variable is already set explicitly in the shell.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// `pg` is an api workspace dependency; resolve it from api/package.json so the
// script also works from the pnpm root where dependencies are not hoisted.
const require = createRequire(path.join(root, 'api', 'package.json'));
const pg = require('pg');

function loadDatabaseUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  const envPath = path.join(root, 'api', '.env');
  const text = fs.readFileSync(envPath, 'utf8');
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(/^\s*DATABASE_URL\s*=\s*(.*)\s*$/);
    if (match) return match[1].replace(/^["']|["']$/g, '');
  }
  throw new Error('DATABASE_URL not found in api/.env');
}

const url = loadDatabaseUrl();
const results = [];
function record(name, pass, detail = '') {
  results.push({ name, pass, detail });
  console.log(`[${pass ? 'PASS' : 'FAIL'}] ${name}${detail ? ` - ${detail}` : ''}`);
}

const client = new pg.Client({ connectionString: url });

try {
  await client.connect();

  const version = await client.query('SELECT version()');
  record('connected to PostgreSQL', true, version.rows[0].version.split(',')[0]);

  const ext = await client.query(
    "SELECT extname FROM pg_extension WHERE extname = 'pg_trgm'",
  );
  record('pg_trgm extension enabled', ext.rowCount === 1);

  const migrations = await client.query(
    'SELECT migration_name FROM "_prisma_migrations" WHERE finished_at IS NOT NULL ORDER BY migration_name',
  );
  record(
    'Prisma migrations applied',
    migrations.rowCount >= 5,
    `${migrations.rowCount} applied`,
  );

  const requiredSlugs = [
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
  const universities = await client.query(
    'SELECT slug, name, "isActive" FROM "University" WHERE "isActive" = true',
  );
  const slugs = new Set(universities.rows.map((row) => row.slug));
  const missing = requiredSlugs.filter((slug) => !slugs.has(slug));
  record(
    'seeded universities (11 required, active)',
    missing.length === 0,
    missing.length ? `missing: ${missing.join(', ')}` : `${universities.rowCount} active`,
  );

  const persian = universities.rows.filter((row) => /[\u0600-\u06FF]/.test(row.name));
  record('Persian university names present', persian.length >= 11, `${persian.length} names`);

  const courses = await client.query('SELECT count(*)::int AS count FROM "Course"');
  record('courses seeded', courses.rows[0].count > 0, `${courses.rows[0].count} courses`);

  const accounts = [
    ['admin', 'admin123'],
    ['tutor_math', 'tutor123'],
    ['learner_physics', 'learner123'],
    ['unverified_user', 'unverified123'],
    ['suspended_user', 'suspended123'],
    ['moderator', 'moderator123'],
    ['support_agent', 'support123'],
    ['finance_admin', 'finance123'],
  ];
  const users = await client.query(
    'SELECT username, "passwordHash" FROM "User" WHERE username = ANY($1::text[])',
    [accounts.map(([username]) => username)],
  );
  const byUsername = new Map(users.rows.map((row) => [row.username, row]));
  const missingAccounts = accounts
    .filter(([username]) => !byUsername.has(username))
    .map(([username]) => username);
  record(
    'demo accounts seeded',
    missingAccounts.length === 0,
    missingAccounts.length ? `missing: ${missingAccounts.join(', ')}` : `${accounts.length} accounts`,
  );
  record(
    'demo accounts have password hashes',
    accounts.every(([username]) => Boolean(byUsername.get(username)?.passwordHash)),
  );

  // The seed owns ten ads with fixed IDs (...0100 through ...0109). The smoke
  // test creates additional ads, so count the seeded IDs only; otherwise a
  // successful smoke run would make this check report a false failure.
  const seedAdIds = Array.from(
    { length: 10 },
    (_, index) => `00000000-0000-4000-8000-0000000001${String(index).padStart(2, '0')}`,
  );
  const ads = await client.query(
    'SELECT status, count(*)::int AS count FROM "Ad" WHERE id = ANY($1::uuid[]) GROUP BY status ORDER BY status',
    [seedAdIds],
  );
  const adCounts = Object.fromEntries(ads.rows.map((row) => [row.status, row.count]));
  const seededAdTotal = Object.values(adCounts).reduce((sum, count) => sum + count, 0);
  record(
    '10 seeded demo ads with expected statuses',
    seededAdTotal === 10 && adCounts.published === 8 && adCounts.paused === 1 && adCounts.hidden === 1,
    JSON.stringify(adCounts),
  );

  const trgm = await client.query(
    "SELECT count(*)::int AS count FROM pg_indexes WHERE indexname IN ('Ad_courseTitle_trgm_idx','Ad_normalizedCourseTitle_trgm_idx','Ad_topics_trgm_idx','Course_title_trgm_idx','UniversityAlias_normalizedName_trgm_idx')",
  );
  record('trigram indexes present', trgm.rows[0].count === 5, `${trgm.rows[0].count}/5`);

  const triggers = await client.query(
    `SELECT count(*)::int AS count
       FROM pg_trigger
      WHERE tgname IN ('LedgerPosting_append_only','LedgerEntry_append_only','LedgerTransaction_append_only','LedgerPosting_transaction_balanced','LedgerTransaction_balanced')`,
  );
  record('ledger guard triggers present', triggers.rows[0].count === 5, `${triggers.rows[0].count}/5`);
} catch (error) {
  record('database check crashed', false, error.message);
} finally {
  await client.end().catch(() => {});
}

const failed = results.filter((result) => !result.pass);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length === 0 ? 0 : 1);
