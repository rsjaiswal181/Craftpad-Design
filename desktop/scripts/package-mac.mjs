import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chmodSync,
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { flipFuses, FuseV1Options, FuseVersion } from '@electron/fuses';
import { packager } from '@electron/packager';
import { stageDesktopApp } from './stage-app.mjs';

const desktopRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = resolve(desktopRoot, '..');
const electronPkg = JSON.parse(readFileSync(resolve(repoRoot, 'node_modules/electron/package.json'), 'utf8'));
const releaseDir = resolve(desktopRoot, 'release');
const stageDir = stageDesktopApp(desktopRoot);
const targetArch = process.env.CRAFTPAD_MAC_ARCH || 'universal';
const electronVersion = process.env.CRAFTPAD_ELECTRON_VERSION || electronPkg.version;
const electronZipDir = process.env.CRAFTPAD_ELECTRON_ZIP_DIR;

let appPaths;
try {
  appPaths = await packager({
    dir: stageDir,
    name: 'craftPadDesign',
    appBundleId: 'com.craftpad.design',
    appCategoryType: 'public.app-category.graphics-design',
    platform: 'darwin',
    arch: targetArch,
    out: releaseDir,
    overwrite: true,
    asar: true,
    prune: false,
    icon: resolve(desktopRoot, 'assets/icon.icns'),
    electronVersion,
    ...(electronZipDir ? { electronZipDir } : {}),
    extendInfo: {
      CFBundleDisplayName: 'craftPadDesign',
      CFBundleName: 'craftPadDesign',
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
} finally {
  rmSync(stageDir, { recursive: true, force: true });
}

const outFolder = appPaths[0];
const appBundle = join(outFolder, 'craftPadDesign.app');
if (!existsSync(appBundle)) {
  throw new Error(`Expected app bundle missing at ${appBundle}`);
}

await flipFuses(appBundle, {
  version: FuseVersion.V1,
  [FuseV1Options.RunAsNode]: false,
  [FuseV1Options.EnableCookieEncryption]: false,
  [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
  [FuseV1Options.EnableNodeCliInspectArguments]: false,
  [FuseV1Options.OnlyLoadAppFromAsar]: true,
});

// Re-apply ad-hoc code signature after fuse modification (required by Apple Silicon macOS)
// This uses no Apple Developer ID certificate and is not notarized.
execFileSync('codesign', ['--force', '--deep', '--sign', '-', appBundle], {
  stdio: 'inherit',
});
execFileSync('codesign', ['--verify', '--deep', '--strict', appBundle], {
  stdio: 'inherit',
});

// Verify main executable permissions & ensure zero absolute symlinks in the bundle
const mainExecPath = join(appBundle, 'Contents', 'MacOS', 'craftPadDesign');
if (!existsSync(mainExecPath)) {
  throw new Error(`Expected macOS executable missing at ${mainExecPath}`);
}
chmodSync(mainExecPath, 0o755);
const execMode = statSync(mainExecPath).mode;
if ((execMode & 0o111) === 0) {
  throw new Error(`Main executable is not executable: ${mainExecPath}`);
}

function assertNoAbsoluteSymlinks(dir) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = lstatSync(full);
    if (st.isSymbolicLink()) {
      const target = readlinkSync(full);
      if (target.startsWith('/')) {
        throw new Error(`Bundle contains absolute symlink that breaks relocation: ${full} -> ${target}`);
      }
    } else if (st.isDirectory()) {
      assertNoAbsoluteSymlinks(full);
    }
  }
}
assertNoAbsoluteSymlinks(appBundle);

// Assemble macOS DMG staging folder and ZIP archive
const dmgStage = resolve(releaseDir, '.dmg-stage');
const rwDmg = resolve(releaseDir, 'craftPadDesign-rw.dmg');
const finalDmg = resolve(releaseDir, 'craftPadDesign-macOS.dmg');
const finalZip = resolve(releaseDir, 'craftPadDesign-macOS.zip');
const dmgShaPath = resolve(releaseDir, 'craftPadDesign-macOS.dmg.sha256');
const zipShaPath = resolve(releaseDir, 'craftPadDesign-macOS.zip.sha256');
const sumsPath = resolve(releaseDir, 'SHA256SUMS-macOS.txt');

rmSync(dmgStage, { recursive: true, force: true });
rmSync(rwDmg, { force: true });
rmSync(finalDmg, { force: true });
rmSync(finalZip, { force: true });
rmSync(dmgShaPath, { force: true });
rmSync(zipShaPath, { force: true });
rmSync(sumsPath, { force: true });

// Package standalone ZIP archive using Apple ditto so resource forks, permissions & symlinks stay intact
execFileSync(
  'ditto',
  ['-c', '-k', '--sequesterRsrc', '--keepParent', appBundle, finalZip],
  { stdio: 'inherit' },
);
mkdirSync(join(dmgStage, '.background'), { recursive: true });

cpSync(appBundle, join(dmgStage, 'craftPadDesign.app'), {
  recursive: true,
  verbatimSymlinks: true,
});
symlinkSync('/Applications', join(dmgStage, 'Applications'));
const bgPath = resolve(desktopRoot, 'assets/dmg-background.png');
if (existsSync(bgPath)) {
  cpSync(bgPath, join(dmgStage, '.background', 'dmg-background.png'));
}

execFileSync(
  'hdiutil',
  [
    'create',
    '-volname',
    'craftPadDesign',
    '-srcfolder',
    dmgStage,
    '-ov',
    '-format',
    'UDRW',
    rwDmg,
  ],
  { stdio: 'inherit' },
);

const mountDir = resolve(releaseDir, '.dmg-mount');
rmSync(mountDir, { recursive: true, force: true });
mkdirSync(mountDir, { recursive: true });

try {
  execFileSync('hdiutil', ['attach', rwDmg, '-mountpoint', mountDir, '-nobrowse', '-quiet'], {
    stdio: 'inherit',
  });

  // Configure Finder window view & background if WindowServer is available
  try {
    const script = [
      'tell application "Finder"',
      `  tell disk "craftPadDesign"`,
      '    open',
      '    set current view of container window to icon view',
      '    set toolbar visible of container window to false',
      '    set statusbar visible of container window to false',
      '    set the bounds of container window to {140, 140, 800, 560}',
      '    set viewOptions to the icon view options of container window',
      '    set arrangement of viewOptions to not arranged',
      '    set icon size of viewOptions to 96',
      '    set background picture of viewOptions to file ".background:dmg-background.png"',
      '    set position of item "craftPadDesign.app" of container window to {180, 210}',
      '    set position of item "Applications" of container window to {480, 210}',
      '    close',
      '    open',
      '    update without registering applications',
      '    delay 1',
      '    close',
      '  end tell',
      'end tell',
    ].join('\n');
    execFileSync('osascript', ['-e', script], { stdio: 'ignore' });
  } catch {
    // Non-fatal in headless CI environments
  }
} finally {
  try {
    execFileSync('hdiutil', ['detach', mountDir, '-quiet'], { stdio: 'ignore' });
  } catch {
    execFileSync('hdiutil', ['detach', mountDir, '-force', '-quiet'], { stdio: 'ignore' });
  }
  rmSync(mountDir, { recursive: true, force: true });
}

execFileSync(
  'hdiutil',
  ['convert', rwDmg, '-format', 'UDZO', '-imagekey', 'zlib-level=9', '-o', finalDmg],
  { stdio: 'inherit' },
);

rmSync(rwDmg, { force: true });
rmSync(dmgStage, { recursive: true, force: true });
execFileSync('hdiutil', ['verify', finalDmg], { stdio: 'inherit' });

function sha256File(filePath) {
  const hash = createHash('sha256');
  hash.update(readFileSync(filePath));
  return hash.digest('hex');
}

const dmgHash = sha256File(finalDmg);
const zipHash = sha256File(finalZip);
const dmgLine = `${dmgHash}  ${basename(finalDmg)}\n`;
const zipLine = `${zipHash}  ${basename(finalZip)}\n`;

writeFileSync(dmgShaPath, dmgLine, 'utf8');
writeFileSync(zipShaPath, zipLine, 'utf8');
writeFileSync(sumsPath, `${dmgLine}${zipLine}`, 'utf8');

console.log('Created and verified free open-source macOS artifacts (ad-hoc signed, not notarized):');
console.log(`- DMG: ${finalDmg} (${statSync(finalDmg).size} bytes, sha256:${dmgHash})`);
console.log(`- ZIP: ${finalZip} (${statSync(finalZip).size} bytes, sha256:${zipHash})`);
console.log(`- SHA256 sums: ${sumsPath}`);
