import {spawnSync} from 'node:child_process';
import {existsSync, readFileSync} from 'node:fs';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function loadEnvFile(path) {
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

loadEnvFile(resolve(root, '.env.local'));
loadEnvFile(resolve(root, '.env'));

process.env.NEW_USER_EMAIL = 'hr@rashmigroup.com';
process.env.NEW_USER_NAME = 'Rashmi HR';
process.env.NEW_USER_ROLE = 'hr';
process.env.NEW_USER_PASSWORD = 'Rashmi@2026';

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL missing in .env / .env.local');
  process.exit(1);
}

const createUser = resolve(root, 'scripts/create-user.mjs');
const result = spawnSync(process.execPath, [createUser], {
  cwd: root,
  env: process.env,
  encoding: 'utf8',
});

const out = `${result.stdout || ''}${result.stderr || ''}`.trim();
if (out) console.log(out);

if (result.status !== 0) {
  // If account already exists, reset password for this HR email.
  if (/already exists/i.test(out)) {
    const {MongoClient} = await import('mongodb');
    const {hashPassword} = await import('./password.mjs');
    const client = new MongoClient(process.env.DATABASE_URL, {
      serverSelectionTimeoutMS: 15000,
    });
    try {
      await client.connect();
      const users = client.db().collection('users');
      const email = 'hr@rashmigroup.com';
      const passwordHash = await hashPassword('Rashmi@2026');
      const updated = await users.updateOne(
        {email},
        {
          $set: {
            name: 'Rashmi HR',
            role: 'hr',
            active: true,
            passwordHash,
          },
        }
      );
      if (updated.matchedCount === 0) {
        console.error('User not found to update.');
        process.exit(1);
      }
      console.log('Updated existing account: hr@rashmigroup.com (hr). Password reset.');
    } finally {
      await client.close();
    }
  } else {
    process.exit(result.status ?? 1);
  }
}

console.log('');
console.log('HR login');
console.log('  URL:      http://localhost:3000/hr');
console.log('  Email:    hr@rashmigroup.com');
console.log('  Password: Rashmi@2026');
