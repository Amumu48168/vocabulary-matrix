<template>
  <div class="page">
    <PageHeader
      title="词库"
      :count="`${store.totalWords} 个词汇`"
      subtitle="你的个人词典。搜索、筛选、点击词汇在右侧编辑，或用一次点击开始卡片学习。"
    >
      <template #actions>
        <el-button @click="router.push('/learning')">
          <el-icon><Reading /></el-icon>开始学习
        </el-button>
        <el-button type="primary" @click="openAddDialog">
          <el-icon><Plus /></el-icon>新增词汇
        </el-button>
      </template>
    </PageHeader>

    <!-- 搜索 / 筛选：一行完成 -->
    <section class="dict-toolbar">
      <el-input
        v-model="keyword"
        size="large"
        class="dict-search"
        placeholder="搜索词汇、释义、词组或标签"
        clearable
      >
        <template #prefix><el-icon><Search /></el-icon></template>
      </el-input>

      <el-popover placement="bottom-end" :width="300" trigger="click" popper-class="filter-popover">
        <template #reference>
          <button type="button" class="filter-btn" :class="{ active: activeFilterCount > 0 }">
            <el-icon><Filter /></el-icon>
            筛选
            <span v-if="activeFilterCount" class="filter-count">{{ activeFilterCount }}</span>
          </button>
        </template>
        <div class="filter-body">
          <div class="filter-field">
            <label>词性</label>
            <el-select v-model="posFilter" size="small" class="w-full">
              <el-option label="全部词性" value="all" />
              <el-option v-for="pos in posOptions" :key="pos" :label="pos" :value="pos" />
            </el-select>
          </div>
          <div class="filter-field">
            <label>单词本</label>
            <el-select v-model="notebookFilter" size="small" class="w-full">
              <el-option label="全部单词本" value="all" />
              <el-option label="未加入单词本" value="none" />
              <el-option v-for="notebook in store.notebooks" :key="notebook.id" :label="notebook.name" :value="notebook.id" />
            </el-select>
          </div>
          <div class="filter-field">
            <label>标签</label>
            <el-select v-model="tagFilter" size="small" class="w-full">
              <el-option label="全部标签" value="all" />
              <el-option v-for="tag in tagOptions" :key="tag" :label="tag" :value="tag" />
            </el-select>
          </div>
          <div class="filter-field">
            <label>来源</label>
            <el-select v-model="sourceFilter" size="small" class="w-full">
              <el-option label="全部来源" value="all" />
              <el-option label="文档提取" value="document" />
              <el-option label="手动新增" value="manual" />
              <el-option label="批量导入" value="import" />
            </el-select>
          </div>
          <div class="filter-field row-between">
            <label class="no-margin">只看收藏</label>
            <el-switch v-model="starredOnly" size="small" />
          </div>
          <div class="filter-footer">
            <button type="button" class="text-link" @click="resetFilters">清除全部筛选</button>
          </div>
        </div>
      </el-popover>

      <el-select v-model="sortBy" class="sort-select" aria-label="排序">
        <el-option label="最近更新" value="updated" />
        <el-option label="字母 A → Z" value="alpha" />
        <el-option label="最近新增" value="created" />
        <el-option label="熟练度优先" value="level" />
      </el-select>
    </section>

    <!-- 掌握度 Chips + 批量入口 -->
    <section class="dict-chips">
      <div class="chips">
        <button
          v-for="option in levelOptions"
          :key="option.value"
          type="button"
          class="chip"
          :class="[{ active: levelFilter === option.value }, option.value !== 'all' ? 'level-' + option.value : '']"
          @click="levelFilter = option.value"
        >
          <i v-if="option.value !== 'all'" class="chip-level-dot"></i>
          {{ option.label }}<span class="n">{{ option.count }}</span>
        </button>
      </div>
      <div class="dict-chips-right">
        <span class="dict-result">{{ filteredWords.length }} 个结果</span>
        <button type="button" class="text-link" @click="toggleBatchMode">
          {{ batchMode ? '退出批量' : '批量管理' }}
        </button>
      </div>
    </section>

    <!-- 批量操作条 -->
    <div v-if="batchMode" class="batch-bar">
      <span>已选择 {{ selectedIds.length }} 个词汇</span>
      <div class="row">
        <button type="button" class="text-link" @click="selectPage">全选当前页</button>
        <button type="button" class="text-link" @click="selectedIds = []">清空</button>
        <el-button size="small" type="primary" :disabled="!selectedIds.length" @click="openBatchNotebook">
          加入单词本
        </el-button>
      </div>
    </div>

    <!-- 词汇列表 -->
    <section class="dict-list">
      <div v-if="pagedWords.length" class="panel dict-panel">
        <div
          v-for="word in pagedWords"
          :key="word.id"
          class="dict-row"
          :class="{ selected: selectedIds.includes(word.id) }"
          @click="handleRowClick(word)"
        >
          <el-checkbox
            v-if="batchMode"
            :model-value="selectedIds.includes(word.id)"
            class="dict-check"
            @click.stop
            @change="(value: boolean) => toggleSelectWord(word.id, Boolean(value))"
          />
          <div class="dict-word">
            <span class="dict-term">{{ word.word }}</span>
            <span class="dict-pos">{{ word.partOfSpeech || '—' }}</span>
            <span class="dict-phonetic">{{ word.phonetic }}</span>
          </div>
          <p class="dict-def">{{ word.definition || '尚未填写释义' }}</p>
          <div class="dict-meta">
            <span v-for="tag in word.tags.slice(0, 2)" :key="tag" class="tag-soft">{{ tag }}</span>
            <span v-if="store.notebooksForWord(word.id).length" class="dict-nb">
              {{ store.notebooksForWord(word.id).length }} 个单词本
            </span>
          </div>
          <ProficiencyTag :score="scoreOf(word)" class="dict-mastery" />
          <div class="dict-actions" @click.stop>
            <button type="button" class="icon-btn sm" title="用卡片学习" @click="learnWord(word.id)">
              <el-icon><Reading /></el-icon>
            </button>
            <button type="button" class="icon-btn sm" title="在右侧编辑" @click="openDrawer(word.id)">
              <el-icon><EditPen /></el-icon>
            </button>
          </div>
          <el-icon class="chev"><ArrowRight /></el-icon>
        </div>
      </div>

      <EmptyState
        v-else
        :icon="Collection"
        title="没有找到匹配的词汇"
        description="换一个关键词，或清除筛选条件。你也可以手动新增一个词汇。"
      >
        <el-button @click="resetFilters">清除筛选</el-button>
        <el-button type="primary" @click="openAddDialog">新增词汇</el-button>
      </EmptyState>

      <div v-if="filteredWords.length > pageSize" class="dict-pagination">
        <span class="tiny subtle">
          {{ (page - 1) * pageSize + 1 }}–{{ Math.min(page * pageSize, filteredWords.length) }} / 共 {{ filteredWords.length }} 个
        </span>
        <el-pagination
          v-model:current-page="page"
          :page-size="pageSize"
          :total="filteredWords.length"
          layout="prev, pager, next"
          size="small"
        />
      </div>
    </section>

    <p class="demo-note"><span class="demo-dot"></span>演示数据 · 编辑内容仅保存在本浏览器</p>

    <!-- 新增词汇 -->
    <el-dialog v-model="addDialogVisible" title="新增词汇" width="540px" :close-on-click-modal="false">
      <p class="dialog-hint">新增词汇进入词库，不会自动加入任何单词本。</p>
      <div class="add-grid">
        <div class="field">
          <label>词汇</label>
          <el-input v-model="form.word" placeholder="例如 resilient" @blur="form.word = form.word.trim()" />
        </div>
        <div class="field">
          <label>音标</label>
          <el-input v-model="form.phonetic" placeholder="可选" />
        </div>
        <div class="field">
          <label>词性</label>
          <el-select v-model="form.partOfSpeech" allow-create filterable placeholder="选择或输入" class="w-full">
            <el-option label="名词 n." value="n." />
            <el-option label="动词 v." value="v." />
            <el-option label="形容词 adj." value="adj." />
            <el-option label="副词 adv." value="adv." />
            <el-option label="短语 phrase" value="phrase" />
          </el-select>
        </div>
        <div class="field">
          <label>标签</label>
          <el-select v-model="form.tags" multiple filterable allow-create placeholder="可选" class="w-full">
            <el-option v-for="tag in tagOptions" :key="tag" :label="tag" :value="tag" />
          </el-select>
        </div>
      </div>
      <div class="field mt-16">
        <label>中文释义</label>
        <el-input v-model="form.definition" type="textarea" :rows="2" placeholder="填写你自己的理解" />
      </div>
      <div class="field mt-12">
        <label>英文释义</label>
        <el-input v-model="form.definitionEn" type="textarea" :rows="2" placeholder="可选" />
      </div>
      <template #footer>
        <el-button @click="addDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="submitNewWord">保存到词库</el-button>
      </template>
    </el-dialog>

    <!-- 批量加入单词本 -->
    <el-dialog v-model="batchNotebookVisible" title="加入单词本" width="420px">
      <p class="dialog-hint">词汇仍保留在词库中，只是增加一个归属关系；同一词汇可加入多个单词本。</p>
      <el-select v-model="targetNotebookId" placeholder="选择单词本" class="w-full">
        <el-option
          v-for="notebook in store.notebooks"
          :key="notebook.id"
          :label="`${notebook.name}（${notebook.wordIds.length} 词）`"
          :value="notebook.id"
        />
      </el-select>
      <template #footer>
        <el-button @click="batchNotebookVisible = false">取消</el-button>
        <el-button type="primary" :disabled="!targetNotebookId" @click="confirmBatchNotebook">确认加入</el-button>
      </template>
    </el-dialog>

    <!-- 右侧词汇编辑抽屉 -->
    <VocabularyDrawer
      :word-id="activeWordId"
      :open="drawerOpen"
      @update:open="handleDrawerOpen"
      @deleted="handleWordDeleted"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import {
  ArrowRight,
  Collection,
  EditPen,
  Filter,
  Plus,
  Reading,
  Search,
} from '@element-plus/icons-vue'
import { useAppStore } from '@/stores/app'
import { PROFICIENCY_META, progressOf, scoreToLevel } from '@/utils/progress'
import PageHeader from '@/components/common/PageHeader.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import ProficiencyTag from '@/components/common/ProficiencyTag.vue'
import VocabularyDrawer from '@/components/vocabulary/VocabularyDrawer.vue'

const store = useAppStore()
const route = useRoute()
const router = useRouter()

const keyword = ref('')
const levelFilter = ref<'all' | number>('all')
const posFilter = ref('all')
const notebookFilter = ref('all')
const tagFilter = ref('all')
const sourceFilter = ref('all')
const starredOnly = ref(false)
const sortBy = ref<'updated' | 'alpha' | 'created' | 'level'>('updated')
const page = ref(1)
const pageSize = 12

const drawerOpen = ref(false)
const activeWordId = ref('')
const batchMode = ref(false)
const selectedIds = ref<string[]>([])

const addDialogVisible = ref(false)
const batchNotebookVisible = ref(false)
const targetNotebookId = ref('')

const form = reactive({
  word: '',
  phonetic: '',
  partOfSpeech: '',
  definition: '',
  definitionEn: '',
  tags: [] as string[],
})

const posOptions = computed(() => [...new Set(store.words.map((word) => word.partOfSpeech).filter(Boolean))].sort())
const tagOptions = computed(() => {
  const counts = new Map<string, number>()
  store.words.forEach((word) => word.tags.forEach((tag) => counts.set(tag, (counts.get(tag) ?? 0) + 1)))
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([tag]) => tag)
})

const levelOptions = computed(() => [
  { value: 'all' as const, label: '全部', count: store.totalWords },
  ...PROFICIENCY_META.map((meta) => ({
    value: meta.level,
    label: `${meta.short} · ${meta.label}`,
    count: store.words.filter((word) => scoreToLevel(progressOf(word).score) === meta.level).length,
  })),
])

function scoreOf(word: (typeof store.words)[number]): number {
  return progressOf(word).score
}

const filteredWords = computed(() => {
  const q = keyword.value.trim().toLowerCase()
  const list = store.words.filter((word) => {
    if (q) {
      const haystack = [
        word.word,
        word.definition,
        word.definitionEn,
        word.note,
        ...word.tags,
        ...word.phrases.map((phrase) => `${phrase.phrase} ${phrase.meaning}`),
      ]
        .join(' ')
        .toLowerCase()
      if (!haystack.includes(q)) return false
    }
    if (levelFilter.value !== 'all' && scoreToLevel(scoreOf(word)) !== levelFilter.value) return false
    if (posFilter.value !== 'all' && word.partOfSpeech !== posFilter.value) return false
    if (tagFilter.value !== 'all' && !word.tags.includes(tagFilter.value)) return false
    if (sourceFilter.value !== 'all' && word.source !== sourceFilter.value) return false
    if (starredOnly.value && !word.starred) return false
    if (notebookFilter.value === 'none') {
      if (store.notebooksForWord(word.id).length > 0) return false
    } else if (notebookFilter.value !== 'all') {
      if (!store.notebooksForWord(word.id).some((notebook) => notebook.id === notebookFilter.value)) return false
    }
    return true
  })

  return list.sort((a, b) => {
    if (sortBy.value === 'alpha') return a.word.localeCompare(b.word)
    if (sortBy.value === 'created') return a.createdAt < b.createdAt ? 1 : -1
    if (sortBy.value === 'level') {
      return scoreOf(b) - scoreOf(a) || a.word.localeCompare(b.word)
    }
    return a.updatedAt < b.updatedAt ? 1 : -1
  })
})

const pagedWords = computed(() => {
  const start = (page.value - 1) * pageSize
  return filteredWords.value.slice(start, start + pageSize)
})

const activeFilterCount = computed(() => {
  let count = 0
  if (posFilter.value !== 'all') count += 1
  if (notebookFilter.value !== 'all') count += 1
  if (tagFilter.value !== 'all') count += 1
  if (sourceFilter.value !== 'all') count += 1
  if (starredOnly.value) count += 1
  return count
})

watch([keyword, levelFilter, posFilter, notebookFilter, tagFilter, sourceFilter, starredOnly, sortBy], () => {
  page.value = 1
})

watch(
  () => route.query.word,
  (value) => {
    if (typeof value === 'string' && store.getWord(value)) {
      activeWordId.value = value
      drawerOpen.value = true
    } else {
      drawerOpen.value = false
    }
  },
  { immediate: true },
)

function clearWordQuery() {
  if (typeof route.query.word !== 'string') return
  const query = { ...route.query }
  delete query.word
  router.replace({ path: '/vocabulary', query })
}

function handleDrawerOpen(open: boolean) {
  drawerOpen.value = open
  if (!open) {
    clearWordQuery()
    activeWordId.value = ''
  }
}

function openDrawer(wordId: string) {
  router.push({ path: '/vocabulary', query: { ...route.query, word: wordId } })
}

function handleRowClick(word: { id: string }) {
  if (batchMode.value) {
    toggleSelectWord(word.id, !selectedIds.value.includes(word.id))
    return
  }
  openDrawer(word.id)
}

function learnWord(wordId: string) {
  router.push({ path: '/learning', query: { word: wordId } })
}

function toggleBatchMode() {
  batchMode.value = !batchMode.value
  if (!batchMode.value) selectedIds.value = []
}

function toggleSelectWord(wordId: string, selected: boolean) {
  if (selected) {
    if (!selectedIds.value.includes(wordId)) selectedIds.value.push(wordId)
  } else {
    selectedIds.value = selectedIds.value.filter((id) => id !== wordId)
  }
}

function selectPage() {
  selectedIds.value = [...new Set([...selectedIds.value, ...pagedWords.value.map((word) => word.id)])]
}

function resetFilters() {
  keyword.value = ''
  levelFilter.value = 'all'
  posFilter.value = 'all'
  notebookFilter.value = 'all'
  tagFilter.value = 'all'
  sourceFilter.value = 'all'
  starredOnly.value = false
  sortBy.value = 'updated'
}

function openBatchNotebook() {
  if (!selectedIds.value.length) return
  targetNotebookId.value = store.notebooks[0]?.id ?? ''
  batchNotebookVisible.value = true
}

function confirmBatchNotebook() {
  const notebook = store.getNotebook(targetNotebookId.value)
  if (!notebook) return
  const count = store.addWordsToNotebook(notebook.id, selectedIds.value)
  batchNotebookVisible.value = false
  selectedIds.value = []
  if (count > 0) ElMessage.success(`已将 ${count} 个词汇加入「${notebook.name}」`)
  else ElMessage.info('所选词汇已在该单词本中')
}

function openAddDialog() {
  form.word = ''
  form.phonetic = ''
  form.partOfSpeech = ''
  form.definition = ''
  form.definitionEn = ''
  form.tags = []
  addDialogVisible.value = true
  nextTick(() => {
    window.setTimeout(() => {
      const input = document.querySelector('.el-dialog input') as HTMLInputElement | null
      input?.focus()
    }, 120)
  })
}

function submitNewWord() {
  const name = form.word.trim()
  if (!name) {
    ElMessage.warning('请先填写词汇')
    return
  }
  if (store.wordExists(name)) {
    ElMessage.warning(`「${name}」已存在于词库`)
    return
  }
  if (!form.definition.trim()) {
    ElMessage.warning('请填写中文释义')
    return
  }
  const word = store.addWord({
    word: name,
    phonetic: form.phonetic,
    partOfSpeech: form.partOfSpeech,
    definition: form.definition,
    definitionEn: form.definitionEn,
    tags: form.tags,
    source: 'manual',
  })
  if (!word) {
    ElMessage.error('新增失败，请重试')
    return
  }
  addDialogVisible.value = false
  page.value = 1
  keyword.value = word.word
  ElMessage.success(`已添加「${word.word}」到词库`)
}

function handleWordDeleted() {
  drawerOpen.value = false
  clearWordQuery()
  activeWordId.value = ''
  selectedIds.value = selectedIds.value.filter((id) => id !== '')
  page.value = 1
}
</script>

<style scoped>
.dict-toolbar {
  display: flex;
  align-items: center;
  gap: 10px;
}
.dict-search {
  flex: 1;
}
.dict-search :deep(.el-input__wrapper) {
  background: var(--vm-surface);
  border: 1px solid var(--vm-line);
  height: 46px;
  border-radius: 13px;
  padding: 0 16px;
}
.dict-search :deep(.el-input__wrapper:hover) {
  border-color: var(--vm-line-strong);
  background: var(--vm-surface);
}
.dict-search :deep(.el-input__wrapper.is-focus) {
  box-shadow: 0 0 0 1.5px var(--vm-ink) inset !important;
  border-color: transparent;
}
.filter-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 46px;
  padding: 0 16px;
  border: 1px solid var(--vm-line);
  border-radius: 13px;
  background: var(--vm-surface);
  color: var(--vm-ink-2);
  font-size: 12.5px;
  cursor: pointer;
  white-space: nowrap;
  transition: border-color 0.15s ease, color 0.15s ease;
}
.filter-btn:hover {
  border-color: var(--vm-line-strong);
  color: var(--vm-ink);
}
.filter-btn.active {
  color: var(--vm-ink);
  border-color: var(--vm-ink-3);
}
.filter-count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 17px;
  height: 17px;
  padding: 0 4px;
  border-radius: 999px;
  background: var(--vm-ink);
  color: #fff;
  font-size: 9.5px;
  font-weight: 600;
}
.sort-select {
  width: 132px;
}
.sort-select :deep(.el-select__wrapper) {
  height: 46px;
  background: var(--vm-surface);
  border: 1px solid var(--vm-line);
  border-radius: 13px;
  box-shadow: none;
}
.filter-body {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.filter-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.filter-field label {
  font-size: 11px;
  color: var(--vm-ink-3);
}
.filter-field.row-between {
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
}
.filter-field .no-margin {
  margin: 0;
  font-size: 12px;
  color: var(--vm-ink-2);
}
.filter-footer {
  padding-top: 12px;
  border-top: 1px solid var(--vm-line);
}
.filter-footer .text-link {
  font-size: 11.5px;
  color: var(--vm-ink-3);
}

.dict-chips {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}
.dict-chips-right {
  display: flex;
  align-items: center;
  gap: 16px;
}
.dict-result {
  font-size: 11.5px;
  color: var(--vm-ink-4);
  font-variant-numeric: tabular-nums;
}
.dict-chips-right .text-link {
  font-size: 11.5px;
  color: var(--vm-ink-3);
}
.dict-chips-right .text-link:hover {
  color: var(--vm-ink);
}

.batch-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-top: -18px;
  padding: 12px 18px;
  border-radius: 13px;
  background: var(--vm-surface);
  border: 1px solid var(--vm-line);
  font-size: 12.5px;
  color: var(--vm-ink-2);
}
.batch-bar .row {
  gap: 14px;
}
.batch-bar .text-link {
  font-size: 11.5px;
  color: var(--vm-ink-3);
}
.batch-bar .el-button + .el-button {
  margin-left: 0;
}

.dict-panel {
  padding: 4px 22px;
}
.dict-row {
  display: flex;
  align-items: center;
  gap: 18px;
  padding: 15px 4px;
  border-bottom: 1px solid var(--vm-line);
  cursor: pointer;
  transition: background 0.14s ease;
}
.dict-row:last-child {
  border-bottom: none;
}
.dict-row:hover {
  background: var(--vm-surface);
}
.dict-row.selected {
  background: var(--vm-surface-2);
}
.dict-check {
  flex-shrink: 0;
}
.dict-word {
  width: 232px;
  flex-shrink: 0;
  display: flex;
  align-items: baseline;
  gap: 7px;
  min-width: 0;
}
.dict-term {
  font-size: 15px;
  font-weight: 600;
  letter-spacing: -0.015em;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dict-pos {
  font-size: 10px;
  color: var(--vm-ink-4);
  flex-shrink: 0;
}
.dict-phonetic {
  font-family: var(--vm-mono);
  font-size: 9.5px;
  color: var(--vm-ink-4);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  flex: 1;
}
.dict-def {
  flex: 1;
  min-width: 0;
  font-size: 13px;
  color: var(--vm-ink-2);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dict-meta {
  width: 168px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 5px;
  overflow: hidden;
}
.dict-nb {
  font-size: 10px;
  color: var(--vm-ink-4);
  white-space: nowrap;
}
.chip-level-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--vm-ink-4);
  margin-right: 1px;
}
.chip.level-0 .chip-level-dot { background: var(--vw-prof-l0-line); }
.chip.level-1 .chip-level-dot { background: var(--vw-prof-l1-line); }
.chip.level-2 .chip-level-dot { background: var(--vw-prof-l2-line); }
.chip.level-3 .chip-level-dot { background: var(--vw-prof-l3-line); }
.chip.level-4 .chip-level-dot { background: var(--vw-prof-l4-line); }
.chip.level-5 .chip-level-dot { background: var(--vw-prof-l5-line); }
.dict-mastery {
  width: 62px;
  flex-shrink: 0;
}
.dict-actions {
  display: flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
  opacity: 0.55;
  transition: opacity 0.14s ease;
}
.dict-row:hover .dict-actions {
  opacity: 1;
}
.dict-row .chev {
  font-size: 11px;
  color: var(--vm-ink-4);
}
.dict-pagination {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding-top: 14px;
}

.dialog-hint {
  margin-bottom: 16px;
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--vm-surface-2);
  font-size: 11.5px;
  line-height: 1.65;
  color: var(--vm-ink-3);
}
.add-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}
.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.field label {
  font-size: 11px;
  color: var(--vm-ink-2);
}

@media (max-width: 900px) {
  .dict-meta {
    display: none;
  }
  .dict-word {
    width: 150px;
  }
  .dict-toolbar {
    flex-wrap: wrap;
  }
  .dict-search {
    flex-basis: 100%;
  }
  .add-grid {
    grid-template-columns: 1fr;
  }
}

/* ===== V0.3 暖色精修 ===== */
.dict-toolbar {
  gap: 12px;
}
.dict-search :deep(.el-input__wrapper) {
  height: 50px;
  padding: 0 18px;
  border: 1px solid var(--vm-line);
  border-radius: 14px;
  background: var(--vm-surface);
  box-shadow: var(--vm-shadow-soft);
}
.dict-search :deep(.el-input__wrapper:hover) {
  border-color: var(--vm-line-strong);
  background: var(--vm-surface);
}
.dict-search :deep(.el-input__wrapper.is-focus) {
  border-color: transparent;
  box-shadow: 0 0 0 1.5px var(--vm-primary) inset, 0 0 0 4px var(--vm-primary-soft) !important;
}
.dict-search :deep(.el-input__inner) {
  font-size: 15px;
}
.filter-btn {
  height: 50px;
  padding: 0 17px;
  border: 1px solid var(--vm-line);
  border-radius: 14px;
  background: var(--vm-surface);
  font-size: 13.5px;
  box-shadow: var(--vm-shadow-soft);
}
.filter-btn.active {
  color: var(--vm-primary);
  border-color: transparent;
  background: var(--vm-primary-soft);
}
.filter-btn.active .filter-count {
  background: var(--vm-primary);
}
.sort-select {
  width: 142px;
}
.sort-select :deep(.el-select__wrapper) {
  height: 50px;
  border: 1px solid var(--vm-line);
  border-radius: 14px;
  background: var(--vm-surface);
  font-size: 13.5px;
  box-shadow: var(--vm-shadow-soft);
}
.filter-body {
  gap: 16px;
}
.filter-field label {
  font-size: 12px;
}
.filter-field .no-margin {
  font-size: 13px;
}
.filter-footer .text-link {
  font-size: 12.5px;
}
.dict-result {
  font-size: 12.5px;
  color: var(--vm-ink-3);
}
.dict-chips-right .text-link {
  font-size: 12.5px;
  color: var(--vm-ink-2);
}
.batch-bar {
  padding: 13px 18px;
  border-radius: 14px;
  font-size: 13.5px;
  box-shadow: var(--vm-shadow-soft);
}
.batch-bar .text-link {
  font-size: 12.5px;
}
.dict-panel {
  padding: 6px 22px;
}
.dict-row {
  gap: 18px;
  padding: 18px 4px;
}
.dict-row:hover,
.dict-row.selected {
  background: var(--vm-surface-2);
}
.dict-term {
  font-family: var(--vm-display);
  font-size: 18px;
  font-weight: 500;
  letter-spacing: -0.01em;
}
.dict-pos {
  font-size: 12px;
  color: var(--vm-ink-3);
}
.dict-phonetic {
  font-size: 11.5px;
  color: var(--vm-ink-3);
}
.dict-def {
  font-size: 14.5px;
  color: var(--vm-ink-2);
}
.dict-meta {
  width: 176px;
}
.dict-panel .tag-soft {
  height: 25px;
  padding: 0 9px;
  font-size: 12px;
}
.dict-nb {
  font-size: 11.5px;
  color: var(--vm-ink-4);
}
.dict-mastery {
  width: 72px;
}
.dict-actions {
  opacity: 1;
  gap: 2px;
}
.dict-actions .icon-btn {
  color: var(--vm-ink-3);
}
.dict-actions .icon-btn:hover {
  color: var(--vm-primary);
  background: var(--vm-primary-soft);
}
.dict-row .chev {
  color: var(--vm-ink-4);
}
.dict-pagination {
  padding-top: 18px;
}
.dialog-hint {
  padding: 12px 14px;
  border-radius: 12px;
  background: var(--vm-accent-soft);
  color: var(--vm-warning);
  font-size: 13px;
  line-height: 1.7;
}
.add-grid {
  gap: 14px;
}
.field label {
  font-size: 12.5px;
}
@media (max-width: 900px) {
  .dict-word {
    width: 170px;
  }
}
@media (max-width: 640px) {
  .dict-toolbar {
    flex-wrap: wrap;
    gap: 10px;
  }
  .dict-search {
    flex-basis: 100%;
  }
  .filter-btn,
  .sort-select {
    flex: 1;
    min-width: 0;
  }
  .sort-select {
    width: auto;
  }
  .dict-result,
  .dict-chips-right .text-link {
    font-size: 12px;
  }
  .dict-row {
    flex-wrap: wrap;
    gap: 5px 12px;
    padding: 16px 2px;
  }
  .dict-word {
    flex-basis: 100%;
    width: auto;
  }
  .dict-term {
    font-size: 17px;
  }
  .dict-def {
    order: 3;
    flex-basis: 100%;
    white-space: normal;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    font-size: 13.5px;
  }
  .dict-meta {
    display: none;
  }
  .dict-mastery {
    display: inline-flex;
    margin-left: auto;
    width: auto;
  }
  .dict-actions {
    margin-left: 4px;
  }
  .dict-row .chev {
    display: none;
  }
  .dict-panel {
    padding: 4px 14px;
  }
  .batch-bar {
    margin-top: -20px;
    flex-wrap: wrap;
    gap: 10px;
  }
  .batch-bar .row {
    flex-wrap: wrap;
    gap: 10px;
  }
}


/* ===== V0.3.1 移动端行信息顺序 ===== */
@media (max-width: 640px) {
  .dict-row {
    padding: 15px 2px;
    gap: 6px 12px;
  }
  .dict-word {
    order: 1;
  }
  .dict-def {
    order: 2;
  }
  .dict-mastery {
    order: 3;
    margin-left: 0;
  }
  .dict-actions {
    order: 4;
    margin-left: auto;
  }
  .dict-panel {
    border-radius: 14px;
  }
}



/* ===== V0.4 neutral light / dark ===== */
.dict-panel { box-shadow: var(--vm-shadow-soft); }
.dict-row:hover { background: var(--vm-surface-2); }
.dict-term { font-size: 17.5px; font-weight: 600; letter-spacing: -0.02em; }
.filter-btn.active {
  background: var(--vm-primary-soft);
  color: var(--vm-primary);
  border-color: var(--vm-primary);
}
.filter-count { background: var(--vm-primary); color: var(--vm-on-primary); }
.batch-bar { background: var(--vm-surface); border-color: var(--vm-line); }
.dict-actions .icon-btn { color: var(--vm-ink-3); }
.dict-actions .icon-btn:hover { color: var(--vm-primary); background: var(--vm-primary-soft); }



/* ===== V0.5 Apple ===== */
.dict-panel { border-radius: 24px; }
.dict-row { padding-top: 16px; padding-bottom: 16px; }
.dict-row:hover { background: var(--vm-control-bg); }
.dict-term { font-size: 17.5px; font-weight: 600; letter-spacing: -0.02em; }
.filter-btn {
  border: 1px solid transparent;
  border-radius: 10px;
  background: var(--vm-fill-button);
}
.filter-btn.active {
  background: var(--vm-control-active-bg);
  border-color: transparent;
  color: var(--vm-ink);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
}
.batch-bar { border-radius: 16px; }

</style>
