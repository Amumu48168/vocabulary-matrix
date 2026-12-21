import {spawn} from 'node:child_process'
import {readFileSync,writeFileSync,mkdtempSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {setTimeout as wait} from 'node:timers/promises'
const out=process.env.OUT, cache=mkdtempSync(join(tmpdir(),'vm-review-'))
const profile=join(cache,'profile')
const chrome=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--disable-background-networking','--no-first-run','--no-default-browser-check','--disable-sync','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'})
try{
let port
for(let i=0;i<80&&!port;i++){await wait(250);try{port=readFileSync(join(profile,'DevToolsActivePort'),'utf8').split('\n')[0].trim()}catch{}}
if(!port)throw Error('chrome failed '+chrome.exitCode)
process.env.CDP_URL='http://127.0.0.1:'+port
process.env.BASE_URL='http://127.0.0.1:'+process.argv[3]
await import('./web.mjs')}finally{chrome.kill()}
