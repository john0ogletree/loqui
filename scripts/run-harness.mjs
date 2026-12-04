// Runs tests.html in headless Chromium against a local static server.
//
// The harness drives index.html inside an iframe and fetches the dictionary
// packs, so it needs http(s) rather than file:// — this script serves the repo
// it lives in and reports the page's own results.
//
// Usage: node scripts/run-harness.mjs
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.css': 'text/css; charset=utf-8'
};

function serve() {
  const server = createServer(async (request, response) => {
    const path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    const relative = normalize(path === '/' ? 'index.html' : path.replace(/^\/+/, ''));
    if (relative.startsWith('..' + sep) || relative === '..') {
      response.writeHead(403).end('forbidden');
      return;
    }
    try {
      const body = await readFile(join(ROOT, relative));
      response.writeHead(200, { 'content-type': TYPES[extname(relative)] || 'application/octet-stream' }).end(body);
    } catch {
      response.writeHead(404).end('not found');
    }
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

function fail(message) {
  console.error('FAIL ' + message);
  process.exitCode = 1;
}

const { server, port } = await serve();
const base = `http://127.0.0.1:${port}`;
const browser = await chromium.launch();
const page = await browser.newPage();
const pageErrors = [];
page.on('pageerror', (error) => pageErrors.push(error.message));

let summary = '';
let packStatus = '';

try {
  await page.goto(`${base}/tests.html`, { waitUntil: 'load' });

  // The suite writes "<n> passed, <m> failed" once every assertion has resolved.
  await page.waitForFunction(
    () => /^\d+ passed, \d+ failed$/.test(document.getElementById('summary').textContent),
    null,
    { timeout: 90000 }
  );

  const result = await page.evaluate(() => ({
    summary: document.getElementById('summary').textContent,
    failures: [...document.querySelectorAll('#results li.fail')].map((li) => li.textContent)
  }));
  summary = result.summary;
  console.log('Harness: ' + summary);
  for (const failure of result.failures) console.error('  ' + failure);
  if (!/^(\d+) passed, 0 failed$/.test(result.summary)) fail('assertions failed: ' + result.summary);

  // Deliberate second step: the full corpus is ~44 MB, so it is not part of
  // the page's default run.
  await page.click('#deep-run');
  await page.waitForFunction(
    () => {
      const text = document.getElementById('deep-status').textContent;
      return /^All \d+ packs carry entries\.$/.test(text) ||
        /^Packs with no entries:/.test(text) ||
        /^Check failed:/.test(text);
    },
    null,
    { timeout: 240000, polling: 500 }
  );
  packStatus = await page.evaluate(() => document.getElementById('deep-status').textContent);
  console.log('Packs: ' + packStatus);
  if (!/^All \d+ packs carry entries\.$/.test(packStatus)) fail('pack sweep: ' + packStatus);

  if (pageErrors.length) fail('page errors: ' + pageErrors.join(' | '));
} catch (error) {
  fail(error && error.message ? error.message : String(error));
} finally {
  await browser.close();
  server.close();
}

if (process.env.GITHUB_STEP_SUMMARY) {
  const { appendFile } = await import('node:fs/promises');
  const verdict = process.exitCode ? '❌ failed' : '✅ passed';
  await appendFile(process.env.GITHUB_STEP_SUMMARY,
    `### Loqui translation harness\n\n- ${verdict}\n- Assertions: ${summary || 'did not run'}\n- Packs: ${packStatus || 'did not run'}\n`);
}
