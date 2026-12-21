<template>
  <section v-if="!doc" class="v1-page v1-reader-page">
    <V1StatusState type="empty" title="文档不存在或已被永久删除" description="请返回文档库重新选择。">
      <RouterLink class="v1-button v1-button--primary" to="/v1/documents">返回文档库</RouterLink>
    </V1StatusState>
  </section>
  <section v-else class="v1-page v1-reader-page a514-reader" :class="{ 'is-focus': focusMode, 'is-preview': readonly, 'is-pdf': pdfControlsVisible }">
    <header class="v1-reader-toolbar">
      <div class="v1-reader-toolbar-left">
        <button type="button" class="v1-button v1-button--ghost" @click="goBack">← 文档库</button>
        <button type="button" class="v1-icon-button" :aria-label="leftOpen ? '收起导航' : '展开导航'" :aria-expanded="leftOpen && !focusMode" @click="leftOpen = !leftOpen">☰</button>
        <div class="v1-reader-title">
          <strong :title="doc.displayName">{{ doc.displayName }}</strong>
          <span :title="doc.originalName">{{ doc.kind === 'pdf' ? (server ? 'PDF' : '模拟 PDF 页') : '网页阅读' }} · {{ doc.originalName }}</span>
        </div>
      </div>

      <div class="v1-reader-toolbar-center">
        <input v-model="searchQuery" class="v1-reader-search" placeholder="原文搜索词/短语" aria-label="原文搜索" />
        <span v-if="searchQuery" class="v1-reader-search-count">{{ searchMatches.length ? searchIndex + 1 : 0 }}/{{ searchMatches.length }}</span>
        <button v-if="searchQuery" type="button" class="v1-icon-button" aria-label="上一处" @click="stepSearch(-1)">↑</button>
        <button v-if="searchQuery" type="button" class="v1-icon-button" aria-label="下一处" @click="stepSearch(1)">↓</button>
        <details class="v1-reader-search-options">
          <summary aria-label="原文搜索选项">选项</summary>
          <div class="a514-reader-search-menu">
            <label><input v-model="wholeWord" type="checkbox" /> 全词</label>
            <label><input v-model="caseSensitive" type="checkbox" /> 区分大小写</label>
          </div>
        </details>
      </div>

      <div class="v1-reader-toolbar-right">
        <details class="v1-reader-settings">
          <summary aria-label="阅读设置">Aa</summary>
          <div class="v1-reader-settings-panel">
            <label>字体 <input v-model.number="readingDraft.fontSize" type="range" min="14" max="24" @change="saveReading" /></label>
            <label>行距 <input v-model.number="readingDraft.lineHeight" type="range" min="1.4" max="2.2" step="0.05" @change="saveReading" /></label>
            <label>宽度 <input v-model.number="readingDraft.width" type="range" min="520" max="900" step="20" @change="saveReading" /></label>
            <label>候选面板宽度 <input v-model.number="candidateWidth" type="range" min="285" max="560" step="5" aria-label="候选面板宽度" @change="saveCandidateWidth" /></label>
            <button type="button" class="v1-text-button" @click="resetReading">恢复默认</button>
          </div>
        </details>
        <button type="button" class="v1-button v1-button--ghost" :aria-pressed="highlightEnabled" @click="toggleHighlight">{{ highlightEnabled ? '高亮开' : '高亮关' }}</button>
        <button type="button" class="v1-button v1-button--ghost" :aria-pressed="focusMode" @click="focusMode = !focusMode">{{ focusMode ? '退出专注' : '专注' }}</button>
        <button type="button" class="v1-button v1-button--ghost" @click="infoOpen = true">信息</button>
        <button type="button" class="v1-button v1-button--secondary" :aria-expanded="candidateOpen && !focusMode" @click="toggleCandidates">{{ candidateOpen ? '隐藏候选' : '显示候选' }}</button>
      </div>
    </header>

    <div v-if="sourceMode" class="v1-reader-banner">
      词汇来源定位 · 不覆盖正常阅读进度
      <button type="button" class="v1-text-button" @click="switchToNormalReading">切换为正常阅读</button>
    </div>
    <div v-if="homeEntry" class="v1-reader-banner">
      首页最近文档入口 · 从开头阅读，不覆盖已保存进度
    </div>
    <div v-if="readonly" class="v1-reader-banner readonly">回收站只读预览：原文/候选状态可查看，编辑、手选、审核、笔记和书签写入均被禁止。</div>
    <div v-if="pdfControlsVisible" class="v1-reader-pdfbar">
      <span>{{ currentPage + 1 }} / {{ doc.pages.length }}</span>
      <input v-model.number="pageInput" type="number" min="1" :max="doc.pages.length" aria-label="跳转页码" @keyup.enter="jumpPage" />
      <button type="button" class="v1-text-button" @click="jumpPage">跳转</button>
      <button type="button" class="v1-text-button" @click="setZoom('fit-width')">适宽</button>
      <button type="button" class="v1-text-button" @click="setZoom('fit-page')">适页</button>
      <button type="button" class="v1-text-button" @click="setZoom('100')">100%</button>
      <button type="button" class="v1-text-button" @click="zoomOut">−</button>
      <span>{{ zoomLabel }}</span>
      <input :value="typeof zoom === 'number' ? zoom : 100" type="number" min="60" max="180" aria-label="自定义缩放" @change="setCustomZoom" />
      <button type="button" class="v1-text-button" @click="zoomIn">＋</button>
      <button type="button" class="v1-text-button" @click="rotatePages">旋转 ±90°</button>
      <button type="button" class="v1-text-button" @click="rotation = 0">恢复原向</button>
      <span class="v1-mock-note">{{ server ? 'PDF 原色显示' : '合成模拟页；颜色不随深色反转' }}</span>
    </div>

    <div class="v1-reader-body" :class="{ 'has-left': leftOpen && !focusMode, 'has-candidates': candidateOpen && !focusMode }" :style="{ '--reader-width': `${readingDraft.width}px`, '--reader-font': `${readingDraft.fontSize}px`, '--reader-line': String(readingDraft.lineHeight), '--a514-candidate-width': `${candidateWidth}px` }">
      <aside v-if="leftOpen && !focusMode" class="v1-reader-left">
        <div class="v1-reader-left-tabs">
          <button v-for="tab in leftTabs" :key="tab.value" type="button" :class="{ active: leftTab === tab.value }" :aria-pressed="leftTab === tab.value" @click="leftTab = tab.value">{{ tab.label }}</button>
        </div>
        <div v-if="leftTab === 'outline'" class="v1-reader-left-content">
          <div v-for="entry in doc.outline" :key="`${entry.title}-${entry.pageIndex}`" class="v1-reader-outline-entry">
            <button type="button" @click="jumpToPage(entry.pageIndex)">
              <strong>{{ entry.title }}</strong><span>P{{ entry.pageIndex + 1 }}</span>
            </button>
            <button
              v-for="child in entry.children ?? []"
              :key="child.title"
              type="button"
              class="child"
              @click="jumpToPage(child.pageIndex)"
            >{{ child.title }} · P{{ child.pageIndex + 1 }}</button>
          </div>
          <p v-if="!doc.outline.length" class="v1-empty-detail">本文档没有内置大纲（不自动生成）。</p>
        </div>
        <div v-else-if="leftTab === 'bookmarks'" class="v1-reader-left-content">
          <button v-if="!readonly" type="button" class="v1-button v1-button--secondary" @click="addBookmark">在当前位置添加书签</button>
          <article v-for="bookmark in doc.bookmarks" :key="bookmark.id" class="v1-reader-bookmark">
            <button type="button" @click="jumpToPage(bookmark.pageIndex)">{{ bookmark.name }}</button>
            <div>
              <button v-if="!readonly" type="button" class="v1-text-button" @click="renameBookmark(bookmark.id)">改名</button>
              <button v-if="!readonly" type="button" class="v1-text-button danger" @click="server ? server.command('removeBookmark',{doc:doc.id,bookmark:bookmark.id}) : store.deleteBookmark(doc.id, bookmark.id)">删除</button>
            </div>
          </article>
          <p v-if="!doc.bookmarks.length" class="v1-empty-detail">暂无书签。</p>
        </div>
        <div v-else class="v1-reader-thumbnails">
          <button v-for="page in doc.pages" :key="page.index" type="button" :class="{ active: page.index === currentPage }" @click="jumpToPage(page.index)">
            <span class="v1-reader-thumb-page">{{ page.text ? page.text.slice(0, 80) : '无文本页' }}</span>
            <span>{{ page.label }}</span>
          </button>
        </div>
      </aside>

      <main ref="readerScroll" class="v1-reader-main" @scroll.passive="onScroll">
        <div class="v1-reader-pages">
          <section
            v-for="page in doc.pages"
            :key="page.index"
            class="v1-read-page"
            :class="{ 'is-empty-page': !page.text, 'is-rotated': rotation !== 0 }"
            :data-page-index="page.index"
            :style="pageStyle"
          >
            <div class="v1-read-page-label">
              <span>{{ page.label }}</span>
              <span v-if="page.simulated" class="v1-status-badge">模拟 PDF 页</span>
              <span v-if="!page.text" class="v1-status-badge warning">无文本层 · 不可搜索/选择/提取</span>
              <span v-else-if="page.parseStatus === 'failed'" class="v1-status-badge danger">{{ page.failureReason }}</span>
            </div>
            <V1PdfPage v-if="server && page.layout" :layout="page.layout" :index="page.index"
              :document-id="doc.id" :segments="pageSegments(page)" :selected="selectedOccurrenceId"
              @select="selectOccurrence" />
            <div v-else-if="page.text" class="v1-read-text" :data-page-index="page.index">
              <template v-for="segment in pageSegments(page)" :key="segment.key">
                <span
                  v-if="segment.kind === 'empty'"
                  class="v1-read-seg"
                  :class="{ 'v1-search-hit': segment.search }"
                  :data-start="segment.start"
                  :data-end="segment.end"
                >{{ segment.text }}</span>
                <span
                  v-else
                  class="v1-read-seg"
                  :class="[`candidate-${segment.status}`, { 'v1-search-hit': segment.search, 'is-selected': selectedOccurrenceId === segment.occurrenceId }]"
                  :data-candidate-id="segment.candidateId"
                  :data-occurrence-id="segment.occurrenceId"
                  :data-start="segment.start"
                  :data-end="segment.end"
                  @click="selectOccurrence(segment.candidateId, segment.occurrenceId)"
                >{{ segment.text }}</span>
              </template>
            </div>
            <div v-else class="v1-read-empty-page">扫描/无文本页，仅可浏览模拟页，不提供 OCR、文本搜索或提取。</div>
          </section>
          <div class="v1-reader-bottom-actions">
            <button type="button" class="v1-text-button" @click="backToStart">回到开头</button>
            <span class="v1-mock-note">原文不可编辑；改变内容需重新导入。{{ server ? '' : 'PDF 为模拟页。' }}</span>
          </div>
        </div>
      </main>

      <V1CandidatePanel
        v-if="candidateOpen && !focusMode"
        :document-id="doc.id"
        :readonly="readonly"
        class="v1-reader-candidates"
        @focus-occurrence="focusOccurrence"
      />
    </div>

    <el-drawer v-model="infoOpen" title="文档信息" size="360px" class="v1-drawer">
      <div class="v1-reader-info">
        <div><span>原文件名</span><strong>{{ doc.originalName }}</strong></div>
        <div><span>显示名</span><strong>{{ doc.displayName }}</strong></div>
        <div><span>类型/大小</span><strong>{{ documentKindLabel(doc) }} · {{ formatBytes(doc.sizeBytes) }}</strong></div>
        <div><span>文件夹</span><strong>{{ doc.folderNameSnapshot || '未分类' }}</strong></div>
        <div><span>导入时间</span><strong>{{ formatDateTime(doc.importedAt) }}</strong></div>
        <div><span>最近阅读</span><strong>{{ formatDateTime(doc.lastReadAt) }}</strong></div>
        <div><span>逻辑版本</span><strong>v{{ doc.contentIdentity }}</strong></div>
        <div v-if="doc.textEncoding"><span>TXT 编码</span><strong>{{ doc.textEncoding }} · {{ doc.encodingNote }}</strong></div>
        <label class="v1-form-row">
          <span>文档笔记</span>
          <textarea v-model="noteDraft" rows="6" :disabled="readonly" placeholder="纯文本笔记，暂停输入后自动保存" @input="scheduleNoteSave" />
        </label>
        <div class="v1-reader-note-state">
          <span>{{ noteStatusLabel }}</span>
          <button v-if="noteSaveError" type="button" class="v1-text-button" @click="saveNoteNow">重试保存</button>
          <button type="button" class="v1-text-button" @click="noteSaveError = false">清空错误提示</button>
        </div>
        <details v-if="isDev && !readonly" class="v1-doc-debug">
          <summary>调试</summary>
          <label><input v-model="noteSimulateFailure" type="checkbox" /> 下次笔记保存失败</label>
        </details>
      </div>
    </el-drawer>
    <p v-if="!readonly && selectionText" class="v1-reader-manual-bar">
      已选中“{{ selectionText }}”
      <button type="button" class="v1-button v1-button--secondary" @click="addManual">手选为候选</button>
      <button type="button" class="v1-text-button" @click="selectionText = ''">取消</button>
    </p>
  </section>
</template>

<script setup lang="ts">
import { useConnection } from '@/v1/api/connection'
import V1PdfPage from '@/v1/components/documents/V1PdfPage.vue'
const server = useConnection()
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useV1DocumentStore } from '@/v1/stores/documents'
import { useV1LibraryStore } from '@/v1/stores/library'
import { candidateLabel, documentKindLabel, formatBytes, formatDateTime } from '@/v1/documents/format'
import type { V1Document, V1DocumentCandidate, V1DocumentPage } from '@/v1/documents/types'
import V1StatusState from '@/v1/components/common/V1StatusState.vue'
import V1CandidatePanel from '@/v1/components/documents/V1CandidatePanel.vue'

interface ReadSegment {
  key: string
  text: string
  kind: 'empty' | 'candidate'
  candidateId?: string
  occurrenceId?: string
  status?: V1DocumentCandidate['status']
  search: boolean
  start: number
  end: number
}

interface PendingTextSelection {
  pageIndex: number
  startOffset: number
  endOffset: number
  text: string
}

const isDev = import.meta.env.DEV

const route = useRoute()
const router = useRouter()
const store = useV1DocumentStore()
const library = useV1LibraryStore()
const documentId = computed(() => String(route.params.documentId ?? ''))
const doc = computed(() => store.getDocument(documentId.value, true))
const readonly = computed(() => Boolean(doc.value?.deletedAt) || route.query.preview === '1')
const sourceMode = ref(route.query.source === '1')
const homeEntry = ref(route.query.from === 'home')
const homeUserActive = ref(false)
const focusMode = ref(false)
const leftOpen = ref(true)
const leftTab = ref<'outline' | 'bookmarks' | 'thumbs'>('outline')
const candidateOpen = ref(store.device.candidatePanelOpen)
const candidateWidth = ref(store.device.candidatePanelWidth)
const highlightEnabled = ref(store.device.highlightEnabled)
const infoOpen = ref(false)
const readerScroll = ref<HTMLElement | null>(null)
const currentPage = ref(0)
const pageInput = ref(1)
const zoom = ref<'fit-width' | 'fit-page' | '100' | number>(store.device.pdfZoom ?? 'fit-width')
const rotation = ref(0)
const searchQuery = ref('')
const wholeWord = ref(false)
const caseSensitive = ref(false)
const searchIndex = ref(0)
const selectedOccurrenceId = ref('')
const selectionText = ref('')
const pendingSelection = ref<PendingTextSelection | null>(null)
const noteDraft = ref('')
const noteSimulateFailure = ref(false)
const noteSaveError = ref(false)
const noteStatus = ref<'idle' | 'saving' | 'saved' | 'failed'>('idle')
const readingKind = computed<'pdf' | 'text'>(() => (doc.value?.kind === 'pdf' ? 'pdf' : 'text'))
const readingDraft = ref({ ...store.readingProfiles[readingKind.value] })
let noteTimer: ReturnType<typeof setTimeout> | null = null
let saveTimer: ReturnType<typeof setTimeout> | null = null

const leftTabs = [
  { value: 'outline' as const, label: '目录' },
  { value: 'bookmarks' as const, label: '书签' },
  { value: 'thumbs' as const, label: '缩略图' },
]
const pdfControlsVisible = computed(() => doc.value?.kind === 'pdf')
const zoomLabel = computed(() => (typeof zoom.value === 'number' ? `${zoom.value}%` : zoom.value === 'fit-width' ? '适宽' : zoom.value === 'fit-page' ? '适页' : '100%'))
const pageStyle = computed(() => {
  const scale = typeof zoom.value === 'number' ? zoom.value / 100 : zoom.value === 'fit-page' ? 0.82 : 1
  return {
    width: `${Math.max(320, 640 * scale)}px`,
    transform: rotation.value ? `rotate(${rotation.value}deg)` : undefined,
  }
})
const noteStatusLabel = computed(() => {
  if (noteStatus.value === 'saving') return '保存中…'
  if (noteStatus.value === 'saved') return `已保存 ${doc.value?.noteSavedAt ? formatDateTime(doc.value.noteSavedAt) : ''}`
  if (noteStatus.value === 'failed') return '保存失败，输入已保留'
  return '暂停输入后自动保存'
})
const searchMatches = computed(() => {
  const query = searchQuery.value
  if (!query || !doc.value) return []
  const matches: Array<{ pageIndex: number; start: number; end: number }> = []
  for (const page of doc.value.pages) {
    if (!page.text) continue
    const haystack = caseSensitive.value ? page.text : page.text.toLowerCase()
    const needle = caseSensitive.value ? query : query.toLowerCase()
    let offset = 0
    while (offset <= haystack.length - needle.length) {
      const found = haystack.indexOf(needle, offset)
      if (found < 0) break
      const before = found === 0 ? '' : page.text[found - 1]
      const after = page.text[found + needle.length] ?? ''
      const wholeOk = !wholeWord.value || (!/[A-Za-z]/.test(before) && !/[A-Za-z]/.test(after))
      if (wholeOk) matches.push({ pageIndex: page.index, start: found, end: found + needle.length })
      offset = found + Math.max(1, needle.length)
    }
  }
  return matches
})

function pageSegments(page: V1DocumentPage): ReadSegment[] {
  if (!page.text || !doc.value) return []
  const candidates = store.candidatesFor(doc.value.id)
  const marks: Array<{ start: number; end: number; candidate?: V1DocumentCandidate; occurrenceId?: string; search?: boolean }> = []
  if (highlightEnabled.value) {
    for (const candidate of candidates) {
      for (const occurrence of candidate.occurrences) {
        if (occurrence.pageIndex === page.index) {
          marks.push({ start: occurrence.startOffset, end: occurrence.endOffset, candidate, occurrenceId: occurrence.id })
        }
      }
    }
  }
  for (const match of searchMatches.value) {
    if (match.pageIndex === page.index) marks.push({ start: match.start, end: match.end, search: true })
  }
  const boundaries = new Set<number>([0, page.text.length])
  for (const mark of marks) {
    boundaries.add(Math.max(0, Math.min(page.text.length, mark.start)))
    boundaries.add(Math.max(0, Math.min(page.text.length, mark.end)))
  }
  const points = [...boundaries].sort((a, b) => a - b)
  const segments: ReadSegment[] = []
  for (let index = 0; index < points.length - 1; index += 1) {
    const start = points[index]
    const end = points[index + 1]
    if (end <= start) continue
    const activeCandidate = [...marks].reverse().find((mark) => mark.candidate && mark.start <= start && mark.end >= end)
    const activeSearch = marks.find((mark) => mark.search && mark.start <= start && mark.end >= end)
    segments.push({
      key: `${page.index}-${start}-${end}-${activeCandidate?.candidate?.id ?? 'plain'}-${activeSearch ? 'search' : ''}`,
      text: page.text.slice(start, end),
      start,
      end,
      kind: activeCandidate?.candidate ? 'candidate' : 'empty',
      candidateId: activeCandidate?.candidate?.id,
      occurrenceId: activeCandidate?.occurrenceId,
      status: activeCandidate?.candidate?.status,
      search: Boolean(activeSearch),
    })
  }
  return segments
}

function selectOccurrence(candidateId?: string, occurrenceId?: string): void {
  if (!candidateId || !occurrenceId) return
  selectedOccurrenceId.value = occurrenceId
  pageInput.value = currentPage.value + 1
}

function focusOccurrence(candidateId: string, occurrenceId: string): void {
  const candidate = store.getCandidate(candidateId)
  const occurrence = candidate?.occurrences.find((item) => item.id === occurrenceId)
  if (!occurrence) return
  selectedOccurrenceId.value = occurrenceId
  jumpToOffset(occurrence.pageIndex, occurrence.startOffset)
}

function scrollToPage(pageIndex: number): void {
  const element = readerScroll.value?.querySelector(`[data-page-index="${pageIndex}"]`)
  element?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

function jumpToOffset(pageIndex: number, startOffset: number): void {
  if (!doc.value) return
  currentPage.value = Math.max(0, Math.min(doc.value.pages.length - 1, pageIndex))
  pageInput.value = currentPage.value + 1
  nextTick(() => {
    const page = readerScroll.value?.querySelector(`[data-page-index="${currentPage.value}"]`) as HTMLElement | null
    const segments = [...(page?.querySelectorAll<HTMLElement>('.v1-read-seg[data-start]') ?? [])]
    const target =
      segments.find((segment) => {
        const start = Number(segment.dataset.start ?? 0)
        const end = Number(segment.dataset.end ?? 0)
        return startOffset >= start && startOffset < end
      }) ?? segments.find((segment) => Number(segment.dataset.start ?? 0) >= startOffset)
    if (target) target.scrollIntoView({ behavior: 'smooth', block: 'center' })
    else scrollToPage(currentPage.value)
    if (!readonly.value) saveProgress()
  })
}

function jumpToPage(pageIndex: number): void {
  if (!doc.value) return
  currentPage.value = Math.max(0, Math.min(doc.value.pages.length - 1, pageIndex))
  pageInput.value = currentPage.value + 1
  nextTick(() => {
    scrollToPage(currentPage.value)
    if (!readonly.value) saveProgress()
  })
}

function jumpPage(): void {
  const index = Math.max(0, Math.min((doc.value?.pages.length ?? 1) - 1, (pageInput.value || 1) - 1))
  jumpToPage(index)
}

let initialScrollSettled = false

function onScroll(): void {
  const container = readerScroll.value
  if (!container || !doc.value || !initialScrollSettled) return
  const children = [...container.querySelectorAll<HTMLElement>('.v1-read-page')]
  let nearest = 0
  let best = Number.POSITIVE_INFINITY
  for (const child of children) {
    const distance = Math.abs(child.offsetTop - container.scrollTop)
    if (distance < best) {
      best = distance
      nearest = Number(child.dataset.pageIndex ?? 0)
    }
  }
  if (nearest !== currentPage.value) {
    currentPage.value = nearest
    pageInput.value = nearest + 1
  }
  if (!readonly.value && !sourceMode.value && (!homeEntry.value || homeUserActive.value)) {
    if (saveTimer) clearTimeout(saveTimer)
    saveTimer = setTimeout(() => saveProgress(), 400)
  }
}

function markHomeUserActive(): void {
  if (homeEntry.value) homeUserActive.value = true
}

function saveProgress(): void {
  if (!doc.value || readonly.value || sourceMode.value) return
  // 首页最近文档进入只改变本次阅读起点；未实际交互前不覆盖原保存进度。
  if (homeEntry.value && !homeUserActive.value) return
  if (server) {
    void server.mark('position',{doc:doc.value.id,page:currentPage.value,scroll:Math.max(0,Math.round(readerScroll.value?.scrollTop ?? 0))})
    return
  }
  store.updateReadingPosition(doc.value.id, {
    pageIndex: currentPage.value,
    textOffset: 0,
    scrollTop: Math.round(readerScroll.value?.scrollTop ?? 0),
  })
}

function backToStart(): void {
  jumpToPage(0)
  if (readerScroll.value) readerScroll.value.scrollTop = 0
}

function stepSearch(direction: 1 | -1): void {
  if (!searchMatches.value.length) return
  searchIndex.value = (searchIndex.value + direction + searchMatches.value.length) % searchMatches.value.length
  const match = searchMatches.value[searchIndex.value]
  jumpToOffset(match.pageIndex, match.start)
}

watch(searchQuery, () => {
  searchIndex.value = 0
  if (searchMatches.value.length) jumpToOffset(searchMatches.value[0].pageIndex, searchMatches.value[0].start)
})
watch([wholeWord, caseSensitive], () => {
  searchIndex.value = 0
})

function preserveReadingPage(): void {
  const page = currentPage.value
  nextTick(() => scrollToPage(page))
}

function setZoom(value: 'fit-width' | 'fit-page' | '100'): void {
  zoom.value = value
  store.setDevicePrefs({ pdfZoom: value })
  preserveReadingPage()
}
function setCustomZoom(event: Event): void {
  const value = Number((event.target as HTMLInputElement).value)
  if (!Number.isFinite(value)) return
  zoom.value = Math.max(60, Math.min(180, value))
  store.setDevicePrefs({ pdfZoom: zoom.value })
  preserveReadingPage()
}
function zoomIn(): void {
  const current = typeof zoom.value === 'number' ? zoom.value : 100
  zoom.value = Math.min(180, current + 10)
  store.setDevicePrefs({ pdfZoom: zoom.value })
  preserveReadingPage()
}
function zoomOut(): void {
  const current = typeof zoom.value === 'number' ? zoom.value : 100
  zoom.value = Math.max(60, current - 10)
  store.setDevicePrefs({ pdfZoom: zoom.value })
  preserveReadingPage()
}
function rotatePages(): void {
  rotation.value = (rotation.value + 90) % 360
  preserveReadingPage()
}

function toggleHighlight(): void {
  highlightEnabled.value = !highlightEnabled.value
  store.setDevicePrefs({ highlightEnabled: highlightEnabled.value })
}

function toggleCandidates(): void {
  candidateOpen.value = !candidateOpen.value
  store.setDevicePrefs({ candidatePanelOpen: candidateOpen.value })
}

function saveCandidateWidth(): void {
  store.setDevicePrefs({ candidatePanelWidth: candidateWidth.value })
}

function saveReading(): void {
  store.updateReadingPrefs(readingDraft.value, readingKind.value)
}
function resetReading(): void {
  store.resetReadingPrefs(readingKind.value)
  readingDraft.value = { ...store.readingProfiles[readingKind.value] }
}

function addBookmark(): void {
  if (!doc.value) return
  if (server) {
    const page=doc.value.pages[currentPage.value]
    if (!page) return
    if (doc.value.bookmarks.some(b=>b.pageIndex===page.index)) {
      ElMessage.info('该位置已有书签')
      return
    }
    const title=page.label+(page.text?' · '+Array.from(page.text.slice(0,60)).slice(0,28).join('').replace(/\s+/g,' ').trim():'')
    void server.command('bookmark',{doc:doc.value.id,page:page.index,title})
    return
  }
  const result = store.addBookmark(doc.value.id, { pageIndex: currentPage.value, textOffset: 0 })
  if (result.result === 'duplicate') ElMessage.info('该位置已有书签')
  else ElMessage.success('已添加书签')
}

async function renameBookmark(bookmarkId: string): Promise<void> {
  if (!doc.value) return
  const bookmark = doc.value.bookmarks.find((item) => item.id === bookmarkId)
  const answer = await ElMessageBox.prompt('书签名称', '重命名书签', {
    confirmButtonText: '保存',
    inputValue: bookmark?.name ?? '',
    inputPattern: /\S+/,
  }).catch(() => null)
  if (answer && server) {
    await server.command('renameBookmark',{doc:doc.value.id,bookmark:bookmarkId,title:answer.value})
    return
  }
  if (answer) store.updateBookmark(doc.value.id, bookmarkId, answer.value)
}

function selectedTextRange(): PendingTextSelection | null {
  if (!doc.value) return null
  const selection = window.getSelection()
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return null
  const range = selection.getRangeAt(0)
  const startRoot = (range.startContainer.nodeType === Node.TEXT_NODE
    ? range.startContainer.parentElement
    : (range.startContainer as HTMLElement))?.closest('.v1-read-text') as HTMLElement | null
  const endRoot = (range.endContainer.nodeType === Node.TEXT_NODE
    ? range.endContainer.parentElement
    : (range.endContainer as HTMLElement))?.closest('.v1-read-text') as HTMLElement | null
  if (!startRoot || startRoot !== endRoot) return null
  const pageIndex = Number(startRoot.dataset.pageIndex ?? -1)
  const page = doc.value.pages.find((item) => item.index === pageIndex)
  if (!page || !page.text || page.parseStatus !== 'success') return null
  const preRange = document.createRange()
  preRange.selectNodeContents(startRoot)
  preRange.setEnd(range.startContainer, range.startOffset)
  const startOffset = preRange.toString().length
  const endOffset = startOffset + range.toString().length
  if (startOffset < 0 || endOffset <= startOffset || endOffset > page.text.length) return null
  if (page.text.slice(startOffset, endOffset) !== range.toString()) return null
  return { pageIndex, startOffset, endOffset, text: range.toString() }
}

function onSelectionChange(): void {
  pendingSelection.value = selectedTextRange()
  const text = pendingSelection.value?.text ?? ''
  selectionText.value = text ? (text.length <= 160 ? text : `${text.slice(0, 160)}…`) : ''
}

async function addManual(): Promise<void> {
  if (!doc.value || readonly.value || !pendingSelection.value) return
  const pending = pendingSelection.value
  if (server) {
    const body=doc.value.sourceText ?? ''
    const base=doc.value.pages.slice(0,pending.pageIndex).reduce((n,p)=>n+(p.text?.length??0)+1,0)
    const start=Array.from(body.slice(0,base+pending.startOffset)).length
    const end=Array.from(body.slice(0,base+pending.endOffset)).length
    if (await server.command('manual',{doc:doc.value.id,hits:[{term:pending.text,lemma:pending.text.toLowerCase(),spans:[[start,end]]}]})) {
      selectionText.value=''
      pendingSelection.value=null
      window.getSelection()?.removeAllRanges()
      ElMessage.success('已保存手选位置')
    }
    return
  }
  const candidate = store.addManualCandidate(
    doc.value.id,
    pending.text,
    pending.pageIndex,
    pending.startOffset,
    pending.endOffset,
    { strictPosition: true },
  )
  if (!candidate) {
    ElMessage.warning('选区无效或跨页，未写入候选')
    return
  }
  selectedOccurrenceId.value =
    candidate.occurrences.find(
      (occurrence) =>
        occurrence.pageIndex === pending.pageIndex && occurrence.startOffset === pending.startOffset,
    )?.id ?? selectedOccurrenceId.value
  selectionText.value = ''
  pendingSelection.value = null
  window.getSelection()?.removeAllRanges()
  ElMessage.success(candidate.status === 'linked' ? '已直接关联到已有词汇并写入来源' : '已加入手选候选')
}

function scheduleNoteSave(): void {
  if (!doc.value || readonly.value) return
  noteStatus.value = 'saving'
  if (noteTimer) clearTimeout(noteTimer)
  noteTimer = setTimeout(() => saveNoteNow(), 650)
}

function saveNoteNow(): void {
  if (!doc.value || readonly.value) return
  noteStatus.value = 'saving'
  if (server) {
    const note=noteDraft.value
    void server.mark('docNote',{doc:doc.value.id,note}).then(ok=>{
      if (noteDraft.value===note) {noteStatus.value=ok?'saved':'failed';noteSaveError.value=!ok}
    })
    return
  }
  const result = store.saveNote(doc.value.id, noteDraft.value, { simulateFailure: noteSimulateFailure.value })
  noteSimulateFailure.value = false
  if (result.status === 'failed') {
    noteStatus.value = 'failed'
    noteSaveError.value = true
  } else {
    noteStatus.value = 'saved'
    noteSaveError.value = false
  }
}

function switchToNormalReading(): void {
  sourceMode.value = false
  saveProgress()
}

function goBack(): void {
  void router.push('/v1/documents')
}

function onBeforeUnload(event: BeforeUnloadEvent): void {
  if (!readonly.value && noteDraft.value !== (doc.value?.note ?? '') && noteStatus.value !== 'saved') {
    event.preventDefault()
    event.returnValue = ''
    return
  }
  if (!readonly.value && (!homeEntry.value || homeUserActive.value)) {
    if (server) { saveProgress(); return }
    store.updateReadingPosition(doc.value?.id ?? '', { pageIndex: currentPage.value, scrollTop: 0 })
  }
}

onBeforeRouteLeave(async () => {
  if (noteDraft.value !== (doc.value?.note ?? '') && !readonly.value) {
    const confirmed = await ElMessageBox.confirm('文档笔记尚未保存，仍要离开吗？', '未保存离开', {
      confirmButtonText: '离开',
      cancelButtonText: '继续编辑',
      type: 'warning',
    }).catch(() => null)
    if (!confirmed) return false
  }
  saveProgress()
  return true
})

onMounted(() => {
  if (!doc.value) return
  const currentDoc = doc.value
  if (window.innerWidth < 900) {
    leftOpen.value = false
    candidateOpen.value = false
  }
  readingDraft.value = { ...store.readingProfiles[readingKind.value] }
  if (server && !sourceMode.value && !readonly.value) void server.mark('read',{doc:currentDoc.id})
  if (!server && !sourceMode.value) store.markDocumentRead(currentDoc.id, readonly.value)
  noteDraft.value = currentDoc.note
  noteStatus.value = doc.value.noteStatus === 'failed' ? 'failed' : doc.value.noteStatus
  const queryPage = Number(route.query.page ?? -1)
  const queryOffset = Number(route.query.offset ?? -1)
  const queryOccurrence = typeof route.query.occurrence === 'string' ? route.query.occurrence : ''
  const queryCandidate = typeof route.query.candidate === 'string' ? route.query.candidate : ''
  if (homeEntry.value) {
    currentPage.value = 0
  } else if (queryPage >= 0) {
    currentPage.value = Math.max(0, Math.min(doc.value.pages.length - 1, queryPage))
  } else {
    currentPage.value = Math.max(0, Math.min(doc.value.pages.length - 1, doc.value.readingPosition.pageIndex))
  }
  pageInput.value = currentPage.value + 1
  let sourceOffset = -1
  if (queryCandidate) {
    const candidate = store.getCandidate(queryCandidate)
    const occurrence =
      candidate?.occurrences.find((item) => item.id === queryOccurrence) ??
      candidate?.occurrences.find(
        (item) => item.pageIndex === queryPage && queryOffset >= 0 && item.startOffset === queryOffset,
      ) ??
      candidate?.occurrences.find((item) => item.pageIndex === currentPage.value) ??
      candidate?.occurrences[0]
    if (occurrence) {
      selectedOccurrenceId.value = occurrence.id
      currentPage.value = occurrence.pageIndex
      sourceOffset = occurrence.startOffset
    }
  }
  if (sourceOffset < 0 && queryOffset >= 0) sourceOffset = queryOffset
  nextTick(() => {
    if (sourceOffset >= 0) {
      jumpToOffset(currentPage.value, sourceOffset)
    } else if (!sourceMode.value && !readonly.value && !homeEntry.value && currentDoc.readingPosition.scrollTop > 0) {
      // 普通文档库入口：直接恢复真实滚动位置，避免平滑滚动与首屏 onScroll 竞态把页码重置。
      if (readerScroll.value) readerScroll.value.scrollTop = currentDoc.readingPosition.scrollTop
    } else {
      const page = readerScroll.value?.querySelector(`[data-page-index="${currentPage.value}"]`) as HTMLElement | null
      if (page) page.scrollIntoView({ block: 'start' })
      else scrollToPage(currentPage.value)
    }
    document.addEventListener('selectionchange', onSelectionChange)
    if (homeEntry.value && readerScroll.value) {
      readerScroll.value.addEventListener('pointerdown', markHomeUserActive)
      readerScroll.value.addEventListener('wheel', markHomeUserActive, { passive: true })
      readerScroll.value.addEventListener('keydown', markHomeUserActive)
    }
    window.setTimeout(() => {
      initialScrollSettled = true
    }, 360)
  })
  window.addEventListener('beforeunload', onBeforeUnload)
  if (sourceMode.value) ElMessage.info('已定位来源；显式切换正常阅读后才开始保存进度')
})

onBeforeUnmount(() => {
  document.removeEventListener('selectionchange', onSelectionChange)
  readerScroll.value?.removeEventListener('pointerdown', markHomeUserActive)
  readerScroll.value?.removeEventListener('wheel', markHomeUserActive)
  readerScroll.value?.removeEventListener('keydown', markHomeUserActive)
  window.removeEventListener('beforeunload', onBeforeUnload)
  if (noteTimer) clearTimeout(noteTimer)
  if (saveTimer) clearTimeout(saveTimer)
})

const candidateStatusLabels = candidateLabel
void candidateStatusLabels
</script>

<style src="../styles/a514-reader.css"></style>
