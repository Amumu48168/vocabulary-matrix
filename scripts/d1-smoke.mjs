/**
 * Vocabulary Matrix V1.0 · D1 交互冒烟测试（真实浏览器 / Chrome CDP）
 *
 * 前置：
 *   npm run dev
 *   Chrome --remote-debugging-port=9222
 * 运行：
 *   node scripts/d1-smoke.mjs
 *
 * 只验证 /v1 原型；不修改 V0.9 页面，不连接后端。
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const BASE_URL = process.env.BASE_URL ?? 'http://127.0.0.1:5173'
const CDP_URL = process.env.CDP_URL ?? 'http://127.0.0.1:9222'
const SHOT_DIR = process.env.SHOT_DIR ?? '.tmp/d1-shots'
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
  const pageTarget = targets.find((target) => target.type === 'page')
  if (!pageTarget) throw new Error('没有找到可用的 Chrome 页面')

  const client = new CdpClient(pageTarget.webSocketDebuggerUrl)
  await client.open()
  await mkdir(SHOT_DIR, { recursive: true })

  const consoleErrors = []
  const consoleWarnings = []
  client.on((message) => {
    if (message.method === 'Runtime.exceptionThrown') {
      const detail = message.params.exceptionDetails
      consoleErrors.push(detail.exception?.description ?? detail.text)
    } else if (message.method === 'Runtime.consoleAPICalled') {
      const text = message.params.args.map((arg) => arg.value ?? arg.description ?? '').join(' ')
      if (message.params.type === 'error') consoleErrors.push(text)
      if (message.params.type === 'warning') consoleWarnings.push(text.slice(0, 160))
    } else if (message.method === 'Log.entryAdded') {
      const entry = message.params.entry
      if (entry.level === 'error') consoleErrors.push(entry.text)
    }
  })

  await client.send('Page.enable')
  await client.send('Runtime.enable')
  await client.send('Log.enable')

  async function evaluate(expression) {
    const response = await client.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
    })
    if (response.exceptionDetails) {
      throw new Error(response.exceptionDetails.exception?.description ?? response.exceptionDetails.text)
    }
    return response.result.value
  }

  async function viewport(width, height, mobile = false) {
    await client.send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: 1,
      mobile,
    })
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
    return evaluate(`(() => {
      const node = document.querySelector(${JSON.stringify(selector)})
      if (!node) return false
      node.click()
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

  async function setSelect(selector, value) {
    return evaluate(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)})
      if (!el) return false
      el.value = ${JSON.stringify(value)}
      el.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`)
  }

  async function openDemo() {
    const isOpen = await evaluate(`document.querySelector('.v1-demo-panel')?.hasAttribute('open')`)
    if (!isOpen) {
      await click('.v1-demo-panel summary')
      await sleep(150)
    }
  }

  async function openDisplaySettings() {
    await evaluate(`(() => { const node = [...document.querySelectorAll('.v1-sidebar-desktop .v1-side-tool')].find((item) => item.tagName === 'BUTTON' && item.textContent.includes('显示设置')); node?.click(); return Boolean(node) })()`)
    await sleep(250)
  }

  async function closePopover() {
    await evaluate('document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))')
    await evaluate(`document.querySelector('.v1-topbar-title')?.click()`)
    await sleep(200)
  }

  await viewport(1440, 900, false)
  await navigate('/v1/vocabulary')
  await evaluate(`localStorage.removeItem('vm-v1-preferences-v1'); localStorage.removeItem('vm-v1-reader-device-v1'); localStorage.removeItem('vm-v1-reader-typography-v1'); const acct = localStorage.getItem('vm-v1-active-account-v1') || 'guest'; for (const key of ['vm-v1-library-v1','vm-v1-learning-v1','vm-v1-documents-v1','vm-v1-settings-v1','vm-v1-data-tasks-v1']) localStorage.removeItem(key + '::' + acct); sessionStorage.removeItem('vm-v1-documents-view-v1'); sessionStorage.removeItem('vm-v1-learning-device-v1')`)
  await navigate('/v1/vocabulary')
  await evaluate(`window.__VM_V1_TEST__?.library?.resetSeed?.()`)
  await navigate('/v1/vocabulary')

  // ---------- D1-AC-01 六项导航 / 折叠 / 持久化 ----------
  const nav = await evaluate(`[...document.querySelectorAll('.v1-nav-item')].map((node) => node.textContent.trim())`)
  record(
    'D1-AC-01 六项导航顺序正确',
    JSON.stringify(nav) === JSON.stringify(['首页', '个人词库', '单词本', '学习中心', '文档库', '系统设置']),
    nav.join(' / '),
  )
  const initialWidth = await evaluate(`document.querySelector('.v1-sidebar-desktop')?.getBoundingClientRect().width`)
  // A5.14 accepted reference: 186px expanded sidebar; replaces the provisional 196px.
  record('D1-AC-01 侧栏默认展开（A5.14）', Math.round(initialWidth) === 186, `${Math.round(initialWidth)}px`)
  await click('.v1-sidebar-desktop button[aria-label="折叠侧栏"]')
  await sleep(300)
  const collapsedWidth = await evaluate(`document.querySelector('.v1-sidebar-desktop')?.getBoundingClientRect().width`)
  record('D1-AC-01 侧栏可折叠', Math.round(collapsedWidth) <= 72, `${Math.round(collapsedWidth)}px`)

  await navigate('/v1/vocabulary')
  const persistedWidth = await evaluate(`document.querySelector('.v1-sidebar-desktop')?.getBoundingClientRect().width`)
  record('D1-AC-01 折叠偏好刷新后保留', Math.round(persistedWidth) <= 72, `${Math.round(persistedWidth)}px`)
  await click('.v1-sidebar-desktop button[aria-label="展开侧栏"]')
  await sleep(300)

  // ---------- D1-AC-02 主题 / 密度 ----------
  await openDisplaySettings()
  await clickByText('深色', '.v1-segmented button')
  await closePopover()
  const darkAttr = await evaluate(`document.documentElement.getAttribute('data-v1-theme')`)
  record('D1-AC-02 深色主题生效', darkAttr === 'dark', String(darkAttr))

  await openDisplaySettings()
  await clickByText('浅色', '.v1-segmented button')
  await closePopover()
  const lightAttr = await evaluate(`document.documentElement.getAttribute('data-v1-theme')`)
  record('D1-AC-02 浅色主题生效', lightAttr === 'light', String(lightAttr))

  await openDisplaySettings()
  await clickByText('系统', '.v1-segmented button')
  await closePopover()
  const systemTheme = await evaluate(`localStorage.getItem('vm-v1-preferences-v1')`)
  record('D1-AC-02 系统主题可保存', String(systemTheme).includes('"theme":"system"'), String(systemTheme))

  await openDisplaySettings()
  await clickByText('标准', '.v1-segmented button')
  await closePopover()
  await sleep(200)
  const standardDensity = await evaluate(`document.documentElement.getAttribute('data-v1-density')`)
  const standardRowHeight = await evaluate(`document.querySelector('.v1-table tbody tr')?.getBoundingClientRect().height`)
  record(
    'D1-AC-02 标准密度生效',
    standardDensity === 'standard' && Math.round(standardRowHeight) === 46,
    `${standardDensity} / ${Math.round(standardRowHeight)}px`,
  )

  await openDisplaySettings()
  await clickByText('宽松', '.v1-segmented button')
  await closePopover()
  await sleep(200)
  const comfortableRowHeight = await evaluate(`document.querySelector('.v1-table tbody tr')?.getBoundingClientRect().height`)
  record('D1-AC-02 宽松密度不影响词库固定 46px 行高', Math.round(comfortableRowHeight) === 46, `${Math.round(comfortableRowHeight)}px`)

  await openDisplaySettings()
  await clickByText('紧凑', '.v1-segmented button')
  await closePopover()
  await sleep(200)
  const compactDensity = await evaluate(`document.documentElement.getAttribute('data-v1-density')`)
  record('D1-AC-02 紧凑密度恢复', compactDensity === 'compact', String(compactDensity))

  // ---------- D1-AC-03 表格与 50 条分页 ----------
  const tableInfo = await evaluate(`(() => {
    const table = document.querySelector('.v1-table')
    const headers = [...document.querySelectorAll('.v1-table thead th')].map((node) => node.textContent.trim())
    const rows = [...document.querySelectorAll('.v1-table tbody tr')]
    return {
      rows: rows.length,
      headers,
      hasEmptyDefinition: Boolean(rows.find((row) => row.textContent.includes('analyze'))?.querySelector('.v1-empty-def')),
      hasDefinition: Boolean(rows[0]?.querySelector('.v1-definition')?.textContent.trim()),
    }
  })()`)
  record(
    'D1-AC-03 首屏 50 条与四业务列',
    tableInfo.rows === 50 &&
      ['词汇', '熟练度', '词性', '释义'].every((header) => tableInfo.headers.includes(header)) && tableInfo.headers.length === 5,
    `rows=${tableInfo.rows}; headers=${tableInfo.headers.join(' / ')}`,
  )
  record(
    'D1-AC-03 首条释义与空释义占位',
    tableInfo.hasDefinition && tableInfo.hasEmptyDefinition,
    `definition=${tableInfo.hasDefinition}; placeholder=${tableInfo.hasEmptyDefinition}`,
  )

  const layoutInfo = await evaluate(`(() => {
    const wrap = document.querySelector('.v1-table-wrap')
    const header = document.querySelector('.v1-table thead th')
    const footer = document.querySelector('.v1-table-foot')
    return {
      scrollable: wrap ? wrap.scrollHeight > wrap.clientHeight + 1 : false,
      stickyHeader: header ? getComputedStyle(header).position === 'sticky' : false,
      footerVisible: footer ? footer.getBoundingClientRect().bottom <= window.innerHeight + 1 : false,
    }
  })()`)
  record(
    'D1-AC-03 独立滚动表格、表头与底部分页',
    layoutInfo.scrollable && layoutInfo.stickyHeader && layoutInfo.footerVisible,
    JSON.stringify(layoutInfo),
  )

  // ---------- D1-AC-04 选择 / 排序 / 搜索 / 筛选 ----------
  await evaluate(`document.querySelectorAll('.v1-table tbody tr .v1-checkbox')[0]?.click()`)
  await evaluate(`document.querySelectorAll('.v1-table tbody tr .v1-checkbox')[1]?.click()`)
  await sleep(150)
  await click('.v1-load-more')
  await sleep(600)
  await evaluate(`document.querySelectorAll('.v1-table tbody tr .v1-checkbox')[50]?.click()`)
  await sleep(150)
  const selectedThree = await evaluate(`document.querySelector('.v1-selection-copy strong')?.textContent`)
  record('D1-AC-04 加载更多后跨批选择 3 条', String(selectedThree).includes('3'), String(selectedThree))

  await setSelect('.v1-sort-control select', 'oldest')
  await sleep(600)
  const selectedAfterSort = await evaluate(`document.querySelector('.v1-selection-copy strong')?.textContent`)
  record('D1-AC-04 排序保留选择', String(selectedAfterSort).includes('3'), String(selectedAfterSort))

  await setInput('.v1-topbar-search input', 'abandon')
  await sleep(700)
  const selectedAfterSearch = await evaluate(`document.querySelector('.v1-selection-copy strong')?.textContent ?? ''`)
  record('D1-AC-04 搜索清空选择', !selectedAfterSearch.includes('3'), selectedAfterSearch || '无选择栏')

  await setInput('.v1-search input', '')
  await sleep(500)
  await clickByText('重置')
  await sleep(600)
  await evaluate(`document.querySelectorAll('.v1-table tbody tr .v1-checkbox')[0]?.click()`)
  await evaluate(`document.querySelectorAll('.v1-table tbody tr .v1-checkbox')[1]?.click()`)
  await sleep(150)
  await setSelect('.v1-toolbar .v1-select-control:not(.v1-sort-control) select', 'v.')
  await sleep(700)
  const selectedAfterFilter = await evaluate(`document.querySelector('.v1-selection-copy strong')?.textContent ?? ''`)
  record('D1-AC-04 筛选清空选择', !selectedAfterFilter.includes('2'), selectedAfterFilter || '无选择栏')
  await clickByText('重置')
  await sleep(600)

  // ---------- D1-AC-05 抽屉 / 弹窗保留列表上下文 ----------
  await setInput('.v1-search input', 'abandon')
  await sleep(700)
  const beforeDrawer = await evaluate(`({ rows: document.querySelectorAll('.v1-table tbody tr').length, query: document.querySelector('.v1-topbar-search input')?.value, page: document.querySelector('.v1-table-foot')?.textContent })`)
  await evaluate(`document.querySelector('.v1-table tbody tr')?.click()`)
  await sleep(500)
  const drawerVisible = await evaluate(`Boolean(document.querySelector('.v1-word-drawer'))`)
  record('D1-AC-05 词汇详情抽屉打开', drawerVisible)
  await click('button[aria-label="关闭词汇详情"]')
  await sleep(300)
  const afterDrawer = await evaluate(`({ rows: document.querySelectorAll('.v1-table tbody tr').length, query: document.querySelector('.v1-search input')?.value, page: document.querySelector('.v1-table-foot')?.textContent })`)
  record(
    'D1-AC-05 关闭抽屉后搜索/列表上下文保留',
    JSON.stringify(beforeDrawer) === JSON.stringify(afterDrawer) && afterDrawer.query === 'abandon',
    `${beforeDrawer.rows} → ${afterDrawer.rows}; query=${afterDrawer.query}`,
  )

  await clickByText('重置')
  await sleep(600)
  await clickByText('添加词汇')
  await sleep(300)
  const addDialogVisible = await evaluate(`Boolean(document.querySelector('.v1-dialog'))`)
  await clickByText('取消', '.el-dialog__footer button')
  await sleep(300)
  const afterDialogRows = await evaluate(`document.querySelectorAll('.v1-table tbody tr').length`)
  record('D1-AC-05 弹窗打开/取消不重置列表', addDialogVisible && afterDialogRows === 50, `rows=${afterDialogRows}`)

  // ---------- D1-AC-06 加载 / 空态 / 无匹配 / 失败重试 ----------
  await openDemo()
  await clickByText('加载中')
  await sleep(150)
  const loadingVisible = await evaluate(`Boolean(document.querySelector('.v1-status--loading'))`)
  record('D1-AC-06 加载中状态可见', loadingVisible)
  await sleep(1500)

  await openDemo()
  await clickByText('真实空态')
  await sleep(500)
  record('D1-AC-06 真实空态可见', await evaluate(`Boolean(document.querySelector('.v1-status--empty'))`))

  await openDemo()
  await clickByText('无匹配')
  await sleep(600)
  record('D1-AC-06 无匹配状态可见', await evaluate(`Boolean(document.querySelector('.v1-status--no-match'))`))

  await openDemo()
  await clickByText('正常数据')
  await sleep(600)
  await openDemo()
  await clickByText('加载失败')
  await sleep(500)
  record('D1-AC-06 失败状态可见', await evaluate(`Boolean(document.querySelector('.v1-status--error'))`))
  await click('.v1-status--error button')
  await sleep(1000)
  const recoveredRows = await evaluate(`document.querySelectorAll('.v1-table tbody tr').length`)
  record('D1-AC-06 失败后重试恢复', recoveredRows === 50, `rows=${recoveredRows}`)

  // ---------- D1-AC-07 批量部分成功 ----------
  await openDemo()
  await clickByText('选中 5 条（批量演示）')
  await sleep(400)
  const selectionBeforeBatch = await evaluate(`document.querySelector('.v1-selection-copy strong')?.textContent ?? ''`)
  record('D1-AC-07 批量演示前选中 5 条', selectionBeforeBatch.includes('5'), selectionBeforeBatch)
  await evaluate(`document.querySelector('.v1-selection-bar .v1-button--primary')?.click()`)
  await sleep(300)
  const batchConfigure = await evaluate(`document.body.innerText.includes('开始后 ID 集合与目标单词本会冻结')`)
  record('D1-AC-07 批量先确认目标与冻结提示', batchConfigure)
  await clickByText('确认并开始', '.el-dialog__footer button')
  await sleep(1000)
  const batchCounts = await evaluate(`document.querySelector('.v1-batch-counts')?.textContent.replace(/\\s+/g, ' ')`)
  record(
    'D1-AC-07 批量实际结果计入重复跳过',
    String(batchCounts).includes('成功 3') && String(batchCounts).includes('失败 0') && String(batchCounts).includes('跳过 2'),
    String(batchCounts),
  )
  const retryVisible = await evaluate(`[...document.querySelectorAll('.el-dialog__footer button')].some((node) => node.textContent.includes('仅重试失败项') && node.offsetParent !== null)`)
  record('D1-AC-07 无失败时不显示失败重试', !retryVisible)
  await clickByText('关闭', '.el-dialog__footer button')
  await sleep(300)

  // ---------- D1-AC-08 任务抽屉框架 ----------
  // D4 起任务中心改为共享文档任务；用测试桥创建确定性运行中任务，继续验证分离与未知进度。
  await evaluate(`(() => {
    const b = window.__VM_V1_TEST__
    if (!b?.documents) return false
    b.documents.setAutoAdvance(false)
    const r = b.documents.executeImport(
      b.documents.planImport([{ name: 'D1-task-frame.txt', kind: 'txt', sizeBytes: 400, text: 'A resilient reader should verify evidence.' }], null),
      [{ action: 'import' }],
      null,
    )
    b.documents.advanceTasks()
    return r.createdDocumentIds.length > 0
  })()`)
  await click('.v1-task-entry')
  await sleep(400)
  const taskInfo = await evaluate(`({
    visible: Boolean(document.querySelector('.v1-task-drawer')),
    summary: document.querySelector('.v1-task-summary')?.textContent.replace(/\\s+/g, ' '),
    tabs: [...document.querySelectorAll('.v1-task-tabs button')].map((node) => node.textContent.trim()),
    indeterminate: Boolean(document.querySelector('.v1-progress--indeterminate')),
  })`)
  record(
    'D1-AC-08 任务抽屉、运行/未读分离、未知进度',
    taskInfo.visible &&
      String(taskInfo.summary).includes('1 运行中') &&
      String(taskInfo.summary).includes('未读') &&
      taskInfo.tabs.length === 4 &&
      taskInfo.indeterminate,
    `${taskInfo.summary}; tabs=${taskInfo.tabs.join('/')}`,
  )
  await click('button[aria-label="关闭任务中心"]')
  await sleep(300)

  // ---------- D1-AC-09 视口、键盘基础可达 ----------
  const focusableRow = await evaluate(`(() => {
    const row = document.querySelector('.v1-table tbody tr')
    if (!row) return false
    row.focus()
    return document.activeElement === row && row.tabIndex === 0
  })()`)
  record('D1-AC-09 表格行可聚焦', focusableRow)

  await evaluate(`(() => {
    const row = document.querySelector('.v1-table tbody tr')
    if (!row) return false
    row.focus()
    row.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    return true
  })()`)
  await sleep(500)
  const keyboardDrawer = await evaluate(`Boolean(document.querySelector('.v1-word-drawer'))`)
  record('D1-AC-09 键盘 Enter 打开详情', keyboardDrawer)
  await click('button[aria-label="关闭词汇详情"]')
  await sleep(300)

  await viewport(1280, 800, false)
  await navigate('/v1/vocabulary')
  const visible1280 = await evaluate(`(() => { const wrap = document.querySelector('.v1-table-wrap'); const rows = [...document.querySelectorAll('.v1-library-table tbody tr')]; const box = wrap.getBoundingClientRect(); return { loaded: rows.length, visible: rows.filter((row) => row.getBoundingClientRect().bottom <= box.bottom + 1).length } })()`)
  record('D1-AC-09 1280×800 可见至少 12 个完整词汇行且无分页', visible1280.loaded === 50 && visible1280.visible >= 12, JSON.stringify(visible1280))

  await viewport(390, 844, true)
  await navigate('/v1/vocabulary')
  const mobile = await evaluate(`({
    sidebarHidden: getComputedStyle(document.querySelector('.v1-sidebar-desktop')).display === 'none',
    menuVisible: getComputedStyle(document.querySelector('.v1-mobile-menu')).display !== 'none',
    noHorizontalPageOverflow: document.documentElement.scrollWidth <= window.innerWidth + 1,
  })`)
  record('D1-AC-09 390 窄屏基础布局', mobile.sidebarHidden && mobile.menuVisible && mobile.noHorizontalPageOverflow, JSON.stringify(mobile))
  await click('.v1-mobile-menu')
  await sleep(300)
  const mobileNavCount = await evaluate(`document.querySelectorAll('.v1-mobile-nav-drawer .v1-nav-item').length`)
  record('D1-AC-09 窄屏导航层可用', mobileNavCount === 6, `nav=${mobileNavCount}`)

  // V1 dark → V0.9：确认 V1 作用域属性被清理，旧应用未被 V1 主题污染
  await viewport(1440, 900, false)
  await openDisplaySettings()
  await clickByText('深色', '.v1-segmented button')
  await closePopover()
  await navigate('/home')
  const cleanup = await evaluate(`({
    v1Active: document.documentElement.hasAttribute('data-v1-active'),
    v1Theme: document.documentElement.hasAttribute('data-v1-theme'),
    darkClass: document.documentElement.classList.contains('dark'),
    oldShell: Boolean(document.querySelector('.vm-shell')),
  })`)
  record(
    'V0.9 回归：离开 V1 后主题作用域清理',
    !cleanup.v1Active && !cleanup.v1Theme && !cleanup.darkClass && cleanup.oldShell,
    JSON.stringify(cleanup),
  )

  await viewport(1440, 900, false)
  await evaluate(`localStorage.removeItem('vm-v1-preferences-v1')`)
  await navigate('/v1/vocabulary')

  record('D1 控制台错误', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '))
  record('D1 控制台警告', consoleWarnings.length === 0, consoleWarnings.slice(0, 3).join(' | '))

  const failed = results.filter((result) => !result.pass)
  console.log('\n================ D1 结果汇总 ================')
  console.log(`总计 ${results.length} 项，通过 ${results.length - failed.length} 项，失败 ${failed.length} 项`)
  if (failed.length) {
    console.log('失败项：')
    failed.forEach((result) => console.log(`- ${result.name}: ${result.detail}`))
  }
  await writeFile(join(SHOT_DIR, 'd1-smoke-result.json'), JSON.stringify(results, null, 2))
  client.close()
  process.exit(failed.length ? 1 : 0)
}

main().catch((error) => {
  console.error('D1 SMOKE ERROR:', error)
  process.exit(1)
})
