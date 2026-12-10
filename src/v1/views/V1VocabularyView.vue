<template>
  <section class="v1-page v1-vocabulary">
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
        <input v-model="query" type="search" placeholder="搜索词汇、释义或笔记本" autocomplete="off" />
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
        <span class="v1-sr-only">笔记本筛选</span>
        <select v-model="notebookFilter">
          <option value="all">全部笔记本</option>
          <option v-for="notebook in store.activeNotebooks" :key="notebook.id" :value="notebook.id">{{ notebook.name }}</option>
        </select>
      </label>
      <button type="button" class="v1-button v1-button--ghost v1-clear-filter" @click="clearFilters">重置</button>
      <label class="v1-select-control v1-sort-control">
        <span class="v1-sr-only">排序</span>
        <select v-model="sortDirection">
          <option value="newest">添加时间 · 新 → 旧</option>
          <option value="oldest">添加时间 · 旧 → 新</option>
        </select>
      </label>
      <details class="v1-demo-panel">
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

    <V1SelectionBar v-if="selectedCount > 0" :count="selectedCount" @clear="clearSelection" @batch="openBatchDialog" />

    <div class="v1-vocabulary-body">
      <V1StatusState v-if="loading" type="loading" title="正在加载模拟词库" />
      <V1StatusState v-else-if="error" type="error" title="词库加载失败" :description="error" @retry="retryLoad" />
      <V1StatusState
        v-else-if="rows.length === 0"
        :type="sourceTotal === 0 ? 'empty' : 'no-match'"
        :title="sourceTotal === 0 ? '个人词库还是空的' : '没有匹配的词汇'"
        :description="
          sourceTotal === 0
            ? '添加第一条词汇，或用调试控制查看加载、空态与错误。'
            : '尝试调整搜索或筛选条件；清除筛选后可恢复完整列表。'
        "
      >
        <button v-if="sourceTotal > 0" type="button" class="v1-button v1-button--secondary" @click="clearFilters">
          清除筛选
        </button>
      </V1StatusState>
      <div v-else class="v1-table-panel">
        <V1VocabularyTable
          :rows="rows"
          :selected-ids="selectedIds"
          @open="openDrawer"
          @toggle="toggleRow"
          @toggle-page="togglePage"
        />
        <footer class="v1-table-foot">
          <span>当前第 {{ page }} / {{ pageCount }} 页 · 匹配 {{ total }} 条 · 每页 50 条</span>
          <el-pagination
            v-if="total > PAGE_SIZE"
            :current-page="page"
            :page-size="PAGE_SIZE"
            :total="total"
            layout="prev, pager, next"
            background
            @current-change="changePage"
          />
        </footer>
      </div>
    </div>

    <V1AddWordDialog v-model="addDialogOpen" @saved="handleWordSaved" />
    <V1WordDetailDrawer v-model="drawerOpen" :word-id="activeWordId" @changed="handleWordChanged" />

    <el-dialog v-model="batchDialogOpen" title="批量加入笔记本 · 模拟结果" width="640px" :close-on-click-modal="false" class="v1-dialog">
      <label class="v1-form-row v1-batch-target">
        <span>目标笔记本</span>
        <select v-model="batchTargetNotebook">
          <option v-for="notebook in store.activeNotebooks" :key="notebook.id" :value="notebook.id">{{ notebook.name }}</option>
        </select>
      </label>
      <div v-if="batchLoading" class="v1-batch-loading">正在模拟处理 5 条记录…</div>
      <template v-else-if="batchResult">
        <div class="v1-batch-counts">
          <span class="success">成功 {{ batchResult.success }}</span>
          <span class="failure">失败 {{ batchResult.failure }}</span>
          <span class="skipped">跳过 {{ batchResult.skipped }}</span>
        </div>
        <p class="v1-dialog-hint">D2 仍为模拟结果；成功后关系变化不会伪造为真实后端写入。</p>
        <ul class="v1-batch-list">
          <li v-for="item in batchResult.items" :key="item.id">
            <span>{{ item.term }}</span>
            <span :class="`v1-batch-status ${item.status}`">{{ statusLabel(item.status) }}</span>
            <span class="v1-batch-reason">{{ item.reason }}</span>
          </li>
        </ul>
      </template>
      <template #footer>
        <button type="button" class="v1-button v1-button--ghost" @click="batchDialogOpen = false">关闭</button>
        <button v-if="batchResult && batchResult.failure > 0" type="button" class="v1-button v1-button--primary" @click="retryBatch">
          仅重试失败项
        </button>
      </template>
    </el-dialog>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Plus, Search } from '@element-plus/icons-vue'
import { V1_PROFICIENCY_META } from '@/v1/proficiency'
import { simulateBatchAdd } from '@/v1/services/vocabularyService'
import { V1_PART_OF_SPEECH_OPTIONS } from '@/v1/data/vocabulary.mock'
import { useV1LibraryStore } from '@/v1/stores/library'
import type {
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

const PAGE_SIZE = 50
const store = useV1LibraryStore()
const router = useRouter()

const query = ref('')
const partOfSpeech = ref('all')
const proficiencyFilter = ref<'all' | string>('all')
const notebookFilter = ref('all')
const sortDirection = ref<V1VocabularySortDirection>('newest')
const page = ref(1)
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
const batchLoading = ref(false)
const batchResult = ref<V1BatchResult | null>(null)
const batchTargetNotebook = ref(store.activeNotebooks[0]?.id ?? '')
const posOptions = V1_PART_OF_SPEECH_OPTIONS
const pageCount = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)))
let loadToken = 0

function filterAndSort(): V1VocabularyRow[] {
  const q = query.value.trim().toLowerCase()
  return store.vocabularyRows
    .filter((row) => {
      if (q && !`${row.term} ${row.definition} ${row.notebooks.map((item) => item.name).join(' ')}`.toLowerCase().includes(q)) return false
      if (partOfSpeech.value !== 'all' && row.partOfSpeech !== partOfSpeech.value) return false
      if (proficiencyFilter.value !== 'all' && row.proficiency !== (Number(proficiencyFilter.value) as V1ProficiencyLevel)) return false
      if (notebookFilter.value !== 'all' && !row.notebooks.some((item) => item.id === notebookFilter.value)) return false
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
  const start = (page.value - 1) * PAGE_SIZE
  rows.value = all.slice(start, start + PAGE_SIZE)
  loading.value = false
}

function resetAndLoad(): void {
  selectedMap.value = new Map()
  page.value = 1
  void loadPage()
}

watch([query, partOfSpeech, proficiencyFilter, notebookFilter], resetAndLoad)
watch(sortDirection, () => void loadPage())
watch(page, () => void loadPage())
watch(() => store.version, () => void loadPage())

function changePage(next: number): void {
  page.value = next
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
  }
  page.value = 1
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
  page.value = 1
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
  batchResult.value = null
  batchLoading.value = true
  if (!store.activeNotebooks.some((notebook) => notebook.id === batchTargetNotebook.value)) {
    batchTargetNotebook.value = store.activeNotebooks[0]?.id ?? ''
  }
  simulateBatchAdd([...selectedMap.value.values()], false)
    .then((value) => {
      // 仅为模拟成功的记录落共享关系；失败/跳过保持未写入。
      if (batchTargetNotebook.value) {
        for (const item of value.items.filter((entry) => entry.status === 'success')) {
          store.addWordToNotebook(item.id, batchTargetNotebook.value)
        }
      }
      batchResult.value = value
    })
    .finally(() => {
      batchLoading.value = false
    })
}

function retryBatch(): void {
  if (!batchResult.value) return
  const failed = new Map(batchResult.value.items.filter((item) => item.status === 'failure').map((item) => [item.id, item]))
  if (batchTargetNotebook.value) {
    for (const id of failed.keys()) store.addWordToNotebook(id, batchTargetNotebook.value)
  }
  const items = batchResult.value.items.map((item) => (failed.has(item.id) ? { ...item, status: 'success' as const, reason: '模拟重试成功' } : item))
  batchResult.value = {
    items,
    success: items.filter((item) => item.status === 'success').length,
    failure: 0,
    skipped: items.filter((item) => item.status === 'skipped').length,
  }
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
  page.value = 1
  selectedMap.value = new Map()
  void loadPage()
}

function handleWordChanged(): void {
  void loadPage()
}

onMounted(() => {
  void loadPage()
})
</script>
