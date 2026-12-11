/**
 * A5.14 全量实际截图（正式 Vue 项目，不是独立 HTML）。
 * 文件名对应本地认可的 39 张 A5.14 参考图，另附 1280 / 390 / 深色兼容图。
 */
import { mkdir, writeFile } from 'node:fs/promises'

const BASE_URL = process.env.BASE_URL ?? 'http://127.0.0.1:5173'
const CDP_URL = process.env.CDP_URL ?? 'http://127.0.0.1:9222'
const OUT_DIR = 'docs/v1/screenshots/m2-ux'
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
async function navigate(path, wait = 1000) {
  await send('Page.navigate', { url: `${BASE_URL}${path}` })
  await sleep(wait)
}
async function viewport(width, height) {
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 700 })
  await sleep(250)
}

/* Approved A5.14 geometry checks; independent of functional assertion counts.
 * Expected values come from the original HTML and the product owner's R1
 * measurement report. Dynamic data and font rasterization are not pixel gates.
 * Keep taking screenshots even after failures so the result is diagnosable. */
const geometryEvidence = []
const geometryFailures = []
const inspectGeometry = function inspectA514Geometry(name) {
  const rect = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect(), s = getComputedStyle(el);
    return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom,display:s.display,visibility:s.visibility,background:s.backgroundColor,blur:s.backdropFilter,font:s.fontSize,weight:s.fontWeight,padding:s.padding,whiteSpace:s.whiteSpace,scrollWidth:el.scrollWidth,clientWidth:el.clientWidth};
  };
  const one = (s) => rect(document.querySelector(s));
  const many = (s) => [...document.querySelectorAll(s)].map(rect);
  const result={name,path:location.pathname,query:location.search,viewport:[innerWidth,innerHeight],dpr:devicePixelRatio,theme:document.documentElement.getAttribute('data-v1-theme'),pageOverflow:document.documentElement.scrollWidth-innerWidth,bodyBackground:getComputedStyle(document.body).backgroundImage,regions:{}};
  for (const [key, selector] of Object.entries({sidebar:'.v1-sidebar-desktop',topbar:'.v1-topbar',main:'.v1-content',auth:'.v1-auth-card',settingsNav:'.v1-settings-nav',settingsContent:'.v1-settings-section',readerLeft:'.v1-reader-left',readerMain:'.v1-reader-main',readerRight:'.v1-reader-candidates',readerToolbar:'.v1-reader-toolbar',readerPdfbar:'.v1-reader-pdfbar',readerTabs:'.v1-reader-left-tabs',table:'.v1-library-table',scrollArea:'.v1-table-wrap',footer:'.v1-vocabulary .v1-table-foot',loadMore:'.v1-vocabulary .v1-table-foot .v1-load-more',detail:'.v1-a514-inline-detail',learning:'.v1-learning-layout',task:'.v1-task-drawer',dataDialog:'.v1-a514-data-dialog'})) result.regions[key]=one(selector);
  result.readerGroups=many('.v1-reader-toolbar > div');
  result.readerActions=many('.v1-reader-toolbar-right > button, .v1-reader-toolbar-right > details > summary');
  result.readerSettings=one('.v1-reader-settings-panel');
  result.readerSearchMenu=one('.a514-reader-search-menu');
  result.readerSettingsControls=many('.v1-reader-settings-panel input, .v1-reader-settings-panel button');
  result.readerSearchControls=many('.a514-reader-search-menu input');
  result.readerSearchField=one('.v1-reader-search');
  result.readerSearchTrigger=one('.v1-reader-search-options > summary');
  result.readerSearchNavigation=many('.v1-reader-toolbar-center > .v1-icon-button');
  result.readerSearchCount=document.querySelector('.v1-reader-search-count')?.textContent?.trim() ?? '';
  result.readerSearchHits=document.querySelectorAll('.v1-read-text .v1-search-hit').length;
  result.readerSearchClickable=[...document.querySelectorAll('.a514-reader-search-menu input')].map(el=>{
    const b=el.getBoundingClientRect();
    return b.width>0&&b.height>0&&el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));
  });
  result.columns=many('.v1-library-table thead th');
  result.cards=many('.v1-notebook-card');
  result.categories=many('.v1-settings-nav button');
  result.tabs=[...document.querySelectorAll('.v1-reader-left-tabs button')].map(el=>{
    const range=document.createRange();range.selectNodeContents(el);
    const textRects=[...range.getClientRects()].filter(r=>r.width>0&&r.height>0);
    const box=rect(el);
    return {...box,text:el.textContent.trim(),textLines:new Set(textRects.map(r=>Math.round(r.y))).size,textFits:textRects.every(r=>r.left>=box.x-1&&r.right<=box.right+1)};
  });
  const rows=many('.v1-library-table tbody tr');
  result.rowHeights=[...new Set(rows.map(r=>Math.round(r.h*10)/10))];
  const area=result.regions.scrollArea;
  result.visibleRows=area?rows.filter(r=>r.y>=area.y+(result.columns[0]?.h??0)-1&&r.bottom<=area.bottom+1).length:0;
  return result;
}
function verifyGeometry(m) {
  const r = m.regions
  const [w,h] = m.viewport
  const near = (actual,expected,tolerance=2) => Number.isFinite(actual) && Math.abs(actual-expected)<=tolerance
  const visible = box => !!box && box.w>0 && box.h>0 && box.x>=-1 && box.y>=-1 && box.right<=w+1 && box.bottom<=h+1 && box.visibility!=='hidden'
  const check = (label,pass,detail) => {
    const entry = {state:m.name,label,pass:!!pass,detail}
    if (!entry.pass) geometryFailures.push(entry)
    console.log((entry.pass?'PASS':'FAIL')+' A514 geometry '+m.name+' '+label+' '+JSON.stringify(detail))
  }
  if (['01-home.png','02-library.png','40-library-1440.png'].includes(m.name) && w===1440) {
    check('sidebar 186px',near(r.sidebar?.w,186),r.sidebar)
    check('topbar 56px',near(r.topbar?.h,56),r.topbar)
    check('daylight scene active',m.theme==='light' && m.bodyBackground.includes('radial-gradient'),m.bodyBackground)
  }
  if (['02-library.png','40-library-1440.png','42-library-1280-visible.png','28-mobile-library.png','46-library-390.png'].includes(m.name)) {
    check('one fixed 46px row',m.rowHeights.length===1&&near(m.rowHeights[0],46,0.5),m.rowHeights)
    check('five cells including selection',m.columns.length===5,m.columns.length)
    check('no page horizontal overflow',m.pageOverflow<=1,m.pageOverflow)
    if (w>=1280) check('visible vocabulary rows',m.visibleRows>=(w>=1440?14:12),m.visibleRows)
    if (w===390) check('load-more immediately visible',visible(r.loadMore),r.loadMore)
  }
  if (m.name==='03-word-detail.png' && w===1440) check('inline detail 326px',near(r.detail?.w,326,3),r.detail)
  if (m.name==='04-wordbooks.png' && w===1440) check('notebook cards 142px',m.cards.length>0&&m.cards.every(c=>near(c.h,142,2)),m.cards.map(c=>c.h))
  if (['15-reader.png','48-reader-1280.png','52-reader-dark.png','49-reader-adjusted.png'].includes(m.name)) {
    check('reader tabs on one horizontal line',m.tabs.length===3&&m.tabs.every(t=>t.textLines===1&&t.textFits&&near(t.y,m.tabs[0]?.y,1)),m.tabs)
    check('reader navigation 144px',near(r.readerLeft?.w,144),r.readerLeft)
    check('reader candidate width',near(r.readerRight?.w,m.name==='49-reader-adjusted.png'?385:285),r.readerRight)
    check('reader equal top and 12px gaps',near(r.readerLeft?.y,r.readerMain?.y)&&near(r.readerMain?.y,r.readerRight?.y)&&near(r.readerMain?.x-r.readerLeft?.right,12)&&near(r.readerRight?.x-r.readerMain?.right,12)&&near(r.readerLeft?.bottom,r.readerMain?.bottom)&&near(r.readerMain?.bottom,r.readerRight?.bottom),{left:r.readerLeft,main:r.readerMain,right:r.readerRight})
    check('reader single-row toolbar',m.readerGroups.length===3&&m.readerGroups.every(g=>near(g.y+g.h/2,m.readerGroups[0].y+m.readerGroups[0].h/2,2)&&g.x>=0&&g.right<=w+1),m.readerGroups)
    check('reader page and PDF controls accessible',m.pageOverflow<=1&&visible(r.readerMain)&&visible(r.readerPdfbar),{overflow:m.pageOverflow,main:r.readerMain,pdf:r.readerPdfbar})
  }
  if (m.name==='50-reader-focus.png') check('focus uses full reader width',!r.readerLeft&&!r.readerRight&&visible(r.readerMain),r.readerMain)
  if (m.name==='51-reader-390.png') {
    check('narrow reader starts with panels closed',!r.readerLeft&&!r.readerRight&&visible(r.readerMain),r.readerMain)
    check('narrow reader toolbar controls accessible',m.pageOverflow<=1&&m.readerActions.length===5&&m.readerActions.every(visible),m.readerActions)
    check('closed reader menus hidden',m.readerSettings?.display==='none'&&m.readerSearchMenu?.display==='none',{settings:m.readerSettings,search:m.readerSearchMenu})
    check('narrow original-text search entry visible',visible(m.readerSearchField)&&visible(m.readerSearchTrigger),{field:m.readerSearchField,trigger:m.readerSearchTrigger})
  }
  if (m.name==='53-reader-390-settings.png') {
    check('open reader settings fully accessible',visible(m.readerSettings)&&m.readerSettingsControls.length===5&&m.readerSettingsControls.every(visible)&&m.pageOverflow<=1,{panel:m.readerSettings,controls:m.readerSettingsControls})
  }
  if (m.name==='54-reader-390-search-options.png') {
    check('open reader search options fully accessible',visible(m.readerSearchMenu)&&m.readerSearchControls.length===2&&m.readerSearchControls.every(visible)&&m.pageOverflow<=1,{panel:m.readerSearchMenu,controls:m.readerSearchControls})
    check('settings hidden again after closing',m.readerSettings?.display==='none',m.readerSettings)
    check('search options receive pointer hit',m.readerSearchClickable.length===2&&m.readerSearchClickable.every(Boolean),m.readerSearchClickable)
  }
  if (m.name==='55-reader-390-search.png') {
    const matchParts = m.readerSearchCount.split('/')
    const [currentMatch, matchTotal] = matchParts
    check('narrow actual original-text matches and navigation accessible',m.readerSearchHits>0&&matchParts.length===2&&currentMatch==='1'&&Number.isInteger(Number(matchTotal))&&Number(matchTotal)>0&&visible(m.readerSearchField)&&visible(m.readerSearchTrigger)&&m.readerSearchNavigation.length===2&&m.readerSearchNavigation.every(visible)&&m.pageOverflow<=1,{hits:m.readerSearchHits,count:m.readerSearchCount,nav:m.readerSearchNavigation})
  }
  if (/^16-setting-[1-6]\.png$/.test(m.name) && w===1440) check('settings content near 915px',near(r.settingsContent?.w,915,8),r.settingsContent)
  if (['24-import.png','22-export.png'].includes(m.name)) {
    check('data dialog 430px',near(r.dataDialog?.w,430,2),r.dataDialog)
    check('data and storage background',r.settingsContent?.w>0 && Boolean(r.dataDialog),r.settingsContent)
  }
  if (m.name==='38-import-preview.png') check('editable preview wide dialog',r.dataDialog?.w>=800 && r.dataDialog?.right<=w+1,r.dataDialog)
  if (m.name==='26-login.png') {
    check('login width 460px',near(r.auth?.w,460,2),r.auth)
    check('login horizontally centered',near(r.auth?.x+(r.auth?.w??0)/2,w/2,2),r.auth)
  }
  if (m.name==='29-mobile-settings.png') {
    check('six categories horizontally accessible',m.categories.length===6&&m.categories.every(c=>c.w>0&&c.x>=-1&&c.right<=w+1),m.categories)
    check('settings no horizontal overflow',m.pageOverflow<=1,m.pageOverflow)
  }
}

async function shot(name) {
  const response = await send('Page.captureScreenshot', { format: 'png' })
  await writeFile(`${OUT_DIR}/${name}`, Buffer.from(response.data, 'base64'))
  console.log(`captured ${name}`)
  const measurement = await evaluate('('+inspectGeometry.toString()+')('+JSON.stringify(name)+')')
  geometryEvidence.push(measurement)
  verifyGeometry(measurement)
  await writeFile(OUT_DIR+'/geometry-evidence.json',JSON.stringify({measurements:geometryEvidence,failures:geometryFailures},null,2))
}
async function clickText(text, selector = 'button') {
  return evaluate(`(() => {
    const nodes = [...document.querySelectorAll(${JSON.stringify(selector)})]
    const node = nodes.find((item) => (item.textContent || '').trim() === ${JSON.stringify(text)})
      ?? nodes.find((item) => (item.textContent || '').includes(${JSON.stringify(text)}))
    if (!node) return false
    node.click()
    return true
  })()`)
}
async function setInput(selector, value) {
  return evaluate(`(() => {
    const input = document.querySelector(${JSON.stringify(selector)})
    if (!input) return false
    const proto = input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(input, ${JSON.stringify(value)})
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new Event('change', { bubbles: true }))
    return true
  })()`)
}

await send('Page.enable')
await send('Runtime.enable')
await send('Network.enable')
await send('Network.setCacheDisabled', { cacheDisabled: true })
await viewport(1440, 900)
await navigate('/v1/home', 1200)

// 截图前重建干净 fixture（清空上一轮测试产生的额外渠道/会话，仅影响本地合成 fixture）
await evaluate(`(() => {
  const accountId = 'v1-user-fixture'
  for (const key of ['vm-v1-account-registry-v1','vm-v1-account-sessions-v1','vm-v1-current-session-v1','vm-v1-active-account-v1']) localStorage.removeItem(key)
  for (const base of ['vm-v1-library-v1','vm-v1-learning-v1','vm-v1-documents-v1','vm-v1-settings-v1','vm-v1-data-tasks-v1']) localStorage.removeItem(base + '::' + accountId)
  localStorage.removeItem('vm-v1-account-seeded-v1:' + accountId)
  sessionStorage.removeItem('vm-v1-documents-view-v1')
  sessionStorage.removeItem('vm-v1-learning-device-v1')
  return true
})()`)
await navigate('/v1/home', 1300)

// 固定合成 fixture，保证截图与报告可复现
await evaluate(`(() => {
  const b = window.__VM_V1_TEST__
  b.useFixtureAccount()
  b.library.resetSeed()
  b.learning.resetAll()
  b.documents.resetSeed()
  b.taskCenter.resetDataTasks()
  b.preferences.setTheme('light')
  b.preferences.setDensity('compact')
  return true
})()`)
await navigate('/v1/home', 1200)
await shot('01-home.png')

await navigate('/v1/vocabulary', 1000)
await shot('02-library.png')

await evaluate(`document.querySelector('.v1-library-table tbody tr')?.click()`)
await sleep(650)
await shot('03-word-detail.png')
await evaluate(`document.querySelector('.v1-word-drawer button[aria-label="关闭词汇详情"]')?.click()`)
await sleep(300)

await navigate('/v1/notebooks', 900)
await shot('04-wordbooks.png')

await evaluate(`document.querySelector('.v1-notebook-card')?.click()`)
await sleep(800)
await shot('05-wordbook-detail.png')

await navigate('/v1/learning', 900)
await shot('06-learning.png')
if (!(await clickText('自由学习', '.v1-a514-mode-entry'))) throw new Error('学习入口缺失')
await sleep(500)
if (!(await evaluate(`location.search.includes('configure=1') && Boolean(document.querySelector('.v1-learning-config'))`))) throw new Error('未进入真实学习配置')
await shot('07-config.png')

// 会话：卡片 → 翻面答案 → 结果
const sessionId = await evaluate(`(() => {
  const b = window.__VM_V1_TEST__
  b.learning.resetAll()
  const started = b.learning.startSession({ mode: 'free', notebookId: null, quantity: 3, seed: 814 })
  return started.session.id
})()`)
await navigate(`/v1/learning/session/${sessionId}`, 1000)
await shot('08-card.png')
await evaluate(`window.__VM_V1_TEST__.learning.reveal(${JSON.stringify(sessionId)})`)
await sleep(450)
await shot('09-answer.png')
await evaluate(`(() => {
  const b = window.__VM_V1_TEST__
  const session = b.learning.getSession(${JSON.stringify(sessionId)})
  for (let index = 0; index < 3; index += 1) {
    const next = b.learning.getSession(${JSON.stringify(sessionId)})
    if (!next || next.status !== 'active') break
    b.learning.reveal(${JSON.stringify(sessionId)})
    b.learning.submitFeedback({ sessionId: ${JSON.stringify(sessionId)}, submissionId: 'm2ux-result-' + index, result: index % 2 ? 'vague' : 'know' })
  }
  return session?.status
})()`)
await sleep(700)
await shot('10-result.png')

await navigate('/v1/learning/stats', 1000)
await shot('11-stats.png')
await navigate('/v1/learning/history', 1000)
await shot('12-history.png')
await evaluate(`document.querySelector('.v1-history-row')?.click()`)
await sleep(500)
await shot('13-history-detail.png')

await navigate('/v1/documents', 1000)
await shot('14-documents.png')
await navigate('/v1/documents/v1-doc-economist/reader', 1100)
await shot('15-reader.png')
await viewport(1280,800)
await shot('48-reader-1280.png')
await viewport(1440,900)
if (!(await evaluate(`(() => { const d=document.querySelector('.v1-reader-settings'); if (!d) return false; d.open=true; return true })()`))) throw new Error('缺少阅读设置')
if (!(await setInput('.v1-reader-settings input[aria-label="候选面板宽度"]','385'))) throw new Error('缺少宽度控件')
await navigate('/v1/documents/v1-doc-economist/reader',1100)
await shot('49-reader-adjusted.png')
await evaluate(`document.querySelector('.v1-reader-settings').open=true`)
await setInput('.v1-reader-settings input[aria-label="候选面板宽度"]','285')
await evaluate(`document.querySelector('.v1-reader-settings').open=false`)
if (!(await clickText('专注','.v1-reader-toolbar-right button'))) throw new Error('缺少专注入口')
await sleep(300)
await shot('50-reader-focus.png')
await viewport(390,844)
await navigate('/v1/documents/v1-doc-economist/reader',1100)
await shot('51-reader-390.png')
if (!(await clickText('Aa','.v1-reader-settings > summary'))) throw new Error('缺少窄屏阅读设置入口')
await sleep(250)
await shot('53-reader-390-settings.png')
await clickText('Aa','.v1-reader-settings > summary')
if (!(await clickText('选项','.v1-reader-search-options > summary'))) throw new Error('缺少原文搜索选项入口')
await sleep(250)
await shot('54-reader-390-search-options.png')
await clickText('选项','.v1-reader-search-options > summary')
// Choose a word from the actual fixture, not a fabricated or static result.
const mobileSearchTerm=await evaluate(`document.querySelector('.v1-read-text')?.textContent?.match(/[A-Za-z]{3,}/)?.[0] ?? ''`)
if (!mobileSearchTerm || !(await setInput('.v1-reader-search',mobileSearchTerm))) throw new Error('缺少真实原文搜索夹具')
await sleep(300)
await shot('55-reader-390-search.png')
await setInput('.v1-reader-search','')
await viewport(1440,900)
await navigate('/v1/documents/v1-doc-economist/reader',1100)
await evaluate(`window.__VM_V1_TEST__.preferences.setTheme('dark')`)
await sleep(300)
await shot('52-reader-dark.png')
await evaluate(`window.__VM_V1_TEST__.preferences.setTheme('light')`)
await sleep(250)

for (const [category, name] of [
  ['account', '16-setting-1.png'],
  ['appearance', '16-setting-2.png'],
  ['vocabulary', '16-setting-3.png'],
  ['learning', '16-setting-4.png'],
  ['documents', '16-setting-5.png'],
  ['data', '16-setting-6.png'],
]) {
  await navigate(`/v1/settings?category=${category}`, 900)
  await shot(name)
}

// 导入预览 / 导出页面 / 任务
await evaluate(`window.__VM_V1_TEST__.taskCenter.resetDataTasks()`)
await navigate('/v1/data/import', 900)
await shot('24-import.png')
const importTaskId = await evaluate(`(() => {
  const b = window.__VM_V1_TEST__
  const tc = b.taskCenter
  tc.resetDataTasks()
  tc.setAutoAdvance(false)
  const created = tc.createImportTask({
    fileName: '工作室词汇.csv',
    format: 'csv',
    rows: [
      { term: 'resilient', partOfSpeech: 'adj.', definition: '有韧性的；能快速恢复的' },
      { term: 'mitigate', partOfSpeech: 'v.', definition: '' },
      { term: 'unknown-a514', partOfSpeech: 'n.', definition: '' },
      { term: 'resilient', partOfSpeech: 'adj.', definition: '有韧性的；能快速恢复的' },
    ],
    targetNotebookId: null,
  })
  tc.advance(true)
  tc.advance(true)
  return created.task.id
})()`)
await navigate(`/v1/data/import?task=${importTaskId}`, 900)
await shot('38-import-preview.png')

await navigate('/v1/data/export', 900)
await shot('22-export.png')
const exportTaskId = await evaluate(`(() => {
  const tc = window.__VM_V1_TEST__.taskCenter
  const created = tc.createExportTask({ ranges: ['words'], format: 'csv' })
  tc.advance(true)
  tc.advance(true)
  return created.task.id
})()`)
await navigate(`/v1/data/export?task=${exportTaskId}`, 900)
await shot('47-export-result.png')

await evaluate(`(() => {
  const tc = window.__VM_V1_TEST__.taskCenter
  tc.confirmImportTask(${JSON.stringify(importTaskId)})
  for (let index = 0; index < 6; index += 1) tc.advance(true)
})()`)

const pendingTaskId = await evaluate(`(() => {
  const tc = window.__VM_V1_TEST__.taskCenter
  tc.setAutoAdvance(false)
  const created = tc.createImportTask({ fileName: '待确认词汇.csv', format: 'csv', rows: [{ term: 'review-a514', partOfSpeech: 'n.', definition: '待确认' }], targetNotebookId: null })
  tc.advance(true)
  tc.advance(true)
  return created.task.id
})()`)
await navigate('/v1/settings?category=data', 800)
await evaluate(`document.querySelector('.v1-task-entry')?.click()`)
await sleep(500)
await clickText('历史', '.v1-task-tabs button')
await sleep(250)
await shot('23-tasks.png')
await clickText('待操作', '.v1-task-tabs button')
await sleep(300)
await shot('39-task-pending.png')
await evaluate(`document.querySelector('.v1-task-drawer .v1-icon-button')?.click()`)

await navigate('/v1/vocabulary', 900)
await evaluate(`document.querySelector('.v1-topbar-primary')?.click()`)
await sleep(500)
await shot('30-add-word.png')
await clickText('取消', '.el-dialog__footer button')
await sleep(250)

// 子内容回收：删一条释义后在详情底部展示
const childWord = await evaluate(`(() => {
  const b = window.__VM_V1_TEST__
  const word = b.library.activeWords.find((item) => b.library.activeDefinitions(item).length > 1)
  const definition = b.library.activeDefinitions(word)[1]
  b.library.softDeleteDefinition(word.id, definition.id)
  return { wordId: word.id, term: word.term }
})()`)
await navigate(`/v1/vocabulary?wordId=${childWord.wordId}`, 900)
await sleep(600)
await evaluate(`(() => { const body = document.querySelector('.v1-word-drawer .el-drawer__body'); if (body) body.scrollTop = body.scrollHeight; })()`)
await sleep(400)
await shot('31-child-trash.png')
await evaluate(`document.querySelector('.v1-word-drawer button[aria-label="关闭词汇详情"]')?.click()`)

await navigate('/v1/vocabulary/trash', 900)
await shot('32-word-trash.png')
await navigate('/v1/notebooks/trash', 900)
await shot('33-book-trash.png')
await navigate('/v1/documents/trash', 900)
await shot('34-doc-trash.png')

const previewDoc = await evaluate(`(() => {
  const b = window.__VM_V1_TEST__
  const trashed = b.documents.trashedDocuments?.[0] ?? b.documents.documents.find((item) => item.deletedAt)
  return trashed ? { id: trashed.id, name: trashed.name } : null
})()`)
if (previewDoc) {
  await navigate(`/v1/documents/${previewDoc.id}/reader?preview=1`, 1000)
  await shot('35-readonly-reader.png')
}

await navigate('/v1/documents', 900)
await clickText('导入文档')
await sleep(500)
await shot('36-document-import.png')
await clickText('取消', '.el-dialog__footer button')
await sleep(250)

// 注销账户确认（fixture 重新验证后展示，不实际删除）
await navigate('/v1/settings?category=account', 900)
await clickText('注销账户')
await sleep(350)
await clickText('发送当前账户模拟验证码')
await sleep(350)
const reauthCode = await evaluate(`(() => { const text = [...document.querySelectorAll('.v1-security-step .v1-form-hint')].map((node) => node.textContent).join(' '); return (text.match(/\\d{6}/) || [])[0] ?? '' })()`)
await setInput('.v1-security-step .v1-form-row input', String(reauthCode))
await clickText('验证身份')
await sleep(500)
await shot('37-account-delete.png')
await clickText('关闭', '.el-dialog button')
await sleep(250)

// 公开介绍 / 登录
await evaluate("window.__VM_V1_TEST__.account.logout(false)")
await navigate('/v1/welcome', 1000)
await shot('25-intro.png')
await navigate('/v1/login', 900)
await shot('26-login.png')

// 390px 窄屏（恢复 fixture 后采集真实业务页）
await evaluate('window.__VM_V1_TEST__.useFixtureAccount()')
await viewport(390, 844)
await navigate('/v1/home', 900)
await shot('27-mobile-home.png')
await navigate('/v1/vocabulary', 900)
await shot('28-mobile-library.png')
await navigate('/v1/settings?category=account', 900)
await shot('29-mobile-settings.png')

// 还原 fixture 与补充桌面/深色兼容证据
await viewport(1440, 900)
await evaluate("window.__VM_V1_TEST__.useFixtureAccount(); window.__VM_V1_TEST__.preferences.setTheme('light')")
await navigate('/v1/home', 900)
await navigate('/v1/vocabulary', 900)
await shot('40-library-1440.png')

await viewport(1280, 800)
await navigate('/v1/home', 900)
await shot('41-home-1280.png')
await navigate('/v1/vocabulary', 900)
await shot('42-library-1280-visible.png')

await viewport(1440, 900)
await evaluate("window.__VM_V1_TEST__.preferences.setTheme('dark')")
await navigate('/v1/home', 900)
await shot('43-home-dark.png')
await navigate('/v1/vocabulary', 900)
await shot('44-library-dark.png')
await evaluate("window.__VM_V1_TEST__.preferences.setTheme('light')")

await viewport(390, 844)
await navigate('/v1/home', 900)
await shot('45-home-390.png')
await navigate('/v1/vocabulary', 900)
await shot('46-library-390.png')

console.log('A5.14 M2-UX screenshots complete; geometry failures: '+geometryFailures.length)
ws.close()
if (geometryFailures.length) process.exitCode = 1
