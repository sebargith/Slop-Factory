const {chromium}=require('playwright-core')
;(async()=>{
const s=require('child_process').spawn(process.execPath,['outputs/SlopFactory/server.mjs'],{env:{...process.env,SF_PORT:'48269',SF_DATA:process.cwd()+'/work/test/'+Date.now()}})
await new Promise(r=>s.stdout.once('data',r))
const b=await chromium.launch({channel:'msedge',headless:true})
try{
const page=await b.newPage({viewport:{width:1440,height:870}})
page.setDefaultTimeout(3500)
page.on('pageerror',e=>console.log('error',e.message))
page.on('console',e=>{if(e.type()==='error') console.log(e.text())})
await page.goto('http://127.0.0.1:48269')
page.on('response',async r=>{if(r.status()===400)console.log(r.request().postData(),await r.text())});const go=async k=>page.locator('[data-go="'+k+'"]:visible').last().click()
const submit=async()=>{await page.locator('dialog .primary').click();await page.waitForSelector('dialog',{state:'hidden'})}
await page.waitForSelector('canvas')
await page.screenshot({path:'work/start.png'})
for(const t of ['Tareas','Tablero','Mapa','Uso y límites','Protocolos','Chat']){
 await go('tab:'+t);console.log(t,await page.locator('.content').innerText().then(s=>s.slice(0,42)))
 if(t==='Mapa')await page.screenshot({path:'work/map.png'})
}
await go('project');await page.fill('input[name=path]',process.cwd()+'\\work\\test');await page.selectOption('select[name=mode]','create');await page.fill('input[name=name]','test'+Date.now());await submit()
await go('tasklink');await page.fill('dialog input[name=name]','Prueba de proyecto');await submit()
await go('tab:Tareas');await page.locator('[data-go^="child:"]').first().click();await page.fill('dialog input[name=name]','Subtarea');await page.selectOption('dialog select[name=dep]',{index:1});await submit()
await page.reload();await page.waitForSelector('canvas');await go('tab:Tablero');console.log('persist',await page.locator('.task').count())
await page.locator('select[name=owner]').first().selectOption('Claude');await page.waitForTimeout(350)
await go('tab:Mapa');await page.waitForSelector('.wires path',{state:'attached'})
await go('tab:Chat');await go('handoff');await submit();await page.waitForTimeout(300)
console.log('OK',await page.locator('select[name=agent]').inputValue())
}finally{s.kill();await b.close()}
})()


