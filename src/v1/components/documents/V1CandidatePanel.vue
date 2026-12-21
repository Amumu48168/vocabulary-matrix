<template>
  <aside class="v1-candidate-panel">
    <header class="v1-candidate-head">
      <div>
        <h2>候选审核</h2>
        <p>{{ counts.completed }} / {{ counts.total }} 完成 · {{ counts.completion }}%</p>
      </div>
      <div class="v1-candidate-counts">
        <span title="待审核">{{ counts.pending }}</span>
        <span title="关联待处理">{{ counts.linkPending }}</span>
      </div>
    </header>

    <div v-if="!readonly && latestUndo" class="v1-candidate-undo">
      <span>已入库，{{ undoSeconds }} 秒内可撤销</span>
      <button type="button" class="v1-text-button" @click="undo">撤销</button>
    </div>

    <details v-if="!readonly" class="v1-candidate-config">
      <summary>提取设置 · 当前文档快照</summary>
      <div>
        <label><input v-model="extractionDraft.ignoreStopwords" type="checkbox" /> 忽略停用词</label>
        <label><input v-model="extractionDraft.ignoreProperNouns" type="checkbox" /> 忽略专名</label>
        <label><input v-model="extractionDraft.includePhrases" type="checkbox" /> 短语优先</label>
        <label><input v-model="extractionDraft.includeInflections" type="checkbox" /> 屈折合并</label>
      </div>
      <button type="button" class="v1-text-button" @click="applyExtractionConfig">保存并手动重提取（保留旧候选）</button>
    </details>

    <div class="v1-candidate-toolbar">
      <input v-model="query" placeholder="搜索词/短语/释义" aria-label="搜索候选" />
      <select v-model="statusFilter" aria-label="审核状态">
        <option value="all">全部状态</option>
        <option value="pending">待审核</option>
        <option value="included">已入库</option>
        <option value="linked">已关联</option>
        <option value="ignored">已忽略</option>
        <option value="link-pending">关联待处理</option>
      </select>
      <select v-model="collectedFilter" aria-label="收录状态">
        <option value="all">全部收录</option>
        <option value="collected">已收录</option>
        <option value="not-collected">未收录</option>
      </select>
      <select v-model="sort" aria-label="候选排序">
        <option value="first">首次出现</option>
        <option value="frequency">频次降序</option>
        <option value="alpha">A–Z</option>
      </select>
    </div>

    <div class="v1-candidate-actions">
      <label class="v1-inline-check">
        <input type="checkbox" :checked="allVisibleSelected" :disabled="readonly || !visibleCandidates.length" @change="toggleVisible" />
        选择本页
      </label>
      <span>已选 {{ selectedIds.length }}</span>
      <button v-if="selectedIds.length && !readonly" type="button" class="v1-button v1-button--primary" @click="batchInclude">批量入库</button>
      <button v-if="selectedIds.length && !readonly" type="button" class="v1-button v1-button--ghost" @click="batchIgnore">批量忽略</button>
      <template v-if="selectedIds.length && !readonly">
        <button type="button" class="v1-text-button" @click="batchRestore">批量恢复待审核</button>
        <button type="button" class="v1-text-button" @click="batchRetry">批量重试关联</button>
      </template>
    </div>
    <div v-if="selectedIds.length && !readonly" class="v1-candidate-notebooks">
      <span>单词本</span>
      <select v-model="selectedNotebookId">
        <option value="">不加入单词本</option>
        <option v-for="notebook in library.activeNotebooks" :key="notebook.id" :value="notebook.id">{{ notebook.name }}</option>
      </select>
      <button type="button" class="v1-text-button" @click="createNotebook">新建</button>
    </div>

    <div v-if="visibleCandidates.length" class="v1-candidate-list">
      <article v-for="candidate in visibleCandidates" :key="candidate.id" class="v1-candidate-card">
        <div class="v1-candidate-card-top">
          <input v-if="!readonly" v-model="selectedIds" type="checkbox" :value="candidate.id" />
          <div class="v1-candidate-term">
            <strong>{{ candidate.term }}</strong>
            <span v-if="candidate.lemma !== candidate.term.toLowerCase()">→ {{ candidate.lemma }}</span>
            <span>{{ candidate.partOfSpeech }}</span>
            <span class="v1-candidate-collected" :class="collectionState(candidate)">{{ collectionLabel(candidate) }}</span>
          </div>
          <span :class="`v1-candidate-status ${candidate.status}`">{{ candidateStatusLabel(candidate.status) }}</span>
        </div>
        <p class="v1-candidate-def">{{ candidate.definition || '暂无释义（可人工补充；未补充不可学习）' }}</p>
        <div class="v1-candidate-meta">
          <span>{{ candidate.definitionSource }}</span>
          <span>{{ candidate.occurrences.length }} 处</span>
          <span v-if="candidate.manuallyAdded">手选</span>
          <span v-if="candidate.corrected">已人工修正</span>
        </div>
        <p v-if="candidate.linkError" class="v1-form-error">{{ candidate.linkError }}</p>

        <div class="v1-candidate-occurrences">
          <button
            v-for="occurrence in candidate.occurrences.slice(0, expandedCandidateId === candidate.id ? 99 : 1)"
            :key="occurrence.id"
            type="button"
            class="v1-occurrence"
            @click="$emit('focus-occurrence', candidate.id, occurrence.id)"
          >
            {{ occurrence.pageLabel }} · {{ occurrence.excerpt }}
          </button>
          <button
            v-if="candidate.occurrences.length > 1 && expandedCandidateId !== candidate.id"
            type="button"
            class="v1-text-button"
            @click="expandedCandidateId = candidate.id"
          >
            展开 {{ candidate.occurrences.length }} 处
          </button>
          <button
            v-else-if="candidate.occurrences.length > 1"
            type="button"
            class="v1-text-button"
            @click="expandedCandidateId = ''"
          >
            收起
          </button>
        </div>

        <div v-if="editingId === candidate.id" class="v1-candidate-edit">
          <label>词元/原形<input v-model="editForm.term" /></label>
          <label>词元（lemma）<input v-model="editForm.lemma" /></label>
          <label>词性<input v-model="editForm.partOfSpeech" /></label>
          <label>释义<textarea v-model="editForm.definition" rows="2" /></label>
          <button type="button" class="v1-button v1-button--secondary" @click="saveEdit(candidate.id)">保存修正</button>
        </div>

        <div v-if="!readonly" class="v1-candidate-card-actions">
          <button
            v-if="candidate.status === 'pending' || candidate.status === 'link-pending'"
            type="button"
            class="v1-button v1-button--primary"
            @click="include(candidate)"
          >
            {{ candidate.status === 'link-pending' ? '重试关联' : '入库' }}
          </button>
          <button
            v-if="(candidate.status === 'link-pending' || candidate.status === 'included' || candidate.status === 'linked') && collectionState(candidate) === 'trashed'"
            type="button"
            class="v1-button v1-button--secondary"
            @click="restoreAndLink(candidate)"
          >
            恢复并关联
          </button>
          <button
            v-if="(candidate.status === 'included' || candidate.status === 'linked') && collectionState(candidate) === 'missing'"
            type="button"
            class="v1-button v1-button--primary"
            @click="include(candidate)"
          >
            重新收录新身份
          </button>
          <button
            v-if="candidate.status === 'link-pending'"
            type="button"
            class="v1-text-button"
            @click="openExistingPicker(candidate)"
          >
            选择已有词
          </button>
          <button v-if="candidate.status === 'ignored'" type="button" class="v1-text-button" @click="restorePending(candidate)">恢复待审核</button>
          <button v-else-if="candidate.status !== 'included' && candidate.status !== 'linked'" type="button" class="v1-text-button" @click="ignore(candidate)">忽略</button>
          <button type="button" class="v1-text-button" @click="startEdit(candidate)">修正</button>
          <button type="button" class="v1-text-button" @click="lookup(candidate)">重查</button>
          <button
            v-if="candidate.status === 'included' || candidate.status === 'linked'"
            type="button"
            class="v1-text-button"
            @click="openWord(candidate)"
          >
            打开词汇
          </button>
        </div>
      </article>
    </div>
    <p v-else class="v1-candidate-empty">当前筛选没有候选。</p>

    <div v-if="batchMessage" class="v1-candidate-batch-message">
      <span>{{ batchMessage }}</span>
      <details v-if="batchDetails.length">
        <summary>逐项结果</summary>
        <div v-for="item in batchDetails" :key="`${item.candidateId}-${item.status}`" class="v1-candidate-batch-item">
          <strong>{{ candidateLabelFor(item.candidateId) }}</strong>
          <span :class="item.status">{{ item.status }}</span>
          <span>{{ item.reason }}</span>
        </div>
      </details>
    </div>

    <el-dialog v-model="existingPickerOpen" title="选择已有词汇" width="520px" class="v1-dialog">
      <input v-model="existingQuery" class="v1-candidate-search" placeholder="搜索已有词汇" />
      <div class="v1-existing-list">
        <button v-for="word in existingWords" :key="word.id" type="button" @click="linkExisting(word.id)">
          <strong>{{ word.term }}</strong>
          <span>{{ library.activeDefinitions(word)[0]?.text ?? '暂无释义' }}</span>
        </button>
      </div>
    </el-dialog>
  </aside>
</template>

<script setup lang="ts">
import { useConnection } from '@/v1/api/connection'
const server = useConnection()
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useV1DocumentStore } from '@/v1/stores/documents'
import { useV1LibraryStore } from '@/v1/stores/library'
import { candidateLabel } from '@/v1/documents/format'
import type { V1DocumentCandidate } from '@/v1/documents/types'

const props = defineProps<{ documentId: string; readonly?: boolean }>()
defineEmits<{ 'focus-occurrence': [candidateId: string, occurrenceId: string] }>()

const store = useV1DocumentStore()
const library = useV1LibraryStore()
const router = useRouter()
const query = ref('')
const statusFilter = ref<'all' | V1DocumentCandidate['status']>('all')
const collectedFilter = ref<'all' | 'collected' | 'not-collected'>('all')
const sort = ref<'first' | 'frequency' | 'alpha'>('first')
const selectedIds = ref<string[]>([])
const selectedNotebookId = ref('')
const expandedCandidateId = ref('')
const editingId = ref('')
const editForm = ref({ term: '', lemma: '', partOfSpeech: '', definition: '' })
const batchMessage = ref('')
const batchDetails = ref<Array<{ candidateId: string; status: string; reason: string }>>([])
const extractionDraft = ref({
  ...(store.getDocument(props.documentId)?.extractionConfigSnapshot ?? store.reading.extraction),
})
const existingPickerOpen = ref(false)
const existingQuery = ref('')
const pickerCandidateId = ref('')
const undoNow = ref(Date.now())
window.setInterval(() => {
  undoNow.value = Date.now()
}, 1000)

const counts = computed(() => store.candidateCounts(props.documentId))
const allCandidates = computed(() => store.candidatesFor(props.documentId))
const visibleCandidates = computed(() =>
  store.documentCandidatesFiltered(props.documentId, {
    query: query.value,
    status: statusFilter.value,
    collected: collectedFilter.value,
    sort: sort.value,
  }),
)
const allVisibleSelected = computed(
  () => visibleCandidates.value.length > 0 && visibleCandidates.value.every((candidate) => selectedIds.value.includes(candidate.id)),
)
const latestUndo = computed(() => {
  const record = store.latestUndoFor(props.documentId)
  if (!record) return null
  return new Date(record.expiresAt).getTime() >= undoNow.value ? record : null
})
const undoSeconds = computed(() => {
  if (!latestUndo.value) return 0
  return Math.min(10, Math.max(0, Math.ceil((new Date(latestUndo.value.expiresAt).getTime() - undoNow.value) / 1000)))
})
const existingWords = computed(() => {
  const active = library.activeWords
  const keyword = existingQuery.value.trim().toLowerCase()
  return active
    .filter((word) => !keyword || `${word.term} ${library.activeDefinitions(word)[0]?.text ?? ''}`.toLowerCase().includes(keyword))
    .slice(0, 20)
})
const allCandidatesForPicker = allCandidates

function candidateStatusLabel(status: V1DocumentCandidate['status']): string {
  return candidateLabel(status)
}

function collectionState(candidate: V1DocumentCandidate): string {
  return store.getCandidateCollectionState(candidate)
}

function collectionLabel(candidate: V1DocumentCandidate): string {
  if (candidate.status === 'ignored') return '未收录'
  const state = collectionState(candidate)
  if (state === 'active') return '已收录'
  if (state === 'trashed') return '词汇在回收站'
  return '未收录'
}

function toggleVisible(): void {
  if (allVisibleSelected.value) {
    selectedIds.value = selectedIds.value.filter((documentId) => !visibleCandidates.value.some((candidate) => candidate.id === documentId))
  } else {
    const next = new Set(selectedIds.value)
    for (const candidate of visibleCandidates.value) next.add(candidate.id)
    selectedIds.value = [...next]
  }
}

watch(
  () => props.documentId,
  () => {
    extractionDraft.value = {
      ...(store.getDocument(props.documentId)?.extractionConfigSnapshot ?? store.reading.extraction),
    }
  },
)

function applyExtractionConfig(): void {
  store.updateDocumentExtractionConfig(props.documentId, extractionDraft.value)
  const task = store.retryExtract(props.documentId)
  batchMessage.value = task ? '已按当前文档快照创建重提取任务；旧候选保留' : '已有活跃提取任务或文本不可提取'
}

function notebookOptions(): string[] {
  return selectedNotebookId.value ? [selectedNotebookId.value] : []
}

async function createNotebook(): Promise<void> {
  const answer = await ElMessageBox.prompt('新建单词本后会加入当前候选选择。', '新建单词本', {
    confirmButtonText: '创建',
    cancelButtonText: '取消',
    inputPattern: /\S+/,
  }).catch(() => null)
  if (!answer) return
  if (server) {
    const ids=new Set(library.activeNotebooks.map(n=>n.id))
    if (await server.command('book',{name:answer.value})) selectedNotebookId.value=library.activeNotebooks.find(n=>!ids.has(n.id))?.id ?? ''
    return
  }
  const created = library.createNotebook({
    name: answer.value,
    description: '来自文档候选审核（模拟）',
    color: '#DBEAFE',
    icon: 'Collection',
  })
  selectedNotebookId.value = created.id
}

async function include(candidate: V1DocumentCandidate): Promise<void> {
  if (!candidate.definition.trim() && (!server || collectionState(candidate)!=='active')) {
    const confirmed = await ElMessageBox.confirm(
      '该候选没有有效释义。可保存为“待补充、不可学习”的词汇，继续吗？',
      '空释义确认',
      { confirmButtonText: '仍然入库', cancelButtonText: '取消', type: 'warning' },
    ).catch(() => null)
    if (!confirmed) return
  }
  if (server) {
    if (await server.review(candidate.id,'include',{book:selectedNotebookId.value||null,empty_confirmed:!candidate.definition.trim()})) {
      selectedIds.value=selectedIds.value.filter(id=>id!==candidate.id)
      batchMessage.value='已保存来源和词汇关联'
    }
    return
  }
  const result = store.addCandidateToLibrary(candidate.id, {
    notebookIds: notebookOptions(),
    confirmEmpty: !candidate.definition.trim(),
  })
  if (result.status === 'trashed') {
    batchMessage.value = result.reason
    return
  }
  if (result.status === 'failed') {
    batchMessage.value = result.reason
    return
  }
  selectedIds.value = selectedIds.value.filter((idValue) => idValue !== candidate.id)
  batchMessage.value = result.reason
  if (result.undoId) undoNow.value = Date.now()
}

function candidateLabelFor(candidateId: string): string {
  const candidate = store.getCandidate(candidateId)
  return candidate ? `${candidate.term}（${candidate.status}）` : candidateId
}

function summarizeBatch(results: Array<{ candidateId?: string; status: string; reason: string }>): string {
  batchDetails.value = results.map((item) => ({
    candidateId: item.candidateId ?? '',
    status: item.status,
    reason: item.reason,
  }))
  const success = results.filter((item) => item.status === 'success' || item.status === 'included' || item.status === 'linked').length
  const failed = results.filter((item) => item.status === 'failed' || item.status === 'trashed').length
  const skipped = results.filter((item) => item.status === 'skipped').length
  return `本批 ${results.length} 项：成功 ${success}，失败/待处理 ${failed}，跳过 ${skipped}`
}

async function reviewSelected(action:string): Promise<void> {
  if (!server) return
  const failed:string[]=[]
  const selected=[...selectedIds.value]
  const book=selectedNotebookId.value||null
  for (const id of selected) {
    const c=store.getCandidate(id)
    if (!c || (action==='include' && !c.definition.trim() && collectionState(c)!=='active') ||
        !await server.review(id,action,{book})) failed.push(id)
  }
  selectedIds.value=failed
  batchMessage.value='已处理 '+(selected.length-failed.length)+' 项，保留 '+failed.length+' 项待核对'
}
function batchInclude(): void {
  if (server) {void reviewSelected('include');return}
  const frozen = [...selectedIds.value]
  selectedIds.value = []
  const results = store.batchAddCandidates(frozen, { notebookIds: notebookOptions() })
  batchMessage.value = summarizeBatch(results.map((item) => ({ ...item, candidateId: item.candidateId })))
  undoNow.value = Date.now()
}

function batchIgnore(): void {
  if (server) {void reviewSelected('ignore');return}
  const frozen = [...selectedIds.value]
  selectedIds.value = []
  const results = store.batchIgnoreCandidates(frozen)
  batchMessage.value = summarizeBatch(results)
}

function batchRestore(): void {
  if (server) {void reviewSelected('restore');return}
  const frozen = [...selectedIds.value]
  selectedIds.value = []
  const results = store.batchRestorePending(frozen)
  batchMessage.value = summarizeBatch(results)
}

function batchRetry(): void {
  const frozen = [...selectedIds.value]
  selectedIds.value = []
  const results = store.batchRetryLink(frozen, { notebookIds: notebookOptions() })
  batchMessage.value = summarizeBatch(results)
  undoNow.value = Date.now()
}

function ignore(candidate: V1DocumentCandidate): void {
  if (server) {void server.review(candidate.id,'ignore');return}
  store.setCandidateStatus(candidate.id, 'ignored')
}

function restorePending(candidate: V1DocumentCandidate): void {
  if (server) {void server.review(candidate.id,'restore');return}
  store.setCandidateStatus(candidate.id, 'pending')
}

function restoreAndLink(candidate: V1DocumentCandidate): void {
  const result = store.restoreTrashedAndLink(candidate.id, { notebookIds: notebookOptions() })
  batchMessage.value = result.reason
}

function startEdit(candidate: V1DocumentCandidate): void {
  editingId.value = candidate.id
  editForm.value = {
    term: candidate.term,
    lemma: candidate.lemma,
    partOfSpeech: candidate.partOfSpeech,
    definition: candidate.definition,
  }
}

function saveEdit(candidateId: string): void {
  if (server) {
    const {term,lemma,partOfSpeech,definition}=editForm.value
    void server.review(candidateId,'edit',{term,lemma,pos:partOfSpeech,meaning:definition})
      .then(ok=>{if(ok)editingId.value=''})
    return
  }
  const result = store.updateCandidate(candidateId, editForm.value)
  if (result.result === 'invalid') ElMessage.warning(result.reason ?? '保存失败')
  else editingId.value = ''
}

function lookup(candidate: V1DocumentCandidate): void {
  if(server){ElMessage.info('词典服务暂未接入，请手动填写');return}
  const state = store.lookupCandidate(candidate.id)
  if (state === 'failed') ElMessage.warning('模拟查询失败，候选与人工内容保留')
  else if (state === 'unknown') ElMessage.info('模拟词典无结果，可人工补充释义')
}

function openWord(candidate: V1DocumentCandidate): void {
  if (!candidate.wordId) return
  void router.push({ path: '/v1/vocabulary', query: { wordId: candidate.wordId } })
}

function openExistingPicker(candidate: V1DocumentCandidate): void {
  pickerCandidateId.value = candidate.id
  existingQuery.value = ''
  existingPickerOpen.value = true
}

function linkExisting(wordId: string): void {
  if(server){
    void server.review(pickerCandidateId.value,'link',{word:wordId,book:selectedNotebookId.value||null})
      .then(ok=>{if(ok)existingPickerOpen.value=false})
    return
  }
  const result = store.linkCandidateToExisting(pickerCandidateId.value, wordId, { notebookIds: notebookOptions() })
  batchMessage.value = result.reason
  existingPickerOpen.value = false
}

async function undo(): Promise<void> {
  if (!latestUndo.value) return
  const result = store.undoBatch(latestUndo.value.batchId)
  const itemText = result.items.map((item) => `${item.candidateIds.length} 项 ${item.status === 'undone' ? '已撤销' : '冲突保留'}`).join('；')
  batchMessage.value = `${result.reason}${itemText ? ` · ${itemText}` : ''}`
  if (result.status === 'conflict') ElMessage.warning(result.reason)
  else if (result.status === 'undone') ElMessage.success(result.reason)
}

void allCandidatesForPicker
</script>
