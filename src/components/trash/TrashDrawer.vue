<template>
  <el-drawer
    :model-value="open"
    title="最近删除"
    size="540px"
    class="trash-drawer"
    append-to-body
    @update:model-value="(value: boolean) => emit('update:open', value)"
  >
    <div class="trash">
      <p class="trash-note">
        删除的词汇、单词本与资料会保留 30 天（演示规则），可随时恢复。
      </p>

      <div class="chips trash-chips">
        <button
          v-for="tab in tabs"
          :key="tab.key"
          type="button"
          class="chip"
          :class="{ active: filter === tab.key }"
          @click="filter = tab.key"
        >
          {{ tab.label }}<span class="n">{{ tab.count }}</span>
        </button>
      </div>

      <div v-if="filteredEntries.length" class="trash-list">
        <div v-for="entry in filteredEntries" :key="entry.id" class="trash-row">
          <span class="trash-type">{{ typeLabel(entry) }}</span>
          <div class="trash-main">
            <p class="trash-title">{{ entryTitle(entry) }}</p>
            <p class="trash-sub">{{ entrySubtitle(entry) }}</p>
            <p class="trash-meta">删除于 {{ timeAgo(entry.deletedAt) }} · 保留剩余 {{ daysLeft(entry.deletedAt) }} 天</p>
          </div>
          <div class="trash-actions">
            <button type="button" class="icon-btn sm" title="恢复" @click="restore(entry)">
              <el-icon><RefreshLeft /></el-icon>
            </button>
            <button type="button" class="icon-btn sm" title="彻底删除" @click="purge(entry)">
              <el-icon><Delete /></el-icon>
            </button>
          </div>
        </div>
      </div>

      <EmptyState
        v-else-if="!store.trash.length"
        :icon="Delete"
        title="回收站是空的"
        description="删除的词汇、单词本和资料会出现在这里。"
      />
      <EmptyState v-else :icon="Delete" title="这个分类没有内容" description="切换分类查看其他已删除项目。" />

      <div v-if="store.trash.length" class="trash-foot">
        <span class="tiny subtle">共 {{ store.trash.length }} 项</span>
        <button type="button" class="text-link trash-clear" @click="clearAll">清空回收站</button>
      </div>
    </div>
  </el-drawer>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Delete, RefreshLeft } from '@element-plus/icons-vue'
import type { TrashEntry } from '@/types'
import { useAppStore } from '@/stores/app'
import { timeAgo } from '@/utils'
import { DOC_TYPE_META } from '@/utils/display'
import EmptyState from '@/components/common/EmptyState.vue'

type FilterType = 'all' | 'word' | 'notebook' | 'document'

defineProps<{ open: boolean }>()
const emit = defineEmits<{ 'update:open': [value: boolean] }>()

const store = useAppStore()
const filter = ref<FilterType>('all')

const tabs = computed(() => [
  { key: 'all' as FilterType, label: '全部', count: store.trash.length },
  { key: 'word' as FilterType, label: '词汇', count: store.trash.filter((entry) => entry.type === 'word').length },
  { key: 'notebook' as FilterType, label: '单词本', count: store.trash.filter((entry) => entry.type === 'notebook').length },
  { key: 'document' as FilterType, label: '资料', count: store.trash.filter((entry) => entry.type === 'document').length },
])

const filteredEntries = computed(() => {
  if (filter.value === 'all') return store.trash
  return store.trash.filter((entry) => entry.type === filter.value)
})

function typeLabel(entry: TrashEntry): string {
  if (entry.type === 'word') return '词汇'
  if (entry.type === 'notebook') return '单词本'
  return DOC_TYPE_META[entry.document.type].label
}

function entryTitle(entry: TrashEntry): string {
  if (entry.type === 'word') return `${entry.word.word} ${entry.word.phonetic}`
  if (entry.type === 'notebook') return entry.notebook.name
  return entry.document.name
}

function entrySubtitle(entry: TrashEntry): string {
  if (entry.type === 'word') return entry.word.definition || '（无释义）'
  if (entry.type === 'notebook') {
    return `${entry.notebook.wordIds.length} 个词汇 · ${entry.notebook.description || '暂无描述'}`
  }
  return `${entry.document.candidateCount} 候选词 · ${entry.document.duplicateSkipped} 重复跳过`
}

function daysLeft(deletedAt: string): number {
  const passed = Math.floor((Date.now() - new Date(deletedAt).getTime()) / 86400000)
  return Math.max(0, 30 - passed)
}

function restore(entry: TrashEntry) {
  const restored = store.restoreTrashEntry(entry.id)
  if (!restored) {
    ElMessage.error('恢复失败，请重试')
    return
  }
  if (restored.type === 'word') {
    ElMessage.success(`已恢复「${restored.word.word}」`)
  } else if (restored.type === 'notebook') {
    ElMessage.success(`已恢复单词本「${restored.notebook.name}」，词汇仍保留在词库`)
  } else {
    ElMessage.success(`已恢复资料「${restored.document.name}」`)
  }
}

async function purge(entry: TrashEntry) {
  try {
    await ElMessageBox.confirm(`彻底删除「${entryTitle(entry)}」后不可恢复。`, '彻底删除', {
      confirmButtonText: '彻底删除',
      cancelButtonText: '取消',
      type: 'warning',
    })
  } catch {
    return
  }
  store.purgeTrashEntry(entry.id)
  ElMessage.success('已彻底删除')
}

async function clearAll() {
  try {
    await ElMessageBox.confirm(`将彻底删除回收站中的 ${store.trash.length} 项内容。`, '清空回收站', {
      confirmButtonText: '清空',
      cancelButtonText: '取消',
      type: 'warning',
    })
  } catch {
    return
  }
  store.emptyTrash()
  ElMessage.success('回收站已清空')
}
</script>

<style scoped>
.trash {
  display: flex;
  flex-direction: column;
  min-height: 100%;
}
.trash-note {
  padding: 12px 14px;
  border-radius: 11px;
  background: var(--vm-surface-2);
  font-size: 11.5px;
  line-height: 1.65;
  color: var(--vm-ink-3);
  margin-bottom: 18px;
}
.trash-chips {
  margin-bottom: 10px;
}
.trash-list {
  display: flex;
  flex-direction: column;
}
.trash-row {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 15px 0;
  border-bottom: 1px solid var(--vm-line);
}
.trash-row:last-child {
  border-bottom: none;
}
.trash-type {
  width: 44px;
  flex-shrink: 0;
  padding-top: 1px;
  font-family: var(--vm-mono);
  font-size: 9px;
  color: var(--vm-ink-4);
  letter-spacing: 0.02em;
}
.trash-main {
  flex: 1;
  min-width: 0;
}
.trash-title {
  font-size: 12.5px;
  font-weight: 550;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.trash-sub {
  margin-top: 3px;
  font-size: 11.5px;
  color: var(--vm-ink-3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.trash-meta {
  margin-top: 5px;
  font-size: 10px;
  color: var(--vm-ink-4);
}
.trash-actions {
  display: flex;
  gap: 2px;
  flex-shrink: 0;
}
.trash-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: auto;
  padding-top: 20px;
  border-top: 1px solid var(--vm-line);
}
.trash-clear {
  font-size: 11.5px;
  color: var(--vm-danger);
}

/* ===== V0.3 暖色精修 ===== */
.trash-note {
  background: var(--vm-accent-soft);
  color: var(--vm-warning);
  font-size: 12.5px;
  border-radius: 12px;
}
.trash-chips {
  margin-bottom: 12px;
}
.trash-row {
  gap: 14px;
  padding: 16px 0;
  border-bottom-color: var(--vm-line);
}
.trash-type {
  color: var(--vm-ink-3);
  font-size: 10px;
}
.trash-title {
  font-size: 13.5px;
  font-weight: 550;
}
.trash-sub {
  font-size: 12.5px;
  color: var(--vm-ink-3);
}
.trash-meta {
  font-size: 11.5px;
  color: var(--vm-ink-3);
}
.trash-actions .icon-btn {
  color: var(--vm-ink-3);
}
.trash-foot {
  border-top-color: var(--vm-line);
}
.trash-clear {
  font-size: 12.5px;
}



/* ===== V0.4 neutral light / dark ===== */
.trash-note { background: var(--vm-warning-soft); color: var(--vm-warning); }
.trash-row:hover { background: var(--vm-surface-2); }



/* ===== V0.5 Apple ===== */
.trash-note { border-radius: 14px; }
.trash-row:hover { background: var(--vm-control-bg); }

</style>
