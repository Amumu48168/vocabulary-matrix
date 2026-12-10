/**
 * D6 实际截图：公开介绍、三登录渠道、空账户、六类设置、安全绑定/注销、导入预览/结果、导出下载/过期、统一任务中心、深色/窄屏。
 */
import { mkdir, writeFile } from 'node:fs/promises'

const BASE_URL = process.env.BASE_URL ?? 'http://127.0.0.1:5173'
const CDP_URL = process.env.CDP_URL ?? 'http://127.0.0.1:9222'
const OUT_DIR = 'docs/v1/screenshots/d6'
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
    return true
  })()`)
}

await send('Page.enable')
await send('Runtime.enable')
await viewport(1440, 900)
await navigate('/v1/home', 1200)

const suffix = Date.now().toString(36)
const phone = `134${String(Date.now() % 100000000).padStart(8, '0')}`
const email = `shot-${suffix}@example.test`
const password = 'ShotPass123!'

await evaluate('window.__VM_V1_TEST__.useFixtureAccount()')
await navigate('/v1/home', 1000)
await evaluate("window.__VM_V1_TEST__.account.logout(false)")
await navigate('/v1/welcome', 1000)
await shot('d6-welcome.png')

await navigate('/v1/login', 900)
await shot('d6-login-phone.png')
await clickText('邮箱', '.v1-auth-tabs button')
await sleep(200)
await shot('d6-login-email.png')
await clickText('微信', '.v1-auth-tabs button')
await sleep(200)
await shot('d6-login-wechat.png')

// 新账户（空态）+ 密码/邮箱绑定，供设置和安全截图
await evaluate(`(async () => {
  const b = window.__VM_V1_TEST__
  const a = b.account
  a.resetVerificationForTests()
  const req = a.requestVerification('phone', ${JSON.stringify(phone)}, 'login')
  a.loginWithCode({ requestId: req.request.id, code: req.fixtureCode, remember: false })
  const reg = a.registerWithVerifiedChannel({ requestId: req.request.id, code: req.fixtureCode, nickname: '数据工作室', remember: false })
  a.resetVerificationForTests()
  const reauthReq = a.requestVerification('phone', ${JSON.stringify(phone)}, 'reauth')
  const token = a.reauthenticateWithChannel({ requestId: reauthReq.request.id, code: reauthReq.fixtureCode })
  await a.setPassword({ token: token.token, newPassword: ${JSON.stringify(password)} })
  const token2 = await a.reauthenticateWithPassword(${JSON.stringify(password)})
  const bindReq = a.requestVerification('email', ${JSON.stringify(email)}, 'bind')
  a.bindChannel({ token: token2.token, requestId: bindReq.request.id, code: bindReq.fixtureCode })
  window.__D6_SHOT_ACCOUNT__ = reg.accountId
  return reg
})()`)
await evaluate("window.__VM_V1_TEST__.preferences.setTheme('light'); window.__VM_V1_TEST__.preferences.setDensity('compact')")
await navigate('/v1/home', 1200)
await sleep(300)
await shot('d6-account-empty.png')

await navigate('/v1/settings?category=account', 1000)
await shot('d6-settings-account.png')

// 绑定渠道安全弹窗
await clickText('绑定新渠道')
await sleep(300)
await setInput('.v1-security-step input[type="password"]', password)
await clickText('验证身份')
await sleep(500)
await evaluate("document.querySelector('.v1-security-step select') && (document.querySelector('.v1-security-step select').value = 'email')")
await setInput('.v1-security-step .v1-form-row input:not([type="password"])', `bind-${suffix}@example.test`)
await sleep(250)
await shot('d6-settings-security-bind.png')
await clickText('关闭', '.el-dialog button')
await sleep(200)

// 注销二次确认
await clickText('注销账户')
await sleep(300)
await setInput('.v1-security-step input[type="password"]', password)
await clickText('验证身份')
await sleep(500)
await sleep(200)
await shot('d6-settings-delete.png')
await clickText('关闭', '.el-dialog button')
await sleep(200)

for (const [category, name] of [
  ['appearance', 'd6-settings-appearance.png'],
  ['vocabulary', 'd6-settings-vocabulary.png'],
  ['learning', 'd6-settings-learning.png'],
  ['documents', 'd6-settings-documents.png'],
  ['data', 'd6-settings-data.png'],
]) {
  await navigate(`/v1/settings?category=${category}`, 850)
  await shot(name)
}

// 导入预览/结果
const importTaskId = await evaluate(`(() => {
  const b = window.__VM_V1_TEST__
  const tc = b.taskCenter
  tc.resetDataTasks()
  tc.setAutoAdvance(false)
  tc.setTestClock('2026-12-10T02:00:00.000Z')
  const created = tc.createImportTask({
    fileName: '工作室词汇.csv',
    format: 'csv',
    rows: [
      { term: 'resilient', partOfSpeech: 'adj.', definition: '有韧性的；能快速恢复的' },
      { term: 'mitigate', partOfSpeech: 'v.', definition: '' },
      { term: 'unknown-d6', partOfSpeech: 'n.', definition: '' },
      { term: 'resilient', partOfSpeech: 'adj.', definition: '有韧性的；能快速恢复的' },
    ],
    targetNotebookId: null,
  })
  tc.advance(true)
  tc.advance(true)
  return created.task.id
})()`)
await navigate(`/v1/data/import?task=${importTaskId}`, 900)
await shot('d6-import-preview.png')
await evaluate(`(() => {
  const b = window.__VM_V1_TEST__
  const tc = b.taskCenter
  tc.confirmImportTask(${JSON.stringify(importTaskId)})
  for (let index = 0; index < 5; index += 1) tc.advance(true)
})()`)
await sleep(350)
await shot('d6-import-result.png')

// 导出下载 / 过期
const exportTaskId = await evaluate(`(() => {
  const b = window.__VM_V1_TEST__
  const tc = b.taskCenter
  const created = tc.createExportTask({ ranges: ['words'], format: 'csv' })
  tc.advance(true)
  tc.advance(true)
  return created.task.id
})()`)
await navigate(`/v1/data/export?task=${exportTaskId}`, 900)
await shot('d6-export-download.png')
await evaluate("window.__VM_V1_TEST__.taskCenter.setTestClock('2026-12-13T02:00:00.000Z')")
await clickText('下载真实生成文件')
await sleep(350)
await shot('d6-export-expired.png')

// 待操作导入 + 统一任务中心
await evaluate(`(() => {
  const b = window.__VM_V1_TEST__
  const tc = b.taskCenter
  tc.setAutoAdvance(false)
  const created = tc.createImportTask({ fileName: '待确认词汇.csv', format: 'csv', rows: [{ term: 'review-d6', partOfSpeech: 'n.', definition: '待确认' }], targetNotebookId: null })
  tc.advance(true)
  tc.advance(true)
  return created.task.id
})()`)
await navigate('/v1/data/import', 800)
await clickText('任务中心', '.v1-page-actions button')
await sleep(500)
await clickText('待操作', '.v1-task-tabs button')
await sleep(250)
await shot('d6-task-center.png')
await evaluate("document.querySelector('.v1-task-drawer .v1-icon-button')?.click()")

// 深色首页
await evaluate("window.__VM_V1_TEST__.preferences.setTheme('dark')")
await navigate('/v1/home', 1000)
await shot('d6-home-dark.png')
await evaluate("window.__VM_V1_TEST__.preferences.setTheme('light')")

// 窄屏设置
await viewport(390, 844)
await navigate('/v1/settings?category=account', 850)
await shot('d6-settings-mobile.png')
await viewport(1440, 900)

// 恢复 fixture，避免影响后续回归
await evaluate('window.__VM_V1_TEST__.useFixtureAccount()')
await navigate('/v1/home', 900)
console.log('D6 screenshots complete')
ws.close()
