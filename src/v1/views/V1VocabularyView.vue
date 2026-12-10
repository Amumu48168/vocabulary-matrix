<template>
  <section class="v1-page v1-vocabulary">
    <header class="v1-page-head">
      <div>
        <div class="v1-page-kicker">个人词库 · IA-V04 · D1 验证载体</div>
        <h1>个人词库 <span class="v1-page-count">{{ sourceTotal }}</span></h1>
        <p>紧凑表格、跨页选择、批量操作与状态反馈的 D1 设计验证。</p>
      </div>
      <button type="button" class="v1-button v1-button--primary" @click="openAddDialog">
        <el-icon><Plus /></el-icon>
        添加词汇
      </button>
    </header>

    <details class="v1-demo-panel">
      <summary>演示状态控制（仅原型）</summary>
      <p>这些切换只影响模拟数据视图，不会连接后端，也不代表真实业务成功。</p>
      <div class="v1-demo-actions">
        <button type="button" class="v1-button v1-button--ghost" @click="setScenario('normal')">正常数据</button>
        <button type="button" class="v1-button v1-button--ghost" @click="setScenario('loading')">加载中</button>
        <button type="button" class="v1-button v1-button--ghost" @click="setScenario('error')">加载失败</button>
        <button type="button" class="v1-button v1-button--ghost" @click="setScenario('empty')">真实空态</button>
        <button type="button" class="v1-button v1-button--ghost" @click="showNoMatch">无匹配</button>
        <button type="button" class="v1-button v1-button--ghost" @click="selectFiveForDemo">选中 5 条（批量演示）</button>
      </div>
    </details>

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
          <option v-for="notebook in V1_NOTEBOOKS" :key="notebook.id" :value="notebook.id">{{ notebook.name }}</option>
        </select>
      </label>

      <button type="button" class="v1-button v1-button--ghost v1-clear-filter" @click="clearFilters">
        重置
      </button>

      <label class="v1-select-control v1-sort-control">
        <span class="v1-sr-only">排序</span>
        <select v-model="sortDirection">
          <option value="newest">添加时间 · 新 → 旧</option>
          <option value="oldest">添加时间 · 旧 → 新</option>
        </select>
      </label>
    </div>

    <V1SelectionBar
      v-if="selectedCount > 0"
      :count="selectedCount"
      @clear="clearSelection"
      @batch="openBatchDialog"
    />

    <div class="v1-vocabulary-body">
      <V1StatusState
        v-if="loading"
        type="loading"
        title="正在加载模拟词库"
      />
      <V1StatusState
        v-else-if="error"
        type="error"
        title="词库加载失败"
        :description="error"
        @retry="retryLoad"
      />
      <V1StatusState
        v-else-if="rows.length === 0"
        :type="sourceTotal === 0 ? 'empty' : 'no-match'"
        :title="sourceTotal === 0 ? '个人词库还是空的' : '没有匹配的词汇'"
        :description="
          sourceTotal === 0
            ? '添加第一条词汇，或用演示状态查看加载、空态与错误。'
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
          <span>
            当前第 {{ page }} / {{ pageCount }} 页 · 匹配 {{ total }} 条 · 每页 50 条
          </span>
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

    <el-dialog
      v-model="addDialogOpen"
      title="添加词汇"
      width="480px"
      :close-on-click-modal="false"
      class="v1-dialog"
    >
      <p class="v1-dialog-hint">D1 仅验证弹窗和模拟保存；真实词库写入属于 D2。</p>
      <form class="v1-form" @submit.prevent="submitAdd">
        <label class="v1-form-row">
          <span>词汇</span>
          <input v-model="addForm.term" required placeholder="例如：resilient" />
        </label>
        <label class="v1-form-row">
          <span>词性</span>
          <input v-model="addForm.partOfSpeech" placeholder="例如：adj." />
        </label>
        <label class="v1-form-row">
          <span>释义</span>
          <textarea v-model="addForm.definition" rows="3" placeholder="第一条有效释义" />
        </label>
        <p v-if="addError" class="v1-form-error">{{ addError }}</p>
      </form>
      <template #footer>
        <button type="button" class="v1-button v1-button--ghost" :disabled="addSaving" @click="addDialogOpen = false">
          取消
        </button>
        <button type="button" class="v1-button v1-button--primary" :disabled="addSaving" @click="submitAdd">
          {{ addSaving ? '模拟保存中…' : '保存（模拟）' }}
        </button>
      </template>
    </el-dialog>

    <el-drawer
      v-model="drawerOpen"
      size="400px"
      :with-header="false"
      direction="rtl"
      class="v1-drawer v1-word-drawer"
    >
      <div v-if="activeRow" class="v1-drawer-inner">
        <header class="v1-drawer-head">
          <div>
            <div class="v1-page-kicker">词汇详情 · D1 交互验证</div>
            <h2>{{ activeRow.term }}</h2>
            <p>{{ activeRow.partOfSpeech || '词性待补充' }}</p>
          </div>
          <button type="button" class="v1-icon-button" aria-label="关闭词汇详情" @click="drawerOpen = false">
            <el-icon><Close /></el-icon>
          </button>
        </header>

        <div class="v1-detail-block">
          <span class="v1-field-label">熟练度（五级）</span>
          <V1ProficiencyMark :level="activeRow.proficiency" :score="activeRow.score" />
          <div class="v1-score-line">
            <span>{{ proficiencyMeta(activeRow.proficiency).label }}</span>
            <strong>{{ activeRow.score }}<small>/100</small></strong>
          </div>
        </div>

        <div class="v1-detail-block">
          <span class="v1-field-label">第一条有效释义</span>
          <p :class="{ 'v1-empty-def': !activeRow.definition }">
            {{ activeRow.definition || '待补充释义' }}
          </p>
        </div>

        <div class="v1-detail-block">
          <span class="v1-field-label">关联笔记本</span>
          <p>{{ activeRow.notebooks.length ? activeRow.notebooks.map((item) => item.name).join('、') : '未关联' }}</p>
        </div>

        <div class="v1-detail-block">
          <span class="v1-field-label">添加时间</span>
          <p>{{ formatDate(activeRow.addedAt) }}</p>
        </div>

        <p class="v1-drawer-note">{{ activeRow.sourceNote }} · 详情抽屉保留列表搜索、筛选、排序和滚动位置；完整编辑在 D2。</p>
      </div>
    </el-drawer>

    <el-dialog
      v-model="batchDialogOpen"
      title="批量加入笔记本 · 模拟结果"
      width="640px"
      :close-on-click-modal="false"
      class="v1-dialog"
    >
      <div v-if="batchLoading" class="v1-batch-loading">正在模拟处理 5 条记录…</div>
      <template v-else-if="batchResult">
        <div class="v1-batch-counts">
          <span class="success">成功 {{ batchResult.success }}</span>
          <span class="failure">失败 {{ batchResult.failure }}</span>
          <span class="skipped">跳过 {{ batchResult.skipped }}</span>
        </div>
        <p class="v1-dialog-hint">结果只用于验证部分成功、失败明细和重试入口，不写入任何真实数据。</p>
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
        <button
          v-if="batchResult && batchResult.failure > 0"
          type="button"
          class="v1-button v1-button--primary"
          :disabled="batchLoading"
          @click="retryBatch"
        >
          仅重试失败项
        </button>
      </template>
    </el-dialog>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { Close, Plus, Search } from '@element-plus/icons-vue'
import { V1_PROFICIENCY_META, proficiencyMeta } from '@/v1/proficiency'
import {
  addMockVocabulary,
  fetchVocabularyPage,
  simulateBatchAdd,
} from '@/v1/services/vocabularyService'
import { V1_NOTEBOOKS, V1_PART_OF_SPEECH_OPTIONS } from '@/v1/data/vocabulary.mock'
import type {
  V1BatchItemStatus,
  V1BatchResult,
  V1DemoScenario,
  V1ProficiencyLevel,
  V1VocabularyRow,
  V1VocabularySortDirection,
} from '@/v1/types'
import V1ProficiencyMark from '@/v1/components/common/V1ProficiencyMark.vue'
import V1StatusState from '@/v1/components/common/V1StatusState.vue'
import V1SelectionBar from '@/v1/components/vocabulary/V1SelectionBar.vue'
import V1VocabularyTable from '@/v1/components/vocabulary/V1VocabularyTable.vue'

const PAGE_SIZE = 50

const query = ref('')
const partOfSpeech = ref('all')
const proficiencyFilter = ref<'all' | string>('all')
const notebookFilter = ref('all')
const sortDirection = ref<V1VocabularySortDirection>('newest')
const page = ref(1)
const scenario = ref<V1DemoScenario>('normal')

const rows = ref<V1VocabularyRow[]>([])
const total = ref(0)
const sourceTotal = ref(0)
const loading = ref(true)
const error = ref('')

const selectedMap = ref(new Map<string, V1VocabularyRow>())
const selectedIds = computed(() => new Set(selectedMap.value.keys()))
const selectedCount = computed(() => selectedMap.value.size)

const drawerOpen = ref(false)
const activeRow = ref<V1VocabularyRow | null>(null)

const addDialogOpen = ref(false)
const addSaving = ref(false)
const addError = ref('')
const addForm = reactive({ term: '', partOfSpeech: '', definition: '' })

const batchDialogOpen = ref(false)
const batchLoading = ref(false)
const batchResult = ref<V1BatchResult | null>(null)

const posOptions = V1_PART_OF_SPEECH_OPTIONS
const pageCount = computed(() => Math.max(1, Math.ceil(total.value / PAGE_SIZE)))
let requestId = 0

async function loadPage(): Promise<void> {
  const currentRequest = ++requestId
  loading.value = true
  error.value = ''
  try {
    const result = await fetchVocabularyPage({
      query: query.value,
      partOfSpeech: partOfSpeech.value,
      proficiency: proficiencyFilter.value === 'all' ? 'all' : (Number(proficiencyFilter.value) as V1ProficiencyLevel),
      notebook: notebookFilter.value,
      sort: sortDirection.value,
      page: page.value,
      pageSize: PAGE_SIZE,
      scenario: scenario.value,
    })
    if (currentRequest !== requestId) return
    rows.value = result.rows
    total.value = result.total
    sourceTotal.value = result.sourceTotal
  } catch (cause) {
    if (currentRequest !== requestId) return
    rows.value = []
    total.value = 0
    error.value = cause instanceof Error ? cause.message : '模拟加载失败'
  } finally {
    if (currentRequest === requestId) loading.value = false
  }
}

function resetAndLoad(): void {
  selectedMap.value = new Map()
  page.value = 1
  void loadPage()
}

watch([query, partOfSpeech, proficiencyFilter, notebookFilter], () => {
  resetAndLoad()
})

watch(sortDirection, () => {
  // 排序保留跨页勾选，只重新加载列表。
  void loadPage()
})

watch(page, () => {
  void loadPage()
})

function changePage(nextPage: number): void {
  page.value = nextPage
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
  activeRow.value = row
  drawerOpen.value = true
}

function formatDate(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function retryLoad(): void {
  scenario.value = 'normal'
  void loadPage()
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

function showNoMatch(): void {
  scenario.value = 'normal'
  query.value = 'no-such-term-for-d1'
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

function openAddDialog(): void {
  addError.value = ''
  addForm.term = ''
  addForm.partOfSpeech = ''
  addForm.definition = ''
  addDialogOpen.value = true
}

async function submitAdd(): Promise<void> {
  if (!addForm.term.trim()) {
    addError.value = '请输入词汇'
    return
  }
  addSaving.value = true
  addError.value = ''
  await new Promise((resolve) => window.setTimeout(resolve, 500))
  addMockVocabulary(addForm)
  addSaving.value = false
  addDialogOpen.value = false
  scenario.value = 'normal'
  query.value = ''
  partOfSpeech.value = 'all'
  proficiencyFilter.value = 'all'
  notebookFilter.value = 'all'
  page.value = 1
  selectedMap.value = new Map()
  await loadPage()
  ElMessage.success('模拟添加成功（仅本次会话）')
}

function openBatchDialog(): void {
  batchDialogOpen.value = true
  batchResult.value = null
  void runBatch(false)
}

async function runBatch(retryOnlyFailure: boolean, retryRows?: V1VocabularyRow[]): Promise<void> {
  batchLoading.value = true
  const targets = retryRows ?? [...selectedMap.value.values()]
  const nextResult = await simulateBatchAdd(targets, retryOnlyFailure)
  if (retryOnlyFailure && batchResult.value) {
    const replacements = new Map(nextResult.items.map((item) => [item.id, item]))
    const items = batchResult.value.items.map((item) => replacements.get(item.id) ?? item)
    batchResult.value = {
      items,
      success: items.filter((item) => item.status === 'success').length,
      failure: items.filter((item) => item.status === 'failure').length,
      skipped: items.filter((item) => item.status === 'skipped').length,
    }
  } else {
    batchResult.value = nextResult
  }
  batchLoading.value = false
}

function retryBatch(): void {
  const failedIds = new Set(
    (batchResult.value?.items ?? [])
      .filter((item) => item.status === 'failure')
      .map((item) => item.id),
  )
  const failedRows = [...selectedMap.value.values()].filter((row) => failedIds.has(row.id))
  void runBatch(true, failedRows)
}

function statusLabel(status: V1BatchItemStatus): string {
  return { success: '成功', failure: '失败', skipped: '跳过' }[status]
}

onMounted(() => {
  void loadPage()
})
</script>
