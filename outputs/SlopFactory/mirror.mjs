import fs from 'node:fs'
import path from 'node:path'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {normalize,same} from './native.mjs'
import {rpc,engines} from './agents.mjs'

import {antigravity} from './antigravity.mjs'
const uuid=/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i
export function sessionOf(c,a){
 const id=c.messages.findLast(m=>m.by===a&&m.session)?.session||(a==='Claude'&&c.consoleSession)||(c.native?.agent===a&&c.native.session)
 return uuid.test(id)?id:null
}
const content=v=>typeof v==='string'?v:Array.isArray(v)?v.filter(t=>t.type==='text').map(t=>t.text).join('\n'):''
const clean=s=>s.includes('Solicitud actual:\n')?s.slice(s.indexOf('Solicitud actual:\n')+18).trim():s.trim()
function claudeTurns(p,id){
 const dir=path.join(process.env.CLAUDE_CONFIG_DIR||path.join(process.env.USERPROFILE,'.claude'),'projects')
 const folders=fs.readdirSync(dir,{withFileTypes:true}).filter(x=>x.isDirectory()&&!x.isSymbolicLink())
 for(const folder of folders){
 const file=path.join(dir,folder.name,id+'.jsonl')
 if(!fs.existsSync(file))continue
 const stat=fs.lstatSync(file)
 if(!stat.isFile()||stat.size>64000000)throw Error('Historial de Claude demasiado grande para sincronizar.')
 const turns=[]
 let turn,valid=false
 for(const line of fs.readFileSync(file,'utf8').split('\n')){
 let m;try{m=JSON.parse(line)}catch{continue}
 if(m?.sessionId!==id||m.isSidechain||m.isMeta||m.isCompactSummary)continue
 if(!['user','assistant'].includes(m.type))continue
 if(!valid){if(!same(normalize(m.cwd),normalize(p.path)))break;valid=true}
 const text=content(m.message?.content).trim()
 if(m.type==='user'&&text&&!text.startsWith('<local-command')&&!text.startsWith('<command-')&&m.uuid){
 turn={id:m.uuid,user:clean(text),date:Date.parse(m.timestamp),answer:''};turns.push(turn)
 }else if(m.type==='assistant'&&turn&&!m.isApiErrorMessage){
 if(text){turn.answer=text;turn.model=m.message.model}
 turn.done=m.message?.stop_reason==='end_turn'||m.message?.stop_reason==='stop_sequence'
 }
 }
 if(valid)return turns
 }
 throw Error('No se encontró el historial de Claude Code en este proyecto.')
}
export async function desktop(p,c){
 const id=sessionOf(c,'Claude')
 if(!id||!engines.Claude)throw Error('Primero inicia un chat de Claude Code.')
 claudeTurns(p,id)
 await promisify(execFile)(engines.Claude,['--desktop','--resume',id],{cwd:p.path,windowsHide:true,timeout:20000}).catch(()=>{throw Error('Claude Desktop no confirmó la apertura de la sesión.')})
 return {ok:true}
}
async function codexTurns(p,id){
 const client=rpc(p.path);let timer
 try{
 const {thread}=await Promise.race([client.ready.then(()=>client.request('thread/read',{threadId:id,includeTurns:true})),new Promise((_,reject)=>timer=setTimeout(()=>reject(Error('Codex no respondió')),12000))])
 if(!same(normalize(thread.cwd),normalize(p.path)))throw Error('El hilo de Codex pertenece a otra carpeta.')
 return thread.turns.map(t=>({id:t.id,user:clean(content(t.items.find(i=>i.type==='userMessage')?.content)),answer:t.items.findLast(i=>i.type==='agentMessage'&&i.phase!=='commentary')?.text,done:t.status==='completed',date:t.completedAt*1000}))
 }finally{clearTimeout(timer);client.stop()}
}
export function merge(c,agent,id,turns){
 const previous=c.messages.findLast(m=>m.by===agent&&m.session===id)
 let index=-1
 if(previous){
 index=turns.findLastIndex(t=>previous.turnId?t.id===previous.turnId:t.answer?.trim()===previous.text.trim())
 if(index<0)throw Error('No se pudo identificar el último turno compartido. Se conservó el historial.')
 }
 const next=turns.slice(index+1).filter(t=>t.done&&t.id&&t.user&&t.answer)
 for(const t of next){
 c.messages.push({by:'Tú',text:t.user,agent,date:t.date,external:true},{by:agent,text:t.answer,model:t.model||'Sesión nativa',session:id,turnId:t.id,external:true,date:t.date})
 }
 if(next.length&&agent==='Claude')delete c.consolePending
 return next.length
}
export async function mirror(p,c,agent,jobs){
 const id=sessionOf(c,agent)
 if(!id||!['Claude','Codex','Gemini'].includes(agent))throw Error('Sin sesión compatible.')
 const version=c.messages.length
 const turns=agent==='Gemini'?await antigravity(engines.Gemini,p.path,id):agent==='Claude'?claudeTurns(p,id):await codexTurns(p,id)
 if(jobs.has(p.id)||version!==c.messages.length||sessionOf(c,agent)!==id)return 0
 return merge(c,agent,id,turns)
}


// Windows creates a separate interactive console. Arguments never pass through a shell parser.
export function windowsArg(value){
 return '"'+value.replace(/(\\*)"/g,'$1$1\\"').replace(/(\\+)$/,'$1$1')+'"'
}
export async function launchConsole(exe,argv,cwd){
 const line=argv.map(windowsArg).join(' ')
 if(line.length>30000||line.includes('\0'))throw Error('Acorta el mensaje para la terminal.')
 const script="$ErrorActionPreference='Stop'; $exe=$env:SF_EXE; $argv=$env:SF_ARGS; $env:SF_EXE=$null; $env:SF_ARGS=$null; $p=Start-Process -FilePath $exe -ArgumentList $argv -WorkingDirectory (Get-Location).Path -WindowStyle Normal -PassThru; if($p.WaitForExit(1200) -and $p.ExitCode -ne 0){throw 'No se pudo iniciar la terminal'}"
 const child=path.join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe')
 await promisify(execFile)(child,['-NoProfile','-NonInteractive','-Command',script],{cwd,env:{...process.env,SF_EXE:exe,SF_ARGS:line},windowsHide:true,timeout:10000}).catch(()=>{throw Error('No se pudo iniciar Claude Code interactivo.')})
}
export async function interactive(p,c,id,prompt,model,effort){
 const resume=sessionOf(c,'Claude')
 const args=resume?['--resume',resume]:['--session-id',id,'--name','Slop Factory · '+p.name.slice(0,60)]
 if(model)args.push('--model',model)
 if(effort)args.push('--effort',effort)
 args.push('--permission-mode','default',prompt)
 await launchConsole(engines.Claude,args,p.path)
}

