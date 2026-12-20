<template>
  <section v-if="notebook" class="v1-page v1-notebook-detail-page v1-chrome-page">
    <header class="v1-notebook-detail-head">
      <button type="button" class="v1-button v1-button--ghost" @click="router.push('/v1/notebooks')">← 返回单词本</button>
      <div class="v1-notebook-title-row">
        <span class="v1-notebook-title-icon" :style="{ background: notebook.color }">
          <el-icon><component :is="iconOf(notebook.icon)" /></el-icon>
        </span>
        <div>
          <h1>{{ notebook.name }}</h1>
          <p>{{ notebook.description || '暂无描述' }}</p>
        </div>
      </div>
      <div class="v1-page-actions">
        <button type="button" class="v1-button v1-button--secondary" @click="openAddDialog">添加已有词汇</button>
        <button type="button" class="v1-button v1-button--ghost" @click="manageOpen = true">编辑单词本</button>
        <button type="button" class="v1-button v1-button--ghost" @click="startLearning">开始学习</button>
        <button type="button" class="v1-button v1-button--danger-ghost" @click="deleteNotebook">删除单词本</button>
      </div>
    </header>

    <div class="v1-notebook-detail-meta">
      <span>{{ linkedWords.length }} 个有效词汇</span>
      <span>更新于 {{ formatDate(notebook.updatedAt) }}</span>
      <span class="v1-mock-note">模拟数据 · D2 原型</span>
    </div>

    <div class="v1-notebook-table-panel">
      <div v-if="linkedWords.length" ref="bookScroll" class="v1-notebook-table-wrap" @scroll.passive="onBookScroll">
        <table class="v1-table v1-library-table v1-notebook-table" aria-label="单词本词汇">
          <colgroup><col class="v1-col-term"/><col class="v1-col-score"/><col class="v1-col-pos"/><col class="v1-col-def"/></colgroup>
          <thead>
            <tr>
              <th scope="col">词汇</th>
              <th scope="col" class="v1-score-head"><span>熟练度</span></th>
              <th scope="col">词性</th>
              <th scope="col">释义</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="item in visibleLinkedWords"
              :key="item.word.id"
              tabindex="0"
              @click="openWord(item.word.id)"
              @keydown.enter.prevent="openWord(item.word.id)"
            >
              <td class="v1-term-cell"><span class="v1-term" :title="item.word.term">{{ item.word.term }}</span></td>
              <td class="v1-score-cell"><span class="v1-a514-percent">{{ Math.round(item.word.score) }}%</span></td>
              <td class="v1-pos"><span class="v1-a514-single-preview" :title="store.displayPartOfSpeech(item.word)">{{ store.displayPartOfSpeech(item.word) }}</span></td>
              <td class="v1-definition">
                <span v-if="definitionOf(item.word.id)" :title="definitionOf(item.word.id)">{{ definitionOf(item.word.id) }}</span>
                <span v-else class="v1-empty-def">待补充释义</span>
              </td>
            </tr>
          </tbody>
        </table>
        <div class="v1-a514-load-end">
          <span v-if="visibleLinkedWords.length === linkedWords.length" role="status">已显示全部词汇</span>
          <span v-else aria-hidden="true">继续下滑加载</span>
        </div>
      </div>
      <V1StatusState v-else type="empty" title="这个单词本还是空的" description="从个人词库添加已有词汇；同一个词汇可以属于多个单词本。">
        <button type="button" class="v1-button v1-button--primary" @click="openAddDialog">添加已有词汇</button>
      </V1StatusState>
    </div>
    <footer class="v1-a514-book-foot">已显示 {{ visibleLinkedWords.length }} / {{ linkedWords.length }} 个词汇<button v-if="visibleLinkedWords.length < linkedWords.length" type="button" class="v1-button v1-button--secondary v1-load-more" @click="loadBookMore">加载更多</button><button type="button" class="v1-text-button" @click="bookScroll?.scrollTo({ top: 0 })">回到顶部 ↑</button></footer>

    <el-dialog v-model="manageOpen" title="编辑单词本" width="620px" class="v1-dialog">
      <p class="v1-dialog-hint">调整顺序或移除关联；不会删除个人词库中的词汇。</p>
      <div class="v1-notebook-manage-list">
        <div v-for="(item, index) in allLinkedWords" :key="item.word.id" class="v1-notebook-manage-row">
          <strong>{{ item.word.term }}</strong>
          <span>{{ store.displayPartOfSpeech(item.word) }}</span>
          <span class="v1-notebook-manage-def">{{ definitionOf(item.word.id) }}</span>
          <button type="button" class="v1-text-button" :disabled="index === 0" aria-label="上移" @click="store.moveNotebookWord(notebook.id, item.word.id, -1)">↑</button>
          <button type="button" class="v1-text-button" :disabled="index === allLinkedWords.length - 1" aria-label="下移" @click="store.moveNotebookWord(notebook.id, item.word.id, 1)">↓</button>
          <button type="button" class="v1-text-button danger" @click="removeLink(item.word.id)">移除</button>
        </div>
      </div>
    </el-dialog>

    <el-dialog v-model="addDialogOpen" title="添加已有词汇" width="560px" class="v1-dialog">
      <label class="v1-search v1-add-word-search">
        <el-icon><Search /></el-icon>
        <input v-model="addQuery" type="search" placeholder="搜索个人词库" />
      </label>
      <div class="v1-candidate-list">
        <button
          v-for="word in addCandidates"
          :key="word.id"
          type="button"
          class="v1-candidate"
          @click="addWordToNotebook(word.id)"
        >
          <span><strong>{{ word.term }}</strong><em>{{ store.displayPartOfSpeech(word) }}</em></span>
          <span>{{ firstDefinition(word.id) || '待补充释义' }}</span>
          <span class="v1-text-button">添加</span>
        </button>
        <p v-if="!addCandidates.length" class="v1-empty-detail">没有可添加的词汇；可能已在本单词本中。</p>
      </div>
      <template #footer>
        <button type="button" class="v1-button v1-button--ghost" @click="addDialogOpen = false">关闭</button>
      </template>
    </el-dialog>

    <V1WordDetailDrawer v-model="wordDrawerOpen" :word-id="activeWordId" @changed="refresh" />
  </section>

  <section v-else class="v1-page">
    <V1StatusState type="empty" title="单词本不存在" description="它可能已经被删除。">
      <button type="button" class="v1-button v1-button--primary" @click="router.push('/v1/notebooks')">返回列表</button>
    </V1StatusState>
  </section>
</template>

<script setup lang="ts">
import { useConnection } from '@/v1/api/connection'
const server = useConnection()
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  Collection,
  Document,
  FolderOpened,
  Notebook,
  Search,
  Reading,
} from '@element-plus/icons-vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useV1LibraryStore } from '@/v1/stores/library'
import { useV1ChromeStore } from '@/v1/stores/chrome'
import type { V1Word } from '@/v1/types'
import V1ProficiencyMark from '@/v1/components/common/V1ProficiencyMark.vue'
import V1StatusState from '@/v1/components/common/V1StatusState.vue'
import V1WordDetailDrawer from '@/v1/components/vocabulary/V1WordDetailDrawer.vue'

const route = useRoute()
const router = useRouter()
const store = useV1LibraryStore()
const chrome = useV1ChromeStore()
const addDialogOpen = ref(false)
const addQuery = ref('')
const wordDrawerOpen = ref(false)
const activeWordId = ref('')
const manageOpen = ref(false)

const ICONS = [
  { name: 'Collection', component: Collection },
  { name: 'Notebook', component: Notebook },
  { name: 'Reading', component: Reading },
  { name: 'Document', component: Document },
  { name: 'FolderOpened', component: FolderOpened },
]
const iconMap = new Map(ICONS.map((item) => [item.name, item.component]))

const notebook = computed(() => {
  const id = String(route.params.notebookId ?? '')
  const value = store.getNotebook(id)
  return value && !value.deletedAt ? value : undefined
})
function recordVisit(): void {
  if (server && notebook.value) { void server.command('visit', {book: notebook.value.id}); return }
  if (notebook.value) store.visitNotebook(notebook.value.id)
}

const allLinkedWords = computed(() => (notebook.value ? store.notebookWords(notebook.value.id) : []))
const detailQuery = computed(() => chrome.search.trim().toLowerCase())
const linkedWords = computed(() => {
  if (!detailQuery.value) return allLinkedWords.value
  return allLinkedWords.value.filter((item) => `${item.word.term} ${definitionOf(item.word.id)}`.toLowerCase().includes(detailQuery.value))
})
const bookScroll = ref<HTMLElement | null>(null)
const bookLimit = ref(50)
const visibleLinkedWords = computed(() => linkedWords.value.slice(0, bookLimit.value))
function loadBookMore(): void { bookLimit.value = Math.min(bookLimit.value + 50, linkedWords.value.length) }
function onBookScroll(): void {
  const el = bookScroll.value
  if (el && visibleLinkedWords.value.length < linkedWords.value.length && el.scrollTop + el.clientHeight >= el.scrollHeight - 80) loadBookMore()
}
watch([detailQuery, () => route.params.notebookId], () => { bookLimit.value = 50; bookScroll.value?.scrollTo({ top: 0 }) })
onMounted(() => {
  recordVisit()
  chrome.configure({
    title: notebook.value?.name ?? '单词本',
    subtitle: `${allLinkedWords.value.length} 个词汇`,
    searchVisible: true,
    searchPlaceholder: '搜索本单词本词汇或释义',
    primaryLabel: '添加已有词汇',
    primaryVisible: true,
    primaryHandler: openAddDialog,
    backVisible: true,
    backHandler: () => router.push('/v1/notebooks'),
  })
  chrome.setSearch('')
})
watch(allLinkedWords, (items) => chrome.setSubtitle(`${items.length} 个词汇`))
watch(
  () => route.params.notebookId,
  () => recordVisit(),
)


const linkedIds = computed(() => new Set(linkedWords.value.map((item) => item.word.id)))
const addCandidates = computed(() => {
  const q = addQuery.value.trim().toLowerCase()
  return store.activeWords
    .filter((word) => !linkedIds.value.has(word.id))
    .filter((word) => !q || `${word.term} ${store.displayPartOfSpeech(word)}`.toLowerCase().includes(q))
    .slice(0, 30)
})

function iconOf(name: string): (typeof ICONS)[number]['component'] {
  return iconMap.get(name) ?? Collection
}

function firstDefinition(wordId: string): string {
  const word = store.getWord(wordId)
  return word ? store.activeDefinitions(word)[0]?.text ?? '' : ''
}

function definitionOf(wordId: string): string {
  const word = store.getWord(wordId)
  return word ? store.activeDefinitions(word).map((item) => item.text).join('；') : ''
}

function formatDate(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function openAddDialog(): void {
  addQuery.value = ''
  addDialogOpen.value = true
}

async function addWordToNotebook(wordId: string): Promise<void> {
  if (!notebook.value) return
  if (server) {
    if (await server.command('link', {book: notebook.value.id, word: wordId})) {
      addDialogOpen.value = false
      ElMessage.success('已添加关联')
    }
    return
  }
  const result = store.addWordToNotebook(wordId, notebook.value.id)
  if (result.result === 'duplicate') {
    ElMessage.info('该词汇已经在这个单词本中')
    return
  }
  if (result.result === 'invalid-word') {
    ElMessage.error('词汇已失效，未写入关联')
    return
  }
  if (result.result === 'invalid-target') {
    ElMessage.error('单词本已失效，未写入关联')
    return
  }
  ElMessage.success('已添加关联（模拟）')
  addDialogOpen.value = false
}

function openWord(wordId: string): void {
  activeWordId.value = wordId
  wordDrawerOpen.value = true
}

function refresh(): void {
  // store 是响应式共享数据；保留入口供子组件事件触发刷新语义。
}

async function removeLink(wordId: string): Promise<void> {
  if (!notebook.value) return
  try {
    await ElMessageBox.confirm('只移除当前单词本关联，不会删除个人词库词汇。确认移除？', '移除关联', {
      type: 'warning',
      confirmButtonText: '移除',
      cancelButtonText: '取消',
    })
  } catch {
    return
  }
  if (server) {
    if (await server.command('unlink', {book: notebook.value.id, word: wordId})) ElMessage.success('关联已移除')
    return
  }
  store.removeWordFromNotebook(wordId, notebook.value.id)
  ElMessage.success('关联已移除（模拟）')
}

function startLearning(): void {
  if (!notebook.value) return
  void router.push({ path: '/v1/learning', query: { notebookId: notebook.value.id } })
}

async function deleteNotebook(): Promise<void> {
  if (!notebook.value) return
  try {
    await ElMessageBox.confirm('单词本会进入回收站，词汇本身保留在个人词库。确认删除？', '删除单词本', {
      type: 'warning',
      confirmButtonText: '删除',
      cancelButtonText: '取消',
    })
  } catch {
    return
  }
  store.softDeleteNotebook(notebook.value.id)
  void router.push('/v1/notebooks')
}
</script>
