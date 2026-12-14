import {MongoClient,type Db} from 'mongodb';

const globalDb=globalThis as unknown as {rashmiMongo?:MongoClient;rashmiMongoConnecting?:Promise<MongoClient>};

export async function getClient(){
 if(!process.env.DATABASE_URL)throw new Error('DATABASE_URL is not configured.');
 if(globalDb.rashmiMongo)return globalDb.rashmiMongo;
 globalDb.rashmiMongoConnecting??=(async()=>{
  const client=new MongoClient(process.env.DATABASE_URL!,{serverSelectionTimeoutMS:10000});
  await client.connect();
  globalDb.rashmiMongo=client;
  return client;
 })();
 return globalDb.rashmiMongoConnecting;
}

export async function getDb():Promise<Db>{
 const client=await getClient();
 return client.db();
}
