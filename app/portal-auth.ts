import {cookies} from 'next/headers';
import {createHash} from 'node:crypto';
import {getDb} from '../db';
import type {SessionDoc, UserDoc} from '../db/schema';

export const SESSION_COOKIE =
  process.env.NODE_ENV === 'production' ? '__Host-rashmi_session' : 'rashmi_dev_session';

export const digest = (value: string) =>
  createHash('sha256').update(value).digest('hex');

/** CSRF gate: browser Origin must match APP_URL, or the request host as fallback. */
export function sameOrigin(req: Request) {
  const origin = req.headers.get('origin');
  if (!origin) return false;

  const allowed = process.env.APP_URL?.trim();
  if (allowed) {
    try {
      if (origin === new URL(allowed).origin) return true;
    } catch {
      // ignore invalid APP_URL and fall through
    }
  }

  try {
    return origin === new URL(req.url).origin;
  } catch {
    return false;
  }
}

export async function getPortalUser() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const db = await getDb();
  const session = await db
    .collection<SessionDoc>('sessions')
    .findOne({_id: digest(token), expiresAt: {$gt: new Date()}});
  if (!session) return null;
  if (!session.userId) return null;
  const u = await db
    .collection<UserDoc>('users')
    .findOne({_id: session.userId, active: true});
  return u
    ? {userId: u._id, email: u.email, hr: u.role === 'hr', local: true}
    : null;
}
