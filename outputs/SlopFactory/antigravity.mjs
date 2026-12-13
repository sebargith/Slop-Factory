import {spawn} from 'node:child_process'
import {createInterface} from 'node:readline'
import {realpathSync} from 'node:fs'
export async function antigravity(exe,cwd,session,job,prompt,model,effort){
 const child=spawn(exe,['acp','--stdio','--disable-telemetry','--app-data-dir','antigravity'],{cwd,windowsHide:true})
 const pending=new Map(),history=[]
 let seq=0,turn,live=false,closed=false
 function send(v){if(!closed)child.stdin.write(JSON.stringify({jsonrpc:'2.0',...v})+'\n')}
 function fail(e){closed=true;for(const p of pending.values())p.reject(e);pending.clear();child.kill()}
 function request(method,params){
 return new Promise((resolve,reject)=>{
 if(closed)return reject(Error('Antigravity se desconectó'))
 const id=++seq;pending.set(id,{resolve,reject});send({method,params,id})
 })
 }
 const timer=setTimeout(()=>fail(Error('Antigravity no respondió')),job?1800000:20000)
 child.stdin.on('error',()=>{});child.stderr.resume()
 child.on('error',fail);child.on('exit',()=>fail(Error('Antigravity se cerró')))
 if(job)job.stop=()=>fail(Error('Turno cancelado'))
 createInterface({input:child.stdout}).on('line',line=>{
 let m;try{m=JSON.parse(line)}catch{return}
 if(!m.method){
 const p=pending.get(m.id);if(!p)return
 pending.delete(m.id)
 if(m.error)p.reject(Error(m.error.message||'Error de Antigravity'));else p.resolve(m.result)
 return
 }
 if(m.id!=null){
 if(m.method==='session/request_permission'){
 if(job)job.denied=[...new Set([...(job.denied||[]),'Aprobación pendiente en Antigravity'])]
 send({id:m.id,result:{outcome:{outcome:'cancelled'}}})
 }else send({id:m.id,error:{code:-32601,message:'Operación no disponible'}})
 return
 }
 if(m.method!=='session/update')return
 const u=m.params.update,type=u.sessionUpdate,text=u.content?.type==='text'?u.content.text:''
 if(live){
 if(type==='agent_message_chunk')job.text+=text
 return
 }
 if(type==='user_message_chunk'&&text){
 if(!turn||turn.answer){turn={id:session+'-'+history.length,user:'',answer:''};history.push(turn)}
 turn.user+=text
 }
 if(type==='agent_message_chunk'&&turn)turn.answer+=text
 })
 try{
 await request('initialize',{protocolVersion:1,clientCapabilities:{}})
 if(session){
 let cursor,found
 do{
 const list=await request('session/list',cursor?{cursor}:{})
 found=list.sessions.find(s=>s.sessionId===session);cursor=list.nextCursor
 }while(!found&&cursor)
 const norm=v=>realpathSync.native(/^\/[a-z]:\//i.test(v)?decodeURIComponent(v.slice(1)):v).toLowerCase()
 if(!found?.cwd||norm(found.cwd)!==norm(cwd))throw Error('La sesión de Antigravity no corresponde a esta carpeta.')
 }
 const s=await request(session?'session/load':'session/new',{cwd,mcpServers:[],...(session?{sessionId:session}:{})})
 if(!job)return history.map(t=>({...t,done:!!t.answer,user:t.user.split('Solicitud actual:\n').at(-1).trim(),answer:t.answer.trim()}))
 const sessionId=session||s.sessionId
 job.session=sessionId
 const modeId=job.edit?'accept-edits':'plan'
 await request('session/set_mode',{sessionId,modeId})
 const available=s.models?.availableModels||[]
 const requested=model||(effort?s.models?.currentModelId?.replace(/-(low|medium|high|xhigh)$/,'-'+effort):'')
 if(requested){
 if(!available.some(m=>m.modelId===requested))throw Error('Modelo o esfuerzo no disponible en Antigravity.')
 await request('session/set_model',{sessionId,modelId:requested})
 }
 job.model=requested||s.models?.currentModelId
 live=true
 const result=await request('session/prompt',{sessionId,prompt:[{type:'text',text:prompt}]})
 if(result.stopReason!=='end_turn'||!job.text.trim())throw Error('Antigravity no completó el turno. Revisa la sesión nativa.')
 job.tokens=result.usage?.totalTokens
 }finally{clearTimeout(timer);child.stdin.end();setTimeout(()=>{if(!closed)child.kill()},1200).unref()}
}

