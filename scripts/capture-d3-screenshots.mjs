/**
 * D3 学习中心实际截图（合成数据，真实运行原型）。
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const BASE_URL = process.env.BASE_URL ?? 'http://127.0.0.1:5173'
const CDP_URL = process.env.CDP_URL ?? 'http://127.0.0.1:9222'
const OUT_DIR = 'docs/v1/screenshots/d3'
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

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
async function viewport(width, height, mobile = false) {
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile })
  await sleep(250)
}
async function navigate(path) {
  const loaded = new Promise((resolve) => {
    const timer = setTimeout(resolve, 9000)
    const listener = (message) => {
      if (message.method === 'Page.loadEventFired') {
        clearTimeout(timer)
        ws.removeEventListener('message', listener)
        resolve()
      }
    }
    ws.addEventListener('message', listener)
  })
  await send('Page.navigate', { url: `${BASE_URL}${path}` })
  await loaded
  await sleep(1000)
}
async function shot(name, clip = null) {
  const response = await send('Page.captureScreenshot', {
    format: 'png',
    ...(clip ? { clip: { ...clip, scale: 1 }, captureBeyondViewport: true } : {}),
  })
  await writeFile(join(OUT_DIR, name), Buffer.from(response.data, 'base64'))
  console.log('captured', name)
}
async function clickVisibleText(text, selector = 'button') {
  return evaluate(`(() => {
    const target = [...document.querySelectorAll(${JSON.stringify(selector)})]
      .filter((node) => node.offsetParent !== null && node.getClientRects().length)
      .find((node) => (node.textContent || '').replace(/\\s+/g, ' ').includes(${JSON.stringify(text)}))
    if (!target) return false
    target.click()
    return true
  })()`)
}
async function clickExactText(text, selector = 'button') {
  return evaluate(`(() => {
    const target = [...document.querySelectorAll(${JSON.stringify(selector)})]
      .find((node) => node.textContent.trim() === ${JSON.stringify(text)})
    if (!target) return false
    target.click()
    return true
  })()`)
}
async function setInput(selector, value) {
  return evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)})
    if (!el) return false
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
    if (setter) setter.call(el, ${JSON.stringify(value)})
    else el.value = ${JSON.stringify(value)}
    el.dispatchEvent(new Event('input', { bubbles: true }))
    el.dispatchEvent(new Event('change', { bubbles: true }))
    return true
  })()`)
}

await send('Page.enable')
await send('Runtime.enable')
await send('Network.enable')
await send('Network.setCacheDisabled', { cacheDisabled: true })
await viewport(1440, 900, false)
await mkdir(OUT_DIR, { recursive: true })
await navigate('/v1/learning')

// 合成确定性历史：跨日、完成/提前结束、单词本范围、有效时长。
const seedResult = await evaluate(`(() => {
  const b = window.__VM_V1_TEST__
  b.library.resetSeed()
  b.learning.resetAll()
  b.learning.setDevice('capture-device')
  const dates = ['2026-06-01T09:00:00+08:00', '2026-06-02T19:30:00+08:00', '2026-06-05T10:00:00+08:00', '2026-06-11T20:00:00+08:00']
  const patterns = [['know', 'know', 'know'], ['know', 'unknown'], ['unknown', 'know', 'know'], ['know']]
  let counter = 0
  for (let index = 0; index < dates.length; index += 1) {
    b.learning.setTestClock(dates[index])
    const quantity = patterns[index].length
    const started = b.learning.startSession({ mode: index === 2 ? 'free' : index === 0 ? 'new' : 'free', notebookId: index === 1 ? 'v1-nb-academic' : null, quantity, seed: 100 + index })
    if (started.status !== 'started') continue
    const session = started.session
    for (const outcome of patterns[index]) {
      const current = b.learning.currentItem(session)
      if (!current) break
      b.learning.reveal(session.id)
      b.learning.setTestClock(new Date(new Date(dates[index]).getTime() + (++counter) * 120000).toISOString())
      b.learning.submitFeedback({ sessionId: session.id, submissionId: 'capture-' + counter, result: outcome })
    }
    if (session.status === 'active') b.learning.endSession(session.id, 'ended-by-user')
  }
  return {
    historyCount: b.learning.stored.sessions.length,
    stats: b.learning.cumulativeStats(),
  }
})()`)
console.log('seeded', seedResult)

await navigate('/v1/learning')
await shot('d3-config.png')

const activeId = await evaluate(`(() => {
  const b = window.__VM_V1_TEST__
  const active = b.learning.startSession({ mode: 'free', notebookId: null, quantity: 3, seed: 9 })
  return active.status === 'started' ? active.session.id : ''
})()`)

if (activeId) {
  await navigate(`/v1/learning/session/${activeId}`)
  await sleep(700)
  await shot('d3-session-front.png')
  await evaluate(`document.querySelector('.v1-reveal-button')?.click()`)
  await sleep(400)
  await shot('d3-session-back.png')

  // 模拟保存失败态
  await evaluate(`document.querySelector('.v1-session-debug summary')?.click()`)
  await sleep(120)
  await evaluate(`document.querySelector('.v1-session-debug input')?.click()`)
  await clickExactText('不认识', '.v1-feedback-actions button')
  await sleep(450)
  await shot('d3-session-failure.png')
  await evaluate(`document.querySelectorAll('.v1-session-debug input')[0]?.click()`)
  await evaluate(`document.querySelectorAll('.v1-session-debug input')[1]?.click()`)
  await clickExactText('认识', '.v1-feedback-actions button')
  await sleep(450)
  await shot('d3-session-lost.png')
  await clickVisibleText('重试确认')
  await sleep(500)
  await clickVisibleText('暂停并返回')
  await sleep(500)
  await shot('d3-active-session.png')

  // 完成会话截图
  await evaluate(`(() => {
    const b = window.__VM_V1_TEST__
    const session = b.learning.activeSession
    if (!session) return false
    let guard = 0
    while (b.learning.currentItem(session) && guard < 20) {
      guard += 1
      b.learning.reveal(session.id)
      b.learning.submitFeedback({ sessionId: session.id, submissionId: 'capture-finish-' + guard, result: 'know' })
    }
    return true
  })()`)
  await navigate(`/v1/learning/session/${activeId}`)
  await sleep(500)
  await shot('d3-session-completed.png')
}

// 跳过态截图
const skipSessionId = await evaluate(`(() => {
  const b = window.__VM_V1_TEST__
  const started = b.learning.startSession({ mode: 'free', notebookId: null, quantity: 2, seed: 44 })
  return started.status === 'started' ? started.session.id : ''
})()`)
if (skipSessionId) {
  await navigate(`/v1/learning/session/${skipSessionId}`)
  await sleep(450)
  await clickVisibleText('跳过（不计分）')
  await sleep(350)
  await shot('d3-session-skipped.png')
  await evaluate(`(() => { const b = window.__VM_V1_TEST__; if (b.learning.activeSession) b.learning.endSession(b.learning.activeSession.id, 'capture-cleanup') })()`)
}

await navigate('/v1/learning/stats')
await sleep(700)
await shot('d3-stats-trend.png')
const heatmapClip = await evaluate(`(() => {
  const target = document.querySelector('.v1-heatmap')?.closest('.v1-learning-panel')
  if (!target) return null
  const rect = target.getBoundingClientRect()
  return {
    x: Math.max(0, rect.x),
    y: Math.max(0, rect.y + window.scrollY),
    width: Math.min(rect.width, 1100),
    height: Math.min(rect.height, 700),
  }
})()`)
if (heatmapClip) {
  await shot('d3-stats-heatmap.png', heatmapClip)
} else {
  await shot('d3-stats-heatmap.png')
}

// 热力图行为日期筛选
await evaluate(`document.querySelector('.v1-heat-cell:not(.level-0):not(.blank)')?.click()`)
await sleep(250)
const behaviorLink = await evaluate(`document.querySelector('.v1-day-detail a')?.getAttribute('href') ?? ''`)
if (behaviorLink) {
  await evaluate(`document.querySelector('.v1-day-detail a')?.click()`)
  await sleep(500)
  await shot('d3-history-behavior.png')
}

await navigate('/v1/learning/history')
await sleep(600)
await shot('d3-history-list.png')
await evaluate(`(() => {
  const rows = [...document.querySelectorAll('.v1-history-row')]
  const completed = rows.find((row) => (row.querySelector('.v1-history-status')?.textContent || '').includes('已完成'))
  ;(completed ?? rows[0])?.click()
})()`)
await sleep(450)
await shot('d3-history-detail.png')

// 深色学习卡片
await evaluate(`(() => { document.querySelector('.v1-sidebar-desktop .v1-side-tool')?.click() })()`)
await sleep(200)
await clickVisibleText('深色', '.v1-segmented button')
await clickExactText('学习', '.v1-learning-tabs a')
await sleep(500)
const activeLink = await evaluate(`document.querySelector('.v1-active-session-card') ? true : false`)
if (!activeLink) {
  await evaluate(`(() => {
    const b = window.__VM_V1_TEST__
    const started = b.learning.startSession({ mode: 'free', notebookId: null, quantity: 2, seed: 55 })
    return started.status
  })()`)
  await navigate('/v1/learning')
  await sleep(400)
}
await clickVisibleText('继续学习')
await sleep(500)
await shot('d3-dark-session.png')
await evaluate(`document.querySelector('.v1-sidebar-desktop .v1-side-tool')?.click()`)
await sleep(150)
await clickVisibleText('浅色', '.v1-segmented button')
await sleep(250)

// 窄屏配置
await viewport(390, 844, true)
await navigate('/v1/learning')
await evaluate(`(() => { const b = window.__VM_V1_TEST__; if (b.learning.activeSession) b.learning.endSession(b.learning.activeSession.id, 'capture-cleanup') })()`)
await sleep(300)
await shot('d3-mobile-config.png')

console.log('done ->', OUT_DIR)
ws.close()
