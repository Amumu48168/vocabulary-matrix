/**
 * A5.14 / M2-UX 规则与浏览器断言。
 * 覆盖 UX-CR-01..05：单词本文案、四列、46px、单行省略、无限加载、
 * 全量搜索/筛选、跨批选择、账户隔离、50k 压力、可见行数、窄屏、玻璃与减少动画。
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const BASE_URL = process.env.BASE_URL ?? 'http://127.0.0.1:5173'
const CDP_URL = process.env.CDP_URL ?? 'http://127.0.0.1:9222'
const OUT_DIR = process.env.UX_SHOT_DIR ?? '.tmp/ux-shots'
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const results = []
function record(name, pass, detail = '') {
  results.push({ name, pass, detail })
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`)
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
    await sleep(650)
  }
  async function click(selector) {
    return evaluate(`(() => { const node = document.querySelector(${JSON.stringify(selector)}); node?.click(); return Boolean(node) })()`)
  }
  async function clickByText(text, selector = 'button') {
    return evaluate(`(() => { const node = [...document.querySelectorAll(${JSON.stringify(selector)})].find((item) => (item.textContent || '').replace(/\s+/g, ' ').includes(${JSON.stringify(text)})); node?.click(); return Boolean(node) })()`)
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

  await viewport(1440, 900, false)
  await navigate('/v1/home')
  await evaluate(`window.__VM_V1_TEST__?.useFixtureAccount()`)
  await evaluate(`window.__VM_V1_TEST__?.library?.resetSeed?.()`)
  await navigate('/v1/vocabulary')
  await sleep(500)

  const shellInfo = await evaluate(`(() => {
    const nav = [...document.querySelectorAll('.v1-nav-label')].map((node) => node.textContent.trim())
    const title = document.querySelector('.v1-topbar-title h1')?.textContent?.trim()
    const sidebar = document.querySelector('.v1-sidebar')?.getBoundingClientRect().width
    const glass = getComputedStyle(document.querySelector('.v1-content'))
    const noise = getComputedStyle(document.body, '::after')
    return {
      nav,
      title,
      sidebar: Math.round(sidebar ?? 0),
      backdrop: glass.backdropFilter || glass.webkitBackdropFilter,
      border: glass.borderTopWidth,
      noiseOpacity: noise.opacity,
      active: document.documentElement.getAttribute('data-v1-active'),
    }
  })()`)
  record('UX：全局壳层为 A5.14 玻璃与 186px 侧栏', shellInfo.sidebar === 186 && shellInfo.backdrop !== 'none' && shellInfo.border !== '0px' && shellInfo.noiseOpacity !== '0' && shellInfo.active !== null, JSON.stringify(shellInfo))
  record('UX-CR-01：一级导航统一称单词本', shellInfo.nav.includes('单词本') && !shellInfo.nav.some((label) => label.includes('笔记本')), shellInfo.nav.join(' / '))

  const table = await evaluate(`(() => {
    const headers = [...document.querySelectorAll('.v1-library-table thead th')].map((node) => node.textContent.trim())
    const rows = [...document.querySelectorAll('.v1-library-table tbody tr')]
    const first = rows[0]
    const cells = [...(first?.querySelectorAll('td') ?? [])]
    const term = first?.querySelector('.v1-term')
    const score = first?.querySelector('.v1-score-cell')?.textContent?.trim()
    const definition = first?.querySelector('.v1-definition > span') ?? first?.querySelector('.v1-definition')
    return {
      headers,
      rows: rows.length,
      rowHeight: Math.round(first?.getBoundingClientRect().height ?? 0),
      cells: cells.length,
      whiteSpace: definition ? getComputedStyle(definition).whiteSpace : '',
      overflow: definition ? getComputedStyle(definition).overflow : '',
      ellipsis: definition ? getComputedStyle(definition).textOverflow : '',
      termTitle: term?.getAttribute('title') ?? '',
      score,
      scoreAria: first?.getAttribute('aria-label') ?? '',
      pagination: Boolean(document.querySelector('.el-pagination')),
    }
  })()`)
  record('UX-CR-02/03：词库恰四业务列并保留复选列', table.headers.length === 5 && table.headers.join('|') === '|词汇|熟练度|词性|释义', JSON.stringify(table.headers))
  record('UX-CR-03：46px 单行省略且熟练度显示 N%', table.rowHeight === 46 && table.cells === 5 && table.whiteSpace === 'nowrap' && table.overflow === 'hidden' && table.ellipsis === 'ellipsis' && /^\d+%$/.test(table.score) && table.termTitle.length > 0, JSON.stringify({ rowHeight: table.rowHeight, cells: table.cells, score: table.score, termTitle: table.termTitle, whiteSpace: table.whiteSpace, overflow: table.overflow, ellipsis: table.ellipsis }))
  record('UX-CR-04：词库无用户可见分页', !table.pagination && table.rows === 50, `rows=${table.rows}; pagination=${table.pagination}`)

  const aggregate = await evaluate(`(() => {
    const b = window.__VM_V1_TEST__
    const word = b.library.activeWords.find((item) => b.library.activeDefinitions(item).length > 1)
    const row = b.library.toRow(word)
    return { word: word.term, definitions: b.library.activeDefinitions(word).map((item) => item.text), rowDefinition: row.definition, rowPos: row.partOfSpeech }
  })()`)
  record('UX-CR-02：列表释义聚合全部有效释义且单行一词', aggregate.definitions.length > 1 && aggregate.rowDefinition === aggregate.definitions.join('；') && Boolean(aggregate.rowPos), JSON.stringify(aggregate))

  await click('.v1-load-more')
  await sleep(600)
  const after100 = await evaluate(`({ rows: document.querySelectorAll('.v1-library-table tbody tr').length, footer: document.querySelector('.v1-table-foot')?.textContent?.trim(), end: Boolean(document.querySelector('.v1-load-end')) })`)
  record('UX-CR-04：加载更多按 50 追加直至实际总数', after100.rows === 61 && after100.end, JSON.stringify(after100))
  await click('.v1-load-more')
  await sleep(600)
  const atEnd = await evaluate(`({ rows: document.querySelectorAll('.v1-library-table tbody tr').length, end: Boolean(document.querySelector('.v1-load-end')), more: Boolean(document.querySelector('.v1-load-more')) })`)
  record('UX-CR-04：末尾显示终止提示且不重复请求', atEnd.rows === 61 && atEnd.end && !atEnd.more, JSON.stringify(atEnd))

  const ids = await evaluate(`(() => { const list = [...document.querySelectorAll('.v1-library-table tbody .v1-term')].map((node) => node.textContent.trim()); return { count: list.length, unique: new Set(list).size } })()`)
  record('UX-CR-04：稳定顺序无重复词汇 ID/词条', ids.count === ids.unique, JSON.stringify(ids))

  const searchTerm = await evaluate(`window.__VM_V1_TEST__.library.vocabularyRows[55]?.term`)
  await setInput('.v1-topbar-search input', String(searchTerm))
  await sleep(700)
  const fullSearch = await evaluate(`({ rows: document.querySelectorAll('.v1-library-table tbody tr').length, terms: [...document.querySelectorAll('.v1-library-table tbody .v1-term')].map((node) => node.textContent.trim()), footer: document.querySelector('.v1-table-foot')?.textContent?.trim() })`)
  record('UX-CR-04：搜索覆盖全量有效词汇而非仅已加载', fullSearch.rows >= 1 && fullSearch.terms.includes(String(searchTerm)), JSON.stringify(fullSearch))

  await setInput('.v1-topbar-search input', '')
  await sleep(500)
  await evaluate(`document.querySelector('.v1-select-control select')?.dispatchEvent(new Event('change', { bubbles: true }))`)
  const selectValues = await evaluate(`[...document.querySelectorAll('.v1-toolbar select')].map((node) => ({ value: node.value, options: [...node.options].map((option) => option.value) }))`)
  record('UX-CR-02：词性筛选基于有效数据而非静态展示', selectValues[0]?.options.includes('v.') && selectValues[0]?.options.includes('adj.'), JSON.stringify(selectValues[0]))

  await evaluate(`document.querySelectorAll('.v1-library-table tbody .v1-checkbox')[0]?.click(); document.querySelectorAll('.v1-library-table tbody .v1-checkbox')[1]?.click()`)
  await sleep(200)
  const selectedBefore = await evaluate(`document.querySelector('.v1-selection-copy strong')?.textContent ?? ''`)
  await setInput('.v1-topbar-search input', 'abandon')
  await sleep(600)
  const selectedAfterSearch = await evaluate(`document.querySelector('.v1-selection-copy strong')?.textContent ?? ''`)
  record('UX-CR-04：查询变更清除选择上下文的合法 ID', selectedBefore.includes('2') && !selectedAfterSearch.includes('2'), `${selectedBefore} → ${selectedAfterSearch || '无选择'}`)

  await setInput('.v1-topbar-search input', '')
  await sleep(500)
  await evaluate(`document.querySelectorAll('.v1-library-table tbody .v1-checkbox')[0]?.click(); document.querySelectorAll('.v1-library-table tbody .v1-checkbox')[1]?.click()`)
  await sleep(200)
  await click('.v1-sort-control select')
  await evaluate(`(() => { const el = document.querySelector('.v1-sort-control select'); el.value = 'oldest'; el.dispatchEvent(new Event('change', { bubbles: true })) })()`)
  await sleep(600)
  const selectedAfterSort = await evaluate(`document.querySelector('.v1-selection-copy strong')?.textContent ?? ''`)
  record('UX-CR-03：排序保留合法选择', selectedAfterSort.includes('2'), selectedAfterSort)

  await evaluate(`document.querySelector('.v1-library-table tbody tr')?.click()`)
  await sleep(500)
  const detail = await evaluate(`({ open: Boolean(document.querySelector('.v1-word-drawer')), labels: [...document.querySelectorAll('.v1-word-detail h3')].map((node) => node.textContent.trim()), hasNotebooks: document.body.innerText.includes('所属单词本'), hasDate: document.body.innerText.includes('添加于'), sources: document.body.innerText.includes('来源'), children: document.body.innerText.includes('子内容回收') })`)
  record('UX-CR-02：详情呈现单词本/添加时间/来源/子内容', detail.open && detail.hasNotebooks && detail.hasDate && detail.sources && detail.children, JSON.stringify(detail))
  await click('button[aria-label="关闭词汇详情"]')
  await sleep(300)

  for (const [width, height, expected, label] of [[1440, 900, 14, '1440×900'], [1280, 800, 12, '1280×800']]) {
    await viewport(width, height, false)
    await navigate('/v1/vocabulary')
    await sleep(500)
    const visible = await evaluate(`(() => {
      const wrap = document.querySelector('.v1-table-wrap')
      const rows = [...document.querySelectorAll('.v1-library-table tbody tr')]
      const box = wrap.getBoundingClientRect()
      return { rows: rows.filter((row) => row.getBoundingClientRect().bottom <= box.bottom + 1).length, width: innerWidth, overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth }
    })()`)
    record(`UX-CR-05：${label} 可见至少 ${expected} 行且无页面横向溢出`, visible.rows >= expected && !visible.overflow, JSON.stringify(visible))
  }

  await viewport(390, 844, true)
  await navigate('/v1/vocabulary')
  await sleep(500)
  const mobile = await evaluate(`({
    width: innerWidth,
    overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    rowHeight: Math.round(document.querySelector('.v1-library-table tbody tr')?.getBoundingClientRect().height ?? 0),
    columns: [...document.querySelectorAll('.v1-library-table thead th')].map((node) => Math.round(node.getBoundingClientRect().width)),
    searchVisible: Boolean(document.querySelector('.v1-topbar-search')?.getBoundingClientRect().height),
    moreVisible: Boolean(document.querySelector('.v1-load-more')?.getBoundingClientRect().height),
  })`)
  record('UX-CR-05：390px 无页面横向溢出且四列/搜索/加载可达', mobile.width === 390 && !mobile.overflow && mobile.rowHeight === 46 && mobile.columns.length === 5 && mobile.columns.every((width) => width > 0) && mobile.searchVisible && mobile.moreVisible, JSON.stringify(mobile))

  await viewport(1440, 900, false)
  await navigate('/v1/vocabulary')
  await sleep(400)
  const glass = await evaluate(`(() => {
    const button = document.querySelector('.v1-topbar-primary')
    const style = getComputedStyle(button)
    const content = getComputedStyle(document.querySelector('.v1-content'))
    const parse = (value) => (value.match(/\\d+/g) || []).map(Number)
    const luminance = ([r, g, b]) => {
      const convert = (value) => { const next = value / 255; return next <= 0.03928 ? next / 12.92 : ((next + 0.055) / 1.055) ** 2.4 }
      return 0.2126 * convert(r) + 0.7152 * convert(g) + 0.0722 * convert(b)
    }
    const fg = parse(style.color)
    // Parse RGB stops, not the leading 135deg gradient angle.
    const stops = Array.from(style.backgroundImage.matchAll(/rgb\\([^)]*\\)/g), match => parse(match[0]))
    const fgLuminance = luminance(fg)
    const ratios = stops.map(stop => {
      const bgLuminance = luminance(stop)
      return (Math.max(fgLuminance, bgLuminance) + 0.05) / (Math.min(fgLuminance, bgLuminance) + 0.05)
    })
    const ratio = stops.length === 2 && stops.every(stop => stop.length === 3) ? Math.min(...ratios) : 0
    return { color: style.color, background: style.backgroundImage, backdrop: content.backdropFilter || content.webkitBackdropFilter, border: content.borderTopWidth, contrast: Number(ratio.toFixed(2)), stops, ratios }
  })()`)
  record('UX：主按钮深色文字在浅蓝 CTA 上≥4.5:1 且壳层为玻璃', glass.contrast >= 4.5 && glass.backdrop !== 'none' && glass.border !== '0px', JSON.stringify(glass))

  await client.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
  await sleep(250)
  const reduced = await evaluate(`(() => { const style = getComputedStyle(document.querySelector('.v1-topbar-primary')); return { transition: style.transitionDuration, transform: style.transform } })()`)
  const reducedSeconds = parseFloat(reduced.transition)
  record('UX：prefers-reduced-motion 减少按钮动效', reducedSeconds <= 0.001 && reduced.transform === 'none', JSON.stringify(reduced))
  await client.send('Emulation.setEmulatedMedia', { features: [] })

  const isolation = await evaluate(`(() => {
    const b = window.__VM_V1_TEST__
    const accountId = b.account.currentAccount?.id
    const keys = Object.keys(localStorage).filter((key) => key.startsWith('vm-v1-library-v1::'))
    return { accountId, keys, currentKey: localStorage.getItem('vm-v1-library-v1::' + accountId)?.length ?? 0 }
  })()`)
  record('UX：词库继续使用账户命名空间隔离', Boolean(isolation.accountId) && isolation.keys.includes(`vm-v1-library-v1::${isolation.accountId}`) && isolation.currentKey > 0, JSON.stringify(isolation))

  // R7.1: additive sense metadata, old records unchanged; real store and rendered rows.
  const posProbe = await evaluate(`(() => {
    const l=window.__VM_V1_TEST__.library
    const created=l.addWord({term:'uxposprobe',partOfSpeech:'n.',definitions:['名词释义'],notebookId:'v1-nb-academic'})
    const w=l.getWord(created.wordId)
    const verb=l.addDefinition(w.id,'动词释义','v.')
    const unknown=l.addDefinition(w.id,'无词性释义',null)
    const duplicate=l.addDefinition(w.id,'另一名词释义','n.')
    const before=l.toRow(w)
    const original=w.definitions[0]
    const copied=l.copyDefinition(w.id,original.id)
    const copyOK=copied.partOfSpeech==='n.'&&copied.sourceSnapshot===original.sourceSnapshot&&copied.copiedFromId===original.id
    l.softDeleteDefinition(w.id,verb.id)
    const deleted=l.toRow(w).partOfSpeech
    l.restoreDefinition(w.id,verb.id)
    const restored=l.toRow(w).partOfSpeech
    const legacy=l.addWord({term:'uxposlegacy',partOfSpeech:'adj.',definitions:['旧一','旧二']})
    const old=l.getWord(legacy.wordId)
    const legacyOK=old.definitions.every(d=>d.partOfSpeech===undefined)&&l.toRow(old).partOfSpeech==='adj.'
    const protectedWord=l.activeWords.find(w=>w.definitions.some(d=>d.isSystem))
    const system=protectedWord.definitions.find(d=>d.isSystem)
    const protectedResult=l.updateDefinition(protectedWord.id,system.id,'不可修改','v.')
    return {id:w.id,before,deleted,restored,copyOK,legacyOK,protectedResult,unknown:unknown.partOfSpeech,duplicate:duplicate.partOfSpeech}
  })()`)
  record('R7.1：真实逐释义词性聚合去重且空词性保留',posProbe.before.partOfSpeech==='n. / v.'&&posProbe.before.partsOfSpeech.length===2&&posProbe.before.definition.includes('无词性释义')&&posProbe.unknown===null,JSON.stringify(posProbe))
  record('R7.1：删除恢复词性、复制来源及系统保护、旧数据兼容',posProbe.deleted==='n.'&&posProbe.restored==='n. / v.'&&posProbe.copyOK&&posProbe.legacyOK&&posProbe.protectedResult.result==='protected',JSON.stringify(posProbe))
  await setInput('.v1-topbar-search input','uxposprobe')
  await sleep(450)
  const posRow=await evaluate(`({rows:document.querySelectorAll('.v1-library-table tbody tr').length,pos:document.querySelector('.v1-library-table tbody .v1-pos')?.textContent?.trim()})`)
  record('R7.1：多词性只显示一行且聚合词性',posRow.rows===1&&posRow.pos==='n. / v.',JSON.stringify(posRow))
  const setPos = async value => evaluate(`(() => {const el=document.querySelector('.v1-select-control select');if(!el)return false;el.value=${JSON.stringify(value)};el.dispatchEvent(new Event('change',{bubbles:true}));return true})()`)
  await setPos('n.')
  await sleep(350)
  const nounRows=await evaluate(`document.querySelectorAll('.v1-library-table tbody tr').length`)
  await setPos('v.')
  await sleep(350)
  const verbRows=await evaluate(`document.querySelectorAll('.v1-library-table tbody tr').length`)
  await setPos('adj.')
  await sleep(350)
  const unrelatedRows=await evaluate(`document.querySelectorAll('.v1-library-table tbody tr').length`)
  record('R7.1：全词性筛选命中同一个词且不误命中',nounRows===1&&verbRows===1&&unrelatedRows===0,JSON.stringify({nounRows,verbRows,unrelatedRows}))
  await setPos('all')
  await setInput('.v1-topbar-search input','')
  await evaluate(`window.__VM_V1_TEST__.library.resetSeed()`)
  await sleep(500)

  // Measure a real route transition, not a click on the current route.
  await navigate('/v1/home')
  const stressCount = await evaluate(`window.__VM_V1_TEST__.loadStressVocabularyForTests(50000)`)
  const measured = await evaluate(`(async () => {
    const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve))
    const ready=async (predicate,start,label)=>{
      while(!predicate()){
        if(performance.now()-start>10000)throw new Error(label+' did not become ready')
        await frame()
      }
      await frame();await frame()
      if(!predicate())throw new Error(label+' was not stable')
      return Math.round(performance.now()-start)
    }
    const rows=()=>document.querySelectorAll('.v1-library-table tbody tr')
    const term=()=>document.querySelector('.v1-library-table tbody .v1-term')?.textContent?.trim()
    const matches=()=>Number(document.querySelector('.v1-a514-match-count')?.textContent?.trim().split(' ')[0])
    const total=window.__VM_V1_TEST__.library.activeWords.length
    const routeLink=document.querySelector('a[href="/v1/vocabulary"]')
    if(location.pathname!=='/v1/home'||!routeLink||document.querySelector('.v1-library-table'))throw new Error('Invalid performance start route')
    await frame();await frame()
    const routeStart=performance.now()
    routeLink.click()
    const routeMs=await ready(()=>location.pathname==='/v1/vocabulary'&&rows().length===50&&matches()===total,routeStart,'vocabulary route')
    const stress={words:total,rows:rows().length,title:document.querySelector('.v1-topbar-title h1')?.textContent?.trim(),first:term()}
    const input=document.querySelector('.v1-topbar-search input')
    if(!input)throw new Error('Missing search field')
    const setQuery=value=>{
      const setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')?.set
      if(setter)setter.call(input,value);else input.value=value
      input.dispatchEvent(new Event('input',{bubbles:true}))
      input.dispatchEvent(new Event('change',{bubbles:true}))
    }
    const searchStart=performance.now()
    setQuery('uxstress049999')
    const searchMs=await ready(()=>rows().length===1&&term()==='uxstress049999'&&matches()===1,searchStart,'search')
    const stressSearch={rows:rows().length,term:term()}
    const clearStart=performance.now()
    setQuery('')
    const clearMs=await ready(()=>rows().length===50&&matches()===total,clearStart,'clear search')
    const more=document.querySelector('.v1-load-more')
    if(!more)throw new Error('Missing load more')
    const moreStart=performance.now()
    more.click()
    const moreMs=await ready(()=>rows().length===100&&matches()===total,moreStart,'load more')
    return {stress,stressSearch,stressMore:rows().length,routeMs,searchMs,clearMs,moreMs}
  })()`)
  const { stress, stressSearch, stressMore, routeMs, searchMs, clearMs, moreMs } = measured
  record('UX-CR-04：50k 合成词压力下首屏仍 50 行、全量搜索可定位末尾词', stressCount >= 50050 && stress.rows === 50 && stress.words >= 50050 && stressSearch.term === 'uxstress049999', JSON.stringify({ stressCount, stress, stressSearch, routeMs, searchMs, clearMs, moreMs, measurement: 'browser-performance-now / actual rendered result + two frames; warm SPA route from home; dev mock only' }))
  record('UX-CR-04：50k 压力下加载更多从 50 增至 100', stressMore === 100, `rows=${stressMore}; moreMs=${moreMs}`)
  record('UX-CR-04：50k 前端模拟性能目标（首屏≤2000ms、搜索≤500ms）',routeMs<=2000&&searchMs<=500,JSON.stringify({routeMs,searchMs,clearMs,moreMs,scope:'CI headless Vite dev / synthetic fixture; not production SLA'}))

  await evaluate('window.__VM_V1_TEST__.library.resetSeed()')
  await evaluate('window.__VM_V1_TEST__.library.setPersistencePausedForTests(false)')
  await client.send('Page.reload', { ignoreCache: true })
  await sleep(1200)

  record('UX 控制台错误', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '))
  await writeFile(join(OUT_DIR, 'ux-rules-result.json'), JSON.stringify(results, null, 2))
  const failed = results.filter((result) => !result.pass)
  console.log('\n============ M2-UX 规则测试结果 ============')
  console.log(`总计 ${results.length} 项，通过 ${results.length - failed.length} 项，失败 ${failed.length} 项`)
  failed.forEach((result) => console.log(`- ${result.name}: ${result.detail}`))
  client.close()
  process.exit(failed.length ? 1 : 0)
}

main().catch((error) => {
  console.error('M2-UX 规则测试错误:', error)
  process.exit(1)
})
