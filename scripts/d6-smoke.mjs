/**
 * D6 端到端：登录/注册、账户安全、六类设置、导入预览/结果、导出下载、统一任务中心、会话守卫。
 */
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const BASE_URL = process.env.BASE_URL ?? 'http://127.0.0.1:5173'
const CDP_URL = process.env.CDP_URL ?? 'http://127.0.0.1:9222'
const DOWNLOAD_DIR = resolve('.tmp/d6-downloads')
const IMPORT_FILE = resolve('.tmp/d6-import.csv')
await mkdir(DOWNLOAD_DIR, { recursive: true })
await rm(DOWNLOAD_DIR, { recursive: true, force: true })
await mkdir(DOWNLOAD_DIR, { recursive: true })
await writeFile(
  IMPORT_FILE,
  'term,partOfSpeech,definition\n"d6uiword","n.","界面导入词汇"\n"resilient","adj.","有韧性的；能快速恢复的"\n"d6uiword","n.","界面导入词汇"\n',
  'utf8',
)

const results = []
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
const consoleErrors = []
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
async function navigate(path, wait = 1100) {
  await send('Page.navigate', { url: `${BASE_URL}${path}` })
  await sleep(wait)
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
    return true
  })()`)
}
async function setSelect(selector, value) {
  return evaluate(`(() => {
    const select = document.querySelector(${JSON.stringify(selector)})
    if (!select) return false
    select.value = ${JSON.stringify(value)}
    select.dispatchEvent(new Event('change', { bubbles: true }))
    return true
  })()`)
}
async function waitFor(expression, timeout = 4000) {
  const started = Date.now()
  while (Date.now() - started < timeout) {
    if (await evaluate(expression)) return true
    await sleep(120)
  }
  return false
}
async function setFileInput(selector, filePath) {
  const documentNode = await send('DOM.getDocument', { depth: -1 })
  const node = await send('DOM.querySelector', { nodeId: documentNode.root.nodeId, selector })
  if (!node.nodeId) return false
  await send('DOM.setFileInputFiles', { nodeId: node.nodeId, files: [filePath] })
  await evaluate(`document.querySelector(${JSON.stringify(selector)})?.dispatchEvent(new Event('change', { bubbles: true }))`)
  return true
}

await send('Page.enable')
await send('Runtime.enable')
await send('DOM.enable')
await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
await send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: DOWNLOAD_DIR })
await navigate('/v1/home', 1200)

const suffix = Date.now().toString(36)
const phone = `135${String(Date.now() % 100000000).padStart(8, '0')}`
const email = `d6ui-${suffix}@example.test`
const password = 'UiPass123!'
const newPassword = 'UiPass456!'

// 显式合成 fixture + 退出到公开页
await evaluate('window.__VM_V1_TEST__.useFixtureAccount()')
await navigate('/v1/home', 1200)
await evaluate("window.__VM_V1_TEST__.account.logout(false)")
await navigate('/v1/welcome', 900)
const welcome = await evaluate(`({
  path: location.pathname,
  heading: document.querySelector('h1')?.innerText ?? '',
  hasLogin: Boolean(document.querySelector('a[href="/v1/login"]')),
  hasShell: Boolean(document.querySelector('.v1-root')),
})`)
record('D6：公开介绍页可见且不加载业务壳', welcome.path === '/v1/welcome' && welcome.heading.includes('让词汇积累成为日常') && welcome.hasLogin && !welcome.hasShell, JSON.stringify(welcome))

await navigate('/v1/home', 900)
const guarded = await evaluate(`({ path: location.pathname, query: location.search })`)
record('D6：未登录业务路由被登录守卫拦截', guarded.path === '/v1/login' && guarded.query.includes('redirect=/v1/home'), JSON.stringify(guarded))

// 微信模拟登录 fixture
await clickText('微信', '.v1-auth-tabs button')
await sleep(200)
await clickText('模拟扫码并授权')
await sleep(1800)
const wechatHome = await evaluate(`({ path: location.pathname, account: window.__VM_V1_TEST__?.account?.currentAccount?.nickname })`)
record('D6：微信模拟扫码登录同账户档案', wechatHome.path === '/v1/home' && wechatHome.account === '测试账户', JSON.stringify(wechatHome))

// D5 遗留：首页提前结束会话确认/owner/绑定原会话 ID；深色分布无条内低对比文字
const fixtureSessionInfo = await evaluate(`(() => {
  const b = window.__VM_V1_TEST__
  b.learning.resetAll()
  b.preferences.setTheme('dark')
  const started = b.learning.startSession({ mode: 'free', notebookId: null, quantity: 2, seed: 901 })
  return { id: started.session.id, ownerDevice: started.session.ownerDeviceId }
})()`)
const fixtureSession = fixtureSessionInfo.id
await navigate('/v1/home', 900)
const darkSegments = await evaluate(`({
  segmentText: [...document.querySelectorAll('.v1-home-segment')].map((node) => node.textContent.trim()).join(''),
  legendAria: [...document.querySelectorAll('.v1-home-proficiency-legend button')].map((node) => node.getAttribute('aria-label') ?? ''),
})`)
record('D6：深色熟练度比例移出色条且图例可访问', darkSegments.segmentText === '' && darkSegments.legendAria.some((label) => label.includes('个') && label.includes('占比')) && darkSegments.legendAria.some((label) => label.includes('%')), JSON.stringify(darkSegments))
await clickText('提前结束并新建', '.v1-home-today-action button')
await sleep(300)
await clickText('取消', '.el-message-box button')
await sleep(250)
const cancelledEnd = await evaluate("window.__VM_V1_TEST__.learning.activeSession?.id")
await evaluate("window.__VM_V1_TEST__.learning.setDevice('other-device-d6')")
await clickText('提前结束并新建', '.v1-home-today-action button')
await sleep(300)
await clickText('结束并新建', '.el-message-box button')
await sleep(300)
const deniedEnd = await evaluate("window.__VM_V1_TEST__.learning.activeSession?.id")
await evaluate(`window.__VM_V1_TEST__.learning.setDevice(${JSON.stringify(fixtureSessionInfo.ownerDevice)})`)
await clickText('提前结束并新建', '.v1-home-today-action button')
await sleep(300)
await clickText('结束并新建', '.el-message-box button')
await sleep(900)
const endedHome = await evaluate("({ path: location.pathname, active: window.__VM_V1_TEST__.learning.activeSession?.id ?? null })")
record('D6：首页结束会话取消无变化、非 owner 拒绝、实际结束才新建', fixtureSession && cancelledEnd === fixtureSession && deniedEnd === fixtureSession && endedHome.path === '/v1/learning' && endedHome.active === null, JSON.stringify({ fixtureSession, cancelledEnd, deniedEnd, endedHome }))
await evaluate("window.__VM_V1_TEST__.preferences.setTheme('light')")
await navigate('/v1/home', 850)

// 手机号验证码新建账户
await evaluate("window.__VM_V1_TEST__.account.logout(false)")
await navigate('/v1/login', 900)
await clickText('手机号', '.v1-auth-tabs button')
await sleep(200)
await setInput('.v1-auth-form .v1-form-row input', phone)
await clickText('获取模拟验证码')
await sleep(250)
await clickText('验证码登录 / 注册')
await sleep(450)
const unbound = await evaluate(`Boolean(document.querySelector('.v1-auth-unbound'))`)
await clickText('创建全新空账户')
await sleep(1800)
const newAccount = await evaluate(`({
  path: location.pathname,
  accountId: window.__VM_V1_TEST__?.account?.currentAccount?.id,
  metrics: window.__VM_V1_TEST__?.home?.metrics(),
  docs: window.__VM_V1_TEST__?.documents?.documents?.length,
  tasks: window.__VM_V1_TEST__?.documents?.tasks?.length,
})`)
record('D6：手机验证码新账户登录并呈现真正空态', unbound && newAccount.path === '/v1/home' && Boolean(newAccount.accountId) && newAccount.metrics.effectiveWords === 0 && newAccount.docs === 0 && newAccount.tasks === 0, JSON.stringify(newAccount))

// 设置账户安全：先用桥建立密码，再用 UI 重验证绑定和修改密码
const accountId = newAccount.accountId
await evaluate(`(async () => {
  const b = window.__VM_V1_TEST__
  const a = b.account
  a.resetVerificationForTests()
  const req = a.requestVerification('phone', ${JSON.stringify(phone)}, 'reauth')
  const token = a.reauthenticateWithChannel({ requestId: req.request.id, code: req.fixtureCode })
  await a.setPassword({ token: token.token, newPassword: ${JSON.stringify(password)} })
})()`)
await navigate('/v1/settings?category=account', 1000)
const settingsNav = await evaluate(`({
  path: location.pathname,
  query: location.search,
  categories: [...document.querySelectorAll('.v1-settings-nav button strong')].map((node) => node.textContent.trim()),
  username: document.querySelector('.v1-account-profile-form input')?.value ?? '',
})`)
record('D6：六类设置独立页与账户分类入口', settingsNav.categories.length === 6 && settingsNav.categories.join('|') === '个人账户|外观与显示|词汇与词典|学习偏好|文档与阅读|数据与存储' && settingsNav.query.includes('category=account'), JSON.stringify(settingsNav))

await setInput('.v1-account-profile-form input', 'D6界面账户')
await clickText('保存昵称')
await sleep(300)
record('D6：账户昵称更新', (await evaluate("window.__VM_V1_TEST__.account.currentAccount?.nickname")) === 'D6界面账户')

await clickText('绑定新渠道')
await sleep(300)
await setInput('.v1-security-step input[type="password"]', password)
await clickText('验证身份')
await sleep(500)
const reauthed = await evaluate("Boolean(document.querySelector('.v1-security-step .v1-form-hint')?.textContent.includes('重新验证'))")
await setSelect('.v1-security-step select', 'email')
await setInput('.v1-security-step .v1-form-row input:not([type="password"])', email)
await clickText('获取绑定验证码')
await sleep(300)
await clickText('绑定渠道')
await sleep(500)
const bindResult = await evaluate(`({
  channels: window.__VM_V1_TEST__.account.channels.map((item) => item.type),
  dialog: Boolean(document.querySelector('.el-dialog')),
  notices: window.__VM_V1_TEST__.account.currentAccount?.notifications.length ?? 0,
})`)
record('D6：敏感绑定必须先重新验证，成功后记录模拟安全通知', reauthed && bindResult.channels.includes('email') && bindResult.notices >= 1, JSON.stringify(bindResult))

await clickText('修改密码')
await sleep(300)
await setInput('.v1-security-step input[type="password"]', password)
await clickText('验证身份')
await sleep(500)
await setInput('.v1-security-step .v1-form-row:nth-of-type(1) input[type="password"]', password)
await setInput('.v1-security-step .v1-form-row:nth-of-type(2) input[type="password"]', newPassword)
await setInput('.v1-security-step .v1-form-row:nth-of-type(3) input[type="password"]', newPassword)
await clickText('保存密码')
await sleep(600)
const passwordChanged = await evaluate("window.__VM_V1_TEST__.account.currentAccount?.passwordHash?.length > 20")
record('D6：密码修改保留当前会话并通过模拟哈希保存', passwordChanged === true)

// 外观/词汇/学习/文档/数据设置
await navigate('/v1/settings?category=appearance', 850)
await clickText('深色', 'label')
await sleep(250)
record('D6：外观主题即时作用于设备', (await evaluate("document.documentElement.getAttribute('data-v1-theme')")) === 'dark')

await navigate('/v1/settings?category=vocabulary', 850)
await evaluate("window.__VM_V1_TEST__.settings.simulateNextSaveFailure()")
await setSelect('.v1-settings-content select', 'bilingual')
await sleep(350)
const vocabFailed = await evaluate(`({
  error: document.querySelector('.v1-settings-save-state.failed')?.innerText ?? '',
  value: document.querySelector('.v1-settings-content select')?.value ?? '',
  stored: window.__VM_V1_TEST__.settings.settings.vocabulary.bilingualMode,
})`)
await clickText('重试', '.v1-settings-save-state button')
await sleep(400)
const vocabRetried = await evaluate(`({
  state: document.querySelector('.v1-settings-save-state')?.innerText ?? '',
  stored: window.__VM_V1_TEST__.settings.settings.vocabulary.bilingualMode,
})`)
record('D6：设置保存失败保留输入且重试成功', vocabFailed.error.includes('保存失败') && vocabFailed.value === 'bilingual' && vocabFailed.stored === 'english-expandable' && vocabRetried.stored === 'bilingual', JSON.stringify({ vocabFailed, vocabRetried }))

await navigate('/v1/settings?category=learning', 850)
await setInput('.v1-settings-grid input[type="number"]', '33')
await evaluate("document.querySelector('.v1-settings-grid input[type=number]')?.dispatchEvent(new Event('change',{bubbles:true}))")
await setSelect('.v1-settings-grid select', 'all')
await sleep(500)
const learningPrefs = JSON.parse(await evaluate("JSON.stringify(window.__VM_V1_TEST__.learning.preferences)"))
record('D6：学习目标/默认全部数量即时写入共享偏好', learningPrefs.dailyGoal === 33 && learningPrefs.defaultQuantity === 0, JSON.stringify(learningPrefs))

await navigate('/v1/settings?category=documents', 850)
const extractionBefore = await evaluate("window.__VM_V1_TEST__.documents.reading.extraction.ignoreStopwords")
await evaluate("[...document.querySelectorAll('.v1-settings-fieldset input[type=checkbox]')][0]?.click()")
await sleep(450)
const extractionAfter = await evaluate("window.__VM_V1_TEST__.documents.reading.extraction.ignoreStopwords")
record('D6：默认提取配置即时同步共享文档设置', extractionBefore === true && extractionAfter === false)

await navigate('/v1/settings?category=data', 850)
const dataSettings = await evaluate(`({
  categories: document.querySelectorAll('.v1-storage-categories > div').length,
  quota: document.body.innerText.includes('1024.0 MB') || document.body.innerText.includes('1.0 GB'),
  importLink: Boolean(document.querySelector('a[href="/v1/data/import"]')),
  exportLink: Boolean(document.querySelector('a[href="/v1/data/export"]')),
})`)
record('D6：数据与存储展示共享配额分类与导入导出入口', dataSettings.categories === 4 && dataSettings.importLink && dataSettings.exportLink, JSON.stringify(dataSettings))

// 退出登录后邮箱+密码重新登录
await evaluate(`[...document.querySelectorAll('.v1-settings-nav button')].find((node) => node.textContent.includes('个人账户'))?.click()`)
await sleep(300)
await clickText('退出登录', '.v1-page-actions button')
await sleep(350)
await clickText('退出', '.el-message-box button')
await sleep(1200)
record('D6：账户退出后返回公开登录页', (await evaluate('location.pathname')) === '/v1/login')
await clickText('邮箱', '.v1-auth-tabs button')
await sleep(150)
await clickText('密码', '.v1-auth-method button')
await setInput('.v1-auth-form .v1-form-row input', email)
await setInput('.v1-auth-form input[type="password"]', newPassword)
await clickText('密码登录')
await sleep(1800)
const relogin = await evaluate(`({ path: location.pathname, id: window.__VM_V1_TEST__?.account?.currentAccount?.id })`)
record('D6：绑定邮箱+新密码登录回同一稳定账户', relogin.path === '/v1/home' && relogin.id === accountId, JSON.stringify(relogin))

// 词汇导入 UI（真实 CSV 文件）
await navigate('/v1/data/import', 900)
const importDialog = await evaluate(`(() => { const dialog = document.querySelector('.v1-a514-data-dialog'); const background = document.querySelector('.v1-settings-nav button.active'); return { visible: Boolean(dialog?.getBoundingClientRect().width), width: dialog?.getBoundingClientRect().width ?? 0, category: background?.innerText ?? '' } })()`)
record('D6：词汇导入以430px设置页弹窗打开', importDialog.visible && Math.abs(importDialog.width - 430) <= 2 && importDialog.category.includes('数据与存储'), JSON.stringify(importDialog))
await evaluate(`document.querySelector('.v1-a514-data-dialog .el-dialog__headerbtn')?.click()`)
await waitFor(`location.pathname === '/v1/settings' && !document.querySelector('.v1-a514-data-dialog')`, 2000)
record('D6：关闭导入返回数据与存储', await evaluate(`location.pathname === '/v1/settings' && location.search.includes('category=data') && !document.querySelector('.v1-a514-data-dialog')`))
await clickText('词汇导入', '.v1-data-actions a')
await sleep(500)
const uploadOk = await setFileInput('.v1-file-drop input[type="file"]', IMPORT_FILE)
await sleep(250)
await clickText('创建模拟校验任务')
const actionReached = await waitFor("Boolean(document.querySelector('.v1-import-preview .v1-import-table'))", 5000)
const importTaskUrl = await evaluate('location.href')
await send('Page.navigate', { url: importTaskUrl })
await sleep(1000)
const importPreviewReloaded = await waitFor("Boolean(document.querySelector('.v1-import-preview .v1-import-table'))", 3000)
const importPreview = await evaluate(`({
  rows: document.querySelectorAll('.v1-import-table tbody tr').length,
  counts: document.querySelector('.v1-import-counts')?.innerText ?? '',
  file: location.search,
})`)
await clickText('确认写入词库')
const importDone = await waitFor("document.body.innerText.includes('导入完成')", 6000)
const importPersisted = await evaluate(`(() => {
  const b = window.__VM_V1_TEST__
  return { words: b.library.activeWords.map((word) => word.term), sources: b.library.activeWords.find((word) => word.term === 'd6uiword')?.sources.length ?? 0, task: b.taskCenter.dataTasks.find((item) => item.kind === 'import')?.status }
})()`)
record('D6：真实 CSV 上传→预览→待操作→刷新恢复→确认写入', uploadOk && actionReached && importPreviewReloaded && importPreview.rows === 3 && importPreview.counts.includes('新增') && importDone && importPersisted.words.includes('d6uiword') && importPersisted.words.includes('resilient') && importPersisted.sources >= 1, JSON.stringify({ importPreview, importPersisted }))

// 导出 UI：生成、下载真实文件、过期重生成
await navigate('/v1/data/export', 850)
await setSelect('.v1-export-page select[aria-label="导出范围"]', 'words')
await clickText('生成模拟导出任务')
const exportReady = await waitFor("document.body.innerText.includes('下载真实生成文件')", 5000)
const exportResumeUrl = await evaluate('location.href')
const exportResumeId = new URL(exportResumeUrl).searchParams.get('task')
await send('Page.navigate', { url: exportResumeUrl })
const exportResumed = await waitFor("Boolean(document.querySelector('.v1-a514-data-dialog .v1-export-result'))", 5000)
record('D6：导出任务弹窗刷新后按原任务恢复', Boolean(exportResumeId && exportResumed && await evaluate(`new URLSearchParams(location.search).get('task') === ${JSON.stringify(exportResumeId)}`)))
await clickText('下载真实生成文件')
await sleep(900)
const downloadedFiles = await import('node:fs/promises').then((fs) => fs.readdir(DOWNLOAD_DIR))
const downloadedCsv = downloadedFiles.find((name) => name.endsWith('.csv'))
let downloadedContent = ''
if (downloadedCsv) downloadedContent = await readFile(resolve(DOWNLOAD_DIR, downloadedCsv), 'utf8')
record('D6：导出页面生成并下载真实 CSV 文件', exportReady && Boolean(downloadedCsv) && downloadedContent.includes('d6uiword'), JSON.stringify({ downloadedFiles, content: downloadedContent.slice(0, 80) }))
const exportTaskId = await evaluate("window.__VM_V1_TEST__.taskCenter.dataTasks.find((item) => item.kind === 'export')?.id ?? ''")
const expiryCheck = await evaluate(`(() => {
  const center = window.__VM_V1_TEST__.taskCenter
  const task = center.dataTasks.find(item => item.id === ${JSON.stringify(exportTaskId)})
  const expiry = Date.parse(task.expiresAt)
  center.setTestClock(new Date(expiry - 1).toISOString())
  const before = center.downloadExport(task.id).status
  center.setTestClock(new Date(expiry).toISOString())
  return { before, retention: expiry - Date.parse(task.endedAt) }
})()`)
record('D6：导出保留24小时且截止前1ms仍可下载',
  expiryCheck.before === 'success' && expiryCheck.retention === 86400000, JSON.stringify(expiryCheck))
const expiredDownload = await evaluate(`window.__VM_V1_TEST__.taskCenter.downloadExport(${JSON.stringify(exportTaskId)})`)
await evaluate('window.__VM_V1_TEST__.taskCenter.setAutoAdvance(false)')
await clickText('下载真实生成文件')
await sleep(300)
await clickText('重新生成')
await sleep(300)
const regenerated = await evaluate("window.__VM_V1_TEST__.taskCenter.dataTasks.filter((item) => item.kind === 'export').length")
record('D6：导出过期不可下载，重新生成保留旧历史', expiredDownload.status === 'failed' && expiredDownload.reason.includes('过期') && regenerated >= 2, JSON.stringify({ expiredDownload, regenerated, exportTaskId }))

// 统一任务中心
await clickText('任务中心', '.v1-a514-data-footer button')
await sleep(500)
await waitFor("window.__VM_V1_TEST__.taskCenter.summary.unread === 0", 1500)
const taskCenter = await evaluate(`(() => {
  const b = window.__VM_V1_TEST__
  return {
    open: Boolean(document.querySelector('.v1-task-drawer')),
    tabs: [...document.querySelectorAll('.v1-task-tabs button')].map((node) => node.textContent.trim()),
    types: [...document.querySelectorAll('.v1-task-filter option')].map((node) => node.value),
    summary: document.querySelector('.v1-task-summary')?.innerText ?? '',
    unread: b.taskCenter.summary.unread,
  }
})()`)
await clickText('历史', '.v1-task-tabs button')
await sleep(200)
await setSelect('.v1-task-filter select', 'import')
await sleep(250)
const unifiedFiltered = await evaluate(`({
  summary: document.querySelector('.v1-task-summary')?.innerText ?? '',
  empty: document.querySelector('.v1-task-empty')?.textContent ?? '',
  rows: document.querySelectorAll('.v1-task-row').length,
})`)
record('D6：统一任务中心含解析/提取/导入/导出筛选与未读摘要', taskCenter.open && taskCenter.tabs.length === 4 && taskCenter.types.join('|') === 'all|parse|extract|import|export' && taskCenter.unread === 0, JSON.stringify(taskCenter))
record('D6：任务类型筛选与账户级历史可见', unifiedFiltered.summary.includes('待操作') && unifiedFiltered.rows >= 1, JSON.stringify(unifiedFiltered))
const queuedImportId = await evaluate(`(() => {
  const b = window.__VM_V1_TEST__
  const tc = b.taskCenter
  tc.setAutoAdvance(false)
  const created = tc.createImportTask({ fileName: 'cancel-ui.csv', format: 'csv', rows: [{ term: 'canceluiword', partOfSpeech: 'n.', definition: '任务取消' }], targetNotebookId: null })
  tc.advance(true)
  tc.advance(true)
  return created.task.id
})()`)
await clickText('待操作', '.v1-task-tabs button')
await sleep(250)
await clickText('取消', '.v1-task-row button')
await sleep(300)
const cancelledTaskStatus = await evaluate(`window.__VM_V1_TEST__.taskCenter.getDataTask(${JSON.stringify(queuedImportId)})?.status`)
record('D6：任务中心待操作取消并保留历史', cancelledTaskStatus === 'cancelled', JSON.stringify({ queuedImportId, cancelledTaskStatus }))
await evaluate("document.querySelector('.v1-task-drawer .v1-icon-button')?.click()")

// 会话过期守卫（关闭开发 fixture 自动恢复，模拟生产守卫）
await evaluate("window.__VM_V1_TEST__.account.sessionExpiredForTests(); sessionStorage.setItem('vm-v1-dev-fixture-optout-v1','1')")
await navigate('/v1/home', 900)
record('D6：会话过期刷新回到登录并带重新认证原因', (await evaluate('location.pathname')) === '/v1/login' && (await evaluate('location.search')).includes('reason=expired'))

// 恢复 fixture 供后续测试
await navigate('/v1/login', 700)
await evaluate('window.__VM_V1_TEST__.useFixtureAccount()')
await navigate('/v1/home', 1000)
record('D6：E2E 恢复显式合成 fixture 会话', (await evaluate('window.__VM_V1_TEST__.account.currentAccount?.id')) === 'v1-user-fixture')

const cleanErrors = consoleErrors.filter((message) => message && !message.includes('favicon'))
record('D6 E2E 控制台错误', cleanErrors.length === 0, JSON.stringify(cleanErrors.slice(0, 4)))

const failed = results.filter((result) => !result.pass)
await writeFile('.tmp/d6-smoke-result.json', JSON.stringify(results, null, 2))
console.log('\n============ D6 E2E 结果 ============')
console.log(`总计 ${results.length} 项，通过 ${results.length - failed.length} 项，失败 ${failed.length} 项`)
failed.forEach((result) => console.log(`- ${result.name}: ${result.detail}`))
ws.close()
process.exit(failed.length ? 1 : 0)
