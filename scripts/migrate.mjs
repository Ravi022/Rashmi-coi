import {MongoClient} from 'mongodb';
const url=process.env.MIGRATION_DATABASE_URL||process.env.DATABASE_URL;
if(!url)throw new Error('Set DATABASE_URL or MIGRATION_DATABASE_URL in .env.local.');
const client=new MongoClient(url,{serverSelectionTimeoutMS:10000});
try{
 await client.connect();
 const db=client.db();
 const migrations=db.collection('schema_migrations');
 const done=await migrations.findOne({_id:'001_initial'});
 if(!done){
  await db.collection('users').createIndexes([
   {key:{email:1},unique:true,name:'users_email_unique'},
  ]);
  await db.collection('sessions').createIndexes([
   {key:{expiresAt:1},name:'sessions_expiry_idx'},
   {key:{userId:1},name:'sessions_user_idx'},
  ]);
  await db.collection('declarations').createIndexes([
   {key:{userId:1},name:'declarations_user_idx'},
   {key:{status:1},name:'declarations_status_idx'},
   {key:{updatedAt:-1},name:'declarations_updated_idx'},
  ]);
  await db.collection('login_attempts').createIndexes([
   {key:{expiresAt:1},name:'login_attempts_expiry_idx'},
  ]);
  await migrations.insertOne({_id:'001_initial',appliedAt:new Date()});
 }
 console.log('Database schema is ready. Existing records were preserved.');
}finally{
 await client.close();
}
