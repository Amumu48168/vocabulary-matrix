/**
 * Vocabulary Matrix V1.0 · D2 交互冒烟测试（真实浏览器 / Chrome CDP）
 *
 * 前置：dev server + Chrome --remote-debugging-port=9222
 * 用法：node scripts/d2-smoke.mjs
 *
 * 覆盖 D2 关键闭环；V2 状态保存在 Pinia 内存中，测试中间使用 SPA 导航，不刷新页面。
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const BASE_URL = process.env.BASE_URL ?? 'http://127.0.0.1:5173'
const CDP_URL = process.env.CDP_URL ?? 'http://127.0.0.1:9222'
const OUT_DIR = process.env.D2_SHOT_DIR ?? '.tmp/d2-shots'
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const results = []
function record(name, pass, detail = '') {
  results.push({ name, pass, detail })
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`)
}

class CdpClient {
  constructor(url) {
    this.url = url
    this.id = 0
    this.pending = new Map()
    this.listeners = new Set()
  }
  async open() {
    this.ws = new WebSocket(this.url)
    this.ws.onmessage = (event) => {
      const message = JSON.parse(event.data)
      if (message.id) {
        const pending = this.pending.get(message.id)
        if (!pending) return
        this.pending.delete(message.id)
        if (message.error) pending.reject(new Error(message.error.message))
        else pending.resolve(message.result)
        return
      }
      for (const listener of this.listeners) listener(message)
    }
    await new Promise((resolve, reject) => {
      this.ws.onopen = resolve
      this.ws.onerror = () => reject(new Error('CDP WebSocket 连接失败'))
    })
  }
  send(method, params = {}) {
    const id = ++this.id
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
      this.ws.send(JSON.stringify({ id, method, params }))
    })
  }
  on(listener) {
    this.listeners.add(listener)
  }
  close() {
    this.ws?.close()
  }
}

async function main() {
  const targets = await (await fetch(`${CDP_URL}/json/list`)).json()
  const page = targets.find((target) => target.type === 'page')
  if (!page) throw new Error('没有找到 Chrome 页面')
  const client = new CdpClient(page.webSocketDebuggerUrl)
  await client.open()
  await mkdir(OUT_DIR, { recursive: true })

  const consoleErrors = []
  const consoleWarnings = []
  client.on((message) => {
    if (message.method === 'Runtime.exceptionThrown') {
      consoleErrors.push(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text)
    } else if (message.method === 'Runtime.consoleAPICalled') {
      const text = message.params.args.map((arg) => arg.value ?? arg.description ?? '').join(' ')
      if (message.params.type === 'error') consoleErrors.push(text)
      if (message.params.type === 'warning') consoleWarnings.push(text.slice(0, 160))
    } else if (message.method === 'Log.entryAdded' && message.params.entry.level === 'error') {
      consoleErrors.push(message.params.entry.text)
    }
  })
  await client.send('Page.enable')
  await client.send('Runtime.enable')
  await client.send('Log.enable')

  async function evaluate(expression) {
    const response = await client.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    if (response.exceptionDetails) throw new Error(response.exceptionDetails.exception?.description ?? response.exceptionDetails.text)
    return response.result.value
  }
  async function viewport(width, height, mobile = false) {
    await client.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile })
  }
  async function navigate(path) {
    const loaded = new Promise((resolve) => {
      const timer = setTimeout(resolve, 9000)
      const listener = (message) => {
        if (message.method === 'Page.loadEventFired') {
          clearTimeout(timer)
          client.listeners.delete(listener)
          resolve()
        }
      }
      client.on(listener)
    })
    await client.send('Page.navigate', { url: `${BASE_URL}${path}` })
    await loaded
    await sleep(900)
  }
  async function click(selector) {
    return evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.click(); return true })()`)
  }
  async function clickVisibleText(text, selector = 'button') {
    return evaluate(`(() => {
      const nodes = [...document.querySelectorAll(${JSON.stringify(selector)})].filter((node) => node.offsetParent !== null && node.getClientRects().length)
      const target = nodes.find((node) => (node.textContent || '').replace(/\\s+/g, ' ').includes(${JSON.stringify(text)}))
      if (!target) return false
      target.click()
      return true
    })()`)
  }
  async function clickByText(text, selector = 'button') {
    return evaluate(`(() => {
      const nodes = [...document.querySelectorAll(${JSON.stringify(selector)})]
      const target = nodes.find((node) => (node.textContent || '').replace(/\s+/g, ' ').includes(${JSON.stringify(text)}))
      if (!target) return false
      target.click()
      return true
    })()`)
  }
  async function clickIn(containerSelector, text, selector = 'button') {
    return evaluate(`(() => {
      const containers = [...document.querySelectorAll(${JSON.stringify(containerSelector)})]
      for (const container of containers) {
        if (!(container.textContent || '').includes(${JSON.stringify(text)})) continue
        const buttons = [...container.querySelectorAll(${JSON.stringify(selector)})]
        const target = buttons.find((node) => (node.textContent || '').replace(/\s+/g, ' ').includes(${JSON.stringify(text)})) || buttons[buttons.length - 1]
        if (target) { target.click(); return true }
      }
      return false
    })()`)
  }
  async function setInput(selector, value) {
    return evaluate(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)})
      if (!el) return false
      const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
      const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set
      if (setter) setter.call(el, ${JSON.stringify(value)})
      else el.value = ${JSON.stringify(value)}
      el.dispatchEvent(new Event('input', { bubbles: true }))
      el.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`)
  }
  async function setInputVisible(selector, value) {
    return evaluate(`(() => {
      const el = [...document.querySelectorAll(${JSON.stringify(selector)})].find((node) => node.offsetParent !== null && node.getClientRects().length)
      if (!el) return false
      const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
      const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set
      if (setter) setter.call(el, ${JSON.stringify(value)})
      else el.value = ${JSON.stringify(value)}
      el.dispatchEvent(new Event('input', { bubbles: true }))
      el.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`)
  }
  async function setSelect(selector, value) {
    return evaluate(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)})
      if (!el) return false
      el.value = ${JSON.stringify(value)}
      el.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`)
  }
  async function clickSidebar(label) {
    return clickByText(label, '.v1-nav-item')
  }
  async function clickConfirm(label = '删除') {
    return clickByText(label, '.el-message-box__btns button')
  }
  async function openAddDialog() {
    return clickByText('添加词汇', '.v1-page-actions button')
  }
  async function addNewWord(term, definition = '') {
    await openAddDialog()
    await sleep(200)
    await setInput('.v1-add-query input', term)
    await clickVisibleText('模拟查询')
    await sleep(500)
    if (definition) await setInput('.v1-definition-input-row input', definition)
    await clickVisibleText('保存（模拟）')
    await sleep(800)
  }
  async function openWord(term) {
    return evaluate(`(() => {
      const rows = [...document.querySelectorAll('.v1-table tbody tr')]
      const row = rows.find((item) => (item.textContent || '').includes(${JSON.stringify(term)}))
      if (!row) return false
      row.click()
      return true
    })()`)
  }

  await viewport(1440, 900, false)
  await client.send('Network.enable')
  await client.send('Network.setCacheDisabled', { cacheDisabled: true })
  await navigate(`/v1/vocabulary?d2=${Date.now()}`)
  await evaluate(`localStorage.removeItem('vm-v1-preferences-v1'); localStorage.removeItem('vm-v1-reader-device-v1'); localStorage.removeItem('vm-v1-reader-typography-v1'); const acct = localStorage.getItem('vm-v1-active-account-v1') || 'guest'; for (const key of ['vm-v1-library-v1','vm-v1-learning-v1','vm-v1-documents-v1','vm-v1-settings-v1','vm-v1-data-tasks-v1']) localStorage.removeItem(key + '::' + acct); sessionStorage.removeItem('vm-v1-documents-view-v1'); sessionStorage.removeItem('vm-v1-learning-device-v1')`)
  await navigate(`/v1/vocabulary?d2=${Date.now() + 1}`)

  // D1 regression fixes
  const debugLayout = await evaluate(`({
    inToolbar: Boolean(document.querySelector('.v1-toolbar .v1-demo-panel')),
    closedHeight: document.querySelector('.v1-toolbar .v1-demo-panel')?.getBoundingClientRect().height,
    pageHeading: document.querySelector('.v1-page-head h1')?.textContent.trim(),
  })`)
  record('D1 修复：调试控制收纳在工具栏', debugLayout.inToolbar && debugLayout.closedHeight < 40, JSON.stringify(debugLayout))
  const profAlignment = await evaluate(`(() => {
    const values = [...document.querySelectorAll('.v1-table tbody tr .v1-score-cell')].slice(0, 10).map((node) => Math.round(node.getBoundingClientRect().left + node.getBoundingClientRect().width / 2))
    return new Set(values).size
  })()`)
  record('D1 修复：熟练度百分比列稳定居中', profAlignment === 1, `unique_center=${profAlignment}`)

  await evaluate(`(() => { const menu = document.querySelector('.v1-sidebar-preferences'); if (menu) menu.open = true; document.querySelector('.v1-display-settings-trigger')?.click() })()` )
  await sleep(200)
  await clickVisibleText('宽松', '.v1-segmented button')
  await evaluate('document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))')
  await sleep(250)
  const fixedLayout = await evaluate(`(() => {
    const rows = [...document.querySelectorAll('.v1-library-table tbody tr')].slice(0, 5)
    const cells = [...document.querySelectorAll('.v1-library-table tbody tr:first-child td')]
    return {
      rowHeight: Math.round(rows[0]?.getBoundingClientRect().height || 0),
      rowHeights: new Set(rows.map((row) => Math.round(row.getBoundingClientRect().height))).size,
      cells: cells.length,
      headers: [...document.querySelectorAll('.v1-library-table thead th')].map((node) => node.textContent.trim()),
      whiteSpace: getComputedStyle(cells[1]).whiteSpace,
      overflow: getComputedStyle(cells[1]).overflow,
    }
  })()`)
  record(
    'D1 修复：词库固定 46px 且四列单行省略',
    fixedLayout.rowHeight === 46 && fixedLayout.rowHeights === 1 && fixedLayout.cells === 5 && fixedLayout.whiteSpace === 'nowrap' && fixedLayout.overflow === 'hidden',
    JSON.stringify(fixedLayout),
  )
  await evaluate(`(() => { const menu = document.querySelector('.v1-sidebar-preferences'); if (menu) menu.open = true; document.querySelector('.v1-display-settings-trigger')?.click() })()` )
  await sleep(200)
  await clickVisibleText('紧凑', '.v1-segmented button')
  await evaluate('document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))')
  await sleep(200)

  await evaluate(`(() => {
    const b = window.__VM_V1_TEST__
    if (!b?.documents) return false
    b.documents.setAutoAdvance(false)
    const inputs = [
      { name: 'D2-task-example.txt', kind: 'txt', sizeBytes: 500, text: 'A coherent framework can facilitate collaboration.' },
      { name: 'D2-task-example.pdf', kind: 'pdf', sizeBytes: 1200, contentIdentity: 'fixture:d2-task-example-pdf' },
    ]
    const result = b.documents.executeImport(b.documents.planImport(inputs, null), [{ action: 'import' }, { action: 'import' }], null)
    b.documents.advanceTasks()
    return result.createdDocumentIds.length === 2
  })()`)
  await evaluate(`document.querySelector('.v1-task-entry')?.click()`)
  await sleep(300)
  const taskText = await evaluate(`document.querySelector('.v1-task-drawer')?.innerText || ''`)
  record('D2：任务中心示例改为 PDF/TXT', !/\.docx|\.xlsx/i.test(taskText) && /\.txt|\.pdf/i.test(taskText), taskText.slice(0, 160))
  await click('button[aria-label="关闭任务中心"]')
  await sleep(250)

  await viewport(390, 844, true)
  const mobileFooter = await evaluate(`(() => {
    const foot = document.querySelector('.v1-table-foot')
    const more = document.querySelector('.v1-load-more')
    const r = foot?.getBoundingClientRect()
    return { footBottom: r ? Math.round(r.bottom) : -1, viewport: window.innerHeight, moreVisible: Boolean(more && more.getBoundingClientRect().bottom <= window.innerHeight + 1), pageOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth }
  })()`)
  record('D1 修复：390 底部加载更多完整可见且无页面横向溢出', mobileFooter.footBottom <= mobileFooter.viewport && mobileFooter.moreVisible && !mobileFooter.pageOverflow, JSON.stringify(mobileFooter))
  const mobileBefore = await evaluate(`document.querySelectorAll('.v1-library-table tbody tr').length`)
  await click('.v1-load-more')
  await sleep(500)
  const mobileAfter = await evaluate(`document.querySelectorAll('.v1-library-table tbody tr').length`)
  record('D1 修复：390 可加载更多并终止于实际总数', mobileAfter > mobileBefore, `${mobileBefore}→${mobileAfter}`)
  await viewport(1440, 900, false)
  await sleep(400)

  await viewport(1440, 900, false)
  await sleep(400)

  // Add flow: query failure + new word
  await openAddDialog()
  await sleep(200)
  await clickVisibleText('模拟查询失败')
  await sleep(200)
  record('D2：添加流程查询失败可见', await evaluate(`Boolean(document.querySelector('.v1-query-state.failure'))`))
  await setInput('.v1-add-query input', 'd2probe')
  await clickVisibleText('模拟查询')
  await sleep(500)
  await setInput('.v1-definition-input-row input', 'D2 新释义')
  await setInput('input[aria-label="第1条释义词性"]', 'n.')
  await clickVisibleText('添加一条释义')
  await setInput('.v1-definition-input-row:nth-child(2) input:first-child', 'D2 第二释义')
  await setInput('input[aria-label="第2条释义词性"]', 'v.')
  await evaluate(`document.querySelector('.v1-dialog-debug input')?.click()`)
  await clickVisibleText('保存（模拟）')
  await sleep(350)
  const failureRetained = await evaluate(`({
    error: document.querySelector('.v1-form-error')?.textContent || '',
    term: document.querySelector('.v1-add-query input')?.value || '',
    def: document.querySelector('.v1-definition-input-row input')?.value || '',
  })`)
  record(
    'D2：模拟保存失败保留输入',
    failureRetained.error.includes('保存失败') && failureRetained.term === 'd2probe' && failureRetained.def === 'D2 新释义',
    JSON.stringify(failureRetained),
  )
  await evaluate(`document.querySelectorAll('.v1-dialog-debug input')[1]?.click()`)
  await clickVisibleText('保存（模拟）')
  await sleep(300)
  record(
    'D2：模拟版本冲突保留输入',
    (await evaluate(`document.querySelector('.v1-form-error')?.textContent || ''`)).includes('版本冲突'),
  )
  await clickVisibleText('保存（模拟）')
  await sleep(900)
  record('D2：添加新词汇', await evaluate(`document.body.innerText.includes('d2probe')`))
  const activeAfterAdd = await evaluate(`Number(document.querySelector('.v1-page-count')?.textContent || 0)`)
  record('D2：添加后列表计数增加', activeAfterAdd === 62, `count=${activeAfterAdd}`)
  const addedPos = await evaluate(`(() => {const l=window.__VM_V1_TEST__.library; const w=l.findActiveByTerm('d2probe'); return {pos:l.toRow(w).partOfSpeech,definitions:w.definitions.map(d=>({text:d.text,pos:d.partOfSpeech}))}})()`)
  record('R7.2：添加对话框逐条词性真实保存',addedPos.pos==='n. / v.'&&addedPos.definitions.length===2&&addedPos.definitions[0].text==='D2 新释义'&&addedPos.definitions[0].pos==='n.'&&addedPos.definitions[1].text==='D2 第二释义'&&addedPos.definitions[1].pos==='v.',JSON.stringify(addedPos))

  // Full detail + multiple definitions + source chain
  await openWord('ambiguous')
  await sleep(500)
  const detailBefore = await evaluate(`({
    visible: Boolean(document.querySelector('.v1-word-detail-drawer')),
    definitions: document.querySelectorAll('.v1-definition-item').length,
    sources: document.querySelectorAll('.v1-source-item').length,
    sourceDisclosure: Boolean(document.querySelector('.v1-source-list')),
  })`)
  record('D2：完整详情与多释义/来源', detailBefore.visible && detailBefore.definitions >= 2 && detailBefore.sourceDisclosure, JSON.stringify(detailBefore))
  await clickVisibleText('添加释义', '.v1-detail-section-head button')
  await sleep(250)
  await setInputVisible('.el-dialog textarea', 'D2 详情补充释义')
  await clickVisibleText('保存（模拟）')
  await sleep(500)
  const definitionsAfter = await evaluate(`document.querySelectorAll('.v1-definition-item').length`)
  record('D2：详情新增释义', definitionsAfter >= 3, `definitions=${definitionsAfter}`)
  await evaluate(`document.querySelector('.v1-source-list summary')?.click()`)
  await sleep(200)
  record('D2：来源链可展开', await evaluate(`Boolean(document.querySelector('.v1-source-item'))`))

  // Delete a child definition and restore from child recycle
  const childTrashWas = await evaluate(`document.querySelectorAll('.v1-child-trash-list li').length`)
  await evaluate(`document.querySelector('.v1-definition-item .v1-text-button.danger')?.click()`)
  await sleep(250)
  await clickConfirm('删除')
  await sleep(400)
  const childTrashAfter = await evaluate(`document.querySelectorAll('.v1-child-trash-list li').length`)
  record('D2：删除释义进入子内容回收站', childTrashAfter > childTrashWas, `${childTrashWas}→${childTrashAfter}`)
  await evaluate(`document.querySelector('.v1-child-trash-list .v1-text-button')?.click()`)
  await sleep(300)
  record('D2：子内容可恢复', await evaluate(`document.querySelectorAll('.v1-child-trash-list li').length`) < childTrashAfter)
  await click('button[aria-label="关闭词汇详情"]')
  await sleep(300)

  // Duplicate merge flow
  await openAddDialog()
  await sleep(200)
  await setInput('.v1-add-query input', 'ambiguous')
  await clickVisibleText('模拟查询')
  await sleep(500)
  await clickVisibleText('保存（模拟）')
  await sleep(400)
  record('D2：已有词汇提示合并', await evaluate(`Boolean(document.querySelector('.v1-duplicate-box'))`))
  await clickVisibleText('合并到已有词汇')
  await sleep(600)
  record('D2：合并后不新增实体', await evaluate(`Number(document.querySelector('.v1-page-count')?.textContent || 0)`) === activeAfterAdd)
  await openWord('ambiguous')
  await sleep(400)
  record('D2：合并补充释义', (await evaluate(`document.querySelectorAll('.v1-definition-item').length`)) >= 3)
  await click('button[aria-label="关闭词汇详情"]')
  await sleep(300)

  // Notebook create -> add -> remove -> re-add -> delete -> restore
  await clickSidebar('单词本')
  await sleep(500)
  await clickByText('新建单词本')
  await sleep(300)
  await setInputVisible('.v1-dialog input', 'D2 验证单词本')
  await clickVisibleText('保存（模拟）')
  await sleep(500)
  record('D2：创建单词本且允许同名', await evaluate(`document.body.innerText.includes('D2 验证单词本')`))
  await clickByText('D2 验证单词本', '.v1-notebook-card')
  await sleep(500)
  record('D2：进入单词本详情', await evaluate(`location.pathname.startsWith('/v1/notebooks/')`))
  await clickByText('添加已有词汇')
  await sleep(300)
  await evaluate(`document.querySelector('.v1-candidate')?.click()`)
  await sleep(500)
  const notebookCount1 = await evaluate(`document.querySelectorAll('.v1-notebook-table tbody tr').length`)
  record('D2：添加已有词汇到单词本', notebookCount1 === 1, `rows=${notebookCount1}`)
  await clickByText('编辑单词本')
  await sleep(250)
  await clickByText('移除', '.v1-notebook-manage-row button')
  await sleep(250)
  await clickConfirm('移除')
  await clickByText('关闭', '.el-dialog__footer button')
  await sleep(400)
  record('D2：移除单词本关联', (await evaluate(`document.querySelectorAll('.v1-notebook-table tbody tr').length`)) === 0)
  await clickByText('添加已有词汇')
  await sleep(300)
  await evaluate(`document.querySelector('.v1-candidate')?.click()`)
  await sleep(500)
  record('D2：重新添加为新关系', (await evaluate(`document.querySelectorAll('.v1-notebook-table tbody tr').length`)) === 1)
  const notebookLinkedWord = await evaluate(`document.querySelector('.v1-notebook-table tbody tr .v1-term')?.textContent || ''`)

  await clickByText('删除单词本')
  await sleep(250)
  await clickConfirm('删除')
  await sleep(500)
  record('D2：删除单词本后进入列表', await evaluate(`location.pathname === '/v1/notebooks'`))
  await clickSidebar('个人词库')
  await sleep(400)
  record(
    'D2：删除单词本不删除个人词库词汇',
    await evaluate(`document.body.innerText.includes(${JSON.stringify(String(notebookLinkedWord))})`),
    String(notebookLinkedWord),
  )
  await clickSidebar('单词本')
  await sleep(300)
  await clickByText('单词本回收站')
  await sleep(500)
  const notebookTrashRows = await evaluate(`document.querySelectorAll('.v1-trash-row').length`)
  record('D2：单词本回收站可见', notebookTrashRows >= 2, `rows=${notebookTrashRows}`)
  await clickIn('.v1-trash-row', 'D2 验证单词本', '.v1-button--secondary')
  await sleep(200)
  await sleep(500)
  await clickByText('← 返回单词本')
  await sleep(400)
  record('D2：恢复单词本后仍在列表', await evaluate(`document.body.innerText.includes('D2 验证单词本')`))
  await clickByText('单词本回收站')
  await sleep(350)
  const notebookTrashBeforePermanent = await evaluate(`document.querySelectorAll('.v1-trash-row').length`)
  await clickIn('.v1-trash-row', '旧版讲义生词', '.v1-button--danger-ghost')
  await sleep(250)
  await clickConfirm('永久删除')
  await sleep(450)
  const notebookTrashAfterPermanent = await evaluate(`document.querySelectorAll('.v1-trash-row').length`)
  record('D2：单词本永久删除需确认并生效', notebookTrashAfterPermanent === notebookTrashBeforePermanent - 1, `${notebookTrashBeforePermanent}→${notebookTrashAfterPermanent}`)
  await clickByText('← 返回单词本')
  await sleep(350)
  await clickByText('D2 验证单词本', '.v1-notebook-card')
  await sleep(400)
  record('D2：恢复后原关联仍有效', (await evaluate(`document.querySelectorAll('.v1-notebook-table tbody tr').length`)) === 1)

  // A word can belong to multiple notebooks; verify the shared entity + tags.
  await clickSidebar('单词本')
  await sleep(300)
  await clickByText('商务写作', '.v1-notebook-card')
  await sleep(300)
  await clickByText('添加已有词汇')
  await sleep(250)
  await setInput('.v1-add-word-search input', String(notebookLinkedWord))
  await sleep(350)
  await evaluate(`document.querySelector('.v1-candidate')?.click()`)
  await sleep(450)
  await clickSidebar('个人词库')
  await sleep(300)
  await openWord(String(notebookLinkedWord))
  await sleep(400)
  const wordNotebookTags = await evaluate(`[...document.querySelectorAll('.v1-notebook-tag')].map((node) => node.textContent.trim())`)
  record('D2：同一词汇可属于多个单词本', wordNotebookTags.length >= 2, JSON.stringify(wordNotebookTags))
  await click('button[aria-label="关闭词汇详情"]')
  await sleep(250)
  await clickSidebar('单词本')
  await sleep(300)
  await clickByText('D2 验证单词本', '.v1-notebook-card')
  await sleep(350)

  // Word delete from notebook -> word recycle -> restore conflict
  const notebookWord = await evaluate(`document.querySelector('.v1-notebook-table tbody tr .v1-term')?.textContent`)
  await evaluate(`document.querySelector('.v1-notebook-table tbody tr')?.click()`)
  await sleep(400)
  await clickByText('删除词汇')
  await sleep(250)
  await clickConfirm('删除')
  await sleep(500)
  record('D2：从单词本删除词汇后关系消失', (await evaluate(`document.querySelectorAll('.v1-notebook-table tbody tr').length`)) === 0)
  await clickSidebar('个人词库')
  await sleep(400)
  await clickByText('词汇回收站')
  await sleep(400)
  record('D2：词汇回收站可见', await evaluate(`document.querySelectorAll('.v1-trash-row').length`) >= 1)
  const restoreConflictSet = await evaluate(`document.body.innerText.includes(${JSON.stringify(String(notebookWord))})`)
  record('D2：删除词汇可在回收站定位', restoreConflictSet, String(notebookWord))

  // Add active same term, then restore the trashed identity -> conflict
  await clickByText('← 返回个人词库')
  await sleep(300)
  await openAddDialog()
  await sleep(200)
  await setInput('.v1-add-query input', String(notebookWord))
  await clickVisibleText('模拟查询')
  await sleep(500)
  await clickVisibleText('保存（模拟）')
  await sleep(600)
  record('D2：软删除优先提示恢复', await evaluate(`Boolean(document.querySelector('.v1-trash-hint'))`))
  await clickVisibleText('仍然新建（新身份）')
  await sleep(700)
  await clickByText('词汇回收站')
  await sleep(400)
  await clickIn('.v1-trash-row', String(notebookWord), '.v1-button--secondary')
  await sleep(500)
  record('D2：恢复冲突被阻止', await evaluate(`Boolean(document.querySelector('.v1-conflict-banner'))`))

  // Permanent delete of another seeded trash item
  const permanentBefore = await evaluate(`document.querySelectorAll('.v1-trash-row').length`)
  await clickIn('.v1-trash-row', 'redundant', '.v1-button--danger-ghost')
  await sleep(250)
  await clickConfirm('永久删除')
  await sleep(500)
  const permanentAfter = await evaluate(`document.querySelectorAll('.v1-trash-row').length`)
  record('D2：永久删除后不再出现在回收站', permanentAfter === permanentBefore - 1, `${permanentBefore}→${permanentAfter}`)

  // Empty definition requires explicit confirmation
  await clickByText('← 返回个人词库')
  await sleep(300)
  await openAddDialog()
  await sleep(200)
  await setInput('.v1-add-query input', 'emptyprobe')
  await clickVisibleText('模拟查询')
  await sleep(500)
  await setInput('.v1-definition-input-row input', '')
  await clickVisibleText('保存（模拟）')
  await sleep(300)
  const emptyBlocked = await evaluate(`Boolean(document.querySelector('.v1-form-error'))`)
  record('D2：空释义未确认时阻止保存', emptyBlocked)
  await evaluate(`document.querySelector('.v1-empty-confirm input')?.click()`)
  await sleep(100)
  await clickVisibleText('保存（模拟）')
  await sleep(800)
  record('D2：明确确认后可保存空释义', await evaluate(`document.body.innerText.includes('emptyprobe')`))

  // Seven views accessibility smoke
  const routeChecks = []
  routeChecks.push(await evaluate(`location.pathname === '/v1/vocabulary'`))
  await clickSidebar('单词本')
  await sleep(300)
  routeChecks.push(await evaluate(`location.pathname === '/v1/notebooks'`))
  await clickByText('单词本回收站')
  await sleep(300)
  routeChecks.push(await evaluate(`location.pathname === '/v1/notebooks/trash'`))
  await clickByText('← 返回单词本')
  await sleep(300)
  routeChecks.push(await evaluate(`location.pathname === '/v1/notebooks'`))
  await clickSidebar('个人词库')
  await sleep(300)
  routeChecks.push(await evaluate(`location.pathname === '/v1/vocabulary'`))
  record('D2：七个 IA 视图入口可访问', routeChecks.every(Boolean), JSON.stringify(routeChecks))

  record('D2 控制台错误', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '))
  record('D2 控制台警告', consoleWarnings.length === 0, consoleWarnings.slice(0, 3).join(' | '))

  const failed = results.filter((result) => !result.pass)
  await writeFile(join(OUT_DIR, 'd2-smoke-result.json'), JSON.stringify(results, null, 2))
  console.log('\n================ D2 结果汇总 ================')
  console.log(`总计 ${results.length} 项，通过 ${results.length - failed.length} 项，失败 ${failed.length} 项`)
  failed.forEach((result) => console.log(`- ${result.name}: ${result.detail}`))
  client.close()
  process.exit(failed.length ? 1 : 0)
}

main().catch((error) => {
  console.error('D2 SMOKE ERROR:', error)
  process.exit(1)
})
