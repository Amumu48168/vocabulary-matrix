<template>
  <section class="v1-page v1-trash-page">
    <header class="v1-page-head">
      <div>
        <h1>词汇回收站 <span class="v1-page-count">{{ store.trashedWords.length }}</span></h1>
        <p>软删除的词汇可恢复；永久删除后重新添加会生成新身份。</p>
      </div>
      <div class="v1-page-actions">
        <button type="button" class="v1-button v1-button--ghost" @click="router.push('/v1/vocabulary')">← 返回个人词库</button>
      </div>
    </header>

    <div v-if="store.trashedWords.length" class="v1-trash-list">
      <article v-for="word in store.trashedWords" :key="word.id" class="v1-trash-row">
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
  </section>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useV1LibraryStore } from '@/v1/stores/library'
import V1StatusState from '@/v1/components/common/V1StatusState.vue'

const router = useRouter()
const store = useV1LibraryStore()
const conflictMessage = ref('')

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

function restore(wordId: string): void {
  const result = store.restoreWord(wordId)
  if (result.result === 'conflict') {
    conflictMessage.value = '恢复冲突：个人词库已存在同名词汇，不会自动覆盖。请先处理已有词汇。'
    ElMessage.warning(conflictMessage.value)
    return
  }
  conflictMessage.value = ''
  ElMessage.success('词汇已恢复（模拟）')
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
  store.permanentDeleteWord(wordId)
  ElMessage.success('词汇已永久删除（模拟）')
}
</script>
