import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const webDir = path.resolve(import.meta.dirname, '..');
const apiDir = path.join(webDir, 'app', 'api');
const backupDir = path.join(webDir, '.static-export-api-backup');
const nextDir = path.join(webDir, '.next');
const stageDir = path.join(webDir, '.static-export-stage');

// Recover from an interrupted prior run if needed
if (!fs.existsSync(apiDir) && fs.existsSync(backupDir)) {
  fs.renameSync(backupDir, apiDir);
}

let movedApiDir = false;
let buildDir = webDir;

if (fs.existsSync(apiDir)) {
  if (fs.existsSync(backupDir)) {
    fs.rmSync(backupDir, { recursive: true, force: true });
  }
  try {
    fs.renameSync(apiDir, backupDir);
    movedApiDir = true;
  } catch (err) {
    if (err && (err.code === 'EPERM' || err.code === 'EBUSY')) {
      console.log('[export-static] app/api locked by an active watcher; using clean staging dir...');
      buildDir = stageDir;
    } else {
      throw err;
    }
  }
}

if (buildDir === webDir && fs.existsSync(nextDir)) {
  try {
    fs.rmSync(nextDir, { recursive: true, force: true });
  } catch (err) {
    if (err && (err.code === 'EPERM' || err.code === 'EBUSY' || err.code === 'ENOTEMPTY')) {
      console.log('[export-static] .next locked by active dev server; restoring app/api and switching to staging dir...');
      if (movedApiDir && fs.existsSync(backupDir)) {
        fs.renameSync(backupDir, apiDir);
        movedApiDir = false;
      }
      buildDir = stageDir;
    } else {
      throw err;
    }
  }
}

function prepareStageDir() {
  if (fs.existsSync(stageDir)) {
    fs.rmSync(stageDir, { recursive: true, force: true });
  }
  fs.mkdirSync(stageDir, { recursive: true });

  const copyDirs = ['components', 'content', 'functions', 'hooks', 'lib', 'styles', 'types'];
  for (const dir of copyDirs) {
    const src = path.join(webDir, dir);
    if (fs.existsSync(src)) {
      fs.cpSync(src, path.join(stageDir, dir), { recursive: true });
    }
  }

  fs.cpSync(path.join(webDir, 'app'), path.join(stageDir, 'app'), {
    recursive: true,
    filter: (src) => path.resolve(src) !== path.resolve(apiDir),
  });

  const copyFiles = [
    'next.config.mjs',
    'tsconfig.json',
    'tailwind.config.ts',
    'postcss.config.mjs',
    'package.json',
    'next-env.d.ts',
  ];
  for (const file of copyFiles) {
    const src = path.join(webDir, file);
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, path.join(stageDir, file));
    }
  }

  for (const linkName of ['node_modules', 'public']) {
    const src = path.join(webDir, linkName);
    if (fs.existsSync(src)) {
      fs.symlinkSync(src, path.join(stageDir, linkName), 'junction');
    }
  }
}

function aliasNextRscTxtFiles(rootDir) {
  if (!fs.existsSync(rootDir)) return 0;
  let created = 0;

  function walk(dir, relSegments) {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      const nextRel = [...relSegments, entry.name];
      if (entry.isDirectory()) {
        walk(fullPath, nextRel);
      } else if (entry.isFile() && entry.name.endsWith('.txt')) {
        const nextIdx = nextRel.findIndex((seg) => seg.startsWith('__next.'));
        if (nextIdx >= 0 && nextIdx < nextRel.length - 1) {
          const routeDir = path.join(rootDir, ...nextRel.slice(0, nextIdx));
          const flatFileName = nextRel.slice(nextIdx).join('.');
          const flatDest = path.join(routeDir, flatFileName);
          if (!fs.existsSync(flatDest)) {
            fs.copyFileSync(fullPath, flatDest);
            created += 1;
          }
        }
      }
    }
  }

  walk(rootDir, []);
  return created;
}

try {
  if (buildDir === stageDir) {
    prepareStageDir();
  }

  console.log('[export-static] Running Next.js static export build (STATIC_EXPORT=1)...');
  execSync('npx next build --webpack', {
    cwd: buildDir,
    stdio: 'inherit',
    env: {
      ...process.env,
      STATIC_EXPORT: '1',
      CLOUDFLARE_PAGES: '1',
    },
  });

  const targetOut = path.join(webDir, 'out');
  if (buildDir === stageDir) {
    const stageOut = path.join(stageDir, 'out');
    if (!fs.existsSync(stageOut)) {
      const entries = fs.readdirSync(stageDir);
      throw new Error(`Missing ${stageOut}; stageDir entries: ${entries.join(', ')}`);
    }
    if (fs.existsSync(targetOut)) {
      fs.rmSync(targetOut, { recursive: true, force: true });
    }
    fs.cpSync(stageOut, targetOut, { recursive: true });
  }

  const aliased = aliasNextRscTxtFiles(targetOut);
  console.log(`[export-static] Export complete at apps/web/out (RSC aliases created: ${aliased})`);
} finally {
  if (movedApiDir && fs.existsSync(backupDir)) {
    if (fs.existsSync(apiDir)) {
      fs.rmSync(apiDir, { recursive: true, force: true });
    }
    fs.renameSync(backupDir, apiDir);
  }
  if (fs.existsSync(stageDir)) {
    fs.rmSync(stageDir, { recursive: true, force: true });
  }
}
