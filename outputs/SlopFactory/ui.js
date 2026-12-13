const $=s=>document.querySelector(s),app=$('#app'),dialog=$('dialog')
let data,p,c,tab='Chat',meta={},draft={},choice={},busy=false,hide=false,loading=false,timer,fold=innerWidth<760
const agents=['Codex','Claude','Gemini'],statuses=['Pendiente','En curso','En revisión','Terminada'],tabs={Chat:'message-circle',Tareas:'square-check',Tablero:'kanban',Mapa:'map','Uso y límites':'chart-column',Protocolos:'file-text'}
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const ic=n=>icons[n]||'',btn=(action,title,icon='',cls='bare',label='')=>`<button type="button" class="${cls}" data-go="${esc(action)}" title="${esc(label||title)}" aria-label="${esc(label||title)}">${ic(icon)}${title?'<span class="cut">'+esc(title)+'</span>':''}</button>`
const mark=a=>`<span class="agent ${a}">${({Claude:'✳',Gemini:'✦',Codex:'◎'})[a]||'○'}</span>`
const meter=n=>`<span class="meter" data-width="${Math.max(0,Math.min(100,n||0))}"><i></i></span>`
const opts=(arr,v)=>arr.map(a=>{let [key,value]=Array.isArray(a)?a:[a,a];return `<option value="${esc(key)}" ${String(key)===String(v)?'selected':''}>${esc(value)}</option>`}).join('')
const select=(id,arr,v,title)=>`<select name="${id}" aria-label="${esc(title||id)}">${opts(arr,v)}</select>`
const taskOf=()=>p.tasks.find(t=>t.id===c.task)
const cfg=()=>choice[c.id]??={agent:(c.consolePending||oauth(c.messages.at(-1))?'Claude':null)||c.messages.findLast(m=>agents.includes(m.by))?.by||c.native?.agent||taskOf()?.agent||Object.keys(p.links||{})[0]||'Codex',model:'',effort:'',write:false}
const current=()=>data.jobs.find(j=>j.pid===p.id)
function defaultModel(){
 const ms=meta.models||[]
 return (ms.find(m=>m.isDefault)||ms[0])?.name
}
function defaultLabel(agent){
 return agent==='Codex'?(defaultModel()?defaultModel()+' · cuenta':loading?'Consultando…':'Sin catálogo'):'Modelo predeterminado'
}
let windowMins=300
function limits(a){
 if(a!=='Codex'||!meta.at||Date.now()-meta.at>300000)return []
 return (meta.limits||[]).filter(l=>Number.isFinite(l.used)&&l.used>=0&&l.used<=100&&(!l.reset||l.reset*1000>Date.now()))
}
function quotaBar(){
 const title=windowMins===300?'5 h':'Semana'
 return btn('tab:Uso y límites','Usado · '+title,'','bare')+agents.map(a=>{
 const l=limits(a).find(l=>l.minutes===windowMins)
 const title=l?l.used+'% usado · '+(100-l.used)+'% disponible':loading&&a==='Codex'?'Consultando…':'Cuota no disponible'
 return '<button class="bare" data-go="tab:Uso y límites" title="'+title+'">'+mark(a)+' '+a+' '+(l?l.used+'% '+meter(l.used):loading&&a==='Codex'?'…':'—')+'</button>'
 }).join('')+btn('window',windowMins===300?'Ver semana':'Ver 5 h','','bare')
}
function paintMeters(){app.querySelectorAll('.meter').forEach(el=>el.firstChild.style.width=el.dataset.width+'%')}
function updateQuotas(){
 const footer=$('footer');if(!footer)return
 footer.innerHTML=quotaBar()
 if(tab==='Uso y límites'){
 const wrapper=$('.content'),y=wrapper.firstChild.scrollTop
 wrapper.innerHTML=usage();wrapper.firstChild.scrollTop=y
 }
 paintMeters()
}
function quotaCard(a){
 const rows=limits(a),reason=!data.available[a]?'CLI no detectada':a==='Claude'?'Claude Code detectado · sin lectura de cuotas':a==='Gemini'?'Antigravity · cuota sin consultar':loading?'Consultando Codex…':rows.length?'Codex App Server · '+esc(meta.group||'cuenta'):meta.limitsError?'No se pudo consultar la cuenta':'Sin cuota vigente'
 let html='<section class="card stack"><div class="row">'+mark(a)+'<h3>'+a+'</h3></div><small>'+reason+'</small>'
 for(const n of new Set([300,10080,...rows.map(r=>r.minutes)])){
 const l=rows.find(w=>w.minutes===n)
 const label=n===300?'5 horas':n===10080?'Semanal':n?n+' min':'Otra ventana'
 html+='<div class="spread"><b>'+label+'</b>'+(l?l.used+'% usado':'—')+'</div>'
 if(!l)continue
 html+=meter(l.used)+'<div class="small">'+(100-l.used)+'% disponible</div>'
 if(l.reset)html+='<small>Reinicio · '+new Date(l.reset*1000).toLocaleString('es-CL',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})+'</small>'
 }
 return html+'</section>'
}
async function api(op,b={}){
 const res=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json','x-sf':$('meta[name=key]').content},body:JSON.stringify({op,pid:p?.id,cid:c?.id,...b})})
 const d=await res.json();if(!res.ok)throw Error(d.error);return d
}
function note(msg){clearTimeout(timer);$('#toast').textContent=msg;timer=setTimeout(()=>$('#toast').textContent='',4500)}
function sync(d,pid=p?.id,cid=c?.id){
 data=d;p=d.projects.find(x=>x.id===pid)||d.projects[0];c=p.chats.find(x=>x.id===cid)||p.chats[0]
}
function render(end=false){
 scheduleMirror()
 const editing=document.activeElement?.id==='prompt',cursor=$('#prompt')?.selectionStart
 let y=$('.transcript')?.scrollTop||0
 const x=cfg(),page=Object.keys(tabs).slice(0,4),demo=p.demo
 app.className=fold?'fold':''
 app.innerHTML=`<div class="stack"><button class="bare brand" data-go="fold" title="Mostrar u ocultar proyectos"><svg viewBox="0 0 42 34" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="21" cy="17" r="12"/><ellipse cx="21" cy="17" rx="22" ry="4.6" transform="rotate(-33 21 17)"/></svg><span>Slop Factory</span></button>
 <div class="row grow shell"><nav>${btn('project','','folder-plus','','Crear o vincular proyecto')}${Object.entries(tabs).map(([t,i])=>btn('tab:'+t,'',i,tab===t?'active':'bare',t)).join('')}${btn('settings','','settings','bare','Configuración')}</nav>
 <aside class="stack grow"><div class="spread"><h3>Proyectos</h3>${btn('project','','plus','bare','Vincular o crear')}</div><div class="scroll grow">
 ${data.projects.map(a=>`<button class="project" data-go="project:${a.id}" title="${esc(a.path)}">${ic(a===p?'chevron-down':'chevron-right')}${ic('folder')}<span class="cut">${esc(a.name)}</span>${a.demo?'<small>Demo</small>':''}</button>${p===a?p.chats.map(k=>btn('chat:'+k.id,k.name,'message-circle','chatlink '+(k===c&&tab==='Chat'?'active':''))).join('')+btn('new','Nuevo chat','plus','chatlink muted'):''}`).join('')}</div>
 <div class="stack tools">${btn('native','Anexar proyecto','link')}${btn('project','Vincular carpeta','folder-plus')}${btn('tab:Uso y límites','Uso y límites','chart-column')}${btn('tab:Protocolos','Protocolos','file-text')}</div></aside></div></div>
 <main class="stack"><header class="spread"><canvas></canvas><div class="stack"><div class="row"><h1 class="cut">${esc(p.name)}</h1><span class="path cut" title="${esc(p.path)}">${ic('folder')}  ${esc(p.path)}</span></div><div class="row small">${meter(progress())} ${progress()} % ${demo?'<span class="tag">Demostración</span>':''}</div></div>${btn('task','Tarea','plus','primary')}</header>
 <div class="spread switch"><div class="row tabs">${page.map(t=>btn('tab:'+t,t,tabs[t],t===tab?'active':'bare')).join('')}</div>${tab==='Chat'?'<div class="row">'+btn('notes','','notebook-pen','bare','Notas y tarea vinculada')+btn('hide','','panel-right','bare','Panel de contexto')+'</div>':''}</div>
 <div class="content">${tab==='Chat'?chat():tab==='Uso y límites'?usage():tab==='Protocolos'?rules():tasks()}</div></main>
 <footer class="spread">${quotaBar()}</footer>`
 paintMeters()
 if(tab==='Mapa')layout()
 const list=$('.transcript');if(list)list.scrollTop=end?list.scrollHeight:y
 mountain()
 if(editing&&$('#prompt')){$('#prompt').focus();$('#prompt').setSelectionRange(cursor,cursor)}
}
function progress(){return p.demo?68:p.tasks.length?Math.round(p.tasks.filter(t=>t.status===3).length/p.tasks.length*100):0}
function mountain(){
 const canvas=$('canvas');if(!canvas)return
 const w=canvas.clientWidth,h=canvas.clientHeight;canvas.width=w*2;canvas.height=h*2;const g=canvas.getContext('2d');g.scale(2,2)
 const fill=g.createLinearGradient(w*.15,0,w,0);fill.addColorStop(0,'#af6eff00');fill.addColorStop(.62,'#c581fd9a');fill.addColorStop(1,'#9657cb45')
 g.strokeStyle=fill;g.lineWidth=.75
 function point(x,t){const bump=(a,d)=>Math.exp(-(((x-a)/d)**2));return [w*x,h*(.86+.12*t-(.78*(1-.9*t)*bump(.74-.11*t,.074)+.44*bump(.58+.17*t,.062)+.49*bump(.91+.07*t,.075)+.15*bump(.38+.12*t,.06))*.88+.05*Math.sin(38*x+t*8))]}
 for(let j=0;j<=21;j++){g.beginPath();for(let i=0;i<=350;i++)g.lineTo(...point(i/350,j/21));g.stroke()}
 g.globalAlpha=.64
 for(let j=0;j<143;j++){g.beginPath();for(let i=0;i<=30;i++)g.lineTo(...point(j/142-.04*i/30,i/30));g.stroke()}
}
function codexLink(){
 const id=c.messages.findLast(m=>m.by==='Codex'&&m.session)?.session||(c.native?.agent==='Codex'?c.native.session:null)
 if(!id||!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id))return ''
 return '<a class="native" href="codex://threads/'+id+'" title="Abrir el último hilo de Codex de esta conversación">'+ic('external-link')+' Abrir en Codex</a>'
}
const md=window.markdownit({html:false,breaks:true,linkify:false}).disable(['image','link','autolink'])
const oauth=m=>m?.error&&/oauth session expired|failed to authenticate|authentication_error|not logged in|invalid oauth/i.test(m.text)
function eventText(m){
 if(oauth(m))return 'Claude Code no pudo autenticar este intento. El relevo no se completó.'
 if(m.error&&m.text.includes('model_not_in_accessible_catalog'))return 'Intento anterior rechazado por el modelo configurado.'
 return m.text
}
function messageMarkup(m){
 if(m.by==='Sistema')return '<div class="event '+(m.error?'err':'')+'">'+esc(eventText(m))+'</div>'
 if(m.by==='Tú')return '<div class="message mine"><div class="bubble">'+esc(m.text)+'</div></div>'
 const mode=m.permissions==='acceptEdits'?' · Edición':m.permissions==='dontAsk'?' · Lectura':''
 const denied=m.denied?.length?'<small class="err">Herramientas denegadas por Claude Code · '+esc(m.denied.join(', '))+'</small>':''
 const tokens=!p.demo&&m.tokens!=null?' · '+m.tokens.toLocaleString('es-CL')+' tokens':''
 const time=m.date?new Date(m.date).toLocaleTimeString('es-CL',{hour:'2-digit',minute:'2-digit'}):''
 return '<div class="message"><div class="row">'+mark(m.by)+'<b>'+esc(m.by)+'</b><small>'+esc(m.model)+(m.external?" · Desde el entorno nativo":"")+mode+tokens+' '+time+'</small></div><div class="bubble formatted">'+md.render(m.text)+'</div>'+denied+'</div>'
}
let authState='',authInterval
function authArea(){
 const last=c.messages.at(-1)
 const relevant=!p.demo&&cfg().agent==='Claude'
 let html=''
 if(relevant){
 const status=authState|| (oauth(last)?'expired':'')
 const label=({connected:'Sesión de Claude Code detectada',expired:'Claude Code necesita iniciar sesión',pending:'Completa el acceso en tu navegador',missing:'Falta la CLI de Claude Code',unknown:'No se pudo verificar la sesión'})[status]||'Sesión de Claude Code'
 html='<div class="row wrap"><span class="grow">'+label+'</span>'+btn('checkauth','','refresh-cw','bare','Verificar sesión')+(status==='pending'||status==='missing'?'':btn('login',status==='connected'?'Reconectar':'Conectar Claude','external-link',''))+'</div>'
 }
 if(last?.error)html+='<div class="spread"><small>Revisa el mensaje antes de enviarlo.</small>'+btn('recover','Recuperar mensaje','refresh-cw','')+'</div>'
 return html?'<div class="hint small">'+html+'</div>':''
}
async function checkAuth(login=false){
 const r=await api(login?'claudeLogin':'claudeStatus')
 authState=r.status
 const slot=$('#authslot')
 if(slot)slot.innerHTML=authArea()
 clearTimeout(authInterval)
 if(authState==='pending')authInterval=setTimeout(()=>checkAuth().catch(e=>note(e.message)),4000)
 if(authState==='connected'&&login)note('Claude Code conectado')
}


let pulling=false,mirrorTimer,lastKey=''
function nativeId(a){
 return c.messages.findLast(m=>m.by===a&&m.session)?.session||(a==='Claude'&&c.consoleSession)||(c.native?.agent===a&&c.native.session)
}
function nativeButtons(a){
 const cli=a==='Claude'&&!p.demo?btn('terminal','Delegar en terminal','external-link'):''
 if(!nativeId(a))return cli
 return cli+(a==='Claude'?btn('desktop','Claude Desktop','external-link'):a==='Gemini'?'<small>Antigravity</small>':codexLink())+btn('syncNative','','refresh-cw','bare','Sincronizar con '+a)
}
function scheduleMirror(){
 const key=[p.id,c.id,tab,cfg().agent,nativeId(cfg().agent)].join('/')
 if(lastKey===key)return
 lastKey=key;clearTimeout(mirrorTimer);mirrorTimer=setTimeout(()=>pull(false),450)
}
async function pull(manual){
 if(!c||p.demo||tab!=='Chat'||dialog.open||busy||current()||pulling)return
 const agent=cfg().agent,id=c.id
 if(!nativeId(agent))return
 pulling=true
 try{
 const res=await api('mirror',{agent})
 if(c.id!==id||busy||current()||dialog.open)return
 if(res.count!==c.messages.length){
 const d=await api('state')
 if(c.id!==id||busy||current()||dialog.open)return
 const box=$('.transcript'),bottom=box&&box.scrollHeight-box.scrollTop-box.clientHeight<70
 sync(d);render(bottom);if(data.jobs.length)poll()
 }
 if(manual)note(res.added?'Turnos recuperados · '+res.added:'Historial al día')
 }catch(e){if(manual)note(e.message)}finally{pulling=false}
}
window.addEventListener('focus',()=>{if(data)pull(false)})
setInterval(()=>{if(data&&!document.hidden)pull(false)},20000)


function chat(){
 const x=cfg(),t=taskOf(),last=c.messages.findLast(m=>agents.includes(m.by)),job=current(),running=job?.chat===c.id
 let models=x.agent==='Codex'?(meta.models||[]).map(m=>m.name):x.agent==='Claude'?['haiku','sonnet','opus']:meta.gemini||[]
 if(x.model&&!models.includes(x.model))models.push(x.model)
 const eff=x.agent==='Gemini'&&x.model?[]:meta.models?.find(m=>x.agent==='Codex'&&m.name===(x.model||defaultModel()))?.efforts||['low','medium','high']
 return `<div class="stack card chat"><div class="spread"><h2 class="cut grow">${esc(c.name)}</h2>${nativeButtons(x.agent)}${btn('notes',t?'#'+t.id.slice(0,5):'Vincular tarea','link','bare')}</div>
 <div class="grow scroll transcript">${c.messages.length?c.messages.map(messageMarkup).join(''):`<div class="empty"><h2>${esc(p.name)}</h2><p>${p.demo?'Vincula un proyecto para empezar a trabajar.':c.native?.agent==='Gemini'?'Se intentará reanudar el chat en Antigravity si coincide la carpeta.':c.native?.session?'Sesión vinculada. Al enviar, se reanuda la conversación en su entorno original.':'Elige un agente y describe lo que quieres hacer.'}</p>${btn(p.demo?'project':'notes',p.demo?'Vincular proyecto':'Añadir contexto','notebook-pen','')}</div>`}
 ${running?`<div class="message">${mark(job.agent)} ${job.agent}<div class="bubble" id="live">${esc(job.text||'Trabajando…')}</div></div>`:''}</div>
 ${p.demo?`<div class="spread small muted">Chat de ejemplo · Cuotas de cuenta en la barra inferior ${btn('project','Usar mi carpeta','folder','')}</div>`:''}
 ${x.agent==='Claude'&&c.consolePending?'<div class="spread small"><span class="cut">En Claude Code · '+esc(c.consolePending.slice(0,60))+'</span>'+btn('recoverConsole','Recuperar borrador','refresh-cw')+'</div>':''}<div id="authslot">${authArea()}</div><div class="composer"><textarea id="prompt" rows="2" placeholder="${p.demo?'Vincula una carpeta para conversar…':'Continúa la conversación…'}">${esc(draft[c.id])}</textarea>
 <div class="row">${btn('notes','','plus','','Añadir contexto')}${select('agent',agents,x.agent,'Agente')}${select('model',[['',defaultLabel(x.agent)],...models],x.model,'Modelo')}${select('effort',[['','Esfuerzo'],...eff.filter(a=>['low','medium','high','xhigh'].includes(a)).map(a=>[a,({low:'Bajo',medium:'Medio',high:'Alto',xhigh:'Muy alto'})[a]||a])],x.effort,'Esfuerzo')}${btn('mode',x.write?'Edición':x.agent==='Gemini'?'Plan':'Lectura',x.write?'pencil':'shield-check',x.write?'active':'', 'Permisos de la sesión')}${job?btn('stop','','square','send primary','Detener'):btn('send','','send-horizontal','send primary','Enviar')}</div></div></div>
 ${hide?'':`<div class="inspect card stack scroll"><div class="spread"><h3>${t?'Tarea #'+t.id.slice(0,5):'Contexto del chat'}</h3>${btn('notes','','ellipsis','bare','Editar detalles')}</div>${t?select('status',statuses.map((s,i)=>[i,s]),t.status,'Estado'):btn('tasklink','Crear tarea','plus','')}
 <section><div class="spread"><b>Sesión actual</b>${!p.demo&&last?.context!=null?last.context+'%':'—'}</div>${meter(p.demo?null:last?.context)}<small>${!p.demo&&last?.context!=null?'Contexto utilizado':'Sin medición de contexto'}</small></section>
 ${linkedInfo()}<section><b>Archivos detectados</b>${p.files.map(f=>`<div class="row">${ic('file-text')}${f}</div>`).join('')||'<p class="muted">Sin archivos de reglas</p>'}</section>
 <section><div class="spread"><b>Notas de relevo</b>${btn('notes','','pencil','bare','Editar notas')}</div><p class="muted">${esc(c.notes||'Sin notas adicionales')}</p></section>
 ${btn('handoff','Cambiar agente','arrow-left-right','')}${btn('tab:Protocolos','Protocolos','book-open','bare')}</div>`}`
}
function card(t){return `<div class="task stack card" data-task="${t.id}"><div class="spread"><small>#${t.id.slice(0,5)}</small>${btn('task:'+t.id,'','pencil','bare','Editar tarea')}</div><b>${esc(t.name)}</b><div class="row">${mark(t.agent)}${select('owner',[['','Sin asignar'],...agents],t.agent,'Agente asignado')}</div>${select('stage',statuses.map((s,i)=>[i,s]),t.status,'Estado')}${btn('open:'+t.id,'Abrir chat','message-circle','bare')}</div>`}
function tasks(){
 if(!p.tasks.length)return `<div class="card empty"><h2>Sin tareas</h2><p>Organiza el trabajo en tareas y subtareas.</p>${btn('task','Nueva tarea','plus','primary')}</div>`
 if(tab==='Tablero')return `<div class="board scroll">${statuses.map((s,i)=>`<div class="lane stack"><h3 class="s${i}">${s} · ${p.tasks.filter(t=>t.status===i).length}</h3>${p.tasks.filter(t=>t.status===i).map(card).join('')}</div>`).join('')}</div>`
 if(tab==='Mapa')return `<div class="map card grow scroll"><div class="plane"><svg class="wires"></svg>${p.tasks.map(card).join('')}</div></div>`
 function tree(id=''){return p.tasks.filter(t=>(t.parent||'')===id).map(t=>`<div class="stack"><div class="taskline card row" data-task="${t.id}"><span class="s${t.status}">${ic(['circle','circle-dot','clock','circle-check'][t.status])}</span>${btn('task:'+t.id,t.name,'','bare grow')}${mark(t.agent)}<small>${esc(t.agent)}</small>${select('stage',statuses.map((s,i)=>[i,s]),t.status,'Estado')}${btn('child:'+t.id,'','plus','bare','Añadir subtarea')}${btn('open:'+t.id,'','message-circle','bare','Abrir chat')}</div><div class="sub stack">${tree(t.id)}</div></div>`).join('')}
 return `<div class="grow scroll"><div class="stack">${tree()}</div></div>`
}
function layout(){
 const plane=$('.plane'),by=id=>p.tasks.find(t=>t.id===id),depth=t=>t.dep?1+depth(by(t.dep)):0
 const cols=p.tasks.map(depth),n=Math.max(...cols)+1,rows=Array.from({length:n},(_,i)=>cols.filter(x=>x===i).length)
 const w=Math.max(plane.parentElement.clientWidth/n,248),h=Math.max(plane.parentElement.clientHeight,Math.max(...rows)*236)
 plane.style.width=w*n+'px';plane.style.height=h+'px';const pts={}
 plane.querySelectorAll('.task').forEach((el,i)=>{const k=cols[i],x=w*(k+.5),y=h*(cols.slice(0,i).filter(j=>j===k).length+.5)/rows[k]
 el.style.left=x-99+'px';el.style.top=y-el.offsetHeight/2+'px';pts[el.dataset.task]=[x,y]})
 $('.wires').innerHTML=p.tasks.filter(t=>t.dep).map(t=>{let [x,y]=pts[t.dep],[a,b]=pts[t.id],m=(x+a)/2;return `<path fill="none" stroke="#be92ec" stroke-width="2" d="M${x} ${y} C${m} ${y} ${m} ${b} ${a} ${b}"/>`}).join('')
}
function usage(){
 const ms=p.demo?[]:p.chats.flatMap(k=>k.messages.filter(m=>agents.includes(m.by)))
 return `<div class="grow scroll stack"><div class="spread"><h2>Cuotas de cuenta</h2>${btn('refresh',loading?'Consultando…':'Actualizar','refresh-cw','')}</div>
 <div class="metrics">${agents.map(quotaCard).join('')}</div>
 <p class="muted">${meta.at?'Última consulta '+new Date(meta.at).toLocaleTimeString('es-CL'):'Sin consulta'} · Hora local · La cuota abarca todos los proyectos. Un guion indica que falta la medición.</p>
 ${p.demo?'<div class="hint">Atlas CRM es una demostración. Las cuotas de arriba corresponden a las cuentas conectadas. Sus mensajes de ejemplo no cuentan como consumo.</div>':`<h2>Rendimiento · ${esc(p.name)}</h2>`}
<div class="card scroll" ${p.demo?'hidden':''}><table><thead><tr><th>Agente</th><th>Modelo</th><th>Turnos</th><th>Tokens registrados</th><th>Tiempo medio</th></tr></thead><tbody>${Object.values(Object.groupBy(ms,m=>m.by+'/'+m.model)).map(group=>`<tr><td>${group[0].by}</td><td>${esc(group[0].model)}</td><td>${group.length}</td><td>${group.some(m=>m.tokens!=null)?group.reduce((s,m)=>s+(m.tokens||0),0).toLocaleString('es-CL'):'—'}</td><td>${group[0].seconds!=null?Math.round(group.reduce((s,m)=>s+m.seconds,0)/group.length)+' s':'—'}</td></tr>`).join('')}</tbody></table>${ms.length?'':'<p class="hint">Aún no hay respuestas en este proyecto.</p>'}</div></div>`
}
function rules(){return `<div class="card grow scroll stack"><h2>Protocolos compartidos</h2><p class="muted">Se incluyen en las solicitudes de Slop Factory. Los archivos nativos se conservan en su carpeta.</p>
<label>Reglas generales · todos los proyectos<textarea id="global" rows="5" maxlength="1600" ${p.demo?'disabled':''}>${esc(data.rules)}</textarea></label><label>Reglas de ${esc(p.name)}<textarea id="rules" rows="6" maxlength="2400">${esc(p.rules)}</textarea></label>
<div class="spread"><small id="estimate"></small>${btn('saveRules','Guardar reglas','check','primary')}</div></div>`}
function modal(title,html,submit,fn){
 dialog.innerHTML=`<form class="stack"><div class="spread"><h2>${esc(title)}</h2>${btn('close','','x','bare','Cerrar')}</div>${html}<div class="err" id="error"></div><div class="row">${btn('close','Cancelar','','')}<div class="grow"></div><button class="primary">${submit}</button></div></form>`
 dialog.showModal()
 $('form').onsubmit=async e=>{e.preventDefault();const f=e.currentTarget;const submit=f.querySelector('.primary');submit.disabled=true;try{await fn(Object.fromEntries(new FormData(f)));dialog.close()}catch(e){$('#error').textContent=e.message}finally{submit.disabled=false}}
}
const field=(label,id,v='',placeholder='')=>`<label>${esc(label)}<input name="${id}" value="${esc(v)}" placeholder="${esc(placeholder)}" maxlength="${id==='path'?1000:100}"></label>`
function projectDialog(){modal('Añadir proyecto',`${btn('native','Anexar desde Codex, Claude o Antigravity','link','')}<label>Ubicación${select('mode',[['link','Vincular carpeta existente'],['create','Crear dentro de otra carpeta']],'link')}</label><div class="row"><label class="grow">Carpeta existente o directorio de destino<input name="path" required placeholder="D:\\Clientes"></label>${btn('pick','Examinar','folder','')}</div>${field('Nombre · obligatorio al crear','name','','Nombre de la carpeta')}<small>Vincula solo carpetas de confianza. Los agentes usarán esa ruta y sus configuraciones nativas. Los archivos no se trasladan.</small>`,'Añadir proyecto',async b=>{sync(await api('project',{...b,create:b.mode==='create'}),null,null);tab='Chat';render()})}
const taskOptions=id=>[['','Ninguna'],...p.tasks.filter(t=>t.id!==id).map(t=>[t.id,t.name])]
function taskDialog(id,parent,link){
 const t=p.tasks.find(k=>k.id===id)||{}
 modal(id?'Editar tarea':'Nueva tarea',field('Nombre','name',t.name||(link?c.name:''))+`<label>Responsable actual${select('agent',[['','Sin asignar'],...agents],t.agent)}</label><label>Estado${select('status',statuses.map((s,i)=>[i,s]),t.status||0)}</label><label>Subtarea de${select('parent',taskOptions(id),parent||t.parent)}</label><label>Depende de · mapa${select('dep',taskOptions(id),t.dep)}</label><label class="check"><input type="checkbox" name="link" ${link?'checked':''}>Vincular al chat actual</label>`,'Guardar',async b=>{sync(await api('task',{...b,id}));if(!id&&!b.link)tab='Tareas';render()})
}
function notes(){modal('Contexto del chat',field('Nombre','name',c.name)+`<label>Tarea vinculada${select('task',taskOptions(),c.task)}</label><label>Notas para la próxima sesión<textarea name="notes" rows="6" maxlength="1600">${esc(c.notes)}</textarea></label><small>Las notas acompañan al resumen de mensajes al cambiar de agente o abrir una sesión nueva.</small>`,'Guardar',async b=>{sync(await api('notes',b));render()})}
function handoff(agent){
 const x=cfg(),last=c.messages.findLast(m=>agents.includes(m.by))
 modal('Continuar con otro agente',`<h3>${esc(c.name)}</h3><label>Próximo agente${select('target',agents.map(a=>[a,a+(data.available[a]?'':' · CLI no detectada')]),agent||agents.find(a=>a!==x.agent&&data.available[a]))}</label>
 <div class="hint">Se retomará el hilo de ese agente en este chat. Si aún no existe, se creará al enviar. Se conservará el hilo completo en Slop Factory. El agente recibirá las reglas, las notas y un extracto de hasta cinco mensajes recientes.</div>
 <label>Avance y próximo paso<textarea rows="4" maxlength="1600" name="notes">${esc(c.notes||last?.text.slice(-500))}</textarea></label><small>Revisa el contenido antes de enviarlo a otro proveedor. No se enviará nada hasta que pulses Enviar.</small>`,'Preparar relevo',async b=>{
 sync(await api('notes',{name:c.name,task:c.task,notes:b.notes}));choice[c.id]={agent:b.target,model:'',effort:'',write:false,fresh:false};render();note('Relevo preparado · añade tu instrucción y pulsa Enviar')})
}
async function send(){
 if(busy||current())return
 if(p.demo)return projectDialog()
 const x=cfg(),text=$('#prompt').value.trim();if(!text)return
 if(!data.available[x.agent])return note('Conector no disponible. Elige otro agente.')
 const model=x.model||(x.agent==='Codex'?defaultModel():'')
 if(x.agent==='Codex'&&!meta.models?.some(m=>m.name===model)){
 note('Actualizando el catálogo. Revisa el modelo y vuelve a pulsar Enviar.')
 return refresh()
 }
 const id=c.id
 busy=true
 try{if(x.agent==='Claude'){await checkAuth();if(['expired','pending','missing'].includes(authState)||id!==c.id)return}sync(await api('send',{...x,model,text}));delete draft[id];x.fresh=false;render(true);poll()}finally{busy=false}
}
async function poll(){
 if(!data.jobs.length)return
 try{const d=await api('state'),was=current();sync(d)
 if(was&&!current()){if(oauth(c.messages.at(-1)))authState='expired';render(true);refresh(false)}
 else if($('#live')&&current()){$('#live').textContent=current().text||'Trabajando…'}
 }catch(e){note(e.message)}
 if(data.jobs.length)setTimeout(poll,1300)
}
async function refresh(visible=true){
 if(loading)return
 loading=true;updateQuotas()
 try{meta={...await api('info'),at:Date.now()}}
 catch(e){meta={limitsError:true};if(visible)note(e.message)}
 finally{
 loading=false;updateQuotas()
 const picker=$('select[name=model]')
 if(picker&&cfg().agent==='Gemini'&&meta.gemini?.length&&!cfg().model&&document.activeElement!==picker)picker.innerHTML=opts([['',defaultLabel('Gemini')],...meta.gemini],'')
 if(picker&&cfg().agent==='Codex'&&meta.models?.length&&!cfg().model&&document.activeElement!==picker)
 picker.innerHTML=opts([['',defaultLabel('Codex')],...meta.models.map(m=>m.name)],'')
 }
}
async function click(action){
 const [k,id]=action.split(':')
 if(k==='window'){windowMins=windowMins===300?10080:300;updateQuotas();return}
 if(k==='close')return dialog.close()
 if(k==='pick'){try{const r=await api('pick');if(r.path)$('input[name=path]').value=r.path}catch(e){$('#error').textContent=e.message}return}
 if(k==='native'){dialog.close();return nativeDialog()}if(k==='project'&&!id)return projectDialog()
 if(k==='project'){sync(data,id,null);tab='Chat';if(innerWidth<760)fold=true}
 if(k==='fold')fold=!fold
 if(k==='hide')hide=!hide
 if(k==='tab'){tab=id;if(tab==='Uso y límites'&&!meta.at)return refresh()}
 if(k==='chat'){sync(data,p.id,id);tab='Chat';if(innerWidth<760)fold=true}
 if(k==='task'||k==='child'||k==='tasklink')return taskDialog(k==='task'?id:null,k==='child'?id:null,k==='tasklink')
 if(k==='new'||k==='open'){
 const old=p.chats.find(z=>z.task===id&&id),t=p.tasks.find(t=>t.id===id)
 if(old)sync(data,p.id,old.id);else sync(await api('chat',{task:id,name:t?.name}),p.id,null)
 tab='Chat';if(t?.agent&&cfg().agent!==t.agent)return renderAndHandoff(t.agent)
 }
 if(k==='settings')return modal('Proyecto y conexiones',`<p>${esc(p.name)} · ${esc(p.path)}</p>${agents.map(a=>`<div class="spread">${a}<small>${data.available[a]?'CLI detectada':'CLI no detectada'}</small></div>`).join('')}<small>Los chats se guardan localmente. Desvincular elimina el historial de Slop Factory para este proyecto y conserva la carpeta original.</small>${p.demo?'':'<label class="check"><input required type="checkbox">Confirmo eliminar este historial local</label>'}`,p.demo?'Listo':'Desvincular',async()=>{if(!p.demo){sync(await api('unlink'),null,null);tab='Chat';render()}})
 if(k==='notes')return notes()
 if(k==='handoff')return handoff()
 if(k==='mode'){const x=cfg();if(x.write)x.write=false;else return modal('Permitir edición',`<p>${esc(p.path)}</p><p>${x.agent==='Claude'?'Claude Code podrá crear y modificar archivos en esta carpeta. No se habilitan comandos ni servidores MCP.':x.agent==='Gemini'?'Antigravity podrá editar archivos en la carpeta. Se rechazan solicitudes de aprobación adicionales.':'Codex podrá modificar archivos y ejecutar comandos dentro de su entorno de trabajo.'} Esta opción se mantiene en este chat hasta desactivarla o cambiar de agente.</p><small>Las restricciones del entorno nativo siguen vigentes. Se conserva la sesión nativa.</small>`,'Permitir edición',async()=>{x.write=true;render()})}
 if(k==='recoverConsole'){if($('#prompt').value.trim())return note('Ya tienes un borrador.');return modal('Recuperar instrucción','<p>Esto no detiene Claude Code. Comprueba que la terminal haya terminado antes de volver a enviar.</p>','Recuperar',async()=>{const text=c.consolePending;sync(await api('recoverConsole'));draft[c.id]=text;render()})}
 if(k==='terminal'){
 const x=cfg(),text=$('#prompt').value.trim(),id=c.id
 if(!text)return note('Escribe primero la instrucción para Claude Code.')
 if(current()||busy)return note('Espera a que termine el turno.')
 return modal('Delegar en Claude Code','<p>'+esc(p.path)+'</p><p>Se abrirá una terminal interactiva con los permisos y reglas de Claude Code. Podrá modificar archivos y ejecutar comandos según esa configuración. Revisa las solicitudes en la terminal.</p><small>El mensaje y el contexto se pasan como argumentos locales. Evita incluir secretos. No envíes otro turno hasta que termine.</small>','Abrir y enviar',async()=>{
 if(c.id!==id||current()||busy)throw Error('El chat cambió o está ocupado.')
 busy=true
 try{const d=await api('terminal',{text,model:x.model,effort:x.effort});sync(d);delete draft[id];render(true);note('Claude Code abierto · esperando la respuesta nativa')}finally{busy=false}
 })
 }
 if(k==='syncNative')return pull(true)
 if(k==='desktop'){await api('desktop');return note('Apertura solicitada en Claude Desktop')}
 if(k==='refresh')return refresh()
 if(k==='saveRules'){sync(await api('rules',{global:$('#global').value,rules:$('#rules').value}));note('Reglas guardadas')}
 if(k==='login')return checkAuth(true);if(k==='checkauth')return checkAuth();if(k==='recover'){const box=document.querySelector('#prompt');if(box.value.trim())return note('Ya tienes un borrador. Se conservó su contenido.');box.value=draft[c.id]=c.messages.findLast(m=>m.by==='Tú')?.text||'';box.focus();return} if(k==='send')return send()
 if(k==='stop'){await api('stop');return}
 render(true);estimate()
}
function renderAndHandoff(a){render();handoff(a)}
function estimate(){if($('#estimate'))$('#estimate').textContent='≈ '+Math.ceil(($('#global').value.length+$('#rules').value.length)/4)+' tokens compartidos · estimación'}
document.addEventListener('click',e=>{const el=e.target.closest('[data-go]');if(el)click(el.dataset.go).catch(e=>note(e.message))})
app.addEventListener('change',async e=>{
 if(e.target.tagName!=='SELECT')return
 const el=e.target,v=el.value,n=el.name,x=cfg()
 if(n==='agent'){el.value=x.agent;if(c.messages.some(m=>agents.includes(m.by)))return handoff(v);choice[c.id]={agent:v,model:'',effort:'',write:false}}
 if(n==='model'){x.model=v;x.effort=''}
 if(n==='effort')x.effort=v
 if(['stage','owner','status'].includes(n)){
 const t=n==='status'?taskOf():p.tasks.find(t=>t.id===el.closest('[data-task]').dataset.task)
 try{sync(await api('task',{...t,[n==='owner'?'agent':'status']:v}))}catch(e){note(e.message)}
 }
 render()
})
app.addEventListener('input',e=>{if(e.target.id==='prompt')draft[c.id]=e.target.value;estimate()})
app.addEventListener('keydown',e=>{if(e.target.id==='prompt'&&e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();send().catch(e=>note(e.message))}})
window.addEventListener('resize',()=>{mountain();if(tab==='Mapa')layout()})
api('state').then(d=>{sync(d);render(true);poll();refresh(false)}).catch(e=>note(e.message))
setInterval(()=>api('ping').catch(()=>note('Servidor desconectado. Vuelve a abrir Slop Factory.')),45000)


function checkTime(){
 if(document.hidden||!data)return
 if(!meta.at||Date.now()-meta.at>120000||(meta.limits||[]).some(l=>l.reset&&l.reset*1000<=Date.now()&&l.reset*1000>meta.at))refresh(false)
}
setInterval(checkTime,15000)
document.addEventListener('visibilitychange',checkTime)





async function nativeDialog(){
 let items=[],hits=[],selected,errors=[]
 const names={Codex:'Codex',Claude:'Claude Code',Gemini:'Antigravity'}
 modal('Anexar proyecto existente',`<div id="sources" class="row wrap">${agents.map(a=>btn('source:'+a,names[a],'','')).join('')}</div>
 <input aria-label="Buscar proyecto" name="filter" placeholder="Buscar por nombre o ruta…">
 <label>Proyecto de origen<select name="src" size="5"></select></label>
 <small id="match">Buscando en los índices locales…</small>
 <div class="row" id="pickroot" hidden><input class="grow" name="path" placeholder="Carpeta local para esta conversación">${btn('pick','Examinar','folder','')}</div>
 <label>Conversación<select name="session"></select></label>
 <div id="explain" class="hint small"></div>`,'Anexar y abrir',async b=>{
 if(!selected)throw Error('Selecciona un proyecto.')
 const d=await api('attach',{agent:selected.agent,nativeId:selected.id,root:selected.path,session:b.session,path:b.path})
 sync(d,d.target.pid,d.target.cid);delete choice[c.id]
 tab='Chat';if(innerWidth<760)fold=true
 render(true);note('Proyecto vinculado · Se conservó la carpeta original')
 })
 const form=dialog.querySelector('form'),q=form.elements,submit=form.querySelector('.primary')
 let source='Codex';submit.disabled=true
 function pick(){
 selected=hits[q.src.selectedIndex]
 submit.disabled=!selected
 $('#pickroot').hidden=!selected||!!selected.path
 q.path.required=!!selected&&!selected.path
 if(!selected){
 q.session.innerHTML='';$('#match').textContent=errors.includes(source)?'No se pudo leer el índice local de '+names[source]:'No hay coincidencias con carpeta disponible.'
 $('#explain').textContent='Comprueba que usas la misma cuenta local y que la carpeta está disponible.';return
 }
 const known=data.projects.find(a=>!a.demo&&selected.path&&a.path.toLowerCase()===selected.path.toLowerCase())
 $('#match').textContent=(known?'Se anexará a '+known.name+' · ':'')+(selected.path||'Elige una carpeta para esta conversación.')
 q.session.innerHTML=opts([...(selected.path?[['','Nuevo chat en el proyecto']]:[]),...selected.sessions.map(t=>[t.id,(t.date?new Date(t.date).toLocaleDateString('es-CL')+' · ':'')+t.name+' · '+t.id.slice(0,8)])],'')
 $('#explain').textContent=source==='Gemini'?'Los chats con carpeta se reanudan en Antigravity. Los que carecen de carpeta solo se vinculan como referencia.':'Se conservan los archivos y reglas. Si eliges una conversación, el próximo envío la reanuda en su servicio. Se importarán los turnos de texto completados al abrir el chat. Vincula solo proyectos de confianza.'
 }
 function draw(){
 hits=items.filter(v=>v.agent===source&&(v.name+' '+v.path).toLowerCase().includes(q.filter.value.trim().toLowerCase()))
 q.src.innerHTML=opts(hits.map((v,i)=>[i,v.name+' · '+(v.path||'Sin ruta')+' ('+v.sessions.length+')']),0)
 form.querySelectorAll('#sources button').forEach((b,i)=>{b.classList.toggle('active',source===agents[i]);b.textContent=names[agents[i]]+' · '+items.filter(t=>t.agent===agents[i]).length})
 pick()
 }
 try{
 const d=await api('discover');if(!form.isConnected)return
 items=d.items;errors=d.errors
 form.querySelectorAll('#sources button').forEach((el,i)=>el.onclick=ev=>{ev.stopPropagation();source=agents[i];q.filter.value='';draw()})
 q.filter.oninput=draw;q.src.onchange=pick;draw()
 }catch(e){if(form.isConnected)$('#error').textContent='No se pudo consultar el catálogo. Si acabas de actualizar, reinicia Slop Factory.'}
}
function linkedInfo(){
 const src=c.native,links=Object.keys(p.links||{})
 if(!links.length&&!nativeId('Gemini'))return ''
 const label=a=>a==='Gemini'?'Antigravity':a
 return `<section><b>Proyectos vinculados</b>${nativeId('Gemini')&&!links.includes('Gemini')?'<small>Antigravity · sesión por carpeta</small>':''}${links.map(a=>'<div class="row">'+mark(a)+esc(label(a))+'</div>').join('')}${src?.session?'<p class="small muted">Origen · '+label(src.agent)+' · '+esc(src.session.slice(0,8))+'</p>':''}</section>`
}



