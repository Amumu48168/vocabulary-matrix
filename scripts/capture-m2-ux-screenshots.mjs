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
async function shot(name) {
  const response = await send('Page.captureScreenshot', { format: 'png' })
  await writeFile(`${OUT_DIR}/${name}`, Buffer.from(response.data, 'base64'))
  console.log(`captured ${name}`)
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
await clickText('自定义')
await sleep(300)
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
await navigate('/v1/data/import', 900)
await shot('24-import.png')
await navigate(`/v1/data/import?task=${importTaskId}`, 900)
await shot('38-import-preview.png')

const exportTaskId = await evaluate(`(() => {
  const tc = window.__VM_V1_TEST__.taskCenter
  const created = tc.createExportTask({ ranges: ['words'], format: 'csv' })
  tc.advance(true)
  tc.advance(true)
  return created.task.id
})()`)
await navigate(`/v1/data/export?task=${exportTaskId}`, 900)
await shot('22-export.png')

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
await navigate('/v1/data/import', 800)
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

console.log('A5.14 M2-UX screenshots complete')
ws.close()
