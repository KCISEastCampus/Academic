import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import worker from './worker.mjs';
const db = new DatabaseSync(':memory:');
db.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'));
const site='https://academic.kcisec.site';
const path='/student-council/api/feedback';
const data={receipt:'b'.repeat(64),message:'希望有更多答疑。',topic:'events'};
const DB={prepare(sql){return {bind(...args){return {run:()=>db.prepare(sql).run(...args)}}}}};
const env={DB,GUARD:{limit:async()=>({success:true})}};
const send=(body=data,origin=site,method='POST',binding=env,target=path)=>worker.fetch(
  new Request(site+target,{method,headers:{origin,'Content-Type':'application/json'},
    body:method==='POST'?JSON.stringify(body):undefined}),binding);
assert.equal((await send()).status,200);
assert.equal((await send()).status,200);
assert.equal((await send({...data,message:'改写已提交的建议'})).status,200);
assert.equal(db.prepare('SELECT COUNT(*) n FROM suggestions').get().n,1);
assert.equal(db.prepare('SELECT message FROM suggestions').get().message,data.message);
const status=await (await send(data,site,'GET')).json();
assert.deepEqual(status,{open:true,preview:false});
assert.equal((await send(data,site,'GET',env,path+'/list')).status,404);
assert.equal((await send(data,site,'GET',{DB})).status,503);
assert.equal((await send(data,'https://example.org')).status,403);
assert.equal((await send(data,site,'DELETE')).status,405);
assert.equal((await send(data,site,'POST',{DB,GUARD:{limit:()=>({success:false})}})).status,429);
for (const invalid of [{topic:'x'},{receipt:'e'},{message:''},{message:'abc@example.org'},{message:'a'.repeat(801)},{message:'a'.repeat(5000)}]){
  assert.equal((await send({...data,...invalid})).status,400);
}
db.close();
console.log('Suggestions API passed: D1-compatible schema, validation, duplicates, rate limit, origin, no public reads.');
