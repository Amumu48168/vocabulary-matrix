<template>
  <div class="page mx-page" :class="{ 'theme-dark': isDark }">
    <PageHeader title="词汇矩阵" :count="`${store.totalWords} 个词`">
      <template #actions>
        <el-button @click="startLearning">学习</el-button>
        <el-button type="primary" @click="openAddDialog">
          <el-icon><Plus /></el-icon>记一个词
        </el-button>
      </template>
    </PageHeader>

    <div class="mx-toolbar">
      <el-input
        v-model="keyword"
        class="mx-search"
        size="large"
        clearable
        placeholder="搜索单词、释义、标签"
      >
        <template #prefix><el-icon><Search /></el-icon></template>
      </el-input>

      <el-select v-model="sortKey" class="mx-sort" size="large" aria-label="排序">
        <el-option label="添加日期 · 最新在前" value="added-desc" />
        <el-option label="添加日期 · 最早在前" value="added-asc" />
        <el-option label="熟练度 · 高 → 低" value="score-desc" />
        <el-option label="熟练度 · 低 → 高" value="score-asc" />
        <el-option label="字母 A–Z" value="alpha" />
        <el-option label="最近复习 · 新 → 旧" value="review-desc" />
        <el-option label="熟练度 · 分组显示" value="level-group" />
      </el-select>

      <el-select v-model="notebookFilter" class="mx-filter" size="large" aria-label="单词本">
        <el-option label="全部单词本" value="all" />
        <el-option v-for="notebook in store.notebooks" :key="notebook.id" :label="notebook.name" :value="notebook.id" />
      </el-select>

      <router-link v-if="store.notebooks.length" to="/notebooks" class="mx-manage" title="管理单词本" aria-label="管理单词本">
        管理
      </router-link>

      <div class="mx-view-toggle" role="group" aria-label="视图">
        <button type="button" :class="{ active: viewMode === 'matrix' }" @click="viewMode = 'matrix'">矩阵</button>
        <button type="button" :class="{ active: viewMode === 'list' }" @click="viewMode = 'list'">列表</button>
      </div>
    </div>

    <section class="mx-board">
      <header class="mx-board-head">
        <div class="mx-board-title">
          你的词
          <span>{{ sortCaption }}</span>
        </div>
        <div class="mx-board-hint">颜色越深越熟练 · 点击色块筛选</div>
      </header>

      <div v-if="store.totalWords" class="mx-level-filter" role="group" aria-label="按熟练度筛选">
        <button
          type="button"
          class="mx-level-all"
          :class="{ active: levelFilter === null }"
          @click="levelFilter = null"
        >
          全部 <span>{{ scopedWords.length }}</span>
        </button>
        <button
          v-for="item in levelCounts"
          :key="item.level"
          type="button"
          class="mx-level-chip"
          :class="[`level-${item.level}`, { active: levelFilter === item.level }]"
          :disabled="item.count === 0 && levelFilter !== item.level"
          @click="toggleLevelFilter(item.level)"
        >
          <i :style="{ background: `var(--vw-prof-l${item.level}-bg)` }"></i>
          {{ item.short }} {{ item.label }}
          <span>{{ item.count }}</span>
        </button>
      </div>

      <template v-if="filteredWords.length">
        <template v-if="viewMode === 'matrix'">
          <div v-if="isGrouped" class="mx-groups">
            <section v-for="group in groupedWords" :key="group.level" class="mx-level-group">
              <header class="mx-level-group-head">
                <i :style="{ background: `var(--vw-prof-l${group.level}-bg)` }"></i>
                <strong>{{ group.short }} {{ group.label }}</strong>
                <span>{{ group.words.length }} 个</span>
                <em>{{ group.min }}–{{ group.max }}</em>
              </header>
              <div class="mx-grid">
                <button
                  v-for="word in group.words"
                  :key="word.id"
                  type="button"
                  class="mx-tile"
                  :class="`level-${levelOf(word)}`"
                  :title="`${word.word} · ${levelMetaOf(word).short} ${levelMetaOf(word).label} · ${scoreOf(word)}`"
                  :aria-label="`${word.word}，${levelMetaOf(word).short} ${levelMetaOf(word).label}，熟练度 ${scoreOf(word)}`"
                  :style="tileStyle(word)"
                  @click="openWord(word.id)"
                >
                  <span class="mx-tile-word">{{ word.word }}</span>
                </button>
              </div>
            </section>
          </div>

          <div v-else class="mx-grid">
            <button
              v-for="word in sortedWords"
              :key="word.id"
              type="button"
              class="mx-tile"
              :class="`level-${levelOf(word)}`"
              :title="`${word.word} · ${levelMetaOf(word).short} ${levelMetaOf(word).label} · ${scoreOf(word)}`"
              :aria-label="`${word.word}，${levelMetaOf(word).short} ${levelMetaOf(word).label}，熟练度 ${scoreOf(word)}`"
              :style="tileStyle(word)"
              @click="openWord(word.id)"
            >
              <span class="mx-tile-word">{{ word.word }}</span>
            </button>
          </div>
        </template>

        <div v-else class="mx-list" role="list">
          <button
            v-for="word in sortedWords"
            :key="word.id"
            type="button"
            class="mx-list-row"
            role="listitem"
            @click="openWord(word.id)"
          >
            <span class="mx-list-word">{{ word.word }}</span>
            <span class="mx-list-def">{{ word.definition || '暂无释义' }}</span>
            <span class="mx-list-meta">
              <span class="mx-level-dot" :class="`level-${levelOf(word)}`"></span>
              {{ levelMetaOf(word).short }} {{ levelMetaOf(word).label }}
            </span>
            <span class="mx-list-date">{{ formatDate(word.createdAt) }}</span>
          </button>
        </div>

        <footer class="mx-board-foot">
          <span>共 {{ filteredWords.length }} 个词</span>
          <span>词块只显示单词；释义与学习信息在详情里</span>
        </footer>
      </template>

      <div v-else class="mx-empty">
        <p v-if="store.totalWords === 0" class="mx-empty-title">还没有词汇</p>
        <p v-else class="mx-empty-title">没有匹配的词汇</p>
        <p v-if="store.totalWords === 0" class="mx-empty-sub">先记一个词，你的词汇矩阵会从第一块开始生长。</p>
        <p v-else class="mx-empty-sub">换一个搜索词，或清除筛选再看看。</p>
        <div class="mx-empty-actions">
          <el-button v-if="store.totalWords === 0" type="primary" @click="openAddDialog">记一个词</el-button>
          <el-button v-if="store.totalWords === 0" @click="router.push('/documents')">从资料提取</el-button>
          <el-button v-else @click="resetFilters">清除筛选</el-button>
        </div>
      </div>
    </section>

    <VocabularyDrawer
      :word-id="selectedWordId"
      :open="drawerOpen"
      @update:open="drawerOpen = $event"
      @deleted="handleWordDeleted"
    />

    <el-dialog v-model="addOpen" title="记一个词" width="480px" class="mx-add-dialog" append-to-body>
      <div class="mx-form">
        <label class="mx-field">
          <span>单词 <em>*</em></span>
          <el-input v-model="addForm.word" size="large" placeholder="例如 sustainable" autofocus @keyup.enter="saveWord" />
        </label>
        <div class="mx-form-row">
          <label class="mx-field">
            <span>音标</span>
            <el-input v-model="addForm.phonetic" placeholder="/səˈsteɪnəbl/" />
          </label>
          <label class="mx-field">
            <span>词性</span>
            <el-input v-model="addForm.partOfSpeech" placeholder="adj." />
          </label>
        </div>
        <label class="mx-field">
          <span>中文释义</span>
          <el-input v-model="addForm.definition" type="textarea" :rows="2" placeholder="可稍后在详情里补充" />
        </label>
        <label class="mx-field">
          <span>标签</span>
          <el-input v-model="addForm.tags" placeholder="用逗号分隔，例如 雅思, 写作" />
        </label>
      </div>
      <template #footer>
        <el-button @click="addOpen = false">取消</el-button>
        <el-button type="primary" @click="saveWord">加入矩阵</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Plus, Search } from '@element-plus/icons-vue'
import PageHeader from '@/components/common/PageHeader.vue'
import VocabularyDrawer from '@/components/vocabulary/VocabularyDrawer.vue'
import { useTheme } from '@/composables/useTheme'
import { useAppStore } from '@/stores/app'
import {
  levelMeta,
  levelProgress,
  PROFICIENCY_META,
  progressOf,
  scoreToLevel,
  type ProficiencyMeta,
} from '@/utils/progress'

const store = useAppStore()
const router = useRouter()
const route = useRoute()
const { isDark } = useTheme()

const keyword = ref('')
const sortKey = ref('added-desc')
const notebookFilter = ref('all')
const viewMode = ref<'matrix' | 'list'>('matrix')
const levelFilter = ref<number | null>(null)

watch(sortKey, (value) => {
  if (value === 'level-group') viewMode.value = 'matrix'
})
watch(viewMode, (mode) => {
  if (mode === 'list' && sortKey.value === 'level-group') sortKey.value = 'score-desc'
})

const selectedWordId = ref('')
const drawerOpen = ref(false)

const addOpen = ref(false)
const addForm = reactive({
  word: '',
  phonetic: '',
  partOfSpeech: '',
  definition: '',
  tags: '',
})

const SORT_CAPTIONS: Record<string, string> = {
  'added-desc': '按添加日期排列',
  'added-asc': '按添加日期排列',
  'score-desc': '按熟练度排列',
  'score-asc': '按熟练度排列',
  alpha: '按字母排列',
  'review-desc': '按最近复习排列',
  'level-group': '按熟练度分组',
}
const sortCaption = computed(() => SORT_CAPTIONS[sortKey.value] ?? '按添加日期排列')
const isGrouped = computed(() => sortKey.value === 'level-group')

const scopedWords = computed(() => {
  let list = store.words
  if (notebookFilter.value !== 'all') {
    list = store.wordsOfNotebook(notebookFilter.value)
  }
  const q = keyword.value.trim().toLowerCase()
  if (!q) return list
  return list.filter((word) => {
    return [word.word, word.definition, word.phonetic, ...(word.tags ?? []), word.definitionEn ?? '']
      .some((value) => String(value).toLowerCase().includes(q))
  })
})

const levelCounts = computed(() =>
  PROFICIENCY_META.map((meta) => ({
    ...meta,
    count: scopedWords.value.filter((word) => scoreToLevel(scoreOf(word)) === meta.level).length,
  })),
)

const filteredWords = computed(() => {
  if (levelFilter.value === null) return scopedWords.value
  return scopedWords.value.filter((word) => scoreToLevel(scoreOf(word)) === levelFilter.value)
})

const groupedWords = computed(() =>
  PROFICIENCY_META
    .filter((meta) => levelFilter.value === null || meta.level === levelFilter.value)
    .map((meta) => ({
      ...meta,
      words: scopedWords.value
        .filter((word) => scoreToLevel(scoreOf(word)) === meta.level)
        .sort((a, b) => scoreOf(b) - scoreOf(a)),
    }))
    .filter((group) => group.words.length > 0),
)

function scoreOf(word: (typeof store.words)[number]): number {
  return progressOf(word).score
}

function levelOf(word: (typeof store.words)[number]): number {
  return scoreToLevel(scoreOf(word))
}

function levelMetaOf(word: (typeof store.words)[number]): ProficiencyMeta {
  return levelMeta(scoreOf(word))
}

function tileStyle(word: (typeof store.words)[number]): Record<string, string> {
  const mix = 8 + Math.round(levelProgress(scoreOf(word)) * 24)
  return { '--mix': `${mix}%` }
}

const sortedWords = computed(() => {
  const list = [...filteredWords.value]
  const dateValue = (value: string | null | undefined) => (value ? new Date(value).getTime() || 0 : 0)
  switch (sortKey.value) {
    case 'added-asc':
      return list.sort((a, b) => dateValue(a.createdAt) - dateValue(b.createdAt))
    case 'score-desc':
      return list.sort((a, b) => scoreOf(b) - scoreOf(a))
    case 'score-asc':
      return list.sort((a, b) => scoreOf(a) - scoreOf(b))
    case 'alpha':
      return list.sort((a, b) => a.word.localeCompare(b.word, 'en', { sensitivity: 'base' }))
    case 'review-desc':
      return list.sort((a, b) => dateValue(progressOf(b).lastReviewAt) - dateValue(progressOf(a).lastReviewAt))
    case 'level-group':
      return list.sort((a, b) => scoreOf(b) - scoreOf(a))
    case 'added-desc':
    default:
      return list.sort((a, b) => dateValue(b.createdAt) - dateValue(a.createdAt))
  }
})

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' })
}

function startLearning(): void {
  if (store.totalWords === 0) {
    ElMessage.info('先记一个词，再开始学习')
    return
  }
  router.push('/learning')
}

function openWord(wordId: string): void {
  selectedWordId.value = wordId
  drawerOpen.value = true
}

function openWordFromQuery(value: unknown): void {
  if (typeof value !== 'string') return
  if (!store.getWord(value)) return
  selectedWordId.value = value
  drawerOpen.value = true
}

onMounted(() => openWordFromQuery(route.query.word))
watch(
  () => route.query.word,
  (value) => openWordFromQuery(value),
)

function handleWordDeleted(): void {
  drawerOpen.value = false
  selectedWordId.value = ''
}

function resetFilters(): void {
  keyword.value = ''
  notebookFilter.value = 'all'
  levelFilter.value = null
}

function toggleLevelFilter(level: number): void {
  levelFilter.value = levelFilter.value === level ? null : level
}

function openAddDialog(): void {
  addForm.word = ''
  addForm.phonetic = ''
  addForm.partOfSpeech = ''
  addForm.definition = ''
  addForm.tags = ''
  addOpen.value = true
}

function saveWord(): void {
  const word = addForm.word.trim()
  if (!word) {
    ElMessage.warning('请先填写单词')
    return
  }
  if (store.wordExists(word)) {
    ElMessage.warning('这个词已经在你的矩阵里了')
    return
  }
  const created = store.addWord({
    word,
    phonetic: addForm.phonetic.trim(),
    partOfSpeech: addForm.partOfSpeech.trim(),
    definition: addForm.definition.trim(),
    tags: addForm.tags
      .split(/[,，]/)
      .map((tag) => tag.trim())
      .filter(Boolean),
  })
  if (!created) {
    ElMessage.warning('这个词已经在你的矩阵里了')
    return
  }
  addOpen.value = false
  ElMessage.success(`已加入矩阵：${created.word}`)
}
</script>

<style scoped>
.mx-page {
  gap: 24px;
}
.mx-toolbar {
  display: flex;
  align-items: center;
  gap: 10px;
}
.mx-search {
  flex: 1;
  min-width: 220px;
}
.mx-sort {
  width: 190px;
  flex: 0 0 190px;
}
.mx-filter {
  width: 170px;
  flex: 0 0 170px;
}
.mx-manage {
  height: 40px;
  padding: 0 12px;
  flex: 0 0 auto;
  border: 1px solid var(--vm-line);
  border-radius: 10px;
  background: var(--vm-surface);
  color: var(--vm-ink-3);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  text-decoration: none;
  font-size: 11.5px;
  transition: background 160ms ease, color 160ms ease;
}
.mx-manage:hover {
  background: var(--vm-surface-2);
  color: var(--vm-ink);
}
.mx-view-toggle {
  display: inline-flex;
  gap: 2px;
  padding: 3px;
  border-radius: 10px;
  background: var(--vm-surface-2);
  border: 1px solid var(--vm-line);
  flex: 0 0 auto;
}
.mx-view-toggle button {
  height: 32px;
  padding: 0 13px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--vm-ink-3);
  font: 500 12px/1 var(--vm-font);
  cursor: pointer;
}
.mx-view-toggle button.active {
  background: var(--vm-surface);
  color: var(--vm-ink);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
}
.mx-board {
  border: 1px solid var(--vm-line);
  border-radius: 26px;
  background: var(--vm-surface);
  box-shadow: var(--vm-shadow-soft);
  padding: 20px 22px 16px;
}
.mx-board-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 18px;
  padding-bottom: 15px;
  border-bottom: 1px solid var(--vm-line);
}
.mx-board-title {
  font: 650 15px/1.2 var(--vm-font);
  color: var(--vm-ink);
}
.mx-board-title span {
  margin-left: 8px;
  font-size: 11px;
  font-weight: 400;
  color: var(--vm-ink-4);
}
.mx-board-hint {
  font-size: 11.5px;
  color: var(--vm-ink-4);
}
.mx-level-filter {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding: 11px 0 4px;
  border-bottom: 1px solid var(--vm-line);
}
.mx-level-all,
.mx-level-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 28px;
  padding: 0 9px;
  border: 1px solid var(--vm-line);
  border-radius: 99px;
  background: var(--vm-surface-2);
  color: var(--vm-ink-3);
  font: 500 10.5px/1 var(--vm-font);
  cursor: pointer;
  white-space: nowrap;
  transition: background 150ms ease, color 150ms ease, border-color 150ms ease;
}
.mx-level-all:hover,
.mx-level-chip:hover:not(:disabled) {
  border-color: var(--vm-line-strong);
  color: var(--vm-ink);
}
.mx-level-all.active,
.mx-level-chip.active {
  border-color: var(--vm-ink);
  background: var(--vm-ink);
  color: var(--vm-surface);
}
.mx-level-chip:disabled {
  opacity: 0.34;
  cursor: default;
}
.mx-level-all span,
.mx-level-chip span {
  color: inherit;
  opacity: 0.55;
  font-variant-numeric: tabular-nums;
}
.mx-level-all.active span,
.mx-level-chip.active span {
  opacity: 0.7;
}
.mx-level-chip i {
  width: 8px;
  height: 8px;
  flex: 0 0 8px;
  border-radius: 3px;
  border: 1px solid rgba(0, 0, 0, 0.08);
}
.mx-groups {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 10px 0 4px;
}
.mx-level-group-head {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 6px 0 8px;
  border-bottom: 1px solid var(--vm-line);
}
.mx-level-group-head i {
  width: 9px;
  height: 9px;
  border-radius: 3px;
}
.mx-level-group-head strong {
  font-size: 11.5px;
  font-weight: 650;
  color: var(--vm-ink-2);
}
.mx-level-group-head span,
.mx-level-group-head em {
  font-size: 9.5px;
  font-style: normal;
  color: var(--vm-ink-4);
  font-variant-numeric: tabular-nums;
}
.mx-level-group-head em {
  margin-left: auto;
}
.mx-level-group .mx-grid {
  padding: 8px 0 0;
}
.mx-grid {
  display: grid;
  grid-template-columns: repeat(8, minmax(0, 1fr));
  gap: 8px;
  padding: 16px 0 4px;
}
.mx-tile {
  position: relative;
  height: 76px;
  padding: 8px;
  border: 1px solid rgba(60, 60, 67, 0.045);
  border-radius: 12px;
  background: color-mix(in srgb, var(--tile-deep) var(--mix, 12%), var(--tile-base));
  color: var(--tile-ink);
  display: flex;
  align-items: center;
  justify-content: center;
  text-align: center;
  cursor: pointer;
  transition: transform 160ms ease, box-shadow 160ms ease, background 220ms ease;
}
.mx-tile:hover {
  transform: translateY(-2px);
  box-shadow: 0 10px 22px -16px rgba(0, 0, 0, 0.36);
}
.mx-tile:focus-visible {
  outline: 2px solid var(--vm-primary);
  outline-offset: 2px;
}
.mx-tile-word {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font: 600 13px/1.2 var(--vm-font);
  letter-spacing: -0.01em;
}
.mx-tile.level-0 { --tile-base: #f2f2f7; --tile-deep: #e8e8ee; --tile-ink: #5f6068; }
.mx-tile.level-1 { --tile-base: #ddebff; --tile-deep: #cee2ff; --tile-ink: #164a89; }
.mx-tile.level-2 { --tile-base: #bbd9ff; --tile-deep: #a8ccff; --tile-ink: #123e70; }
.mx-tile.level-3 { --tile-base: #88b9f3; --tile-deep: #76acee; --tile-ink: #0b2c4d; }
.mx-tile.level-4 { --tile-base: #3a7bc8; --tile-deep: #2f6bb4; --tile-ink: #ffffff; }
.mx-tile.level-5 { --tile-base: #1d5a9c; --tile-deep: #154b85; --tile-ink: #ffffff; }

.mx-list {
  display: flex;
  flex-direction: column;
  padding: 8px 0 4px;
}
.mx-list-row {
  display: grid;
  grid-template-columns: 1.1fr 2.2fr 1fr 72px;
  align-items: center;
  gap: 16px;
  min-height: 48px;
  padding: 4px 2px;
  border: 0;
  border-bottom: 1px solid var(--vm-line);
  background: transparent;
  text-align: left;
  color: var(--vm-ink);
  font-family: var(--vm-font);
  cursor: pointer;
}
.mx-list-row:last-child {
  border-bottom: 0;
}
.mx-list-row:hover {
  color: var(--vm-primary);
}
.mx-list-word {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 14px;
  font-weight: 650;
}
.mx-list-def {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12.5px;
  color: var(--vm-ink-3);
}
.mx-list-meta {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  color: var(--vm-ink-3);
  white-space: nowrap;
}
.mx-level-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--vw-prof-l0-line);
}
.mx-level-dot.level-1 { background: var(--vw-prof-l1-line); }
.mx-level-dot.level-2 { background: var(--vw-prof-l2-line); }
.mx-level-dot.level-3 { background: var(--vw-prof-l3-line); }
.mx-level-dot.level-4 { background: var(--vw-prof-l4-line); }
.mx-level-dot.level-5 { background: var(--vw-prof-l5-line); }
.mx-list-date {
  text-align: right;
  font-size: 11px;
  color: var(--vm-ink-4);
  white-space: nowrap;
}
.mx-board-foot {
  display: flex;
  justify-content: space-between;
  gap: 18px;
  padding-top: 13px;
  border-top: 1px solid var(--vm-line);
  font-size: 11px;
  color: var(--vm-ink-4);
}
.mx-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 320px;
  padding: 40px 20px;
  text-align: center;
}
.mx-empty-title {
  margin: 0;
  font: 650 20px/1.2 var(--vm-font);
  color: var(--vm-ink);
}
.mx-empty-sub {
  margin: 9px 0 18px;
  font-size: 13px;
  color: var(--vm-ink-3);
}
.mx-empty-actions {
  display: flex;
  gap: 8px;
}
.mx-form {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.mx-form-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}
.mx-field {
  display: flex;
  flex-direction: column;
  gap: 7px;
  font-size: 12px;
  color: var(--vm-ink-3);
}
.mx-field em {
  color: var(--vm-danger);
  font-style: normal;
}

.theme-dark .mx-board,
.theme-dark .mx-view-toggle button.active {
  box-shadow: none;
}
.theme-dark .mx-tile {
  border-color: rgba(255, 255, 255, 0.06);
}
.theme-dark .mx-tile.level-0 { --tile-base: #242426; --tile-deep: #2e2e31; --tile-ink: #e5e5ea; }
.theme-dark .mx-tile.level-1 { --tile-base: #1a2c48; --tile-deep: #22385a; --tile-ink: #b9d4ff; }
.theme-dark .mx-tile.level-2 { --tile-base: #1d3e66; --tile-deep: #274d7d; --tile-ink: #cbe4ff; }
.theme-dark .mx-tile.level-3 { --tile-base: #245783; --tile-deep: #2c6698; --tile-ink: #eaf3ff; }
.theme-dark .mx-tile.level-4 { --tile-base: #2c6fa8; --tile-deep: #337bb8; --tile-ink: #ffffff; }
.theme-dark .mx-tile.level-5 { --tile-base: #3b86c9; --tile-deep: #4a94d5; --tile-ink: #081c30; }

@media (max-width: 1180px) {
  .mx-grid { grid-template-columns: repeat(6, minmax(0, 1fr)); }
}
@media (max-width: 900px) {
  .mx-toolbar {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }
  .mx-search { grid-column: 1 / -1; min-width: 0; }
  .mx-sort, .mx-filter { width: 100%; }
  .mx-manage { grid-column: 1; justify-self: stretch; }
  .mx-view-toggle { grid-column: 2; justify-self: stretch; width: auto; }
  .mx-level-filter { flex-wrap: wrap; padding-bottom: 4px; }
  .mx-grid { grid-template-columns: repeat(5, minmax(0, 1fr)); }
  .mx-list-row { grid-template-columns: 1.1fr 1.6fr 1fr; }
  .mx-list-date { display: none; }
}
@media (max-width: 640px) {
  .mx-board { padding: 16px 14px 12px; border-radius: 20px; }
  .mx-board-head { align-items: flex-start; flex-direction: column; gap: 5px; }
  .mx-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; }
  .mx-tile { height: 70px; border-radius: 10px; padding: 6px; }
  .mx-tile-word {
    font-size: 11.5px;
    white-space: normal;
    overflow-wrap: anywhere;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
  }
  .mx-list-row { grid-template-columns: 1fr 1.4fr; gap: 10px; }
  .mx-list-meta { display: none; }
  .mx-board-foot span:last-child { display: none; }
  .mx-view-toggle button { flex: 1; }
  .mx-form-row { grid-template-columns: 1fr; }
}
</style>
