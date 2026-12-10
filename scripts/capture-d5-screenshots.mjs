/**
 * D5 首页实际截图：默认/目标超额/停用/局部失败/待处理跳转/最近入口/深色/窄屏/空态。
 */
import { mkdir, writeFile } from 'node:fs/promises'

const BASE_URL = process.env.BASE_URL ?? 'http://127.0.0.1:5173'
const CDP_URL = process.env.CDP_URL ?? 'http://127.0.0.1:9222'
const OUT_DIR = 'docs/v1/screenshots/d5'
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
async function navigate(path, wait = 900) {
  await send('Page.navigate', { url: `${BASE_URL}${path}` })
  await sleep(wait)
}
async function viewport(width, height) {
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 700 })
}
async function shot(name) {
  const response = await send('Page.captureScreenshot', { format: 'png' })
  await writeFile(`${OUT_DIR}/${name}`, Buffer.from(response.data, 'base64'))
  console.log(`captured ${name}`)
}

await send('Page.enable')
await send('Runtime.enable')
await viewport(1440, 900)
await navigate('/v1/home', 1000)

const T0 = '2026-12-10T02:00:00.000Z'
await evaluate(`(() => {
  const b = window.__VM_V1_TEST__
  sessionStorage.removeItem('vm-v1-documents-view-v1')
  sessionStorage.removeItem('vm-v1-learning-device-v1')
  b.library.resetSeed()
  b.learning.resetAll()
  b.documents.resetSeed()
  b.documents.setAutoAdvance(false)
  b.learning.setTestClock(${JSON.stringify(T0)})
  b.documents.setTestClock(${JSON.stringify(T0)})
  b.learning.updatePreferences({ dailyGoal: 20, dailyGoalEnabled: true })
  const states = b.learning.stored.wordStates
  const words = b.library.activeWords
  const targets = [90, 70, 50, 30, 10]
  targets.forEach((score, index) => {
    const word = words[index]
    const state = states[word.id]
    if (!state) return
    state.score = score
    state.mastered = score >= 80
    state.initialized = true
    state.pausedAt = null
    b.library.applyLearningScore(word.id, score, score >= 80)
  })
  b.learning.updatePreferences({ dailyGoal: 20, dailyGoalEnabled: true })
  for (const notebook of b.library.activeNotebooks.slice(0, 3)) b.library.visitNotebook(notebook.id)
  const doc = b.documents.activeDocuments.find((item) => item.kind === 'pdf')
  b.documents.markDocumentRead(doc.id)
  const goalSession = b.learning.startSession({ mode: 'free', notebookId: null, quantity: 2, seed: 96 })
  b.learning.reveal(goalSession.session.id)
  b.learning.submitFeedback({ sessionId: goalSession.session.id, submissionId: 'd5-shot-1', result: 'know' })
  b.learning.reveal(goalSession.session.id)
  b.learning.submitFeedback({ sessionId: goalSession.session.id, submissionId: 'd5-shot-2', result: 'unknown' })
  b.learning.startSession({ mode: 'free', notebookId: null, quantity: 3, seed: 97 })
})()`)
await navigate('/v1/home', 1100)
await shot('d5-home-default.png')

await evaluate(`window.__VM_V1_TEST__.learning.updatePreferences({ dailyGoal: 1 })`)
await navigate('/v1/home', 900)
await shot('d5-home-goal-over.png')

await evaluate(`window.__VM_V1_TEST__.learning.updatePreferences({ dailyGoalEnabled: false })`)
await navigate('/v1/home', 900)
await shot('d5-home-goal-disabled.png')

await evaluate(`window.__VM_V1_TEST__.learning.updatePreferences({ dailyGoal: 20, dailyGoalEnabled: true })`)
await navigate('/v1/home', 900)
await evaluate(`document.querySelector('.v1-home-debug summary')?.click()`)
await sleep(200)
await evaluate(`[...document.querySelectorAll('.v1-home-debug button')].find((node) => node.textContent.includes('统计局部失败'))?.click()`)
await sleep(450)
await shot('d5-home-stats-failure.png')

await navigate('/v1/home', 900)
await evaluate(`document.querySelectorAll('.v1-home-stat')[3]?.click()`)
await sleep(900)
await shot('d5-home-pending-jump.png')

await navigate('/v1/home', 900)
await evaluate(`(() => {
  const rows = [...document.querySelectorAll('.v1-home-recent-column:nth-child(2) .v1-home-list-item')]
  rows.find((node) => node.textContent.includes('The Economist'))?.click()
})()`)
await sleep(1000)
await shot('d5-home-reader-start.png')

await navigate('/v1/home', 900)
await evaluate(`(() => { document.documentElement.setAttribute('data-v1-theme', 'dark'); document.documentElement.classList.add('dark') })()`)
await sleep(250)
await shot('d5-home-dark.png')
await evaluate(`(() => { document.documentElement.setAttribute('data-v1-theme', 'light'); document.documentElement.classList.remove('dark') })()`)

await viewport(390, 844)
await navigate('/v1/home', 900)
await shot('d5-home-mobile.png')

await viewport(1440, 900)
await evaluate(`(() => {
  const b = window.__VM_V1_TEST__
  for (const word of [...b.library.activeWords]) b.library.softDeleteWord(word.id)
})()`)
await navigate('/v1/home', 900)
await shot('d5-home-empty.png')

console.log('D5 screenshots complete')
ws.close()
