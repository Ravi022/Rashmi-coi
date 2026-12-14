import {scrypt,randomBytes,timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';
const derive=promisify(scrypt);
export async function hashPassword(password){const salt=randomBytes(24).toString('hex');const hash=await derive(password,salt,64,{N:32768,r:8,p:1,maxmem:64*1024*1024});return `scrypt:${salt}:${hash.toString('hex')}`}
export async function verifyPassword(password,encoded){const [kind,salt,hash]=encoded.split(':');if(kind!=='scrypt'||!salt||!hash||hash.length!==128)return false;const derived=await derive(password,salt,64,{N:32768,r:8,p:1,maxmem:64*1024*1024});return timingSafeEqual(derived,Buffer.from(hash,'hex'))}
