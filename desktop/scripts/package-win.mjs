import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { flipFuses, FuseV1Options, FuseVersion } from '@electron/fuses';
import { packager } from '@electron/packager';
import { stageDesktopApp } from './stage-app.mjs';

const desktopRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = resolve(desktopRoot, '..');
const electronPkg = JSON.parse(readFileSync(resolve(repoRoot, 'node_modules/electron/package.json'), 'utf8'));
const releaseDir = resolve(desktopRoot, 'release');
const stageDir = stageDesktopApp(desktopRoot);

let appPaths;
try {
  appPaths = await packager({
    dir: stageDir,
    name: 'craftPadDesign',
    appBundleId: 'com.craftpad.design',
    platform: 'win32',
    arch: 'x64',
    out: releaseDir,
    overwrite: true,
    asar: true,
    prune: false,
    icon: resolve(desktopRoot, 'assets/icon.ico'),
    electronVersion: electronPkg.version,
    win32metadata: {
      CompanyName: 'craftPadDesign',
      FileDescription: 'craftPadDesign — Design. Create. Collaborate.',
      ProductName: 'craftPadDesign',
      InternalName: 'craftPadDesign',
      OriginalFilename: 'craftPadDesign.exe',
    },
  });
} finally {
  rmSync(stageDir, { recursive: true, force: true });
}

const winAppDir = appPaths[0];
const exePath = join(winAppDir, 'craftPadDesign.exe');
if (!existsSync(exePath)) {
  throw new Error(`Expected Windows binary missing at ${exePath}`);
}

await flipFuses(exePath, {
  version: FuseVersion.V1,
  [FuseV1Options.RunAsNode]: false,
  [FuseV1Options.EnableCookieEncryption]: true,
  [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
  [FuseV1Options.EnableNodeCliInspectArguments]: false,
  [FuseV1Options.OnlyLoadAppFromAsar]: true,
});

const nsisCandidates = [
  process.env.MAKENSIS_PATH,
  ...(process.platform === 'win32'
    ? [
        'C:\\Program Files (x86)\\NSIS\\makensis.exe',
        'C:\\Program Files\\NSIS\\makensis.exe',
      ]
    : []),
  'makensis',
].filter(Boolean);

const makensis = nsisCandidates.find((cmd) => {
  if (cmd === 'makensis') return true;
  return existsSync(cmd);
});

if (!makensis) {
  throw new Error('NSIS makensis not found on this host.');
}

const outInstaller = resolve(releaseDir, 'craftPadDesign-Windows-Setup.exe');
const nsiScript = resolve(desktopRoot, 'scripts/installer.nsi');

execFileSync(
  makensis,
  [
    `-DAPP_DIR=${winAppDir}`,
    `-DICON_FILE=${resolve(desktopRoot, 'assets/icon.ico')}`,
    `-DOUT_FILE=${outInstaller}`,
    nsiScript,
  ],
  { stdio: 'inherit' },
);

console.log('Created Windows NSIS installer:', outInstaller);
