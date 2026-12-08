<template>
  <el-drawer
    :model-value="open"
    :with-header="false"
    size="580px"
    class="vw-drawer"
    append-to-body
    @update:model-value="handleOpenChange"
  >
    <div v-if="word" class="vw">
      <header class="vw-head">
        <div class="vw-title-row">
          <div class="vw-title-main">
            <h2 class="vw-word">{{ word.word }}</h2>
            <p class="vw-phonetic">
              {{ word.phonetic || '暂无音标' }}
              <span class="sep">·</span>
              {{ word.partOfSpeech || '词性未填' }}
              <span class="sep">·</span>
              {{ SOURCE_LABELS[word.source] }}
            </p>
            <div class="vw-tags">
              <span class="vw-level-pill" :class="levelClass">{{ levelInfo.short }} · {{ levelInfo.label }}</span>
              <span v-for="tag in word.tags" :key="tag" class="tag-soft">{{ tag }}</span>
            </div>
          </div>
          <div class="vw-head-actions">
            <button type="button" class="icon-btn sm" title="朗读（浏览器本地 TTS）" @click="speak">
              <el-icon><Headset /></el-icon>
            </button>
            <button
              type="button"
              class="icon-btn sm"
              :class="{ on: word.starred }"
              :title="word.starred ? '取消收藏' : '收藏'"
              @click="toggleStar"
            >
              <el-icon><StarFilled v-if="word.starred" /><Star v-else /></el-icon>
            </button>
            <button type="button" class="icon-btn sm" title="关闭" @click="close">
              <el-icon><Close /></el-icon>
            </button>
          </div>
        </div>
      </header>

      <div class="vw-scroll">
        <!-- 六档熟练度：底色 / 分数 / 复习节奏 -->
        <section class="vw-proficiency" :class="levelClass">
          <div class="vw-prof-head">
            <div class="vw-prof-title">
              <span class="vw-prof-level">{{ levelInfo.short }} · {{ levelInfo.label }}</span>
              <span class="vw-prof-score"><strong>{{ progress.score }}</strong><em>/100</em></span>
            </div>
            <span class="vw-prof-next">{{ nextReviewText }}</span>
          </div>
          <div class="vw-prof-bar" role="progressbar" :aria-valuenow="progress.score" aria-valuemin="0" aria-valuemax="100">
            <span :style="{ width: `${progress.score}%` }"></span>
          </div>
          <div class="vw-prof-grid">
            <div><span>上次复习</span><strong>{{ lastReviewText }}</strong></div>
            <div><span>下次复习</span><strong>{{ nextReviewText }}</strong></div>
            <div><span>连续答对</span><strong>{{ progress.streak }}</strong></div>
            <div><span>累计答错</span><strong>{{ progress.failCount }}</strong></div>
          </div>
          <p class="vw-prof-note">学习反馈会自动更新熟练度与下次复习时间。</p>
        </section>

        <!-- 释义 -->
        <section class="vw-section">
          <div class="vw-section-head">
            <h3>释义</h3>
            <span class="vw-saved" :class="{ dirty }">{{ dirty ? '有未保存修改' : '已同步本地' }}</span>
          </div>
          <div class="vw-grid2">
            <div class="vw-field">
              <label>音标</label>
              <el-input v-model="form.phonetic" placeholder="例如 /rɪˈzɪliənt/" />
            </div>
            <div class="vw-field">
              <label>词性</label>
              <el-input v-model="form.partOfSpeech" placeholder="例如 adj." />
            </div>
          </div>
          <div class="vw-field mt-12">
            <label>中文释义（你的理解）</label>
            <el-input v-model="form.definition" type="textarea" :rows="2" />
          </div>
          <div class="vw-field mt-12">
            <label>英文释义</label>
            <el-input v-model="form.definitionEn" type="textarea" :rows="2" placeholder="可选" />
          </div>
          <div class="vw-grid2 mt-12">
            <div class="vw-field">
              <label>标签</label>
              <el-select v-model="form.tags" multiple filterable allow-create placeholder="可选" class="w-full">
                <el-option v-for="tag in allTags" :key="tag" :label="tag" :value="tag" />
              </el-select>
            </div>
            <div class="vw-field">
              <label>添加日期</label>
              <div class="vw-readonly">{{ formatAddedDate(word.createdAt) }}</div>
            </div>
          </div>
        </section>

        <!-- 词组 -->
        <section class="vw-section">
          <div class="vw-section-head">
            <h3>词组 <span class="vw-count">{{ word.phrases.length }}</span></h3>
            <button type="button" class="text-link primary" @click="openPhraseDialog()">
              <el-icon><Plus /></el-icon>添加
            </button>
          </div>
          <div v-if="word.phrases.length" class="vw-items">
            <div v-for="phrase in word.phrases" :key="phrase.id" class="vw-item">
              <div class="vw-item-main">
                <span class="vw-item-title">{{ phrase.phrase }}</span>
                <span class="vw-item-sub">{{ phrase.meaning || '未填写释义' }}</span>
              </div>
              <div class="vw-item-actions">
                <button type="button" class="icon-btn sm" title="编辑" @click="openPhraseDialog(phrase)">
                  <el-icon><EditPen /></el-icon>
                </button>
                <button type="button" class="icon-btn sm" title="删除" @click="removePhrase(phrase)">
                  <el-icon><Delete /></el-icon>
                </button>
              </div>
            </div>
          </div>
          <p v-else class="vw-empty">还没有自定义词组，把词汇放进真实搭配里会更好记。</p>
        </section>

        <!-- 例句 -->
        <section class="vw-section">
          <div class="vw-section-head">
            <h3>例句 <span class="vw-count">{{ word.examples.length }}</span></h3>
            <button type="button" class="text-link primary" @click="openExampleDialog()">
              <el-icon><Plus /></el-icon>添加
            </button>
          </div>
          <div v-if="word.examples.length" class="vw-items">
            <div v-for="example in word.examples" :key="example.id" class="vw-item example">
              <div class="vw-item-main">
                <span class="vw-item-title sentence">{{ example.sentence }}</span>
                <span v-if="example.translation" class="vw-item-sub">{{ example.translation }}</span>
              </div>
              <div class="vw-item-actions">
                <button type="button" class="icon-btn sm" title="编辑" @click="openExampleDialog(example)">
                  <el-icon><EditPen /></el-icon>
                </button>
                <button type="button" class="icon-btn sm" title="删除" @click="removeExample(example)">
                  <el-icon><Delete /></el-icon>
                </button>
              </div>
            </div>
          </div>
          <p v-else class="vw-empty">还没有例句。文档提取的原文语境会自动保存在这里。</p>
        </section>

        <!-- 备注 -->
        <section class="vw-section">
          <div class="vw-section-head">
            <h3>我的备注</h3>
            <button v-if="noteDraft !== word.note" type="button" class="text-link primary" @click="saveNote">保存</button>
          </div>
          <el-input v-model="noteDraft" type="textarea" :rows="3" placeholder="易错点、记忆方法、使用场景…" />
        </section>

        <!-- 单词本 -->
        <section class="vw-section">
          <div class="vw-section-head">
            <h3>所属单词本 <span class="vw-count">{{ wordNotebooks.length }}</span></h3>
          </div>
          <div v-if="wordNotebooks.length" class="vw-notebooks">
            <span v-for="notebook in wordNotebooks" :key="notebook.id" class="vw-nb-chip">
              {{ notebook.name }}
              <button type="button" title="从单词本移除" @click="removeFromNotebook(notebook)">
                <el-icon><Close /></el-icon>
              </button>
            </span>
          </div>
          <p v-else class="vw-empty">尚未加入单词本。加入后仍保留在词库中。</p>
          <div class="vw-nb-add">
            <el-select v-model="targetNotebookId" size="small" placeholder="加入单词本" class="grow">
              <el-option
                v-for="notebook in availableNotebooks"
                :key="notebook.id"
                :label="`${notebook.name}（${notebook.wordIds.length} 词）`"
                :value="notebook.id"
              />
            </el-select>
            <el-button size="small" :disabled="!targetNotebookId" @click="addToNotebook">加入</el-button>
          </div>
        </section>

        <!-- 学习记录 -->
        <section class="vw-section">
          <div class="vw-section-head">
            <h3>学习记录</h3>
            <router-link to="/statistics" class="text-link">查看成长</router-link>
          </div>
          <div class="vw-record-stats">
            <div><strong>{{ recordStats.total }}</strong><span>次反馈</span></div>
            <div><strong>{{ recordStats.known }}</strong><span>认识</span></div>
            <div><strong>{{ recordStats.accuracy }}%</strong><span>正确率</span></div>
          </div>
          <div v-if="recentRecords.length" class="vw-records">
            <div v-for="record in recentRecords" :key="record.id" class="vw-record-row">
              <span class="record-dot" :class="record.result"></span>
              <span class="vw-record-result">{{ record.result === 'known' ? '认识' : '不认识' }}</span>
              <span class="vw-record-meta">{{ record.durationSec }} 秒 · {{ timeAgo(record.studiedAt) }}</span>
            </div>
          </div>
          <p v-else class="vw-empty">还没有学习反馈，点左下角开始学习即可记录。</p>
        </section>

        <section class="vw-section vw-danger">
          <button type="button" class="text-link danger" @click="deleteWord">删除这个词汇</button>
        </section>
      </div>

      <footer class="vw-foot">
        <button type="button" class="btn-quiet" @click="learnWord">
          <el-icon><Reading /></el-icon>开始学习
        </button>
        <el-button type="primary" :disabled="!dirty" @click="saveBase">保存修改</el-button>
      </footer>
    </div>

    <div v-else class="vw-missing">
      <p>词汇不存在或已删除。</p>
      <el-button @click="close">关闭</el-button>
    </div>

    <!-- 词组弹窗 -->
    <el-dialog v-model="phraseDialogVisible" :title="phraseEditingId ? '编辑词组' : '添加词组'" width="440px" append-to-body>
      <div class="vw-field">
        <label>词组</label>
        <el-input v-model="phraseForm.phrase" placeholder="例如 mitigate the risk" />
      </div>
      <div class="vw-field mt-12">
        <label>中文含义</label>
        <el-input v-model="phraseForm.meaning" placeholder="例如 降低风险" />
      </div>
      <template #footer>
        <el-button @click="phraseDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="submitPhrase">保存</el-button>
      </template>
    </el-dialog>

    <!-- 例句弹窗 -->
    <el-dialog v-model="exampleDialogVisible" :title="exampleEditingId ? '编辑例句' : '添加例句'" width="520px" append-to-body>
      <div class="vw-field">
        <label>英文例句</label>
        <el-input v-model="exampleForm.sentence" type="textarea" :rows="3" placeholder="The team stayed resilient after the setback." />
      </div>
      <div class="vw-field mt-12">
        <label>中文翻译</label>
        <el-input v-model="exampleForm.translation" type="textarea" :rows="2" placeholder="可选" />
      </div>
      <template #footer>
        <el-button @click="exampleDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="submitExample">保存</el-button>
      </template>
    </el-dialog>
  </el-drawer>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  Close,
  Delete,
  EditPen,
  Headset,
  Plus,
  Reading,
  Star,
  StarFilled,
} from '@element-plus/icons-vue'
import type { Example, Notebook, Phrase } from '@/types'
import { useAppStore } from '@/stores/app'
import { timeAgo } from '@/utils'
import { speakWord, SOURCE_LABELS } from '@/utils/display'
import { initialProgress, levelMeta, progressOf } from '@/utils/progress'

const props = defineProps<{
  wordId: string
  open: boolean
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  deleted: []
}>()

const store = useAppStore()
const router = useRouter()

const form = reactive({
  phonetic: '',
  partOfSpeech: '',
  definition: '',
  definitionEn: '',
  tags: [] as string[],
})
const noteDraft = ref('')
const targetNotebookId = ref('')
const phraseDialogVisible = ref(false)
const phraseEditingId = ref('')
const phraseForm = reactive({ phrase: '', meaning: '' })
const exampleDialogVisible = ref(false)
const exampleEditingId = ref('')
const exampleForm = reactive({ sentence: '', translation: '' })

const word = computed(() => store.getWord(props.wordId))
const progress = computed(() => (word.value ? progressOf(word.value) : initialProgress()))
const levelInfo = computed(() => levelMeta(progress.value.score))
const levelClass = computed(() => `level-${levelInfo.value.level}`)
const lastReviewText = computed(() =>
  progress.value.lastReviewAt ? timeAgo(progress.value.lastReviewAt) : '尚未复习',
)
const nextReviewText = computed(() => formatNextReview(progress.value.nextReviewAt))
const wordNotebooks = computed(() => (word.value ? store.notebooksForWord(word.value.id) : []))
const availableNotebooks = computed(() =>
  store.notebooks.filter((notebook) => !word.value || !notebook.wordIds.includes(word.value.id)),
)
const allTags = computed(() => [...new Set(store.words.flatMap((item) => item.tags))].sort())
const records = computed(() => (word.value ? store.learningRecordsOfWord(word.value.id) : []))
const recentRecords = computed(() => records.value.slice(0, 4))
const recordStats = computed(() => {
  const total = records.value.length
  const known = records.value.filter((record) => record.result === 'known').length
  return { total, known, accuracy: total ? Math.round((known / total) * 100) : 0 }
})
const dirty = computed(() => {
  const current = word.value
  if (!current) return false
  return (
    form.phonetic !== current.phonetic ||
    form.partOfSpeech !== current.partOfSpeech ||
    form.definition !== current.definition ||
    form.definitionEn !== current.definitionEn ||
    JSON.stringify([...form.tags].sort()) !== JSON.stringify([...current.tags].sort())
  )
})

function formatAddedDate(value: string): string {
  return new Date(value).toLocaleDateString('zh-CN', { year: 'numeric', month: 'short', day: 'numeric' })
}

function formatNextReview(value: string | null): string {
  if (!value) return '暂无安排'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '暂无安排'
  const diff = date.getTime() - Date.now()
  if (diff <= 0) return '已到期'
  const days = Math.ceil(diff / 86_400_000)
  if (days <= 1) return '约 1 天内'
  if (days <= 30) return `约 ${days} 天后`
  return date.toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' })
}

function syncForm() {
  const current = word.value
  if (!current) return
  form.phonetic = current.phonetic
  form.partOfSpeech = current.partOfSpeech
  form.definition = current.definition
  form.definitionEn = current.definitionEn
  form.tags = [...current.tags]
  noteDraft.value = current.note
  targetNotebookId.value = ''
}

watch(
  () => [props.wordId, props.open],
  () => {
    if (props.open) syncForm()
  },
  { immediate: true },
)

function handleOpenChange(value: boolean) {
  emit('update:open', value)
}

function close() {
  emit('update:open', false)
}

function saveBase() {
  const current = word.value
  if (!current) return
  if (!form.definition.trim()) {
    ElMessage.warning('释义不能为空')
    return
  }
  store.updateWord(current.id, {
    phonetic: form.phonetic.trim(),
    partOfSpeech: form.partOfSpeech.trim(),
    definition: form.definition.trim(),
    definitionEn: form.definitionEn.trim(),
    tags: form.tags,
  })
  syncForm()
  ElMessage.success('已保存修改')
}

function saveNote() {
  const current = word.value
  if (!current) return
  store.updateWord(current.id, { note: noteDraft.value.trim() })
  noteDraft.value = noteDraft.value.trim()
  ElMessage.success('备注已保存')
}

function toggleStar() {
  const current = word.value
  if (!current) return
  store.toggleStar(current.id)
}

function speak() {
  const current = word.value
  if (!current) return
  if (!speakWord(current.word)) {
    ElMessage.info('当前浏览器不支持语音朗读')
  }
}

function learnWord() {
  const current = word.value
  if (!current) return
  emit('update:open', false)
  router.push({ path: '/learning', query: { word: current.id } })
}

function openPhraseDialog(phrase?: Phrase) {
  phraseEditingId.value = phrase?.id ?? ''
  phraseForm.phrase = phrase?.phrase ?? ''
  phraseForm.meaning = phrase?.meaning ?? ''
  phraseDialogVisible.value = true
}

function submitPhrase() {
  const current = word.value
  if (!current) return
  if (!phraseForm.phrase.trim()) {
    ElMessage.warning('请填写词组')
    return
  }
  if (phraseEditingId.value) {
    store.updatePhrase(current.id, phraseEditingId.value, {
      phrase: phraseForm.phrase.trim(),
      meaning: phraseForm.meaning.trim(),
    })
  } else {
    store.addPhrase(current.id, phraseForm.phrase, phraseForm.meaning)
  }
  phraseDialogVisible.value = false
  ElMessage.success('词组已保存')
}

async function removePhrase(phrase: Phrase) {
  const current = word.value
  if (!current) return
  try {
    await ElMessageBox.confirm(`删除词组「${phrase.phrase}」？`, '删除词组', {
      confirmButtonText: '删除',
      cancelButtonText: '取消',
      type: 'warning',
    })
  } catch {
    return
  }
  store.removePhrase(current.id, phrase.id)
}

function openExampleDialog(example?: Example) {
  exampleEditingId.value = example?.id ?? ''
  exampleForm.sentence = example?.sentence ?? ''
  exampleForm.translation = example?.translation ?? ''
  exampleDialogVisible.value = true
}

function submitExample() {
  const current = word.value
  if (!current) return
  if (!exampleForm.sentence.trim()) {
    ElMessage.warning('请填写英文例句')
    return
  }
  if (exampleEditingId.value) {
    const target = current.examples.find((item) => item.id === exampleEditingId.value)
    if (target) {
      target.sentence = exampleForm.sentence.trim()
      target.translation = exampleForm.translation.trim()
      store.updateWord(current.id, {})
    }
  } else {
    store.addExample(current.id, exampleForm.sentence, exampleForm.translation)
  }
  exampleDialogVisible.value = false
  ElMessage.success('例句已保存')
}

async function removeExample(example: Example) {
  const current = word.value
  if (!current) return
  try {
    await ElMessageBox.confirm('删除这条例句？', '删除例句', {
      confirmButtonText: '删除',
      cancelButtonText: '取消',
      type: 'warning',
    })
  } catch {
    return
  }
  store.removeExample(current.id, example.id)
}

function addToNotebook() {
  const current = word.value
  if (!current || !targetNotebookId.value) return
  const notebook = store.getNotebook(targetNotebookId.value)
  if (!notebook) return
  const added = store.addWordsToNotebook(notebook.id, [current.id])
  targetNotebookId.value = ''
  if (added) ElMessage.success(`已加入「${notebook.name}」，词汇仍保留在词库`)
}

async function removeFromNotebook(notebook: Notebook) {
  const current = word.value
  if (!current) return
  try {
    await ElMessageBox.confirm(
      `从「${notebook.name}」移除？词汇会继续保留在词库中。`,
      '移除单词本归属',
      { confirmButtonText: '移除', cancelButtonText: '取消', type: 'warning' },
    )
  } catch {
    return
  }
  store.removeWordsFromNotebook(notebook.id, [current.id])
  ElMessage.success('已从单词本移除，词汇仍保留在词库')
}

async function deleteWord() {
  const current = word.value
  if (!current) return
  try {
    await ElMessageBox.confirm(
      `「${current.word}」会从词库与所有单词本中移除，并进入最近删除，可恢复。`,
      '删除词汇',
      { confirmButtonText: '删除', cancelButtonText: '取消', type: 'warning' },
    )
  } catch {
    return
  }
  store.deleteWord(current.id)
  ElMessage.success('已移入最近删除')
  emit('update:open', false)
  emit('deleted')
}
</script>

<style scoped>
.vw {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}
.vw-drawer :deep(.el-drawer__body) {
  padding: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.vw-head {
  padding: 24px 28px 18px;
  border-bottom: 1px solid var(--vm-line);
}
.vw-title-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
}
.vw-title-main {
  min-width: 0;
}
.vw-word {
  font-size: 26px;
  font-weight: 650;
  letter-spacing: -0.035em;
  line-height: 1.15;
}
.vw-phonetic {
  margin-top: 5px;
  font-family: var(--vm-mono);
  font-size: 11px;
  color: var(--vm-ink-3);
}
.vw-phonetic .sep {
  margin: 0 6px;
  color: var(--vm-ink-4);
}
.vw-tags {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  margin-top: 10px;
  align-items: center;
}
.vw-head-actions {
  display: flex;
  gap: 2px;
  flex-shrink: 0;
}
.vw-scroll {
  flex: 1;
  overflow-y: auto;
  padding: 0 28px;
}
.vw-section {
  padding: 22px 0;
  border-bottom: 1px solid var(--vm-line);
}
.vw-section:last-child {
  border-bottom: none;
}
.vw-section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
}
.vw-section-head h3 {
  font-size: 12px;
  font-weight: 600;
  color: var(--vm-ink-2);
  letter-spacing: 0.01em;
}
.vw-count {
  margin-left: 4px;
  font-weight: 400;
  color: var(--vm-ink-4);
}
.vw-saved {
  font-size: 10px;
  color: var(--vm-ink-4);
}
.vw-saved.dirty {
  color: var(--vm-warning);
}
.vw-grid2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}
.vw-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.vw-field label {
  font-size: 11px;
  color: var(--vm-ink-3);
}
.vw-items {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.vw-item {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 9px 8px;
  margin: 0 -8px;
  border-radius: 9px;
  transition: background 0.14s ease;
}
.vw-item:hover {
  background: var(--vm-surface-2);
}
.vw-item-main {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.vw-item-title {
  font-size: 12.5px;
  font-weight: 500;
  color: var(--vm-ink);
}
.vw-item-title.sentence {
  font-weight: 400;
  line-height: 1.55;
}
.vw-item-sub {
  font-size: 11.5px;
  color: var(--vm-ink-3);
  line-height: 1.5;
}
.vw-item-actions {
  display: flex;
  gap: 0;
  opacity: 0;
  transition: opacity 0.14s ease;
  flex-shrink: 0;
}
.vw-item:hover .vw-item-actions {
  opacity: 1;
}
.vw-empty {
  font-size: 11.5px;
  line-height: 1.65;
  color: var(--vm-ink-4);
}
.vw-notebooks {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.vw-nb-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 26px;
  padding: 0 8px 0 10px;
  border-radius: 7px;
  background: var(--vm-surface-2);
  font-size: 11px;
  color: var(--vm-ink-2);
}
.vw-nb-chip button {
  display: inline-flex;
  border: none;
  background: transparent;
  color: var(--vm-ink-4);
  cursor: pointer;
  padding: 0;
  font-size: 10px;
}
.vw-nb-chip button:hover {
  color: var(--vm-danger);
}
.vw-nb-add {
  display: flex;
  gap: 6px;
  margin-top: 10px;
}
.vw-record-stats {
  display: flex;
  gap: 28px;
  padding: 2px 0 12px;
}
.vw-record-stats > div {
  display: flex;
  align-items: baseline;
  gap: 5px;
}
.vw-record-stats strong {
  font-size: 17px;
  font-weight: 600;
  letter-spacing: -0.02em;
}
.vw-record-stats span {
  font-size: 10.5px;
  color: var(--vm-ink-4);
}
.vw-records {
  display: flex;
  flex-direction: column;
}
.vw-record-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 0;
  border-top: 1px solid var(--vm-line);
  font-size: 11.5px;
}
.record-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: var(--vm-ink-4);
}
.record-dot.known {
  background: var(--vm-success);
}
.record-dot.unknown {
  background: var(--vm-danger);
}
.vw-record-result {
  color: var(--vm-ink-2);
}
.vw-record-meta {
  margin-left: auto;
  color: var(--vm-ink-4);
  font-size: 10.5px;
}
.vw-danger {
  padding: 18px 0 28px;
}
.text-link.danger {
  color: var(--vm-danger);
  font-size: 11.5px;
}
.vw-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 16px 28px;
  border-top: 1px solid var(--vm-line);
  background: var(--vm-surface);
}
.vw-foot .btn-quiet {
  gap: 6px;
}
.vw-missing {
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
.vw-head {
  padding: 26px 30px 20px;
  background: radial-gradient(420px 200px at 100% -20%, rgba(217, 163, 91, 0.12), transparent 70%);
  border-bottom-color: var(--vm-line);
}
.vw-word {
  font-family: var(--vm-display);
  font-size: 30px;
  font-weight: 500;
  letter-spacing: -0.02em;
}
.vw-phonetic {
  margin-top: 6px;
  font-size: 12px;
  color: var(--vm-ink-3);
}
.vw-tags {
  margin-top: 12px;
}
.vw-scroll {
  padding: 0 30px;
}
.vw-section {
  padding: 24px 0;
}
.vw-section-head h3 {
  font-size: 13px;
  font-weight: 600;
  color: var(--vm-ink-2);
}
.vw-section-head .text-link {
  font-size: 12.5px;
}
.vw-field label {
  font-size: 12px;
}
.vw-grid2 {
  gap: 14px;
}
.vw-item {
  padding: 10px 9px;
  margin: 0 -9px;
}
.vw-item:hover {
  background: var(--vm-surface-2);
}
.vw-item-title {
  font-size: 13.5px;
  font-weight: 500;
}
.vw-item-title.sentence {
  font-size: 13.5px;
  line-height: 1.6;
}
.vw-item-sub {
  font-size: 12.5px;
  color: var(--vm-ink-3);
}
.vw-empty {
  font-size: 12.5px;
  color: var(--vm-ink-3);
}
.vw-nb-chip {
  height: 30px;
  padding: 0 10px;
  font-size: 12px;
  background: var(--vm-surface-2);
  border-radius: 8px;
}
.vw-record-stats strong {
  font-family: var(--vm-display);
  font-size: 20px;
  font-weight: 500;
}
.vw-record-stats span {
  font-size: 11.5px;
  color: var(--vm-ink-3);
}
.vw-record-row {
  padding: 8px 0;
  font-size: 12.5px;
}
.vw-record-meta {
  font-size: 11.5px;
}
.vw-foot {
  padding: 16px 30px;
  border-top-color: var(--vm-line);
  background: var(--vm-surface);
}
.vw-foot .btn-quiet {
  font-size: 14px;
}
.vw-foot .el-button {
  min-height: 40px;
  font-size: 14px;
}
.vw-saved {
  font-size: 11px;
}
.vw-danger .text-link.danger {
  font-size: 12.5px;
}
@media (max-width: 680px) {
  .vw-head {
    padding: 22px 20px 18px;
  }
  .vw-word {
    font-size: 27px;
  }
  .vw-scroll {
    padding: 0 20px;
  }
  .vw-foot {
    padding: 14px 20px;
  }
  .vw-grid2 {
    grid-template-columns: 1fr;
  }
}



/* ===== V0.4 neutral light / dark ===== */
.vw-head { background: var(--vm-surface); }
.vw-word { font-weight: 650; letter-spacing: -0.03em; }
.vw-item:hover { background: var(--vm-surface-2); }
.vw-foot { background: var(--vm-surface); }



/* ===== V0.5 Apple ===== */
.vw-head { background: var(--vm-surface); }
.vw-word { font-weight: 700; letter-spacing: -0.04em; }
.vw-item { border-radius: 10px; }
.vw-item:hover { background: var(--vm-control-bg); }
.vw-foot { background: var(--vm-surface); }

/* ===== V0.9 six-level proficiency ===== */
.vw-level-pill {
  display: inline-flex;
  align-items: center;
  height: 23px;
  padding: 0 9px;
  border-radius: 99px;
  border: 1px solid var(--prof-line, var(--vm-line));
  background: var(--prof-bg, var(--vm-surface-2));
  color: var(--prof-ink, var(--vm-ink-2));
  font-size: 10.5px;
  font-weight: 650;
  letter-spacing: 0.01em;
}
.vw-level-pill.level-0,
.vw-proficiency.level-0 {
  --prof-bg: var(--vw-prof-l0-bg);
  --prof-ink: var(--vw-prof-l0-ink);
  --prof-line: var(--vw-prof-l0-line);
}
.vw-level-pill.level-1,
.vw-proficiency.level-1 {
  --prof-bg: var(--vw-prof-l1-bg);
  --prof-ink: var(--vw-prof-l1-ink);
  --prof-line: var(--vw-prof-l1-line);
}
.vw-level-pill.level-2,
.vw-proficiency.level-2 {
  --prof-bg: var(--vw-prof-l2-bg);
  --prof-ink: var(--vw-prof-l2-ink);
  --prof-line: var(--vw-prof-l2-line);
}
.vw-level-pill.level-3,
.vw-proficiency.level-3 {
  --prof-bg: var(--vw-prof-l3-bg);
  --prof-ink: var(--vw-prof-l3-ink);
  --prof-line: var(--vw-prof-l3-line);
}
.vw-level-pill.level-4,
.vw-proficiency.level-4 {
  --prof-bg: var(--vw-prof-l4-bg);
  --prof-ink: var(--vw-prof-l4-ink);
  --prof-line: var(--vw-prof-l4-line);
}
.vw-level-pill.level-5,
.vw-proficiency.level-5 {
  --prof-bg: var(--vw-prof-l5-bg);
  --prof-ink: var(--vw-prof-l5-ink);
  --prof-line: var(--vw-prof-l5-line);
}
.vw-proficiency {
  margin: 16px 24px 0;
  padding: 14px 16px;
  border: 1px solid var(--prof-line);
  border-radius: 16px;
  background: var(--prof-bg);
  color: var(--prof-ink);
}
.vw-prof-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.vw-prof-title {
  display: flex;
  align-items: baseline;
  gap: 10px;
}
.vw-prof-level {
  font-size: 12px;
  font-weight: 700;
}
.vw-prof-score strong {
  font-size: 20px;
  font-weight: 750;
  letter-spacing: -0.03em;
}
.vw-prof-score em {
  margin-left: 2px;
  font-size: 9.5px;
  font-style: normal;
  opacity: 0.6;
}
.vw-prof-next {
  font-size: 10px;
  opacity: 0.72;
}
.vw-prof-bar {
  height: 4px;
  margin: 11px 0 13px;
  overflow: hidden;
  border-radius: 99px;
  background: color-mix(in srgb, var(--prof-ink) 16%, transparent);
}
.vw-prof-bar span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: currentColor;
  transition: width 220ms ease;
}
.vw-prof-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 12px;
}
.vw-prof-grid div {
  min-width: 0;
}
.vw-prof-grid span {
  display: block;
  margin-bottom: 3px;
  font-size: 9.5px;
  opacity: 0.62;
}
.vw-prof-grid strong {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 11px;
  font-weight: 650;
}
.vw-prof-note {
  margin: 12px 0 0;
  font-size: 9.5px;
  opacity: 0.62;
}
.vw-readonly {
  min-height: 32px;
  padding: 8px 11px;
  border-radius: 8px;
  background: var(--vm-surface-2);
  color: var(--vm-ink-3);
  font-size: 12px;
}
@media (max-width: 640px) {
  .vw-proficiency {
    margin: 14px 16px 0;
  }
  .vw-prof-grid {
    grid-template-columns: 1fr 1fr;
    gap: 10px;
  }
}
</style>
