import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve(import.meta.dirname, '..');
const appRoot = resolve(root, 'frontend/nightowl');
const distRoot = resolve(appRoot, 'dist');
const preview = spawn(process.execPath, [
  resolve(appRoot, 'node_modules/vite/bin/vite.js'),
  'preview',
  '--host', '127.0.0.1',
  '--port', '4174',
], { cwd: appRoot, stdio: ['ignore', 'pipe', 'pipe'] });
let previewError = '';
let browser;
preview.stderr.on('data', (chunk) => { previewError += chunk.toString(); });

const stopPreview = () => preview.kill();
process.on('exit', stopPreview);
process.on('SIGINT', () => { stopPreview(); process.exit(130); });

try {
  const deadline = Date.now() + 15000;
  let ready = false;
  while (Date.now() < deadline) {
    try {
      const response = await fetch('http://127.0.0.1:4174/');
      if (response.ok) {
        ready = true;
        break;
      }
    } catch {}
    await new Promise((resolvePromise) => setTimeout(resolvePromise, 250));
  }
  if (!ready) throw new Error(`Preview server did not become ready. ${previewError}`);

  const { chromium } = await import(pathToFileURL(resolve(appRoot, 'node_modules/playwright/index.mjs')).href);
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.setDefaultNavigationTimeout(15000);
  const routes = ['/', '/products', '/about', '/faqs', '/contact', '/reviews'];
  const template = await readFile(resolve(distRoot, 'index.html'), 'utf8');

  for (const route of routes) {
    await page.goto(`http://127.0.0.1:4174${route}`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(750);
    const html = await page.content();
    const outputDirectory = resolve(distRoot, route === '/' ? '' : route.slice(1));
    await mkdir(outputDirectory, { recursive: true });
    await writeFile(resolve(outputDirectory, 'index.html'), html || template, 'utf8');
  }

  console.log(`Pre-rendered ${routes.length} public Nightowl routes.`);
} catch (error) {
  console.error(`Public pre-render failed: ${error.stack || error}`);
  process.exitCode = 1;
} finally {
  try {
    if (browser) await browser.close();
  } finally {
    stopPreview();
  }
}
