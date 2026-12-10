/**
 * Vocabulary Matrix V1.0 · D1 原型截图
 *
 * 前置：dev server + Chrome --remote-debugging-port=9222
 * 用法：node scripts/capture-d1-screenshots.mjs
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const BASE_URL = process.env.BASE_URL ?? 'http://127.0.0.1:5173'
const CDP_URL = process.env.CDP_URL ?? 'http://127.0.0.1:9222'
const OUT_DIR = process.env.D1_SHOT_DIR ?? 'docs/v1/screenshots'
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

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
}

async function main() {
  const targets = await (await fetch(`${CDP_URL}/json/list`)).json()
  const page = targets.find((target) => target.type === 'page')
  if (!page) throw new Error('没有找到可用的 Chrome 页面')

  const client = new CdpClient(page.webSocketDebuggerUrl)
  await client.open()
  await client.send('Page.enable')
  await client.send('Runtime.enable')
  await mkdir(OUT_DIR, { recursive: true })

  async function evaluate(expression) {
    const result = await client.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
    })
    if (result.exceptionDetails) {
      throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text)
    }
    return result.result?.value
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
    await sleep(1000)
  }

  async function capture(name) {
    const { data } = await client.send('Page.captureScreenshot', { format: 'png' })
    await writeFile(join(OUT_DIR, `${name}.png`), Buffer.from(data, 'base64'))
    console.log(`captured ${name}.png`)
  }

  async function clickText(text, selector = 'button') {
    const encodedText = JSON.stringify(text)
    const encodedSelector = JSON.stringify(selector)
    const ok = await evaluate(`(() => {
      const nodes = [...document.querySelectorAll(${encodedSelector})]
      const target = nodes.find((node) => (node.textContent || '').replace(/\s+/g, ' ').includes(${encodedText}))
      if (!target) return false
      target.click()
      return true
    })()`)
    if (!ok) throw new Error(`找不到按钮：${text}`)
  }

  async function closePopovers() {
    await evaluate(`document.querySelector('.v1-page-head')?.click()`)
    await sleep(250)
  }

  async function openDisplaySettings() {
    await evaluate(`document.querySelector('.v1-sidebar-desktop .v1-side-tool')?.click()`)
    await sleep(300)
  }

  async function setTheme(label) {
    await openDisplaySettings()
    await clickText(label, '.v1-segmented button')
    await closePopovers()
    await sleep(300)
  }

  async function setDensity(label) {
    await openDisplaySettings()
    await clickText(label, '.v1-segmented button')
    await closePopovers()
    await sleep(300)
  }

  async function openDemo() {
    const open = await evaluate(`document.querySelector('.v1-demo-panel')?.hasAttribute('open')`)
    if (!open) {
      await evaluate(`document.querySelector('.v1-demo-panel summary')?.click()`)
      await sleep(200)
    }
  }

  await viewport(1440, 900, false)
  await navigate('/v1/vocabulary')
  await evaluate(`localStorage.removeItem('vm-v1-preferences-v1')`)
  await navigate('/v1/vocabulary')

  await capture('desktop-vocabulary')

  // 1280 桌面
  await viewport(1280, 800, false)
  await navigate('/v1/vocabulary')
  await capture('desktop-vocabulary-1280')
  await viewport(1440, 900, false)
  await navigate('/v1/vocabulary')

  // 折叠侧栏
  await evaluate(`document.querySelector('.v1-sidebar-desktop button[aria-label="折叠侧栏"]')?.click()`)
  await sleep(300)
  await capture('desktop-sidebar-collapsed')
  await evaluate(`document.querySelector('.v1-sidebar-desktop button[aria-label="展开侧栏"]')?.click()`)
  await sleep(300)

  // 深色主题
  await setTheme('深色')
  await capture('desktop-vocabulary-dark')

  // 三档密度（在深色下先回浅色，分别截图）
  await setTheme('浅色')
  await setDensity('标准')
  await capture('density-standard')
  await setDensity('宽松')
  await capture('density-comfortable')
  await setDensity('紧凑')

  // 批量选择与部分成功
  await openDemo()
  await clickText('选中 5 条（批量演示）')
  await sleep(300)
  await evaluate(`document.querySelector('.v1-selection-bar .v1-button--primary')?.click()`)
  await sleep(1300)
  await capture('batch-partial-success')
  await clickText('关闭', '.el-dialog__footer button')
  await sleep(300)

  // 词汇详情抽屉
  await evaluate(`document.querySelector('.v1-table tbody tr')?.click()`)
  await sleep(500)
  await capture('vocabulary-drawer')
  await evaluate(`document.querySelector('.v1-word-drawer button[aria-label="关闭词汇详情"]')?.click()`)
  await sleep(300)

  // 任务抽屉
  await evaluate(`document.querySelector('.v1-task-entry')?.click()`)
  await sleep(500)
  await capture('task-drawer')
  await evaluate(`document.querySelector('.v1-task-drawer button[aria-label="关闭任务中心"]')?.click()`)
  await sleep(300)

  // 错误状态
  await openDemo()
  await clickText('加载失败')
  await sleep(700)
  await capture('state-error')
  await clickText('重新加载')
  await sleep(700)

  // 正常状态 + 窄屏
  await setTheme('系统')
  await viewport(390, 844, true)
  await navigate('/v1/vocabulary')
  await capture('mobile-vocabulary')

  // 重置到默认设备偏好，避免污染人工打开页面
  await evaluate(`localStorage.removeItem('vm-v1-preferences-v1')`)
  await viewport(1440, 900, false)
  await navigate('/v1/vocabulary')
  console.log(`done -> ${OUT_DIR}`)
  process.exit(0)
}

main().catch((error) => {
  console.error('D1 CAPTURE ERROR:', error)
  process.exit(1)
})
