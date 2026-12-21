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
const errors=[]
ws.addEventListener('message',e=>{
  const v=JSON.parse(e.data)
  if(v.method==='Runtime.exceptionThrown')errors.push(v.params.exceptionDetails.exception?.description?.split('\n')[0].slice(0,100))
  if(v.method==='Network.responseReceived'&&v.params.response.status>=400)errors.push([new URL(v.params.response.url).pathname,v.params.response.status])
})
const exists=s=>'!!document.querySelector('+JSON.stringify(s)+')'
const has=t=>'document.body.innerText.includes('+JSON.stringify(t)+')'
async function check(expr,label){
 for(let i=0;i<65;i++){await sleep(100);if(await evaluate(expr)){console.log('PASS '+label);return}}
 console.log(errors.slice(-8),await evaluate("document.body.innerText.slice(-220)"))
 throw Error(label)
}
const click=async s=>{await check(exists(s),s);await evaluate('document.querySelector('+JSON.stringify(s)+').click()');await sleep(400)}
async function input(s,v){
 await evaluate('(()=>{const n=document.querySelector('+JSON.stringify(s)+');n.value='+JSON.stringify(v)+';n.dispatchEvent(new Event(n.tagName==="SELECT"?"change":"input",{bubbles:true}))})()')
}
const screen=async name=>writeFile(OUT_DIR+'/'+name+'.png',Buffer.from((await send('Page.captureScreenshot',{format:'png'})).data,'base64'))
async function access(alias){
 const html=await readFile(process.env.OUT+'/'+process.argv[2]+'/'+alias+'.html','utf8')
 await send('Page.navigate',{url:html.match(/href="([^"]+)"/)[1]})
 await check(has('启用测试账户')+'&&location.hash===""','invitation '+alias)
 await input('.v1-auth-card input',pw)
 await click('.v1-auth-card button')
 await check(exists('.v1-vocabulary')+'&&'+exists('.v1-avatar[title$="'+alias+'"]'),'signed in '+alias)
}
try{
await send('Page.enable');await send('Runtime.enable');await send('Network.enable')
await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false})
await access('A')
await check("document.querySelector('.v1-sidebar').getBoundingClientRect().width===186",'A514 shell')
await click('.v1-sidebar a[href="/v1/notebooks"]')
await check(exists('.v1-topbar-primary')+'&&'+has('新建单词本'),'notebook list')
await click('.v1-topbar-primary')
await check(exists('input[placeholder*="雅思"]'),'create dialog')
await input('input[placeholder*="雅思"]','Astronomy')
await click('.el-dialog__footer .v1-button--primary')
await check(has('Astronomy'),'notebook persisted')
await click('.v1-sidebar a[href="/v1/vocabulary"]')
await check(has('添加词汇'),'library')
await click('.v1-topbar-primary')
await check(exists('input[placeholder="英文原拼写"]'),'entry')
await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true})
await sleep(500)
await check('document.activeElement.placeholder==="英文原拼写"','entry keyboard focus')
await check("document.querySelector('.el-dialog__footer .v1-button--primary').getBoundingClientRect().bottom<=844 && document.documentElement.scrollWidth<=390",'390 entry actions')
await screen('mobile')
await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false})
await input('input[placeholder="英文原拼写"]','orbit')
await input('input[aria-label="第1条释义词性"]','n.')
await input('input[placeholder="第一条有效释义"]','轨道')
await click('.v1-definition-inputs > button')
await input('input[placeholder="补充释义"]','绕行')
await input('input[aria-label="第2条释义词性"]','v.')
await input('.el-dialog select',await evaluate('document.querySelector(".el-dialog select option:nth-child(2)").value'))
await click('.el-dialog__footer .v1-button--primary')
await check(exists('.v1-library-table tbody tr')+'&&'+has('轨道；绕行'),'multiple meanings')
await send('Page.reload');await sleep(1000)
await check(exists('.v1-library-table tbody tr')+'&&'+has('轨道；绕行'),'restored')
await check("document.querySelector('.v1-library-table tbody tr').getBoundingClientRect().height===46",'46px')
await screen('library')
await click('.v1-sidebar a[href="/v1/notebooks"]')
await check(has('1 个词汇'),'membership')
await screen('books')
await click('.v1-sidebar a[href="/v1/learning"]')
await click('.v1-a514-mode-entry')
await click('.v1-learning-start')
await check(exists('.v1-reveal-button'),'new session')
await send('Page.reload');await sleep(800)
await check(exists('.v1-reveal-button'),'session restore')
await screen('study')
await click('.v1-reveal-button')
await check(has('轨道')+'&&'+has('绕行'),'reveal')
await click('.v1-feedback-actions .v1-button--primary')
await check(has('已完成')+'&&'+has('有效反馈')+'&&'+has('记录保留在历史'),'grade')
await click('.v1-sidebar a[href="/v1/learning"]')
await check(exists('.v1-a514-recent-line')+'&&'+has('1 个反馈'),'historical feedback')
await click('.v1-sidebar a[href="/v1/vocabulary"]')
await check(has('10%'),'score persisted')
await check("!Object.keys(localStorage).some(k=>k.includes('library')||k.includes('learning'))",'no business cache')
await send('Page.navigate',{url:BASE_URL+'/v1/learning/stats'})
await sleep(800)
const chart="(()=>{const h=Array.from(document.querySelectorAll('.v1-trend-bar'),e=>e.getBoundingClientRect().height);return h.length===7&&h.slice(0,6).every(x=>x===0)&&h[6]>40})()"
await check(chart,'6 zero days and one feedback day')
await screen('stats')
await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:'dark'}]})
await sleep(500)
await check(chart+"&&document.documentElement.dataset.v1Theme==='dark'",'dark chart')
await screen('stats-dark')
const nav=async name=>click('.v1-sidebar a[href="/v1/'+name+'"]')
const btn=async (area,label)=>{
 const expr='Array.from(document.querySelectorAll('+JSON.stringify(area+' button')+')).find(e=>e.innerText.trim()==='+JSON.stringify(label)+')'
 await check('!!'+expr,label)
 await evaluate(expr+'.click()')
 await sleep(500)
}
const count=s=>'document.querySelectorAll('+JSON.stringify(s)+').length'
await nav('notebooks')
await check(exists('.v1-notebook-list')+'||'+has('新建单词本'),'books')
for(let i=await evaluate(count('.v1-notebook-card'));i<2;i++){
 await click('.v1-topbar-primary')
 await input('input[placeholder*="雅思"]','Astronomy')
 await click('.el-dialog__footer .v1-button--primary')
}
await check(count('.v1-notebook-card')+'===2','two same-name books')
await screen('two-books')
await nav('documents')
await check(exists('.v1-documents-page'),'documents')
await sleep(750)
if(!await evaluate(exists('.v1-doc-row'))){
 await click('.v1-doc-head .v1-button--primary')
 await click('.v1-import-modes button:nth-child(2)')
 await input('.v1-import-paste input','Comet notes')
 await input('.v1-import-paste textarea','🌎 comet and comet.')
 await click('.v1-import-paste-foot button')
 await click('.v1-import-dialog .el-dialog__footer .v1-button--primary')
}
await check(exists('.v1-doc-row')+'&&'+has('Comet notes'),'text import')
await click('.v1-doc-row')
await check(exists('.v1-candidate-card'),'reader')
{
 await btn('.v1-candidate-card','修正')
 await input('.v1-candidate-edit textarea','彗星')
 await btn('.v1-candidate-card','保存修正')
 await check(has('彗星'),'saved meaning')
 await click('.v1-candidate-card input[type=checkbox]')
 await input('.v1-candidate-notebooks select',await evaluate('document.querySelector(".v1-candidate-notebooks select option:nth-child(2)").value'))
 await btn('.v1-candidate-card','入库')
 await check(has('已保存来源'),'included')
}
await screen('reader')
await nav('vocabulary')
await check(has('彗星')+'&&'+has('comet'),'word')
{
 await nav('learning')
 await click('.v1-a514-mode-entry')
 await click('.v1-learning-start')
 await click('.v1-reveal-button')
 await check(has('彗星'),'meaning revealed')
 await click('.v1-feedback-actions .v1-button--primary')
 await check(has('已完成')+'&&'+has('有效反馈'),'completed')
 await nav('vocabulary')
}
await check("fetch('/lab/state').then(r=>r.json()).then(d=>d.events===2&&d.documents.length===1&&d.candidates[0].source_positions.length===2&&d.words.some(w=>w.term==='comet'&&w.score===10))",'persisted text, two anchors and two feedback events')

if(process.env.VM_SAMPLE_PDF){
 await nav('documents')
 await click('.v1-doc-head .v1-button--primary')
 const {root}=await send('DOM.getDocument')
 const {nodeId}=await send('DOM.querySelector',{nodeId:root.nodeId,selector:'.v1-import-dialog input[type=file]'})
 await send('DOM.setFileInputFiles',{nodeId,files:[process.env.VM_SAMPLE_PDF]})
 await check(has('fixture.pdf'),'PDF preview')
 await click('.v1-import-dialog .el-dialog__footer .v1-button--primary')
 await check(count('.v1-doc-row')+'===2','PDF import')
 await evaluate("Array.from(document.querySelectorAll('.v1-doc-row')).find(n=>n.innerText.includes('fixture.pdf')).click()")
 await check("document.querySelectorAll('.pdf-sheet img').length===3&&document.querySelector('.pdf-sheet img').naturalWidth===1320",'PDF bitmap')
 await check("Array.from(document.querySelectorAll('.pdf-sheet .v1-read-text')).map(n=>n.textContent.match(/orbit/g)?.length||0).join()==='3,3,0'",'two pages and image-only page')
 await check("fetch('/lab/state').then(r=>r.json()).then(d=>d.candidates.some(c=>c.term==='orbit'&&c.positions.length===6))",'six PDF anchors')
 await screen('pdf')
 await evaluate("document.querySelectorAll('.pdf-sheet')[1].scrollIntoView()")
 await sleep(750)
 await screen('rotated')
 await btn('.v1-reader-left-tabs','书签')
 await btn('.v1-reader-left-content','在当前位置添加书签')
 await check("fetch('/lab/state').then(r=>r.json()).then(d=>d.documents.find(x=>x.kind==='pdf').bookmarks[0]?.pageIndex===1)",'bookmark second page')
 await evaluate("(()=>{const spans=document.querySelectorAll('.pdf-sheet')[1].querySelectorAll('.v1-read-seg');const r=document.createRange();r.setStart(spans[0].firstChild,0);r.setEnd(spans[1].firstChild,1);getSelection().removeAllRanges();getSelection().addRange(r)})()")
 await check(has('已选中“A1”'),'page two DOM range')
 await btn('.v1-reader-manual-bar','手选为候选')
 await check("fetch('/lab/state').then(r=>r.json()).then(d=>d.candidates.some(c=>c.term==='A1'&&c.manual&&c.positions[0][0]>40))",'manual second-page code points')
}
await click('.v1-avatar')
await click('.el-message-box__btns .el-button--primary')
await check(exists('.v1-auth-card'),'logout')
await access('B')
await check("fetch('/lab/state').then(r=>r.json()).then(d=>!d.documents.length&&!d.candidates.length&&!d.events)",'document isolation')
await check(has('个人词库还是空的')+'&&!'+has('orbit'),'B isolated')
await click('.v1-sidebar a[href="/v1/notebooks"]')
await check(has('还没有单词本')+'&&!'+has('Astronomy'),'B notebooks isolated')
}finally{ws.close()}
