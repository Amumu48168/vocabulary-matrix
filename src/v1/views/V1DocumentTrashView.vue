<template>
  <section class="v1-page v1-document-trash-page">
    <header class="v1-page-head">
      <div>
        <h1>文档回收站</h1>
        <p>只读预览保留原文与候选状态；恢复保留书签、笔记、位置和关系，不自动重启任务。</p>
      </div>
      <div class="v1-page-actions">
        <RouterLink class="v1-button v1-button--ghost" to="/v1/documents">返回文档库</RouterLink>
        <button type="button" class="v1-button v1-button--danger-ghost" :disabled="!store.trashedDocuments.length" @click="emptyTrash">清空回收站</button>
      </div>
    </header>

    <div class="v1-doc-toolbar">
      <div class="v1-doc-search">
        <input v-model="query" placeholder="搜索名称或原文件名" aria-label="搜索回收站" />
        <button v-if="query" type="button" class="v1-text-button" @click="query = ''">清除</button>
      </div>
      <details v-if="isDev" class="v1-doc-debug">
        <summary>调试</summary>
        <button type="button" @click="simulateFailure">模拟加载失败</button>
      </details>
      <span class="v1-drawer-note">删除时间降序 · 不可逆操作二次确认</span>
    </div>

    <div v-if="selected.length" class="v1-doc-bulk">
      <span>已选 {{ selected.length }}</span>
      <button type="button" class="v1-button v1-button--secondary" @click="bulkRestore">批量恢复</button>
      <button type="button" class="v1-button v1-button--danger-ghost" @click="bulkDelete">批量永久删除</button>
      <button type="button" class="v1-text-button" @click="selected = []">取消选择</button>
    </div>

    <div class="v1-trash-table">
      <div class="v1-trash-head">
        <span></span><span>名称</span><span>类型/大小</span><span>原文件夹</span><span>删除时间</span><span>操作</span>
      </div>
      <div v-if="loading" class="v1-doc-loading">正在加载回收站…</div>
      <div v-else-if="loadError" class="v1-doc-load-error">
        {{ loadError }}
        <button type="button" class="v1-text-button" @click="retryLoad">重试</button>
      </div>
      <template v-else-if="visible.length">
        <article v-for="doc in visible" :key="doc.id" class="v1-trash-row">
          <input v-model="selected" type="checkbox" :value="doc.id" />
          <div><strong>{{ doc.displayName }}</strong><span>{{ doc.originalName }}</span></div>
          <span>{{ documentKindLabel(doc) }} · {{ formatBytes(doc.sizeBytes) }}</span>
          <span>{{ doc.folderNameSnapshot || '未分类' }}</span>
          <span>{{ formatDateTime(doc.deletedAt) }}</span>
          <div class="v1-trash-actions">
            <RouterLink class="v1-text-button" :to="`/v1/documents/${doc.id}/reader?preview=1`">只读预览</RouterLink>
            <button type="button" class="v1-text-button" @click="restore(doc)">恢复</button>
            <button type="button" class="v1-text-button danger" @click="deleteOne(doc)">永久删除</button>
          </div>
        </article>
      </template>
      <div v-else class="v1-doc-empty">回收站为空</div>
      <div ref="sentinel" class="v1-doc-sentinel">
        <span v-if="visible.length < filtered.length">继续滚动加载…</span>
        <span v-else-if="filtered.length">已加载全部 {{ filtered.length }} 项</span>
      </div>
    </div>

    <el-dialog v-model="resultOpen" title="回收站批量结果" width="540px" class="v1-dialog">
      <div class="v1-batch-result">
        <div v-for="item in results" :key="item.documentId">
          <span :class="item.status">{{ item.status === 'success' ? '成功' : item.status === 'failure' ? '失败' : '跳过' }}</span>
          <strong>{{ item.name }}</strong><span>{{ item.reason }}</span>
        </div>
      </div>
      <template #footer><button type="button" class="v1-button v1-button--primary" @click="resultOpen = false">关闭</button></template>
    </el-dialog>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useV1DocumentStore } from '@/v1/stores/documents'
import { documentKindLabel, formatBytes, formatDateTime } from '@/v1/documents/format'
import type { V1Document, V1DocumentOperationResult } from '@/v1/documents/types'

const isDev = import.meta.env.DEV

const store = useV1DocumentStore()
const query = ref('')
const selected = ref<string[]>([])
const loadedCount = ref(12)
const loading = ref(true)
const loadError = ref('')
const forceFailure = ref(false)
const resultOpen = ref(false)
const results = ref<V1DocumentOperationResult[]>([])
const sentinel = ref<HTMLElement | null>(null)
let observer: IntersectionObserver | null = null

const filtered = computed(() => store.queryTrash(query.value))
const visible = computed(() => filtered.value.slice(0, loadedCount.value))

async function load(): Promise<void> {
  loading.value = true
  loadError.value = ''
  await new Promise((resolve) => window.setTimeout(resolve, 150))
  if (forceFailure.value) {
    loadError.value = '模拟回收站加载失败'
    loading.value = false
    return
  }
  loading.value = false
}

function simulateFailure(): void {
  forceFailure.value = true
  void load()
}
function retryLoad(): void {
  forceFailure.value = false
  void load()
}

async function restore(doc: V1Document): Promise<void> {
  const result = store.restoreDocument(doc.id)
  ElMessage[result.status === 'success' ? 'success' : 'warning'](result.reason)
}

async function deleteOne(doc: V1Document): Promise<void> {
  const confirmed = await ElMessageBox.confirm(
    `永久删除“${doc.displayName}”？将清理候选、审核、书签、笔记和位置；已入库词汇/来源快照保留。`,
    '永久删除',
    { confirmButtonText: '永久删除', cancelButtonText: '取消', type: 'warning' },
  ).catch(() => null)
  if (!confirmed) return
  store.permanentDeleteDocument(doc.id)
  ElMessage.success('已永久删除')
}

function bulkRestore(): void {
  results.value = selected.value
    .filter((documentId) => store.getDocument(documentId, true))
    .map((documentId) => store.restoreDocument(documentId))
  selected.value = []
  resultOpen.value = true
}

async function bulkDelete(): Promise<void> {
  const confirmed = await ElMessageBox.confirm(`永久删除 ${selected.value.length} 份文档？不可恢复。`, '批量永久删除', {
    confirmButtonText: '永久删除',
    cancelButtonText: '取消',
    type: 'warning',
  }).catch(() => null)
  if (!confirmed) return
  results.value = selected.value.map((documentId) => store.permanentDeleteDocument(documentId))
  selected.value = []
  resultOpen.value = true
}

async function emptyTrash(): Promise<void> {
  const confirmed = await ElMessageBox.confirm('清空回收站将永久删除全部文档及其候选/书签/笔记，不可恢复。', '清空回收站', {
    confirmButtonText: '清空',
    cancelButtonText: '取消',
    type: 'warning',
  }).catch(() => null)
  if (!confirmed) return
  results.value = store.emptyTrash()
  resultOpen.value = true
}

watch(query, () => {
  loadedCount.value = 12
})
watch(filtered, () => {
  selected.value = selected.value.filter((documentId) => Boolean(store.getDocument(documentId, true)))
})

onMounted(async () => {
  await load()
  observer = new IntersectionObserver(
    (entries) => {
      if (entries.some((entry) => entry.isIntersecting) && loadedCount.value < filtered.value.length) loadedCount.value += 10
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
onBeforeUnmount(() => observer?.disconnect())
</script>
