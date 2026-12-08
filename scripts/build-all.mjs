import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const projects = [
  ['nightowl', 'frontend/nightowl'],
  ['admin', 'frontend/admin'],
  ['rider-panel', 'frontend/rider-panel'],
];

const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 12)) {
  console.error(`Node ${process.versions.node} is unsupported. Use Node 22.12+ or a current release.`);
  process.exit(1);
}

for (const [name, projectPath] of projects) {
  const projectRoot = resolve(root, projectPath);
  const vite = resolve(projectRoot, 'node_modules', 'vite', 'bin', 'vite.js');
  if (!existsSync(vite)) {
    console.error(`Missing ${name} dependencies. Install them in ${projectPath} before building.`);
    process.exit(1);
  }

  console.log(`\nBuilding ${name}...`);
  const result = spawnSync(process.execPath, [vite, 'build', '--config', resolve(projectRoot, 'vite.config.js')], {
    cwd: projectRoot,
    stdio: 'inherit',
  });
  if (result.status !== 0) process.exit(result.status ?? 1);
  if (name === 'nightowl') {
    const prerender = spawnSync(process.execPath, [resolve(root, 'scripts', 'prerender-public.mjs')], {
      cwd: root,
      stdio: 'inherit',
    });
    if (prerender.status !== 0) process.exit(prerender.status ?? 1);
  }
}

const merge = spawnSync(process.execPath, [resolve(root, 'scripts', 'merge-builds.js')], {
  cwd: root,
  stdio: 'inherit',
});
if (merge.status !== 0) process.exit(merge.status ?? 1);
