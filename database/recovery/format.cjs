'use strict';
const {randomBytes,createCipheriv,createDecipheriv}=require('node:crypto');
const header=Buffer.from('Tarhan360/065/v1\n','ascii');

// Layout: authenticated version, 96-bit IV, ciphertext, 128-bit GCM tag.
// Each package has a new independent random 256-bit binary key.
function seal(clear,key) {
  const iv=randomBytes(12);
  const cipher=createCipheriv('aes-256-gcm',key,iv);
  cipher.setAAD(header);
  return Buffer.concat([header,iv,cipher.update(clear),cipher.final(),cipher.getAuthTag()]);
}

function open(file,key) {
  const offset=header.length;
  if(key.length!==32 || file.length<=offset+28 || !file.subarray(0,offset).equals(header))
    throw Error('Invalid package');
  const cipher=createDecipheriv('aes-256-gcm',key,file.subarray(offset,offset+12));
  cipher.setAAD(header);
  cipher.setAuthTag(file.subarray(-16));
  // Never parse, log or write plaintext before authentication succeeds.
  return Buffer.concat([cipher.update(file.subarray(offset+12,-16)),cipher.final()]);
}
module.exports={seal,open};
