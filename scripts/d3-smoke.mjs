/**
 * D3 学习中心端到端冒烟测试（真实 Chrome）。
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
if (typeof ws.setMaxListeners === 'function') ws.setMaxListeners(50)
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
  await sleep(220)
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
  await sleep(900)
}
async function click(selector) {
  return evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.click(); return true })()`)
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
async function clickText(text, selector = 'button') {
  return evaluate(`(() => {
    const target = [...document.querySelectorAll(${JSON.stringify(selector)})]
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
async function resetLearning(clock = '2026-01-01T00:00:00.000Z') {
  return evaluate(`(() => {
    const b = window.__VM_V1_TEST__
    if (!b) return false
    b.library.resetSeed()
    b.learning.resetAll()
    b.learning.setDevice('test-device-a')
    b.learning.setTestClock(${JSON.stringify(clock)})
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
await navigate('/v1/learning')
await resetLearning()
await navigate('/v1/learning')
const landing = await evaluate(`({ goal: Boolean(document.querySelector('.v1-a514-learning-goal')), modes: document.querySelectorAll('.v1-a514-mode-entry').length, recent: Boolean(document.querySelector('.v1-a514-learning-recent')), config: Boolean(document.querySelector('.v1-learning-config')) })`)
record('D3：A5.14 学习中心独立入口、真实目标与最近记录', landing.goal && landing.modes === 3 && landing.recent && !landing.config, JSON.stringify(landing))
await clickVisibleText('开始学习', '.v1-a514-learning-goal button')
await sleep(500)
record('D3：开始学习进入独立配置而不立即创建会话', await evaluate(`location.search.includes('configure=1') && !!document.querySelector('.v1-learning-config') && !window.__VM_V1_TEST__.learning.activeSession`))

const config = await evaluate(`({
  modes: [...document.querySelectorAll('.v1-learning-mode')].map((node) => node.innerText),
  startEnabled: !document.querySelector('.v1-learning-start')?.disabled,
  quantity: [...document.querySelectorAll('.v1-quantity-chip')].map((node) => node.textContent.trim()),
  active: Boolean(document.querySelector('.v1-active-session-card')),
})`)
record(
  'D3：学习配置包含三种模式/数量/范围',
  config.modes.length === 3 && config.quantity.includes('20（默认）') && config.startEnabled && !config.active,
  JSON.stringify(config),
)

await clickVisibleText('自定义', '.v1-quantity-chip')
await sleep(150)
await setInput('.v1-custom-quantity', '2')
await sleep(200)
await clickVisibleText('开始学习')
await sleep(800)
record('D3：开始学习进入固定会话', (await evaluate(`location.pathname`)).includes('/v1/learning/session/'))
const sessionId = (await evaluate(`location.pathname`)).split('/').pop()
const frontState = await evaluate(`({
  route: location.pathname,
  revealed: Boolean(document.querySelector('.v1-card-back')),
  feedbackButtons: [...document.querySelectorAll('.v1-feedback-actions button')].filter((node) => node.offsetParent !== null).length,
  word: document.querySelector('.v1-flashcard h1')?.textContent ?? '',
  progress: document.querySelector('.v1-session-progress')?.innerText ?? '',
})`)
record('D3：翻面前无反馈按钮', !frontState.revealed && frontState.feedbackButtons === 0 && frontState.word.length > 0, JSON.stringify(frontState))

await click('.v1-reveal-button')
await sleep(350)
record('D3：翻面后显示释义和认识/不认识', await evaluate(`Boolean(document.querySelector('.v1-card-back')) && document.querySelectorAll('.v1-feedback-actions button').length === 2`))

// 模拟保存失败并保留当前卡片
await click('.v1-session-debug summary')
await sleep(150)
await evaluate(`document.querySelector('.v1-session-debug input')?.click()`)
await clickExactText('认识', '.v1-feedback-actions button')
await sleep(400)
const failureState = await evaluate(`({
  error: document.querySelector('.v1-session-error')?.innerText ?? '',
  stillBack: Boolean(document.querySelector('.v1-card-back')),
  route: location.pathname,
  progress: document.querySelector('.v1-session-progress')?.innerText ?? '',
})`)
record('D3：模拟反馈失败保留当前卡与反馈选择', failureState.error.includes('保存失败') && failureState.stillBack, JSON.stringify(failureState))
await evaluate(`document.querySelector('.v1-session-debug input')?.click()`)
await clickExactText('认识', '.v1-feedback-actions button')
await sleep(500)
record('D3：成功反馈后推进卡片', Boolean(await evaluate(`document.querySelector('.v1-session-progress')?.textContent.includes('1 /')`)))

// 回看上一张，不重复反馈
await clickVisibleText('上一张')
await sleep(300)
const previous = await evaluate(`({
  visible: Boolean(document.querySelector('.v1-previous-card')),
  feedbackButtons: document.querySelectorAll('.v1-feedback-actions button').length,
  text: document.querySelector('.v1-previous-card')?.innerText ?? '',
})`)
record('D3：上一张只读且不重复反馈', previous.visible && previous.feedbackButtons === 0 && previous.text.includes('结果只读'), JSON.stringify(previous))
await clickVisibleText('返回当前卡')
await sleep(200)

// 暂停、恢复、刷新
await clickVisibleText('暂停并返回')
await sleep(500)
const hubActive = await evaluate(`({
  active: Boolean(document.querySelector('.v1-active-session-card')),
  text: document.querySelector('.v1-active-session-card')?.innerText ?? '',
})`)
record('D3：离开学习保留活动会话', hubActive.active && hubActive.text.includes('进行中'), JSON.stringify(hubActive))
await clickVisibleText('继续学习')
await sleep(600)
record('D3：继续恢复同一会话', (await evaluate(`location.pathname`)).includes(sessionId) && Boolean(await evaluate(`document.querySelector('.v1-flashcard')`)))
await navigate(`/v1/learning/session/${sessionId}`)
await sleep(600)
record(
  'D3：刷新后恢复队列与进度',
  (await evaluate(`document.querySelector('.v1-session-progress')?.textContent.includes('1 /')`)) &&
    Boolean(await evaluate(`document.querySelector('.v1-flashcard')`)),
)

// 完成剩余卡片（第二张）
await click('.v1-reveal-button')
await sleep(250)
await clickExactText('认识', '.v1-feedback-actions button')
await sleep(600)
const ended = await evaluate(`({
  ended: Boolean(document.querySelector('.v1-session-ended')),
  summary: document.querySelector('.v1-session-summary')?.innerText ?? '',
  historyLink: Boolean(document.querySelector('a[href="/v1/learning/history"]')),
})`)
record('D3：完成会话显示摘要与历史入口', ended.ended && ended.historyLink, JSON.stringify(ended))

await navigate('/v1/learning/history')
await sleep(600)
const history = await evaluate(`({
  rows: document.querySelectorAll('.v1-history-row').length,
  detail: Boolean(document.querySelector('.v1-history-detail')),
  status: document.querySelector('.v1-history-status')?.textContent ?? '',
})`)
record('D3：历史列表显示已完成会话', history.rows >= 1 && history.status.includes('已完成'), JSON.stringify(history))
await click('.v1-history-row')
await sleep(350)
const historyDetail = await evaluate(`({
  open: Boolean(document.querySelector('.v1-history-detail')),
  words: document.querySelectorAll('.v1-history-word').length,
  summary: document.querySelector('.v1-history-detail')?.innerText ?? '',
})`)
record('D3：历史详情包含词汇反馈快照', historyDetail.open && historyDetail.words >= 2 && historyDetail.summary.includes('阶段'), JSON.stringify(historyDetail))

await navigate('/v1/learning/stats')
await sleep(700)
const stats = await evaluate(`({
  cards: [...document.querySelectorAll('.v1-stat-card')].map((node) => node.innerText),
  trendBars: document.querySelectorAll('.v1-trend-bar').length,
  heatCells: document.querySelectorAll('.v1-heat-cell').length,
  dayLinks: Boolean(document.querySelector('.v1-heatmap')),
})`)
record(
  'D3：统计六项/趋势/热力图由数据渲染',
  stats.cards.length === 6 && stats.trendBars === 7 && stats.heatCells >= 365 && stats.dayLinks,
  JSON.stringify({ cards: stats.cards.length, bars: stats.trendBars, cells: stats.heatCells }),
)
await evaluate(`document.querySelector('.v1-heat-cell:not(.level-0):not(.blank)')?.click()`)
await sleep(300)
const dayDetail = await evaluate(`({
  text: document.querySelector('.v1-day-detail')?.innerText ?? '',
  link: document.querySelector('.v1-day-detail a')?.getAttribute('href') ?? '',
})`)
record('D3：热力图点击显示当天行为入口', dayDetail.text.includes('去重词汇') && dayDetail.link.includes('/v1/learning/history?day='), JSON.stringify(dayDetail))
if (dayDetail.link) {
  await evaluate(`document.querySelector('.v1-day-detail a')?.click()`)
  await sleep(500)
  record('D3：热力图日期跳转历史并保留日期筛选', (await evaluate(`location.pathname`)) === '/v1/learning/history' && (await evaluate(`location.search`)).includes('day='))
  await navigate('/v1/learning/stats')
  await sleep(400)
}

await navigate('/v1/learning?configure=1')
await resetLearning()
await navigate('/v1/learning?configure=1')
await clickVisibleText('到期复习')
await clickVisibleText('开始学习')
await sleep(500)
record('D3：无到期词汇显示原因而非伪造成功', await evaluate(`Boolean(document.querySelector('.v1-learning-error'))`))

// 单词本入口预选当前单词本
await navigate('/v1/notebooks/v1-nb-academic')
await sleep(500)
await clickVisibleText('开始学习')
await sleep(700)
const notebookPreselect = await evaluate(`({
  route: location.pathname + location.search,
  checked: [...document.querySelectorAll('.v1-learning-scope input[type="radio"]')].find((node) => node.checked)?.value ?? '',
  selected: document.querySelector('.v1-learning-scope select')?.value ?? '',
})`)
record('D3：单词本入口预选当前单词本', notebookPreselect.route.includes('notebookId=v1-nb-academic') && notebookPreselect.checked === 'notebook' && notebookPreselect.selected === 'v1-nb-academic', JSON.stringify(notebookPreselect))

// 提前结束：活动会话结束后不可继续，记录保留为提前结束。
await resetLearning()
await navigate('/v1/learning?configure=1')
await clickVisibleText('开始学习')
await sleep(600)
await clickVisibleText('暂停并返回')
await sleep(400)
await clickVisibleText('提前结束')
await sleep(250)
await evaluate(`(() => {
  const buttons = [...document.querySelectorAll('.el-message-box__btns button')]
  const confirm = buttons.find((node) => node.textContent.includes('提前结束'))
  confirm?.click()
})()`)
await sleep(550)
const endedSession = await evaluate(`({
  active: Boolean(document.querySelector('.v1-active-session-card')),
  config: Boolean(document.querySelector('.v1-learning-config')),
})`)
record('D3：提前结束活动会话后不能继续', !endedSession.active && endedSession.config, JSON.stringify(endedSession))

// 响应丢失与稳定提交入口、有效时长可见
await resetLearning()
await navigate('/v1/learning?configure=1')
await clickVisibleText('自定义', '.v1-quantity-chip')
await setInput('.v1-custom-quantity', '1')
await sleep(150)
await clickVisibleText('开始学习')
await sleep(700)
const lossSessionId = (await evaluate(`location.pathname`)).split('/').pop()
const durationVisible = await evaluate(`document.querySelector('.v1-session-progress')?.innerText.includes('有效时长')`)
record('D3：未完成会话有效时长可见', durationVisible)
await click('.v1-reveal-button')
await sleep(200)
await click('.v1-session-debug summary')
await sleep(120)
await evaluate(`document.querySelectorAll('.v1-session-debug input')[1]?.click()`)
await clickExactText('认识', '.v1-feedback-actions button')
await sleep(450)
const lostUi = await evaluate(`({
  error: document.querySelector('.v1-session-error')?.innerText ?? '',
  retry: Boolean([...document.querySelectorAll('.v1-session-error button')].find((node) => node.textContent.includes('重试确认'))),
})`)
record('D3：响应丢失显示真实重试入口', lostUi.error.includes('响应丢失') && lostUi.retry, JSON.stringify(lostUi))
const lostBlocked = await evaluate(`(() => {
  const reveal = document.querySelector('.v1-reveal-button')
  const skip = [...document.querySelectorAll('button')].find((node) => node.textContent.includes('跳过'))
  const pause = [...document.querySelectorAll('button')].find((node) => node.textContent.includes('暂停并返回'))
  return { reveal: reveal?.disabled, skip: skip?.disabled, pause: pause?.disabled }
})()`)
record('D3：响应丢失待确认期间禁止翻面/跳过/暂停', lostBlocked.reveal === true && lostBlocked.skip === true && lostBlocked.pause === true, JSON.stringify(lostBlocked))
await clickVisibleText('重试确认')
await sleep(600)
const lostResolved = await evaluate(`(() => {
  const b = window.__VM_V1_TEST__
  const session = b.learning.getSession(${JSON.stringify(lossSessionId)})
  return {
    status: session?.status,
    events: b.learning.stored.events.filter((event) => event.sessionId === ${JSON.stringify(lossSessionId)}).length,
    results: session ? Object.keys(session.results).length : 0,
    ended: Boolean(document.querySelector('.v1-session-ended')),
  }
})()`)
record(
  'D3：响应丢失重试不重复计分并推进完成',
  lostResolved.status === 'completed' && lostResolved.events === 1 && lostResolved.results === 1 && lostResolved.ended,
  JSON.stringify(lostResolved),
)

// 键盘只注册一次：一次按键不产生两份反馈
await resetLearning()
await navigate('/v1/learning?configure=1')
await clickVisibleText('自定义', '.v1-quantity-chip')
await setInput('.v1-custom-quantity', '2')
await sleep(150)
await clickVisibleText('开始学习')
await sleep(650)
await click('.v1-reveal-button')
await sleep(200)
await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: '1', bubbles: true }))`)
await sleep(450)
await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: '1', bubbles: true }))`)
await sleep(450)
const keyboardOnce = await evaluate(`(() => {
  const b = window.__VM_V1_TEST__
  const session = b.learning.activeSession
  return { results: session ? Object.keys(session.results).length : -1, events: session ? b.learning.stored.events.filter((event) => event.sessionId === session.id).length : -1 }
})()`)
record('D3：键盘反馈一次只提交一份', keyboardOnce.results === 1 && keyboardOnce.events === 1, JSON.stringify(keyboardOnce))
await evaluate(`(() => { const b = window.__VM_V1_TEST__; if (b.learning.activeSession) b.learning.endSession(b.learning.activeSession.id, 'test-cleanup') })()`)

// 隔离持久化：新增词汇刷新后仍存在，学习状态与 V0.9 分离。
await evaluate(`(() => {
  localStorage.removeItem('vm-prototype-state-v1')
  const b = window.__VM_V1_TEST__
  b.library.addWord({ term: 'persistedprobe', partOfSpeech: 'n.', definitions: ['D3 持久化测试'] })
  return true
})()`)
await navigate('/v1/vocabulary')
const persistence = await evaluate(`({
  word: document.body.innerText.includes('persistedprobe'),
  activeAccountId: localStorage.getItem('vm-v1-active-account-v1'),
  libraryKey: Boolean(localStorage.getItem('vm-v1-library-v1::' + (localStorage.getItem('vm-v1-active-account-v1') || ''))),
  learningKey: Boolean(localStorage.getItem('vm-v1-learning-v1::' + (localStorage.getItem('vm-v1-active-account-v1') || ''))),
  v09Key: localStorage.getItem('vm-prototype-state-v1'),
})`)
record(
  'D3：隔离模拟词汇与学习状态刷新恢复，不写 V0.9',
  persistence.word && persistence.activeAccountId && persistence.libraryKey && persistence.learningKey && persistence.v09Key === null,
  JSON.stringify(persistence),
)

const failed = results.filter((result) => !result.pass)
await writeFile('.tmp/d3-smoke-result.json', JSON.stringify(results, null, 2))
console.log('\n============ D3 E2E 结果 ============')
console.log(`总计 ${results.length} 项，通过 ${results.length - failed.length} 项，失败 ${failed.length} 项`)
failed.forEach((result) => console.log(`- ${result.name}: ${result.detail}`))
ws.close()
process.exit(failed.length ? 1 : 0)
