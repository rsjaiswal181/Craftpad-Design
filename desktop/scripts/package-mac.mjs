import { cpSync, existsSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { packager } from '@electron/packager';

const desktopRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = resolve(desktopRoot, '..');
const stageDir = resolve(desktopRoot, '.package-stage');
const releaseDir = resolve(desktopRoot, 'release');

rmSync(stageDir, { recursive: true, force: true });
mkdirSync(stageDir, { recursive: true });

cpSync(resolve(desktopRoot, 'dist'), resolve(stageDir, 'dist'), { recursive: true });
cpSync(resolve(desktopRoot, 'assets'), resolve(stageDir, 'assets'), { recursive: true });

const desktopPkg = JSON.parse(readFileSync(resolve(desktopRoot, 'package.json'), 'utf8'));
writeFileSync(
  resolve(stageDir, 'package.json'),
  JSON.stringify(
    {
      name: desktopPkg.name,
      version: desktopPkg.version,
      description: desktopPkg.description,
      author: desktopPkg.author,
      main: desktopPkg.main,
    },
    null,
    2,
  ),
);

// Collect production dependency closure from workspace node_modules
const stageModules = resolve(stageDir, 'node_modules');
mkdirSync(stageModules, { recursive: true });
const visited = new Set();

function resolvePkgDir(name, fromDir) {
  let cur = fromDir;
  while (true) {
    const candidate = join(cur, 'node_modules', name);
    if (existsSync(candidate)) return realpathSync(candidate);
    const parent = dirname(cur);
    if (parent === cur) return null;
    cur = parent;
  }
}

function copyProdDeps(pkgDir, pkgName) {
  const realDir = realpathSync(pkgDir);
  if (visited.has(pkgName)) return;
  visited.add(pkgName);

  const destDir = join(stageModules, pkgName);
  mkdirSync(dirname(destDir), { recursive: true });
  cpSync(realDir, destDir, {
    recursive: true,
    dereference: true,
    filter: (src) => !src.includes(`${join(realDir, 'node_modules')}`) && !src.endsWith('.ts'),
  });

  const manifestPath = join(realDir, 'package.json');
  if (!existsSync(manifestPath)) return;
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  for (const depName of Object.keys(manifest.dependencies ?? {})) {
    const depDir = resolvePkgDir(depName, realDir) ?? resolvePkgDir(depName, repoRoot);
    if (depDir) copyProdDeps(depDir, depName);
  }
}

for (const depName of Object.keys(desktopPkg.dependencies ?? {})) {
  const depDir = resolvePkgDir(depName, desktopRoot);
  if (depDir) copyProdDeps(depDir, depName);
}

const appPaths = await packager({
  dir: stageDir,
  name: 'craftPadDesign',
  appBundleId: 'com.craftpad.design',
  platform: 'darwin',
  arch: process.arch,
  out: releaseDir,
  overwrite: true,
  asar: true,
  electronVersion: '35.7.5',
  extendInfo: {
    CFBundleURLTypes: [{ CFBundleURLName: 'craftPadDesign', CFBundleURLSchemes: ['craftpad'] }],
    CFBundleDocumentTypes: [
      {
        CFBundleTypeName: 'craftPadDesign Document',
        CFBundleTypeExtensions: ['craftpad'],
        CFBundleTypeRole: 'Editor',
      },
    ],
  },
});

rmSync(stageDir, { recursive: true, force: true });
console.log('Packaged craftPadDesign app:', appPaths.join(', '));
