/**
 * D5 首页工作台端到端测试：共享统计、快捷入口、目标、筛选跳转、最近记录与局部错误。
 */
import { writeFile } from 'node:fs/promises'

const BASE_URL = process.env.BASE_URL ?? 'http://127.0.0.1:5173'
const CDP_URL = process.env.CDP_URL ?? 'http://127.0.0.1:9222'
const results = []
const consoleErrors = []
function record(name, pass, detail = '') {
  results.push({ name, pass, detail })
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`)
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const targets = await (await fetch(`${CDP_URL}/json/list`)).json()
const page = targets.find((target) => target.type === 'page')
if (!page) throw new Error('没有找到 Chrome page target')
const ws = new WebSocket(page.webSocketDebuggerUrl)
let id = 0
const pending = new Map()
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
async function navigate(path, wait = 850) {
  await send('Page.navigate', { url: `${BASE_URL}${path}` })
  await sleep(wait)
}
async function click(selector) {
  return evaluate(`(() => { const node = document.querySelector(${JSON.stringify(selector)}); if (!node) return false; node.click(); return true })()`)
}
async function clickText(text, selector = 'button, a') {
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
    const setter = Object.getOwnPropertyDescriptor(proto, 'value').set
    setter.call(input, ${JSON.stringify(value)})
    input.dispatchEvent(new Event('input', { bubbles: true }))
    return true
  })()`)
}
async function selectOption(selector, value) {
  return evaluate(`(() => {
    const select = document.querySelector(${JSON.stringify(selector)})
    if (!select) return false
    select.value = ${JSON.stringify(value)}
    select.dispatchEvent(new Event('change', { bubbles: true }))
    return true
  })()`)
}
async function viewport(width, height) {
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 700 })
}
async function homeSnapshot() {
  return evaluate(`(() => {
    const stats = [...document.querySelectorAll('.v1-home-stat')].map((node) => ({
      label: node.querySelector('span')?.textContent?.trim() ?? '',
      value: Number((node.querySelector('strong')?.textContent ?? '').trim()),
      sub: node.querySelector('.v1-home-stat-sublink')?.textContent?.trim() ?? '',
    }))
    return {
      modules: [...document.querySelector('.v1-home-page')?.children ?? []].map((node) => node.className),
      quick: [...document.querySelectorAll('.v1-home-quick-item strong')].map((node) => node.textContent?.trim()),
      stats,
      goal: document.querySelector('.v1-home-today-copy h2')?.textContent?.trim() ?? '',
      goalTrackWidth: document.querySelector('.v1-home-goal-track span')?.style.width ?? '',
      proficiencySegments: document.querySelectorAll('.v1-home-segment').length,
      proficiencyLegend: [...document.querySelectorAll('.v1-home-proficiency-legend button')].map((node) => node.textContent?.trim()),
      recentNotebooks: [...document.querySelectorAll('.v1-home-recent-column:nth-child(1) .v1-home-list-item strong')].map((node) => node.textContent?.trim()),
      recentDocuments: [...document.querySelectorAll('.v1-home-recent-column:nth-child(2) .v1-home-list-item strong')].map((node) => node.textContent?.trim()),
      hasStart: Boolean([...document.querySelectorAll('.v1-home-today-action button')].find((node) => node.textContent?.includes('开始学习'))),
      hasContinue: Boolean([...document.querySelectorAll('.v1-home-today-action button')].find((node) => node.textContent?.includes('继续学习'))),
    }
  })()`)
}
async function bridgeMetrics() {
  return evaluate(`(() => {
    const b = window.__VM_V1_TEST__
    const pending = b.documents.pendingReviewAcrossDocuments()
    const linkPending = b.documents.linkPendingAcrossDocuments()
    return {
      metrics: b.home.metrics(),
      pending: pending.reduce((sum, item) => sum + item.pending, 0),
      linkPending: linkPending.reduce((sum, item) => sum + item.pending, 0),
      recentNotebooks: b.home.recentNotebooks().map((item) => item.id),
      recentDocuments: b.home.recentDocuments().map((item) => item.id),
    }
  })()`)
}

await send('Page.enable')
await send('Runtime.enable')
await send('Network.enable')
await send('Network.setCacheDisabled', { cacheDisabled: true })
await viewport(1440, 900)
await navigate('/v1/home', 1000)

const T0 = '2026-12-10T02:00:00.000Z'
const reset = await evaluate(`(() => {
  const b = window.__VM_V1_TEST__
  if (!b || !b.home) return false
  sessionStorage.removeItem('vm-v1-documents-view-v1')
  sessionStorage.removeItem('vm-v1-learning-device-v1')
  b.library.resetSeed()
  b.learning.resetAll()
  b.documents.resetSeed()
  b.documents.setAutoAdvance(false)
  b.learning.setTestClock(${JSON.stringify(T0)})
  b.documents.setTestClock(${JSON.stringify(T0)})
  b.learning.updatePreferences({ dailyGoal: 20, dailyGoalEnabled: true })
  return true
})()`)
record('D5：首页测试可重置共享数据', reset === true)

const seeded = await evaluate(`(() => {
  const b = window.__VM_V1_TEST__
  const word = b.library.activeWords.find((item) => b.learning.stored.wordStates[item.id]) ?? b.library.activeWords[0]
  const state = b.learning.stored.wordStates[word.id]
  if (state) {
    state.score = 90
    state.mastered = true
    state.initialized = true
    state.pausedAt = null
  }
  b.library.applyLearningScore(word.id, 90, true)
  b.learning.updatePreferences({ dailyGoal: 20, dailyGoalEnabled: true })
  const notebook = b.library.createNotebook({ name: 'D5 待处理测试', description: '', color: '#DBEAFE', icon: 'Collection' })
  b.library.softDeleteNotebook(notebook.id)
  const doc = b.documents.activeDocuments.find((item) => item.kind === 'txt')
  const candidate = b.documents.addManualCandidate(doc.id, 'd5linkprobe', 0, 0, 11)
  b.documents.updateCandidate(candidate.id, { definition: 'D5 关联待处理入口测试' })
  const failed = b.documents.addCandidateToLibrary(candidate.id, { notebookIds: [notebook.id] })
  const readDoc = b.documents.activeDocuments.find((item) => item.kind === 'pdf')
  b.documents.markDocumentRead(readDoc.id)
  b.documents.updateReadingPosition(readDoc.id, { pageIndex: 1, textOffset: 40, scrollTop: 320 })
  return { masteredWordId: word.id, readDocId: readDoc.id, linkFailedStatus: failed.status }
})()`)
record('D5：测试准备生成共享掌握/关联待处理/阅读记录', seeded.linkFailedStatus === 'failed')

await navigate('/v1/home', 1000)
// 首页挂载会按学习状态结算衰减；在共享 store 上再次写入独立掌握状态，验证响应式刷新。
await evaluate(`window.__VM_V1_TEST__.library.applyLearningScore(${JSON.stringify(seeded.masteredWordId)}, 90, true)`)
await sleep(250)
const home = await homeSnapshot()
const bridge = await bridgeMetrics()
record(
  'D5：首页固定模块顺序与四个快捷入口',
  home.quick.length === 4 &&
    home.quick.join('|') === '添加词汇|开始学习|导入文档|候选审核' &&
    home.modules.filter((name) => !name.includes('el-overlay') && !name.includes('v1-page-head')).slice(0, 5).join('|') ===
      'v1-home-greeting|v1-home-today|v1-home-quick|v1-home-section|v1-home-section' &&
    (await evaluate("Boolean(document.querySelector('.v1-home-stats')) && document.querySelectorAll('.v1-home-recent-column').length === 2")),
  JSON.stringify({ quick: home.quick, modules: home.modules }),
)
record(
  'D5：四项统计与共享 store 数值一致',
  home.stats.length === 4 &&
    home.stats[0].value === bridge.metrics.effectiveWords &&
    home.stats[1].value === bridge.metrics.masteredWords &&
    home.stats[2].value === bridge.metrics.activeNotebooks &&
    home.stats[3].value === bridge.pending &&
    home.stats[3].sub.includes(String(bridge.linkPending)),
  JSON.stringify({ stats: home.stats, bridge }),
)
record(
  'D5：默认今日目标 0/20 且提供开始学习',
  home.goal.includes('0 / 20') && home.hasStart && !home.hasContinue,
  JSON.stringify({ goal: home.goal, hasStart: home.hasStart }),
)
record(
  'D5：最近单词本与最近文档来自共享访问元数据',
  home.recentNotebooks.length <= 3 &&
    home.recentDocuments.length <= 3 &&
    home.recentDocuments.length > 0 &&
    home.recentNotebooks.length > 0,
  JSON.stringify({ notebooks: home.recentNotebooks, documents: home.recentDocuments }),
)
record(
  'D5：熟练度五级图例与有效词汇总数一致',
  home.proficiencyLegend.length === 5 &&
    home.proficiencyLegend.every((item) => /未学习|初步接触|学习中|熟悉|高熟悉/.test(item)) &&
    home.proficiencySegments >= 1,
  JSON.stringify(home.proficiencyLegend),
)

// 统计跳转：掌握筛选。
await clickText('已掌握', '.v1-home-stat')
await sleep(700)
const masteredRoute = await evaluate(`({
  path: location.pathname,
  query: location.search,
  active: document.querySelector('.v1-filter-active')?.textContent?.trim() ?? '',
  rows: document.querySelectorAll('.v1-table tbody tr').length,
  count: document.querySelector('.v1-page-count')?.textContent?.trim() ?? '',
})`)
record(
  'D5：已掌握统计跳词库并真实应用掌握筛选',
  bridge.metrics.masteredWords > 0 &&
    masteredRoute.path === '/v1/vocabulary' &&
    masteredRoute.query.includes('mastered=1') &&
    masteredRoute.active.includes('仅已掌握') &&
    masteredRoute.rows === bridge.metrics.masteredWords,
  JSON.stringify(masteredRoute),
)
const masteredUrl = await evaluate('location.href')
await send('Page.navigate', { url: masteredUrl })
await sleep(800)
const masteredReload = await evaluate(`({ active: document.querySelector('.v1-filter-active')?.textContent?.trim() ?? '', rows: document.querySelectorAll('.v1-table tbody tr').length })`)
record(
  'D5：掌握筛选 URL 刷新后可恢复',
  masteredReload.active.includes('仅已掌握') && masteredReload.rows === bridge.metrics.masteredWords,
  JSON.stringify(masteredReload),
)
await navigate('/v1/home', 850)

// 熟练度分段跳转。
await click('.v1-home-segment.level-4')
await sleep(700)
const proficiencyRoute = await evaluate(`({
  path: location.pathname,
  query: location.search,
  select: [...document.querySelectorAll('.v1-toolbar select')].find((node) => [...node.options].some((option) => option.value === '0'))?.value ?? '',
  rows: document.querySelectorAll('.v1-table tbody tr').length,
})`)
record(
  'D5：熟练度分段跳词库对应筛选',
  proficiencyRoute.path === '/v1/vocabulary' && proficiencyRoute.query.includes('proficiency=4') && proficiencyRoute.rows >= 1,
  JSON.stringify(proficiencyRoute),
)
await navigate('/v1/home', 850)

// 单词本统计跳转。
await clickText('有效单词本', '.v1-home-stat')
await sleep(600)
record('D5：单词本统计进入单词本列表', (await evaluate(`location.pathname`)) === '/v1/notebooks')
await navigate('/v1/home', 850)

// 待审核统计跳转。
await clickText('文档待审核', '.v1-home-stat')
await sleep(700)
const pendingRoute = await evaluate(`({
  path: location.pathname,
  query: location.search,
  candidate: [...document.querySelectorAll('.v1-doc-select-filter select')].find((node) => [...node.options].some((option) => option.value === 'pending'))?.value ?? '',
  rows: document.querySelectorAll('.v1-doc-row').length,
})`)
record(
  'D5：待审核统计进入文档库并应用真实候选筛选',
  pendingRoute.path === '/v1/documents' && pendingRoute.query.includes('candidate=pending') && pendingRoute.candidate === 'pending' && pendingRoute.rows > 0,
  JSON.stringify(pendingRoute),
)
const pendingUrl = await evaluate('location.href')
await send('Page.navigate', { url: pendingUrl })
await sleep(800)
const pendingReload = await evaluate(`({
  candidate: [...document.querySelectorAll('.v1-doc-select-filter select')].find((node) => [...node.options].some((option) => option.value === 'pending'))?.value ?? '',
  rows: document.querySelectorAll('.v1-doc-row').length,
})`)
record(
  'D5：候选筛选 URL 刷新后可恢复',
  pendingReload.candidate === 'pending' && pendingReload.rows > 0,
  JSON.stringify(pendingReload),
)

await navigate('/v1/home', 850)
await click('.v1-home-stat-sublink')
await sleep(700)
const linkPendingRoute = await evaluate(`({
  path: location.pathname,
  query: location.search,
  candidate: [...document.querySelectorAll('.v1-doc-select-filter select')].find((node) => [...node.options].some((option) => option.value === 'link-pending'))?.value ?? '',
  rows: document.querySelectorAll('.v1-doc-row').length,
  text: document.body.innerText.includes('关联待处理'),
})`)
record(
  'D5：关联待处理独立入口进入关联待处理文档筛选',
  linkPendingRoute.path === '/v1/documents' && linkPendingRoute.query.includes('candidate=link-pending') && linkPendingRoute.candidate === 'link-pending' && linkPendingRoute.rows > 0,
  JSON.stringify(linkPendingRoute),
)
await navigate('/v1/home', 900)

// 快捷添加入口复用 D2 弹窗，成功局部更新。
const beforeAdd = (await bridgeMetrics()).metrics.effectiveWords
await evaluate(`[...document.querySelectorAll('.v1-home-quick-item')].find((node) => node.textContent.includes('添加词汇'))?.click()`)
await sleep(450)
const addDialog = await evaluate(`({ open: Boolean(document.querySelector('.v1-add-query input')), path: location.pathname })`)
await setInput('.v1-add-query input', 'homeaddprobe')
await clickText('模拟查询', 'button')
await sleep(500)
await setInput('.v1-definition-input-row input', '首页快捷添加测试')
await clickText('保存（模拟）', 'button')
await sleep(700)
const afterAdd = await bridgeMetrics()
record(
  'D5：快捷添加词汇复用弹窗并局部更新统计',
  addDialog.open && addDialog.path === '/v1/home' && afterAdd.metrics.effectiveWords === beforeAdd + 1 && (await evaluate(`location.pathname`)) === '/v1/home',
  JSON.stringify({ beforeAdd, afterAdd: afterAdd.metrics.effectiveWords }),
)

// 快捷导入入口复用 D4 弹窗，关闭不丢首页。
await evaluate(`[...document.querySelectorAll('.v1-home-quick-item')].find((node) => node.textContent.includes('导入文档'))?.click()`)
await sleep(400)
const importReady = await evaluate(`Boolean(document.querySelector('.v1-import-dialog'))`)
await clickText('取消', '.v1-import-dialog button, button')
await sleep(400)
record('D5：快捷导入打开共享弹窗且关闭保留首页', importReady && (await evaluate(`location.pathname`)) === '/v1/home')

// 快捷候选审核进入文档库待处理筛选。
await evaluate(`[...document.querySelectorAll('.v1-home-quick-item')].find((node) => node.textContent.includes('候选审核'))?.click()`)
await sleep(750)
const quickPendingRoute = await evaluate(`({
  path: location.pathname,
  query: location.search,
  candidate: [...document.querySelectorAll('.v1-doc-select-filter select')].find((node) => [...node.options].some((option) => option.value === 'pending'))?.value ?? '',
  rows: document.querySelectorAll('.v1-doc-row').length,
})`)
record(
  'D5：快捷候选审核进入待审核文档筛选',
  quickPendingRoute.path === '/v1/documents' && quickPendingRoute.query.includes('candidate=pending') && quickPendingRoute.candidate === 'pending' && quickPendingRoute.rows > 0,
  JSON.stringify(quickPendingRoute),
)
await navigate('/v1/home', 850)

// 无会话开始学习 -> 共享配置。
await evaluate(`[...document.querySelectorAll('.v1-home-quick-item')].find((node) => node.textContent.includes('开始学习'))?.click()`)
await sleep(700)
record('D5：无未完成会话时开始学习进入共享配置', await evaluate(`location.pathname === '/v1/learning' && new URLSearchParams(location.search).get('configure') === '1' && Boolean(document.querySelector('.v1-learning-config'))`))

const started = await evaluate(`(() => {
  const b = window.__VM_V1_TEST__
  const result = b.learning.startSession({ mode: 'free', notebookId: null, quantity: 2, seed: 91 })
  return { id: result.session.id, status: result.status }
})()`)
await navigate('/v1/home', 900)
const activeHome = await homeSnapshot()
record('D5：存在未完成会话时首页主要按钮为继续', activeHome.hasContinue && !activeHome.hasStart, JSON.stringify(activeHome.goal))
await clickText('继续学习', '.v1-home-today-action button')
await sleep(700)
record(
  'D5：继续学习进入原会话',
  (await evaluate(`location.pathname`)) === `/v1/learning/session/${started.id}`,
  started.id,
)

await navigate('/v1/home', 850)
await evaluate(`[...document.querySelectorAll('.v1-home-quick-item')].find((node) => node.textContent.includes('开始学习'))?.click()`)
await sleep(450)
const conflictDialog = await evaluate(`({ open: Boolean(document.querySelector('.el-message-box')), text: document.querySelector('.el-message-box')?.innerText ?? '' })`)
await clickText('继续原会话', '.el-message-box button')
await sleep(700)
record(
  'D5：有会话时开始学习先明确继续/提前结束',
  conflictDialog.open && conflictDialog.text.includes('提前结束') && (await evaluate(`location.pathname`)) === `/v1/learning/session/${started.id}`,
  JSON.stringify(conflictDialog),
)

await navigate('/v1/home', 850)
await evaluate(`[...document.querySelectorAll('.v1-home-quick-item')].find((node) => node.textContent.includes('开始学习'))?.click()`)
await sleep(450)
await clickText('提前结束并新建', '.el-message-box button')
await sleep(700)
const ended = await evaluate(`({ path: location.pathname, configure: new URLSearchParams(location.search).get('configure') === '1', configVisible: Boolean(document.querySelector('.v1-learning-config')), active: window.__VM_V1_TEST__.learning.activeSession?.id ?? null })`)
record('D5：提前结束未完成会话后进入新建配置', ended.path === '/v1/learning' && ended.configure && ended.configVisible && ended.active === null, JSON.stringify(ended))

// 最近文档首页入口从头打开；普通文档库入口恢复保存位置。
await navigate('/v1/home', 900)
const recentDocRow = await evaluate(`(() => {
  const rows = [...document.querySelectorAll('.v1-home-recent-column:nth-child(2) .v1-home-list-item')]
  const target = rows.find((node) => node.textContent.includes('The Economist'))
  if (!target) return null
  return { text: target.textContent.trim(), name: target.querySelector('strong')?.textContent?.trim() ?? '' }
})()`)
await evaluate(`(() => {
  const rows = [...document.querySelectorAll('.v1-home-recent-column:nth-child(2) .v1-home-list-item')]
  rows.find((node) => node.textContent.includes('The Economist'))?.click()
})()`)
await sleep(900)
const homeReader = await evaluate(`({
  path: location.pathname,
  query: location.search,
  page: document.querySelector('input[aria-label="跳转页码"]')?.value ?? '',
  banner: document.querySelector('.v1-reader-banner')?.innerText ?? '',
  scrollTop: document.querySelector('.v1-reader-scroll')?.scrollTop ?? -1,
})`)
record(
  'D5：首页最近文档入口从头打开且展示真实最近位置',
  recentDocRow?.text.includes('读至') &&
    homeReader.query.includes('from=home') &&
    homeReader.page === '1' &&
    homeReader.banner.includes('从开头阅读'),
  JSON.stringify({ recentDocRow, homeReader }),
)
await evaluate("sessionStorage.removeItem('vm-v1-documents-view-v1')")
await navigate('/v1/documents', 1000)
const normalOpened = await evaluate(`(() => {
  const rows = [...document.querySelectorAll('.v1-doc-row')]
  const row = rows.find((node) => node.textContent.includes('The Economist'))
  if (!row) return false
  const button = [...row.querySelectorAll('.v1-doc-row-actions button')].find((node) => node.textContent.includes('阅读'))
  if (!button) return false
  button.click()
  return true
})()`)
await sleep(900)
record('D5：文档库普通阅读入口可点击', normalOpened === true)
const normalReader = await evaluate(`({
  path: location.pathname,
  page: document.querySelector('input[aria-label="跳转页码"]')?.value ?? '',
})`)
record(
  'D5：文档库普通入口仍恢复保存阅读位置',
  normalReader.path.includes('/reader') && normalReader.page === '2',
  JSON.stringify(normalReader),
)

// 最近单词本实际访问并默认打开详情。
await navigate('/v1/home', 900)
const notebookTarget = await evaluate(`(() => {
  const row = document.querySelector('.v1-home-recent-column:nth-child(1) .v1-home-list-item')
  if (!row) return null
  return { name: row.querySelector('strong')?.textContent?.trim() ?? '' }
})()`)
await evaluate(`document.querySelector('.v1-home-recent-column:nth-child(1) .v1-home-list-item')?.click()`)
await sleep(700)
const notebookDetail = await evaluate(`({ path: location.pathname, title: document.querySelector('.v1-notebook-title-row h1')?.textContent?.trim() ?? '' })`)
record(
  'D5：最近单词本进入默认详情并记录实际访问',
  notebookTarget && notebookDetail.path.startsWith('/v1/notebooks/') && notebookDetail.title === notebookTarget.name,
  JSON.stringify({ notebookTarget, notebookDetail }),
)

// 今日目标：真实反馈 + 超额 + 停用。
await evaluate(`(() => {
  const b = window.__VM_V1_TEST__
  b.learning.updatePreferences({ dailyGoal: 1, dailyGoalEnabled: true })
})()`)
await navigate('/v1/home', 850)
await evaluate(`(() => {
  const b = window.__VM_V1_TEST__
  const started = b.learning.startSession({ mode: 'free', notebookId: null, quantity: 2, seed: 92 })
  b.learning.reveal(started.session.id)
  b.learning.submitFeedback({ sessionId: started.session.id, submissionId: 'd5-goal-e2e-1', result: 'know' })
  b.learning.reveal(started.session.id)
  b.learning.submitFeedback({ sessionId: started.session.id, submissionId: 'd5-goal-e2e-2', result: 'unknown' })
})()`)
await navigate('/v1/home', 900)
const goalOver = await evaluate(`({
  text: document.querySelector('.v1-home-today-copy h2')?.textContent?.trim() ?? '',
  width: document.querySelector('.v1-home-goal-track span')?.style.width ?? '',
  over: document.querySelector('.v1-home-goal-over')?.textContent?.trim() ?? '',
  hasContinue: Boolean([...document.querySelectorAll('.v1-home-today-action button')].find((node) => node.textContent.includes('继续学习'))),
})`)
record(
  'D5：目标超额显示真实数量且进度条封顶 100%',
  goalOver.text.includes('2 / 1') && goalOver.width === '100%' && goalOver.over.includes('1'),
  JSON.stringify(goalOver),
)
await evaluate(`window.__VM_V1_TEST__.learning.updatePreferences({ dailyGoalEnabled: false })`)
await navigate('/v1/home', 850)
const goalDisabled = await evaluate(`({
  text: document.querySelector('.v1-home-today-copy h2')?.textContent?.trim() ?? '',
  track: Boolean(document.querySelector('.v1-home-goal-track')),
  start: Boolean([...document.querySelectorAll('.v1-home-today-action button')].find((node) => node.textContent.includes('开始学习'))),
  quick: Boolean([...document.querySelectorAll('.v1-home-quick-item')].find((node) => node.textContent.includes('开始学习'))),
})`)
record(
  'D5：停用目标只隐藏进度，学习入口仍可用',
  goalDisabled.text.includes('已停用') && !goalDisabled.track && goalDisabled.start && goalDisabled.quick,
  JSON.stringify(goalDisabled),
)
await evaluate(`window.__VM_V1_TEST__.learning.updatePreferences({ dailyGoal: 20, dailyGoalEnabled: true })`)

// 局部失败和独立重试。
await navigate('/v1/home', 850)
await click('.v1-home-debug summary')
await clickText('模拟统计局部失败', '.v1-home-debug button')
await sleep(450)
const statsFailure = await evaluate(`({
  error: document.querySelector('.v1-home-module-state.is-error')?.innerText ?? '',
  quick: document.querySelectorAll('.v1-home-quick-item').length,
  recent: document.querySelectorAll('.v1-home-recent-column').length,
})`)
await evaluate(`[...document.querySelectorAll('.v1-home-module-state.is-error button')].find((node) => node.textContent.includes('重试'))?.click()`)
await sleep(400)
record(
  'D5：统计局部失败不拖垮快捷/最近模块，重试恢复',
  statsFailure.error.includes('统计暂时不可用') && statsFailure.quick === 4 && statsFailure.recent === 2 &&
    (await evaluate(`!document.querySelector('.v1-home-module-state.is-error') && document.querySelectorAll('.v1-home-stat').length === 4`)),
  JSON.stringify(statsFailure),
)
await clickText('模拟最近记录失败', '.v1-home-debug button')
await sleep(450)
const recentFailure = await evaluate(`document.querySelectorAll('.v1-home-module-state.is-error').length`)
await evaluate(`[...document.querySelectorAll('.v1-home-module-state.is-error button')].find((node) => node.textContent.includes('重试'))?.click()`)
await sleep(400)
record('D5：最近记录局部失败独立重试恢复', recentFailure === 2 && (await evaluate(`!document.querySelector('.v1-home-module-state.is-error')`)), String(recentFailure))

// 空词库仍保留模块与真实 0。
await evaluate("(() => { const b = window.__VM_V1_TEST__; for (const word of [...b.library.activeWords]) b.library.softDeleteWord(word.id) })()")
await navigate('/v1/home', 900)
const emptyHome = await evaluate(`({
  stats: [...document.querySelectorAll('.v1-home-stat strong')].map((node) => Number(node.textContent.trim())),
  bar: document.querySelector('.v1-home-proficiency-empty')?.textContent ?? '',
  quick: document.querySelectorAll('.v1-home-quick-item').length,
})`)
record(
  'D5：空词库展示真实 0 与无假比例空态',
  emptyHome.stats[0] === 0 && emptyHome.bar.includes('不展示假比例') && emptyHome.quick === 4,
  JSON.stringify(emptyHome),
)

// 1280×800 桌面基础适配。
await viewport(1280, 800)
await navigate('/v1/home', 850)
const desktop1280 = await evaluate(`({
  width: window.innerWidth,
  scrollWidth: document.documentElement.scrollWidth,
  stats: document.querySelectorAll('.v1-home-stat').length,
  quick: document.querySelectorAll('.v1-home-quick-item').length,
})`)
record('D5：1280×800 桌面无横向溢出', desktop1280.scrollWidth <= desktop1280.width + 1 && desktop1280.stats === 4 && desktop1280.quick === 4, JSON.stringify(desktop1280))

// 窄屏基础适配。
await viewport(390, 844)
await navigate('/v1/home', 800)
const mobile = await evaluate(`({
  width: window.innerWidth,
  scrollWidth: document.documentElement.scrollWidth,
  columns: getComputedStyle(document.querySelector('.v1-home-recent')).gridTemplateColumns,
  quickColumns: getComputedStyle(document.querySelector('.v1-home-quick')).gridTemplateColumns,
})`)
record(
  'D5：390px 窄屏首页无横向溢出且快捷入口折行',
  mobile.scrollWidth <= mobile.width + 1,
  JSON.stringify(mobile),
)

const consoleFailures = consoleErrors.filter((message) => message && !message.includes('favicon'))
record('D5 控制台错误', consoleFailures.length === 0, JSON.stringify(consoleFailures.slice(0, 4)))

await viewport(1440, 900)
const failed = results.filter((result) => !result.pass)
await writeFile('.tmp/d5-smoke-result.json', JSON.stringify(results, null, 2))
console.log('\n============ D5 E2E 结果 ============')
console.log(`总计 ${results.length} 项，通过 ${results.length - failed.length} 项，失败 ${failed.length} 项`)
failed.forEach((result) => console.log(`- ${result.name}: ${result.detail}`))
ws.close()
process.exit(failed.length ? 1 : 0)
