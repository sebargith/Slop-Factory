import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
const root=fs.mkdtempSync(path.resolve('work/test/sim-'))
process.env.SF_PORT='48270'
process.env.SF_DATA=root
for(const f of ['server.mjs','index.html','native.mjs','mirror.mjs','antigravity.mjs'])fs.copyFileSync('outputs/SlopFactory/'+f,path.join(root,f))
fs.writeFileSync(path.join(root,'agents.mjs'),"export const rpc=()=>{},claudeAuth=()=>({status:'connected'}),engines={Codex:true,Claude:true},info=()=>({});export async function run(j,dir,a,text,m,e,s){j.text=JSON.stringify({a,text,s});j.session=a==='Codex'?'aaaaaaaa-1111-2222-3333-444444444444':'bbbbbbbb-1111-2222-3333-444444444444';j.total=s?300:120}")
await import(new URL('./test/'+path.basename(root)+'/server.mjs',import.meta.url))
const url='http://127.0.0.1:48270',html=await (await fetch(url)).text(),key=html.match(/name="key" content="([^"]+)/)[1]
async function call(op,b={}){const r=await fetch(url+'/api',{method:'POST',headers:{origin:url,'x-sf':key},body:JSON.stringify({op,...b})});assert(r.ok);return r.json()}
const p=(await call('project',{path:root})).projects[0],ids={pid:p.id,cid:p.chats[0].id}
for(const [agent,text] of [['Codex','primera'],['Codex','segunda'],['Claude','tercera']])await call('send',{...ids,agent,text})
const msgs=(await call('state')).projects[0].chats[0].messages
assert.equal(msgs[3].tokens,180);assert.equal(JSON.parse(msgs[3].text).s,'aaaaaaaa-1111-2222-3333-444444444444')
assert.equal(msgs[4].by,'Sistema');assert.equal(JSON.parse(msgs[6].text).s,null);assert.match(msgs[6].text,/segunda/)
await call('send',{...ids,agent:'Codex',write:true,text:'cuarta'});const last=(await call('state')).projects[0].chats[0].messages.at(-1);assert.equal(JSON.parse(last.text).s,'aaaaaaaa-1111-2222-3333-444444444444');assert.match(last.text,/tercera/)
console.log('OK: continuidad, cambio de proveedor y tokens incrementales simulados');process.exit(0)
