/**
 * Vocabulary Matrix V0.9 冒烟测试（真实浏览器 / Chrome DevTools Protocol）
 * ---------------------------------------------------------------
 * 覆盖：词汇矩阵首页、默认日期排序、6 档底色、搜索/列表/详情、快速记词、
 *       学习反馈更新 score、资料→校对、旧词库/单词本、设置、统计、旧路由降级。
 *
 * 用法（需要先启动 dev server 与带 --remote-debugging-port 的 Chrome）：
 *   node scripts/smoke-test.mjs
 * 环境变量：
 *   BASE_URL  默认 http://127.0.0.1:5173
 *   CDP_URL   默认 http://127.0.0.1:9222
 *   SHOT_DIR  默认 .tmp/shots
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const BASE_URL = process.env.BASE_URL ?? 'http://127.0.0.1:5173'
const CDP_URL = process.env.CDP_URL ?? 'http://127.0.0.1:9222'
const SHOT_DIR = process.env.SHOT_DIR ?? '.tmp/shots'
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
  if (!pageTarget) throw new Error('没有找到可用的 Chrome 页面目标')

  const client = new CdpClient(pageTarget.webSocketDebuggerUrl)
  await client.open()

  let consoleErrors = []
  let allConsoleErrors = []
  const warningMessages = []
  client.on((message) => {
    if (message.method === 'Runtime.exceptionThrown') {
      const details = message.params.exceptionDetails
      consoleErrors.push(`exception: ${details.exception?.description ?? details.text}`)
    } else if (message.method === 'Runtime.consoleAPICalled') {
      const text = message.params.args
        .map((arg) => arg.value ?? arg.description ?? arg.unserializableValue ?? '')
        .join(' ')
      if (message.params.type === 'error') consoleErrors.push(`console.error: ${text}`)
      if (message.params.type === 'warning') warningMessages.push(text.slice(0, 160))
    } else if (message.method === 'Log.entryAdded') {
      const entry = message.params.entry
      if (entry.level === 'error') consoleErrors.push(`log(${entry.source}): ${entry.text}`)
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

  async function navigate(path) {
    allConsoleErrors.push(...consoleErrors)
    consoleErrors = []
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
    await sleep(750)
  }

  async function screenshot(name) {
    await mkdir(SHOT_DIR, { recursive: true })
    const { data } = await client.send('Page.captureScreenshot', { format: 'png' })
    await writeFile(join(SHOT_DIR, `${name}.png`), Buffer.from(data, 'base64'))
  }

  async function clickByText(text, selector = 'button') {
    const encoded = JSON.stringify(text)
    const encodedSelector = JSON.stringify(selector)
    return evaluate(`(() => {
      const nodes = [...document.querySelectorAll(${encodedSelector})]
      const target = nodes.find((node) => node.textContent && node.textContent.replace(/\\s+/g, ' ').includes(${encoded}))
      if (!target) return false
      target.click()
      return true
    })()`)
  }

  async function click(selector) {
    const encodedSelector = JSON.stringify(selector)
    return evaluate(`(() => {
      const node = document.querySelector(${encodedSelector})
      if (!node) return false
      node.click()
      return true
    })()`)
  }

  async function setInput(selector, value) {
    const encodedSelector = JSON.stringify(selector)
    const encodedValue = JSON.stringify(value)
    return evaluate(`(() => {
      const el = document.querySelector(${encodedSelector})
      if (!el) return false
      const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
      Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${encodedValue})
      el.dispatchEvent(new Event('input', { bubbles: true }))
      el.dispatchEvent(new Event('change', { bubbles: true }))
      return true
    })()`)
  }

  async function text(selector) {
    return evaluate(`document.querySelector(${JSON.stringify(selector)})?.textContent?.trim() ?? ''`)
  }

  async function count(selector) {
    return evaluate(`document.querySelectorAll(${JSON.stringify(selector)}).length`)
  }

  async function path() {
    return evaluate(`location.pathname + location.search`)
  }

  async function state() {
    return evaluate(`(() => {
      const raw = localStorage.getItem('vm-prototype-state-v1')
      if (!raw) return null
      const data = JSON.parse(raw).data || {}
      return {
        words: (data.words || []).length,
        notebooks: (data.notebooks || []).length,
        documents: (data.documents || []).length,
        records: (data.records || []).length,
        trash: (data.trash || []).length,
      }
    })()`)
  }

  // ---------- 0. 重置到初始演示数据 ----------
  await navigate('/home')
  await evaluate('localStorage.clear()')
  await navigate('/home')

  // ---------- 1. 词汇矩阵首页 ----------
  const homeInfo = await evaluate(`(() => {
    const tiles = [...document.querySelectorAll('.mx-tile')]
    const levels = tiles.map((node) => [...node.classList].find((name) => name.startsWith('level-')) || '')
    const levelCounts = levels.reduce((acc, level) => {
      acc[level] = (acc[level] || 0) + 1
      return acc
    }, {})
    return {
      title: document.querySelector('.page-title')?.textContent?.trim() || '',
      tiles: tiles.length,
      hasBoard: Boolean(document.querySelector('.mx-board')),
      hasFocusPanel: Boolean(document.querySelector('.focus-panel')),
      hasDailyMetrics: document.querySelectorAll('.focus-metric').length,
      hasAddDialogTrigger: [...document.querySelectorAll('.page-head button')].some((node) =>
        node.textContent.includes('记一个词'),
      ),
      firstTileText: tiles[0]?.textContent?.trim() || '',
      firstTileMetaCount: tiles[0]?.querySelectorAll('.score, .level, .meta').length ?? 0,
      sortText: document.querySelector('.mx-sort')?.textContent?.replace(/\\s+/g, ' ').trim() || '',
      hint: document.querySelector('.mx-board-hint')?.textContent?.trim() || '',
      levelCounts,
      navItems: [...document.querySelectorAll('.side-item:not(.side-theme)')].map((node) => node.textContent.trim()),
    }
  })()`)
  record(
    '词汇矩阵首页（无任务压力）',
    homeInfo.title.includes('词汇矩阵') &&
      homeInfo.tiles === 34 &&
      homeInfo.hasBoard &&
      !homeInfo.hasFocusPanel &&
      homeInfo.hasDailyMetrics === 0 &&
      homeInfo.hasAddDialogTrigger &&
      homeInfo.firstTileMetaCount === 0 &&
      homeInfo.hint.includes('熟练'),
    `词块 ${homeInfo.tiles} 个，词块内附加信息 ${homeInfo.firstTileMetaCount} 项，标题「${homeInfo.title}」`,
  )
  record(
    '默认排序为添加日期最新在前',
    homeInfo.sortText.includes('添加日期') && homeInfo.sortText.includes('最新在前'),
    homeInfo.sortText,
  )
  record(
    '矩阵同时展示 6 档熟练度颜色',
    Object.keys(homeInfo.levelCounts).length === 6,
    Object.entries(homeInfo.levelCounts)
      .map(([level, n]) => `${level}:${n}`)
      .join('，'),
  )
  record(
    '一级导航 4 项 + 设置',
    homeInfo.navItems.length === 5 &&
      ['词汇矩阵', '单词本', '待整理', '成长', '设置'].every((label) => homeInfo.navItems.includes(label)),
    homeInfo.navItems.join(' / '),
  )

  // ---------- 2. 侧边栏导航切换 ----------
  const navTargets = [
    ['单词本', '/notebooks'],
    ['待整理', '/documents'],
    ['成长', '/statistics'],
    ['设置', '/settings'],
    ['词汇矩阵', '/home'],
  ]
  let navOk = true
  const navDetails = []
  for (const [label, expected] of navTargets) {
    const clicked = await clickByText(label, '.side-item')
    await sleep(500)
    const current = await path()
    navDetails.push(`${label}→${current.split('?')[0]}`)
    if (!clicked || !current.startsWith(expected)) navOk = false
  }
  record('侧边栏导航切换', navOk, navDetails.join('，'))

  // ---------- 2.05 熟练度图例筛选 + 分组视图 ----------
  await evaluate(`[...document.querySelectorAll('.mx-level-chip')].find((node) => node.textContent.includes('L3'))?.click()`)
  await sleep(450)
  const filteredTileCount = await count('.mx-tile')
  await evaluate(`document.querySelector('.mx-level-all')?.click()`)
  await sleep(300)
  await evaluate(`document.querySelector('.mx-sort .el-select__wrapper')?.click()`)
  await sleep(400)
  await evaluate(`[...document.querySelectorAll('.el-select-dropdown__item')].find((node) => node.textContent.includes('分组显示'))?.click()`)
  await sleep(650)
  const groupedInfo = await evaluate(`(() => ({
    groups: document.querySelectorAll('.mx-level-group').length,
    headings: document.querySelectorAll('.mx-level-group-head').length,
    caption: document.querySelector('.mx-board-title')?.textContent?.replace(/\\s+/g, ' ').trim() || '',
  }))()`)
  await evaluate(`document.querySelector('.mx-sort .el-select__wrapper')?.click()`)
  await sleep(350)
  await evaluate(`[...document.querySelectorAll('.el-select-dropdown__item')].find((node) => node.textContent.includes('最新在前'))?.click()`)
  await sleep(400)
  record(
    '熟练度图例可筛选 + 按熟练度分组',
    filteredTileCount > 0 &&
      filteredTileCount < 34 &&
      groupedInfo.groups === 6 &&
      groupedInfo.headings === 6 &&
      groupedInfo.caption.includes('分组'),
    `L3 筛选 ${filteredTileCount} 个词，分组 ${groupedInfo.groups} 组，标题「${groupedInfo.caption}」`,
  )

  // ---------- 2.1 首页搜索 / 词块详情 ----------
  await setInput('.mx-search input', 'resilient')
  await sleep(450)
  const searchTileCount = await count('.mx-tile')
  await click('.mx-tile')
  await sleep(800)
  const tileDrawer = await evaluate(`(() => ({
    visible: Boolean(document.querySelector('.vw')),
    word: document.querySelector('.vw-word')?.textContent?.trim() || '',
    panel: Boolean(document.querySelector('.vw-proficiency')),
    level: document.querySelector('.vw-prof-level')?.textContent?.trim() || '',
    score: document.querySelector('.vw-prof-score strong')?.textContent?.trim() || '',
    fields: document.querySelectorAll('.vw-prof-grid > div').length,
  }))()`)
  await click('button[title="关闭"]')
  await sleep(500)
  record(
    '矩阵搜索与词块详情抽屉（六档面板）',
    searchTileCount === 1 &&
      tileDrawer.visible &&
      tileDrawer.word === 'resilient' &&
      tileDrawer.panel &&
      tileDrawer.level.includes('L') &&
      Boolean(tileDrawer.score) &&
      tileDrawer.fields === 4,
    `搜索结果 ${searchTileCount} 个，抽屉「${tileDrawer.word}」，${tileDrawer.level} / ${tileDrawer.score}，复习指标 ${tileDrawer.fields} 项`,
  )
  await setInput('.mx-search input', '')
  await sleep(350)

  // ---------- 2.2 记一个词：新词按添加日期进入矩阵 ----------
  const wordsBeforeQuickAdd = (await state())?.words ?? 34
  await clickByText('记一个词', '.page-head button')
  await sleep(500)
  await setInput('.mx-add-dialog input', 'matrixprobe')
  await setInput('.mx-form-row label:first-child input', '/ˈmætrɪksproʊb/')
  await setInput('.mx-add-dialog textarea', '用于矩阵首页冒烟测试的词汇')
  await clickByText('加入矩阵', '.mx-add-dialog button')
  await sleep(800)
  const wordsAfterQuickAdd = (await state())?.words ?? 0
  const firstTileWord = await text('.mx-tile .mx-tile-word')
  record(
    '记一个词并默认排在最前',
    wordsAfterQuickAdd === wordsBeforeQuickAdd + 1 && firstTileWord === 'matrixprobe',
    `词库 ${wordsBeforeQuickAdd}→${wordsAfterQuickAdd}，首块「${firstTileWord}」`,
  )

  await clickByText('列表', '.mx-view-toggle button')
  await sleep(350)
  const listRows = await count('.mx-list-row')
  await clickByText('矩阵', '.mx-view-toggle button')
  await sleep(350)
  const tilesAfterToggle = await count('.mx-tile')
  record(
    '矩阵 / 列表视图切换',
    listRows === wordsAfterQuickAdd && tilesAfterToggle === wordsAfterQuickAdd,
    `列表 ${listRows} 行，矩阵 ${tilesAfterToggle} 块`,
  )

  // ---------- 2.5 默认浅色 + 深色模式切换 ----------
  await navigate('/home')
  const lightTheme = await evaluate(`(() => ({
    theme: document.documentElement.dataset.theme || 'light',
    dark: document.documentElement.classList.contains('dark'),
    bg: getComputedStyle(document.body).backgroundColor,
    toggle: Boolean(document.querySelector('.side-theme')),
  }))()`)
  const themeToggled = await evaluate(`(() => {
    const btn = document.querySelector('.side-theme')
    if (!btn) return false
    btn.click()
    return true
  })()`)
  await sleep(350)
  const darkTheme = await evaluate(`(() => ({
    theme: document.documentElement.dataset.theme,
    dark: document.documentElement.classList.contains('dark'),
    bg: getComputedStyle(document.body).backgroundColor,
    stored: localStorage.getItem('vm-color-theme'),
    trackOn: Boolean(document.querySelector('.side-theme-track.on')),
  }))()`)
  await screenshot('02-home-dark')
  await evaluate(`document.querySelector('.side-theme')?.click()`)
  await sleep(250)
  const restoredTheme = await evaluate(`document.documentElement.dataset.theme || 'light'`)
  record(
    '默认浅色且可切换深色模式',
    lightTheme.theme === 'light' &&
      !lightTheme.dark &&
      lightTheme.toggle &&
      themeToggled &&
      darkTheme.theme === 'dark' &&
      darkTheme.dark &&
      darkTheme.stored === 'dark' &&
      darkTheme.trackOn &&
      lightTheme.bg !== darkTheme.bg &&
      restoredTheme === 'light',
    `默认 ${lightTheme.theme}，切换后 ${darkTheme.theme}，持久化 ${darkTheme.stored}，背景 ${lightTheme.bg} → ${darkTheme.bg}`,
  )

  // ---------- 3. 首页一次点击进入学习（沉浸式） ----------
  await navigate('/home')
  // 初始演示数据在首次变更前不会写入 localStorage，这里用已知种子数量兜底
  const recordsBefore = (await state())?.records ?? 139
  await clickByText('学习', '.mx-page .page-head button')
  await sleep(900)
  const learnInfo = await evaluate(`(() => ({
    path: location.pathname,
    sidebar: Boolean(document.querySelector('.vm-side')),
    card: Boolean(document.querySelector('.learn-card')),
    progress: document.querySelector('.learn-progress-text')?.textContent?.trim() || '',
    answerButtons: document.querySelectorAll('.learn-btn').length,
    accents: document.querySelectorAll('.learn-accents .accent').length,
    records: document.querySelectorAll('.record-dot').length,
    sessionMix: document.querySelector('.learn-session-mix')?.textContent?.trim() || '',
    word: document.querySelector('.learn-word')?.textContent?.trim() || '',
    usIpa: document.querySelector('.accent.us .accent-ipa')?.textContent?.trim() || '',
    ukIpa: document.querySelector('.accent.uk .accent-ipa')?.textContent?.trim() || '',
    usLabel: document.querySelector('.accent.us .accent-label')?.textContent?.trim() || '',
    ukLabel: document.querySelector('.accent.uk .accent-label')?.textContent?.trim() || '',
  }))()`)
  record(
    '首页「开始学习」一键进入第一张卡',
    learnInfo.path === '/learning' &&
      !learnInfo.sidebar &&
      learnInfo.card &&
      learnInfo.answerButtons === 0 &&
      learnInfo.accents === 2 &&
      Boolean(learnInfo.sessionMix) &&
      learnInfo.progress.includes('1 /'),
    `路径 ${learnInfo.path}，无侧边栏 ${!learnInfo.sidebar}，进度 ${learnInfo.progress}，本次 ${learnInfo.sessionMix}，双音标 ${learnInfo.accents} 个，翻转前反馈按钮 ${learnInfo.answerButtons} 个`,
  )
  record(
    '学习卡同时展示美式/英式音标',
    learnInfo.accents === 2 &&
      learnInfo.usLabel === '美' &&
      learnInfo.ukLabel === '英' &&
      learnInfo.usIpa.startsWith('/') &&
      learnInfo.ukIpa.startsWith('/'),
    `美 ${learnInfo.usIpa} / 英 ${learnInfo.ukIpa}`,
  )

  await click('.learn-card')
  await sleep(700)
  const flipped = await evaluate(`Boolean(document.querySelector('.learn-card.flipped'))`)
  const buttonsAfterFlip = await count('.learn-btn')
  const scoreBeforeFeedback = await evaluate(`(() => {
    const raw = localStorage.getItem('vm-prototype-state-v1')
    if (!raw) return null
    const data = JSON.parse(raw).data || {}
    const word = (data.words || []).find((item) => item.word === ${JSON.stringify(learnInfo.word)})
    return word?.progress || null
  })()`)
  await screenshot('05-learning-flipped')
  await click('.learn-btn.known')
  await sleep(900)
  const recordsAfter = (await state())?.records ?? 0
  const progressAfter = await text('.learn-progress-text')
  const scoreAfterFeedback = await evaluate(`(() => {
    const raw = localStorage.getItem('vm-prototype-state-v1')
    if (!raw) return null
    const data = JSON.parse(raw).data || {}
    const word = (data.words || []).find((item) => item.word === ${JSON.stringify(learnInfo.word)})
    return word?.progress || null
  })()`)
  record(
    '翻转后展示反馈按钮并记录“认识”',
    flipped && buttonsAfterFlip === 2 && recordsAfter === recordsBefore + 1 && progressAfter.includes('2 /'),
    `翻转 ${flipped ? '成功' : '失败'}，翻转后按钮 ${buttonsAfterFlip} 个，反馈 ${recordsBefore}→${recordsAfter}，进度 ${progressAfter}`,
  )
  record(
    '学习反馈更新 score / 复习时间',
    Boolean(scoreBeforeFeedback) &&
      Boolean(scoreAfterFeedback) &&
      scoreAfterFeedback.score > scoreBeforeFeedback.score &&
      scoreAfterFeedback.streak > scoreBeforeFeedback.streak &&
      Boolean(scoreAfterFeedback.lastReviewAt) &&
      Boolean(scoreAfterFeedback.nextReviewAt),
    `score ${scoreBeforeFeedback?.score}→${scoreAfterFeedback?.score}，streak ${scoreBeforeFeedback?.streak}→${scoreAfterFeedback?.streak}`,
  )

  await clickByText('上一张', '.learn-sub-btn')
  await sleep(400)
  const progressPrev = await text('.learn-progress-text')
  await clickByText('跳过', '.learn-sub-btn')
  await sleep(400)
  const progressSkip = await text('.learn-progress-text')
  const autoplayToggled = await click('.learn-tool')
  await sleep(200)
  const autoplayOn = await evaluate(`document.querySelector('.learn-tool')?.classList.contains('on')`)
  const modeBefore = await text('.learn-mode')
  const modeWordBefore = await text('.learn-word')
  await click('.learn-mode')
  await sleep(300)
  const modeAfter = await text('.learn-mode')
  const modeWordAfter = await text('.learn-word')
  record(
    '学习页保留低频操作',
    progressPrev.includes('1 /') &&
      progressSkip.includes('2 /') &&
      Boolean(autoplayToggled) &&
      modeBefore !== modeAfter &&
      modeWordAfter !== modeWordBefore,
    `上一张 ${progressPrev}，跳过 ${progressSkip}，自动播放 ${autoplayOn ? '开' : '关'}，方向 ${modeBefore}→${modeAfter}，词头切换 ${modeWordBefore}→${modeWordAfter}`,
  )

  await click('.learn-top .icon-btn')
  await sleep(600)
  record('退出学习返回首页', (await path()) === '/home', await path())

  // ---------- 4. 待整理：上传 → 点击资料进入校对工作区 ----------
  await navigate('/documents')
  const inboxInfo = await evaluate(`(() => ({
    uploadZones: document.querySelectorAll('.upload-zone').length,
    tabs: document.querySelectorAll('.inbox-tabs button').length,
    rows: document.querySelectorAll('.doc-row').length,
    uploadAction: [...document.querySelectorAll('button')].some((node) => node.textContent.includes('使用演示文件')),
  }))()`)
  record(
    '待整理页结构：上传 + 状态筛选 + 资料列表',
    inboxInfo.uploadZones === 1 && inboxInfo.tabs >= 3 && inboxInfo.rows > 0 && inboxInfo.uploadAction,
    `上传区 ${inboxInfo.uploadZones}，状态筛选 ${inboxInfo.tabs}，资料 ${inboxInfo.rows}`,
  )
  const docsBefore = (await state())?.documents ?? 0
  const uploadZone = await count('.upload-zone')
  await clickByText('使用演示文件', 'button')
  await sleep(4400)
  const docsAfter = (await state())?.documents ?? 0
  record('资料页上传焦点 + 模拟上传', uploadZone === 1 && docsAfter === docsBefore + 1, `资料 ${docsBefore}→${docsAfter} 份`)

  const rowClicked = await evaluate(`(() => {
    const row = [...document.querySelectorAll('.doc-row')].find((node) => node.textContent.includes('学术写作高频词'))
    if (!row) return false
    row.click()
    return true
  })()`)
  await sleep(900)
  const reviewInfo = await evaluate(`(() => ({
    path: location.pathname,
    sidebar: Boolean(document.querySelector('.vm-side')),
    workspace: Boolean(document.querySelector('.review')),
    candidates: document.querySelectorAll('.cand').length,
    selected: document.querySelector('.review-selected')?.textContent?.trim() || '',
  }))()`)
  record(
    '点击资料直达提取校对工作区',
    rowClicked &&
      reviewInfo.path === '/documents/d-002/review' &&
      !reviewInfo.sidebar &&
      reviewInfo.workspace &&
      reviewInfo.candidates === 14,
    `路径 ${reviewInfo.path}，候选 ${reviewInfo.candidates} 个，${reviewInfo.selected}`,
  )

  const vocabBeforeAccept = (await state())?.words ?? 0
  await click('.review-actions button')
  await sleep(600)
  await click('.el-message-box__btns .el-button--primary')
  await sleep(1000)
  const vocabAfterAccept = (await state())?.words ?? 0
  await clickByText('全选', '.review-tools .el-checkbox')
  await sleep(400)
  await click('.review-footer button')
  await sleep(600)
  await click('.el-message-box__btns .el-button--primary')
  await sleep(1000)
  const reviewDone = await evaluate(`(() => ({
    done: Boolean(document.querySelector('.review-done')),
    path: location.pathname,
  }))()`)
  record(
    '校对候选并确认收录',
    vocabAfterAccept > vocabBeforeAccept && reviewDone.done,
    `词库 ${vocabBeforeAccept}→${vocabAfterAccept}，文档状态已校对 ${reviewDone.done}`,
  )
  await screenshot('06-review-workspace')
  await click('.review-top .icon-btn')
  await sleep(700)
  record('校对工作区返回资料', (await path()) === '/documents', await path())

  // ---------- 5. 词库：搜索 / 抽屉编辑 / 批量模式 ----------
  await navigate('/vocabulary')
  const rowCount = await count('.dict-row')
  await setInput('.dict-search input', 'resilient')
  await sleep(500)
  const searchRows = await count('.dict-row')

  const drawerRowClicked = await evaluate(`(() => {
    const row = [...document.querySelectorAll('.dict-row')].find((node) => node.textContent.includes('resilient'))
    if (!row) return false
    row.click()
    return true
  })()`)
  await sleep(900)
  const drawerInfo = await evaluate(`(() => ({
    visible: Boolean(document.querySelector('.vw')),
    path: location.pathname + location.search,
    word: document.querySelector('.vw-word')?.textContent?.trim() || '',
  }))()`)
  const marker = '（V0.2 抽屉测试）'
  await evaluate(`(() => {
    const el = document.querySelector('.vw-scroll textarea')
    if (!el) return false
    const proto = HTMLTextAreaElement.prototype
    const current = el.value
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, current + ${JSON.stringify(marker)})
    el.dispatchEvent(new Event('input', { bubbles: true }))
    return true
  })()`)
  await sleep(200)
  await clickByText('保存修改', '.vw-foot button')
  await sleep(800)
  const drawerSaved = await evaluate(`(() => {
    const raw = localStorage.getItem('vm-prototype-state-v1') || ''
    return raw.includes(${JSON.stringify(marker)})
  })()`)
  await click('button[title="关闭"]')
  await sleep(700)
  const drawerClosed = await evaluate(`(() => ({
    visible: Boolean(document.querySelector('.vw')),
    query: location.search,
  }))()`)
  await setInput('.dict-search input', '')
  await sleep(500)
  await screenshot('02-vocabulary')
  record(
    '词库搜索与右侧抽屉编辑',
    rowCount >= 10 &&
      searchRows === 1 &&
      Boolean(drawerRowClicked) &&
      drawerInfo.visible &&
      drawerInfo.word === 'resilient' &&
      drawerSaved,
    `搜索 10+→${searchRows}，抽屉词汇 ${drawerInfo.word}，保存持久化 ${drawerSaved}，关闭后 query「${drawerClosed.query}」`,
  )

  await clickByText('批量管理', 'button')
  await sleep(300)
  await click('.dict-row')
  await sleep(300)
  const batchBar = await count('.batch-bar')
  await clickByText('退出批量', 'button')
  await sleep(300)
  record('词库批量管理模式', batchBar === 1, `批量操作条出现 ${batchBar} 次`)

  const wordsBeforeAdd = (await state())?.words ?? 0
  await clickByText('新增词汇', 'button')
  await sleep(600)
  await setInput('.el-dialog input', 'smoketestword')
  await setInput('.el-dialog textarea', '用于 V0.2 冒烟测试的词汇')
  await sleep(200)
  await clickByText('保存到词库', '.el-dialog button')
  await sleep(900)
  const wordsAfterAdd = (await state())?.words ?? 0
  record('新增词汇（两步）', wordsAfterAdd === wordsBeforeAdd + 1, `词库 ${wordsBeforeAdd}→${wordsAfterAdd}`)

  // ---------- 6. 单词本：创建 → 抽屉 → 添加词汇 → 学习 ----------
  await navigate('/notebooks')
  const notebooksBefore = (await state())?.notebooks ?? 0
  await screenshot('04-notebooks')
  await clickByText('新建单词本', 'button')
  await sleep(600)
  await setInput('.el-dialog input', 'V0.2 测试单词本')
  await clickByText('创建', '.el-dialog button')
  await sleep(1000)
  const notebookDrawer = await evaluate(`(() => ({
    visible: Boolean(document.querySelector('.nb')),
    name: document.querySelector('.nb-head-title h2')?.textContent?.trim() || '',
    path: location.pathname + location.search,
    notebooks: document.querySelectorAll('.nb-card').length,
    matrix: Boolean(document.querySelector('.nb-matrix')),
  }))()`)
  const wordsInNbBefore = await count('.nb-tile')
  // 新建的空单词本应自动展开「添加词汇」面板，减少一次点击
  await sleep(300)
  const addPanelVisible = await count('.nb-add-row')
  await click('.nb-add-row')
  await sleep(700)
  const wordsInNbAfter = await count('.nb-tile')
  const matrixAfterAdd = await evaluate(`Boolean(document.querySelector('.nb-matrix'))`)
  record(
    '新建单词本并立即管理/学习',
    Boolean(notebookDrawer.visible) &&
      notebookDrawer.name === 'V0.2 测试单词本' &&
      notebookDrawer.path.includes('notebook=') &&
      matrixAfterAdd &&
      addPanelVisible > 0 &&
      wordsInNbAfter === wordsInNbBefore + 1,
    `抽屉「${notebookDrawer.name}」，矩阵模式 ${matrixAfterAdd}，添加面板自动展开 ${addPanelVisible > 0}，词汇 ${wordsInNbBefore}→${wordsInNbAfter}，单词本数 ${notebooksBefore}→${notebookDrawer.notebooks}`,
  )

  await clickByText('开始学习', '.nb-foot button')
  await sleep(900)
  const contextLearning = await evaluate(`(() => ({
    path: location.pathname + location.search,
    sidebar: Boolean(document.querySelector('.vm-side')),
    card: Boolean(document.querySelector('.learn-card')),
  }))()`)
  record(
    '单词本一键开始学习',
    contextLearning.path.startsWith('/learning?notebook=') && !contextLearning.sidebar && contextLearning.card,
    contextLearning.path,
  )
  await click('.learn-top .icon-btn')
  await sleep(600)

  // ---------- 7. 设置 + 最近删除抽屉 ----------
  await navigate('/trash')
  await sleep(600)
  const trashInfo = await evaluate(`(() => ({
    path: location.pathname + location.search,
    visible: Boolean(document.querySelector('.trash')),
    rows: document.querySelectorAll('.trash-row').length,
  }))()`)
  record(
    '最近删除降级为设置内抽屉',
    trashInfo.visible && trashInfo.path.startsWith('/settings') && trashInfo.rows > 0,
    `路径 ${trashInfo.path}，${trashInfo.rows} 项`,
  )

  await click('[title="恢复"]')
  await sleep(800)
  const trashRowsAfter = await count('.trash-row')
  record('回收站恢复项目', trashRowsAfter === trashInfo.rows - 1, `${trashInfo.rows}→${trashRowsAfter} 项`)
  await click('.el-drawer__close-btn')
  await sleep(700)
  const settingsPath = await path()
  record('设置页数据区与关闭抽屉', settingsPath === '/settings' && (await count('.set-section')) >= 4, settingsPath)

  // ---------- 8. 成长 ----------
  await navigate('/statistics')
  const growthInfo = await evaluate(`(() => ({
    metrics: document.querySelectorAll('.growth-metric').length,
    levels: document.querySelectorAll('.growth-level-row').length,
    chart: Boolean(document.querySelector('.activity-chart svg')),
    feedback: document.querySelectorAll('.feedback-row').length,
    notebooks: document.querySelectorAll('.growth-nb-row').length,
  }))()`)
  record(
    '成长页：六档分布、趋势与反馈',
    growthInfo.metrics === 4 &&
      growthInfo.levels === 6 &&
      growthInfo.chart &&
      growthInfo.feedback > 0 &&
      growthInfo.notebooks > 0,
    `指标 ${growthInfo.metrics} 项，六档 ${growthInfo.levels} 行，趋势图 ${growthInfo.chart}，反馈 ${growthInfo.feedback} 条，集合 ${growthInfo.notebooks} 个`,
  )
  await screenshot('07-growth')

  // ---------- 9. 旧路由降级跳转 ----------
  await navigate('/vocabulary/w-001')
  await sleep(800)
  const legacyWord = await evaluate(`(() => ({
    path: location.pathname + location.search,
    drawer: Boolean(document.querySelector('.vw')),
  }))()`)
  record(
    '旧词汇详情地址 → 词库抽屉',
    legacyWord.path.startsWith('/vocabulary?word=w-001') && legacyWord.drawer,
    legacyWord.path,
  )
  await click('button[title="关闭"]')
  await sleep(500)

  await navigate('/dashboard')
  const legacyDashboard = await path()
  await navigate('/extraction/d-002')
  const legacyExtraction = await path()
  record(
    '旧页面地址自动降级',
    legacyDashboard === '/home' && legacyExtraction === '/documents/d-002/review',
    `/dashboard→${legacyDashboard}，/extraction/d-002→${legacyExtraction}`,
  )

  // ---------- 汇总 ----------
  allConsoleErrors.push(...consoleErrors)
  console.log('\n================ 结果汇总 ================')
  const failed = results.filter((item) => !item.pass)
  console.log(`总计 ${results.length} 项，通过 ${results.length - failed.length} 项，失败 ${failed.length} 项`)
  const uniqueWarnings = [...new Set(warningMessages)]
  console.log(
    `控制台错误：${allConsoleErrors.length} 条${uniqueWarnings.length ? `，警告 ${uniqueWarnings.length} 条` : ''}`,
  )
  if (allConsoleErrors.length) allConsoleErrors.slice(0, 20).forEach((error) => console.log(`  - ${error}`))
  if (uniqueWarnings.length) uniqueWarnings.slice(0, 5).forEach((warning) => console.log(`  ~ ${warning}`))
  if (failed.length) failed.forEach((item) => console.log(`  FAIL: ${item.name} (${item.detail})`))
  console.log(`截图目录：${SHOT_DIR}`)

  client.close()
  process.exit(failed.length === 0 && allConsoleErrors.length === 0 ? 0 : 1)
}

main().catch((error) => {
  console.error('SMOKE TEST ERROR:', error)
  process.exit(2)
})
