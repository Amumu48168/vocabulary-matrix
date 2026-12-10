/**
 * D2 实际截图（脱敏模拟数据）。
 * 前置：dev server + Chrome --remote-debugging-port=9222
 * 使用：node scripts/capture-d2-screenshots.mjs
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const BASE_URL = process.env.BASE_URL ?? 'http://127.0.0.1:5173'
const CDP_URL = process.env.CDP_URL ?? 'http://127.0.0.1:9222'
const OUT_DIR = 'docs/v1/screenshots/d2'
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

class Cdp {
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
      } else {
        for (const listener of this.listeners) listener(message)
      }
    }
    await new Promise((resolve, reject) => {
      this.ws.onopen = resolve
      this.ws.onerror = () => reject(new Error('CDP 连接失败'))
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
  if (!page) throw new Error('没有找到 Chrome page target')
  const client = new Cdp(page.webSocketDebuggerUrl)
  await client.open()
  await client.send('Page.enable')
  await client.send('Runtime.enable')
  await client.send('Network.enable')
  await client.send('Network.setCacheDisabled', { cacheDisabled: true })
  await mkdir(OUT_DIR, { recursive: true })

  async function evaluate(expression) {
    const response = await client.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    if (response.exceptionDetails) throw new Error(response.exceptionDetails.exception?.description ?? response.exceptionDetails.text)
    return response.result.value
  }
  async function viewport(width, height, mobile = false) {
    await client.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile })
    await sleep(250)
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
    await sleep(1000)
  }
  async function shot(name) {
    const response = await client.send('Page.captureScreenshot', { format: 'png' })
    await writeFile(join(OUT_DIR, name), Buffer.from(response.data, 'base64'))
    console.log('captured', name)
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
  await shot('d2-vocabulary.png')

  await clickByText('添加词汇', '.v1-page-actions button')
  await sleep(250)
  await setInput('.v1-add-query input', 'candidate')
  await clickVisibleText('模拟查询')
  await sleep(550)
  await shot('d2-add-flow.png')
  await clickVisibleText('取消')
  await sleep(250)

  await openWord('ambiguous')
  await sleep(500)
  await evaluate(`document.querySelector('.v1-source-list summary')?.click()`)
  await sleep(250)
  await shot('d2-word-detail.png')
  await click('button[aria-label="关闭词汇详情"]')
  await sleep(300)

  await navigate('/v1/notebooks')
  await shot('d2-notebooks.png')
  await navigate('/v1/notebooks/v1-nb-academic')
  await shot('d2-notebook-detail.png')
  await navigate('/v1/vocabulary/trash')
  await shot('d2-word-trash.png')
  await navigate('/v1/notebooks/trash')
  await shot('d2-notebook-trash.png')

  await navigate('/v1/vocabulary')
  await evaluate(`document.querySelector('.v1-sidebar-desktop .v1-side-tool')?.click()`)
  await sleep(200)
  await clickVisibleText('宽松', '.v1-segmented button')
  await click('.v1-page-head')
  await sleep(500)
  await shot('d2-comfortable-actions.png')

  await viewport(390, 844, true)
  await navigate('/v1/vocabulary')
  await shot('d2-mobile-pagination.png')
  await viewport(1440, 900, false)
  await sleep(300)

  // 恢复冲突：先创建与回收站同名的活动词汇，再恢复旧身份。
  await navigate('/v1/vocabulary')
  await clickByText('添加词汇', '.v1-page-actions button')
  await sleep(250)
  await setInput('.v1-add-query input', 'obsolete')
  await clickVisibleText('模拟查询')
  await sleep(500)
  await clickVisibleText('保存（模拟）')
  await sleep(350)
  await clickVisibleText('仍然新建（新身份）')
  await sleep(750)
  await clickByText('词汇回收站')
  await sleep(500)
  await evaluate(`(() => {
    const row = [...document.querySelectorAll('.v1-trash-row')].find((item) => (item.textContent || '').includes('obsolete'))
    row?.querySelector('.v1-button--secondary')?.click()
  })()`)
  await sleep(500)
  await shot('d2-conflict.png')

  // 系统释义复制编辑：原始快照可见，原系统条目只读。
  await navigate('/v1/vocabulary')
  await openWord('ambiguous')
  await sleep(500)
  await clickByText('复制编辑', '.v1-definition-item button')
  await sleep(300)
  await shot('d2-definition-protection.png')
  await clickVisibleText('取消')
  await click('button[aria-label="关闭词汇详情"]')
  await sleep(250)

  // 分类笔记与发音管理。
  await navigate('/v1/vocabulary')
  await openWord('adequate')
  await sleep(450)
  await evaluate(`document.querySelector('[data-section="notes"]')?.scrollIntoView({ block: 'center' })`)
  await sleep(350)
  await shot('d2-notes-pronunciation.png')
  await click('button[aria-label="关闭词汇详情"]')
  await sleep(250)

  // 批量加入：确认前与冻结 ID/目标后的实际结果。
  await navigate('/v1/vocabulary')
  await selectRows(3)
  await sleep(300)
  await clickByText('批量加入笔记本', '.v1-selection-bar button')
  await sleep(300)
  await shot('d2-batch-configure.png')
  await clickVisibleText('确认并开始')
  await sleep(750)
  await shot('d2-batch-result.png')
  await clickVisibleText('关闭')
  await sleep(250)
  await clickByText('清除选择', '.v1-selection-bar button')
  await sleep(250)

  // 批量删除：确认与逐项结果。
  await selectRows(2)
  await sleep(300)
  await clickByText('批量删除', '.v1-selection-bar button')
  await sleep(300)
  await shot('d2-batch-delete-confirm.png')
  await clickVisibleText('确认批量删除')
  await sleep(650)
  await shot('d2-batch-delete-result.png')
  await clickVisibleText('关闭')
  await sleep(250)

  // 回收站独立失败态与重试入口。
  await navigate('/v1/vocabulary/trash')
  await sleep(500)
  await click('details.v1-trash-debug summary')
  await sleep(150)
  await clickByText('模拟加载失败', 'button')
  await sleep(500)
  await shot('d2-trash-retry.png')

  console.log('done ->', OUT_DIR)
  client.close()
}

main().catch((error) => {
  console.error('D2 SCREENSHOT ERROR:', error)
  process.exit(1)
})
