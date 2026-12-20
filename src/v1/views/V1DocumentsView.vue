<template>
  <section class="v1-page v1-documents-page">
    <header class="v1-page-head v1-doc-head">
      <div>
        <h1>文档库</h1>
        <p>导入→阅读→词汇提取→候选审核→个人词库/学习；PDF 为合成模拟页与样例文本层。</p>
      </div>
      <div class="v1-page-actions">
        <RouterLink class="v1-button v1-button--ghost" to="/v1/documents/trash">回收站 <span>{{ store.trashedDocuments.length }}</span></RouterLink>
        <button type="button" class="v1-button v1-button--primary" @click="importOpen = true">导入文档</button>
      </div>
    </header>

    <div class="v1-doc-quota">
      <div>
        <strong>{{ server ? '本机账户存储' : '模拟账户存储' }}</strong>
        <span>{{ formatBytes(store.usedBytes) }} / {{ formatBytes(store.quotaBytes) }}</span>
        <span>回收站占用已计入，永久删除释放</span>
      </div>
      <div class="v1-doc-quota-track"><span :style="{ width: `${quotaPercent}%` }"></span></div>
      <span>剩余 {{ formatBytes(store.availableBytes) }}</span>
    </div>

    <div class="v1-doc-layout">
      <aside class="v1-doc-folders">
        <div class="v1-doc-folders-head">
          <h2>文件夹</h2>
          <button type="button" class="v1-text-button" @click="createFolder">新建</button>
        </div>
        <button
          v-for="item in folderEntries"
          :key="item.value"
          type="button"
          class="v1-doc-folder-item"
          :class="{ active: filters.folderId === item.value }"
          @click="setFolder(item.value)"
        >
          <span>{{ item.label }}</span>
          <span>{{ item.count }}</span>
        </button>
        <div class="v1-doc-folder-manage">
          <button v-if="currentFolder" type="button" class="v1-text-button" @click="renameFolder">改名</button>
          <button v-if="currentFolder" type="button" class="v1-text-button danger" @click="deleteFolder">删除</button>
        </div>
        <p class="v1-drawer-note">每账户文件夹名称唯一；删除文件夹只移到未分类，不删除文档。</p>
      </aside>

      <div class="v1-doc-main">
        <div class="v1-doc-toolbar">
          <div class="v1-doc-search">
            <input v-model="filters.query" placeholder="搜索显示名或原文件名" aria-label="搜索文档" />
            <button v-if="filters.query" type="button" class="v1-text-button" @click="filters.query = ''">清除</button>
          </div>
          <details class="v1-doc-filter">
            <summary>类型</summary>
            <label><input v-model="filters.kinds" type="checkbox" value="pdf" /> PDF</label>
            <label><input v-model="filters.kinds" type="checkbox" value="txt" /> TXT</label>
            <label><input v-model="filters.kinds" type="checkbox" value="paste" /> 粘贴文本</label>
          </details>
          <label class="v1-doc-select-filter">解析
            <select v-model="filters.parse">
              <option value="all">全部</option>
              <option value="unparsed">未解析</option><option value="parsing">解析中</option>
              <option value="success">成功</option><option value="partial">部分成功</option><option value="failed">失败</option>
            </select>
          </label>
          <label class="v1-doc-select-filter">提取
            <select v-model="filters.extract">
              <option value="all">全部</option>
              <option value="not-extracted">未提取</option><option value="extracting">提取中</option>
              <option value="success">成功</option><option value="failed">失败</option><option value="cancelled">已取消</option>
            </select>
          </label>
          <label class="v1-doc-select-filter">审核
            <select v-model="filters.review">
              <option value="all">全部</option>
              <option value="not-started">未开始</option><option value="reviewing">审核中</option><option value="completed">完成</option>
            </select>
          </label>
          <label class="v1-doc-select-filter">候选
            <select v-model="candidateFilter">
              <option value="all">全部</option>
              <option value="pending">待审核</option>
              <option value="link-pending">关联待处理</option>
            </select>
          </label>
          <button type="button" class="v1-text-button" @click="resetFilters">重置</button>
          <details v-if="isDev" class="v1-doc-debug">
            <summary>调试</summary>
            <button type="button" @click="simulateLoadFailure">模拟加载失败</button>
          </details>
        </div>

        <div class="v1-doc-selection">
          <label class="v1-inline-check">
            <input type="checkbox" :checked="loadedSelected" :indeterminate.prop="loadedPartial" @change="toggleLoadedAll" />
            选择已加载
          </label>
          <button type="button" class="v1-text-button" @click="selectAllMatching">
            选择全部匹配（{{ matchingDocuments.length }}）
          </button>
          <span v-if="selectedIds.length">已选 {{ selectedIds.length }}{{ selectionScope === 'all' ? ' · 全部匹配' : ' · 已加载' }}</span>
          <button v-if="selectedIds.length" type="button" class="v1-text-button" @click="clearSelection">取消选择</button>
        </div>

        <div v-if="selectedIds.length" class="v1-doc-bulk">
          <button type="button" class="v1-button v1-button--secondary" @click="moveDialogOpen = true">批量移动</button>
          <button type="button" class="v1-button v1-button--secondary" @click="bulkExtract">批量提取</button>
          <button type="button" class="v1-button v1-button--secondary" @click="bulkDownload">批量下载</button>
          <button type="button" class="v1-button v1-button--danger-ghost" @click="bulkDelete">批量删除</button>
          <span>实际目标 {{ selectedActiveIds.length }} 项</span>
        </div>

        <div class="v1-doc-table" role="table" aria-label="文档列表">
          <div class="v1-doc-table-head" role="row">
            <span class="check"></span>
            <button type="button" @click="toggleSort('name')">名称</button>
            <button type="button" @click="toggleSort('recent')">最近阅读 {{ sortMark('recent') }}</button>
            <button type="button" @click="toggleSort('size')">大小 {{ sortMark('size') }}</button>
            <span>文件夹</span>
            <button type="button" @click="toggleSort('review')">审核 {{ sortMark('review') }}</button>
            <span>处理状态</span>
            <span>操作</span>
          </div>
          <div v-if="loading" class="v1-doc-loading">正在加载已保存文档…</div>
          <div v-else-if="loadError" class="v1-doc-load-error">
            {{ loadError }}
            <button type="button" class="v1-text-button" @click="retryLoad">重试</button>
          </div>
          <template v-else-if="displayedDocuments.length">
            <article
              v-for="doc in displayedDocuments"
              :key="doc.id"
              class="v1-doc-row"
              @click="openDocument(doc)"
            >
              <span class="check" @click.stop>
                <input type="checkbox" :checked="selectedIds.includes(doc.id)" @change="toggleSelect(doc.id)" />
              </span>
              <div class="v1-doc-name">
                <strong>{{ doc.displayName }}</strong>
                <span>{{ doc.originalName }} · {{ documentKindLabel(doc) }}</span>
              </div>
              <span class="v1-doc-muted">{{ formatShortDate(doc.lastReadAt) }}</span>
              <span class="v1-doc-muted">{{ formatBytes(doc.sizeBytes) }}</span>
              <span class="v1-doc-muted">{{ doc.folderNameSnapshot || store.folderName(doc.folderId) }}</span>
              <span class="v1-doc-review">
                <span :class="`v1-status-badge ${doc.reviewStatus}`">{{ reviewLabel(doc.reviewStatus) }}</span>
                <span>{{ reviewProgress(doc) }}%</span>
              </span>
              <span class="v1-doc-statuses">
                <span :class="`v1-status-badge ${doc.parseStatus}`">解析 · {{ parseLabel(doc.parseStatus) }}</span>
                <span :class="`v1-status-badge ${doc.extractStatus}`">提取 · {{ extractLabel(doc.extractStatus) }}</span>
              </span>
              <div class="v1-doc-row-actions" @click.stop>
                <button type="button" class="v1-text-button" @click="openDocument(doc)">阅读</button>
                <button type="button" class="v1-icon-button" :aria-label="doc.favorite ? '取消收藏' : '收藏'" @click="server ? server.command('favorite',{doc:doc.id}) : store.toggleFavorite(doc.id)">
                  {{ doc.favorite ? '★' : '☆' }}
                </button>
                <button type="button" class="v1-text-button" @click="renameDocument(doc)">改名</button>
                <button v-if="doc.kind !== 'pdf'" type="button" class="v1-text-button" @click="changeEncoding(doc)">编码</button>
                <button v-if="doc.parseStatus === 'failed'" type="button" class="v1-text-button" @click="retryParse(doc)">重试解析</button>
                <button v-if="doc.extractStatus === 'failed' || doc.extractStatus === 'cancelled'" type="button" class="v1-text-button" @click="retryExtract(doc)">重试提取</button>
                <button type="button" class="v1-text-button danger" @click="deleteDocument(doc)">删除</button>
              </div>
            </article>
          </template>
          <div v-else class="v1-doc-empty">
            当前范围没有文档。
            <button type="button" class="v1-button v1-button--primary" @click="importOpen = true">导入第一份</button>
          </div>
          <div ref="sentinel" class="v1-doc-sentinel">
            <span v-if="displayedDocuments.length < matchingDocuments.length">继续滚动加载…</span>
            <span v-else-if="matchingDocuments.length">已加载全部 {{ matchingDocuments.length }} 项</span>
          </div>
        </div>
        <p class="v1-drawer-note">最近阅读按阅读时间降序，未读按导入时间；改名/移动/任务更新不改变最近阅读。PDF 解析为模拟能力。</p>
      </div>
    </div>

    <V1DocumentImportDialog
      v-model="importOpen"
      :target-folder-id="filters.folderId !== 'all' && !['favorites', 'uncategorized'].includes(filters.folderId) ? filters.folderId : null"
      @imported="handleImported"
    />

    <el-dialog v-model="moveDialogOpen" title="批量移动文档" width="460px" class="v1-dialog">
      <p class="v1-dialog-hint">将 {{ selectedActiveIds.length }} 份文档移动到同一文件夹；逐项结果保留。</p>
      <label class="v1-form-row"><span>目标文件夹</span>
        <select v-model="moveTarget">
          <option value="">未分类</option>
          <option v-for="folder in store.activeFolders" :key="folder.id" :value="folder.id">{{ folder.name }}</option>
        </select>
      </label>
      <template #footer>
        <button type="button" class="v1-button v1-button--ghost" @click="moveDialogOpen = false">取消</button>
        <button type="button" class="v1-button v1-button--primary" @click="bulkMove">确认移动</button>
      </template>
    </el-dialog>

    <el-dialog v-model="resultDialogOpen" title="批量操作结果" width="560px" class="v1-dialog">
      <div class="v1-batch-result">
        <div v-for="item in batchResults" :key="`${item.documentId}-${item.name}`">
          <span :class="item.status">{{ item.status === 'success' ? '成功' : item.status === 'failure' ? '失败' : '跳过' }}</span>
          <strong>{{ item.name }}</strong>
          <span>{{ item.reason }}</span>
        </div>
      </div>
      <template #footer>
        <button v-if="canRetryFailed" type="button" class="v1-button v1-button--secondary" @click="retryFailedBatch">重试合资格失败项</button>
        <button type="button" class="v1-button v1-button--primary" @click="resultDialogOpen = false">关闭</button>
      </template>
    </el-dialog>
  </section>
</template>

<script setup lang="ts">
import { useConnection } from '@/v1/api/connection'
const server = useConnection()
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useV1DocumentStore } from '@/v1/stores/documents'
import { formatBytes, formatShortDate, documentKindLabel, parseLabel, extractLabel, reviewLabel } from '@/v1/documents/format'
import type { V1Document, V1DocumentFilters, V1DocumentOperationResult } from '@/v1/documents/types'
import V1DocumentImportDialog from '@/v1/components/documents/V1DocumentImportDialog.vue'

const isDev = import.meta.env.DEV

const store = useV1DocumentStore()
const route = useRoute()
const router = useRouter()
const VIEW_STATE_KEY = 'vm-v1-documents-view-v1'
interface StoredViewState {
  filters: V1DocumentFilters
  candidateFilter: 'all' | 'pending' | 'link-pending'
  loadedCount: number
  scrollY: number
}
function readViewState(): StoredViewState | null {
  try {
    const raw = sessionStorage.getItem(VIEW_STATE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as StoredViewState
    if (!parsed?.filters) return null
    return parsed
  } catch {
    return null
  }
}
const storedView = readViewState()
const candidateFilter = ref<'all' | 'pending' | 'link-pending'>(storedView?.candidateFilter ?? 'all')
const filters = reactive<V1DocumentFilters>(storedView?.filters ?? {
  folderId: 'all',
  query: '',
  kinds: [],
  parse: 'all',
  extract: 'all',
  review: 'all',
  sort: 'recent',
  direction: 'desc',
})
const loadedCount = ref(storedView?.loadedCount ?? 12)
const loading = ref(true)
const loadError = ref('')
const forceFailure = ref(false)
const importOpen = ref(false)
const moveDialogOpen = ref(false)
const moveTarget = ref('')
const resultDialogOpen = ref(false)
const batchResults = ref<V1DocumentOperationResult[]>([])
const lastBatchAction = ref<'move' | 'delete' | 'extract' | 'download' | null>(null)
const selectedIds = ref<string[]>([])
const selectionScope = ref<'loaded' | 'all'>('loaded')
const sentinel = ref<HTMLElement | null>(null)
let observer: IntersectionObserver | null = null
let filterSignature = ''

const matchingDocuments = computed(() => {
  const docs = store.queryDocuments(filters)
  if (candidateFilter.value === 'all') return docs
  return docs.filter((doc) => {
    const counts = store.candidateCounts(doc.id)
    return candidateFilter.value === 'pending' ? counts.pending > 0 : counts.linkPending > 0
  })
})
const displayedDocuments = computed(() => matchingDocuments.value.slice(0, loadedCount.value))
const selectedActiveIds = computed(() =>
  selectedIds.value.filter((documentId) => Boolean(store.getDocument(documentId))),
)
const loadedSelected = computed(
  () => displayedDocuments.value.length > 0 && displayedDocuments.value.every((doc) => selectedIds.value.includes(doc.id)),
)
const loadedPartial = computed(
  () => !loadedSelected.value && displayedDocuments.value.some((doc) => selectedIds.value.includes(doc.id)),
)
const quotaPercent = computed(() => (store.quotaBytes ? Math.min(100, Math.round((store.usedBytes / store.quotaBytes) * 100)) : 0))
const currentFolder = computed(() => (filters.folderId.startsWith('v1-doc-folder-') ? store.getFolder(filters.folderId) : undefined))
const canRetryFailed = computed(
  () =>
    (lastBatchAction.value === 'extract' || lastBatchAction.value === 'download') &&
    batchResults.value.some((item) => item.status === 'failure'),
)
const folderEntries = computed(() => {
  const entries = [
    { value: 'all', label: '全部', count: store.activeDocuments.length },
    { value: 'favorites', label: '我的收藏', count: store.activeDocuments.filter((doc) => doc.favorite).length },
    { value: 'uncategorized', label: '未分类', count: store.activeDocuments.filter((doc) => !doc.folderId).length },
  ]
  for (const folder of store.activeFolders) {
    entries.push({
      value: folder.id,
      label: folder.name,
      count: store.activeDocuments.filter((doc) => doc.folderId === folder.id).length,
    })
  }
  return entries
})

function reviewProgress(doc: V1Document): number {
  return store.candidateCounts(doc.id).completion
}

function sortMark(key: V1DocumentFilters['sort']): string {
  if (filters.sort !== key) return ''
  return filters.direction === 'asc' ? '↑' : '↓'
}

function toggleSort(key: V1DocumentFilters['sort']): void {
  if (filters.sort === key) filters.direction = filters.direction === 'asc' ? 'desc' : 'asc'
  else {
    filters.sort = key
    filters.direction = key === 'name' ? 'asc' : 'desc'
  }
}

function setFolder(folderId: string): void {
  filters.folderId = folderId
}

function resetFilters(): void {
  filters.folderId = 'all'
  filters.query = ''
  filters.kinds = []
  filters.parse = 'all'
  filters.extract = 'all'
  filters.review = 'all'
  filters.sort = 'recent'
  filters.direction = 'desc'
  candidateFilter.value = 'all'
}

function clearSelection(): void {
  selectedIds.value = []
  selectionScope.value = 'loaded'
}

function toggleSelect(documentId: string): void {
  const index = selectedIds.value.indexOf(documentId)
  if (index >= 0) selectedIds.value.splice(index, 1)
  else selectedIds.value.push(documentId)
}

function toggleLoadedAll(): void {
  if (loadedSelected.value) {
    selectedIds.value = selectedIds.value.filter((documentId) => !displayedDocuments.value.some((doc) => doc.id === documentId))
  } else {
    const next = new Set(selectedIds.value)
    for (const doc of displayedDocuments.value) next.add(doc.id)
    selectedIds.value = [...next]
    selectionScope.value = 'loaded'
  }
}

function selectAllMatching(): void {
  selectedIds.value = matchingDocuments.value.map((doc) => doc.id)
  selectionScope.value = 'all'
}

function saveViewState(): void {
  try {
    sessionStorage.setItem(
      VIEW_STATE_KEY,
      JSON.stringify({
        filters,
        candidateFilter: candidateFilter.value,
        loadedCount: loadedCount.value,
        scrollY: window.scrollY,
      }),
    )
  } catch {
    // 视图上下文恢复不可用时仅本次导航有效。
  }
}

function openDocument(doc: V1Document): void {
  saveViewState()
  void router.push(`/v1/documents/${doc.id}/reader`)
}

async function renameDocument(doc: V1Document): Promise<void> {
  const answer = await ElMessageBox.prompt('显示名可改，允许与原名不同；不影响下载名与去重。', '重命名文档', {
    confirmButtonText: '保存',
    cancelButtonText: '取消',
    inputValue: doc.displayName,
    inputPattern: /\S+/,
    inputErrorMessage: '显示名不能为空',
  }).catch(() => null)
  if (!answer) return
  if (server) { await server.command('renameDoc',{doc:doc.id,title:answer.value});return }
  const result = store.setDocumentDisplayName(doc.id, answer.value)
  if (result.result === 'invalid') ElMessage.warning(result.reason ?? '重命名失败')
}

async function changeEncoding(doc: V1Document): Promise<void> {
  const answer = await ElMessageBox.prompt(
    `当前：${doc.textEncoding ?? '未知'} · ${doc.encodingNote ?? '无编码记录'}。输入 utf-8 / gbk / gb18030 / utf-16le 重新解析；原始字节不变。`,
    '手动选择 TXT 编码',
    {
      confirmButtonText: '重新解析',
      cancelButtonText: '取消',
      inputValue: doc.textEncoding ?? 'utf-8',
      inputPattern: /\S+/,
    },
  ).catch(() => null)
  if (!answer) return
  const result = store.reparseTextEncoding(doc.id, answer.value)
  ElMessage[result.status === 'success' ? 'success' : 'warning'](result.reason)
}

async function createFolder(): Promise<void> {
  const answer = await ElMessageBox.prompt('文件夹名称（每账户唯一，单层）', '新建文件夹', {
    confirmButtonText: '创建',
    cancelButtonText: '取消',
    inputPattern: /\S+/,
  }).catch(() => null)
  if (!answer) return
  const result = store.createFolder(answer.value)
  if (result.result === 'invalid') ElMessage.warning(result.reason ?? '创建失败')
  else if (result.folder) filters.folderId = result.folder.id
}

async function renameFolder(): Promise<void> {
  if (!currentFolder.value) return
  const answer = await ElMessageBox.prompt('新名称', '重命名文件夹', {
    confirmButtonText: '保存',
    inputValue: currentFolder.value.name,
    inputPattern: /\S+/,
  }).catch(() => null)
  if (!answer) return
  const result = store.renameFolder(currentFolder.value.id, answer.value)
  if (result.result === 'invalid') ElMessage.warning(result.reason ?? '重命名失败')
}

async function deleteFolder(): Promise<void> {
  if (!currentFolder.value) return
  const confirmed = await ElMessageBox.confirm(
    `删除文件夹“${currentFolder.value.name}”？文档将移动到未分类，不会删除文档。`,
    '删除文件夹',
    { confirmButtonText: '删除文件夹', cancelButtonText: '取消', type: 'warning' },
  ).catch(() => null)
  if (!confirmed) return
  const moved = store.deleteFolder(currentFolder.value.id)
  filters.folderId = 'all'
  ElMessage.success(`已删除文件夹，${moved} 份文档移到未分类`)
}

function bulkMove(): void {
  batchResults.value = store.moveDocuments(selectedActiveIds.value, moveTarget.value || null)
  lastBatchAction.value = 'move'
  resultDialogOpen.value = true
  moveDialogOpen.value = false
}

async function bulkDelete(): Promise<void> {
  if (!selectedActiveIds.value.length) return
  const confirmed = await ElMessageBox.confirm(
    `将 ${selectedActiveIds.value.length} 份文档移入回收站？原文、候选、书签和笔记保留。`,
    '批量删除',
    { confirmButtonText: '移入回收站', cancelButtonText: '取消', type: 'warning' },
  ).catch(() => null)
  if (!confirmed) return
  batchResults.value = store.softDeleteDocuments(selectedActiveIds.value)
  lastBatchAction.value = 'delete'
  resultDialogOpen.value = true
  clearSelection()
}

function bulkExtract(): void {
  batchResults.value = store.batchExtract(selectedActiveIds.value)
  lastBatchAction.value = 'extract'
  resultDialogOpen.value = true
  ElMessage.success('合资格文档已创建模拟提取任务')
}

async function bulkDownload(): Promise<void> {
  const results: V1DocumentOperationResult[] = []
  for (const documentId of selectedActiveIds.value) {
    const doc = store.getDocument(documentId)
    const payload = server && doc ? {name:doc.originalName,downloadable:true,content:'',mime:'text/plain',reason:''} : store.prepareDownload(documentId)
    if (!payload) {
      results.push({ documentId, name: '未知文档', status: 'failure', reason: '文档不存在' })
      continue
    }
    if (!payload.downloadable) {
      results.push({ documentId, name: payload.name, status: 'failure', reason: payload.reason })
      continue
    }
    try {
      const blob = server ? await server.original(documentId) : new Blob([payload.content], { type: payload.mime })
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = payload.name
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      results.push({
        documentId,
        name: payload.name,
        status: 'success',
        reason: '已触发文本下载',
      })
    } catch {
      results.push({ documentId, name: payload.name, status: 'failure', reason: '浏览器多下载权限被拒绝或不可用' })
    }
  }
  batchResults.value = results
  lastBatchAction.value = 'download'
  resultDialogOpen.value = true
}

function retryFailedBatch(): void {
  const failedIds = batchResults.value.filter((item) => item.status === 'failure').map((item) => item.documentId)
  if (!failedIds.length) return
  if (lastBatchAction.value === 'extract') {
    batchResults.value = store.batchExtract(failedIds)
    ElMessage.success('已重新校验并创建合资格失败项的提取任务')
  } else if (lastBatchAction.value === 'download') {
    const previous = selectedIds.value
    selectedIds.value = failedIds
    bulkDownload()
    selectedIds.value = previous
  }
}

async function deleteDocument(doc: V1Document): Promise<void> {
  const confirmed = await ElMessageBox.confirm(`将“${doc.displayName}”移入回收站？`, '删除文档', {
    confirmButtonText: '移入回收站',
    cancelButtonText: '取消',
    type: 'warning',
  }).catch(() => null)
  if (confirmed) {
    store.softDeleteDocument(doc.id)
    ElMessage.success('已移入回收站')
  }
}

function retryParse(doc: V1Document): void {
  store.retryParse(doc.id)
  ElMessage.success('已创建模拟解析重试任务')
}

function retryExtract(doc: V1Document): void {
  const task = store.retryExtract(doc.id)
  if (!task) ElMessage.warning('没有成功解析文本或已有活跃提取任务')
  else ElMessage.success('已创建模拟提取重试任务')
}

function simulateLoadFailure(): void {
  forceFailure.value = true
  void loadDocuments()
}

async function loadDocuments(): Promise<void> {
  loading.value = true
  loadError.value = ''
  await new Promise((resolve) => window.setTimeout(resolve, 160))
  if (forceFailure.value) {
    loading.value = false
    loadError.value = '模拟文档列表加载失败，请重试'
    return
  }
  loading.value = false
}

function retryLoad(): void {
  forceFailure.value = false
  void loadDocuments()
}

function handleImported(): void {
  importOpen.value = false
  loadedCount.value = Math.max(loadedCount.value, 12)
}

function updateSelectionOnFilterChange(): void {
  const signature = JSON.stringify([
    filters.folderId,
    filters.query,
    [...filters.kinds].sort(),
    filters.parse,
    filters.extract,
    filters.review,
    candidateFilter.value,
  ])
  if (signature !== filterSignature) {
    filterSignature = signature
    clearSelection()
    loadedCount.value = 12
  }
}

watch(
  () => [filters.folderId, filters.query, filters.kinds.join(','), filters.parse, filters.extract, filters.review, candidateFilter.value],
  updateSelectionOnFilterChange,
  { deep: true },
)

watch(
  [() => ({ ...filters, kinds: [...filters.kinds] }), candidateFilter, loadedCount],
  () => saveViewState(),
  { deep: true },
)

watch(
  () => route.query.candidate,
  () => {
    applyRouteCandidateFilter()
    updateSelectionOnFilterChange()
  },
)

function onWindowScroll(): void {
  saveViewState()
}

onMounted(() => window.addEventListener('scroll', onWindowScroll, { passive: true }))

function applyRouteCandidateFilter(): void {
  const value = typeof route.query.candidate === 'string' ? route.query.candidate : ''
  if (value === 'pending' || value === 'link-pending') candidateFilter.value = value
}

onMounted(async () => {
  applyRouteCandidateFilter()
  await loadDocuments()
  updateSelectionOnFilterChange()
  if (storedView?.scrollY) {
    await nextTick()
    window.scrollTo({ top: storedView.scrollY, behavior: 'instant' })
  }
  observer = new IntersectionObserver(
    (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return
      if (loadedCount.value < matchingDocuments.value.length) loadedCount.value += 10
    },
    { rootMargin: '120px' },
  )
  if (sentinel.value) observer.observe(sentinel.value)
})

watch(sentinel, (next) => {
  if (!observer) return
  observer.disconnect()
  if (next) observer.observe(next)
})

onBeforeUnmount(() => {
  saveViewState()
  window.removeEventListener('scroll', onWindowScroll)
  observer?.disconnect()
})
</script>
