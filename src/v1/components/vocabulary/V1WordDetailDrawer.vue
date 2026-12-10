<template>
  <el-drawer
    :model-value="modelValue"
    :with-header="false"
    size="480px"
    direction="rtl"
    class="v1-drawer v1-word-drawer v1-word-detail-drawer"
    @update:model-value="(value: boolean) => $emit('update:modelValue', value)"
  >
    <div v-if="word" class="v1-drawer-inner v1-word-detail">
      <header class="v1-drawer-head">
        <div>
          <div class="v1-page-kicker">词汇详情 · IA-V05</div>
          <h2>{{ word.term }}</h2>
          <p>{{ word.partOfSpeech }} · {{ word.pronunciation }}</p>
          <span v-if="word.mastered" class="v1-mastered-badge">已掌握 · 五级熟练度之外</span>
        </div>
        <button type="button" class="v1-icon-button" aria-label="关闭词汇详情" @click="$emit('update:modelValue', false)">
          <el-icon><Close /></el-icon>
        </button>
      </header>

      <div class="v1-detail-toolbar">
        <V1ProficiencyMark :level="word.proficiency" :score="word.score" />
        <span class="v1-detail-toolbar-spacer"></span>
        <button type="button" class="v1-button v1-button--danger-ghost" @click="deleteWord">删除词汇</button>
      </div>

      <section class="v1-detail-section">
        <div class="v1-detail-section-head"><h3>所属笔记本</h3></div>
        <div v-if="notebookRefs.length" class="v1-notebook-tags">
          <span v-for="notebook in notebookRefs" :key="notebook.id" class="v1-notebook-tag">{{ notebook.name }}</span>
        </div>
        <p v-else class="v1-empty-detail">暂未加入笔记本；同一个词汇可以加入多个笔记本。</p>
      </section>

      <section class="v1-detail-section">
        <div class="v1-detail-section-head">
          <h3>释义 <span>{{ activeDefinitions.length }}</span></h3>
          <button type="button" class="v1-text-button" @click="openDefinitionDialog()">添加释义</button>
        </div>
        <div v-if="activeDefinitions.length" class="v1-definition-list">
          <article
            v-for="(definition, index) in activeDefinitions"
            :key="definition.id"
            class="v1-definition-item"
            :class="{ 'is-primary': index === 0 }"
          >
            <div class="v1-definition-index">{{ index + 1 }}</div>
            <div class="v1-definition-main">
              <p>{{ definition.text }}</p>
              <span>{{ definition.source }} · {{ index === 0 ? '第一条有效释义' : '补充释义' }}</span>
            </div>
            <div class="v1-detail-actions">
              <button type="button" class="v1-text-button" :disabled="index === 0" aria-label="上移释义" @click="store.reorderDefinition(word.id, definition.id, -1)">↑</button>
              <button type="button" class="v1-text-button" :disabled="index === activeDefinitions.length - 1" aria-label="下移释义" @click="store.reorderDefinition(word.id, definition.id, 1)">↓</button>
              <button type="button" class="v1-text-button" @click="openDefinitionDialog(definition.id)">编辑</button>
              <button type="button" class="v1-text-button" @click="copyDefinition(definition)">复制编辑</button>
              <button type="button" class="v1-text-button danger" @click="removeDefinition(definition.id)">删除</button>
            </div>
          </article>
        </div>
        <p v-else class="v1-empty-detail">暂无有效释义；空释义词汇不可进入学习队列。</p>
      </section>

      <section class="v1-detail-section">
        <div class="v1-detail-section-head">
          <h3>短语 <span>{{ activePhrases.length }}</span></h3>
          <button type="button" class="v1-text-button" @click="openPhraseDialog">添加短语</button>
        </div>
        <ul v-if="activePhrases.length" class="v1-child-list">
          <li v-for="phrase in activePhrases" :key="phrase.id">
            <div><strong>{{ phrase.phrase }}</strong><span>{{ phrase.meaning }}</span></div>
            <button type="button" class="v1-text-button danger" @click="removePhrase(phrase.id)">删除</button>
          </li>
        </ul>
        <p v-else class="v1-empty-detail">暂无短语。</p>
      </section>

      <section class="v1-detail-section">
        <div class="v1-detail-section-head">
          <h3>例句 <span>{{ activeExamples.length }}</span></h3>
          <button type="button" class="v1-text-button" @click="openExampleDialog">添加例句</button>
        </div>
        <ul v-if="activeExamples.length" class="v1-child-list">
          <li v-for="example in activeExamples" :key="example.id">
            <div><strong>{{ example.sentence }}</strong><span>{{ example.translation }}</span></div>
            <button type="button" class="v1-text-button danger" @click="removeExample(example.id)">删除</button>
          </li>
        </ul>
        <p v-else class="v1-empty-detail">暂无例句。</p>
      </section>

      <section class="v1-detail-section">
        <div class="v1-detail-section-head"><h3>笔记</h3></div>
        <textarea v-model="noteDraft" class="v1-note-input" rows="3" placeholder="记录个人笔记（模拟保存）" />
        <div class="v1-note-actions">
          <span v-if="noteDirty" class="v1-form-error">未保存</span>
          <button type="button" class="v1-button v1-button--secondary" :disabled="!noteDirty" @click="saveNote">保存笔记（模拟）</button>
        </div>
      </section>

      <section class="v1-detail-section">
        <div class="v1-detail-section-head"><h3>来源 <span>{{ word.sources.length }}</span></h3></div>
        <details v-if="word.sources.length" class="v1-source-list">
          <summary>展开来源链</summary>
          <article v-for="source in word.sources" :key="source.id" class="v1-source-item">
            <strong>{{ source.title }}</strong>
            <span>{{ source.location }}</span>
            <p>{{ source.excerpt }}</p>
            <button type="button" class="v1-text-button" @click="simulateSourceJump(source.title)">模拟跳到来源（D4 预留）</button>
          </article>
        </details>
        <p v-else class="v1-empty-detail">暂无来源记录。</p>
      </section>

      <section class="v1-detail-section">
        <div class="v1-detail-section-head"><h3>回收站 <span>{{ childTrash.length }}</span></h3></div>
        <ul v-if="childTrash.length" class="v1-child-trash-list">
          <li v-for="item in childTrash" :key="`${item.kind}-${item.id}`">
            <div>
              <span class="v1-child-kind">{{ kindLabel(item.kind) }}</span>
              <strong>{{ item.label }}</strong>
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
        模拟数据 · 来源跳转在 D4 实现；当前不会伪造阅读器或真实保存。
      </p>
    </div>

    <el-dialog v-model="definitionDialog" :title="definitionEditId ? '编辑释义' : '添加释义'" width="480px" class="v1-dialog">
      <label class="v1-form-row">
        <span>释义</span>
        <textarea v-model="definitionDraft" rows="4" placeholder="释义文本（模拟）" />
      </label>
      <template #footer>
        <button type="button" class="v1-button v1-button--ghost" @click="definitionDialog = false">取消</button>
        <button type="button" class="v1-button v1-button--primary" @click="saveDefinition">保存（模拟）</button>
      </template>
    </el-dialog>

    <el-dialog v-model="phraseDialog" title="添加短语" width="480px" class="v1-dialog">
      <div class="v1-form">
        <label class="v1-form-row"><span>短语</span><input v-model="phraseDraft" placeholder="例如 resilient economy" /></label>
        <label class="v1-form-row"><span>中文</span><input v-model="phraseMeaningDraft" placeholder="短语中文（模拟）" /></label>
      </div>
      <template #footer>
        <button type="button" class="v1-button v1-button--ghost" @click="phraseDialog = false">取消</button>
        <button type="button" class="v1-button v1-button--primary" @click="savePhrase">保存（模拟）</button>
      </template>
    </el-dialog>

    <el-dialog v-model="exampleDialog" title="添加例句" width="520px" class="v1-dialog">
      <div class="v1-form">
        <label class="v1-form-row"><span>例句</span><textarea v-model="exampleDraft" rows="3" placeholder="English sentence" /></label>
        <label class="v1-form-row"><span>中文</span><input v-model="exampleMeaningDraft" placeholder="例句翻译（模拟）" /></label>
      </div>
      <template #footer>
        <button type="button" class="v1-button v1-button--ghost" @click="exampleDialog = false">取消</button>
        <button type="button" class="v1-button v1-button--primary" @click="saveExample">保存（模拟）</button>
      </template>
    </el-dialog>
  </el-drawer>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Close } from '@element-plus/icons-vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useV1LibraryStore } from '@/v1/stores/library'
import type { V1ChildItem, V1Definition } from '@/v1/types'
import V1ProficiencyMark from '@/v1/components/common/V1ProficiencyMark.vue'

const props = defineProps<{ modelValue: boolean; wordId: string }>()
const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  changed: []
}>()

const store = useV1LibraryStore()
const word = computed(() => (props.wordId ? store.getWord(props.wordId) : undefined))
const activeDefinitions = computed(() => (word.value ? store.activeDefinitions(word.value) : []))
const activePhrases = computed(() => (word.value ? store.activePhrases(word.value) : []))
const activeExamples = computed(() => (word.value ? store.activeExamples(word.value) : []))
const childTrash = computed(() => (word.value ? store.childTrash(word.value.id) : []))
const notebookRefs = computed(() => (word.value ? store.activeNotebookRefs(word.value) : []))

const noteDraft = ref('')
const noteDirty = ref(false)
const definitionDialog = ref(false)
const definitionDraft = ref('')
const definitionEditId = ref('')
const phraseDialog = ref(false)
const phraseDraft = ref('')
const phraseMeaningDraft = ref('')
const exampleDialog = ref(false)
const exampleDraft = ref('')
const exampleMeaningDraft = ref('')

watch(
  () => [props.modelValue, props.wordId],
  () => {
    noteDraft.value = word.value?.note ?? ''
    noteDirty.value = false
  },
  { immediate: true },
)

watch(noteDraft, () => {
  noteDirty.value = noteDraft.value !== (word.value?.note ?? '')
})

function openDefinitionDialog(id?: string): void {
  definitionEditId.value = id ?? ''
  definitionDraft.value = id ? activeDefinitions.value.find((item) => item.id === id)?.text ?? '' : ''
  definitionDialog.value = true
}

function copyDefinition(definition: V1Definition): void {
  definitionEditId.value = ''
  definitionDraft.value = definition.text
  definitionDialog.value = true
}

function saveDefinition(): void {
  if (!word.value || !definitionDraft.value.trim()) return
  if (definitionEditId.value) store.updateDefinition(word.value.id, definitionEditId.value, definitionDraft.value)
  else store.addDefinition(word.value.id, definitionDraft.value)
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
  emit('changed')
}

function openPhraseDialog(): void {
  phraseDraft.value = ''
  phraseMeaningDraft.value = ''
  phraseDialog.value = true
}

function savePhrase(): void {
  if (!word.value || !phraseDraft.value.trim()) return
  store.addPhrase(word.value.id, phraseDraft.value, phraseMeaningDraft.value, activeDefinitions.value[0]?.id ?? null)
  phraseDialog.value = false
  emit('changed')
}

function openExampleDialog(): void {
  exampleDraft.value = ''
  exampleMeaningDraft.value = ''
  exampleDialog.value = true
}

function saveExample(): void {
  if (!word.value || !exampleDraft.value.trim()) return
  store.addExample(word.value.id, exampleDraft.value, exampleMeaningDraft.value, activeDefinitions.value[0]?.id ?? null)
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

function saveNote(): void {
  if (!word.value) return
  store.updateNote(word.value.id, noteDraft.value)
  noteDirty.value = false
  ElMessage.success('笔记已模拟保存')
  emit('changed')
}

function kindLabel(kind: V1ChildItem['kind']): string {
  return { definition: '释义', phrase: '短语', example: '例句' }[kind]
}

function restoreChildItem(item: V1ChildItem): void {
  if (!word.value) return
  store.restoreChild(word.value.id, item.kind, item.id)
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

function simulateSourceJump(title: string): void {
  ElMessage.info(`模拟来源跳转：${title}（阅读器在 D4 实现）`)
}

async function deleteWord(): Promise<void> {
  if (!word.value) return
  try {
    await ElMessageBox.confirm('词汇会进入回收站，关联笔记本不会删除词汇本身。确认删除？', '删除词汇', {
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
