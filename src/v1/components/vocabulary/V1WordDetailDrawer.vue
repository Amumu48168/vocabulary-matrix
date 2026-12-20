<template>
  <Teleport v-if="modelValue" to=".v1-root">
    <aside class="v1-drawer v1-word-drawer v1-word-detail-drawer v1-a514-inline-detail" aria-label="词汇详情" @keydown.esc.stop="closeDetailOnEscape">
      <div class="el-drawer__body">
    <div v-if="word" class="v1-drawer-inner v1-word-detail">
      <header class="v1-drawer-head">
        <div>
          <div class="v1-page-kicker">词汇详情</div>
          <h2>{{ word.term }}</h2>
          <p>{{ store.displayPartOfSpeech(word) }} · {{ activePronunciations[0]?.label ?? '发音数据（模拟）' }}</p>
          <span v-if="word.mastered" class="v1-mastered-badge">已掌握 · 五级熟练度之外</span>
        </div>
        <button ref="closeButton" type="button" class="v1-icon-button" aria-label="关闭词汇详情" @click="$emit('update:modelValue', false)">
          <el-icon><Close /></el-icon>
        </button>
      </header>

      <div class="v1-detail-toolbar">
        <V1ProficiencyMark :level="word.proficiency" :score="word.score" />
        <span class="v1-detail-date">添加于 {{ formatDate(word.addedAt) }}</span>
        <span class="v1-detail-toolbar-spacer"></span>
        <button type="button" class="v1-button v1-button--danger-ghost" @click="deleteWord">删除词汇</button>
      </div>

      <section class="v1-detail-section">
        <div class="v1-detail-section-head"><h3>所属单词本</h3></div>
        <div v-if="notebookRefs.length" class="v1-notebook-tags">
          <span v-for="notebook in notebookRefs" :key="notebook.id" class="v1-notebook-tag">{{ notebook.name }}</span>
        </div>
        <p v-else class="v1-empty-detail">暂未加入单词本；同一个词汇可以加入多个单词本。</p>
      </section>

      <section class="v1-detail-section" data-section="definitions">
        <div class="v1-detail-section-head">
          <h3>释义 <span>{{ activeDefinitions.length }}</span></h3>
          <button type="button" class="v1-text-button" @click="openDefinitionDialog()">添加释义</button>
        </div>
        <div v-if="activeDefinitions.length" class="v1-definition-list">
          <article
            v-for="(definition, index) in activeDefinitions"
            :key="definition.id"
            class="v1-definition-item"
            :class="{ 'is-primary': index === 0, 'is-expanded': expandedDefinitionId === definition.id }"
          >
            <button
              type="button"
              class="v1-definition-summary"
              :aria-expanded="expandedDefinitionId === definition.id"
              @click="toggleDefinition(definition.id)"
            >
              <span class="v1-definition-index">{{ index + 1 }}</span>
              <span class="v1-definition-summary-text">{{ definition.partOfSpeech ? `${definition.partOfSpeech} · ` : "" }}{{ definition.text }}</span>
              <span class="v1-definition-badges">
                <span v-if="definition.isSystem" class="v1-definition-badge system">系统原文</span>
                <span v-else class="v1-definition-badge">手动</span>
                <span v-if="index === 0" class="v1-definition-badge first">首条有效</span>
              </span>
            </button>
            <div v-show="expandedDefinitionId === definition.id" class="v1-definition-body">
              <span class="v1-definition-pos">词性：{{ definition.partOfSpeech ?? (definition.partOfSpeech === undefined ? "历史词级记录，未分配" : "未填写") }}</span>
              <p class="v1-definition-text">{{ definition.text }}</p>
              <span class="v1-definition-source">
                {{ definition.source }}<template v-if="definition.sourceSnapshot"> · 来源快照：{{ definition.sourceSnapshot }}</template>
              </span>
              <div class="v1-detail-actions">
                <button type="button" class="v1-text-button" :disabled="index === 0" aria-label="上移释义" @click="store.reorderDefinition(word.id, definition.id, -1)">↑</button>
                <button type="button" class="v1-text-button" :disabled="index === activeDefinitions.length - 1" aria-label="下移释义" @click="store.reorderDefinition(word.id, definition.id, 1)">↓</button>
                <button v-if="!definition.isSystem" type="button" class="v1-text-button" @click="openDefinitionDialog(definition.id)">编辑</button>
                <button type="button" class="v1-text-button" @click="copyDefinition(definition)">{{ definition.isSystem ? '复制编辑' : '复制' }}</button>
                <button type="button" class="v1-text-button danger" @click="removeDefinition(definition.id)">删除</button>
              </div>
            </div>
          </article>
        </div>
        <p v-else class="v1-empty-detail">暂无有效释义；空释义词汇不可进入学习队列。</p>
      </section>

      <section class="v1-detail-section">
        <div class="v1-detail-section-head">
          <h3>短语 <span>{{ activePhrases.length }}</span></h3>
          <button type="button" class="v1-text-button" @click="openPhraseDialog()">添加短语</button>
        </div>
        <ul v-if="activePhrases.length" class="v1-child-list">
          <li v-for="phrase in activePhrases" :key="phrase.id">
            <div><strong>{{ phrase.phrase }}</strong><span>{{ phrase.meaning }}</span></div>
            <div class="v1-detail-actions">
              <button type="button" class="v1-text-button" @click="openPhraseDialog(phrase)">编辑</button>
              <button type="button" class="v1-text-button danger" @click="removePhrase(phrase.id)">删除</button>
            </div>
          </li>
        </ul>
        <p v-else class="v1-empty-detail">暂无短语。</p>
      </section>

      <section class="v1-detail-section">
        <div class="v1-detail-section-head">
          <h3>例句 <span>{{ activeExamples.length }}</span></h3>
          <button type="button" class="v1-text-button" @click="openExampleDialog()">添加例句</button>
        </div>
        <ul v-if="activeExamples.length" class="v1-child-list">
          <li v-for="example in activeExamples" :key="example.id">
            <div><strong>{{ example.sentence }}</strong><span>{{ example.translation }}</span></div>
            <div class="v1-detail-actions">
              <button type="button" class="v1-text-button" @click="openExampleDialog(example)">编辑</button>
              <button type="button" class="v1-text-button danger" @click="removeExample(example.id)">删除</button>
            </div>
          </li>
        </ul>
        <p v-else class="v1-empty-detail">暂无例句。</p>
      </section>

      <section class="v1-detail-section" data-section="notes">
        <div class="v1-detail-section-head">
          <h3>分类笔记 <span>{{ activeNotes.length }}</span></h3>
          <button type="button" class="v1-text-button" @click="openNoteDialog()">添加笔记</button>
        </div>
        <ul v-if="activeNotes.length" class="v1-child-list">
          <li v-for="note in activeNotes" :key="note.id">
            <div>
              <span class="v1-note-category">{{ note.category }}</span>
              <strong>{{ note.content }}</strong>
            </div>
            <div class="v1-detail-actions">
              <button type="button" class="v1-text-button" @click="openNoteDialog(note)">编辑</button>
              <button type="button" class="v1-text-button danger" @click="removeNote(note.id)">删除</button>
            </div>
          </li>
        </ul>
        <p v-else class="v1-empty-detail">暂无分类笔记。</p>
      </section>

      <section class="v1-detail-section" data-section="pronunciations">
        <div class="v1-detail-section-head">
          <h3>发音管理 <span>{{ activePronunciations.length }}</span></h3>
          <button type="button" class="v1-text-button" @click="openPronunciationDialog">添加模拟发音</button>
        </div>
        <ul v-if="activePronunciations.length" class="v1-child-list">
          <li v-for="pronunciation in activePronunciations" :key="pronunciation.id">
            <div>
              <strong>{{ pronunciation.label }}</strong>
              <span>{{ pronunciation.source }} · 不连接真实音频服务</span>
            </div>
            <div class="v1-detail-actions">
              <button type="button" class="v1-text-button danger" @click="removePronunciation(pronunciation.id)">删除</button>
            </div>
          </li>
        </ul>
        <p v-else class="v1-empty-detail">暂无发音数据；本原型不连接真实词典或音频服务，也不伪造音标。</p>
      </section>

      <section class="v1-detail-section">
        <div class="v1-detail-section-head"><h3>来源 <span>{{ word.sources.length }}</span></h3></div>
        <details v-if="word.sources.length" class="v1-source-list">
          <summary>展开来源链</summary>
          <article v-for="source in word.sources" :key="source.id" class="v1-source-item">
            <strong>{{ source.title }}</strong>
            <span>{{ source.location }}</span>
            <p>{{ source.excerpt }}</p>
            <RouterLink
              v-if="source.documentId && !source.documentDeleted"
              class="v1-text-button"
              :to="sourceRoute(source)"
            >跳到原文位置</RouterLink>
            <span v-else-if="source.documentId" class="v1-history-deleted">原文已删除，来源快照保留</span>
            <span v-else class="v1-drawer-note">历史模拟来源，无阅读器位置</span>
          </article>
        </details>
        <p v-else class="v1-empty-detail">暂无来源记录。</p>
      </section>

      <section class="v1-detail-section">
        <div class="v1-detail-section-head"><h3>子内容回收 <span>{{ childTrash.length }}</span></h3></div>
        <ul v-if="childTrash.length" class="v1-child-trash-list">
          <li v-for="item in childTrash" :key="`${item.kind}-${item.id}`">
            <div>
              <span class="v1-child-kind">{{ kindLabel(item.kind) }}</span>
              <strong>{{ item.label }}</strong>
              <span>{{ item.detail }} · 父级有效时才可恢复</span>
            </div>
            <div class="v1-detail-actions">
              <button type="button" class="v1-text-button" @click="restoreChildItem(item)">恢复</button>
              <button type="button" class="v1-text-button danger" @click="permanentDeleteChildItem(item)">永久删除</button>
            </div>
          </li>
        </ul>
        <p v-else class="v1-empty-detail">该词汇没有子内容回收项。</p>
      </section>

      <p class="v1-drawer-note">
        {{ server ? '文档来源可返回原文，发音暂未接入。' : '模拟数据 · 系统释义原文只读；文档来源可跳到模拟阅读器；发音与笔记不连接真实服务。' }}
      </p>
    </div>

    <el-dialog append-to-body v-model="definitionDialog" :title="definitionTitle" width="520px" class="v1-dialog">
      <p v-if="copyFromSnapshot" class="v1-dialog-hint">
        正在复制系统原文。保存后会新增一条手动释义，原系统释义和来源快照保持不变。
      </p>
      <p v-if="copyFromSnapshot" class="v1-source-snapshot">原始来源快照：{{ copyFromSnapshot }}</p>
      <label class="v1-form-row">
        <span>词性（可选）</span>
        <input v-model="definitionPosDraft" aria-label="释义词性" placeholder="例如 n. / v." />
      </label>
      <label class="v1-form-row">
        <span>释义</span>
        <textarea v-model="definitionDraft" rows="4" placeholder="释义文本（模拟）" />
      </label>
      <p v-if="definitionError" class="v1-form-error">{{ definitionError }}</p>
      <template #footer>
        <button type="button" class="v1-button v1-button--ghost" @click="definitionDialog = false">取消</button>
        <button type="button" class="v1-button v1-button--primary" @click="saveDefinition">
          {{ server ? '保存' : copyFromId ? '复制并保存（模拟）' : '保存（模拟）' }}
        </button>
      </template>
    </el-dialog>

    <el-dialog append-to-body v-model="phraseDialog" :title="phraseEditId ? '编辑短语' : '添加短语'" width="500px" class="v1-dialog">
      <div class="v1-form">
        <label class="v1-form-row"><span>短语</span><input v-model="phraseDraft" placeholder="例如 resilient economy" /></label>
        <label class="v1-form-row"><span>中文</span><input v-model="phraseMeaningDraft" placeholder="短语中文（模拟）" /></label>
      </div>
      <template #footer>
        <button type="button" class="v1-button v1-button--ghost" @click="phraseDialog = false">取消</button>
        <button type="button" class="v1-button v1-button--primary" @click="savePhrase">{{ server ? '保存' : '保存（模拟）' }}</button>
      </template>
    </el-dialog>

    <el-dialog append-to-body v-model="exampleDialog" :title="exampleEditId ? '编辑例句' : '添加例句'" width="520px" class="v1-dialog">
      <div class="v1-form">
        <label class="v1-form-row"><span>例句</span><textarea v-model="exampleDraft" rows="3" placeholder="English sentence" /></label>
        <label class="v1-form-row"><span>中文</span><input v-model="exampleMeaningDraft" placeholder="例句翻译（模拟）" /></label>
      </div>
      <template #footer>
        <button type="button" class="v1-button v1-button--ghost" @click="exampleDialog = false">取消</button>
        <button type="button" class="v1-button v1-button--primary" @click="saveExample">{{ server ? '保存' : '保存（模拟）' }}</button>
      </template>
    </el-dialog>

    <el-dialog append-to-body v-model="noteDialog" :title="noteEditId ? '编辑笔记' : '添加笔记'" width="500px" class="v1-dialog">
      <div class="v1-form">
        <label class="v1-form-row">
          <span>分类</span>
          <select v-model="noteCategoryDraft">
            <option v-for="category in NOTE_CATEGORIES" :key="category" :value="category">{{ category }}</option>
          </select>
        </label>
        <label class="v1-form-row"><span>内容</span><textarea v-model="noteContentDraft" rows="4" placeholder="记录个人笔记（模拟）" /></label>
      </div>
      <template #footer>
        <button type="button" class="v1-button v1-button--ghost" @click="noteDialog = false">取消</button>
        <button type="button" class="v1-button v1-button--primary" @click="saveNoteItem">{{ server ? '保存' : '保存（模拟）' }}</button>
      </template>
    </el-dialog>

    <el-dialog append-to-body v-model="pronunciationDialog" title="添加模拟发音" width="500px" class="v1-dialog">
      <p class="v1-dialog-hint">不接入真实音频服务；条目只保存描述，不伪造音标。</p>
      <label class="v1-form-row"><span>标签</span><input v-model="pronunciationDraft" placeholder="例如：模拟美式发音（正常速度 1.0x，无音频）" /></label>
      <template #footer>
        <button type="button" class="v1-button v1-button--ghost" @click="pronunciationDialog = false">取消</button>
        <button type="button" class="v1-button v1-button--primary" @click="savePronunciation">{{ server ? '保存' : '保存（模拟）' }}</button>
      </template>
    </el-dialog>
      </div>
    </aside>
  </Teleport>
</template>

<script setup lang="ts">
import { useConnection } from '@/v1/api/connection'
const server = useConnection()
import { computed, nextTick, ref, watch } from 'vue'
import { Close } from '@element-plus/icons-vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useV1LibraryStore } from '@/v1/stores/library'
import type {
  V1ChildItem,
  V1Definition,
  V1Example,
  V1Note,
  V1NoteCategory,
  V1Phrase,
} from '@/v1/types'
import V1ProficiencyMark from '@/v1/components/common/V1ProficiencyMark.vue'

const props = defineProps<{ modelValue: boolean; wordId: string }>()
const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  changed: []
}>()

const closeButton = ref<HTMLButtonElement | null>(null)
let returnFocus: HTMLElement | null = null
watch(() => props.modelValue, async (open) => {
  if (open) {
    returnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
    await nextTick()
    if (props.modelValue) closeButton.value?.focus({ preventScroll: true })
  } else {
    await nextTick()
    if (!props.modelValue && returnFocus?.isConnected) returnFocus.focus({ preventScroll: true })
    returnFocus = null
  }
})

function closeDetailOnEscape(): void {
  if (!definitionDialog.value && !phraseDialog.value && !exampleDialog.value && !noteDialog.value && !pronunciationDialog.value) emit('update:modelValue', false)
}

const NOTE_CATEGORIES: V1NoteCategory[] = ['用法', '辨析', '记忆', '来源']

function formatDate(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return `${date.getFullYear()}/${String(date.getMonth() + 1).padStart(2, '0')}/${String(date.getDate()).padStart(2, '0')}`
}
const store = useV1LibraryStore()
const word = computed(() => (props.wordId ? store.getWord(props.wordId) : undefined))
const activeDefinitions = computed(() => (word.value ? store.activeDefinitions(word.value) : []))
const activePhrases = computed(() => (word.value ? store.activePhrases(word.value) : []))
const activeExamples = computed(() => (word.value ? store.activeExamples(word.value) : []))
const activeNotes = computed(() => (word.value ? store.activeNotes(word.value) : []))
const activePronunciations = computed(() => (word.value ? store.activePronunciations(word.value) : []))
const childTrash = computed(() => (word.value ? store.childTrash(word.value.id) : []))
const notebookRefs = computed(() => (word.value ? store.activeNotebookRefs(word.value) : []))

const expandedDefinitionId = ref('')
const definitionDialog = ref(false)
const definitionDraft = ref('')
const definitionPosDraft = ref('')
const definitionOriginalPos = ref<string | null | undefined>(null)
function pendingDefinitionPos(): string | null | undefined {
  return !definitionPosDraft.value.trim() && definitionOriginalPos.value === undefined ? undefined : definitionPosDraft.value.trim() || null
}
const definitionEditId = ref('')
const copyFromId = ref('')
const copyFromSnapshot = ref('')
const definitionError = ref('')
const phraseDialog = ref(false)
const phraseEditId = ref('')
const phraseDraft = ref('')
const phraseMeaningDraft = ref('')
const exampleDialog = ref(false)
const exampleEditId = ref('')
const exampleDraft = ref('')
const exampleMeaningDraft = ref('')
const noteDialog = ref(false)
const noteEditId = ref('')
const noteCategoryDraft = ref<V1NoteCategory>('用法')
const noteContentDraft = ref('')
const pronunciationDialog = ref(false)
const pronunciationDraft = ref('')

const definitionTitle = computed(() => {
  if (copyFromId.value) return '复制系统释义并编辑'
  return definitionEditId.value ? '编辑释义' : '添加释义'
})

watch(
  () => [props.modelValue, props.wordId],
  () => {
    expandedDefinitionId.value = activeDefinitions.value[0]?.id ?? ''
    definitionError.value = ''
    copyFromId.value = ''
    copyFromSnapshot.value = ''
  },
  { immediate: true },
)

function toggleDefinition(id: string): void {
  expandedDefinitionId.value = expandedDefinitionId.value === id ? '' : id
}

function openDefinitionDialog(id?: string): void {
  definitionEditId.value = id ?? ''
  copyFromId.value = ''
  copyFromSnapshot.value = ''
  definitionError.value = ''
  const original = id ? activeDefinitions.value.find((item) => item.id === id) : undefined
  definitionDraft.value = original?.text ?? ''
  definitionOriginalPos.value = original ? original.partOfSpeech : null
  definitionPosDraft.value = original?.partOfSpeech ?? ''
  definitionDialog.value = true
}

function copyDefinition(definition: V1Definition): void {
  definitionEditId.value = ''
  copyFromId.value = definition.id
  copyFromSnapshot.value = definition.sourceSnapshot
  definitionError.value = ''
  definitionDraft.value = definition.text
  definitionOriginalPos.value = definition.partOfSpeech
  definitionPosDraft.value = definition.partOfSpeech ?? ''
  definitionDialog.value = true
}

async function saveDefinition(): Promise<void> {
  if (!word.value || !definitionDraft.value.trim()) return
  definitionError.value = ''
  if (server) {
    if (await server.changeEntry(word.value.id,'definitions',definitionEditId.value,definitionDraft.value,pendingDefinitionPos() ?? '')) {
      definitionDialog.value=false
      emit('changed')
    }
    return
  }
  let targetId = ''
  if (copyFromId.value) {
    const created = store.copyDefinition(word.value.id, copyFromId.value, definitionDraft.value, pendingDefinitionPos())
    if (!created) {
      definitionError.value = '系统原文复制失败，请重新打开详情'
      return
    }
    targetId = created.id
  } else if (definitionEditId.value) {
    const outcome = store.updateDefinition(word.value.id, definitionEditId.value, definitionDraft.value, pendingDefinitionPos())
    if (outcome.result === 'protected') {
      definitionError.value = '系统释义原文只读，不能直接编辑；请使用复制编辑'
      return
    }
    if (outcome.result === 'missing') {
      definitionError.value = '释义不存在或已被删除'
      return
    }
    targetId = definitionEditId.value
  } else {
    const created = store.addDefinition(word.value.id, definitionDraft.value, pendingDefinitionPos() ?? null)
    if (!created) {
      definitionError.value = '释义保存失败，请重试'
      return
    }
    targetId = created.id
  }
  expandedDefinitionId.value = targetId
  definitionDialog.value = false
  emit('changed')
}

async function removeDefinition(id: string): Promise<void> {
  if (!word.value) return
  try {
    await ElMessageBox.confirm('删除释义后，关联短语/例句会保留并解除关联。确认删除？', '删除释义', {
      type: 'warning',
      confirmButtonText: '删除',
      cancelButtonText: '取消',
    })
  } catch {
    return
  }
  store.softDeleteDefinition(word.value.id, id)
  expandedDefinitionId.value = activeDefinitions.value[0]?.id ?? ''
  emit('changed')
}

function openPhraseDialog(phrase?: V1Phrase): void {
  phraseEditId.value = phrase?.id ?? ''
  phraseDraft.value = phrase?.phrase ?? ''
  phraseMeaningDraft.value = phrase?.meaning ?? ''
  phraseDialog.value = true
}

function savePhrase(): void {
  if (!word.value || !phraseDraft.value.trim()) return
  if (server) {
    void server.changeEntry(word.value.id,'phrases',phraseEditId.value,phraseDraft.value,phraseMeaningDraft.value)
      .then(ok=>{if(ok){phraseDialog.value=false;emit('changed')}})
    return
  }
  if (phraseEditId.value) store.updatePhrase(word.value.id, phraseEditId.value, phraseDraft.value, phraseMeaningDraft.value)
  else store.addPhrase(word.value.id, phraseDraft.value, phraseMeaningDraft.value, activeDefinitions.value[0]?.id ?? null)
  phraseDialog.value = false
  emit('changed')
}

function openExampleDialog(example?: V1Example): void {
  exampleEditId.value = example?.id ?? ''
  exampleDraft.value = example?.sentence ?? ''
  exampleMeaningDraft.value = example?.translation ?? ''
  exampleDialog.value = true
}

function saveExample(): void {
  if (!word.value || !exampleDraft.value.trim()) return
  if (server) {
    void server.changeEntry(word.value.id,'examples',exampleEditId.value,exampleDraft.value,exampleMeaningDraft.value)
      .then(ok=>{if(ok){exampleDialog.value=false;emit('changed')}})
    return
  }
  if (exampleEditId.value) store.updateExample(word.value.id, exampleEditId.value, exampleDraft.value, exampleMeaningDraft.value)
  else store.addExample(word.value.id, exampleDraft.value, exampleMeaningDraft.value, activeDefinitions.value[0]?.id ?? null)
  exampleDialog.value = false
  emit('changed')
}

async function removePhrase(id: string): Promise<void> {
  if (!word.value) return
  try {
    await ElMessageBox.confirm('确认删除这条短语？', '删除短语', { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' })
  } catch {
    return
  }
  store.softDeletePhrase(word.value.id, id)
  emit('changed')
}

async function removeExample(id: string): Promise<void> {
  if (!word.value) return
  try {
    await ElMessageBox.confirm('确认删除这条例句？', '删除例句', { type: 'warning', confirmButtonText: '删除', cancelButtonText: '取消' })
  } catch {
    return
  }
  store.softDeleteExample(word.value.id, id)
  emit('changed')
}

function openNoteDialog(note?: V1Note): void {
  noteEditId.value = note?.id ?? ''
  noteCategoryDraft.value = note?.category ?? '用法'
  noteContentDraft.value = note?.content ?? ''
  noteDialog.value = true
}

function saveNoteItem(): void {
  if (!word.value || !noteContentDraft.value.trim()) return
  if (server) {
    void server.changeEntry(word.value.id,'notes',noteEditId.value,noteContentDraft.value,noteCategoryDraft.value)
      .then(ok=>{if(ok){noteDialog.value=false;emit('changed')}})
    return
  }
  if (noteEditId.value) {
    store.updateNoteItem(word.value.id, noteEditId.value, noteCategoryDraft.value, noteContentDraft.value)
  } else {
    store.addNote(word.value.id, noteCategoryDraft.value, noteContentDraft.value)
  }
  noteDialog.value = false
  emit('changed')
  ElMessage.success('模拟笔记已保存')
}

async function removeNote(id: string): Promise<void> {
  if (!word.value) return
  try {
    await ElMessageBox.confirm('笔记会进入子内容回收站。确认删除？', '删除笔记', {
      type: 'warning',
      confirmButtonText: '删除',
      cancelButtonText: '取消',
    })
  } catch {
    return
  }
  store.softDeleteNote(word.value.id, id)
  emit('changed')
}

function openPronunciationDialog(): void {
  pronunciationDraft.value = ''
  pronunciationDialog.value = true
}

function savePronunciation(): void {
  if (!word.value || !pronunciationDraft.value.trim()) return
  store.addPronunciation(word.value.id, pronunciationDraft.value)
  pronunciationDialog.value = false
  emit('changed')
  ElMessage.success('模拟发音条目已添加；不会播放真实音频')
}

async function removePronunciation(id: string): Promise<void> {
  if (!word.value) return
  try {
    await ElMessageBox.confirm('发音条目会进入子内容回收站。确认删除？', '删除发音条目', {
      type: 'warning',
      confirmButtonText: '删除',
      cancelButtonText: '取消',
    })
  } catch {
    return
  }
  store.softDeletePronunciation(word.value.id, id)
  emit('changed')
}

function kindLabel(kind: V1ChildItem['kind']): string {
  return {
    definition: '释义',
    phrase: '短语',
    example: '例句',
    note: '笔记',
    pronunciation: '发音',
  }[kind]
}

function restoreChildItem(item: V1ChildItem): void {
  if (!word.value || word.value.deletedAt) {
    ElMessage.warning('父级词汇已失效，不能恢复子内容')
    return
  }
  const result = store.restoreChild(word.value.id, item.kind, item.id)
  if (result.result === 'restored') {
    ElMessage.success('子内容已恢复（模拟）')
  } else if (result.result === 'parent-deleted') {
    ElMessage.warning('父级词汇已删除，不能恢复子内容')
  } else if (result.result === 'parent-missing') {
    ElMessage.error('父级词汇不存在，不能恢复子内容')
  } else if (result.result === 'child-missing') {
    ElMessage.error('子内容不存在，不能恢复')
  } else if (result.result === 'child-active') {
    ElMessage.info('子内容已经是有效状态')
  }
  emit('changed')
}

async function permanentDeleteChildItem(item: V1ChildItem): Promise<void> {
  if (!word.value) return
  try {
    await ElMessageBox.confirm('永久删除后不可恢复。确认继续？', '永久删除', {
      type: 'error',
      confirmButtonText: '永久删除',
      cancelButtonText: '取消',
    })
  } catch {
    return
  }
  store.permanentDeleteChild(word.value.id, item.kind, item.id)
  emit('changed')
}

function sourceRoute(source: {
  documentId?: string
  candidateId?: string
  pageIndex?: number
  startOffset?: number
  occurrences?: Array<{ occurrenceId: string; pageIndex: number; startOffset: number }>
}): string {
  const query = new URLSearchParams({ source: '1' })
  if (source.candidateId) query.set('candidate', source.candidateId)
  if (source.pageIndex !== undefined) query.set('page', String(source.pageIndex))
  if (source.startOffset !== undefined) query.set('offset', String(source.startOffset))
  const first = source.occurrences?.find(
    (occurrence) => occurrence.pageIndex === source.pageIndex && occurrence.startOffset === source.startOffset,
  ) ?? source.occurrences?.[0]
  if (first) query.set('occurrence', first.occurrenceId)
  return `/v1/documents/${source.documentId}/reader?${query.toString()}`
}

async function deleteWord(): Promise<void> {
  if (!word.value) return
  try {
    await ElMessageBox.confirm('词汇会进入回收站，关联单词本不会删除词汇本身。确认删除？', '删除词汇', {
      type: 'warning',
      confirmButtonText: '删除',
      cancelButtonText: '取消',
    })
  } catch {
    return
  }
  store.softDeleteWord(word.value.id)
  emit('changed')
  emit('update:modelValue', false)
}
</script>
