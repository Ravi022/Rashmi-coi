import {MongoClient} from 'mongodb';
import {randomUUID} from 'node:crypto';
import {existsSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {hashPassword} from './password.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const createUserPath = resolve(root, 'scripts/create-user.mjs');

const DUMMY = {
  NEW_USER_EMAIL: 'hr.dummy@rashmigroup.com',
  NEW_USER_NAME: 'Dummy HR',
  NEW_USER_ROLE: 'hr',
  NEW_USER_PASSWORD: 'DummyHrPass123!',
};

const FIXED_CREATE_USER = `import {MongoClient} from 'mongodb';
import {randomUUID} from 'node:crypto';
import {existsSync, readFileSync} from 'node:fs';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {hashPassword} from './password.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function loadEnvFile(path) {
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, 'utf8').split(/\\r?\\n/)) {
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

const email = process.env.NEW_USER_EMAIL?.trim().toLowerCase();
const name = process.env.NEW_USER_NAME?.trim();
const role = (process.env.NEW_USER_ROLE || 'employee').trim();
const password = process.env.NEW_USER_PASSWORD;

if (
  !email ||
  !/^\\S+@\\S+\\.\\S+$/.test(email) ||
  !name ||
  !password ||
  password.length < 10 ||
  !['hr', 'employee'].includes(role)
) {
  throw new Error(
    'Set NEW_USER_EMAIL, NEW_USER_NAME, NEW_USER_ROLE (hr/employee), NEW_USER_PASSWORD (10+ characters) in .env or .env.local.'
  );
}
if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is required in .env or .env.local.');
}

const client = new MongoClient(process.env.DATABASE_URL, {
  serverSelectionTimeoutMS: 10000,
});
try {
  await client.connect();
  const users = client.db().collection('users');
  const existing = await users.findOne({email});
  if (existing) {
    console.log('Account already exists: ' + email + ' (' + existing.role + ').');
  } else {
    await users.insertOne({
      _id: randomUUID(),
      email,
      name,
      passwordHash: await hashPassword(password),
      role,
      active: true,
      createdAt: new Date(),
    });
    console.log('Account created: ' + email + ' (' + role + ').');
  }
} finally {
  await client.close();
}
`;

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

function ensureDummyKeys(envPath) {
  if (!existsSync(envPath)) return;
  const original = readFileSync(envPath, 'utf8');
  const present = new Set();
  for (const line of original.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('=')) continue;
    present.add(trimmed.split('=', 1)[0].trim());
  }
  const additions = [];
  for (const [key, value] of Object.entries(DUMMY)) {
    if (!present.has(key)) {
      const needsQuotes = /[\s#"']/.test(value);
      additions.push(`${key}=${needsQuotes ? JSON.stringify(value) : value}`);
    }
  }
  if (additions.length) {
    const suffix =
      (original.endsWith('\n') || original.length === 0 ? '' : '\n') +
      '\n# Dummy HR account (added by scripts/ensure-hr-user.mjs)\n' +
      additions.join('\n') +
      '\n';
    writeFileSync(envPath, original + suffix);
    console.log('Added missing NEW_USER_* keys to ' + envPath);
  }
}

function patchPackageJson() {
  const pkgPath = resolve(root, 'package.json');
  if (!existsSync(pkgPath)) return;
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
  pkg.scripts = pkg.scripts || {};
  let changed = false;
  if (pkg.scripts['user:create'] !== 'node scripts/create-user.mjs') {
    pkg.scripts['user:create'] = 'node scripts/create-user.mjs';
    changed = true;
  }
  if (pkg.scripts['user:ensure-hr'] !== 'node scripts/ensure-hr-user.mjs') {
    pkg.scripts['user:ensure-hr'] = 'node scripts/ensure-hr-user.mjs';
    changed = true;
  }
  if (changed) {
    writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n');
    console.log('Updated package.json user:create / user:ensure-hr scripts');
  }
}

writeFileSync(createUserPath, FIXED_CREATE_USER);
console.log('Patched scripts/create-user.mjs to load .env / .env.local itself');
patchPackageJson();

const envPath = existsSync(resolve(root, '.env.local'))
  ? resolve(root, '.env.local')
  : resolve(root, '.env');

loadEnvFile(resolve(root, '.env.local'));
loadEnvFile(resolve(root, '.env'));
ensureDummyKeys(envPath);
loadEnvFile(resolve(root, '.env.local'));
loadEnvFile(resolve(root, '.env'));

for (const [key, value] of Object.entries(DUMMY)) {
  if (!process.env[key]?.trim()) process.env[key] = value;
}

const email = process.env.NEW_USER_EMAIL.trim().toLowerCase();
const name = process.env.NEW_USER_NAME.trim();
const role = process.env.NEW_USER_ROLE.trim();
const password = process.env.NEW_USER_PASSWORD;

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is required in .env or .env.local');
}
if (!email || !name || !password || password.length < 10 || !['hr', 'employee'].includes(role)) {
  throw new Error('Invalid NEW_USER_* values after applying defaults');
}

const client = new MongoClient(process.env.DATABASE_URL, {
  serverSelectionTimeoutMS: 15000,
});
try {
  await client.connect();
  const users = client.db().collection('users');
  const existing = await users.findOne({email});
  if (existing) {
    console.log('Account already exists: ' + email + ' (' + existing.role + ').');
  } else {
    await users.insertOne({
      _id: randomUUID(),
      email,
      name,
      passwordHash: await hashPassword(password),
      role,
      active: true,
      createdAt: new Date(),
    });
    console.log('Account created: ' + email + ' (' + role + ').');
  }
  console.log('');
  console.log('HR login');
  console.log('  URL:      http://localhost:3000/hr');
  console.log('  Email:    ' + email);
  console.log('  Password: ' + password);
} finally {
  await client.close();
}
