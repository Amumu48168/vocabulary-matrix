<template>
  <el-drawer
    :model-value="open"
    :with-header="false"
    size="620px"
    class="nb-drawer"
    append-to-body
    @update:model-value="(value: boolean) => emit('update:open', value)"
  >
    <div v-if="notebook" class="nb">
      <header class="nb-head">
        <div class="nb-head-main">
          <div class="nb-head-title">
            <div>
              <h2>{{ notebook.name }}</h2>
              <p>
                {{ words.length }} 个词汇
                <span class="sep">·</span>
                {{ notebook.lastStudiedAt ? `上次学习 ${timeAgo(notebook.lastStudiedAt)}` : '尚未开始学习' }}
              </p>
            </div>
          </div>
          <div class="row">
            <button type="button" class="icon-btn sm" title="重命名" @click="openRename">
              <el-icon><EditPen /></el-icon>
            </button>
            <button type="button" class="icon-btn sm" title="关闭" @click="close">
              <el-icon><Close /></el-icon>
            </button>
          </div>
        </div>
        <div class="nb-progress">
          <div class="between">
            <span class="tiny subtle">平均熟练度</span>
            <span class="nb-percent">{{ progress }}%</span>
          </div>
          <div class="vm-progress mt-8"><span :style="{ width: `${progress}%` }"></span></div>
        </div>
        <div class="nb-actions">
          <el-button type="primary" @click="startLearning">
            <el-icon><Reading /></el-icon>开始学习
          </el-button>
          <el-button @click="toggleAddMode">
            <el-icon><Plus /></el-icon>{{ addMode ? '收起添加' : '添加词汇' }}
          </el-button>
        </div>
      </header>

      <div class="nb-scroll">
        <!-- 添加词汇面板 -->
        <section v-if="addMode" class="nb-add">
          <el-input
            v-model="addKeyword"
            placeholder="从词库搜索词汇…"
            clearable
            size="small"
            class="mb-8"
          >
            <template #prefix><el-icon><Search /></el-icon></template>
          </el-input>
          <div v-if="addableWords.length" class="nb-add-list">
            <button
              v-for="word in addableWords"
              :key="word.id"
              type="button"
              class="nb-add-row"
              @click="addWord(word)"
            >
              <span class="nb-add-word">{{ word.word }}</span>
              <span class="nb-add-def">{{ word.definition || '暂无释义' }}</span>
              <el-icon class="nb-add-icon"><Plus /></el-icon>
            </button>
          </div>
          <p v-else class="nb-empty-line">
            {{ addKeyword ? '没有匹配的词汇' : '词库中的词汇都已在本单词本中' }}
          </p>
        </section>

        <!-- 词汇矩阵：底色 = 熟练度 -->
        <section class="nb-words">
          <div class="section-head nb-section-head">
            <h3 class="section-title">词汇 <span class="nb-count">{{ words.length }}</span></h3>
            <span class="tiny subtle">{{ advancedCount }} 个 L4+ 高熟练</span>
          </div>

          <div v-if="words.length" class="nb-matrix-head">
            <div class="nb-mastery-legend">
              <span v-for="item in levelCounts" :key="item.level" class="nb-legend-item">
                <i class="legend-dot" :class="`level-${item.level}`"></i>{{ item.short }} {{ item.label }} {{ item.count }}
              </span>
            </div>
            <button type="button" class="text-link nb-manage" @click="manageTiles = !manageTiles">
              {{ manageTiles ? '完成' : '管理词汇' }}
            </button>
          </div>

          <div v-if="words.length" class="nb-matrix" :class="{ manage: manageTiles }">
            <div
              v-for="word in words"
              :key="word.id"
              class="nb-tile"
              :class="`level-${levelOf(word)}`"
              :title="`${word.definition || '暂无释义'} · ${levelLabel(word)} · ${scoreOf(word)}`"
            >
              <span class="nb-tile-word">{{ word.word }}</span>
              <button
                type="button"
                class="nb-tile-remove"
                title="从单词本移除"
                aria-label="从单词本移除"
                @click="removeWord(word)"
              >
                <el-icon><Close /></el-icon>
              </button>
            </div>
          </div>

          <EmptyState
            v-else
            :icon="Notebook"
            title="这个单词本还没有词汇"
            description="从词库添加词汇。移除或删除单词本都不会删除词汇本身。"
          >
            <el-button type="primary" @click="toggleAddMode">添加词汇</el-button>
          </EmptyState>
        </section>

        <p class="nb-note">
          从单词本移除词汇只会解除归类关系，词汇仍保留在词库中；删除单词本同样不会删除词汇。
        </p>
      </div>

      <footer class="nb-foot">
        <button type="button" class="text-link danger" @click="deleteNotebook">删除单词本</button>
        <el-button type="primary" @click="startLearning">开始学习</el-button>
      </footer>
    </div>

    <div v-else class="nb-missing">
      <p>单词本不存在或已删除。</p>
      <el-button @click="close">关闭</el-button>
    </div>

    <!-- 重命名 -->
    <el-dialog v-model="renameVisible" title="重命名单词本" width="420px" append-to-body>
      <el-input v-model="renameName" maxlength="24" show-word-limit @keyup.enter="submitRename" />
      <template #footer>
        <el-button @click="renameVisible = false">取消</el-button>
        <el-button type="primary" @click="submitRename">保存</el-button>
      </template>
    </el-dialog>
  </el-drawer>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  Close,
  EditPen,
  Notebook,
  Plus,
  Reading,
  Search,
} from '@element-plus/icons-vue'
import type { VocabWord } from '@/types'
import { useAppStore } from '@/stores/app'
import { timeAgo } from '@/utils'
import { levelMeta, PROFICIENCY_META, progressOf, scoreToLevel } from '@/utils/progress'
import EmptyState from '@/components/common/EmptyState.vue'

const props = defineProps<{
  notebookId: string
  open: boolean
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  deleted: []
}>()

const store = useAppStore()
const router = useRouter()

const addMode = ref(false)
const addKeyword = ref('')
const renameVisible = ref(false)
const renameName = ref('')
const manageTiles = ref(false)

const notebook = computed(() => store.getNotebook(props.notebookId))
const words = computed(() => (notebook.value ? store.wordsOfNotebook(notebook.value.id) : []))
const advancedCount = computed(() => words.value.filter((word) => scoreToLevel(scoreOf(word)) >= 4).length)
const levelCounts = computed(() =>
  PROFICIENCY_META.map((meta) => ({
    ...meta,
    count: words.value.filter((word) => scoreToLevel(scoreOf(word)) === meta.level).length,
  })),
)
const progress = computed(() => (notebook.value ? store.notebookProgress(notebook.value.id) : 0))

function scoreOf(word: VocabWord): number {
  return progressOf(word).score
}

function levelOf(word: VocabWord): number {
  return scoreToLevel(scoreOf(word))
}

function levelLabel(word: VocabWord): string {
  const meta = levelMeta(scoreOf(word))
  return `${meta.short} ${meta.label}`
}

const addableWords = computed(() => {
  if (!notebook.value) return []
  const ids = new Set(notebook.value.wordIds)
  const q = addKeyword.value.trim().toLowerCase()
  return store.words
    .filter((word) => !ids.has(word.id))
    .filter((word) => !q || `${word.word} ${word.definition}`.toLowerCase().includes(q))
    .slice(0, 40)
})

watch(
  () => [props.notebookId, props.open],
  () => {
    if (props.open) {
      addKeyword.value = ''
      manageTiles.value = false
      // 空单词本（例如刚创建）直接展开添加面板，减少一次点击
      addMode.value = (notebook.value?.wordIds.length ?? 0) === 0
    }
  },
)

function close() {
  emit('update:open', false)
}

function toggleAddMode() {
  addMode.value = !addMode.value
  if (!addMode.value) addKeyword.value = ''
}

function addWord(word: VocabWord) {
  if (!notebook.value) return
  const added = store.addWordsToNotebook(notebook.value.id, [word.id])
  if (added) ElMessage.success(`已添加「${word.word}」`)
  else ElMessage.info('该词汇已在单词本中')
}

async function removeWord(word: VocabWord) {
  if (!notebook.value) return
  store.removeWordsFromNotebook(notebook.value.id, [word.id])
  ElMessage.success(`已从单词本移除「${word.word}」，词汇仍保留在词库`)
}

function startLearning() {
  if (!notebook.value) return
  const selectedId = notebook.value.id
  emit('update:open', false)
  router.push({ path: '/learning', query: { notebook: selectedId } })
}

function openRename() {
  renameName.value = notebook.value?.name ?? ''
  renameVisible.value = true
}

function submitRename() {
  if (!notebook.value) return
  const name = renameName.value.trim()
  if (!name) {
    ElMessage.warning('名称不能为空')
    return
  }
  if (store.notebookNameTaken(name, notebook.value.id)) {
    ElMessage.warning('已存在同名单词本')
    return
  }
  store.renameNotebook(notebook.value.id, name)
  renameVisible.value = false
  ElMessage.success('已重命名')
}

async function deleteNotebook() {
  if (!notebook.value) return
  const current = notebook.value
  try {
    await ElMessageBox.confirm(
      `「${current.name}」将被删除，其中 ${current.wordIds.length} 个词汇仍保留在词库中，可在最近删除中恢复。`,
      '删除单词本',
      { confirmButtonText: '删除', cancelButtonText: '取消', type: 'warning' },
    )
  } catch {
    return
  }
  store.deleteNotebook(current.id)
  emit('update:open', false)
  emit('deleted')
  ElMessage.success('已删除单词本，词汇仍保留在词库')
}
</script>

<style scoped>
.nb {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}
.nb-drawer :deep(.el-drawer__body) {
  padding: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.nb-head {
  padding: 24px 28px 20px;
  border-bottom: 1px solid var(--vm-line);
}
.nb-head-main {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
}
.nb-head-title {
  display: flex;
  align-items: center;
  gap: 0;
  min-width: 0;
}
.nb-head-title h2 {
  font-size: 20px;
  font-weight: 650;
  letter-spacing: -0.03em;
  line-height: 1.25;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.nb-head-title p {
  margin-top: 3px;
  font-size: 11px;
  color: var(--vm-ink-3);
}
.nb-head-title .sep {
  margin: 0 5px;
  color: var(--vm-ink-4);
}
.nb-progress {
  margin-top: 20px;
}
.nb-percent {
  font-size: 12px;
  font-weight: 600;
  letter-spacing: -0.01em;
}
.nb-actions {
  display: flex;
  gap: 8px;
  margin-top: 18px;
}
.nb-actions .el-button + .el-button {
  margin-left: 0;
}
.nb-scroll {
  flex: 1;
  overflow-y: auto;
  padding: 0 28px;
}
.nb-add {
  padding: 18px 0;
  border-bottom: 1px solid var(--vm-line);
}
.nb-add-list {
  max-height: 210px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
}
.nb-add-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px;
  margin: 0 -8px;
  border: none;
  border-radius: 8px;
  background: transparent;
  text-align: left;
  cursor: pointer;
}
.nb-add-row:hover {
  background: var(--vm-surface-2);
}
.nb-add-word {
  width: 110px;
  flex-shrink: 0;
  font-size: 12.5px;
  font-weight: 550;
}
.nb-add-def {
  flex: 1;
  min-width: 0;
  font-size: 11.5px;
  color: var(--vm-ink-3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.nb-add-icon {
  color: var(--vm-ink-4);
  font-size: 12px;
}
.nb-empty-line {
  font-size: 11.5px;
  color: var(--vm-ink-4);
  padding: 6px 0;
}
.nb-words {
  padding: 20px 0 8px;
}
.nb-section-head {
  margin-bottom: 12px;
}
.nb-count {
  margin-left: 2px;
  font-weight: 400;
  color: var(--vm-ink-4);
}
.nb-list {
  padding: 4px 18px;
}
.nb-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 0;
  border-bottom: 1px solid var(--vm-line);
}
.nb-row:last-child {
  border-bottom: none;
}
.nb-row-main {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: baseline;
  gap: 12px;
}
.nb-row-word {
  width: 130px;
  flex-shrink: 0;
  font-size: 13px;
  font-weight: 550;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.nb-row-def {
  flex: 1;
  min-width: 0;
  font-size: 12px;
  color: var(--vm-ink-3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.nb-note {
  padding: 14px 0 24px;
  font-size: 10.5px;
  line-height: 1.7;
  color: var(--vm-ink-4);
}
.nb-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 16px 28px;
  border-top: 1px solid var(--vm-line);
}
.text-link.danger {
  color: var(--vm-danger);
  font-size: 11.5px;
}
.nb-missing {
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 14px;
  color: var(--vm-ink-3);
  font-size: 13px;
}

/* ===== V0.3 暖色精修 ===== */
.nb-head {
  padding: 26px 30px 22px;
  background: radial-gradient(420px 200px at 100% -20%, rgba(217, 163, 91, 0.12), transparent 70%);
  border-bottom-color: var(--vm-line);
}
.nb-head-icon {
  width: 46px;
  height: 46px;
  border-radius: 13px;
  background: var(--vm-primary-soft);
  color: var(--vm-primary);
  font-size: 21px;
}
.nb-head-title h2 {
  font-family: var(--vm-display);
  font-size: 23px;
  font-weight: 500;
  letter-spacing: -0.02em;
}
.nb-head-title p {
  margin-top: 4px;
  font-size: 12px;
  color: var(--vm-ink-3);
}
.nb-progress {
  margin-top: 22px;
}
.nb-percent {
  font-size: 13px;
  font-weight: 600;
}
.nb-actions {
  gap: 10px;
  margin-top: 20px;
}
.nb-actions .el-button {
  min-height: 40px;
  font-size: 14px;
}
.nb-scroll {
  padding: 0 30px;
}
.nb-add {
  padding: 20px 0;
  border-bottom-color: var(--vm-line);
}
.nb-add-list {
  max-height: 240px;
}
.nb-add-row {
  padding: 10px;
  margin: 0 -10px;
  border-radius: 10px;
}
.nb-add-row:hover {
  background: var(--vm-surface-2);
}
.nb-add-word {
  width: 120px;
  font-family: var(--vm-display);
  font-size: 14px;
  font-weight: 500;
}
.nb-add-def {
  font-size: 12.5px;
  color: var(--vm-ink-3);
}
.nb-empty-line {
  font-size: 12.5px;
  color: var(--vm-ink-3);
}
.nb-words {
  padding: 22px 0 8px;
}
.nb-count {
  font-size: 13px;
  color: var(--vm-ink-3);
}
.nb-list {
  padding: 4px 20px;
  box-shadow: none;
}
.nb-row {
  padding: 14px 0;
  border-bottom-color: var(--vm-line);
}
.nb-row-word {
  width: 140px;
  font-family: var(--vm-display);
  font-size: 15px;
  font-weight: 500;
}
.nb-row-def {
  font-size: 13px;
  color: var(--vm-ink-3);
}
.nb-note {
  font-size: 11.5px;
  color: var(--vm-ink-3);
}
.nb-foot {
  padding: 16px 30px;
  border-top-color: var(--vm-line);
}
.nb-foot .text-link.danger {
  font-size: 12.5px;
}
.nb-foot .el-button {
  min-height: 42px;
  font-size: 14px;
}
.nb-head-main .icon-btn {
  width: 34px;
  height: 34px;
}
@media (max-width: 680px) {
  .nb-head {
    padding: 22px 20px 18px;
  }
  .nb-scroll {
    padding: 0 20px;
  }
  .nb-head-title h2 {
    font-size: 21px;
  }
  .nb-row-main {
    flex-direction: column;
    gap: 2px;
  }
  .nb-row-word {
    width: auto;
  }
  .nb-foot {
    padding: 14px 20px;
  }
}


/* ===== 熟练度矩阵 ===== */
.nb-mastery-legend {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
  margin: 2px 0 12px;
}
.nb-legend-item {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 11.5px;
  color: var(--vm-ink-3);
}
.legend-dot {
  width: 8px;
  height: 8px;
  border-radius: 3px;
  flex-shrink: 0;
}
.legend-dot.new {
  background: #e5d8c6;
}
.legend-dot.learning {
  background: #e8b98e;
}
.legend-dot.mastered {
  background: #a9c79b;
}
.nb-matrix {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(104px, 1fr));
  gap: 9px;
}
.nb-tile {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 0;
  aspect-ratio: 1.45;
  padding: 12px 10px;
  border-radius: 13px;
  border: 1px solid transparent;
  overflow: hidden;
  text-align: center;
  transition: transform 0.14s ease, filter 0.14s ease;
}
.nb-tile:hover {
  transform: translateY(-1px);
  filter: brightness(0.98);
}
.nb-tile::before {
  content: '';
  position: absolute;
  left: 0;
  top: 14%;
  bottom: 14%;
  width: 4px;
  border-radius: 0 3px 3px 0;
}
.nb-tile-word {
  font-family: var(--vm-display);
  font-size: 15px;
  font-weight: 500;
  line-height: 1.25;
  letter-spacing: -0.01em;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  overflow-wrap: break-word;
}
.nb-tile.new {
  background: #f1e9dd;
  color: #655a4e;
}
.nb-tile.new::before {
  background: #cdbca7;
}
.nb-tile.learning {
  background: #f7e2ce;
  color: #7d4d2d;
}
.nb-tile.learning::before {
  background: #d79a64;
}
.nb-tile.mastered {
  background: #deecda;
  color: #48633f;
}
.nb-tile.mastered::before {
  background: #7f9e72;
}
.nb-tile-remove {
  position: absolute;
  top: 5px;
  right: 5px;
  width: 22px;
  height: 22px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 7px;
  background: rgba(255, 252, 247, 0.55);
  color: currentColor;
  font-size: 11px;
  cursor: pointer;
  opacity: 0.45;
  transition: opacity 0.14s ease, background 0.14s ease;
}
.nb-tile:hover .nb-tile-remove {
  opacity: 0.85;
}
.nb-tile-remove:hover {
  background: rgba(255, 252, 247, 0.9);
  color: var(--vm-danger);
  opacity: 1;
}
@media (max-width: 680px) {
  .nb-matrix {
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 7px;
  }
  .nb-tile {
    aspect-ratio: 1.35;
    border-radius: 11px;
    padding: 8px 6px;
  }
  .nb-tile-word {
    font-size: 13px;
  }
  .nb-tile::before {
    width: 3px;
  }
  .nb-mastery-legend {
    gap: 10px;
  }
}


/* ===== 词汇矩阵管理态 ===== */
.nb-matrix-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin: 2px 0 12px;
}
.nb-matrix-head .nb-mastery-legend {
  margin: 0;
}
.nb-manage {
  flex-shrink: 0;
  font-size: 12px;
  color: var(--vm-ink-3);
}
.nb-manage:hover {
  color: var(--vm-primary);
}
.nb-tile-remove {
  display: none;
}
.nb-matrix.manage .nb-tile-remove {
  display: inline-flex;
  opacity: 0.85;
}
.nb-matrix.manage .nb-tile {
  cursor: default;
}
@media (max-width: 680px) {
  .nb-matrix-head {
    align-items: flex-start;
  }
  .nb-manage {
    padding-top: 2px;
  }
}



/* ===== V0.4 neutral light / dark ===== */
.nb-head { background: var(--vm-surface); }
.nb-head-icon { background: var(--vm-primary-soft); color: var(--vm-primary); }
.nb-head-title h2 { font-weight: 650; letter-spacing: -0.03em; }
.nb-add-row:hover { background: var(--vm-surface-2); }
.legend-dot.level-0 { background: var(--vw-prof-l0-line); }
.legend-dot.level-1 { background: var(--vw-prof-l1-line); }
.legend-dot.level-2 { background: var(--vw-prof-l2-line); }
.legend-dot.level-3 { background: var(--vw-prof-l3-line); }
.legend-dot.level-4 { background: var(--vw-prof-l4-line); }
.legend-dot.level-5 { background: var(--vw-prof-l5-line); }
.nb-tile.level-0 { background: var(--vw-prof-l0-bg); color: var(--vw-prof-l0-ink); }
.nb-tile.level-0::before { background: var(--vw-prof-l0-line); }
.nb-tile.level-1 { background: var(--vw-prof-l1-bg); color: var(--vw-prof-l1-ink); }
.nb-tile.level-1::before { background: var(--vw-prof-l1-line); }
.nb-tile.level-2 { background: var(--vw-prof-l2-bg); color: var(--vw-prof-l2-ink); }
.nb-tile.level-2::before { background: var(--vw-prof-l2-line); }
.nb-tile.level-3 { background: var(--vw-prof-l3-bg); color: var(--vw-prof-l3-ink); }
.nb-tile.level-3::before { background: var(--vw-prof-l3-line); }
.nb-tile.level-4 { background: var(--vw-prof-l4-bg); color: var(--vw-prof-l4-ink); }
.nb-tile.level-4::before { background: var(--vw-prof-l4-line); }
.nb-tile.level-5 { background: var(--vw-prof-l5-bg); color: var(--vw-prof-l5-ink); }
.nb-tile.level-5::before { background: var(--vw-prof-l5-line); }
.nb-tile-remove { background: color-mix(in srgb, var(--vm-surface) 72%, transparent); }
.nb-tile-remove:hover { background: var(--vm-surface); color: var(--vm-danger); }



/* ===== V0.5 Apple ===== */
.nb-head { background: var(--vm-surface); }
.nb-head-title h2 { font-weight: 700; letter-spacing: -0.04em; }
.nb-head-icon { border-radius: 14px; }
.nb-add-row { border-radius: 10px; }
.nb-add-row:hover { background: var(--vm-control-bg); }
.nb-tile { border-radius: 14px; }
.nb-foot { background: var(--vm-surface); }

</style>
