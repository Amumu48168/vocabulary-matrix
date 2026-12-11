<template>
  <section v-if="loading" class="v1-page v1-trash-page">
    <V1StatusState type="loading" title="正在加载单词本回收站" />
  </section>
  <section v-else-if="error" class="v1-page v1-trash-page">
    <V1StatusState type="error" title="单词本回收站加载失败" :description="error" @retry="retryLoad" />
  </section>
  <section v-else class="v1-page v1-trash-page">
    <header class="v1-page-head">
      <div>
        <h1>单词本回收站 <span class="v1-page-count">{{ store.trashedNotebooks.length }}</span></h1>
        <p>删除单词本不会删除个人词库词汇；恢复后重新校验有效关联。</p>
      </div>
      <div class="v1-page-actions">
        <details v-if="isDev" class="v1-trash-debug">
          <summary>调试</summary>
          <button type="button" class="v1-button v1-button--ghost" @click="simulateLoadFailure">模拟加载失败</button>
        </details>
        <button type="button" class="v1-button v1-button--ghost" @click="router.push('/v1/notebooks')">← 返回单词本</button>
      </div>
    </header>

    <div v-if="store.trashedNotebooks.length" class="v1-trash-toolbar">
      <label class="v1-inline-check">
        <input type="checkbox" :checked="allSelected" @change="toggleAll" />
        全选
      </label>
      <span class="v1-trash-selected">已选 {{ selectedIds.size }} 条</span>
      <button type="button" class="v1-button v1-button--secondary" :disabled="!selectedIds.size" @click="restoreSelected">
        批量恢复
      </button>
      <button type="button" class="v1-button v1-button--danger-ghost" :disabled="!selectedIds.size" @click="permanentDeleteSelected">
        批量永久删除
      </button>
    </div>

    <div v-if="batchResult" class="v1-batch-counts">
      <span class="success">{{ batchResult.success }} 成功</span>
      <span class="failure">{{ batchResult.failure }} 失败</span>
    </div>

    <div v-if="store.trashedNotebooks.length" class="v1-trash-list">
      <article v-for="notebook in store.trashedNotebooks" :key="notebook.id" class="v1-trash-row">
        <label class="v1-inline-check v1-trash-check">
          <input type="checkbox" :checked="selectedIds.has(notebook.id)" @change="toggleRow(notebook.id)" />
        </label>
        <div class="v1-trash-main">
          <strong>{{ notebook.name }}</strong>
          <span>{{ notebook.description || '暂无描述' }}</span>
          <em>删除于 {{ formatDate(notebook.deletedAt) }} · 有效关联 {{ store.notebookWordCount(notebook.id) }} 个词汇</em>
        </div>
        <div class="v1-page-actions">
          <button type="button" class="v1-button v1-button--secondary" @click="restore(notebook.id)">恢复</button>
          <button type="button" class="v1-button v1-button--danger-ghost" @click="permanentDelete(notebook.id)">永久删除</button>
        </div>
      </article>
    </div>
    <V1StatusState v-else type="empty" title="单词本回收站为空" description="删除的单词本会出现在这里。" />

    <p class="v1-trash-note">恢复不会复活主动移除的关联；只有两端仍有效的关联才会重新计数。</p>
    <p v-if="batchResult" class="v1-trash-note">
      {{ batchResult.failure ? '失败项保留在回收站；成功项已立即生效。' : '批量操作已逐项完成。' }}
    </p>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useV1LibraryStore } from '@/v1/stores/library'
import type { V1BatchResult } from '@/v1/types'
import V1StatusState from '@/v1/components/common/V1StatusState.vue'

const isDev = import.meta.env.DEV

const router = useRouter()
const store = useV1LibraryStore()
const loading = ref(true)
const error = ref('')
const forceFailure = ref(false)
const selectedIds = ref(new Set<string>())
const batchResult = ref<V1BatchResult | null>(null)

const allSelected = computed(
  () => store.trashedNotebooks.length > 0 && store.trashedNotebooks.every((notebook) => selectedIds.value.has(notebook.id)),
)

function formatDate(value: string | null): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

async function loadTrash(): Promise<void> {
  loading.value = true
  error.value = ''
  await new Promise((resolve) => window.setTimeout(resolve, 220))
  if (forceFailure.value) {
    loading.value = false
    error.value = '模拟回收站加载失败：请重试'
    return
  }
  loading.value = false
}

function retryLoad(): void {
  forceFailure.value = false
  void loadTrash()
}

function simulateLoadFailure(): void {
  forceFailure.value = true
  void loadTrash()
}

function toggleRow(id: string): void {
  const next = new Set(selectedIds.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  selectedIds.value = next
}

function toggleAll(): void {
  selectedIds.value = allSelected.value
    ? new Set()
    : new Set(store.trashedNotebooks.map((notebook) => notebook.id))
}

function restore(id: string): void {
  store.restoreNotebook(id)
  const next = new Set(selectedIds.value)
  next.delete(id)
  selectedIds.value = next
  ElMessage.success('单词本已恢复（模拟）')
}

async function restoreSelected(): Promise<void> {
  const ids = [...selectedIds.value]
  if (!ids.length) return
  try {
    await ElMessageBox.confirm(`确认恢复已选择的 ${ids.length} 个单词本？`, '批量恢复', {
      type: 'warning',
      confirmButtonText: '恢复',
      cancelButtonText: '取消',
    })
  } catch {
    return
  }
  const items = ids.map((id) => {
    const notebook = store.getNotebook(id)
    store.restoreNotebook(id)
    return {
      id,
      term: notebook?.name ?? id,
      status: 'success' as const,
      reason: '已恢复',
    }
  })
  batchResult.value = { items, success: items.length, failure: 0, skipped: 0 }
  selectedIds.value = new Set()
}

async function permanentDeleteSelected(): Promise<void> {
  const ids = [...selectedIds.value]
  if (!ids.length) return
  try {
    await ElMessageBox.confirm(`确认永久删除已选择的 ${ids.length} 个单词本？个人词库词汇会保留。`, '批量永久删除', {
      type: 'error',
      confirmButtonText: '永久删除',
      cancelButtonText: '取消',
    })
  } catch {
    return
  }
  const items = ids.map((id) => {
    const notebook = store.getNotebook(id)
    store.permanentDeleteNotebook(id)
    return {
      id,
      term: notebook?.name ?? id,
      status: 'success' as const,
      reason: '已永久删除，词汇保留',
    }
  })
  batchResult.value = { items, success: items.length, failure: 0, skipped: 0 }
  selectedIds.value = new Set()
}

async function permanentDelete(id: string): Promise<void> {
  try {
    await ElMessageBox.confirm('永久删除单词本会移除其关联记录，但不会删除个人词库词汇。确认继续？', '永久删除单词本', {
      type: 'error',
      confirmButtonText: '永久删除',
      cancelButtonText: '取消',
    })
  } catch {
    return
  }
  store.permanentDeleteNotebook(id)
  ElMessage.success('单词本已永久删除（模拟）')
}

onMounted(() => {
  void loadTrash()
})
</script>
