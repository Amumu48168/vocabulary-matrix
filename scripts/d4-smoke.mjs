/**
 * D4 端到端交互测试：文档导入、阅读、候选审核、来源跳转、任务抽屉、回收站。
 * 使用合成夹具与本地模拟任务；不连接真实后端/解析。
 */
import { writeFile } from 'node:fs/promises'

const BASE_URL = process.env.BASE_URL ?? 'http://127.0.0.1:5173'
const CDP_URL = process.env.CDP_URL ?? 'http://127.0.0.1:9222'
const results = []
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
function record(name, pass, detail = '') {
  results.push({ name, pass, detail })
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`)
}

const targets = await (await fetch(`${CDP_URL}/json/list`)).json()
const page = targets.find((target) => target.type === 'page')
const ws = new WebSocket(page.webSocketDebuggerUrl)
let id = 0
const pending = new Map()
let consoleErrors = []
ws.onmessage = (event) => {
  const message = JSON.parse(event.data)
  if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
    consoleErrors.push(message.params.args.map((arg) => arg.value ?? arg.description).join(' '))
  }
  if (message.method === 'Runtime.exceptionThrown') {
    consoleErrors.push(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text)
  }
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
async function navigate(path, wait = 800) {
  await send('Page.navigate', { url: `${BASE_URL}${path}` })
  await sleep(wait)
}
async function click(selector) {
  await evaluate(`document.querySelector(${JSON.stringify(selector)})?.click()`)
}
async function clickText(text, selector = 'button, a') {
  const clicked = await evaluate(`(() => {
    const nodes = [...document.querySelectorAll(${JSON.stringify(selector)})]
    const node = nodes.find((item) => item.textContent.trim() === ${JSON.stringify(text)} || item.textContent.includes(${JSON.stringify(text)}))
    if (!node) return false
    node.click()
    return true
  })()`)
  if (!clicked) throw new Error(`找不到可点击文本：${text}`)
}
async function setInput(selector, value) {
  await evaluate(`(() => {
    const input = document.querySelector(${JSON.stringify(selector)})
    if (!input) return false
    const proto = input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
    const setter = Object.getOwnPropertyDescriptor(proto, 'value').set
    setter.call(input, ${JSON.stringify(value)})
    input.dispatchEvent(new Event('input', { bubbles: true }))
    input.dispatchEvent(new Event('change', { bubbles: true }))
    return true
  })()`)
}

await send('Runtime.enable')
await send('Page.enable')
await send('Network.enable')
await send('Network.setCacheDisabled', { cacheDisabled: true })
await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
await navigate('/v1/documents', 1000)
const reset = await evaluate(`(() => {
  const b = window.__VM_V1_TEST__
  if (!b || !b.documents) return false
  sessionStorage.removeItem('vm-v1-documents-view-v1')
  b.library.resetSeed()
  b.learning.resetAll()
  b.documents.resetSeed()
  b.documents.setAutoAdvance(true)
  b.documents.setTestClock('2026-12-10T02:00:00.000Z')
  return true
})()`)
record('D4：测试桥与文档 store 可用', reset)
await navigate('/v1/documents', 900)

const initial = await evaluate(`({
  title: document.querySelector('h1')?.innerText,
  rows: document.querySelectorAll('.v1-doc-row').length,
  folders: document.querySelectorAll('.v1-doc-folder-item').length,
  quota: document.querySelector('.v1-doc-quota')?.innerText ?? '',
})`)
record('D4：文档列表展示合成文档/文件夹/配额', initial.title === '文档库' && initial.rows >= 5 && initial.folders >= 5, JSON.stringify(initial))

// 导入粘贴文本
await clickText('导入文档')
await sleep(250)
await clickText('粘贴文本')
await setInput('.v1-import-paste input', 'E2E导入文本')
await setInput(
  '.v1-import-paste textarea',
  'The resilient team must mitigate risk and scrutinize the evidence. A probesel marker appears here; later another probesel marker appears in context. Transparency is beneficial and a coherent framework can integrate feedback.',
)
await clickText('加入批次')
await sleep(200)
const planReady = await evaluate(`document.querySelector('.v1-import-row-status')?.innerText ?? ''`)
record('D4：导入弹窗显示校验计划', planReady.includes('可导入'), planReady)
await clickText('导入 1 份')
await sleep(500)
let importedDoc = null
for (let attempt = 0; attempt < 30; attempt += 1) {
  importedDoc = await evaluate(`(() => {
    const doc = window.__VM_V1_TEST__.documents.activeDocuments.find((item) => item.originalName === 'E2E导入文本.txt')
    return doc ? { id: doc.id, parse: doc.parseStatus, extract: doc.extractStatus, candidates: window.__VM_V1_TEST__.documents.candidateCounts(doc.id).total } : null
  })()`)
  if (importedDoc?.extract === 'success') break
  await sleep(300)
}
record(
  'D4：粘贴导入后自动解析/提取并出现候选',
  importedDoc && importedDoc.parse === 'success' && importedDoc.extract === 'success' && importedDoc.candidates > 0,
  JSON.stringify(importedDoc),
)
record(
  'D4：导入弹窗关闭且列表刷新',
  await evaluate(`(() => { const dialog = document.querySelector('.v1-import-dialog'); return !dialog || dialog.offsetParent === null || getComputedStyle(dialog).display === 'none' })()`),
)
const probeselWordId = await evaluate(`(() => {
  const b = window.__VM_V1_TEST__
  const existing = b.library.findActiveByTerm('probesel')
  if (existing) return existing.id
  return b.library.addWord({ term: 'probesel', partOfSpeech: 'n.', definitions: ['手选定位测试词'] }).wordId
})()`)

// 打开阅读器
await evaluate(`(() => {
  const row = [...document.querySelectorAll('.v1-doc-row')].find((node) => node.innerText.includes('E2E导入文本'))
  row?.click()
  return Boolean(row)
})()`)
await sleep(900)
const reader = await evaluate(`({
  title: document.querySelector('.v1-reader-title strong')?.innerText,
  pages: document.querySelectorAll('.v1-read-page').length,
  highlights: document.querySelectorAll('.v1-read-seg[data-candidate-id]').length,
  candidates: document.querySelectorAll('.v1-candidate-card').length,
  panel: Boolean(document.querySelector('.v1-candidate-panel')),
})`)
record(
  'D4：阅读器显示原文/候选高亮/审核面板',
  reader.title === 'E2E导入文本' && reader.pages >= 1 && reader.highlights > 0 && reader.candidates > 0 && reader.panel,
  JSON.stringify(reader),
)

// 真实 DOM Range：选择同词第二次出现并手选，记录实际偏移并直接关联已有词。
const selectedSecond = await evaluate(`(() => {
  const root = document.querySelector('.v1-read-text[data-page-index="0"]')
  if (!root) return null
  const text = root.textContent ?? ''
  const first = text.indexOf('probesel')
  const second = text.indexOf('probesel', first + 1)
  if (second < 0) return null
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  let remaining = second
  let node = walker.nextNode()
  while (node) {
    if (remaining <= node.textContent.length) break
    remaining -= node.textContent.length
    node = walker.nextNode()
  }
  if (!node) return null
  const range = document.createRange()
  range.setStart(node, remaining)
  range.setEnd(node, remaining + 'probesel'.length)
  const selection = window.getSelection()
  selection.removeAllRanges()
  selection.addRange(range)
  document.dispatchEvent(new Event('selectionchange'))
  return { second, selected: selection.toString() }
})()`)
await sleep(250)
const manualBarVisible = await evaluate(`Boolean(document.querySelector('.v1-reader-manual-bar'))`)
record('D4：阅读器捕获实际 DOM 选区与第二处偏移', manualBarVisible && selectedSecond?.selected === 'probesel' && selectedSecond.second > 0, JSON.stringify(selectedSecond))
if (manualBarVisible) await clickText('手选为候选')
await sleep(450)
const manualLinked = await evaluate(`(() => {
  const b = window.__VM_V1_TEST__
  const docId = ${JSON.stringify(importedDoc.id)}
  const candidate = b.documents.candidatesFor(docId).find((item) => item.term === 'probesel')
  const source = candidate?.wordId ? b.library.getWord(candidate.wordId)?.sources.find((item) => item.candidateId === candidate.id) : null
  return {
    status: candidate?.status,
    wordId: candidate?.wordId,
    starts: candidate?.occurrences.map((item) => item.startOffset) ?? [],
    sourceStarts: source?.occurrences?.map((item) => item.startOffset) ?? [],
    target: ${JSON.stringify(probeselWordId)},
  }
})()`)
record(
  'D4：手选已有词直接关联并保留第二处聚合来源',
  manualLinked.status === 'linked' &&
    manualLinked.wordId === manualLinked.target &&
    manualLinked.starts.includes(selectedSecond?.second) &&
    manualLinked.sourceStarts.includes(selectedSecond?.second),
  JSON.stringify(manualLinked),
)

// 搜索与专注
await setInput('.v1-reader-search', 'probesel')
await sleep(300)
const search = await evaluate(`({ count: document.querySelector('.v1-reader-search-count')?.innerText ?? '', hits: document.querySelectorAll('.v1-search-hit').length })`)
await click('button[aria-label="下一处"]')
await sleep(250)
const secondSearch = await evaluate(`document.querySelector('.v1-reader-search-count')?.innerText ?? ''`)
record(
  'D4：同页多匹配搜索可逐项定位',
  search.count.includes('1/2') && search.hits >= 2 && secondSearch.includes('2/2'),
  JSON.stringify({ search, secondSearch }),
)
await clickText('专注')
await sleep(250)
const focused = await evaluate(`(() => {
  const panel = document.querySelector('.v1-candidate-panel')
  const left = document.querySelector('.v1-reader-left')
  return { focus: Boolean(document.querySelector('.v1-reader-page.is-focus')), panel: !panel || getComputedStyle(panel).display === 'none', left: !left || getComputedStyle(left).display === 'none' }
})()`)
record('D4：专注隐藏左右面板', focused.focus && focused.panel && focused.left, JSON.stringify(focused))
await clickText('退出专注')
await sleep(200)

// 手工候选并入库/撤销
const manualCandidate = await evaluate(`(() => {
  const b = window.__VM_V1_TEST__
  const doc = b.documents.getDocument(${JSON.stringify(importedDoc.id)})
  const candidate = b.documents.addManualCandidate(doc.id, 'probeinclude', 0, 0, 12)
  b.documents.updateCandidate(candidate.id, { definition: 'E2E 手选候选', partOfSpeech: 'n.' })
  return { id: candidate.id, manual: candidate.manuallyAdded }
})()`)
record('D4：手选候选绕过自动过滤', manualCandidate.manual)
await setInput('.v1-candidate-toolbar input', 'probeinclude')
await sleep(300)
const filteredCandidate = await evaluate(`({ count: document.querySelectorAll('.v1-candidate-card').length, text: document.querySelector('.v1-candidate-card')?.innerText ?? '' })`)
record('D4：候选独立搜索过滤', filteredCandidate.count === 1 && filteredCandidate.text.includes('probeinclude'), JSON.stringify(filteredCandidate))
await clickText('入库', '.v1-candidate-card-actions button')
await sleep(500)
const included = await evaluate(`(() => {
  const b = window.__VM_V1_TEST__
  const c = b.documents.getCandidate(${JSON.stringify(manualCandidate.id)})
  const word = c?.wordId ? b.library.getWord(c.wordId) : null
  return {
    status: c?.status,
    wordId: c?.wordId,
    source: word?.sources.find((source) => source.candidateId === ${JSON.stringify(manualCandidate.id)})?.documentId,
    undo: Boolean(document.querySelector('.v1-candidate-undo')),
    eligible: Boolean(c?.wordId && b.learning.eligibleWords('new', null).some((item) => item.wordId === c.wordId)),
  }
})()`)
record(
  'D4：候选入库写词汇/来源并进入学习资格',
  included.status === 'included' && included.source === importedDoc.id && included.undo && included.eligible,
  JSON.stringify(included),
)
const includedWordId = included.wordId
await clickText('撤销', '.v1-candidate-undo button')
await sleep(300)
const undone = await evaluate(`(() => {
  const b = window.__VM_V1_TEST__
  return { status: b.documents.getCandidate(${JSON.stringify(manualCandidate.id)})?.status, word: Boolean(${JSON.stringify(includedWordId)} ? b.library.getWord(${JSON.stringify(includedWordId)}) : false) }
})()`)
record('D4：10 秒撤销恢复候选并清理新建词', undone.status === 'pending' && undone.word === false, JSON.stringify(undone))

// 再次入库用于 D2 来源跳转
await clickText('入库', '.v1-candidate-card-actions button')
await sleep(350)
const linkedWordId = await evaluate(`window.__VM_V1_TEST__.documents.getCandidate(${JSON.stringify(manualCandidate.id)})?.wordId ?? ''`)
await navigate(`/v1/vocabulary?wordId=${linkedWordId}`, 700)
await sleep(300)
await evaluate(`(() => {
  const details = [...document.querySelectorAll('.v1-source-list')]
  details.forEach((item) => { item.open = true })
})()`)
const sourceLink = await evaluate(`(() => {
  const link = [...document.querySelectorAll('a')].find((node) => node.textContent.includes('跳到原文位置'))
  return link?.getAttribute('href') ?? ''
})()`)
record('D4：D2 词汇详情显示真实来源入口', sourceLink.includes(`/v1/documents/${importedDoc.id}/reader`), sourceLink)
if (sourceLink) {
  await evaluate(`([...document.querySelectorAll('a')].find((node) => node.textContent.includes('跳到原文位置')))?.click()`)
  await sleep(600)
}
const sourceJump = await evaluate(`({ path: location.pathname, search: location.search, banner: document.querySelector('.v1-reader-banner')?.innerText ?? '' })`)
record(
  'D4：来源按 occurrence/offset 跳转且不覆盖正常进度',
  sourceJump.search.includes('source=1') &&
    sourceJump.search.includes('offset=') &&
    sourceJump.search.includes('occurrence=') &&
    sourceJump.banner.includes('不覆盖正常阅读进度'),
  JSON.stringify(sourceJump),
)

// 书签/笔记
await clickText('书签', '.v1-reader-left-tabs button')
await clickText('在当前位置添加书签')
await sleep(250)
const bookmark = await evaluate(`window.__VM_V1_TEST__.documents.getDocument(${JSON.stringify(importedDoc.id)})?.bookmarks.length ?? 0`)
record('D4：阅读器书签写入', bookmark >= 1, String(bookmark))
await clickText('信息', '.v1-reader-toolbar-right button')
await sleep(300)
await setInput('.v1-reader-info textarea', 'E2E 自动保存笔记')
await sleep(900)
const note = await evaluate(`(() => { const doc = window.__VM_V1_TEST__.documents.getDocument(${JSON.stringify(importedDoc.id)}); return { note: doc?.note, status: document.querySelector('.v1-reader-note-state')?.innerText ?? '' } })()`)
record('D4：文档笔记暂停输入后自动保存', note.note === 'E2E 自动保存笔记' && note.status.includes('已保存'), JSON.stringify(note))
await evaluate(`document.querySelector('.el-drawer__close-btn')?.click()`)
await sleep(300)

// 任务抽屉
await click('.v1-task-entry')
await sleep(350)
const taskDrawer = await evaluate(`({ open: Boolean(document.querySelector('.v1-task-drawer')), tabs: document.querySelectorAll('.v1-task-tabs button').length, text: document.querySelector('.v1-task-drawer')?.innerText.slice(0, 200) ?? '' })`)
record('D4：顶部任务抽屉可打开并显示模拟任务', taskDrawer.open && taskDrawer.tabs === 4, JSON.stringify({ open: taskDrawer.open, tabs: taskDrawer.tabs }))
await evaluate(`document.querySelector('.v1-task-drawer .v1-icon-button')?.click()`)
await sleep(200)

// 回收站只读预览：等待目标文档和实际确认弹窗，不依赖全页文字前300字或固定300ms。
await navigate('/v1/documents', 600)
const trashFixture = await evaluate(`(() => {
  const b = window.__VM_V1_TEST__
  const plan = b.documents.planImport([{ name: 'TrashE2E.txt', kind: 'txt', sizeBytes: 300, text: 'A resilient reader should verify evidence and maintain transparency. Trash fixture for UI lifecycle.' }], null)
  const result = b.documents.executeImport(plan, [{ action: 'import' }], null)
  b.documents.runAllTasks(20)
  return { id: result.createdDocumentIds[0] ?? '', plan: plan.map(x=>x.status), items: result.items }
})()`)
const trashDocId = trashFixture.id
async function waitForValue(expression, timeout = 6000) {
  const deadline = Date.now() + timeout
  let value
  do {
    value = await evaluate(expression)
    if (value) return value
    await sleep(100)
  } while (Date.now() < deadline)
  return value
}
await navigate('/v1/documents', 600)
await clickText('重置', '.v1-doc-toolbar button')
await setInput('.v1-doc-search input', 'TrashE2E')
const rowReady = await waitForValue(`[...document.querySelectorAll('.v1-doc-row')].some(row => row.innerText.includes('TrashE2E') && row.querySelector('.v1-doc-row-actions button.danger'))`)
const clickedDelete = rowReady && await evaluate(`(() => {
  const row = [...document.querySelectorAll('.v1-doc-row')].find(node => node.innerText.includes('TrashE2E'))
  const button = row?.querySelector('.v1-doc-row-actions button.danger')
  if (!button || button.disabled) return false
  button.click()
  return true
})()`)
const confirmSelector = `(() => {
  const boxes = [...document.querySelectorAll('.el-message-box')].filter(box => box.getClientRects().length && box.innerText.includes('TrashE2E'))
  const button = boxes.at(-1)?.querySelector('.el-message-box__btns .el-button--primary')
  return button && !button.disabled && button.textContent.includes('移入回收站')
})()`
const confirmReady = clickedDelete && await waitForValue(confirmSelector)
if (confirmReady) await evaluate(`(() => {
  const box = [...document.querySelectorAll('.el-message-box')].filter(box => box.getClientRects().length && box.innerText.includes('TrashE2E')).at(-1)
  box.querySelector('.el-message-box__btns .el-button--primary').click()
})()`)
const deleted = confirmReady && await waitForValue(`Boolean(window.__VM_V1_TEST__.documents.getDocument(${JSON.stringify(trashDocId)}, true)?.deletedAt)`)
await navigate('/v1/documents/trash', 600)
const trash = await waitForValue(`(() => {
  const rows = [...document.querySelectorAll('.v1-trash-row')]
  const target = rows.find(row => row.innerText.includes('TrashE2E') && row.querySelector('a')?.getAttribute('href')?.includes(${JSON.stringify(trashDocId || '__missing__')}))
  return target ? { rows: rows.length, name: target.innerText, href: target.querySelector('a').getAttribute('href') } : null
})()`)
record('D4：文档移入回收站列表', Boolean(trashDocId && clickedDelete && confirmReady && deleted && trash), JSON.stringify({ trashFixture, rowReady, clickedDelete, confirmReady, deleted, trash }))
if (trash) await evaluate(`([...document.querySelectorAll('.v1-trash-row')].find(row => row.querySelector('a')?.getAttribute('href') === ${JSON.stringify(trash.href)}))?.querySelector('a')?.click()`)
const preview = await waitForValue(`(() => {
  const banner = document.querySelector('.v1-reader-banner.readonly')?.innerText ?? ''
  return location.pathname === '/v1/documents/' + ${JSON.stringify(trashDocId)} + '/reader' && location.search.includes('preview=1') && banner.includes('只读预览') ? { path: location.pathname, preview: true, banner } : null
})()`)
record('D4：回收站只读预览不写正常进度', Boolean(preview), JSON.stringify({ preview, trashDocId }))
const beforePreview = await evaluate(`window.__VM_V1_TEST__.documents.getDocument(${JSON.stringify(trashDocId)}, true)?.readingPosition.pageIndex`)
await evaluate(`document.querySelector('.v1-reader-pdfbar')?.scrollIntoView()`)
await sleep(200)
const afterPreview = await evaluate(`window.__VM_V1_TEST__.documents.getDocument(${JSON.stringify(trashDocId)}, true)?.readingPosition.pageIndex`)
record('D4：只读预览 store 拒绝读取进度写入', Boolean(preview) && beforePreview !== undefined && beforePreview === afterPreview, JSON.stringify({ beforePreview, afterPreview }))

// 返回文档库恢复查询/排序/滚动上下文
await navigate('/v1/documents', 700)
await setInput('.v1-doc-search input', 'E2E导入文本')
await sleep(250)
await clickText('名称', '.v1-doc-table-head button')
await sleep(250)
await evaluate(`(() => { const row = document.querySelector('.v1-doc-row'); row?.click(); return Boolean(row) })()`)
await sleep(600)
await clickText('← 文档库')
await sleep(700)
const restoredView = await evaluate(`({
  query: document.querySelector('.v1-doc-search input')?.value ?? '',
  nameHeader: document.querySelector('.v1-doc-table-head button')?.innerText ?? '',
  rows: document.querySelectorAll('.v1-doc-row').length,
})`)
record(
  'D4：返回文档库恢复查询与排序上下文',
  restoredView.query === 'E2E导入文本' && restoredView.nameHeader.includes('名称') && restoredView.rows >= 1,
  JSON.stringify(restoredView),
)

record('D4 控制台错误', consoleErrors.length === 0, consoleErrors.join(' | '))
const failed = results.filter((result) => !result.pass)
await writeFile('.tmp/d4-smoke-result.json', JSON.stringify(results, null, 2))
console.log('\n============ D4 E2E 结果 ============')
console.log(`总计 ${results.length} 项，通过 ${results.length - failed.length} 项，失败 ${failed.length} 项`)
failed.forEach((result) => console.log(`- ${result.name}: ${result.detail}`))
ws.close()
process.exit(failed.length ? 1 : 0)
