'use strict';
// Conversion only. The 056 Windows reader supplies the unwrapped inputs via stdin.
const fs=require('node:fs');
const path=require('node:path');
const {randomBytes}=require('node:crypto');
const {seal,open}=require('./format.cjs');

async function pack() {
  const [lib,archive,keyFile]=process.argv.slice(2);
  if(!lib || !archive || !keyFile || path.dirname(path.resolve(archive))===path.dirname(path.resolve(keyFile)))
    throw Error('Separate destinations required');
  const pg=require(path.resolve(lib));
  const [oldKey,pdf]=fs.readFileSync(0,'utf8').trim().split(' ');
  const privateKey=await pg.readPrivateKey({binaryKey:Buffer.from(oldKey,'base64')});
  const records={};
  for(const name of ['data','schema','extra','acl2','cols2']) {
    const binaryMessage=Buffer.from(fs.readFileSync(name+'.pgp64','ascii'),'base64');
    const message=await pg.readMessage({binaryMessage});
    const value=(await pg.decrypt({message,decryptionKeys:privateKey})).data;
    JSON.parse(value);
    // Preserve the original JSON text, including PostgreSQL numeric precision.
    records[name]=value;
  }
  records.storage=Buffer.from(pdf,'base64').toString('utf8');
  JSON.parse(records.storage);
  const clear=Buffer.from(JSON.stringify(records));
  const key=randomBytes(32);
  const file=seal(clear,key);
  try {
    if(!open(file,key).equals(clear))throw Error('Round trip failed');
    fs.writeFileSync(keyFile,key,{flag:'wx',mode:0o600});
    fs.writeFileSync(archive,file,{flag:'wx',mode:0o600});
  } finally { key.fill(0); clear.fill(0); }
  console.log('065 encrypted package created');
}
pack().catch(()=>{console.error('065 conversion failed. Check source integrity and unused destinations.');process.exitCode=1;});
