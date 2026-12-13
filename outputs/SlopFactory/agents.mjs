import {spawn,execFileSync,execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {existsSync} from 'node:fs'
import {join} from 'node:path'
import {createInterface} from 'node:readline'
import {fileURLToPath} from 'node:url'
import {antigravity} from './antigravity.mjs'
const home=process.env.USERPROFILE,local=join(home,'AppData','Local')
function exe(name,extra){
 return [extra,...process.env.PATH.split(';').filter(x=>/^[a-z]:\\/i.test(x)).map(x=>join(x,name+'.exe'))].find(existsSync)
}
function desktopCodex(){
 try{
 const ps=join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe')
 const dir=execFileSync(ps,['-NoProfile','-NonInteractive','-Command','(Get-AppxPackage -Name OpenAI.Codex | Select-Object -First 1).InstallLocation'],{windowsHide:true,timeout:8000,encoding:'utf8'}).trim()
 if(dir){const file=join(dir,'app/resources/codex.exe');if(existsSync(file))return file}
 }catch{}
 const runtime=process.env.CODEX_APP_RUNTIME_CLI_PATH
 if(runtime&&existsSync(runtime))return runtime
 return exe('codex',join(local,'Programs/OpenAI/Codex/bin/codex.exe'))
}
export const engines={
 Codex:desktopCodex(),
 Claude:exe('claude',join(home,'.local/bin/claude.exe')),
 Gemini:exe('agy',join(local,'agy/bin/agy.exe'))||[fileURLToPath(new URL('../../work/agy.exe',import.meta.url))].find(existsSync)
}
let login
export async function claudeAuth(start=false){
 if(!engines.Claude)return {status:'missing'}
 if(start&&!login){
  const child=spawn(engines.Claude,['auth','login','--claudeai'],{windowsHide:true,stdio:'ignore'})
  login=child
  child.once('close',()=>{login=null})
  await new Promise((resolve,reject)=>{child.once('spawn',resolve);child.once('error',reject)})
 }
 if(login)return {status:'pending'}
 let raw
 try{raw=(await promisify(execFile)(engines.Claude,['auth','status','--json'],{windowsHide:true,timeout:12000})).stdout}
 catch(e){raw=e.stdout}
 try{return {status:JSON.parse(raw).loggedIn?'connected':'expired'}}catch{return {status:'unknown'}}
}
export function rpc(cwd,onEvent=()=>{}){
 // A standalone app-server isn't the packaged Core process of its launcher.
 const env={...process.env}
 delete env.CODEX_WINDOWS_REGISTERED_CORE
 const child=spawn(engines.Codex,['app-server'],{cwd,windowsHide:true,env})
 const pending=new Map();let seq=0,err=''
 child.stderr.on('data',d=>err=(err+d).slice(-600))
 function close(e){for(const p of pending.values())p.reject(e);pending.clear()}
 child.on('error',close);child.on('exit',()=>close(Error(err||'Codex se cerró')))
 child.stdin.on('error',close)
 function send(v){if(!child.stdin.destroyed)child.stdin.write(JSON.stringify(v)+'\n')}
 createInterface({input:child.stdout}).on('line',line=>{
 let m;try{m=JSON.parse(line)}catch{return}
 if(m.method){
 if(m.id!=null)send({id:m.id,error:{code:-32601,message:'Acción interactiva no disponible'}})
 else onEvent(m.method,m.params||{})
 }else{const p=pending.get(m.id);if(p){pending.delete(m.id);m.error?p.reject(Error(m.error.message)):p.resolve(m.result)}}
 })
 function request(method,params={}){return new Promise((resolve,reject)=>{
 const id=++seq;pending.set(id,{resolve,reject});send({id,method,params})
 })}
 const ready=request('initialize',{clientInfo:{name:'slop_factory',title:'Slop Factory',version:'0.2.2'},capabilities:{experimentalApi:true}}).then(()=>send({method:'initialized'}))
 return {child,request,ready,stop(){child.stdin.end();setTimeout(()=>child.kill(),700).unref()}}
}
export async function info(cwd){
 const out={}
 const models=engines.Gemini?promisify(execFile)(engines.Gemini,['models'],{windowsHide:true,timeout:10000}).then(({stdout})=>out.gemini=stdout.split(/\r?\n/).map(line=>line.split('\t')[0]).filter(v=>/^gemini-[a-z0-9-]+$/.test(v))).catch(()=>{}):null
 if(!engines.Codex){await models;return out}
 const c=rpc(cwd);let timer
 try{
 await Promise.race([(async()=>{
 await c.ready
 await Promise.all([c.request('model/list',{limit:100}).then(r=>out.models=r.data.filter(m=>!m.hidden).map(m=>({name:m.model,isDefault:m.isDefault,efforts:m.supportedReasoningEfforts.map(e=>e.reasoningEffort)}))).catch(e=>out.modelsError=e.message),
 c.request('account/rateLimits/read').then(r=>{let l=r.rateLimits;out.limits=[l.primary,l.secondary].filter(Boolean).map(w=>({minutes:w.windowDurationMins,used:w.usedPercent,reset:w.resetsAt}));out.group=l.limitName||l.limitId}).catch(()=>out.limitsError=true)])
 })(),new Promise((_,rej)=>timer=setTimeout(()=>rej(Error('Tiempo agotado')),16000))])
 }catch{out.limitsError=true}finally{clearTimeout(timer);c.stop()}
 await models;return out
}
export async function run(job,cwd,agent,prompt,model,effort,session,write){
 if(agent==='Codex'){
 let finish,fail,last='',final='',error=''
 const done=new Promise((res,rej)=>{finish=res;fail=rej});done.catch(()=>{})
 const c=rpc(cwd,(method,p)=>{
 if(method==='item/agentMessage/delta')job.text+=p.delta
 if(method==='item/completed'&&p.item.type==='agentMessage'){last=p.item.text;if(p.item.phase==='final_answer')final=last;job.text=last+'\n'}
 if(method==='thread/tokenUsage/updated'){
 const u=p.tokenUsage;job.total=u.total.totalTokens;job.context=u.modelContextWindow?Math.round(100*u.last.totalTokens/u.modelContextWindow):null
 }
 if(method==='item/completed'&&p.item.type==='commandExecution'&&/registered Core process has no package identity/i.test(p.item.aggregatedOutput||''))job.accessError=true
 if(method==='error')error=p.error?.message
 if(method==='turn/completed')p.turn.status==='completed'?finish():fail(Error(p.turn.error?.message||error||'Turno interrumpido'))
 })
 job.stop=()=>{fail(Error('Detenido'));c.stop()}
 c.child.on('exit',()=>fail(Error('Codex se cerró antes de responder')))
 try{
 await c.ready
 const options=(await c.request('model/list',{limit:100})).data.filter(m=>!m.hidden)
 const selected=model?options.find(m=>m.model===model):options.find(m=>m.isDefault)||options[0]
 if(!selected)throw Error('Modelo fuera del catálogo de Codex. Actualiza Uso y límites y selecciona otro modelo.')
 if(effort&&!selected.supportedReasoningEfforts.some(e=>e.reasoningEffort===effort))throw Error('El nivel de esfuerzo no está disponible para este modelo.')
 model=selected.model
 const params={cwd,approvalPolicy:'never',sandbox:write?'workspace-write':'read-only',model}
 if(!session&&!job.projectId&&job.projectKey){
 let cursor,match
 do{
 const result=await c.request('project/list',{limit:100,cursor})
 const pathKey=v=>v.replace(/^\\\\\?\\/,'').replaceAll('/','\\').replace(/\\+$/,'').toLowerCase()
 match=result.data.find(p=>p.roots.some(r=>pathKey(r.path)===pathKey(cwd)))
 cursor=result.nextCursor
 }while(!match&&cursor)
 job.projectId=match?.id||(await c.request('project/create',{name:job.projectName,roots:[{path:cwd}],idempotencyKey:job.projectKey})).project.id
 }
 if(!session&&job.projectId)params.projectId=job.projectId
 const t=await c.request(session?'thread/resume':'thread/start',session?{...params,threadId:session}:params)
 if(!session&&job.projectId&&t.thread.projectId!==job.projectId)throw Error('Codex no confirmó la vinculación al proyecto.')
 job.session=t.thread.id;job.model=t.model||model
 const started=await c.request('turn/start',{threadId:job.session,model,input:[{type:'text',text:prompt}],...(effort?{effort}:{})})
 job.turnId=started.turn?.id;job.projectId=t.thread.projectId||job.projectId
 await done;job.text=final||last||job.text
 if(job.accessError)throw Error('Windows no pudo iniciar la lectura del proyecto en el entorno de Codex. Reinicia Slop Factory y vuelve a intentarlo.')
 if(!session&&job.title){
  await Promise.race([c.request('thread/name/set',{threadId:job.session,name:job.title}).catch(()=>{}),new Promise(resolve=>setTimeout(resolve,2500).unref())])
 }
 }finally{c.stop()}
 }else if(agent==='Gemini'){
 job.edit=write===true
 await antigravity(engines.Gemini,cwd,session,job,prompt,model,effort)
 }else{
 const args=['-p','--output-format','json',...(!session&&job.title?['--name',job.title]:[]),'--permission-mode',write===true?'acceptEdits':'dontAsk','--strict-mcp-config','--tools',write===true?'Read,Glob,Grep,Edit,Write':'Read,Glob,Grep',...(session?['--resume',session]:[]),...(effort?['--effort',effort]:[])]
 if(model)args.push('--model',model)
 const child=spawn(engines[agent],args,{cwd,windowsHide:true})
 job.stop=()=>child.kill()
 let out='',err=''
 child.stdout.setEncoding('utf8');child.stdout.on('data',d=>out+=d)
 child.stderr.on('data',d=>err=(err+d).slice(-800))
 child.stdin.on('error',()=>{});child.stdin.end(prompt)
 const code=await new Promise((res,rej)=>{child.on('error',rej);child.on('close',res)})
 let r;try{r=JSON.parse(out)}catch{throw Error(err||out.slice(-500)||'Sin respuesta')}
 if(code||r.is_error||r.error)throw Error(r.result||r.error||err||'Falló la ejecución')
 job.session=r.session_id||r.conversation_id;job.text=r.result||r.response
 job.model=Object.keys(r.modelUsage||{})[0]||model
 job.permissions=write===true?'acceptEdits':'dontAsk'
 job.denied=[...new Set((r.permission_denials||[]).map(d=>d.tool_name).filter(Boolean))]
 const u=r.usage||{};job.tokens=(u.input_tokens||0)+(u.output_tokens||0)+(u.cache_creation_input_tokens||0)+(u.cache_read_input_tokens||0)
 }
 if(typeof job.text!=='string'||!job.text.trim())throw Error('El agente no devolvió texto.')
}
