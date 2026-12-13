import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {randomUUID as uid} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {execFile,spawn} from 'node:child_process'
import {promisify} from 'node:util'
import {run,info,engines,claudeAuth} from './agents.mjs'
import {discover,attach} from './native.mjs'
import {mirror,desktop,sessionOf,interactive} from './mirror.mjs'
const root=path.dirname(fileURLToPath(import.meta.url)), key=uid(),port=Number(process.env.SF_PORT||48267),base='http://127.0.0.1:'+port
// Base anterior al cambio de nombre: se sigue usando en su sitio mientras no exista la nueva, sin moverla.
const legacy=path.join(process.env.LOCALAPPDATA,'MissionControl','mission.db')
const store=process.env.SF_DATA||path.join(process.env.LOCALAPPDATA,'SlopFactory'),dbFile=path.join(store,'slop-factory.db')
const useLegacy=!process.env.SF_DATA&&!fs.existsSync(dbFile)&&fs.existsSync(legacy)
if(!useLegacy)fs.mkdirSync(store,{recursive:true})
const db=new DatabaseSync(useLegacy?legacy:dbFile)
db.exec('CREATE TABLE IF NOT EXISTS state (id INTEGER PRIMARY KEY, value TEXT)')
const seed={id:'demo',demo:true,name:'Atlas CRM',path:'D:\\Clientes\\Atlas',rules:'Conserva los filtros existentes. Comprueba los cambios con pruebas.',tasks:[
{id:'21',name:'Diseñar API',status:3,agent:'Claude',dep:''},
{id:'24',name:'Búsqueda de clientes',status:2,agent:'Codex',dep:'21'},
{id:'23',name:'Crear interfaz',status:1,agent:'Gemini',dep:'21'},
{id:'25',name:'Pruebas unitarias',status:0,agent:'',dep:'24'}],
chats:[{id:'24',name:'Búsqueda de clientes',task:'24',messages:[
{by:'Tú',text:'Agrega búsqueda por nombre y correo sin perder los filtros.'},
{by:'Claude',text:'El índice está listo. Falta conectar el formulario.',tokens:1220,model:'Sonnet'},
{by:'Sistema',text:'Claude → Codex · Relevo manual'},
{by:'Codex',text:'Conecté el formulario y mantuve los filtros activos.\n8 pruebas superadas.',context:36,tokens:2038,model:'GPT'}]},
{id:'21',name:'Diseño de API',task:'21',messages:[]},{id:'23',name:'Crear interfaz',task:'23',messages:[]}]}
const state=JSON.parse(db.prepare('SELECT value FROM state WHERE id=1').get()?.value||'null')||{projects:[seed],rules:'Respeta las instrucciones del proyecto. Trabaja solo en el alcance solicitado. Al terminar resume cambios, pruebas y pendientes.'}
function save(){db.prepare('INSERT OR REPLACE INTO state VALUES (1,?)').run(JSON.stringify(state))}
function check(ok,msg='Solicitud inválida'){if(!ok)throw Error(msg)}
const jobs=new Map(), available=Object.fromEntries(Object.entries(engines).map(([a,x])=>[a,!!x]))
let touched=Date.now()
if(process.argv.includes('--desktop'))setInterval(()=>{if(!jobs.size&&Date.now()-touched>300000)process.exit(0)},30000).unref()
function snapshot(){
 return {...state,available,projects:state.projects.map(p=>({...p,files:p.demo?['AGENTS.md','HANDOFF.md']:['AGENTS.md','CLAUDE.md','GEMINI.md','HANDOFF.md','.git'].filter(f=>fs.existsSync(path.join(p.path,f)))})),jobs:Array.from(jobs,([pid,j])=>({pid,chat:j.chat,text:j.text,agent:j.agent}))}
}
const clean=(v,n=100)=>String(v||'').trim().slice(0,n)
function brief(p,c){
 const t=p.tasks.find(x=>x.id===c.task)
 const last=c.messages.filter(x=>!x.error&&x.by!=='Sistema').slice(-5).map(m=>m.by+': '+m.text.slice(-950)).join('\n').slice(-3300)
 return [t&&'Tarea: '+t.name,c.notes&&'Notas: '+c.notes,last&&'Historial reciente como referencia:\n'+last].filter(Boolean).join('\n')
}
function dispatch(p,c,b){
 check(b.write==null||typeof b.write==='boolean','Permiso de edición inválido')
 const agent=b.agent,text=clean(b.text,24000),model=clean(b.model),effort=clean(b.effort)
 check(text&&available[agent]===true&&Object.hasOwn(available,agent),'Conector no disponible')
 check(!p.demo&&fs.existsSync(p.path),'Vincula una carpeta real para iniciar una sesión')
 check(!model||/^[a-z0-9][\w.:-]*$/i.test(model))
 check(['','low','medium','high','xhigh'].includes(effort))
 check(agent!=='Gemini'||!c.native?.unscoped,'Esta referencia de Antigravity no tiene una carpeta nativa.')
 const prev=c.messages.findLast(m=>!m.error&&m.session)
 const prior=c.messages.findLast(m=>m.by===agent&&m.session)
 const resume=sessionOf(c,agent)
 const linked=resume&&!prior
 const handoff=prev&&prev.by!==agent
 const rules=[state.rules,p.rules].filter(Boolean).join('\n')
 const prompt=[rules&&'Instrucciones compartidas:\n'+rules,resume&&!handoff?'':brief(p,c),b.write?(agent==='Claude'?'Edición activa en este turno. Puedes usar Edit y Write en el proyecto para los cambios solicitados. No hay terminal ni MCP.':''):'Solo lectura. No modifiques archivos.','Solicitud actual:\n'+text].filter(Boolean).join('\n\n')
 const transition=handoff?{by:'Sistema',text:prev.by+' → '+agent+' · Preparando relevo'}:null
 if(transition)c.messages.push(transition)
 c.messages.push({by:'Tú',text,date:Date.now(),agent,model,effort})
 if(c.name==='Nuevo chat')c.name=text.slice(0,42)
 const task=p.tasks.find(t=>t.id===c.task)
 const job={text:'',agent,chat:c.id,model,title:('Slop Factory · '+p.name.slice(0,32)+' · '+c.name).replace(/\s+/g,' ').slice(0,100)},start=Date.now()
 job.projectId=p.links?.[agent]?.id;job.projectName=p.name;job.projectKey=p.id
 jobs.set(p.id,job);save()
 const timer=setTimeout(()=>job.stop?.(),30*60*1000)
 run(job,p.path,agent,prompt,model,effort,resume,b.write).then(()=>{
 if(transition)transition.text=prev.by+' → '+agent+(resume?' · Sesión reanudada':' · Nueva sesión con contexto breve')
 if(agent==='Claude'&&job.session){p.links??={};p.links.Claude??={id:p.path.replace(/[^a-zA-Z0-9]/g,'-'),name:p.name,automatic:true}}
 if(agent==='Codex'&&job.projectId){p.links??={};p.links.Codex={id:job.projectId,name:p.name}}
 if(task){task.agent=agent;if(!task.status)task.status=1}
 c.messages.push({by:agent,text:job.text,session:job.session,turnId:job.turnId,permissions:job.permissions,denied:job.denied,write:!!b.write,date:Date.now(),context:job.context,model:job.model||'Predeterminado',total:job.total,tokens:job.tokens??(job.total!=null&&!linked&&(!resume||prior?.total!=null)?Math.max(0,job.total-(resume?prior?.total||0:0)):null),seconds:Math.round((Date.now()-start)/1000)})
 }).catch(e=>{
 if(transition)transition.text=prev.by+' → '+agent+' · Relevo no completado'
 c.messages.push({by:'Sistema',agent,error:true,text:job.cancel?'Turno detenido. Revisa los archivos antes de continuar.':String(e.message).slice(0,850)})
 }).finally(()=>{clearTimeout(timer);jobs.delete(p.id);save()})
}
async function action(b){
 touched=Date.now()
 if(b.op==='ping')return {alive:true}
 if(b.op==='claudeStatus'||b.op==='claudeLogin')return claudeAuth(b.op==='claudeLogin')
 const p=state.projects.find(x=>x.id===b.pid),c=p?.chats.find(x=>x.id===b.cid)
 if(b.op==='state')return snapshot()
 if(b.op==='mirror'||b.op==='desktop'){
 check(c&&!p.demo&&!jobs.has(p.id),'El chat está ocupado o no está disponible.')
 if(b.op==='desktop')return desktop(p,c)
 const added=await mirror(p,c,b.agent,jobs);if(added)save();return {added,count:c.messages.length}
 }
 if(b.op==='discover')return discover()
 if(b.op==='attach'){const target=attach(state,b,uid,jobs);save();return {...snapshot(),target}}
 if(b.op==='info')return info(root)
 if(b.op==='stop'){const j=jobs.get(b.pid);if(j){j.cancel=true;j.stop?.()}return snapshot()}
 if(b.op==='pick'){
 const script='Add-Type -AssemblyName System.Windows.Forms; [Console]::OutputEncoding=[Text.Encoding]::UTF8; $f=New-Object System.Windows.Forms.FolderBrowserDialog; if($f.ShowDialog() -eq "OK"){[Console]::Write($f.SelectedPath)}'
 const r=await promisify(execFile)('powershell.exe',['-NoProfile','-STA','-Command',script],{windowsHide:true})
 return {path:r.stdout.trim()}
 }
 check(!jobs.has(b.pid),'Espera a que termine la ejecución')
 const name=clean(b.name)
 if(b.op==='project'){
 let dir=clean(b.path,1000)
 check(/^[a-z]:[\\/]/i.test(dir),'Indica una ruta local absoluta')
 if(b.create){check(name&&!/[\\/:*?"<>|]/.test(name)&&!/[. ]$/.test(name),'Nombre de carpeta no válido');dir=path.join(dir,name);check(!fs.existsSync(dir),'Esa carpeta ya existe. Usa Vincular.');fs.mkdirSync(dir)}
 dir=fs.realpathSync.native(dir)
 check(fs.statSync(dir).isDirectory()&&dir.length>3,'Elige una subcarpeta')
 check(!state.projects.some(x=>!x.demo&&x.path.toLowerCase()===dir.toLowerCase()),'Esa carpeta ya está vinculada')
 state.projects.unshift({id:uid(),name:name||path.basename(dir),path:dir,rules:'',tasks:[],chats:[{id:uid(),name:'Nuevo chat',messages:[]}]})
 }else{
 check(p)
 if(b.op==='terminal'||b.op==='send'&&b.agent==='Claude')check(!c?.consolePending,'Hay una solicitud en la terminal. Sincroniza o recupera el mensaje antes de enviar.')
 if(b.op==='terminal'){
 check(!p.demo&&c&&engines.Claude&&fs.existsSync(p.path),'Claude Code o carpeta no disponible')
 const text=clean(b.text,24000),model=clean(b.model),effort=clean(b.effort)
 check(text&&(!model||/^[a-z0-9][\w.:-]*$/i.test(model))&&['','low','medium','high','xhigh'].includes(effort))
 const session=sessionOf(c,'Claude'),id=session||uid()
 const prompt=[state.rules,p.rules,!session||c.messages.findLast(m=>m.session)?.by!=='Claude'?brief(p,c):'','Trabaja con los permisos actuales de Claude Code interactivo.','Solicitud actual:\n'+text].filter(Boolean).join('\n\n')
 jobs.set(p.id,{chat:c.id,agent:'Claude',text:'Abriendo Claude Code…'})
 try{
 await interactive(p,c,id,prompt,model,effort)
 c.consoleSession=id;c.consolePending=text
 if(c.name==='Nuevo chat')c.name=text.slice(0,42)
 }finally{jobs.delete(p.id)}
 }
 else if(b.op==='recoverConsole'){delete c.consolePending;if(!c.messages.some(m=>m.session===c.consoleSession))delete c.consoleSession}
 else if(b.op==='unlink'){check(!p.demo);state.projects=state.projects.filter(x=>x!==p)}
 else if(b.op==='chat'){p.chats.unshift({id:uid(),name:name||'Nuevo chat',task:b.task,messages:[]})}
 else if(b.op==='task'){
 check(name,'Indica el nombre');const id=b.id||uid(),t=p.tasks.find(x=>x.id===id)
 const item={id,name,agent:clean(b.agent),status:Number(b.status),dep:b.dep||'',parent:b.parent||''}
 check([0,1,2,3].includes(item.status))
 for(const field of ['dep','parent']){
 let n=item[field];while(n){check(n!==id,'Se formaría un ciclo');const a=p.tasks.find(x=>x.id===n);check(a,'Tarea inexistente');n=a[field]}
 }
 if(t)Object.assign(t,item);else p.tasks.push(item)
 if(c&&b.link)c.task=id
 }else if(b.op==='rules'){if(!p.demo)state.rules=clean(b.global,1600);p.rules=clean(b.rules,2400)}
 else if(b.op==='notes'){c.notes=clean(b.notes,1600);c.task=b.task||'';c.name=name||c.name}
 else if(b.op==='send'){
 check(c)
 if(b.agent==='Claude'){
 const auth=await claudeAuth()
 check(!['expired','pending'].includes(auth.status),'Conecta Claude Code antes de enviar. Tu borrador se conserva.')
 check(state.projects.includes(p)&&!jobs.has(p.id),'El proyecto ya no está disponible o tiene un turno activo.')
 }
 dispatch(p,c,b)
 }
 else throw Error('Operación desconocida')
 }
 save();return snapshot()
}
const files={'/':'index.html','/ui.js':'ui.js','/style.css':'style.css','/icons.js':'icons.js','/markdown-it.min.js':'markdown-it.min.js'}
http.createServer(async(req,res)=>{
 try{
 check(req.headers.host==='127.0.0.1:'+port)
 if(req.url==='/ready'){res.end('slop-factory-01');return}
 if(req.url==='/favicon.ico'){res.writeHead(204);return res.end()}
 res.setHeader('Cache-Control','no-store');res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'")
 if(req.method==='GET'&&Object.hasOwn(files,req.url)){
 const file=files[req.url];res.setHeader('Content-Type',(file.endsWith('js')?'text/javascript':file.endsWith('css')?'text/css':'text/html')+'; charset=utf-8')
 return res.end(fs.readFileSync(path.join(root,file),'utf8').replace('SF_KEY',key))
 }
 check(req.method==='POST'&&req.url==='/api'&&req.headers.origin===base&&req.headers['x-sf']===key)
 req.setEncoding('utf8');let body='';for await(const chunk of req){body+=chunk;check(body.length<100000)}
 res.setHeader('Content-Type','application/json');res.end(JSON.stringify(await action(JSON.parse(body))))
 }catch(e){res.statusCode=400;res.end(JSON.stringify({error:e.message}))}
}).on('error',e=>{console.error(e.message);process.exitCode=1}).listen(port,'127.0.0.1',()=>{
 console.log('Slop Factory · '+base)
 if(process.argv.includes('--open')){
 const edge=path.join(process.env['ProgramFiles(x86)'],'Microsoft/Edge/Application/msedge.exe')
 const browser=fs.existsSync(edge)?edge:path.join(process.env.ProgramFiles,'Google/Chrome/Application/chrome.exe')
 spawn(browser,['--app='+base],{detached:true,stdio:'ignore'}).unref()
 }
})

