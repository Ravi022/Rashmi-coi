import {copyFileSync, existsSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const cssPath = resolve(root, 'app/globals.css');
const patchPath = resolve(root, 'scripts/patches/globals.login-logo.css');

if (!existsSync(cssPath)) throw new Error('Missing app/globals.css');
if (!existsSync(patchPath)) throw new Error('Missing scripts/patches/globals.login-logo.css');

const bak = cssPath + '.bak-login-logo';
if (!existsSync(bak)) {
  writeFileSync(bak, readFileSync(cssPath));
  console.log('Backup: app/globals.css.bak-login-logo');
}

copyFileSync(patchPath, cssPath);
console.log('Updated app/globals.css — full Rashmi logo on the login page.');
console.log('Hard-refresh http://localhost:3000/hr (Cmd+Shift+R)');
