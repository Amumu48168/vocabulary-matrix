/**
 * D4 实际运行截图。合成/脱敏数据；PDF 为明确模拟页。
 */
import { mkdir, writeFile } from 'node:fs/promises'

const BASE_URL = process.env.BASE_URL ?? 'http://127.0.0.1:5173'
const CDP_URL = process.env.CDP_URL ?? 'http://127.0.0.1:9222'
const OUT_DIR = 'docs/v1/screenshots/d4'
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
await mkdir(OUT_DIR, { recursive: true })

const targets = await (await fetch(`${CDP_URL}/json/list`)).json()
const page = targets.find((target) => target.type === 'page')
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
async function navigate(path, wait = 900) {
  await send('Page.navigate', { url: `${BASE_URL}${path}` })
  await sleep(wait)
}
async function viewport(width, height) {
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 600 })
}
async function shot(name, clip = null) {
  const response = await send('Page.captureScreenshot', {
    format: 'png',
    ...(clip ? { clip: { ...clip, scale: 1 }, captureBeyondViewport: true } : {}),
  })
  await writeFile(`${OUT_DIR}/${name}`, Buffer.from(response.data, 'base64'))
  console.log('captured', name)
}
async function click(selector) {
  await evaluate(`document.querySelector(${JSON.stringify(selector)})?.click()`)
}
async function clickText(text, selector = 'button, a') {
  await evaluate(`(() => {
    const nodes = [...document.querySelectorAll(${JSON.stringify(selector)})]
    const node = nodes.find((item) => item.textContent.trim() === ${JSON.stringify(text)} || item.textContent.includes(${JSON.stringify(text)}))
    node?.click()
    return Boolean(node)
  })()`)
}
async function setInput(selector, value) {
  await evaluate(`(() => {
    const input = document.querySelector(${JSON.stringify(selector)})
    if (!input) return false
    const proto = input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(input, ${JSON.stringify(value)})
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new Event('change', { bubbles: true }))
    return true
  })()`)
}

await send('Runtime.enable')
await send('Page.enable')
await send('Network.enable')
await send('Network.setCacheDisabled', { cacheDisabled: true })
await viewport(1440, 900)
await navigate('/v1/documents')
await evaluate(`(() => {
  sessionStorage.removeItem('vm-v1-documents-view-v1')
  const b = window.__VM_V1_TEST__
  b.library.resetSeed()
  b.learning.resetAll()
  b.documents.resetSeed()
  b.documents.setAutoAdvance(false)
  b.documents.setTestClock('2026-12-10T02:00:00.000Z')
  const d = b.documents
  const partial = d.executeImport(d.planImport([{ name: 'partial-policy.pdf', kind: 'pdf', sizeBytes: 2200000, contentScenario: 'partial', contentIdentity: 'fixture:partial-policy-pdf' }], 'v1-doc-folder-academic'), [{ action: 'import' }], 'v1-doc-folder-academic')
  const txt = d.executeImport(d.planImport([{ name: 'class-reading-notes.txt', kind: 'txt', sizeBytes: 1800, text: 'A rigorous reader should maintain transparency and scrutinize evidence. In context, a coherent framework can facilitate collaboration and mitigate avoidable risk.\\n\\nThe resilient team should verify the hypothesis before it promotes a policy at scale.' }], 'v1-doc-folder-class'), [{ action: 'import' }], 'v1-doc-folder-class')
  d.runAllTasks(20)
  const running = d.executeImport(d.planImport([{ name: 'running-report.pdf', kind: 'pdf', sizeBytes: 5400000, contentIdentity: 'fixture:running-report-pdf' }], null), [{ action: 'import' }], null)
  d.advanceTasks()
  const doc = d.getDocument('v1-doc-economist')
  const manual = d.addManualCandidate(doc.id, 'attentionprobe', 0, 0, 14)
  d.updateCandidate(manual.id, { definition: '人工手选候选：关注点；可编辑', partOfSpeech: 'n.' })
  d.addCandidateToLibrary(manual.id, { notebookIds: ['v1-nb-academic'] })
  const ignored = d.addManualCandidate(doc.id, 'ignoreprobe', 0, 0, 11)
  d.updateCandidate(ignored.id, { definition: '人工忽略示例' })
  d.setCandidateStatus(ignored.id, 'ignored')
  const trashedWord = b.library.activeWords.find(
    (word) =>
      !word.deletedAt &&
      !d.candidatesFor(doc.id).some(
        (candidate) =>
          candidate.term.toLowerCase() === word.term.toLowerCase() ||
          candidate.lemma.toLowerCase() === word.term.toLowerCase(),
      ),
  )
  b.library.softDeleteWord(trashedWord.id)
  const linkFail = d.addManualCandidate(doc.id, trashedWord.term, 0, 0, trashedWord.term.length)
  d.updateCandidate(linkFail.id, { definition: '关联失败示例：词汇在回收站' })
  d.addCandidateToLibrary(linkFail.id, {})
  return { partial: partial.createdDocumentIds, txt: txt.createdDocumentIds, running: running.createdDocumentIds, manual: manual.id }
})()`)
await navigate('/v1/documents')
await shot('d4-documents.png')

// 导入弹窗（带一个可导入粘贴项）
await clickText('导入文档')
await sleep(300)
await clickText('粘贴文本')
await setInput('.v1-import-paste input', 'trade-policy-notes')
await setInput('.v1-import-paste textarea', 'The preliminary evidence remains ambiguous. A robust framework should verify the correlation and avoid an arbitrary conclusion.')
await clickText('加入批次')
await sleep(200)
await setInput('.v1-import-paste input', 'trade-policy-notes')
await setInput('.v1-import-paste textarea', 'The preliminary evidence remains ambiguous. A robust framework should verify the correlation and avoid an arbitrary conclusion.')
await clickText('加入批次')
await sleep(250)
await shot('d4-import.png')
await evaluate(`document.querySelector('.v1-import-dialog .v1-button--ghost')?.click()`)
await sleep(300)

// 任务抽屉：一个运行中任务
await click('.v1-task-entry')
await sleep(400)
await clickText('历史', '.v1-task-tabs button')
await sleep(300)
await shot('d4-tasks.png')
await evaluate(`document.querySelector('.v1-task-drawer .v1-icon-button')?.click()`)
await sleep(250)

// 部分解析 PDF 列表/阅读
await evaluate(`(() => { const row = [...document.querySelectorAll('.v1-doc-row')].find((node) => node.innerText.includes('partial-policy')); row?.click(); return Boolean(row) })()`)
await sleep(800)
await shot('d4-reader-partial.png')

// PDF 阅读器和专注
await navigate('/v1/documents/v1-doc-economist/reader')
await sleep(800)
await shot('d4-reader-pdf.png')
await clickText('专注')
await sleep(350)
await shot('d4-reader-focus.png')
await clickText('退出专注')
await sleep(250)

// 候选审核：关联失败 + 撤销/手选过滤
await setInput('.v1-candidate-toolbar input', 'attentionprobe')
await sleep(250)
await shot('d4-candidate-manual.png')
await setInput('.v1-candidate-toolbar input', '')
await sleep(200)
await evaluate(`document.querySelectorAll('.v1-candidate-card input[type=checkbox]')[0]?.click()`)
await evaluate(`document.querySelectorAll('.v1-candidate-card input[type=checkbox]')[1]?.click()`)
await sleep(200)
await shot('d4-candidate-batch.png')
await clickText('批量入库', '.v1-candidate-actions button')
await sleep(500)
await evaluate(`(() => {
  const b = window.__VM_V1_TEST__
  const doc = b.documents.getDocument('v1-doc-economist')
  const candidate = b.documents.addManualCandidate(doc.id, 'undoreprobe', 0, 0, 10)
  b.documents.updateCandidate(candidate.id, { definition: '撤销窗口示例：刚入库候选' })
  b.documents.addCandidateToLibrary(candidate.id, {})
  return true
})()`)
await setInput('.v1-candidate-toolbar input', 'undoreprobe')
await sleep(250)
await shot('d4-candidate-undo.png')
await setInput('.v1-candidate-toolbar input', '')
await sleep(150)
await setInput('.v1-candidate-toolbar input', '')
await evaluate(`(() => { const filter = document.querySelectorAll('.v1-candidate-toolbar select')[0]; if (filter) { filter.value = 'link-pending'; filter.dispatchEvent(new Event('change', { bubbles: true })) } })()`)
await sleep(250)
await shot('d4-candidate-link-failure.png')

// 文本阅读
await navigate('/v1/documents/v1-doc-academic-txt/reader')
await sleep(700)
await shot('d4-reader-text.png')

// 来源跳转：从 D2 词汇来源进入阅读器
const sourceWord = await evaluate(`(() => {
  const b = window.__VM_V1_TEST__
  const word = b.library.activeWords.find((item) => item.sources.some((source) => source.documentId === 'v1-doc-economist'))
  return word ? { id: word.id } : null
})()`)
if (sourceWord) {
  await navigate(`/v1/vocabulary?wordId=${sourceWord.id}`)
  await sleep(700)
  await evaluate(`document.querySelectorAll('.v1-source-list').forEach((item) => { item.open = true })`)
  await sleep(200)
  await evaluate(`(() => { const link = [...document.querySelectorAll('a')].find((node) => node.textContent.includes('跳到原文位置')); link?.click(); return Boolean(link) })()`)
  await sleep(700)
  await shot('d4-source-jump.png')
}

// 回收站 + 只读预览
await navigate('/v1/documents')
await evaluate(`(() => {
  const b = window.__VM_V1_TEST__
  b.documents.softDeleteDocument('v1-doc-scanned')
})()`)
await navigate('/v1/documents/trash')
await shot('d4-trash.png')
await evaluate(`(() => { const row = [...document.querySelectorAll('.v1-trash-row')].find((node) => node.innerText.includes('跨文化沟通')); row?.querySelector('a')?.click(); return Boolean(row) })()`)
await sleep(700)
await shot('d4-reader-preview.png')

// 深色 + 窄屏
await navigate('/v1/documents')
await evaluate(`(() => { document.documentElement.setAttribute('data-v1-theme', 'dark'); document.documentElement.classList.add('dark') })()`)
await sleep(250)
await shot('d4-documents-dark.png')
await evaluate(`(() => { document.documentElement.setAttribute('data-v1-theme', 'light'); document.documentElement.classList.remove('dark') })()`)
await viewport(390, 844)
await navigate('/v1/documents')
await sleep(500)
await shot('d4-documents-mobile.png')
await navigate('/v1/documents/v1-doc-economist/reader')
await sleep(600)
await shot('d4-reader-mobile.png')
ws.close()
