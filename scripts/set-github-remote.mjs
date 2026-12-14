import {spawnSync} from 'node:child_process';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const url = 'https://github.com/Ravi022/Rashmi-coi.git';

function git(...args) {
  const r = spawnSync('git', args, {cwd: root, encoding: 'utf8'});
  if (r.stdout?.trim()) console.log(r.stdout.trim());
  if (r.stderr?.trim()) console.error(r.stderr.trim());
  if (r.status !== 0) process.exit(r.status ?? 1);
  return r;
}

const remotes = spawnSync('git', ['remote'], {cwd: root, encoding: 'utf8'});
const names = (remotes.stdout || '')
  .split(/\r?\n/)
  .map((s) => s.trim())
  .filter(Boolean);

if (names.includes('origin')) {
  git('remote', 'set-url', '--push', 'origin', url);
  git('remote', 'set-url', 'origin', url);
  console.log('Updated origin pull + push URL.');
} else {
  git('remote', 'add', 'origin', url);
  console.log('Added origin remote.');
}

git('remote', '-v');
