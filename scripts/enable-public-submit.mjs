import {copyFileSync, existsSync, readFileSync, unlinkSync, writeFileSync} from 'node:fs';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const routePath = resolve(root, 'app/api/declarations/route.ts');
const schemaPath = resolve(root, 'db/schema.ts');
const pagePath = resolve(root, 'app/page.tsx');
const patchRoute = resolve(root, 'scripts/patches/declarations.route.ts');

function backup(path) {
  if (!existsSync(path)) return;
  const bak = path + '.bak-public-submit';
  if (existsSync(bak)) return;
  try {
    copyFileSync(path, bak);
  } catch (err) {
    console.warn('Backup skipped for ' + path + ': ' + err.message);
  }
}

if (!existsSync(patchRoute)) throw new Error('Missing ' + patchRoute);

backup(routePath);
writeFileSync(routePath, readFileSync(patchRoute));
console.log('Updated app/api/declarations/route.ts (public submit + HR-only list)');

if (existsSync(schemaPath)) {
  backup(schemaPath);
  let schema = readFileSync(schemaPath, 'utf8');
  const next = schema.replace(/userId\s*:\s*string\s*;/, 'userId: string | null;');
  if (next !== schema) {
    writeFileSync(schemaPath, next);
    console.log('Updated db/schema.ts (userId: string | null)');
  } else {
    console.log('db/schema.ts: left unchanged (already nullable or pattern not found)');
  }
}

if (existsSync(pagePath)) {
  backup(pagePath);
  let page = readFileSync(pagePath, 'utf8');
  let changed = false;

  if (page.includes('RequireAuth')) {
    const stripped = page
      .replace(/import\s*\{?\s*RequireAuth\s*\}?\s*from\s*['"][^'"]+['"];?\s*/g, '')
      .replace(/<RequireAuth>/g, '')
      .replace(/<\/RequireAuth>/g, '');
    if (stripped !== page) {
      page = stripped;
      changed = true;
      console.log('Removed RequireAuth gate from app/page.tsx');
    }
  }

  if (/else\s*refresh\(\);?/.test(page)) {
    page = page.replace(/else\s*refresh\(\);?/, 'else if (j.authenticated || j.local) refresh();');
    changed = true;
    console.log('Guests no longer call refresh() on load');
  }

  if (page.includes('My declarations')) {
    page = page.replace(/My declarations/g, 'Declarations');
    changed = true;
  }

  if (/setReceipt\(true\);\s*refresh\(\);/.test(page)) {
    page = page.replace(
      /setReceipt\(true\);\s*refresh\(\);/,
      'setReceipt(true); if (session?.hr) refresh(true);'
    );
    changed = true;
    console.log('Submit receipt no longer requires guest refresh()');
  }

  if (changed) writeFileSync(pagePath, page);
  else console.log('app/page.tsx: no UI patches needed (API change enables submit)');
}

for (const rel of ['middleware.ts', 'proxy.ts', 'app/require-auth.tsx']) {
  const p = resolve(root, rel);
  if (existsSync(p)) {
    backup(p);
    unlinkSync(p);
    console.log('Removed ' + rel);
  }
}

console.log('\nDone. Restart npm run dev, then:');
console.log('  Public form: http://localhost:3000');
console.log('  HR login:    http://localhost:3000/hr');
