<template>
  <section class="v1-page v1-vocabulary v1-chrome-page">
    <header class="v1-page-head">
      <div>
        <h1>个人词库 <span class="v1-page-count">{{ sourceTotal }}</span></h1>
        <p>搜索、筛选并维护你的个人词汇。</p>
      </div>
      <div class="v1-page-actions">
        <button type="button" class="v1-button v1-button--ghost" @click="openTrash">词汇回收站</button>
        <button type="button" class="v1-button v1-button--primary" @click="addDialogOpen = true">
          <el-icon><Plus /></el-icon>
          添加词汇
        </button>
      </div>
    </header>

    <div class="v1-toolbar" aria-label="词库筛选">
      <label class="v1-search">
        <el-icon><Search /></el-icon>
        <span class="v1-sr-only">搜索词汇</span>
        <input v-model="query" type="search" placeholder="搜索词汇、释义或单词本" autocomplete="off" />
      </label>
      <label class="v1-select-control">
        <span class="v1-sr-only">词性筛选</span>
        <select v-model="partOfSpeech">
          <option value="all">全部词性</option>
          <option v-for="pos in posOptions" :key="pos" :value="pos">{{ pos }}</option>
        </select>
      </label>
      <label class="v1-select-control">
        <span class="v1-sr-only">熟练度筛选</span>
        <select v-model="proficiencyFilter">
          <option value="all">全部熟练度</option>
          <option v-for="level in V1_PROFICIENCY_META" :key="level.level" :value="String(level.level)">
            {{ level.label }}
          </option>
        </select>
      </label>
      <label class="v1-select-control">
        <span class="v1-sr-only">单词本筛选</span>
        <select v-model="notebookFilter">
          <option value="all">全部单词本</option>
          <option v-for="notebook in store.activeNotebooks" :key="notebook.id" :value="notebook.id">{{ notebook.name }}</option>
        </select>
      </label>
      <label class="v1-select-control v1-sort-control">
        <span class="v1-sr-only">排序</span>
        <select v-model="sortDirection" class="v1-a514-sort">
          <option value="newest">添加时间 · 从新到旧</option>
          <option value="oldest">添加时间 · 从旧到新</option>
        </select>
      </label>
      <button type="button" class="v1-button v1-button--ghost v1-a514-clear" :class="{ 'v1-filter-active': masteredOnly }" @click="masteredOnly = !masteredOnly">
        仅已掌握
      </button>
      <button type="button" class="v1-button v1-button--ghost v1-clear-filter" @click="clearFilters">重置</button>
      <button type="button" class="v1-button v1-button--ghost v1-a514-clear" @click="openTrash">回收站</button>
      <span class="v1-a514-match-count" aria-live="polite">{{ total }} 个匹配词汇</span>
      <details v-if="isDev" class="v1-demo-panel">
        <summary>调试控制</summary>
        <div class="v1-demo-popover">
          <p>仅原型：以下切换不会连接后端，也不代表真实业务成功。</p>
          <div class="v1-demo-actions">
            <button type="button" class="v1-button v1-button--ghost" @click="setScenario('normal')">正常数据</button>
            <button type="button" class="v1-button v1-button--ghost" @click="setScenario('loading')">加载中</button>
            <button type="button" class="v1-button v1-button--ghost" @click="setScenario('error')">加载失败</button>
            <button type="button" class="v1-button v1-button--ghost" @click="setScenario('empty')">真实空态</button>
            <button type="button" class="v1-button v1-button--ghost" @click="showNoMatch">无匹配</button>
            <button type="button" class="v1-button v1-button--ghost" @click="selectFiveForDemo">选中 5 条（批量演示）</button>
          </div>
        </div>
      </details>
    </div>

    <V1SelectionBar
      v-if="selectedCount > 0"
      :count="selectedCount"
      @clear="clearSelection"
      @batch="openBatchDialog"
      @delete="openBatchDelete"
    />

    <div class="v1-vocabulary-body">
      <V1StatusState v-if="loading" type="loading" :title="server ? '正在加载词库' : '正在加载模拟词库'" />
      <V1StatusState v-else-if="error" type="error" title="词库加载失败" :description="error" @retry="retryLoad" />
      <V1StatusState
        v-else-if="rows.length === 0"
        :type="sourceTotal === 0 ? 'empty' : 'no-match'"
        :title="sourceTotal === 0 ? '个人词库还是空的' : '没有匹配的词汇'"
        :description="
          sourceTotal === 0
            ? (isDev ? '添加第一条词汇，或用调试控制查看加载、空态与错误。' : '添加第一条词汇，开始积累。')
            : '尝试调整搜索或筛选条件；清除筛选后可恢复完整列表。'
        "
      >
        <button v-if="sourceTotal > 0" type="button" class="v1-button v1-button--secondary" @click="clearFilters">
          清除筛选
        </button>
      </V1StatusState>
      <div v-else ref="tablePanel" class="v1-table-panel">
        <V1VocabularyTable
          :rows="rows"
          :selected-ids="selectedIds"
          @open="openDrawer"
          @toggle="toggleRow"
          @toggle-page="togglePage"
        >
          <div class="v1-a514-load-end">
            <span v-if="!hasMore" class="v1-load-end" role="status">已显示全部词汇</span>
            <span v-else aria-hidden="true">继续下滑加载</span>
          </div>
        </V1VocabularyTable>
        <footer class="v1-table-foot">
          <span>已显示 {{ rows.length }} / {{ total }} 个词汇。</span>
          <button v-if="hasMore" type="button" class="v1-button v1-button--secondary v1-load-more" @click="loadMore">加载更多</button>
          <button type="button" class="v1-text-button v1-back-top" @click="scrollToTop">回到顶部 ↑</button>
        </footer>
      </div>
    </div>

    <V1AddWordDialog v-model="addDialogOpen" @saved="handleWordSaved" />
    <V1WordDetailDrawer v-model="drawerOpen" :word-id="activeWordId" @changed="handleWordChanged" />

    <el-dialog v-model="batchDialogOpen" title="批量加入单词本" width="660px" :close-on-click-modal="false" class="v1-dialog">
      <template v-if="batchStage === 'configure'">
        <p class="v1-dialog-hint">已选择 {{ batchConfiguredCount }} 项。开始后 ID 集合与目标单词本会冻结。</p>
        <label class="v1-form-row v1-batch-target">
          <span>目标单词本</span>
          <select v-model="batchTargetNotebook">
            <option v-for="notebook in store.activeNotebooks" :key="notebook.id" :value="notebook.id">{{ notebook.name }}</option>
          </select>
        </label>
        <label v-if="isDev" class="v1-inline-check">
          <input v-model="batchSimulateInvalidTarget" type="checkbox" />
          模拟目标失效（仅测试：不写入任何关系）
        </label>
        <p class="v1-dialog-hint">重复关联会跳过；失效项不会写入；成功项立即写入共享模拟 store。</p>
      </template>
      <div v-else-if="batchStage === 'running'" class="v1-batch-loading">正在逐项核对模拟 store…</div>
      <template v-else-if="batchResult">
        <div class="v1-batch-counts">
          <span class="success">成功 {{ batchResult.success }}</span>
          <span class="failure">失败 {{ batchResult.failure }}</span>
          <span class="skipped">跳过 {{ batchResult.skipped }}</span>
        </div>
        <p class="v1-dialog-hint">目标：{{ batchFrozenTargetName }} · 冻结 ID {{ batchFrozenIds.length }} 项；成功项不回滚。</p>
        <ul class="v1-batch-list">
          <li v-for="item in batchResult.items" :key="item.id">
            <span>{{ item.term }}</span>
            <span :class="`v1-batch-status ${item.status}`">{{ statusLabel(item.status) }}</span>
            <span class="v1-batch-reason">{{ item.reason }}</span>
          </li>
        </ul>
      </template>
      <template #footer>
        <button v-if="batchStage === 'configure'" type="button" class="v1-button v1-button--ghost" @click="batchDialogOpen = false">取消</button>
        <button v-if="batchStage === 'configure'" type="button" class="v1-button v1-button--primary" @click="startBatch">确认并开始</button>
        <button v-if="batchStage === 'result'" type="button" class="v1-button v1-button--ghost" @click="batchDialogOpen = false">关闭</button>
        <button v-if="batchStage === 'result' && (batchResult?.failure ?? 0) > 0" type="button" class="v1-button v1-button--primary" @click="retryBatch">
          仅重试失败项
        </button>
      </template>
    </el-dialog>

    <el-dialog v-model="batchDeleteDialogOpen" title="批量删除词汇" width="600px" :close-on-click-modal="false" class="v1-dialog">
      <template v-if="batchDeleteStage === 'confirm'">
        <p class="v1-dialog-hint">将把已选择的 {{ batchDeleteIds.length }} 条词汇移入词汇回收站。</p>
        <p class="v1-dialog-hint">词汇与单词本的历史关联会保留；回收站恢复后按原有有效关系重新计数。</p>
      </template>
      <template v-else-if="batchDeleteResult">
        <div class="v1-batch-counts">
          <span class="success">已移入回收站 {{ batchDeleteResult.success }}</span>
          <span class="failure">失败 {{ batchDeleteResult.failure }}</span>
        </div>
        <ul class="v1-batch-list">
          <li v-for="item in batchDeleteResult.items" :key="item.id">
            <span>{{ item.term }}</span>
            <span :class="`v1-batch-status ${item.status}`">{{ statusLabel(item.status) }}</span>
            <span class="v1-batch-reason">{{ item.reason }}</span>
          </li>
        </ul>
      </template>
      <template #footer>
        <button v-if="batchDeleteStage === 'confirm'" type="button" class="v1-button v1-button--ghost" @click="batchDeleteDialogOpen = false">取消</button>
        <button v-else type="button" class="v1-button v1-button--ghost" @click="batchDeleteDialogOpen = false">关闭</button>
        <button v-if="batchDeleteStage === 'confirm'" type="button" class="v1-button v1-button--danger-ghost" @click="confirmBatchDelete">
          确认批量删除
        </button>
      </template>
    </el-dialog>
  </section>
</template>

<script setup lang="ts">
import { useConnection } from '@/v1/api/connection'
const server = useConnection()
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Plus, Search } from '@element-plus/icons-vue'
import { V1_PROFICIENCY_META } from '@/v1/proficiency'
import { V1_PART_OF_SPEECH_OPTIONS } from '@/v1/data/vocabulary.mock'
import { useV1LibraryStore } from '@/v1/stores/library'
import { useV1ChromeStore } from '@/v1/stores/chrome'
import type {
  V1BatchItemResult,
  V1BatchItemStatus,
  V1BatchResult,
  V1DemoScenario,
  V1ProficiencyLevel,
  V1VocabularyRow,
  V1VocabularySortDirection,
} from '@/v1/types'
import V1AddWordDialog from '@/v1/components/vocabulary/V1AddWordDialog.vue'
import V1SelectionBar from '@/v1/components/vocabulary/V1SelectionBar.vue'
import V1StatusState from '@/v1/components/common/V1StatusState.vue'
import V1VocabularyTable from '@/v1/components/vocabulary/V1VocabularyTable.vue'
import V1WordDetailDrawer from '@/v1/components/vocabulary/V1WordDetailDrawer.vue'

const isDev = import.meta.env.DEV

const PAGE_SIZE = 50
const store = useV1LibraryStore()
const chrome = useV1ChromeStore()
const route = useRoute()
const router = useRouter()

const query = ref('')
const partOfSpeech = ref('all')
const proficiencyFilter = ref<'all' | string>('all')
const notebookFilter = ref('all')
const masteredOnly = ref(false)
const sortDirection = ref<V1VocabularySortDirection>('newest')
const visibleCount = ref(PAGE_SIZE)
const loadingMore = ref(false)
const hasMore = computed(() => rows.value.length < total.value)
const tablePanel = ref<HTMLElement | null>(null)
let tableWrap: HTMLElement | null = null
const scenario = ref<V1DemoScenario>('normal')
const rows = ref<V1VocabularyRow[]>([])
const total = ref(0)
const loading = ref(true)
const error = ref('')
const sourceTotal = computed(() => (scenario.value === 'empty' ? 0 : store.activeWords.length))

const selectedMap = ref(new Map<string, V1VocabularyRow>())
const selectedIds = computed(() => new Set(selectedMap.value.keys()))
const selectedCount = computed(() => selectedMap.value.size)
const addDialogOpen = ref(false)
const drawerOpen = ref(false)
const activeWordId = ref('')
const batchDialogOpen = ref(false)
const batchStage = ref<'configure' | 'running' | 'result'>('configure')
const batchConfiguredCount = ref(0)
const batchFrozenIds = ref<string[]>([])
const batchFrozenTarget = ref('')
const batchFrozenTargetName = ref('')
const batchFrozenInvalidTarget = ref(false)
const batchSimulateInvalidTarget = ref(false)
const batchResult = ref<V1BatchResult | null>(null)
const batchTargetNotebook = ref(store.activeNotebooks[0]?.id ?? '')
const batchDeleteDialogOpen = ref(false)
const batchDeleteStage = ref<'confirm' | 'result'>('confirm')
const batchDeleteIds = ref<string[]>([])
const batchDeleteTerms = ref<Array<{ id: string; term: string }>>([])
const batchDeleteResult = ref<V1BatchResult | null>(null)
const posOptions = computed(() => [...new Set([...V1_PART_OF_SPEECH_OPTIONS, ...store.vocabularyRows.flatMap((row) => row.partsOfSpeech ?? [])])])
let loadToken = 0

function filterAndSort(): V1VocabularyRow[] {
  const q = query.value.trim().toLowerCase()
  return store.vocabularyRows
    .filter((row) => {
      if (q && !`${row.term} ${row.definition} ${row.notebooks.map((item) => item.name).join(' ')}`.toLowerCase().includes(q)) return false
      if (partOfSpeech.value !== 'all' && !(row.partsOfSpeech ?? [row.partOfSpeech]).includes(partOfSpeech.value)) return false
      if (proficiencyFilter.value !== 'all' && row.proficiency !== (Number(proficiencyFilter.value) as V1ProficiencyLevel)) return false
      if (notebookFilter.value !== 'all' && !row.notebooks.some((item) => item.id === notebookFilter.value)) return false
      if (masteredOnly.value && !store.getWord(row.id)?.mastered) return false
      return true
    })
    .sort((a, b) => {
      const diff = new Date(a.addedAt).getTime() - new Date(b.addedAt).getTime()
      return sortDirection.value === 'newest' ? -diff : diff
    })
}

async function loadPage(): Promise<void> {
  const token = ++loadToken
  loading.value = true
  error.value = ''
  await new Promise((resolve) => window.setTimeout(resolve, scenario.value === 'error' ? 300 : scenario.value === 'loading' ? 1200 : 180))
  if (token !== loadToken) return
  if (scenario.value === 'error') {
    rows.value = []
    total.value = 0
    error.value = '模拟加载失败：请稍后重试'
    loading.value = false
    return
  }
  if (scenario.value === 'empty') {
    rows.value = []
    total.value = 0
    loading.value = false
    return
  }
  const all = filterAndSort()
  total.value = all.length
  visibleCount.value = Math.max(PAGE_SIZE, Math.min(visibleCount.value, all.length || PAGE_SIZE))
  rows.value = all.slice(0, visibleCount.value)
  if (selectedMap.value.size) {
    const alive = new Set(all.map((row) => row.id))
    const next = new Map([...selectedMap.value].filter(([id]) => alive.has(id)))
    selectedMap.value = next
  }
  loading.value = false
  loadingMore.value = false
}

function resetAndLoad(): void {
  selectedMap.value = new Map()
  visibleCount.value = PAGE_SIZE
  void loadPage()
}

async function loadMore(): Promise<void> {
  if (loadingMore.value || !hasMore.value) return
  loadingMore.value = true
  visibleCount.value += PAGE_SIZE
  await loadPage()
}

watch([query, partOfSpeech, proficiencyFilter, notebookFilter, masteredOnly], resetAndLoad)
watch(sortDirection, () => {
  void loadPage()
})
watch(() => store.version, () => void loadPage())

function scrollToTop(): void {
  tableWrap?.scrollTo({ top: 0, behavior: 'smooth' })
}

function handleTableScroll(): void {
  if (!tableWrap || loadingMore.value || !hasMore.value) return
  if (tableWrap.scrollTop + tableWrap.clientHeight >= tableWrap.scrollHeight - 80) void loadMore()
}

function toggleRow(row: V1VocabularyRow, checked: boolean): void {
  const next = new Map(selectedMap.value)
  if (checked) next.set(row.id, row)
  else next.delete(row.id)
  selectedMap.value = next
}

function togglePage(checked: boolean): void {
  const next = new Map(selectedMap.value)
  for (const row of rows.value) {
    if (checked) next.set(row.id, row)
    else next.delete(row.id)
  }
  selectedMap.value = next
}

function clearSelection(): void {
  selectedMap.value = new Map()
}

function clearFilters(): void {
  query.value = ''
  partOfSpeech.value = 'all'
  proficiencyFilter.value = 'all'
  notebookFilter.value = 'all'
  masteredOnly.value = false
}

function openDrawer(row: V1VocabularyRow): void {
  activeWordId.value = row.id
  drawerOpen.value = true
}

function openTrash(): void {
  void router.push('/v1/vocabulary/trash')
}

function setScenario(next: V1DemoScenario): void {
  scenario.value = next
  if (next !== 'error' && next !== 'empty') {
    query.value = ''
    partOfSpeech.value = 'all'
    proficiencyFilter.value = 'all'
    notebookFilter.value = 'all'
    masteredOnly.value = false
  }
  visibleCount.value = PAGE_SIZE
  selectedMap.value = new Map()
  void loadPage()
}

function retryLoad(): void {
  scenario.value = 'normal'
  void loadPage()
}

function showNoMatch(): void {
  scenario.value = 'normal'
  query.value = 'no-such-term-for-d2'
  selectedMap.value = new Map()
  visibleCount.value = PAGE_SIZE
  void loadPage()
}

function selectFiveForDemo(): void {
  scenario.value = 'normal'
  const next = new Map<string, V1VocabularyRow>()
  for (const row of rows.value.slice(0, 5)) next.set(row.id, row)
  selectedMap.value = next
  ElMessage.info('已在当前页选择 5 条模拟记录')
}

function openBatchDialog(): void {
  batchDialogOpen.value = true
  batchStage.value = 'configure'
  batchConfiguredCount.value = selectedMap.value.size
  batchFrozenIds.value = []
  batchFrozenTarget.value = ''
  batchFrozenTargetName.value = ''
  batchFrozenInvalidTarget.value = false
  batchSimulateInvalidTarget.value = false
  batchResult.value = null
  if (!store.activeNotebooks.some((notebook) => notebook.id === batchTargetNotebook.value)) {
    batchTargetNotebook.value = store.activeNotebooks[0]?.id ?? ''
  }
}

function describeTarget(notebookId: string): string {
  const notebook = store.getNotebook(notebookId)
  return notebook?.name ?? '未知单词本'
}

function evaluateBatchItem(id: string, target: string, targetInvalid: boolean): V1BatchItemResult {
  const word = store.getWord(id)
  const term = word?.term ?? id
  if (!word || word.deletedAt) {
    return { id, term, status: 'failure', reason: '词汇已失效，未写入' }
  }
  if (targetInvalid || !store.getNotebook(target) || store.getNotebook(target)?.deletedAt) {
    return { id, term, status: 'failure', reason: '目标单词本已失效，未写入' }
  }
  const outcome = store.addWordToNotebook(id, target)
  if (outcome.result === 'added') {
    return { id, term, status: 'success', reason: '已写入模拟关联' }
  }
  if (outcome.result === 'invalid-word') {
    return { id, term, status: 'failure', reason: '词汇已失效，未写入' }
  }
  if (outcome.result === 'invalid-target') {
    return { id, term, status: 'failure', reason: '目标单词本已失效，未写入' }
  }
  return { id, term, status: 'skipped', reason: '已存在关联，跳过重复写入' }
}

function summarizeItems(items: V1BatchItemResult[]): V1BatchResult {
  return {
    items,
    success: items.filter((item) => item.status === 'success').length,
    failure: items.filter((item) => item.status === 'failure').length,
    skipped: items.filter((item) => item.status === 'skipped').length,
  }
}

async function startBatch(): Promise<void> {
  // 确认时才冻结选择集合与目标；之后选择变化不影响本次操作。
  batchFrozenIds.value = [...selectedMap.value.keys()]
  batchFrozenTarget.value = batchTargetNotebook.value
  batchFrozenTargetName.value = describeTarget(batchTargetNotebook.value)
  batchFrozenInvalidTarget.value = batchSimulateInvalidTarget.value
  batchStage.value = 'running'
  if (server) { await saveLinks(batchFrozenIds.value); return }
  await new Promise((resolve) => window.setTimeout(resolve, 300))
  const items = batchFrozenIds.value.map((id) =>
    evaluateBatchItem(id, batchFrozenTarget.value, batchFrozenInvalidTarget.value),
  )
  batchResult.value = summarizeItems(items)
  batchStage.value = 'result'
}

async function saveLinks(ids: string[]): Promise<void> {
  if (!server) return
  const items: V1BatchItemResult[] = []
  for (const id of ids) {
    const word = store.getWord(id)
    const book = batchFrozenTarget.value
    const exists = word?.notebookLinks.some(l => !l.removedAt && l.notebookId === book)
    const ok = !exists && await server.command('link', {word: id, book})
    items.push({id,term:word?.term ?? id,status:exists?'skipped':ok?'success':'failure',
      reason:exists?'已在单词本中':ok?'关联已保存':'未保存'})
  }
  const previous = batchResult.value?.items ?? []
  batchResult.value = summarizeItems(previous.length ? previous.map(p=>items.find(i=>i.id===p.id) ?? p) : items)
  batchStage.value = 'result'
}

function retryBatch(): void {
  if (server && batchResult.value) {
    batchStage.value = 'running'
    void saveLinks(batchResult.value.items.filter(i=>i.status==='failure').map(i=>i.id))
    return
  }
  if (!batchResult.value) return
  const priorItems = batchResult.value.items
  const retried = new Map(
    priorItems
      .filter((item) => item.status === 'failure')
      .map((item) => [
        item.id,
        evaluateBatchItem(item.id, batchFrozenTarget.value, batchFrozenInvalidTarget.value),
      ]),
  )
  const items = priorItems.map((item) => retried.get(item.id) ?? item)
  batchResult.value = summarizeItems(items)
}

function openBatchDelete(): void {
  if (!selectedMap.value.size) return
  batchDeleteIds.value = [...selectedMap.value.keys()]
  batchDeleteTerms.value = [...selectedMap.value.values()].map((row) => ({ id: row.id, term: row.term }))
  batchDeleteStage.value = 'confirm'
  batchDeleteResult.value = null
  batchDeleteDialogOpen.value = true
}

async function confirmBatchDelete(): Promise<void> {
  const items: V1BatchItemResult[] = batchDeleteIds.value.map((id) => {
    const word = store.getWord(id)
    const term = batchDeleteTerms.value.find((item) => item.id === id)?.term ?? word?.term ?? id
    if (!word || word.deletedAt) {
      return { id, term, status: 'failure', reason: '词汇已失效，未删除' }
    }
    store.softDeleteWord(id)
    return { id, term, status: 'success', reason: '已移入词汇回收站' }
  })
  batchDeleteResult.value = summarizeItems(items)
  batchDeleteStage.value = 'result'
  selectedMap.value = new Map()
  await loadPage()
}

function statusLabel(status: V1BatchItemStatus): string {
  return { success: '成功', failure: '失败', skipped: '跳过' }[status]
}

function handleWordSaved(): void {
  scenario.value = 'normal'
  query.value = ''
  partOfSpeech.value = 'all'
  proficiencyFilter.value = 'all'
  notebookFilter.value = 'all'
  masteredOnly.value = false
  visibleCount.value = PAGE_SIZE
  selectedMap.value = new Map()
  void loadPage()
}

function handleWordChanged(): void {
  void loadPage()
}

function openWordFromQuery(): void {
  const wordId = typeof route.query.wordId === 'string' ? route.query.wordId : ''
  const word = wordId ? store.getWord(wordId) : undefined
  if (word && !word.deletedAt) {
    activeWordId.value = word.id
    drawerOpen.value = true
  }
}

function applyRouteFilters(): void {
  const proficiency = typeof route.query.proficiency === 'string' ? route.query.proficiency : ''
  proficiencyFilter.value = ['0', '1', '2', '3', '4'].includes(proficiency) ? proficiency : 'all'
  masteredOnly.value = route.query.mastered === '1'
  const notebook = typeof route.query.notebook === 'string' ? route.query.notebook : ''
  notebookFilter.value = notebook && store.getNotebook(notebook) ? notebook : 'all'
}

onMounted(async () => {
  chrome.configure({
    title: '个人词库',
    subtitle: `${sourceTotal.value} 个词汇`,
    searchVisible: true,
    searchPlaceholder: '搜索词汇或释义',
    primaryLabel: '添加词汇',
    primaryVisible: true,
    primaryHandler: () => { addDialogOpen.value = true },
  })
  chrome.setSearch(query.value)
  applyRouteFilters()
  await loadPage()
  await nextTick()
  tableWrap = tablePanel.value?.querySelector('.v1-table-wrap') ?? null
  tableWrap?.addEventListener('scroll', handleTableScroll, { passive: true })
  openWordFromQuery()
})

onBeforeUnmount(() => {
  tableWrap?.removeEventListener('scroll', handleTableScroll)
})

watch(sourceTotal, (value) => chrome.setSubtitle(`${value} 个词汇`))
watch(
  () => chrome.search,
  (value) => {
    if (value !== query.value) query.value = value
  },
)
watch(query, (value) => {
  if (chrome.search !== value) chrome.setSearch(value)
})
watch(
  () => route.query.wordId,
  () => openWordFromQuery(),
)

watch(
  () => [route.query.proficiency, route.query.mastered, route.query.notebook],
  () => {
    applyRouteFilters()
    resetAndLoad()
  },
)
</script>
