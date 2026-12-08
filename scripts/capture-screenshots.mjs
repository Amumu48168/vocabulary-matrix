/**
 * V0.9 页面截图（用于产品评审 / README）
 * 前置：dev server + Chrome --remote-debugging-port=9222
 * 用法：node scripts/capture-screenshots.mjs
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const BASE_URL = process.env.BASE_URL ?? 'http://127.0.0.1:5173'
const CDP_URL = process.env.CDP_URL ?? 'http://127.0.0.1:9222'
const OUT_DIR = process.env.OUT_DIR ?? 'docs/screenshots'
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

  async function evaluate(expression) {
    const result = await client.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    if (result.exceptionDetails) {
      throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text)
    }
    return result.result?.value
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
    await sleep(1100)
  }

  async function capture(name) {
    const { data } = await client.send('Page.captureScreenshot', { format: 'png' })
    await writeFile(join(OUT_DIR, `${name}.png`), Buffer.from(data, 'base64'))
    console.log(`captured ${name}.png`)
  }

  await mkdir(OUT_DIR, { recursive: true })

  async function setViewport(width, height, mobile = false) {
    await client.send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: 1,
      mobile,
    })
  }

  // 恢复初始演示数据，避免测试痕迹进入截图
  await setViewport(1440, 1000, false)
  await navigate('/home')
  await evaluate('localStorage.clear()')
  await navigate('/home')

  const pages = [
    ['home-matrix-light', '/home'],
    ['inbox', '/documents'],
    ['vocabulary-library', '/vocabulary'],
    ['notebook-library', '/notebooks'],
    ['extraction-workspace', '/documents/d-002/review'],
    ['growth', '/statistics'],
    ['settings', '/settings'],
    ['notebook-drawer', '/notebooks?notebook=nb-001'],
    ['trash-drawer', '/settings?drawer=trash'],
  ]

  for (const [name, path] of pages) {
    await navigate(path)
    await capture(name)
  }

  // 按熟练度分组视图
  await navigate('/home')
  await evaluate(`document.querySelector('.mx-sort .el-select__wrapper')?.click()`)
  await sleep(400)
  await evaluate(`[...document.querySelectorAll('.el-select-dropdown__item')].find((node) => node.textContent.includes('分组显示'))?.click()`)
  await sleep(650)
  await capture('home-matrix-grouped')
  await navigate('/home')

  // 首页深色 / 移动端
  await navigate('/home')
  await evaluate(`document.querySelector('.side-theme')?.click()`)
  await sleep(500)
  await capture('home-matrix-dark')
  await evaluate(`document.querySelector('.side-theme')?.click()`)
  await sleep(300)
  await setViewport(390, 844, true)
  await navigate('/home')
  await capture('home-matrix-mobile')
  await setViewport(1440, 1000, false)

  // 词条详情：六档熟练度面板（浅色 / 深色）
  await navigate('/home')
  await evaluate(`document.querySelector('.mx-tile')?.click()`)
  await sleep(800)
  await capture('word-detail-light')
  await evaluate(`document.querySelector('.side-theme')?.click()`)
  await sleep(500)
  await capture('word-detail-dark')
  await evaluate(`document.querySelector('button[title="关闭"]')?.click()`)
  await evaluate(`document.querySelector('.side-theme')?.click()`)
  await sleep(300)

  // 待整理：深色
  await navigate('/documents')
  await evaluate(`document.querySelector('.side-theme')?.click()`)
  await sleep(500)
  await capture('inbox-dark')
  await evaluate(`document.querySelector('.side-theme')?.click()`)
  await sleep(300)

  // 学习卡：正面 + 翻转后
  await navigate('/learning')
  await capture('flashcard-learning')
  await evaluate(`document.querySelector('.learn-card')?.click()`)
  await sleep(900)
  await capture('flashcard-flipped')

  // 恢复初始状态，方便人工打开原型时看到干净数据
  await navigate('/home')
  await evaluate('localStorage.clear()')
  await navigate('/home')
  console.log(`done → ${OUT_DIR}`)
  process.exit(0)
}

main().catch((error) => {
  console.error('CAPTURE ERROR:', error)
  process.exit(1)
})
