import {launchConsole,mirror} from '../outputs/SlopFactory/mirror.mjs'
import path from 'node:path'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const dir=fs.mkdtempSync(path.resolve('work/test/console-'))
const prompt='a\n"abc" & $ % | \\ Hola ñ '+String.fromCharCode(92)
fs.writeFileSync(path.join(dir,'test.cjs'),"require('fs').writeFileSync('ok.txt',process.argv[2])")
await launchConsole(process.execPath,['test.cjs',prompt],dir)
assert.equal(fs.readFileSync(path.join(dir,'ok.txt'),'utf8'),prompt)
console.log('Argumentos de consola OK')
const id='cccccccc-1111-2222-3333-444444444444'
process.env.CLAUDE_CONFIG_DIR=dir
fs.mkdirSync(path.join(dir,'projects','example'),{recursive:true})
const file=path.join(dir,'projects','example',id+'.jsonl')
const c={messages:[],consoleSession:id},p={path:dir,id:1}
function add(type,content,stop_reason){fs.appendFileSync(file,JSON.stringify({type,sessionId:id,cwd:dir,uuid:'1',message:{content,stop_reason}})+'\n')}
add('user','Solicitud actual:\nprueba ahora')
add('assistant',[{type:'tool_use'}],'tool_use')
assert.equal(await mirror(p,c,'Claude',new Map()),0)
add('assistant',[{type:'text',text:'todo ok'}],'end_turn')
assert.equal(await mirror(p,c,'Claude',new Map()),1)
assert.equal(c.messages[0].text,'prueba ahora')
assert.equal(await mirror(p,c,'Claude',new Map()),0)
console.log('Espera y sincronización sin duplicado OK')
