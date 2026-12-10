<template>
  <section class="v1-page v1-trash-page">
    <header class="v1-page-head">
      <div>
        <h1>笔记本回收站 <span class="v1-page-count">{{ store.trashedNotebooks.length }}</span></h1>
        <p>删除笔记本不会删除个人词库词汇；恢复后重新校验有效关联。</p>
      </div>
      <div class="v1-page-actions">
        <button type="button" class="v1-button v1-button--ghost" @click="router.push('/v1/notebooks')">← 返回笔记本</button>
      </div>
    </header>

    <div v-if="store.trashedNotebooks.length" class="v1-trash-list">
      <article v-for="notebook in store.trashedNotebooks" :key="notebook.id" class="v1-trash-row">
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
    <V1StatusState v-else type="empty" title="笔记本回收站为空" description="删除的笔记本会出现在这里。" />

    <p class="v1-trash-note">恢复不会复活主动移除的关联；只有两端仍有效的关联才会重新计数。</p>
  </section>
</template>

<script setup lang="ts">
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useV1LibraryStore } from '@/v1/stores/library'
import V1StatusState from '@/v1/components/common/V1StatusState.vue'

const router = useRouter()
const store = useV1LibraryStore()

function formatDate(value: string | null): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function restore(id: string): void {
  store.restoreNotebook(id)
  ElMessage.success('笔记本已恢复（模拟）')
}

async function permanentDelete(id: string): Promise<void> {
  try {
    await ElMessageBox.confirm('永久删除笔记本会移除其关联记录，但不会删除个人词库词汇。确认继续？', '永久删除笔记本', {
      type: 'error',
      confirmButtonText: '永久删除',
      cancelButtonText: '取消',
    })
  } catch {
    return
  }
  store.permanentDeleteNotebook(id)
  ElMessage.success('笔记本已永久删除（模拟）')
}
</script>
