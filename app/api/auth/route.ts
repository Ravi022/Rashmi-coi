import {cookies} from 'next/headers';
import {randomBytes} from 'node:crypto';
import {getDb} from '../../../db';
import type {LoginAttemptDoc,SessionDoc,UserDoc} from '../../../db/schema';
import {SESSION_COOKIE,digest,getPortalUser,sameOrigin} from '../../portal-auth';
import {verifyPassword,hashPassword} from '../../../scripts/password.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const reply=(body:any,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
const cookie=(token:string,age:number)=>`${SESSION_COOKIE}=${token}; Path=/; ${process.env.NODE_ENV==='production'?'Secure; ':''}HttpOnly; SameSite=Strict; Max-Age=${age}`;
let dummyHash:Promise<string>|undefined;
export async function GET(){try{const u=await getPortalUser();return reply({authenticated:!!u,email:u?.email,hr:u?.hr,local:u?.local})}catch{return reply({error:'Database unavailable. Please contact your administrator.'},503)}}
export async function POST(req:Request){
 if(!sameOrigin(req))return reply({error:'Request origin is not permitted. Check APP_URL.'},403);
 try{
 const text=await req.text();if(text.length>2048)return reply({error:'Invalid login request.'},400);
 let b:any;try{b=JSON.parse(text)}catch{return reply({error:'Invalid login request.'},400)}
 if(typeof b.email!=='string'||typeof b.password!=='string'||b.password.length>256)return reply({error:'Enter your login ID and password.'},400);
 const email=b.email.trim().toLowerCase();const db=await getDb();
 const key=digest('login:'+email);
 const attempts=db.collection<LoginAttemptDoc>('login_attempts');
 const now=new Date();
 const existing=await attempts.findOne({_id:key});
 let count=1;
 if(existing&&existing.expiresAt>now)count=existing.count+1;
 await attempts.updateOne(
  {_id:key},
  {$set:{count,expiresAt:existing&&existing.expiresAt>now?existing.expiresAt:new Date(now.getTime()+15*60*1000)}},
  {upsert:true},
 );
 if(count>10)return reply({error:'Too many attempts. Please try again in 15 minutes.'},429);
 const u=await db.collection<UserDoc>('users').findOne({email});
 dummyHash??=hashPassword(randomBytes(32).toString('hex'));
 const valid=await verifyPassword(b.password,u?.passwordHash||await dummyHash);
 if(!valid||!u?.active)return reply({error:'Incorrect login ID or password.'},401);
 const token=randomBytes(32).toString('hex');
 await db.collection<SessionDoc>('sessions').insertOne({_id:digest(token),userId:u._id,expiresAt:new Date(Date.now()+8*60*60*1000)});
 await attempts.deleteOne({_id:key});
 await db.collection<SessionDoc>('sessions').deleteMany({expiresAt:{$lte:now}});
 await attempts.deleteMany({expiresAt:{$lte:now}});
 return Response.json({ok:true},{headers:{'Cache-Control':'no-store','Set-Cookie':cookie(token,28800)}});
 }catch{return reply({error:'Login service unavailable. Please check database setup.'},503)}
}
export async function PATCH(req:Request){
 if(!sameOrigin(req))return reply({error:'Request origin is not permitted.'},403);
 try{
 const me=await getPortalUser();
 if(!me)return reply({error:'Your session has expired. Please sign in again.'},401);
 if(!me.hr)return reply({error:'Only HR accounts can change the password here.'},403);
 const text=await req.text();if(text.length>2048)return reply({error:'Invalid request.'},400);
 let b:any;try{b=JSON.parse(text)}catch{return reply({error:'Invalid request.'},400)}
 const current=b.currentPassword,next=b.newPassword;
 if(typeof current!=='string'||typeof next!=='string'||!current)return reply({error:'Enter your current and new password.'},400);
 if(next.length<10||next.length>256)return reply({error:'New password must be 10 to 256 characters long.'},400);
 if(next===current)return reply({error:'New password must be different from the current password.'},400);
 const db=await getDb();
 const attempts=db.collection<LoginAttemptDoc>('login_attempts');
 const key=digest('pwchange:'+me.userId);const now=new Date();
 const existing=await attempts.findOne({_id:key});
 const count=existing&&existing.expiresAt>now?existing.count+1:1;
 await attempts.updateOne({_id:key},{$set:{count,expiresAt:existing&&existing.expiresAt>now?existing.expiresAt:new Date(now.getTime()+15*60*1000)}},{upsert:true});
 if(count>5)return reply({error:'Too many attempts. Please try again in 15 minutes.'},429);
 const users=db.collection<UserDoc>('users');
 const u=await users.findOne({_id:me.userId,active:true});
 if(!u||!(await verifyPassword(current,u.passwordHash)))return reply({error:'Current password is incorrect.'},400);
 await users.updateOne({_id:u._id},{$set:{passwordHash:await hashPassword(next)}});
 await attempts.deleteOne({_id:key});
 // Sign out every other session of this account; keep the current one.
 const token=(await cookies()).get(SESSION_COOKIE)?.value;
 await db.collection<SessionDoc>('sessions').deleteMany({userId:u._id,...(token?{_id:{$ne:digest(token)}}:{})});
 return reply({ok:true});
 }catch{return reply({error:'Password service unavailable. Please try again.'},503)}
}
export async function DELETE(req:Request){if(!sameOrigin(req))return reply({error:'Request origin is not permitted.'},403);const token=(await cookies()).get(SESSION_COOKIE)?.value;if(token)await (await getDb()).collection<SessionDoc>('sessions').deleteOne({_id:digest(token)});return Response.json({ok:true},{headers:{'Cache-Control':'no-store','Set-Cookie':cookie('',0)}})}
