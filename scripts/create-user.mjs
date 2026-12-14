import {MongoClient} from 'mongodb';
import {randomUUID} from 'node:crypto';
import {existsSync, readFileSync} from 'node:fs';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {hashPassword} from './password.mjs';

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

const email = process.env.NEW_USER_EMAIL?.trim().toLowerCase();
const name = process.env.NEW_USER_NAME?.trim();
const role = (process.env.NEW_USER_ROLE || 'employee').trim();
const password = process.env.NEW_USER_PASSWORD;

if (
  !email ||
  !/^\S+@\S+\.\S+$/.test(email) ||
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
