/**
 * D6 规则测试：账户隔离/安全、六类设置联动、导入导出真实结果、统一任务中心、D5 遗留。
 * 仅使用合成账户和合成文件；不连接真实后端。
 */
import { writeFile } from 'node:fs/promises'

const BASE_URL = process.env.BASE_URL ?? 'http://127.0.0.1:5173'
const CDP_URL = process.env.CDP_URL ?? 'http://127.0.0.1:9222'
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
async function navigate(path, wait = 1100) {
  await send('Page.navigate', { url: `${BASE_URL}${path}` })
  await sleep(wait)
}
async function reloadHome() {
  await navigate('/v1/home', 1200)
}

await send('Page.enable')
await send('Runtime.enable')
await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
await navigate('/v1/home', 1300)

const suffix = Date.now().toString(36)
const phoneA = `139${String(Date.now() % 100000000).padStart(8, '0')}`
const emailA = `d6-${suffix}@example.test`
const wechatA = `wx_d6_${suffix}`
const phoneB = `137${String((Date.now() + 17) % 100000000).padStart(8, '0')}`
const phoneD = `136${String((Date.now() + 29) % 100000000).padStart(8, '0')}`
const passwordA = 'SimPass123!'
const passwordNew = 'SimPass456!'

// 1. 显式合成测试账户夹具 + D5 遗留
await evaluate("window.__VM_V1_TEST__.useFixtureAccount()")
await reloadHome()
await evaluate(`(() => {
  const b = window.__VM_V1_TEST__
  sessionStorage.removeItem('vm-v1-documents-view-v1')
  b.library.resetSeed()
  b.learning.resetAll()
  b.documents.resetSeed()
  b.documents.setAutoAdvance(false)
  b.learning.setTestClock(${JSON.stringify(new Date().toISOString())})
  b.documents.setTestClock('2026-12-10T02:00:00.000Z')
  b.taskCenter.resetDataTasks()
  b.taskCenter.setAutoAdvance(false)
  b.taskCenter.setTestClock('2026-12-10T02:00:00.000Z')
})()`)
const fixture = await evaluate(`(() => {
  const b = window.__VM_V1_TEST__
  return { account: b.account.currentAccount?.id, words: b.library.activeWords.length, docs: b.documents.documents.length, active: localStorage.getItem('vm-v1-active-account-v1') }
})()`)
record('D6：显式合成测试账户与账户命名空间', fixture.account === 'v1-user-fixture' && fixture.words > 0 && fixture.docs > 0 && fixture.active === 'v1-user-fixture', JSON.stringify(fixture))

const pdfIdentity = await evaluate(`(() => {
  const b = window.__VM_V1_TEST__
  const plan = b.documents.planImport([{ name: 'no-identity-d6.pdf', kind: 'pdf', sizeBytes: 1000 }], null)
  const seed = b.documents.activeDocuments.find((doc) => doc.kind === 'pdf')
  return { status: plan[0].status, reason: plan[0].reason, identity: seed?.contentIdentity }
})()`)
record('D6：PDF 新导入缺身份拒绝，历史种子显式身份', pdfIdentity.status === 'invalid' && String(pdfIdentity.identity).startsWith('seed-document:'), JSON.stringify(pdfIdentity))

const reviewHistory = await evaluate(`(() => {
  const b = window.__VM_V1_TEST__
  b.learning.resetAll()
  const started = b.learning.startSession({ mode: 'free', notebookId: null, quantity: 3, seed: 501 })
  const session = started.session
  const wordIds = session.queue.map((item) => item.wordId)
  b.library.softDeleteWord(wordIds[0])
  b.learning.refreshSession(session.id)
  b.library.restoreWord(wordIds[0])
  b.learning.reveal(session.id)
  b.learning.submitFeedback({ sessionId: session.id, submissionId: 'd6-review-2', result: 'know' })
  b.learning.reveal(session.id)
  b.learning.submitFeedback({ sessionId: session.id, submissionId: 'd6-review-3', result: 'unknown' })
  b.learning.skipCurrent(session.id)
  return { status: session.status, reason: session.endReason, auto: session.autoSkippedWordIds.length, still: session.stillSkippedWordIds.length, results: Object.keys(session.results).length }
})()`)
record('D6：曾失效恢复再跳过不误判 P-02 尾部全失效', reviewHistory.status === 'completed' && reviewHistory.reason === 'completed-with-invalid' && reviewHistory.results === 2, JSON.stringify(reviewHistory))

const ownerEnd = await evaluate(`(() => {
  const b = window.__VM_V1_TEST__
  b.learning.resetAll()
  const started = b.learning.startSession({ mode: 'free', notebookId: null, quantity: 2, seed: 502 })
  const originalDevice = b.learning.currentDeviceId
  b.learning.setDevice('other-device-d6')
  const denied = b.learning.endSession(started.session.id, 'ended-by-user')
  b.learning.setDevice(originalDevice)
  const allowed = b.learning.endSession(started.session.id, 'ended-by-user')
  return { denied, allowed, active: b.learning.activeSession?.id ?? null }
})()`)
record('D6：非 owner 不能结束会话，owner 结束实际返回 true', ownerEnd.denied === false && ownerEnd.allowed === true && ownerEnd.active === null, JSON.stringify(ownerEnd))

const goalDate = await evaluate(`(async () => {
  const b = window.__VM_V1_TEST__
  b.learning.resetAll()
  b.learning.setTestClock(null)
  const word = b.library.activeWords.find((item) => b.library.activeDefinitions(item).length > 0)
  const notebook = b.library.createNotebook({ name: 'D6 目标', description: '', color: '#DBEAFE', icon: 'Collection' })
  b.library.addWordToNotebook(word.id, notebook.id)
  const started = b.learning.startSession({ mode: 'free', notebookId: notebook.id, quantity: 1, seed: 503 })
  b.learning.reveal(started.session.id)
  b.learning.submitFeedback({ sessionId: started.session.id, submissionId: 'd6-goal-date', result: 'know' })
  b.learning.setTestClock(null)
  const before = { ...b.learning.goalProgress }
  const realNow = Date.now
  window.__D6_REAL_NOW__ = realNow
  Date.now = () => realNow() + 25 * 60 * 60 * 1000
  document.dispatchEvent(new Event('visibilitychange'))
  await new Promise((resolve) => setTimeout(resolve, 80))
  const after = { ...b.learning.goalProgress }
  Date.now = realNow
  document.dispatchEvent(new Event('visibilitychange'))
  await new Promise((resolve) => setTimeout(resolve, 80))
  const restored = { ...b.learning.goalProgress }
  return { before, after, restored, override: b.learning.stored.clockOverrideMs, events: b.learning.stored.events.length }
})()`)
record('D6：正常 Date 路径跨午夜刷新目标且历史日不重算', goalDate.before.day !== goalDate.after.day && goalDate.before.day === goalDate.restored.day && goalDate.before.actual === 1 && goalDate.after.actual === 0 && goalDate.restored.actual === 1 && goalDate.override === null && goalDate.events === 1, JSON.stringify(goalDate))

// 2. 账户创建、三渠道同一 ID、密码与安全
const accountA = await evaluate(`(async () => {
  const b = window.__VM_V1_TEST__
  const a = b.account
  a.logout(false)
  a.resetVerificationForTests()
  const request = a.requestVerification('phone', ${JSON.stringify(phoneA)}, 'login')
  if (request.status !== 'success') return { error: request.reason }
  const unbound = a.loginWithCode({ requestId: request.request.id, code: request.fixtureCode, remember: false })
  const registered = a.registerWithVerifiedChannel({ requestId: request.request.id, code: request.fixtureCode, nickname: 'D6账户A', remember: false })
  return { unbound: unbound.status, registered, id: registered.accountId }
})()`)
record('D6：未绑定渠道验证后创建全新账户', accountA.unbound === 'unbound' && accountA.registered?.status === 'success' && Boolean(accountA.id), JSON.stringify(accountA))
await reloadHome()
const emptyA = await evaluate(`(() => {
  const b = window.__VM_V1_TEST__
  return { account: b.account.currentAccount?.id, words: b.library.activeWords.length, notebooks: b.library.activeNotebooks.length, docs: b.documents.documents.length, tasks: b.documents.tasks.length, dataTasks: b.taskCenter.dataTasks.length, seeded: localStorage.getItem('vm-v1-account-seeded-v1:${accountA.id}') }
})()`)
record('D6：全新账户真正空态（词/单词本/文档/任务/历史）', emptyA.account === accountA.id && emptyA.words === 0 && emptyA.notebooks === 0 && emptyA.docs === 0 && emptyA.tasks === 0 && emptyA.dataTasks === 0 && emptyA.seeded === '0', JSON.stringify(emptyA))

const securityA = await evaluate(`(async () => {
  const b = window.__VM_V1_TEST__
  const a = b.account
  a.resetVerificationForTests()
  const req = a.requestVerification('phone', ${JSON.stringify(phoneA)}, 'reauth')
  const reauth = a.reauthenticateWithChannel({ requestId: req.request.id, code: req.fixtureCode })
  const set = await a.setPassword({ token: reauth.token, newPassword: ${JSON.stringify(passwordA)} })
  const token = await a.reauthenticateWithPassword(${JSON.stringify(passwordA)})
  const bindEmailReq = a.requestVerification('email', ${JSON.stringify(emailA)}, 'bind')
  const bindEmail = a.bindChannel({ token: token.token, requestId: bindEmailReq.request.id, code: bindEmailReq.request.code ?? bindEmailReq.fixtureCode })
  const bindWechatReq = a.requestVerification('wechat', ${JSON.stringify(wechatA)}, 'bind')
  const bindWechat = a.bindChannel({ token: token.token, requestId: bindWechatReq.request.id, code: bindWechatReq.fixtureCode })
  const registry = localStorage.getItem('vm-v1-account-registry-v1') ?? ''
  return { set, email: bindEmail, wechat: bindWechat, channels: a.currentAccount?.channels.map((item) => item.type), id: a.currentAccount?.id, plaintext: registry.includes(${JSON.stringify(passwordA)}), hashLength: a.currentAccount?.passwordHash?.length ?? 0 }
})()`)
record('D6：统一账户密码哈希、三渠道绑定同一稳定 ID', securityA.set?.status === 'success' && securityA.email?.status === 'success' && securityA.wechat?.status === 'success' && securityA.channels?.length === 3 && securityA.id === accountA.id && !securityA.plaintext && securityA.hashLength > 20, JSON.stringify(securityA))

const occupiedBind = await evaluate(`(async () => {
  const b = window.__VM_V1_TEST__
  const a = b.account
  const token = await a.reauthenticateWithPassword(${JSON.stringify(passwordA)})
  const req = a.requestVerification('phone', '13800000000', 'bind')
  const result = a.bindChannel({ token: token.token, requestId: req.request.id, code: req.fixtureCode })
  return { result, id: a.currentAccount?.id }
})()`)
record('D6：已占用渠道不能绑定', occupiedBind.result.status === 'failed' && occupiedBind.result.reason.includes('占用'), JSON.stringify(occupiedBind))

const accountB = await evaluate(`(async () => {
  const b = window.__VM_V1_TEST__
  const a = b.account
  a.logout(false)
  a.resetVerificationForTests()
  const req = a.requestVerification('phone', ${JSON.stringify(phoneB)}, 'login')
  const unbound = a.loginWithCode({ requestId: req.request.id, code: req.fixtureCode, remember: false })
  const reg = a.registerWithVerifiedChannel({ requestId: req.request.id, code: req.fixtureCode, nickname: 'D6账户B', remember: false })
  const reauthReq = a.requestVerification('phone', ${JSON.stringify(phoneB)}, 'reauth')
  const reauth = a.reauthenticateWithChannel({ requestId: reauthReq.request.id, code: reauthReq.fixtureCode })
  const unbind = a.unbindChannel({ token: reauth.token, type: 'phone' })
  return { unbound: unbound.status, reg, unbind, channels: a.currentAccount?.channels.length }
})()`)
record('D6：最后一种有效登录方式禁止解绑', accountB.reg?.status === 'success' && accountB.unbind.status === 'failed' && accountB.channels === 1, JSON.stringify(accountB))

const sessionSecurity = await evaluate(`(async () => {
  const b = window.__VM_V1_TEST__
  const a = b.account
  a.logout(false)
  const login = await a.loginWithPassword({ type: 'email', identifier: ${JSON.stringify(emailA)}, password: ${JSON.stringify(passwordA)}, remember: true })
  const firstSession = a.currentSession?.id
  const second = await a.loginWithPassword({ type: 'phone', identifier: ${JSON.stringify(phoneA)}, password: ${JSON.stringify(passwordA)}, remember: false })
  const sessionsBefore = a.accountSessions().length
  const reauth = await a.reauthenticateWithPassword(${JSON.stringify(passwordA)})
  const changed = await a.changePassword({ token: reauth.token, oldPassword: ${JSON.stringify(passwordA)}, newPassword: ${JSON.stringify(passwordNew)} })
  const sessionsAfter = a.accountSessions().length
  const oldLogin = await a.loginWithPassword({ type: 'email', identifier: ${JSON.stringify(emailA)}, password: ${JSON.stringify(passwordA)}, remember: false })
  const newLogin = await a.loginWithPassword({ type: 'email', identifier: ${JSON.stringify(emailA)}, password: ${JSON.stringify(passwordNew)}, remember: false })
  return { login: login.status, second: second.status, sessionsBefore, changed, sessionsAfter, oldLogin, newLogin, id: a.currentAccount?.id, firstSession }
})()`)
record('D6：任何渠道+密码登录同账户；改密保留当前会话撤销其他', sessionSecurity.login === 'success' && sessionSecurity.second === 'success' && sessionSecurity.sessionsBefore >= 2 && sessionSecurity.changed.status === 'success' && sessionSecurity.sessionsAfter === 1 && sessionSecurity.oldLogin.status === 'failed' && sessionSecurity.newLogin.status === 'success', JSON.stringify(sessionSecurity))

const expiryTest = await evaluate(`(async () => {
  const b = window.__VM_V1_TEST__
  const a = b.account
  a.sessionExpiredForTests()
  const expired = a.ensureSessionAlive()
  await a.loginWithPassword({ type: 'phone', identifier: ${JSON.stringify(phoneA)}, password: ${JSON.stringify(passwordNew)}, remember: false })
  return { expired: expired.status, active: a.currentAccount?.id }
})()`)
record('D6：会话过期拒绝业务访问并可重新认证', expiryTest.expired === 'expired' && expiryTest.active === accountA.id, JSON.stringify(expiryTest))

const resetPasswordResult = await evaluate(`(async () => {
  const b = window.__VM_V1_TEST__
  const a = b.account
  a.resetVerificationForTests()
  const req = a.requestVerification('phone', ${JSON.stringify(phoneA)}, 'reset')
  const reset = await a.resetPassword({ requestId: req.request.id, code: req.fixtureCode, newPassword: ${JSON.stringify(passwordA)} })
  return { reset, current: a.currentAccount?.id ?? null, sessions: a.accountSessions().length }
})()`)
record('D6：找回密码撤销全部会话并要求重新登录', resetPasswordResult.reset.status === 'success' && resetPasswordResult.current === null && resetPasswordResult.sessions === 0, JSON.stringify(resetPasswordResult))

// 3. 账户 D 用于共享设置/导入导出/隔离
const accountD = await evaluate(`(async () => {
  const b = window.__VM_V1_TEST__
  const a = b.account
  a.logout(false)
  a.resetVerificationForTests()
  const req = a.requestVerification('phone', ${JSON.stringify(phoneD)}, 'login')
  a.loginWithCode({ requestId: req.request.id, code: req.fixtureCode, remember: false })
  const reg = a.registerWithVerifiedChannel({ requestId: req.request.id, code: req.fixtureCode, nickname: 'D6账户D', remember: false })
  const reauthReq = a.requestVerification('phone', ${JSON.stringify(phoneD)}, 'reauth')
  const reauth = a.reauthenticateWithChannel({ requestId: reauthReq.request.id, code: reauthReq.fixtureCode })
  const set = await a.setPassword({ token: reauth.token, newPassword: ${JSON.stringify(passwordA)} })
  return { reg, set, id: reg.accountId }
})()`)
record('D6：账户级测试账户 D 建立', accountD.reg?.status === 'success' && accountD.set.status === 'success', JSON.stringify(accountD))
await reloadHome()

const settingsD = await evaluate(`(async () => {
  const b = window.__VM_V1_TEST__
  const s = b.settings
  s.simulateNextSaveFailure()
  const failed = await s.setBilingualMode('bilingual')
  const afterFailed = s.settings.vocabulary.bilingualMode
  const retry = await s.retryLastSave()
  const afterRetry = s.settings.vocabulary.bilingualMode
  const learningBefore = { ...b.learning.preferences }
  b.learning.updatePreferences({ dailyGoal: 35, dailyGoalEnabled: false, defaultQuantity: 0, timezone: 'Asia/Tokyo' })
  const learningAfter = { ...b.learning.preferences }
  b.preferences.setTheme('dark')
  b.preferences.setDensity('comfortable')
  const beforeDoc = b.documents.activeDocuments[0]?.extractionConfigSnapshot

  return { failed, afterFailed, retry, afterRetry, learningBefore, learningAfter, goal: b.learning.goalProgress, theme: b.preferences.theme, density: b.preferences.density, beforeDoc }
})()`)
record('D6：设置保存失败保留输入、重试真实保存', settingsD.failed === false && settingsD.afterFailed === 'english-expandable' && settingsD.retry === true && settingsD.afterRetry === 'bilingual', JSON.stringify(settingsD))
record('D6：学习偏好共享更新且停用仍计数', settingsD.learningAfter.dailyGoal === 35 && settingsD.learningAfter.dailyGoalEnabled === false && settingsD.learningAfter.defaultQuantity === 0 && settingsD.learningAfter.timezone === 'Asia/Tokyo', JSON.stringify({ learningAfter: settingsD.learningAfter, goal: settingsD.goal }))
record('D6：外观偏好为设备级共享状态', settingsD.theme === 'dark' && settingsD.density === 'comfortable', JSON.stringify({ theme: settingsD.theme, density: settingsD.density }))

// Import / export / tasks on D
const importRules = await evaluate(`(async () => {
  const b = window.__VM_V1_TEST__
  const tc = b.taskCenter
  tc.resetDataTasks()
  tc.setAutoAdvance(false)
  tc.setTestClock('2026-12-10T02:00:00.000Z')
  const parser = await import('/src/v1/data/import-file.ts')
  const quoted = parser.parseImportFile('csv', 'term,partOfSpeech,definition\\n"alpha, beta","n.","line1\\nline2"')
  const rows = [
    { term: 'resilient', partOfSpeech: 'adj.', definition: '有韧性的；能迅速恢复的' },
    { term: 'mitigate', partOfSpeech: 'v.', definition: '' },
    { term: 'unknownwordd6', partOfSpeech: 'n.', definition: '' },
    { term: 'resilient', partOfSpeech: 'adj.', definition: '有韧性的；能迅速恢复的' },
    { term: 'trashconflictd6', partOfSpeech: 'n.', definition: '冲突词' },
  ]
  const trashWord = b.library.addWord({ term: 'trashconflictd6', partOfSpeech: 'n.', definitions: ['冲突词'] })
  b.library.softDeleteWord(trashWord.wordId)
  const created = tc.createImportTask({ fileName: 'd6-rules.csv', format: 'csv', rows, targetNotebookId: null })
  const concurrent = tc.createImportTask({ fileName: 'second.csv', format: 'csv', rows: [{ term: 'second', partOfSpeech: 'n.', definition: '第二' }], targetNotebookId: null })
  tc.advance(true); tc.advance(true)
  const preview = tc.getDataTask(created.task.id)
  const previewCounts = JSON.parse(JSON.stringify(preview.previewCounts))
  const statuses = preview.previewRows.map((row) => ({ term: row.term, status: row.status, reason: row.reason, id: row.id, definition: row.definition }))
  const missing = statuses.find((row) => row.status === 'lookup-missing')
  if (missing) tc.updateImportRow(created.task.id, missing.id, { definition: '人工补充未知词释义' })
  const confirm = tc.confirmImportTask(created.task.id)
  for (let index = 0; index < 6; index += 1) tc.advance(true)
  const completed = tc.getDataTask(created.task.id)
  const words = b.library.activeWords.map((word) => word.term)
  return { quoted, concurrent, previewCounts, statuses, confirm, completed: { status: completed.status, counts: JSON.parse(JSON.stringify(completed.resultCounts)), reason: completed.reason }, words }
})()`)
record('D6：CSV 引号/逗号/换行真实解析', importRules.quoted.ok && importRules.quoted.rows[0].term === 'alpha, beta' && importRules.quoted.rows[0].definition === 'line1\nline2', JSON.stringify(importRules.quoted))
record('D6：导入预览新增/重复/缺释义/回收站冲突与并发拒绝', importRules.previewCounts.new === 2 && importRules.previewCounts.duplicate === 1 && importRules.previewCounts.lookupMissing === 1 && importRules.previewCounts.trashConflict === 1 && importRules.concurrent.status === 'failed', JSON.stringify(importRules.previewCounts))
record('D6：确认导入写入真实词库/来源并统计逐项结果', importRules.confirm.status === 'started' && importRules.completed.status === 'completed' && importRules.completed.counts.added === 3 && importRules.completed.counts.duplicate === 1 && importRules.completed.counts.skipped >= 1 && importRules.words.includes('unknownwordd6'), JSON.stringify(importRules.completed))

const mergeProtection = await evaluate(`(async () => {
  const b = window.__VM_V1_TEST__
  const tc = b.taskCenter
  const created = b.library.addWord({ term: 'mergeprobed6', partOfSpeech: 'n.', definitions: ['人工释义'] })
  b.library.applyLearningScore(created.wordId, 70, false)
  const importTask = tc.createImportTask({ fileName: 'merge.csv', format: 'csv', rows: [{ term: 'mergeprobed6', partOfSpeech: 'n.', definition: '导入新增释义' }], targetNotebookId: null })
  tc.advance(true); tc.advance(true)
  tc.confirmImportTask(importTask.task.id)
  for (let index = 0; index < 3; index += 1) tc.advance(true)
  const word = b.library.getWord(created.wordId)
  return { status: tc.getDataTask(importTask.task.id).status, definitions: word.definitions.map((item) => item.text), score: word.score, mastered: word.mastered }
})()`)
record('D6：导入增量合并释义且保护熟练度/人工释义', mergeProtection.status === 'completed' && mergeProtection.definitions.length === 2 && mergeProtection.definitions[0] === '人工释义' && mergeProtection.score === 70 && mergeProtection.mastered === false, JSON.stringify(mergeProtection))

const multiPosImport = await evaluate(`(() => {
  const b=window.__VM_V1_TEST__, l=b.library, tc=b.taskCenter
  const w=l.findActiveByTerm('mergeprobed6')
  l.mergeWord(w.id,{definitions:['人工释义','人工释义'],definitionPartsOfSpeech:['adj.','adj.']})
  const manual=l.toRow(w).partOfSpeech
  const rows=[{term:w.term,partOfSpeech:'v.',definition:'人工释义'},{term:w.term,partOfSpeech:'v.',definition:'人工释义'}]
  const t=tc.createImportTask({fileName:'multi-pos.csv',format:'csv',rows,targetNotebookId:null})
  tc.advance(true);tc.advance(true)
  const preview=tc.getDataTask(t.task.id).previewRows.map(r=>r.status)
  const confirm=tc.confirmImportTask(t.task.id)
  for(let i=0;i<3;i++)tc.advance(true)
  const done=tc.getDataTask(t.task.id)
  const counts=JSON.parse(JSON.stringify(done.resultCounts))
  return {manual,pos:l.toRow(w).partOfSpeech,preview,counts,status:done.status,reason:done.reason,confirm:confirm.status,processedIndex:done.processedIndex,score:w.score,senses:w.definitions.map(d=>({text:d.text,pos:d.partOfSpeech})),source:w.sources.some(s=>s.title.includes('multi-pos.csv'))}
})()`)
record('R7.2：手动及导入同文本不同明确词性合并，重复跳过且保留来源/熟练度',multiPosImport.manual==='n. / adj.'&&multiPosImport.pos==='n. / adj. / v.'&&multiPosImport.preview.join(',')==='merge,duplicate'&&multiPosImport.confirm==='started'&&multiPosImport.status==='completed'&&multiPosImport.processedIndex===2&&multiPosImport.counts.merged===1&&multiPosImport.counts.duplicate===1&&multiPosImport.counts.added===0&&multiPosImport.counts.failed===0&&multiPosImport.counts.skipped===0&&multiPosImport.score===70&&multiPosImport.senses.length===4&&multiPosImport.source,JSON.stringify(multiPosImport))

const cancelImport = await evaluate(`(async () => {
  const b = window.__VM_V1_TEST__
  const tc = b.taskCenter
  tc.resetDataTasks()
  const rows = Array.from({ length: 12 }, (_, index) => ({ term: 'cancelwordd6' + index, partOfSpeech: 'n.', definition: '取消测试' + index }))
  const created = tc.createImportTask({ fileName: 'cancel.csv', format: 'csv', rows, targetNotebookId: null })
  tc.advance(true); tc.advance(true)
  tc.confirmImportTask(created.task.id)
  tc.advance(true)
  const interim = tc.getDataTask(created.task.id)
  const interimAdded = interim.resultCounts?.added ?? 0
  tc.cancelDataTask(created.task.id)
  const cancelled = tc.getDataTask(created.task.id)
  const words = b.library.activeWords.filter((word) => word.term.startsWith('cancelwordd6')).length
  return { interimAdded, status: cancelled.status, counts: JSON.parse(JSON.stringify(cancelled.resultCounts)), words, reason: cancelled.reason }
})()`)
record('D6：取消导入停止后续写入并保留已成功项', cancelImport.status === 'cancelled' && cancelImport.interimAdded === 5 && cancelImport.words === 5 && cancelImport.counts.added === 5, JSON.stringify(cancelImport))

const exportRules = await evaluate(`(async () => {
  const b = window.__VM_V1_TEST__
  const tc = b.taskCenter
  b.library.addWord({ term: '=2+3', partOfSpeech: 'n.', definitions: ['CSV 注入测试'] })
  const exportTask = tc.createExportTask({ ranges: ['words'], format: 'csv' })
  tc.advance(true); tc.advance(true)
  const completed = tc.getDataTask(exportTask.task.id)
  const download = tc.downloadExport(exportTask.task.id)
  const jsonTask = tc.createExportTask({ ranges: ['words'], format: 'json' })
  tc.advance(true); tc.advance(true)
  const jsonDownload = tc.downloadExport(jsonTask.task.id)
  let jsonValid = false
  let jsonCount = 0
  let senseExportValid = false
  if (jsonDownload.status === 'success') {
    const parsed = JSON.parse(jsonDownload.content)
    jsonValid = Array.isArray(parsed.rows)
    jsonCount = parsed.rows.length
    const row = parsed.rows.find(r=>r.term==='mergeprobed6')
    senseExportValid = row?.definitions.length===4 && row?.definitionDetails.map(d=>d.partOfSpeech).join(',')==='n.,n.,adj.,v.' && download.content.includes('definitionDetails')
  }
  tc.setTestClock('2026-12-12T02:00:00.000Z')
  const expired = tc.downloadExport(exportTask.task.id)
  const regenerated = tc.regenerateExport(exportTask.task.id)
  const historyCount = tc.dataTasks.filter((task) => task.kind === 'export').length
  return { status: completed.status, download, jsonValid, jsonCount, senseExportValid, expired, regenerated: regenerated.status, historyCount }
})()`)
record('D6：导出实际 CSV 内容并防公式注入', exportRules.status === 'completed' && exportRules.download.status === 'success' && exportRules.download.content.includes(`"'=2+3"`), JSON.stringify({ status: exportRules.status, content: exportRules.download?.content?.slice(0, 180) }))
record('D6：JSON 导出合法；24 小时后拒绝下载并可重新生成保留历史', exportRules.jsonValid && exportRules.expired.status === 'failed' && exportRules.regenerated === 'created' && exportRules.historyCount >= 3, JSON.stringify(exportRules))
record('R7.2：导出新增逐释义词性明细并保留旧字段',exportRules.senseExportValid===true,JSON.stringify({senseExportValid:exportRules.senseExportValid}))

const taskCenterRules = await evaluate(`(() => {
  const b = window.__VM_V1_TEST__
  const tc = b.taskCenter
  const summary = { ...tc.summary }
  const imports = tc.tasksFor('history', 'import').length
  const exports = tc.tasksFor('history', 'export').length
  tc.markAllRead()
  const unreadAfter = tc.summary.unread
  const waiting = tc.createImportTask({ fileName: 'active.csv', format: 'csv', rows: [{ term: 'activekeepd6', partOfSpeech: 'n.', definition: '活跃任务' }], targetNotebookId: null })
  const beforeClear = tc.dataTasks.length
  const cleared = tc.clearHistory()
  const afterClear = tc.dataTasks.length
  return { summary, imports, exports, unreadAfter, beforeClear, cleared, afterClear, activeStatus: tc.getDataTask(waiting.task.id)?.status }
})()`)
record('D6：统一任务摘要/类型筛选/未读与清空历史不删活跃', taskCenterRules.summary.running >= 0 && taskCenterRules.imports >= 1 && taskCenterRules.exports >= 1 && taskCenterRules.unreadAfter === 0 && taskCenterRules.cleared >= 1 && taskCenterRules.afterClear === 2 && taskCenterRules.activeStatus === 'waiting', JSON.stringify(taskCenterRules))

// Account D data isolation and device/account preference scopes
const isolationBefore = await evaluate(`(() => {
  const b = window.__VM_V1_TEST__
  b.library.addWord({ term: 'd6isolationword', partOfSpeech: 'n.', definitions: ['隔离测试'] })
  return { id: b.account.currentAccount?.id, words: b.library.activeWords.length, settings: b.settings.settings.vocabulary.bilingualMode }
})()`)
const fixtureSwitch = await evaluate(`(() => {
  const b = window.__VM_V1_TEST__
  b.account.useFixtureForTests()
  return b.account.currentAccount?.id
})()`)
await reloadHome()
const fixtureAfterSwitch = await evaluate(`(() => {
  const b = window.__VM_V1_TEST__
  return { account: b.account.currentAccount?.id, words: b.library.activeWords.length, docs: b.documents.documents.length, theme: b.preferences.theme, settings: b.settings.settings.vocabulary.bilingualMode, keptKeys: Object.keys(localStorage).filter((key) => key.endsWith('::${accountD.id}')).length }
})()`)
record('D6：切换账户不串号，fixture 数据/文档独立恢复', fixtureAfterSwitch.account === 'v1-user-fixture' && fixtureAfterSwitch.words > 0 && fixtureAfterSwitch.docs > 0 && fixtureAfterSwitch.keptKeys > 0, JSON.stringify(fixtureAfterSwitch))
record('D6：外观设备偏好跨账户保留，账户设置不串用', fixtureAfterSwitch.theme === 'dark' && fixtureAfterSwitch.settings === 'english-expandable', JSON.stringify({ theme: fixtureAfterSwitch.theme, settings: fixtureAfterSwitch.settings }))
const reloginD = await evaluate(`(async () => {
  const b = window.__VM_V1_TEST__
  b.account.logout(false)
  const login = await b.account.loginWithPassword({ type: 'phone', identifier: ${JSON.stringify(phoneD)}, password: ${JSON.stringify(passwordA)}, remember: false })
  return { login, id: b.account.currentAccount?.id }
})()`)
await reloadHome()
const dRestored = await evaluate(`(() => {
  const b = window.__VM_V1_TEST__
  return { id: b.account.currentAccount?.id, hasIsolationWord: b.library.activeWords.some((word) => word.term === 'd6isolationword'), settings: b.settings.settings.vocabulary.bilingualMode }
})()`)
record('D6：重新登录账户恢复其隔离词库与账户设置', reloginD.login.status === 'success' && dRestored.id === accountD.id && dRestored.hasIsolationWord && dRestored.settings === 'bilingual', JSON.stringify({ reloginD, dRestored }))

// Account deletion and re-register
const deleteA = await evaluate(`(async () => {
  const b = window.__VM_V1_TEST__
  const a = b.account
  a.logout(false)
  const login = await a.loginWithPassword({ type: 'email', identifier: ${JSON.stringify(emailA)}, password: ${JSON.stringify(passwordA)}, remember: false })
  const reauth = await a.reauthenticateWithPassword(${JSON.stringify(passwordA)})
  const wrong = a.deleteCurrentAccount({ token: reauth.token, confirmation: 'delete' })
  const correct = a.deleteCurrentAccount({ token: reauth.token, confirmation: '注销账户' })
  const accounts = JSON.parse(localStorage.getItem('vm-v1-account-registry-v1') ?? '{"accounts":[]}').accounts
  return { login: login.status, wrong, correct, exists: accounts.some((item) => item.id === ${JSON.stringify(accountA.id)}), scoped: Object.keys(localStorage).filter((key) => key.endsWith('::${accountA.id}')).length }
})()`)
record('D6：注销需正确二次确认并清理该账户全部隔离数据', deleteA.wrong.status === 'failed' && deleteA.correct.status === 'success' && !deleteA.exists && deleteA.scoped === 0, JSON.stringify(deleteA))
const reRegisterA = await evaluate(`(async () => {
  const b = window.__VM_V1_TEST__
  const a = b.account
  a.resetVerificationForTests()
  const req = a.requestVerification('phone', ${JSON.stringify(phoneA)}, 'login')
  a.loginWithCode({ requestId: req.request.id, code: req.fixtureCode, remember: false })
  const reg = a.registerWithVerifiedChannel({ requestId: req.request.id, code: req.fixtureCode, nickname: 'D6账户A新', remember: false })
  return reg
})()`)
record('D6：同渠道注销后重新注册获得新 ID 与空数据', reRegisterA.status === 'success' && reRegisterA.accountId !== accountA.id, JSON.stringify(reRegisterA))

// 4. 额外安全/任务/导出边界（新注册 A2 空账户）
await reloadHome()
const a2Security = await evaluate(`(async () => {
  const b = window.__VM_V1_TEST__
  const a = b.account
  const noTokenChange = await a.changePassword({ token: '', oldPassword: 'x', newPassword: 'y' })
  const noTokenDelete = a.deleteCurrentAccount({ token: '', confirmation: '注销账户' })
  a.resetVerificationForTests()
  const req = a.requestVerification('phone', ${JSON.stringify(phoneA)}, 'reauth')
  const token = a.reauthenticateWithChannel({ requestId: req.request.id, code: req.fixtureCode })
  await a.setPassword({ token: token.token, newPassword: 'ExtraPass123!' })
  a.logout(false)
  const shortLogin = await a.loginWithPassword({ type: 'phone', identifier: ${JSON.stringify(phoneA)}, password: 'ExtraPass123!', remember: false })
  const shortMs = new Date(a.currentSession.expiresAt).getTime() - Date.now()
  a.logout(false)
  const longLogin = await a.loginWithPassword({ type: 'phone', identifier: ${JSON.stringify(phoneA)}, password: 'ExtraPass123!', remember: true })
  const longMs = new Date(a.currentSession.expiresAt).getTime() - Date.now()
  return { noTokenChange, noTokenDelete, shortLogin, longLogin, shortDays: Math.round(shortMs / 86400000), longDays: Math.round(longMs / 86400000) }
})()`)
record('D6：敏感操作登录状态不能替代重新验证', a2Security.noTokenChange.status === 'failed' && a2Security.noTokenDelete.status === 'failed', JSON.stringify(a2Security))
record('D6：会话默认 7 天 / 记住 30 天', a2Security.shortLogin.status === 'success' && a2Security.longLogin.status === 'success' && a2Security.shortDays === 7 && a2Security.longDays === 30, JSON.stringify(a2Security))
await reloadHome()

const resetAndExport = await evaluate(`(async () => {
  const b = window.__VM_V1_TEST__
  const tc = b.taskCenter
  tc.resetDataTasks()
  tc.setAutoAdvance(false)
  tc.setTestClock('2026-12-10T02:00:00.000Z')
  await b.settings.setBilingualMode('bilingual')
  const word = b.library.addWord({ term: 'a2exportword', partOfSpeech: 'n.', definitions: ['学习导出词'] })
  const notebook = b.library.createNotebook({ name: 'A2导出单词本', description: '', color: '#DBEAFE', icon: 'Collection' })
  b.library.addWordToNotebook(word.wordId, notebook.id)
  const started = b.learning.startSession({ mode: 'free', notebookId: notebook.id, quantity: 1, seed: 611 })
  b.learning.reveal(started.session.id)
  b.learning.submitFeedback({ sessionId: started.session.id, submissionId: 'd6-a2-learn', result: 'know' })
  b.library.softDeleteWord(word.wordId)
  const exportTask = tc.createExportTask({ ranges: ['learning'], format: 'json' })
  tc.advance(true); tc.advance(true)
  const download = tc.downloadExport(exportTask.task.id)
  const parsed = download.status === 'success' ? JSON.parse(download.content) : null
  const hasSnapshot = parsed?.events?.some((event) => event.termSnapshot === 'a2exportword') ?? false
  const businessWordsBeforeReset = b.library.words.length
  await b.settings.resetAllOrdinary()
  return { downloadStatus: download.status, hasSnapshot, businessWordsBeforeReset, businessWordsAfterReset: b.library.words.length, vocabDefault: b.settings.settings.vocabulary.bilingualMode, exportId: exportTask.task.id }
})()`)
record('D6：学习历史导出保留已删除词汇快照，非完整备份', resetAndExport.downloadStatus === 'success' && resetAndExport.hasSnapshot, JSON.stringify(resetAndExport))
record('D6：恢复全部普通偏好不修改业务数据', resetAndExport.businessWordsBeforeReset === resetAndExport.businessWordsAfterReset && resetAndExport.vocabDefault === 'english-expandable', JSON.stringify(resetAndExport))

const importEdges = await evaluate(`(async () => {
  const b = window.__VM_V1_TEST__
  const tc = b.taskCenter
  tc.resetDataTasks()
  const notebook = b.library.createNotebook({ name: 'A2导入目标', description: '', color: '#DCFCE7', icon: 'Collection' })
  const invalidTask = tc.createImportTask({ fileName: 'invalid-target.csv', format: 'csv', rows: [{ term: 'invalidsourceword', partOfSpeech: 'n.', definition: '无效目标测试' }], targetNotebookId: notebook.id })
  tc.advance(true); tc.advance(true)
  b.library.softDeleteNotebook(notebook.id)
  const invalidConfirm = tc.confirmImportTask(invalidTask.task.id)
  const invalidStatus = tc.getDataTask(invalidTask.task.id).status
  const invalidWords = b.library.activeWords.filter((word) => word.term === 'invalidsourceword').length
  tc.resetDataTasks()
  const rows = Array.from({ length: 8 }, (_, index) => ({ term: 'retrywordd6' + index, partOfSpeech: 'n.', definition: '重试测试' + index }))
  const task = tc.createImportTask({ fileName: 'retry.csv', format: 'csv', rows, targetNotebookId: null })
  tc.advance(true); tc.advance(true)
  tc.confirmImportTask(task.task.id)
  tc.advance(true)
  tc.cancelDataTask(task.task.id)
  const retry = tc.retryDataTask(task.task.id)
  tc.advance(true); tc.advance(true)
  tc.confirmImportTask(retry.task.id)
  for (let index = 0; index < 6; index += 1) tc.advance(true)
  const retryTask = tc.getDataTask(retry.task.id)
  return {
    invalidConfirm,
    invalidStatus,
    invalidWords,
    retryCreated: retry.status,
    retryCounts: JSON.parse(JSON.stringify(retryTask.resultCounts)),
    totalWords: b.library.activeWords.filter((word) => word.term.startsWith('retrywordd6')).length,
  }
})()`)
record('D6：失效导入目标阻止写入并标记失败', importEdges.invalidConfirm.status === 'failed' && importEdges.invalidStatus === 'failed' && importEdges.invalidWords === 0, JSON.stringify(importEdges))
record('D6：取消后重试重新校验，不重复成功项', importEdges.retryCreated === 'created' && importEdges.totalWords === 8 && importEdges.retryCounts.added === 3 && importEdges.retryCounts.duplicate === 5, JSON.stringify(importEdges))

const ownership = await evaluate(`(async () => {
  const b = window.__VM_V1_TEST__
  const tc = b.taskCenter
  const created = tc.createExportTask({ ranges: ['words'], format: 'csv' })
  tc.advance(true)
  tc.advance(true)
  const oldAccount = b.account.currentAccount.id
  const keys=['vm-v1-library-v1','vm-v1-learning-v1','vm-v1-documents-v1','vm-v1-settings-v1','vm-v1-data-tasks-v1']
  const snapshot=id=>keys.map(key=>localStorage.getItem(key+'::'+id))
  const pending=b.settings.setBilingualMode('bilingual')
  b.account.useFixtureForTests()
  const newAccount=b.account.currentAccount.id
  const oldBefore=snapshot(oldAccount), newBefore=snapshot(newAccount)
  const afterSwitch = tc.downloadExport(created.task.id)
  b.library.addWord({term:'stale-write-probe',partOfSpeech:'n.',definitions:['旧页面迟到写入']})
  b.learning.updatePreferences({dailyGoal:77})
  b.documents.updateExtractionConfig({})
  b.documents.advanceTasks()
  tc.advance(true)
  const pendingResult=await pending
  const unchanged=JSON.stringify(oldBefore)===JSON.stringify(snapshot(oldAccount))&&JSON.stringify(newBefore)===JSON.stringify(snapshot(newAccount))
  const guestBefore=snapshot('guest')
  b.account.logout(false)
  b.library.addWord({term:'loggedout-write-probe',partOfSpeech:'n.',definitions:['退出后写入']})
  b.learning.updatePreferences({dailyGoal:88})
  b.documents.updateExtractionConfig({})
  tc.advance(true)
  const guestUnchanged=JSON.stringify(guestBefore)===JSON.stringify(snapshot('guest'))
  return {afterSwitch,oldAccount,newAccount,unchanged,pendingResult,guestUnchanged}
})()`)
record('D6：切换账户后旧导出文件所有权校验拒绝下载', ownership.afterSwitch.status === 'failed' && ownership.afterSwitch.reason.includes('所有权'), JSON.stringify(ownership))
record('D6：旧页面迟到写入不能污染任一账户或退出后的 guest 存储',ownership.oldAccount!==ownership.newAccount&&ownership.unchanged&&ownership.pendingResult===false&&ownership.guestUnchanged,JSON.stringify(ownership))

const noPasswordBind = await evaluate(`(async () => {
  const b = window.__VM_V1_TEST__
  const a = b.account
  a.logout(false)
  a.resetVerificationForTests()
  const newEmail = 'bindproof-' + Date.now().toString(36) + '@example.test'
  const newReq = a.requestVerification('email', newEmail, 'login')
  const unbound = a.loginWithCode({ requestId: newReq.request.id, code: newReq.fixtureCode, remember: false })
  const proofReq = a.requestVerification('phone', '13800000000', 'reauth')
  const bound = await a.bindUnboundToExistingWithChannel({
    requestId: newReq.request.id,
    code: newReq.fixtureCode,
    targetAccountId: 'v1-user-fixture',
    proofType: 'phone',
    proofRequestId: proofReq.request.id,
    proofCode: proofReq.fixtureCode,
    remember: false,
  })
  return { unbound: unbound.status, bound, id: a.currentAccount?.id, channels: a.currentAccount?.channels.map((item) => item.type), email: newEmail }
})()`)
record('D6：无密码账户可用已绑定渠道重新验证后绑定未占用渠道', noPasswordBind.unbound === 'unbound' && noPasswordBind.bound.status === 'success' && noPasswordBind.id === 'v1-user-fixture' && noPasswordBind.channels.includes('email'), JSON.stringify(noPasswordBind))

// Restore fixture for downstream E2E/test scripts
await evaluate("window.__VM_V1_TEST__.useFixtureAccount()")
await reloadHome()
consoleErrors = consoleErrors.filter((message) => message && !message.includes('favicon'))
record('D6 规则控制台错误', consoleErrors.length === 0, JSON.stringify(consoleErrors.slice(0, 4)))

const failed = results.filter((result) => !result.pass)
await writeFile('.tmp/d6-rules-result.json', JSON.stringify(results, null, 2))
console.log('\n============ D6 规则测试结果 ============')
console.log(`总计 ${results.length} 项，通过 ${results.length - failed.length} 项，失败 ${failed.length} 项`)
failed.forEach((result) => console.log(`- ${result.name}: ${result.detail}`))
ws.close()
process.exit(failed.length ? 1 : 0)
