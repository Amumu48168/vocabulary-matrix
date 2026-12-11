<template>
  <section v-if="loading" class="v1-page v1-trash-page">
    <V1StatusState type="loading" title="正在加载词汇回收站" />
  </section>
  <section v-else-if="error" class="v1-page v1-trash-page">
    <V1StatusState type="error" title="词汇回收站加载失败" :description="error" @retry="retryLoad" />
  </section>
  <section v-else class="v1-page v1-trash-page">
    <header class="v1-page-head">
      <div>
        <h1>词汇回收站 <span class="v1-page-count">{{ store.trashedWords.length }}</span></h1>
        <p>软删除的词汇可恢复；永久删除后重新添加会生成新身份。</p>
      </div>
      <div class="v1-page-actions">
        <details v-if="isDev" class="v1-trash-debug">
          <summary>调试</summary>
          <button type="button" class="v1-button v1-button--ghost" @click="simulateLoadFailure">模拟加载失败</button>
        </details>
        <button type="button" class="v1-button v1-button--ghost" @click="router.push('/v1/vocabulary')">← 返回个人词库</button>
      </div>
    </header>

    <div v-if="store.trashedWords.length" class="v1-trash-toolbar">
      <label class="v1-inline-check">
        <input type="checkbox" :checked="allSelected" :indeterminate="someSelected && !allSelected" @change="toggleAll" />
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

    <div v-if="store.trashedWords.length" class="v1-trash-list">
      <article v-for="word in store.trashedWords" :key="word.id" class="v1-trash-row">
        <label class="v1-inline-check v1-trash-check">
          <input type="checkbox" :checked="selectedIds.has(word.id)" @change="toggleRow(word.id)" />
        </label>
        <div class="v1-trash-main">
          <strong>{{ word.term }}</strong>
          <span>{{ word.partOfSpeech }} · {{ firstDefinition(word.id) || '空释义' }}</span>
          <em>删除于 {{ formatDate(word.deletedAt) }}</em>
        </div>
        <div class="v1-page-actions">
          <button type="button" class="v1-button v1-button--secondary" @click="restore(word.id)">恢复</button>
          <button type="button" class="v1-button v1-button--danger-ghost" @click="permanentDelete(word.id)">永久删除</button>
        </div>
      </article>
    </div>
    <V1StatusState v-else type="empty" title="词汇回收站为空" description="删除的词汇会出现在这里。" />

    <p v-if="conflictMessage" class="v1-conflict-banner">{{ conflictMessage }}</p>
    <p v-if="batchResult" class="v1-trash-note">
      {{ batchResult.failure ? '失败项保留在回收站，可再次尝试；成功项已立即生效。' : '批量操作已逐项完成。' }}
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
const conflictMessage = ref('')
const batchResult = ref<V1BatchResult | null>(null)

const allSelected = computed(
  () => store.trashedWords.length > 0 && store.trashedWords.every((word) => selectedIds.value.has(word.id)),
)
const someSelected = computed(() => selectedIds.value.size > 0)

function firstDefinition(wordId: string): string {
  const word = store.getWord(wordId)
  return word ? store.activeDefinitions(word)[0]?.text ?? '' : ''
}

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
    : new Set(store.trashedWords.map((word) => word.id))
}

function restore(wordId: string): void {
  const result = store.restoreWord(wordId)
  if (result.result === 'conflict') {
    conflictMessage.value = '恢复冲突：个人词库已存在同名词汇，不会自动覆盖。请先处理已有词汇。'
    ElMessage.warning(conflictMessage.value)
  } else {
    conflictMessage.value = ''
    ElMessage.success('词汇已恢复（模拟）')
  }
  const next = new Set(selectedIds.value)
  next.delete(wordId)
  selectedIds.value = next
}

async function restoreSelected(): Promise<void> {
  const ids = [...selectedIds.value]
  if (!ids.length) return
  try {
    await ElMessageBox.confirm(`确认恢复已选择的 ${ids.length} 条词汇？冲突项不会自动覆盖。`, '批量恢复', {
      type: 'warning',
      confirmButtonText: '恢复',
      cancelButtonText: '取消',
    })
  } catch {
    return
  }
  const items = ids.map((id) => {
    const word = store.getWord(id)
    const term = word?.term ?? id
    const result = store.restoreWord(id)
    if (result.result === 'conflict') {
      return { id, term, status: 'failure' as const, reason: '恢复冲突，未自动覆盖' }
    }
    return { id, term, status: 'success' as const, reason: '已恢复' }
  })
  batchResult.value = {
    items,
    success: items.filter((item) => item.status === 'success').length,
    failure: items.filter((item) => item.status === 'failure').length,
    skipped: 0,
  }
  selectedIds.value = new Set()
}

async function permanentDeleteSelected(): Promise<void> {
  const ids = [...selectedIds.value]
  if (!ids.length) return
  try {
    await ElMessageBox.confirm(`确认永久删除已选择的 ${ids.length} 条词汇？不可恢复。`, '批量永久删除', {
      type: 'error',
      confirmButtonText: '永久删除',
      cancelButtonText: '取消',
    })
  } catch {
    return
  }
  const items = ids.map((id) => {
    const word = store.getWord(id)
    const term = word?.term ?? id
    store.permanentDeleteWord(id)
    return { id, term, status: 'success' as const, reason: '已永久删除' }
  })
  batchResult.value = {
    items,
    success: items.length,
    failure: 0,
    skipped: 0,
  }
  selectedIds.value = new Set()
}

async function permanentDelete(wordId: string): Promise<void> {
  try {
    await ElMessageBox.confirm('永久删除后不可恢复；之后重新添加会生成新身份。确认删除？', '永久删除词汇', {
      type: 'error',
      confirmButtonText: '永久删除',
      cancelButtonText: '取消',
    })
  } catch {
    return
  }
  const word = store.getWord(wordId)
  store.permanentDeleteWord(wordId)
  if (word) ElMessage.success('词汇已永久删除（模拟）')
  else ElMessage.error('词汇已失效，未执行删除')
}

onMounted(() => {
  void loadTrash()
})
</script>
