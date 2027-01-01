import test from 'node:test';
import assert from 'node:assert/strict';
import {checkDocs,checkTasks} from './check-docs.mjs';

const tasks=Array.from({length:235},(_,i)=>i+1).filter(id=>id!==108)
  .map(id=>'- [ ] **'+String(id).padStart(3,'0')+'** · Görev').join('\n');
function scan(text) {
  const files={'TASKS.md':tasks+'\n<a id="plan-212"></a>', 'docs/örnek.md':text,
    'docs/iki sözcük.md':'## Başlık', 'src/App.tsx':''};
  return checkDocs(Object.keys(files),name=>files[name]);
}

test('accepts the reserved gap and consecutive additions',()=>{
  assert.deepEqual(checkTasks(tasks+'\n- [x] **236** · Ek'),{count:235,issues:[]});
});
test('rejects duplicates, reserved IDs, gaps and malformed IDs',()=>{
  for(const id of ['001','108','237','23','ABC','000']){
    assert.ok(checkTasks(tasks+'\n- [ ] **'+id+'**').issues.length>0,id);
  }
  assert.ok(checkTasks(tasks.split('\n').slice(0,-1).join('\n')).issues.length);
});
test('checks relative links, images, explicit anchors and encoded paths',()=>{
  const result=scan('[plan](../TASKS.md#plan-212) [app](/src/App.tsx#L1)\n'+
    '[hedef](iki%20sözcük.md#başlık) ![resim](<iki sözcük.md>)');
  assert.equal(result.links,4);
  assert.deepEqual(result.issues,[]);
});
test('detects missing files, case errors, missing sections and bad escapes',()=>{
  const result=scan('![x](gone.png) [y](../tasks.md) [z](#missing) [a](%ZZ)');
  assert.equal(result.issues.length,4);
  assert.ok(result.issues.every(issue=>issue.includes('docs/örnek.md:1')));
});
test('does not fetch external URLs or inspect examples in code',()=>{
  const result=scan('[web](https://example.org) `[demo](missing)`\n~~~md\n[x](missing)\n~~~');
  assert.equal(result.links,0);
  assert.deepEqual(result.issues,[]);
});
