import {getPortalUser, sameOrigin} from '../../portal-auth';
import {getDb} from '../../../db';
import {declarationRow, type DeclarationDoc} from '../../../db/schema';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const json = (v: unknown, s = 200) =>
  Response.json(v, {status: s, headers: {'Cache-Control': 'no-store'}});

/** HR-only listing of all declarations. */
export async function GET(req: Request) {
  const u = await getPortalUser();
  if (!u) return json({error: 'Please sign in as HR to view declarations.'}, 401);
  if (!u.hr) return json({error: 'HR reviewer access has not been assigned to your account.'}, 403);

  const review = new URL(req.url).searchParams.get('review') === '1';
  if (!review) return json({error: 'HR review access required.'}, 403);

  const db = await getDb();
  const docs = await db
    .collection<DeclarationDoc>('declarations')
    .find({})
    .sort({updatedAt: -1})
    .toArray();
  return json({rows: docs.map(declarationRow), hr: true, email: u.email});
}

/**
 * Public submit: anyone may POST a Submitted declaration (CSRF via sameOrigin).
 * Drafts remain optional for signed-in users. Reviews require HR.
 */
export async function POST(req: Request) {
  try {
  if (!sameOrigin(req)) return json({error: 'Request origin is not permitted.'}, 403);

  let b: any;
  try {
    b = await req.json();
  } catch {
    return json({error: 'Invalid request'}, 400);
  }
  if (JSON.stringify(b).length > 80000) return json({error: 'Declaration is too large.'}, 400);

  const db = await getDb();
  const col = db.collection<DeclarationDoc>('declarations');
  const u = await getPortalUser();

  if (b.action === 'review') {
    if (!u?.hr) return json({error: 'Reviewer access required.'}, 403);
    const r = await col.findOne({_id: b.id});
    if (!r || r.status === 'Draft') return json({error: 'Submitted declaration not found'}, 404);
    if (!b.review?.conflict || !b.review?.action || !b.review?.approver) {
      return json({error: 'Complete the HR review fields.'}, 400);
    }
    await col.updateOne(
      {_id: b.id},
      {
        $set: {
          review: JSON.stringify({
            ...b.review,
            reviewedBy: u.email,
            date: new Date().toISOString(),
          }),
          status: 'Reviewed',
          updatedAt: new Date().toISOString(),
        },
      }
    );
    return json({ok: true});
  }

  const d = b.data;
  if (!d || !['Draft', 'Submitted'].includes(b.status)) {
    return json({error: 'Invalid declaration'}, 400);
  }
  if (b.status === 'Draft' && !u) {
    return json(
      {error: 'Saving drafts requires sign-in. Please submit the declaration instead.'},
      401
    );
  }

  if (b.status === 'Submitted') {
    for (const k of [
      'name',
      'code',
      'designation',
      'department',
      'company',
      'location',
      'manager',
      'joining',
      'email',
      'mobile',
      'place',
      'signature',
      'date',
    ]) {
      if (!d[k]?.trim()) {
        return json({error: 'Please complete all employee and undertaking fields.'}, 400);
      }
    }
    if (!/^\S+@\S+\.\S+$/.test(d.email)) {
      return json({error: 'Enter a valid official email.'}, 400);
    }
    if (!['NIL', 'YES'].includes(d.declaration) || !d.consent) {
      return json({error: 'Choose your declaration and accept the undertaking.'}, 400);
    }
    if (
      d.declaration === 'YES' &&
      (!d.relatives?.length ||
        d.relatives.some((r: any) =>
          ['name', 'relationship', 'status', 'company', 'designation', 'code', 'link'].some(
            (k) => !r[k]?.trim()
          )
        ))
    ) {
      return json({error: "Complete each relative's details."}, 400);
    }
    if (
      !Array.isArray(d.answers) ||
      d.answers.length !== 5 ||
      d.answers.some((x: any) => !['Yes', 'No'].includes(x))
    ) {
      return json({error: 'Answer all five assessment questions.'}, 400);
    }
    if (d.declaration === 'NIL' && d.answers.includes('Yes')) {
      return json(
        {
          error:
            'You selected NIL but answered Yes to a relative question. Please update your declaration or assessment.',
        },
        400
      );
    }
    if (d.answers.includes('Yes') && !d.details?.trim()) {
      return json({error: 'Explain the potential conflict.'}, 400);
    }
  }

  const now = new Date().toISOString();
  const email = String(d.email || u?.email || '')
    .trim()
    .toLowerCase();
  if (!email) return json({error: 'Enter a valid official email.'}, 400);

  // Anonymous public submit: always insert a new Submitted row.
  if (!u) {
    const id = crypto.randomUUID();
    await col.insertOne({
      _id: id,
      userId: null,
      email,
      status: 'Submitted',
      data: JSON.stringify(d),
      createdAt: now,
      updatedAt: now,
      review: null,
    });
    return json({id, status: 'Submitted'});
  }

  const id = b.id || crypto.randomUUID();
  const old = await col.findOne({_id: id});
  if (old && (old.userId !== u.userId || old.status !== 'Draft')) {
    return json({error: 'Only your own draft can be changed.'}, 403);
  }
  const values = {
    userId: u.userId,
    email: u.email || email,
    status: b.status as DeclarationDoc['status'],
    data: JSON.stringify(d),
    updatedAt: now,
  };
  if (old) await col.updateOne({_id: id, userId: u.userId}, {$set: values});
  else await col.insertOne({_id: id, ...values, createdAt: now, review: null});
  return json({id, status: b.status});
} catch (err) {
  console.error('declarations POST failed', err);
  const message = err instanceof Error ? err.message : '';
  if (message.includes('DATABASE_URL')) {
    return json({error: 'Server misconfigured: DATABASE_URL is missing in Vercel.'}, 500);
  }
  if (message.includes('MongoDB connection failed') || /ECONN|querySrv|SSL|authentication|ENOTFOUND|timed out/i.test(message)) {
    return json({
      error:
        'Cannot reach MongoDB. Check DATABASE_URL (include /rashmi_coi), Atlas Network Access (0.0.0.0/0), and password.',
    }, 500);
  }
  return json({error: 'Unable to save declaration. Please try again.'}, 500);
}
}
