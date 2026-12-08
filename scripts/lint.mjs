import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const IGNORE_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'release',
  '.package-stage',
  'playwright-report',
  'test-results',
  'blob-report',
]);

function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    if (IGNORE_DIRS.has(entry)) continue;
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      walk(full, out);
    } else {
      out.push(full);
    }
  }
  return out;
}

const files = walk(ROOT);
const errors = [];

// 1. Check JS/MJS syntax
for (const file of files) {
  if (file.endsWith('.mjs') || (file.endsWith('.js') && !file.endsWith('.min.js'))) {
    try {
      execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
    } catch (err) {
      errors.push(`Syntax error in ${file}: ${String(err)}`);
    }
  }
}

// 2. Scan source & markdown files for secret leaks and dangerous sinks
const SECRET_PATTERNS = [
  /-----BEGIN (?:RSA|EC|OPENSSH|PGP|PRIVATE) KEY-----/,
  /\bgh[pousr]_[A-Za-z0-9_]{30,}\b/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bxox[baprs]-[0-9A-Za-z-]{10,}\b/,
];

for (const file of files) {
  if (!/\.(ts|tsx|js|mjs|yml|yaml|json|md)$/.test(file)) continue;
  if (file.endsWith('package-lock.json')) continue;
  const content = readFileSync(file, 'utf8');
  for (const pat of SECRET_PATTERNS) {
    if (pat.test(content)) {
      errors.push(`Potential secret pattern (${pat}) matched in ${file}`);
    }
  }
  if (/\.(ts|tsx)$/.test(file)) {
    if (/dangerouslySetInnerHTML/.test(content)) {
      errors.push(`Forbidden dangerouslySetInnerHTML in ${file}`);
    }
    if (/\beval\s*\(/.test(content)) {
      errors.push(`Forbidden eval() call in ${file}`);
    }
  }
}

// 3. Verify relative markdown links resolve to real files in the repo
const mdFiles = files.filter((f) => f.endsWith('.md'));
const LINK_RE = /\[[^\]]*\]\(([^)]+)\)/g;
for (const mdFile of mdFiles) {
  const content = readFileSync(mdFile, 'utf8');
  let match;
  while ((match = LINK_RE.exec(content)) !== null) {
    const rawTarget = match[1].trim();
    if (
      !rawTarget ||
      rawTarget.startsWith('http://') ||
      rawTarget.startsWith('https://') ||
      rawTarget.startsWith('mailto:') ||
      rawTarget.startsWith('#')
    ) {
      continue;
    }
    const cleanPath = rawTarget.split('#')[0].split('?')[0];
    if (!cleanPath) continue;
    const resolved = resolve(dirname(mdFile), cleanPath);
    if (!existsSync(resolved)) {
      errors.push(`Broken markdown link in ${mdFile.replace(`${ROOT}/`, '')}: ${rawTarget}`);
    }
  }
}

if (errors.length > 0) {
  for (const e of errors) console.error(`LINT ERROR: ${e}`);
  process.exit(1);
}

console.log(`Lint passed: checked ${files.length} repository files (${mdFiles.length} markdown files).`);
