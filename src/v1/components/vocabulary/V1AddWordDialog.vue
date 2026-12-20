<template>
  <el-dialog
    :model-value="modelValue"
    title="添加词汇"
    width="640px"
    :close-on-click-modal="false"
    class="v1-dialog v1-add-entry" @opened="firstInput?.focus()"
    @update:model-value="(value: boolean) => $emit('update:modelValue', value)"
  >
    <p v-if="server" class="v1-dialog-hint">手动录入后保存到本机测试库。词典查询尚未接入。</p>
    <p v-else class="v1-dialog-hint">
      D2 模拟流程：查询、审核、合并或新建都只在本地内存中发生，不会调用真实词典或后端。
    </p>

    <div v-if="!server" class="v1-add-query">
      <label class="v1-form-row">
        <span>词汇</span>
        <input v-model="queryTerm" placeholder="输入英文词汇，例如 resilient" @keyup.enter="runLookup" />
      </label>
      <button type="button" class="v1-button v1-button--secondary" :disabled="lookupState === 'loading'" @click="runLookup">
        {{ lookupState === 'loading' ? '模拟查询中…' : '模拟查询' }}
      </button>
      <button v-if="isDev" type="button" class="v1-text-button" @click="forceLookupFailure">模拟查询失败</button>
    </div>

    <p v-if="lookupState === 'success'" class="v1-query-state success">已找到模拟候选，可逐项审核并补充。</p>
    <p v-else-if="lookupState === 'failed'" class="v1-query-state failure">查询失败：可直接手动填写，不会阻止保存。</p>

    <div v-if="duplicateWord" class="v1-duplicate-box">
      <div>
        <strong>词库已有 “{{ duplicateWord.term }}”</strong>
        <p>禁止创建重复实体。可把本次释义/短语/例句合并到已有词汇。</p>
      </div>
      <button type="button" class="v1-button v1-button--primary" @click="mergeIntoExisting">合并到已有词汇</button>
    </div>

    <template v-else>
      <div v-if="trashedMatch" class="v1-trash-hint">
        <div>
          <strong>回收站已有 “{{ trashedMatch.term }}”</strong>
          <p>软删除优先恢复，避免重复实体。恢复入口在个人词库的词汇回收站。</p>
        </div>
        <button type="button" class="v1-button v1-button--secondary" @click="createNewIdentity">仍然新建（新身份）</button>
      </div>
      <div class="v1-form">
        <label class="v1-form-row">
          <span>拼写</span>
          <input ref="firstInput" v-model="form.term" placeholder="英文原拼写" />
        </label>
        <label class="v1-form-row">
          <span>首条释义词性（可选）</span>
          <input v-model="form.definitionPartsOfSpeech[0]" aria-label="第1条释义词性" placeholder="例如 adj." />
        </label>
        <label class="v1-form-row">
          <span>释义</span>
          <div class="v1-definition-inputs">
            <div v-for="(_, index) in form.definitions" :key="index" class="v1-definition-input-row">
              <input v-model="form.definitions[index]" :placeholder="index === 0 ? '第一条有效释义' : '补充释义'" />
              <input v-if="index > 0" v-model="form.definitionPartsOfSpeech[index]" :aria-label="`第${index + 1}条释义词性`" placeholder="词性（可选）" style="flex:0 1 104px;min-width:0" />
              <button
                v-if="form.definitions.length > 1"
                type="button"
                class="v1-icon-button"
                aria-label="移除这条释义"
                @click="removeDefinition(index)"
              >
                <el-icon><Close /></el-icon>
              </button>
            </div>
            <button type="button" class="v1-text-button" @click="appendDefinition">添加一条释义</button>
          </div>
        </label>
        <label class="v1-form-row">
          <span>单词本</span>
          <select v-model="form.notebookId">
            <option value="">暂不加入单词本</option>
            <option v-for="notebook in store.activeNotebooks" :key="notebook.id" :value="notebook.id">{{ notebook.name }}</option>
          </select>
        </label>
        <label class="v1-form-row">
          <span>短语</span>
          <input v-model="form.phrase" placeholder="可选：短语搭配" />
        </label>
        <label class="v1-form-row">
          <span>例句</span>
          <input v-model="form.example" placeholder="可选：例句" />
        </label>
        <label class="v1-form-row">
          <span>笔记</span>
          <input v-model="form.note" placeholder="可选：个人笔记" />
        </label>
      </div>

      <label class="v1-empty-confirm">
        <input v-model="emptyConfirmed" type="checkbox" />
        确认暂时空释义（不可进入学习队列）
      </label>
      <details v-if="isDev" class="v1-dialog-debug">
        <summary>异常模拟</summary>
        <label><input v-model="simulateSaveFailure" type="checkbox" /> 下次保存失败（保留输入）</label>
        <label><input v-model="simulateVersionConflict" type="checkbox" /> 模拟版本冲突</label>
      </details>
      <p v-if="formError" class="v1-form-error">{{ formError }}</p>
    </template>

    <template #footer>
      <button type="button" class="v1-button v1-button--ghost" @click="$emit('update:modelValue', false)">取消</button>
      <button v-if="!duplicateWord" type="button" class="v1-button v1-button--primary" :disabled="saving" @click="saveNew">
        {{ server ? (saving ? '保存中…' : '保存') : saving ? '模拟保存中…' : '保存（模拟）' }}
      </button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { useConnection } from '@/v1/api/connection'
const server = useConnection()
import { reactive, ref, watch } from 'vue'
import { Close } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import { useV1LibraryStore } from '@/v1/stores/library'
import type { V1Word } from '@/v1/types'

const isDev = import.meta.env.DEV

const props = defineProps<{ modelValue: boolean }>()
const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  saved: [wordId: string, merged: boolean]
}>()

const store = useV1LibraryStore()
const firstInput = ref<HTMLInputElement>()
const queryTerm = ref('')
const lookupState = ref<'idle' | 'loading' | 'success' | 'failed'>('idle')
const duplicateWord = ref<V1Word | null>(null)
const trashedMatch = ref<V1Word | null>(null)
const allowNewIdentity = ref(false)
const emptyConfirmed = ref(false)
const simulateSaveFailure = ref(false)
const simulateVersionConflict = ref(false)
const saving = ref(false)
const formError = ref('')
const form = reactive({
  term: '',
  definitionPartsOfSpeech: [''],
  definitions: [''],
  notebookId: '',
  phrase: '',
  example: '',
  note: '',
})

function reset(): void {
  queryTerm.value = ''
  lookupState.value = 'idle'
  duplicateWord.value = null
  trashedMatch.value = null
  allowNewIdentity.value = false
  emptyConfirmed.value = false
  simulateSaveFailure.value = false
  simulateVersionConflict.value = false
  saving.value = false
  formError.value = ''
  form.term = ''
  form.definitionPartsOfSpeech = ['']
  form.definitions = ['']
  form.notebookId = ''
  form.phrase = ''
  form.example = ''
  form.note = ''
}

watch(
  () => props.modelValue,
  (open) => {
    if (open) reset()
  },
)

async function runLookup(): Promise<void> {
  const value = queryTerm.value.trim()
  if (!value) {
    lookupState.value = 'failed'
    return
  }
  lookupState.value = 'loading'
  await new Promise((resolve) => window.setTimeout(resolve, 350))
  // 固定模拟：输入 fail 前缀时失败；其他输入返回确定性候选。
  if (value.toLowerCase().startsWith('fail')) {
    lookupState.value = 'failed'
    return
  }
  form.term = value
  form.definitionPartsOfSpeech = [value.endsWith('ly') ? 'adv.' : value.endsWith('ize') ? 'v.' : 'adj.']
  form.definitions = [`模拟释义：${value}（可编辑）`]
  lookupState.value = 'success'
}

function forceLookupFailure(): void {
  queryTerm.value = 'fail-demo'
  lookupState.value = 'failed'
  form.term = 'fail-demo'
}

function appendDefinition(): void {
  form.definitions.push('')
  form.definitionPartsOfSpeech.push('')
}

function removeDefinition(index: number): void {
  form.definitions.splice(index, 1)
  form.definitionPartsOfSpeech.splice(index, 1)
  if (!form.definitions.length) appendDefinition()
}

function validate(): boolean {
  if (!form.term.trim()) {
    formError.value = '请输入词汇拼写'
    return false
  }
  const hasDefinition = form.definitions.some((item) => item.trim())
  if (!hasDefinition && !emptyConfirmed.value) {
    formError.value = '空释义需要明确确认，否则不能保存'
    return false
  }
  return true
}

async function saveNew(): Promise<void> {
  if (saving.value) return
  if (!validate()) return
  formError.value = ''
  if (simulateVersionConflict.value) {
    simulateVersionConflict.value = false
    formError.value = '模拟版本冲突：请重新查询或合并，输入已保留'
    return
  }
  if (simulateSaveFailure.value) {
    simulateSaveFailure.value = false
    formError.value = '模拟保存失败：输入已保留，可重试'
    return
  }
  if (server) {
    const definitions = form.definitions.map((text, i) => ({
      text: text.trim(), pos: form.definitionPartsOfSpeech[i]?.trim() ?? '',
    })).filter(d => d.text)
    saving.value = true
    try {
      const ok = await server.command('word', {term: form.term, definitions, empty_confirmed: emptyConfirmed.value, book: form.notebookId || null,
        phrase: form.phrase, example: form.example, note: form.note})
      if (!ok) { formError.value = '未保存，请核对拼写、重复词与输入长度'; return }
      emit('saved', store.findActiveByTerm(form.term)?.id ?? '', false)
      emit('update:modelValue', false)
      ElMessage.success('已加入个人词库')
    } finally { saving.value = false }
    return
  }
  const existing = store.findActiveByTerm(form.term)
  if (existing) {
    duplicateWord.value = existing
    return
  }
  const trashed = store.findTrashedByTerm(form.term)
  if (trashed && !allowNewIdentity.value) {
    trashedMatch.value = trashed
    return
  }
  saving.value = true
  window.setTimeout(() => {
    const result = store.addWord({
      term: form.term,
      partOfSpeech: form.definitionPartsOfSpeech[0] ?? '',
      definitions: form.definitions,
      definitionPartsOfSpeech: form.definitionPartsOfSpeech.map((pos) => pos.trim() || null),
      notebookId: form.notebookId || null,
      note: form.note,
    })
    if (form.phrase.trim()) store.addPhrase(result.wordId, form.phrase, '模拟补充', null)
    if (form.example.trim()) store.addExample(result.wordId, form.example, '模拟补充', null)
    saving.value = false
    emit('saved', result.wordId, false)
    emit('update:modelValue', false)
    ElMessage.success('模拟添加成功（仅本地内存）')
  }, 450)
}

function createNewIdentity(): void {
  allowNewIdentity.value = true
  trashedMatch.value = null
  saveNew()
}

function mergeIntoExisting(): void {
  if (!duplicateWord.value) return
  store.mergeWord(duplicateWord.value.id, {
    definitions: form.definitions,
    definitionPartsOfSpeech: form.definitionPartsOfSpeech.map((pos) => pos.trim() || null),
    notebookIds: form.notebookId ? [form.notebookId] : [],
    note: form.note,
  })
  if (form.phrase.trim()) store.addPhrase(duplicateWord.value.id, form.phrase, '模拟补充', null)
  if (form.example.trim()) store.addExample(duplicateWord.value.id, form.example, '模拟补充', null)
  emit('saved', duplicateWord.value.id, true)
  emit('update:modelValue', false)
  ElMessage.success('已合并到已有词汇（模拟）')
}
</script>
