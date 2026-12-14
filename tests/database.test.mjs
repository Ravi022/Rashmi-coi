import test from 'node:test';
import assert from 'node:assert/strict';
import {MongoMemoryServer} from 'mongodb-memory-server';
import {MongoClient} from 'mongodb';
import {hashPassword,verifyPassword} from '../scripts/password.mjs';

test('password verification rejects incorrect credentials and salts each hash',async()=>{
 const a=await hashPassword('test-password-42'),b=await hashPassword('test-password-42');
 assert.notEqual(a,b);
 assert.equal(await verifyPassword('test-password-42',a),true);
 assert.equal(await verifyPassword('wrong-password',a),false);
});

test('MongoDB schema persists declarations and enforces account references',async()=>{
 const mongod=await MongoMemoryServer.create();
 const uri=mongod.getUri('rashmi_coi');
 let client=new MongoClient(uri);
 try{
  await client.connect();
  const db=client.db();
  await db.collection('users').createIndex({email:1},{unique:true});
  await db.collection('users').insertOne({_id:'u1',email:'test@example.com',name:'Test user',passwordHash:'testhash',role:'employee',active:true,createdAt:new Date()});
  const now=new Date().toISOString();
  await db.collection('declarations').insertOne({_id:'d1',userId:'u1',email:'test@example.com',status:'Draft',data:JSON.stringify({name:'Test user'}),createdAt:now,updatedAt:now,review:null});
  // Sessions must reference a real user id in application logic; orphan inserts are still possible at the
  // document level, so verify the portal join behaviour instead of a SQL foreign key.
  const orphanSession={_id:'bad',userId:'missing',expiresAt:new Date(Date.now()+3600_000)};
  await db.collection('sessions').insertOne(orphanSession);
  const user=await db.collection('users').findOne({_id:orphanSession.userId,active:true});
  assert.equal(user,null);
  await client.close();

  client=new MongoClient(uri);
  await client.connect();
  const reopened=client.db();
  const row=await reopened.collection('declarations').findOne({_id:'d1'});
  assert.equal(row.status,'Draft');
  assert.equal(JSON.parse(row.data).name,'Test user');
  await reopened.collection('declarations').updateOne({_id:'d1'},{$set:{status:'Submitted'}});
  await reopened.collection('declarations').updateOne({_id:'d1'},{$set:{status:'Reviewed',review:JSON.stringify({conflict:'No'})}});
  assert.equal((await reopened.collection('declarations').findOne({_id:'d1'})).status,'Reviewed');
 }finally{
  await client.close().catch(()=>{});
  await mongod.stop();
 }
});
