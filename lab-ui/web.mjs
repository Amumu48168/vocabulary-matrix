import { mkdir, writeFile } from 'node:fs/promises'

const BASE_URL = process.env.BASE_URL ?? 'http://127.0.0.1:5173'
const CDP_URL = process.env.CDP_URL ?? 'http://127.0.0.1:9222'
const OUT_DIR = process.env.OUT+'/screens'
await mkdir(OUT_DIR, { recursive: true })

const targets = await (await fetch(`${CDP_URL}/json/list`)).json()
const page = targets.find((target) => target.type === 'page')
if (!page) throw new Error('没有找到 Chrome page target')
const ws = new WebSocket(page.webSocketDebuggerUrl)
let id = 0
const pending = new Map()
ws.onmessage = (event) => {
  const message = JSON.parse(event.data)
  if (!message.id) return
  const callback = pending.get(message.id)
  if (!callback) return
  pending.delete(message.id)
  if (message.error) callback.reject(new Error(message.error.message))
  else callback.resolve(message.result)
}
await new Promise((resolve, reject) => {
  ws.onopen = resolve
  ws.onerror = () => reject(new Error('CDP 连接失败'))
})
function send(method, params = {}) {
  const requestId = ++id
  return new Promise((resolve, reject) => {
    pending.set(requestId, { resolve, reject })
    ws.send(JSON.stringify({ id: requestId, method, params }))
  })
}
async function evaluate(expression) {
  const response = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
  if (response.exceptionDetails) throw new Error(response.exceptionDetails.exception?.description ?? response.exceptionDetails.text)
  return response.result.value
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
import {readFile} from 'node:fs/promises'
import {randomUUID} from 'node:crypto'
const pw=randomUUID()
async function check(expr,label){
 for(let i=0;i<45;i++){await sleep(100);if(await evaluate(expr)){console.log('PASS '+label);return}}
 throw Error(label+' '+await evaluate("document.querySelector('[role=alert]')?.textContent"))
}
const has=t=>'document.body.innerText.includes('+JSON.stringify(t)+')'
const click=s=>evaluate('document.querySelector('+JSON.stringify(s)+').click()')
async function submit(form,...values){
 await evaluate('(()=>{const f=document.querySelector('+JSON.stringify(form)+');'+JSON.stringify(values)+'.forEach((v,i)=>{const n=f.querySelectorAll("input")[i];n.value=v;n.dispatchEvent(new Event("input",{bubbles:true}))});f.requestSubmit()})()')
}
async function access(alias){
 const html=await readFile(process.env.OUT+'/'+process.argv[2]+'/'+alias+'.html','utf8')
 await send('Page.navigate',{url:html.match(/href="([^"]+)"/)[1]})
 await check(has('启用测试账户')+'&&location.hash===""','invitation '+alias)
 await submit('.login',pw)
 await check(has('账户 '+alias+' · 退出'),'session '+alias)
}
const screen=async name=>writeFile(OUT_DIR+'/'+name+'.png',Buffer.from((await send('Page.captureScreenshot',{format:'png'})).data,'base64'))
try{
await send('Page.enable')
await send('Emulation.setDeviceMetricsOverride',{width:1280,height:800,deviceScaleFactor:1,mobile:false})
await access('A')
await submit('aside form','Astronomy')
await check(has('Astronomy'),'book')
await submit('.add','orbit','轨道')
await check(has('轨道'),'word')
await screen('library')
await click('.bar .primary')
await check(has('先回想'),'study')
await send('Page.reload')
await check(has('先回想'),'restore')
await click('.actions .primary')
await check(has('轨道'),'reveal')
await screen('study')
await click('.actions .primary')
await check(has('10%')+'&&'+has('已反馈 1 次'),'feedback')
await click('header button')
await check(has('登录工作台'),'logout')
await access('B')
await check('!'+has('orbit')+'&&!'+has('Astronomy')+'&&'+has('已反馈 0 次'),'isolation')
await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true})
await check('document.documentElement.scrollWidth<=390','mobile')
await screen('mobile')
await click('header button')
await check(has('登录工作台'),'logout B')
await evaluate("const sel=document.querySelector('.login select');sel.value='A';sel.dispatchEvent(new Event('change'))")
await submit('.login',pw)
await check(has('10%')+'&&'+has('Astronomy'),'password login A')
}finally{ws.close()}
