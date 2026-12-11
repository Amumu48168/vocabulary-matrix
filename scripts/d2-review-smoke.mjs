/**
 * D2 定向修复复核测试。
 * 覆盖：系统释义保护、批量一致性、批量删除、笔记/发音/短语例句、回收站失败重试与批量操作。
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

class Cdp {
  constructor(url) { this.url = url; this.id = 0; this.pending = new Map(); this.listeners = new Set() }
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
      } else {
        for (const listener of this.listeners) listener(message)
      }
    }
    await new Promise((resolve, reject) => { this.ws.onopen = resolve; this.ws.onerror = () => reject(new Error('CDP 连接失败')) })
  }
  send(method, params = {}) {
    const id = ++this.id
    return new Promise((resolve, reject) => { this.pending.set(id, { resolve, reject }); this.ws.send(JSON.stringify({ id, method, params })) })
  }
  on(listener) { this.listeners.add(listener) }
  close() { this.ws?.close() }
}

async function main() {
  const targets = await (await fetch(`${CDP_URL}/json/list`)).json()
  const page = targets.find((target) => target.type === 'page')
  if (!page) throw new Error('没有找到 Chrome page target')
  const client = new Cdp(page.webSocketDebuggerUrl)
  await client.open()
  await client.send('Page.enable')
  await client.send('Runtime.enable')
  await client.send('Network.enable')
  await client.send('Network.setCacheDisabled', { cacheDisabled: true })
  await mkdir(OUT_DIR, { recursive: true })
  const consoleErrors = []
  client.on((message) => {
    if (message.method === 'Runtime.exceptionThrown') {
      consoleErrors.push(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text)
    } else if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
      consoleErrors.push(message.params.args.map((arg) => arg.value ?? arg.description ?? '').join(' '))
    }
  })

  async function evaluate(expression) {
    const response = await client.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    if (response.exceptionDetails) throw new Error(response.exceptionDetails.exception?.description ?? response.exceptionDetails.text)
    return response.result.value
  }
  async function viewport(width, height, mobile = false) {
    await client.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile })
    await sleep(200)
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
    await sleep(800)
  }
  async function click(selector) {
    return evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.click(); return true })()`)
  }
  async function clickByText(text, selector = 'button') {
    return evaluate(`(() => {
      const target = [...document.querySelectorAll(${JSON.stringify(selector)})]
        .find((node) => (node.textContent || '').replace(/\s+/g, ' ').includes(${JSON.stringify(text)}))
      if (!target) return false
      target.click()
      return true
    })()`)
  }
  async function clickVisibleText(text, selector = 'button') {
    return evaluate(`(() => {
      const target = [...document.querySelectorAll(${JSON.stringify(selector)})]
        .filter((node) => node.offsetParent !== null && node.getClientRects().length)
        .find((node) => (node.textContent || '').replace(/\s+/g, ' ').includes(${JSON.stringify(text)}))
      if (!target) return false
      target.click()
      return true
    })()`)
  }
  async function clickIn(containerSelector, text, selector = 'button') {
    return evaluate(`(() => {
      for (const container of [...document.querySelectorAll(${JSON.stringify(containerSelector)})]) {
        if (!(container.textContent || '').includes(${JSON.stringify(text)})) continue
        const buttons = [...container.querySelectorAll(${JSON.stringify(selector)})]
        const target = buttons.find((node) => (node.textContent || '').replace(/\s+/g, ' ').includes(${JSON.stringify(text)})) || buttons[buttons.length - 1]
        if (target) { target.click(); return true }
      }
      return false
    })()`)
  }
  async function clickExactInRow(containerSelector, text, buttonText) {
    return evaluate(`(() => {
      const container = [...document.querySelectorAll(${JSON.stringify(containerSelector)})]
        .find((node) => (node.textContent || '').includes(${JSON.stringify(text)}))
      if (!container) return false
      const target = [...container.querySelectorAll('button')]
        .find((node) => node.textContent.trim() === ${JSON.stringify(buttonText)})
      if (!target) return false
      target.click()
      return true
    })()`)
  }
  async function visibleDialogText() {
    return evaluate(`[...document.querySelectorAll('.el-dialog')].filter((node) => node.offsetParent !== null).map((node) => node.innerText).join('\\n')`)
  }
  async function setInput(selector, value) {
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
      const el = [...document.querySelectorAll(${JSON.stringify(selector)})].find((node) => node.offsetParent !== null && node.getClientRects().length)
      if (!el) return false
      el.value = ${JSON.stringify(value)}
      el.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`)
  }
  async function typeVisibleTextarea(value) {
    const focused = await evaluate(`(() => {
      const el = [...document.querySelectorAll('.el-dialog textarea')].find((node) => node.offsetParent !== null && node.getClientRects().length)
      if (!el) return false
      el.focus()
      el.select()
      return true
    })()`)
    if (!focused) return false
    await client.send('Input.insertText', { text: value })
    await sleep(80)
    return true
  }
  async function clickConfirm(label) {
    return clickByText(label, '.el-message-box__btns button')
  }
  async function clickSidebar(label) {
    return clickByText(label, '.v1-nav-item')
  }
  async function openWord(term) {
    return evaluate(`(() => {
      const row = [...document.querySelectorAll('.v1-table tbody tr')]
        .find((item) => (item.textContent || '').includes(${JSON.stringify(term)}))
      if (!row) return false
      row.click()
      return true
    })()`)
  }
  async function selectRows(count) {
    return evaluate(`(() => {
      const boxes = [...document.querySelectorAll('.v1-table tbody tr .v1-checkbox')].slice(0, ${count})
      boxes.forEach((box) => box.click())
      return boxes.length
    })()`)
  }

  await viewport(1440, 900, false)
  await navigate('/v1/vocabulary')
  await evaluate(`const acct = localStorage.getItem('vm-v1-active-account-v1') || 'guest'; for (const key of ['vm-v1-library-v1','vm-v1-learning-v1','vm-v1-documents-v1','vm-v1-settings-v1','vm-v1-data-tasks-v1']) localStorage.removeItem(key + '::' + acct); sessionStorage.removeItem('vm-v1-documents-view-v1'); sessionStorage.removeItem('vm-v1-learning-device-v1')`)
  await navigate('/v1/vocabulary')

  // ---------- 1. 系统释义保护与展开目标 ----------
  await openWord('ambiguous')
  await sleep(450)
  const initialExpansion = await evaluate(`({
    expanded: document.querySelector('.v1-definition-item.is-expanded .v1-definition-summary')?.getAttribute('aria-expanded') ?? '',
    firstExpanded: document.querySelector('.v1-definition-item')?.classList.contains('is-expanded'),
    systemBadges: document.querySelectorAll('.v1-definition-badge.system').length,
    firstText: document.querySelector('.v1-definition-item .v1-definition-body > .v1-definition-text')?.textContent ?? '',
    firstPos: document.querySelector('.v1-definition-item .v1-definition-pos')?.textContent?.trim() ?? '',
    firstSource: document.querySelector('.v1-definition-item .v1-definition-source')?.textContent ?? '',
    editButtonsInFirst: [...document.querySelectorAll('.v1-definition-item:first-child .v1-definition-body button')].filter((node) => node.textContent.trim() === '编辑').length,
  })`)
  record('D2R：首次展开第一条有效释义', initialExpansion.firstExpanded && initialExpansion.expanded === 'true', JSON.stringify(initialExpansion))
  record('D2R：系统释义标识且无直接编辑按钮', initialExpansion.systemBadges >= 1 && initialExpansion.editButtonsInFirst === 0)
  await clickIn('.v1-definition-item', '复制编辑', 'button')
  await sleep(300)
  const copyDialog = await evaluate(`({
    title: document.querySelector('.el-dialog__title')?.textContent ?? '',
    snapshot: document.querySelector('.v1-source-snapshot')?.textContent ?? '',
    directEdit: [...document.querySelectorAll('.el-dialog__footer button')].some((node) => node.textContent.trim() === '保存（模拟）'),
  })`)
  record('D2R：复制编辑显示原始来源快照', copyDialog.title.includes('复制') && copyDialog.snapshot.includes('来源快照') && !copyDialog.directEdit)
  await typeVisibleTextarea('D2R 系统释义副本')
  await clickVisibleText('复制并保存（模拟）')
  await sleep(500)
  const afterCopy = await evaluate(`({
    expandedText: document.querySelector('.v1-definition-item.is-expanded .v1-definition-body > .v1-definition-text')?.textContent ?? '',
    firstText: document.querySelector('.v1-definition-item:first-child .v1-definition-body > .v1-definition-text')?.textContent ?? '',
    expandedPos: document.querySelector('.v1-definition-item.is-expanded .v1-definition-pos')?.textContent?.trim() ?? '',
    firstPos: document.querySelector('.v1-definition-item:first-child .v1-definition-pos')?.textContent?.trim() ?? '',
    firstSource: document.querySelector('.v1-definition-item:first-child .v1-definition-source')?.textContent ?? '',
    manualBadges: document.querySelectorAll('.v1-definition-badge:not(.system):not(.first)').length,
  })`)
  record(
    'D2R：复制生成新条目且原系统释义/来源不变',
    afterCopy.expandedText.includes('D2R 系统释义副本') &&
      afterCopy.firstText === initialExpansion.firstText &&
      afterCopy.firstSource === initialExpansion.firstSource &&
      afterCopy.manualBadges >= 1 &&
      initialExpansion.firstText.length > 0 &&
      initialExpansion.firstSource.length > 0 &&
      initialExpansion.firstPos === '词性：adj.' &&
      afterCopy.firstPos === initialExpansion.firstPos &&
      afterCopy.expandedPos === initialExpansion.firstPos,
    JSON.stringify(afterCopy),
  )

  // ---------- 2. 分类笔记 / 发音 / 短语与例句编辑 ----------
  await clickVisibleText('添加笔记')
  await sleep(250)
  await setSelect('.el-dialog select', '辨析')
  await typeVisibleTextarea('D2R 分类笔记内容')
  await clickVisibleText('保存（模拟）')
  await sleep(350)
  const noteAdded = await evaluate(`({
    count: document.querySelectorAll('[data-section="notes"] .v1-child-list li').length,
    category: document.querySelector('[data-section="notes"] .v1-note-category')?.textContent ?? '',
  })`)
  record('D2R：多条分类笔记', noteAdded.count >= 1 && noteAdded.category.includes('辨析'), JSON.stringify(noteAdded))
  await clickIn('[data-section="notes"] .v1-child-list li', '编辑', 'button')
  await sleep(250)
  await typeVisibleTextarea('D2R 分类笔记已编辑')
  await clickVisibleText('保存（模拟）')
  await sleep(350)
  record('D2R：笔记可编辑', (await evaluate(`document.querySelector('[data-section="notes"] .v1-child-list')?.innerText || ''`)).includes('已编辑'))
  await clickIn('[data-section="notes"] .v1-child-list li', '删除', 'button')
  await sleep(250)
  await clickConfirm('删除')
  await sleep(350)
  record('D2R：笔记进入子内容回收', (await evaluate(`document.querySelector('.v1-child-trash-list')?.innerText || ''`)).includes('笔记'))
  await evaluate(`(() => {
    const item = [...document.querySelectorAll('.v1-child-trash-list li')].find((node) => (node.textContent || '').includes('笔记'))
    item?.querySelector('.v1-text-button')?.click()
  })()`)
  await sleep(350)
  record('D2R：笔记可恢复', (await evaluate(`document.querySelector('[data-section="notes"] .v1-child-list')?.innerText || ''`)).includes('已编辑'))

  await clickVisibleText('添加模拟发音')
  await sleep(250)
  await setInput('.el-dialog input', 'D2R 模拟发音（无音频）')
  await clickVisibleText('保存（模拟）')
  await sleep(350)
  const pronunciationInfo = await evaluate(`({
    list: document.querySelector('[data-section="pronunciations"] .v1-child-list')?.innerText || '',
    header: document.querySelector('.v1-drawer-head')?.innerText || '',
  })`)
  record(
    'D2R：发音管理不使用伪造音标',
    pronunciationInfo.list.includes('模拟发音') && !pronunciationInfo.header.includes('/ambiguous/'),
    JSON.stringify(pronunciationInfo),
  )
  await clickIn('[data-section="pronunciations"] .v1-child-list li', '删除', 'button')
  await sleep(250)
  await clickConfirm('删除')
  await sleep(350)
  await evaluate(`(() => {
    const item = [...document.querySelectorAll('.v1-child-trash-list li')].find((node) => (node.textContent || '').includes('发音'))
    item?.querySelector('.v1-text-button')?.click()
  })()`)
  await sleep(300)
  record('D2R：发音条目可删除/恢复', (await evaluate(`document.querySelector('[data-section="pronunciations"] .v1-child-list')?.innerText || ''`)).includes('模拟发音'))

  await clickExactInRow('.v1-child-list li', 'in context', '编辑')
  await sleep(250)
  await setInput('.el-dialog input', 'D2R edited phrase')
  await clickVisibleText('保存（模拟）')
  await sleep(350)
  record('D2R：短语可编辑', (await evaluate(`document.body.innerText.includes('D2R edited phrase')`)))
  await clickExactInRow('.v1-child-list li', 'simulated example', '编辑')
  await sleep(250)
  await typeVisibleTextarea('D2R edited example sentence.')
  await clickVisibleText('保存（模拟）')
  await sleep(350)
  record('D2R：例句可编辑', (await evaluate(`document.body.innerText.includes('D2R edited example sentence.')`)))
  await click('button[aria-label="关闭词汇详情"]')
  await sleep(300)

  // ---------- 3. 批量加入：非5条、实际计数、重复跳过、不同目标 ----------
  const selected = await selectRows(3)
  await sleep(350)
  record('D2R：批量选择非 5 条', selected === 3, `selected=${selected}`)
  await clickByText('批量加入单词本', '.v1-selection-bar button')
  await sleep(300)
  const configure = await evaluate(`({
    text: [...document.querySelectorAll('.el-dialog')].filter((node) => node.offsetParent !== null).map((node) => node.innerText).join('\\n'),
    hasResult: Boolean(document.querySelector('.v1-batch-counts')),
  })`)
  record('D2R：批量开始前显示所选数量且不执行', configure.text.includes('已选择 3 项') && !configure.hasResult)
  await clickVisibleText('确认并开始')
  await sleep(750)
  const batchAcademic = await evaluate(`document.querySelector('.v1-batch-counts')?.textContent.replace(/\\s+/g, ' ') || ''`)
  record('D2R：批量按实际 store 计入成功/重复跳过', batchAcademic.includes('成功 2') && batchAcademic.includes('跳过 1') && batchAcademic.includes('失败 0'), batchAcademic)
  await clickVisibleText('关闭')
  await sleep(250)
  await clickByText('清除选择', '.v1-selection-bar button')
  await sleep(250)
  await selectRows(1)
  await sleep(250)
  await clickByText('批量加入单词本', '.v1-selection-bar button')
  await sleep(250)
  await setSelect('.v1-batch-target select', 'v1-nb-business')
  await clickVisibleText('确认并开始')
  await sleep(650)
  const batchBusiness = await evaluate(`document.querySelector('.v1-batch-counts')?.textContent.replace(/\\s+/g, ' ') || ''`)
  record('D2R：批量可选择不同目标', batchBusiness.includes('成功 1') && batchBusiness.includes('失败 0'), batchBusiness)
  await clickVisibleText('关闭')
  await sleep(250)
  await clickByText('清除选择', '.v1-selection-bar button')
  await sleep(250)
  await selectRows(2)
  await sleep(250)
  await clickByText('批量加入单词本', '.v1-selection-bar button')
  await sleep(250)
  await evaluate(`document.querySelector('.v1-dialog .v1-inline-check input')?.click()`)
  await clickVisibleText('确认并开始')
  await sleep(650)
  const invalidTarget = await evaluate(`document.querySelector('.v1-batch-counts')?.textContent.replace(/\\s+/g, ' ') || ''`)
  record('D2R：目标失效不写入并计入失败', invalidTarget.includes('失败 2') && invalidTarget.includes('成功 0'), invalidTarget)
  await clickVisibleText('仅重试失败项')
  await sleep(650)
  const retryInvalidTarget = await evaluate(`document.querySelector('.v1-batch-counts')?.textContent.replace(/\\s+/g, ' ') || ''`)
  record('D2R：失败重试沿用冻结目标且不回滚', retryInvalidTarget.includes('失败 2'), retryInvalidTarget)
  await clickVisibleText('关闭')
  await sleep(250)
  await clickByText('清除选择', '.v1-selection-bar button')
  await sleep(250)

  // ---------- 4. 批量删除 ----------
  const beforeDelete = await evaluate(`Number(document.querySelector('.v1-page-count')?.textContent || 0)`)
  await selectRows(2)
  await sleep(250)
  await clickByText('批量删除', '.v1-selection-bar button')
  await sleep(300)
  const deleteConfirm = await visibleDialogText()
  record('D2R：批量删除先确认并展示数量', deleteConfirm.includes('确认批量删除') && deleteConfirm.includes('2 条词汇'))
  await clickVisibleText('确认批量删除')
  await sleep(650)
  const deleteResult = (await visibleDialogText()).replace(/\s+/g, ' ')
  const afterDelete = await evaluate(`Number(document.querySelector('.v1-page-count')?.textContent || 0)`)
  record('D2R：批量删除逐项执行并更新计数', deleteResult.includes('已移入回收站 2') && afterDelete === beforeDelete - 2, `${deleteResult}; ${beforeDelete}→${afterDelete}`)
  await clickVisibleText('关闭')
  await sleep(250)

  // ---------- 5. 回收站失败/重试与批量操作 ----------
  await clickByText('词汇回收站', '.v1-page-actions button')
  await sleep(600)
  await click('details.v1-trash-debug summary')
  await sleep(150)
  await clickByText('模拟加载失败', 'button')
  await sleep(500)
  record('D2R：词汇回收站独立加载失败', await evaluate(`Boolean(document.querySelector('.v1-status--error'))`))
  await clickByText('重新加载', '.v1-status--error button')
  await sleep(500)
  record('D2R：词汇回收站独立重试恢复', await evaluate(`document.querySelectorAll('.v1-trash-row').length`) >= 2)
  await evaluate(`[...document.querySelectorAll('.v1-trash-row .v1-inline-check input')].slice(0, 2).forEach((el) => el.click())`)
  await sleep(200)
  await clickByText('批量恢复', '.v1-trash-toolbar button')
  await sleep(250)
  await clickConfirm('恢复')
  await sleep(500)
  const wordTrashCounts = await evaluate(`document.querySelector('.v1-batch-counts')?.textContent.replace(/\\s+/g, ' ') || ''`)
  record('D2R：词汇回收站批量恢复逐项计数', wordTrashCounts.includes('成功'), wordTrashCounts)
  const remainingWordTrash = await evaluate(`document.querySelectorAll('.v1-trash-row').length`)
  if (remainingWordTrash > 0) {
    await evaluate(`[...document.querySelectorAll('.v1-trash-row .v1-inline-check input')].forEach((el) => el.click())`)
    await sleep(200)
    await clickByText('批量永久删除', '.v1-trash-toolbar button')
    await sleep(250)
    await clickConfirm('永久删除')
    await sleep(500)
    const permanentTrashCounts = await evaluate(`document.querySelector('.v1-batch-counts')?.textContent.replace(/\\s+/g, ' ') || ''`)
    record('D2R：词汇回收站批量永久删除', permanentTrashCounts.includes(`${remainingWordTrash} 成功`), permanentTrashCounts)
  }

  await clickByText('单词本回收站', '.v1-page-actions button')
  await sleep(300)
  // 从个人词库进入单词本回收站没有直接入口，改由侧栏。
  await clickSidebar('单词本')
  await sleep(300)
  await clickByText('单词本回收站')
  await sleep(600)
  await click('details.v1-trash-debug summary')
  await sleep(150)
  await clickByText('模拟加载失败', 'button')
  await sleep(500)
  record('D2R：单词本回收站独立加载失败', await evaluate(`Boolean(document.querySelector('.v1-status--error'))`))
  await clickByText('重新加载', '.v1-status--error button')
  await sleep(500)
  record('D2R：单词本回收站独立重试恢复', await evaluate(`document.querySelectorAll('.v1-trash-row').length`) >= 1)
  await evaluate(`[...document.querySelectorAll('.v1-trash-row .v1-inline-check input')].forEach((el) => el.click())`)
  await sleep(200)
  await clickByText('批量恢复', '.v1-trash-toolbar button')
  await sleep(250)
  await clickConfirm('恢复')
  await sleep(500)
  const notebookTrashCounts = await evaluate(`document.querySelector('.v1-batch-counts')?.textContent.replace(/\\s+/g, ' ') || ''`)
  record('D2R：单词本回收站批量恢复逐项计数', notebookTrashCounts.includes('成功'), notebookTrashCounts)

  record('D2R 控制台错误', consoleErrors.length === 0, consoleErrors.slice(0, 2).join(' | '))
  await writeFile(join(OUT_DIR, 'd2-review-result.json'), JSON.stringify(results, null, 2))
  const failed = results.filter((result) => !result.pass)
  console.log('\n============ D2 定向修复结果 ============')
  console.log(`总计 ${results.length} 项，通过 ${results.length - failed.length} 项，失败 ${failed.length} 项`)
  failed.forEach((result) => console.log(`- ${result.name}: ${result.detail}`))
  client.close()
  process.exit(failed.length ? 1 : 0)
}

main().catch((error) => {
  console.error('D2 REVIEW ERROR:', error)
  process.exit(1)
})
