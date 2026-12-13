import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {DatabaseSync} from 'node:sqlite'
import {rpc,engines} from './agents.mjs'
const home=process.env.USERPROFILE
export function normalize(s){
 try{
 if(!s)return ''
 if(/^file:/i.test(s))s=fileURLToPath(s)
 s=s.replace(/^\\\\\?\\/,'')
 if(!/^[a-z]:[\\/]/i.test(s)||s.length<4)return ''
 return fs.realpathSync.native(s)
 }catch{return ''}
}
export const same=(a,b)=>!!a&&!!b&&a.toLowerCase()===b.toLowerCase()
const uuid=/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i
const brief=(s,id)=>String(s||'').replace(/\s+/g,' ').trim().slice(0,85)||'Sesión '+id.slice(0,8)
async function codex(){
 if(!engines.Codex)throw Error('Codex no detectado')
 const c=rpc(path.dirname(fileURLToPath(import.meta.url)));let timeout
 async function list(method){
 let cursor,all=[]
 do{const r=await c.request(method,{limit:100,cursor});all.push(...r.data);cursor=r.nextCursor}while(cursor&&all.length<2000)
 return all
 }
 try{
 return await Promise.race([new Promise((_,reject)=>timeout=setTimeout(()=>reject(Error('Tiempo agotado')),22000)),(async()=>{
 await c.ready
 const [projects,threads]=await Promise.all([list('project/list'),list('thread/list')])
 return projects.flatMap(p=>p.roots.map(root=>{
 const dir=normalize(root.path)
 return {id:p.id,name:p.name,path:dir,sessions:threads.filter(t=>uuid.test(t.id)&&(!t.projectId||t.projectId===p.id)&&same(normalize(t.cwd),dir)).map(t=>({id:t.id,name:brief(t.name,t.id),date:t.updatedAt*1000}))}
 }))
 })()])
 }finally{clearTimeout(timeout);c.stop()}
}
function claude(){
 const dir=path.join(process.env.CLAUDE_CONFIG_DIR||path.join(home,'.claude'),'projects'),groups=new Map()
 for(const folder of fs.readdirSync(dir,{withFileTypes:true})){
 if(!folder.isDirectory())continue
 const base=path.join(dir,folder.name)
 for(const entry of fs.readdirSync(base,{withFileTypes:true})){
 const id=entry.name.replace(/\.jsonl$/,'')
 if(!entry.isFile()||!entry.name.endsWith('.jsonl')||!uuid.test(id))continue
 let fd
 try{
 fd=fs.openSync(path.join(base,entry.name),'r')
 const st=fs.fstatSync(fd),sz=Math.min(65536,st.size),buf=Buffer.alloc(sz)
 let cwd,title,slug
 for(const pos of new Set([0,st.size-sz])){
 const n=fs.readSync(fd,buf,0,sz,pos)
 for(const line of buf.toString('utf8',0,n).split('\n')){
 let o;try{o=JSON.parse(line)}catch{continue}
 if(o?.sessionId!==id||o.isSidechain)continue
 if(o.cwd&&!cwd)cwd=o.cwd
 if(o.customTitle)title=o.customTitle
 if(o.slug)slug=o.slug
 }}
 const root=normalize(cwd);if(!root)continue
 const key=root.toLowerCase()
 if(!groups.has(key))groups.set(key,{id:folder.name,name:path.basename(root),path:root,sessions:[]})
 groups.get(key).sessions.push({id,name:brief(title||slug,id),date:st.mtimeMs})
 }catch{}finally{if(fd!==undefined)fs.closeSync(fd)}
 }}
 return [...groups.values()]
}
function gemini(){
 const db=new DatabaseSync(path.join(home,'.gemini','antigravity','conversation_summaries.db'),{readOnly:true})
 const groups=new Map()
 try{
 const rows=db.prepare('SELECT project_id,workspace_uris,conversation_id,title,last_modified_time FROM conversation_summaries WHERE nesting_depth=0 ORDER BY last_modified_time DESC').all()
 for(const row of rows){
 const id=row.project_id
 if(!id||!uuid.test(row.conversation_id))continue
 let roots;try{roots=JSON.parse(row.workspace_uris||'[]')}catch{continue}
 if(!Array.isArray(roots))continue
 for(const uri of roots.length?roots:['']){
 const root=normalize(uri);if(uri&&!root)continue
 const key=id+'|'+root.toLowerCase()
 if(!groups.has(key))groups.set(key,{id,name:root?path.basename(root):'Antigravity · sin carpeta',path:root,sessions:[]})
 groups.get(key).sessions.push({id:row.conversation_id,name:brief(row.title,row.conversation_id),date:Date.parse(row.last_modified_time)||0})
 }}
 return [...groups.values()]
 }finally{db.close()}
}
let latest=[]
export async function discover(){
 const errors=[],items=[]
 await Promise.all(Object.entries({Codex:codex,Claude:claude,Gemini:gemini}).map(async([agent,fn])=>{
 try{for(const v of await fn()){
 if(!v.path&&agent!=='Gemini')continue
 v.sessions.sort((a,b)=>b.date-a.date)
 items.push({...v,agent,name:v.name||path.basename(v.path)})
 }}catch{errors.push(agent)}
 }))
 latest=items.sort((a,b)=>a.name.localeCompare(b.name))
 return {items:latest,errors}
}
export function attach(state,b,uid,jobs){
 const hit=latest.find(v=>v.agent===b.agent&&v.id===b.nativeId&&v.path===b.root)
 if(!hit)throw Error('Vuelve a buscar el proyecto.')
 const dir=normalize(hit.path||b.path)
 if(!dir||!fs.statSync(dir).isDirectory()||dir.length<=3||(hit.path&&!same(dir,hit.path)))throw Error('Selecciona una carpeta local disponible.')
 const selected=hit.sessions.find(x=>x.id===b.session)
 if(b.session&&!selected)throw Error('No se encontró la sesión en el proyecto.')
 if(!hit.path&&!selected)throw Error('Selecciona una conversación de Antigravity sin carpeta.')
 let p=state.projects.find(x=>!x.demo&&same(x.path,dir))
 if(p&&jobs.has(p.id))throw Error('Espera a que termine el turno del proyecto.')
 if(!p)p={id:uid(),path:dir,name:hit.path?hit.name:path.basename(dir),rules:'',chats:[],tasks:[]}
 const agent=hit.agent
 if(p.links?.[agent]&&!p.links[agent].automatic&&p.links[agent].id!==hit.id)throw Error('Esta carpeta ya tiene otro proyecto de ese servicio.')
 let chat=selected&&p.chats.find(k=>k.native?.session===selected.id&&k.native.agent===agent||k.messages.some(m=>m.by===agent&&m.session===selected.id))
 if(!chat){
 chat={id:uid(),name:selected?.name||'Nuevo chat',messages:[]}
 p.chats.unshift(chat)
 }
 chat.native={agent,unscoped:!hit.path,projectId:hit.id,session:selected?.id||null}
 p.links??={};p.links[agent]={id:hit.id,name:hit.name}
 if(!state.projects.includes(p))state.projects.unshift(p)
 return {pid:p.id,cid:chat.id}
}
