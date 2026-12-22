'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {randomBytes}=require('node:crypto');
const {open,seal}=require('./format.cjs');
const key=randomBytes(32);
const value=randomBytes(2048);
const file=seal(value,key);
test('binary round trip',()=>assert.deepEqual(open(file,key),value));
test('wrong key',()=>assert.throws(()=>open(file,randomBytes(32))));
test('truncated package',()=>assert.throws(()=>open(file.subarray(0,-1),key)));
for(const [name,index] of [['header',0],['IV',19],['payload',100],['tag',file.length-1]]) {
  test('changed '+name,()=>{
    const copy=Buffer.from(file);
    copy[index]^=1;
    assert.throws(()=>open(copy,key));
  });
}
