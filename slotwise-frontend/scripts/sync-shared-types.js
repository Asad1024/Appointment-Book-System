/**
 * Keep frontend packages/shared-types in sync with the backend canonical package
 * when developing in the monorepo. On Vercel (frontend-only checkout) build the
 * in-tree copy with the app's TypeScript.
 */
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const frontendRoot = path.resolve(__dirname, '..');
const backendRoot = path.resolve(
  __dirname,
  '../../slotwise-backend/packages/shared-types',
);
const localRoot = path.resolve(__dirname, '../packages/shared-types');

function rmrf(target) {
  if (!fs.existsSync(target)) return;
  fs.rmSync(target, { recursive: true, force: true });
}

function copyDir(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    if (
      entry.name === 'node_modules' ||
      entry.name === 'package-lock.json' ||
      entry.name === '.turbo'
    ) {
      continue;
    }
    const fromPath = path.join(from, entry.name);
    const toPath = path.join(to, entry.name);
    if (entry.isDirectory()) copyDir(fromPath, toPath);
    else fs.copyFileSync(fromPath, toPath);
  }
}

function buildWithLocalNpm(pkgRoot) {
  execSync('npm run build', { cwd: pkgRoot, stdio: 'inherit' });
}

function buildWithAppTypescript() {
  execSync('npx tsc -p packages/shared-types/tsconfig.json', {
    cwd: frontendRoot,
    stdio: 'inherit',
  });
}

const backendPkg = path.join(backendRoot, 'package.json');
if (fs.existsSync(backendPkg)) {
  console.log(`Building canonical shared-types at ${backendRoot}`);
  buildWithLocalNpm(backendRoot);
  if (!fs.existsSync(path.join(backendRoot, 'dist', 'index.js'))) {
    console.error('Canonical shared-types dist/index.js missing after build.');
    process.exit(1);
  }
  rmrf(localRoot);
  copyDir(backendRoot, localRoot);
  console.log(`Synced @pkg/shared-types -> ${localRoot}`);
} else {
  console.log(
    'Sibling slotwise-backend shared-types not found — building in-tree package for deploy.',
  );
  if (!fs.existsSync(path.join(localRoot, 'package.json'))) {
    console.error(`Missing in-tree package at ${localRoot}`);
    process.exit(1);
  }
  buildWithAppTypescript();
  if (!fs.existsSync(path.join(localRoot, 'dist', 'index.js'))) {
    console.error('In-tree shared-types dist/index.js missing after build.');
    process.exit(1);
  }
  console.log(`Built in-tree @pkg/shared-types at ${localRoot}`);
}
