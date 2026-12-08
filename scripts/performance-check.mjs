import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve(import.meta.dirname, '..');
const preview = spawn(process.execPath, [
  resolve(root, 'frontend/nightowl/node_modules/vite/bin/vite.js'),
  'preview',
  '--host', '127.0.0.1',
  '--port', '4173',
], { cwd: resolve(root, 'frontend/nightowl'), stdio: ['ignore', 'pipe', 'pipe'] });

const stopPreview = () => preview.kill();
process.on('exit', stopPreview);
process.on('SIGINT', () => { stopPreview(); process.exit(130); });

try {
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch('http://127.0.0.1:4173/');
      if (response.ok) break;
    } catch {}
    await new Promise((resolvePromise) => setTimeout(resolvePromise, 250));
  }

  const { chromium } = await import(pathToFileURL(resolve(root, 'frontend/nightowl/node_modules/playwright/index.mjs')).href);
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    isMobile: true,
  });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));

  for (const route of ['/', '/products', '/about']) {
    const started = Date.now();
    await page.goto(`http://127.0.0.1:4173${route}`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(750);
    const metrics = await page.evaluate(() => {
      const resources = performance.getEntriesByType('resource');
      return {
        resourceCount: resources.length,
        transferBytes: resources.reduce((total, resource) => total + (resource.transferSize || 0), 0),
        largestResource: resources.reduce((largest, resource) => Math.max(largest, resource.transferSize || 0), 0),
      };
    });
    console.log(`${route} ${Date.now() - started}ms, ${metrics.resourceCount} resources, ${metrics.transferBytes} transferred bytes, largest ${metrics.largestResource} bytes`);
  }

  await browser.close();
  if (errors.length) {
    console.error('Browser errors:', errors.join('; '));
    process.exitCode = 1;
  }
} finally {
  stopPreview();
}
