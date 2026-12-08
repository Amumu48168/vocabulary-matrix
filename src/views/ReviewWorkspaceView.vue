<template>
  <div class="review">
    <header class="review-top">
      <div class="review-left">
        <button type="button" class="icon-btn" aria-label="返回资料" @click="backToDocuments">
          <el-icon><ArrowLeft /></el-icon>
        </button>
        <span v-if="doc" class="doc-badge">{{ DOC_TYPE_META[doc.type].label }}</span>
        <div class="review-doc">
          <p class="review-doc-name">{{ doc?.name ?? '提取校对' }}</p>
          <p class="review-doc-meta">
            {{ doc ? `${formatSize(doc.sizeKB)}${doc.pages ? ` · ${doc.pages} 页` : ''}` : '' }}
            <span class="demo-inline">演示数据</span>
          </p>
        </div>
      </div>

      <div v-if="doc" class="review-progress">
        <span class="review-progress-text">
          {{ reviewedCount }} / {{ candidates.length }} 已处理
        </span>
        <div class="vm-progress review-progress-bar">
          <span :style="{ width: `${reviewPercent}%` }"></span>
        </div>
      </div>

      <div class="review-actions">
        <span v-if="selectedCount" class="review-selected">已选 {{ selectedCount }}</span>
        <el-button type="primary" :disabled="!selectedCount" @click="confirmAccept">
          确认收录
        </el-button>
      </div>
    </header>

    <main v-if="doc" class="review-main">
      <div v-if="doc.status === 'reviewed'" class="review-done">
        <span class="done-icon"><el-icon><CircleCheck /></el-icon></span>
        <p>这份资料已校对完成，共收录 {{ doc.acceptedCount }} 个词汇{{ doc.duplicateSkipped ? `，跳过 ${doc.duplicateSkipped} 个重复项` : '' }}。</p>
        <div class="row">
          <el-button size="small" @click="router.push('/vocabulary')">打开词库</el-button>
          <el-button size="small" @click="backToDocuments">返回资料</el-button>
        </div>
      </div>

      <section class="review-list-panel">
        <div class="review-toolbar">
          <div class="chips">
            <button
              v-for="tab in tabs"
              :key="tab.key"
              type="button"
              class="chip"
              :class="{ active: filterTab === tab.key }"
              @click="filterTab = tab.key"
            >
              {{ tab.label }}<span class="n">{{ tab.count }}</span>
            </button>
          </div>
          <div class="review-tools">
            <el-checkbox
              :model-value="allVisibleSelected"
              :indeterminate="someVisibleSelected && !allVisibleSelected"
              :disabled="!visibleSelectable.length"
              @change="toggleVisible"
            >全选</el-checkbox>
            <button type="button" class="text-link" @click="selectHighConfidence">仅选高置信度</button>
          </div>
        </div>

        <div v-if="filteredCandidates.length" class="cand-list">
          <div
            v-for="candidate in filteredCandidates"
            :key="candidate.id"
            class="cand"
            :class="{ active: activeId === candidate.id, duplicate: candidate.isDuplicate }"
            @click="focusCandidate(candidate.id)"
          >
            <el-checkbox
              class="cand-check"
              :model-value="candidate.selected"
              :disabled="candidate.isDuplicate || candidate.status !== 'pending'"
              @click.stop
              @change="(value: boolean) => store.toggleCandidate(candidate.id, Boolean(value))"
            />
            <div class="cand-main">
              <div class="cand-head">
                <span class="cand-word">{{ candidate.word }}</span>
                <span class="cand-phonetic">{{ candidate.phonetic }}</span>
                <span class="cand-pos">{{ candidate.partOfSpeech }}</span>
                <span v-if="candidate.isDuplicate" class="pill warning">已存在 · 跳过</span>
                <span v-else-if="candidate.status === 'accepted'" class="pill success">已收录</span>
                <span v-else-if="candidate.status === 'rejected'" class="pill">已跳过</span>
              </div>
              <p class="cand-def">{{ candidate.definition }}</p>
            </div>
            <span class="cand-conf" :class="confidenceTone(candidate.confidence)">
              {{ Math.round(candidate.confidence * 100) }}%
            </span>
            <span class="cand-page">P{{ candidate.page }}</span>
            <el-icon class="chev"><ArrowRight /></el-icon>
          </div>
        </div>

        <EmptyState
          v-else
          :icon="Files"
          :title="emptyTitle"
          :description="emptyDescription"
        >
          <el-button v-if="filterTab !== 'all'" @click="filterTab = 'all'">查看全部候选词</el-button>
        </EmptyState>

        <div class="review-footer">
          <span class="tiny subtle">
            勾选需要收录的候选词，点击右侧候选词可修改释义；重复项按规则自动跳过。
          </span>
          <el-button type="primary" :disabled="!selectedCount" @click="confirmAccept">
            收录 {{ selectedCount }} 个词汇
          </el-button>
        </div>
      </section>

      <aside class="review-aside">
        <template v-if="activeCandidate">
          <div class="edit-head">
            <div>
              <p class="edit-kicker">校对候选词</p>
              <h2 class="edit-word">{{ editForm.word || '—' }}</h2>
            </div>
            <span class="cand-conf" :class="confidenceTone(activeCandidate.confidence)">
              {{ Math.round(activeCandidate.confidence * 100) }}%
            </span>
          </div>

          <div v-if="activeCandidate.isDuplicate" class="edit-note warning">
            <el-icon><WarningFilled /></el-icon>
            <span>该词已存在于词库（<a @click="openDuplicateWord">查看</a>），默认跳过，不会重复收录。</span>
          </div>

          <div class="edit-fields">
            <label>词汇</label>
            <el-input v-model="editForm.word" />
            <label>音标</label>
            <el-input v-model="editForm.phonetic" placeholder="可选" />
            <label>词性</label>
            <el-input v-model="editForm.partOfSpeech" placeholder="例如 adj." />
            <label>中文释义</label>
            <el-input v-model="editForm.definition" type="textarea" :rows="2" />
            <label>英文释义</label>
            <el-input v-model="editForm.definitionEn" type="textarea" :rows="2" placeholder="可选" />
          </div>

          <div class="edit-context">
            <p class="edit-label">原文语境</p>
            <p class="edit-quote">“{{ activeCandidate.context }}”</p>
          </div>

          <div class="edit-actions">
            <el-button
              type="primary"
              class="grow"
              :disabled="activeCandidate.status !== 'pending'"
              @click="saveEdit"
            >保存修改</el-button>
            <el-button
              v-if="activeCandidate.status === 'pending' && !activeCandidate.isDuplicate"
              @click="skipCandidate"
            >跳过</el-button>
          </div>
          <p class="edit-note">确认收录后才会进入词库，并可加入单词本。</p>
        </template>

        <template v-else>
          <p class="edit-kicker">校对说明</p>
          <h2 class="aside-title">三步完成收录</h2>
          <ol class="aside-steps">
            <li><span>1</span><div><strong>勾选候选词</strong><p>重复词条已自动跳过，不会重复收录。</p></div></li>
            <li><span>2</span><div><strong>校对内容</strong><p>点击候选词，在右侧修正词汇、词性与释义。</p></div></li>
            <li><span>3</span><div><strong>确认收录</strong><p>词汇进入词库，学习记录与单词本继续可用。</p></div></li>
          </ol>

          <div class="aside-summary">
            <div><span>候选词</span><strong>{{ candidates.length }}</strong></div>
            <div><span>待校对</span><strong>{{ pendingCount }}</strong></div>
            <div><span>已收录</span><strong>{{ doc.acceptedCount }}</strong></div>
            <div><span>重复跳过</span><strong>{{ duplicateCount }}</strong></div>
          </div>

          <p class="aside-note">
            校对结果只保存在浏览器本地演示数据中；取消勾选的候选词不会进入词库。
          </p>
        </template>
      </aside>
    </main>

    <div v-else class="review-missing">
      <EmptyState :icon="Files" title="找不到这份资料" description="资料可能已被删除，返回资料页重新选择。">
        <el-button type="primary" @click="backToDocuments">返回资料</el-button>
      </EmptyState>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { ArrowLeft, ArrowRight, CircleCheck, Files, WarningFilled } from '@element-plus/icons-vue'
import { useAppStore } from '@/stores/app'
import { formatSize } from '@/utils'
import { DOC_TYPE_META } from '@/utils/display'
import EmptyState from '@/components/common/EmptyState.vue'

type TabKey = 'pending' | 'accepted' | 'all'

const store = useAppStore()
const route = useRoute()
const router = useRouter()

const filterTab = ref<TabKey>('pending')
const activeId = ref<string | null>(null)
const editForm = reactive({
  word: '',
  phonetic: '',
  partOfSpeech: '',
  definition: '',
  definitionEn: '',
})

const documentId = computed(() => String(route.params.documentId ?? ''))
const doc = computed(() => store.getDocument(documentId.value))
const candidates = computed(() => (doc.value ? store.candidatesOf(doc.value.id) : []))
const activeCandidate = computed(() => candidates.value.find((c) => c.id === activeId.value) ?? null)

const pendingCount = computed(
  () => candidates.value.filter((c) => c.status === 'pending' && !c.isDuplicate).length,
)
const acceptedCount = computed(() => candidates.value.filter((c) => c.status === 'accepted').length)
const duplicateCount = computed(() => candidates.value.filter((c) => c.isDuplicate).length)
const reviewedCount = computed(
  () => candidates.value.filter((c) => c.status !== 'pending' || c.isDuplicate).length,
)
const reviewPercent = computed(() =>
  candidates.value.length ? Math.round((reviewedCount.value / candidates.value.length) * 100) : 0,
)
const selectedCount = computed(
  () => candidates.value.filter((c) => c.selected && !c.isDuplicate && c.status === 'pending').length,
)

const tabs = computed(() => [
  { key: 'pending' as TabKey, label: '待校对', count: pendingCount.value },
  { key: 'accepted' as TabKey, label: '已收录', count: acceptedCount.value },
  { key: 'all' as TabKey, label: '全部', count: candidates.value.length },
])

const filteredCandidates = computed(() =>
  candidates.value.filter((candidate) => {
    if (filterTab.value === 'pending') return candidate.status === 'pending' && !candidate.isDuplicate
    if (filterTab.value === 'accepted') return candidate.status === 'accepted'
    return true
  }),
)

const visibleSelectable = computed(() =>
  filteredCandidates.value.filter((c) => !c.isDuplicate && c.status === 'pending'),
)
const allVisibleSelected = computed(
  () => visibleSelectable.value.length > 0 && visibleSelectable.value.every((c) => c.selected),
)
const someVisibleSelected = computed(() => visibleSelectable.value.some((c) => c.selected))

const emptyTitle = computed(() => {
  if (!candidates.value.length) return '这份资料没有候选词明细'
  if (filterTab.value === 'pending') return '没有待校对的候选词'
  return '这里暂时没有内容'
})
const emptyDescription = computed(() => {
  if (!candidates.value.length) {
    return doc.value?.status === 'reviewed'
      ? '演示数据中仅保留汇总数量；这份资料已校对完成，可直接返回资料页。'
      : '该资料尚未生成候选词。'
  }
  return '切换到「全部」可以查看已收录或被跳过的候选词。'
})

watch(
  activeCandidate,
  (candidate) => {
    if (!candidate) return
    editForm.word = candidate.word
    editForm.phonetic = candidate.phonetic
    editForm.partOfSpeech = candidate.partOfSpeech
    editForm.definition = candidate.definition
    editForm.definitionEn = candidate.definitionEn
  },
  { immediate: true },
)

watch(
  () => route.params.documentId,
  () => {
    activeId.value = null
    filterTab.value = pendingCount.value === 0 && candidates.value.length > 0 ? 'all' : 'pending'
  },
  { immediate: true },
)

function backToDocuments() {
  router.push('/documents')
}

function focusCandidate(candidateId: string) {
  activeId.value = candidateId
}

function confidenceTone(value: number): string {
  if (value >= 0.9) return 'high'
  if (value >= 0.75) return 'mid'
  return 'low'
}

function toggleVisible(value: boolean) {
  visibleSelectable.value.forEach((candidate) => store.toggleCandidate(candidate.id, Boolean(value)))
}

function selectHighConfidence() {
  const targets = visibleSelectable.value.filter((candidate) => candidate.confidence >= 0.85)
  targets.forEach((candidate) => store.toggleCandidate(candidate.id, true))
  ElMessage.success(`已选中 ${targets.length} 个高置信度候选词`)
}

function saveEdit() {
  const candidate = activeCandidate.value
  if (!candidate) return
  if (!editForm.word.trim()) {
    ElMessage.warning('词汇不能为空')
    return
  }
  if (!editForm.definition.trim()) {
    ElMessage.warning('请填写中文释义')
    return
  }
  store.updateCandidate(candidate.id, {
    word: editForm.word.trim(),
    phonetic: editForm.phonetic.trim(),
    partOfSpeech: editForm.partOfSpeech.trim(),
    definition: editForm.definition.trim(),
    definitionEn: editForm.definitionEn.trim(),
  })
  ElMessage.success(`已保存「${editForm.word.trim()}」`)
}

function skipCandidate() {
  const candidate = activeCandidate.value
  if (!candidate) return
  store.rejectCandidate(candidate.id)
  ElMessage.info(`已跳过「${candidate.word}」`)
  activeId.value = null
}

function openDuplicateWord() {
  const candidate = activeCandidate.value
  if (candidate?.duplicateOf) {
    router.push({ path: '/vocabulary', query: { word: candidate.duplicateOf } })
  }
}

async function confirmAccept() {
  if (!doc.value) return
  if (!selectedCount.value) {
    ElMessage.warning('先勾选要收录的候选词')
    return
  }
  try {
    await ElMessageBox.confirm(
      `将 ${selectedCount.value} 个候选词收录进词库。${duplicateCount.value ? `另有 ${duplicateCount.value} 个重复项会自动跳过。` : ''}`,
      '确认收录',
      { confirmButtonText: '确认收录', cancelButtonText: '再检查一下', type: 'info' },
    )
  } catch {
    return
  }
  const result = store.acceptSelectedCandidates(doc.value.id)
  activeId.value = null
  if (doc.value?.status === 'reviewed') filterTab.value = 'all'
  if (result.added > 0) {
    ElMessage.success(`已收录 ${result.added} 个词汇${result.skipped ? `，跳过 ${result.skipped} 个重复项` : ''}`)
  } else {
    ElMessage.info('没有新增词汇：所选词汇均已在词库中')
  }
}
</script>

<style scoped>
.review {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  background: var(--vm-bg);
}
.review-top {
  position: sticky;
  top: 0;
  z-index: 10;
  display: flex;
  align-items: center;
  gap: 24px;
  padding: 16px 32px;
  background: rgba(250, 250, 251, 0.9);
  backdrop-filter: blur(10px);
  border-bottom: 1px solid var(--vm-line);
}
.review-left {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
  flex: 1;
}
.doc-badge {
  width: 36px;
  height: 36px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 9px;
  background: var(--vm-surface);
  border: 1px solid var(--vm-line);
  font-family: var(--vm-mono);
  font-size: 8.5px;
  font-weight: 600;
  color: var(--vm-ink-2);
  flex-shrink: 0;
}
.review-doc {
  min-width: 0;
}
.review-doc-name {
  font-size: 13.5px;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.review-doc-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 2px;
  font-size: 10.5px;
  color: var(--vm-ink-3);
}
.demo-inline {
  color: var(--vm-ink-4);
}
.demo-inline::before {
  content: '·';
  margin-right: 8px;
}
.review-progress {
  width: 220px;
  flex-shrink: 0;
}
.review-progress-text {
  display: block;
  margin-bottom: 7px;
  font-size: 10.5px;
  color: var(--vm-ink-3);
  text-align: center;
  font-variant-numeric: tabular-nums;
}
.review-progress-bar {
  width: 100%;
}
.review-actions {
  display: flex;
  align-items: center;
  gap: 14px;
  flex: 1;
  justify-content: flex-end;
}
.review-selected {
  font-size: 12px;
  color: var(--vm-ink-3);
  font-variant-numeric: tabular-nums;
}

.review-main {
  flex: 1;
  width: 100%;
  max-width: 1360px;
  margin: 0 auto;
  padding: 28px 32px 64px;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 360px;
  gap: 24px;
  align-items: start;
}
.review-done {
  grid-column: 1 / -1;
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
  padding: 14px 18px;
  border-radius: 14px;
  background: var(--vm-success-soft);
  color: var(--vm-success);
  font-size: 12.5px;
}
.review-done p {
  flex: 1;
  min-width: 240px;
  color: var(--vm-success);
}
.done-icon {
  width: 30px;
  height: 30px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 9px;
  background: var(--vm-success-soft);
  color: var(--vm-success);
}
.review-done .row .el-button {
  background: rgba(255, 255, 255, 0.7);
}

.review-list-panel {
  background: var(--vm-surface);
  border: 1px solid var(--vm-line);
  border-radius: var(--vm-radius-lg);
  overflow: hidden;
}
.review-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 16px 22px;
  border-bottom: 1px solid var(--vm-line);
  flex-wrap: wrap;
}
.review-toolbar .chip {
  height: 29px;
  padding: 0 11px;
  font-size: 12px;
}
.review-tools {
  display: flex;
  align-items: center;
  gap: 16px;
}
.review-tools .text-link {
  font-size: 11.5px;
  color: var(--vm-ink-3);
}
.review-tools .text-link:hover {
  color: var(--vm-ink);
}
.cand-list {
  display: flex;
  flex-direction: column;
}
.cand {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 15px 22px;
  border-bottom: 1px solid var(--vm-line);
  cursor: pointer;
  transition: background 0.14s ease;
}
.cand:last-child {
  border-bottom: none;
}
.cand:hover {
  background: var(--vm-surface);
}
.cand.active {
  background: var(--vm-surface-2);
  box-shadow: inset 2px 0 0 var(--vm-ink);
}
.cand.duplicate {
  opacity: 0.62;
}
.cand-check {
  flex-shrink: 0;
}
.cand-main {
  flex: 1;
  min-width: 0;
}
.cand-head {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.cand-word {
  font-size: 14px;
  font-weight: 600;
  letter-spacing: -0.01em;
}
.cand-phonetic {
  font-family: var(--vm-mono);
  font-size: 10px;
  color: var(--vm-ink-4);
}
.cand-pos {
  font-size: 10.5px;
  color: var(--vm-ink-3);
}
.cand-def {
  margin-top: 4px;
  font-size: 12.5px;
  color: var(--vm-ink-2);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.cand-conf {
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  color: var(--vm-ink-3);
  flex-shrink: 0;
}
.cand-conf.high {
  color: var(--vm-success);
}
.cand-conf.mid {
  color: var(--vm-ink-2);
}
.cand-conf.low {
  color: var(--vm-warning);
}
.cand-page {
  font-family: var(--vm-mono);
  font-size: 9.5px;
  color: var(--vm-ink-4);
  flex-shrink: 0;
}
.cand .chev {
  font-size: 11px;
  color: var(--vm-ink-4);
}
.review-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 16px 22px;
  border-top: 1px solid var(--vm-line);
  background: var(--vm-surface);
  flex-wrap: wrap;
}

.review-aside {
  position: sticky;
  top: 92px;
  padding: 26px;
  background: var(--vm-surface);
  border: 1px solid var(--vm-line);
  border-radius: var(--vm-radius-lg);
  min-height: 320px;
}
.edit-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 18px;
}
.edit-kicker {
  font-size: 10px;
  font-weight: 500;
  letter-spacing: 0.1em;
  color: var(--vm-ink-4);
  text-transform: uppercase;
}
.edit-word {
  margin-top: 6px;
  font-size: 24px;
  font-weight: 650;
  letter-spacing: -0.03em;
}
.edit-note.warning {
  display: flex;
  align-items: flex-start;
  gap: 7px;
  padding: 10px 12px;
  margin-bottom: 14px;
  border-radius: 10px;
  background: var(--vm-warning-soft);
  color: var(--vm-warning);
  font-size: 11px;
  line-height: 1.6;
}
.edit-note.warning a {
  text-decoration: underline;
  cursor: pointer;
}
.edit-fields {
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.edit-fields label {
  margin-top: 9px;
  font-size: 11px;
  font-weight: 500;
  color: var(--vm-ink-2);
}
.edit-fields label:first-child {
  margin-top: 0;
}
.edit-context {
  margin-top: 16px;
  padding-top: 14px;
  border-top: 1px solid var(--vm-line);
}
.edit-label {
  font-size: 10.5px;
  color: var(--vm-ink-4);
  margin-bottom: 6px;
}
.edit-quote {
  font-size: 11.5px;
  line-height: 1.65;
  color: var(--vm-ink-2);
}
.edit-actions {
  display: flex;
  gap: 8px;
  margin-top: 18px;
}
.edit-note {
  margin-top: 10px;
  font-size: 10px;
  color: var(--vm-ink-4);
  line-height: 1.6;
}
.aside-title {
  margin-top: 8px;
  font-size: 20px;
  font-weight: 650;
  letter-spacing: -0.03em;
}
.aside-steps {
  list-style: none;
  margin: 20px 0 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.aside-steps li {
  display: flex;
  gap: 10px;
}
.aside-steps li > span {
  width: 20px;
  height: 20px;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 6px;
  background: var(--vm-surface-2);
  color: var(--vm-ink-3);
  font-size: 10px;
  font-weight: 600;
}
.aside-steps strong {
  display: block;
  font-size: 12px;
  font-weight: 600;
  margin-bottom: 2px;
}
.aside-steps p {
  font-size: 11.5px;
  line-height: 1.6;
  color: var(--vm-ink-3);
}
.aside-summary {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  margin-top: 22px;
  padding-top: 18px;
  border-top: 1px solid var(--vm-line);
}
.aside-summary > div {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.aside-summary span {
  font-size: 10.5px;
  color: var(--vm-ink-4);
}
.aside-summary strong {
  font-size: 18px;
  font-weight: 600;
  letter-spacing: -0.02em;
}
.aside-note {
  margin-top: 18px;
  font-size: 10.5px;
  line-height: 1.7;
  color: var(--vm-ink-4);
}
.review-missing {
  max-width: 560px;
  margin: 120px auto;
  background: var(--vm-surface);
  border: 1px solid var(--vm-line);
  border-radius: var(--vm-radius-lg);
}

@media (max-width: 1100px) {
  .review-main {
    grid-template-columns: 1fr;
  }
  .review-aside {
    position: static;
  }
  .review-progress {
    display: none;
  }
}
@media (max-width: 760px) {
  .review-top {
    padding: 12px 18px;
  }
  .review-main {
    padding: 20px 18px 48px;
  }
}

/* ===== V0.3 暖色精修 ===== */
.review {
  background:
    radial-gradient(900px 420px at 88% -120px, rgba(217, 163, 91, 0.16), transparent 65%),
    var(--vm-bg);
}
.review-top {
  padding: 18px 32px;
  background: rgba(248, 243, 234, 0.9);
  border-bottom-color: var(--vm-line);
}
.doc-badge {
  width: 40px;
  height: 40px;
  border-radius: 11px;
  border-color: var(--vm-line);
  background: var(--vm-surface);
  font-size: 9px;
  color: var(--vm-ink-2);
}
.review-doc-name {
  font-size: 15px;
  font-weight: 600;
}
.review-doc-meta {
  font-size: 11.5px;
  color: var(--vm-ink-3);
}
.review-progress-text {
  font-size: 12px;
  color: var(--vm-ink-3);
}
.review-progress-line {
  height: 3px;
}
.review-main {
  max-width: 1380px;
  padding: 30px 32px 64px;
  grid-template-columns: minmax(0, 1fr) 384px;
  gap: 26px;
}
.review-list-panel {
  border-radius: 16px;
  border-color: var(--vm-line);
  box-shadow: var(--vm-shadow-soft);
}
.review-toolbar {
  padding: 18px 24px;
  border-bottom-color: var(--vm-line);
}
.review-toolbar .chip {
  height: 32px;
  padding: 0 13px;
  font-size: 13px;
}
.review-tools {
  gap: 18px;
}
.review-tools .text-link {
  font-size: 12.5px;
}
.cand {
  padding: 17px 24px;
  border-bottom-color: var(--vm-line);
}
.cand:hover {
  background: var(--vm-surface-2);
}
.cand.active {
  background: var(--vm-primary-soft);
  box-shadow: inset 3px 0 0 var(--vm-primary);
}
.cand-word {
  font-family: var(--vm-display);
  font-size: 17px;
  font-weight: 500;
}
.cand-phonetic {
  font-size: 11px;
  color: var(--vm-ink-3);
}
.cand-pos {
  font-size: 12px;
  color: var(--vm-ink-3);
}
.cand-def {
  font-size: 13.5px;
  color: var(--vm-ink-2);
}
.cand-conf {
  font-size: 12px;
}
.cand-conf.high { color: var(--vm-success); }
.cand-conf.low { color: var(--vm-warning); }
.cand-page {
  font-size: 10.5px;
  color: var(--vm-ink-3);
}
.review-footer {
  padding: 16px 24px;
  border-top-color: var(--vm-line);
  background: var(--vm-surface-2);
}
.review-done {
  background: var(--vm-success-soft);
  color: var(--vm-success);
}
.review-done p {
  color: var(--vm-success);
}
.done-icon {
  background: var(--vm-success-soft);
  color: var(--vm-success);
}
.review-aside {
  top: 88px;
  padding: 28px;
  border-radius: 16px;
  border-color: var(--vm-line);
  box-shadow: var(--vm-shadow-soft);
}
.edit-kicker {
  font-size: 11px;
  color: var(--vm-ink-3);
}
.edit-word {
  font-family: var(--vm-display);
  font-size: 27px;
  font-weight: 500;
}
.edit-note.warning {
  font-size: 12px;
  border-radius: 11px;
}
.edit-fields label {
  font-size: 12px;
}
.edit-context {
  border-top-color: var(--vm-line);
}
.edit-label {
  font-size: 11.5px;
  color: var(--vm-ink-3);
}
.edit-quote {
  font-size: 12.5px;
}
.edit-actions {
  margin-top: 20px;
}
.edit-note {
  font-size: 11px;
  color: var(--vm-ink-3);
}
.aside-title {
  font-size: 24px;
  font-weight: 600;
}
.aside-steps li > span {
  background: var(--vm-surface-2);
  color: var(--vm-ink-2);
  font-size: 11px;
}
.aside-steps strong {
  font-size: 13px;
}
.aside-steps p {
  font-size: 12px;
  color: var(--vm-ink-3);
}
.aside-summary span {
  font-size: 11.5px;
  color: var(--vm-ink-3);
}
.aside-summary strong {
  font-family: var(--vm-display);
  font-size: 22px;
  font-weight: 500;
}
.aside-note {
  font-size: 11.5px;
  color: var(--vm-ink-3);
}
.review-selected {
  font-size: 13px;
  color: var(--vm-ink-2);
}
.review-missing {
  border-radius: 16px;
  border-color: var(--vm-line);
  box-shadow: var(--vm-shadow-soft);
}
@media (max-width: 1100px) {
  .review-main {
    grid-template-columns: 1fr;
    padding: 24px 20px 52px;
  }
  .review-aside {
    position: static;
  }
}
@media (max-width: 760px) {
  .review-top {
    padding: 14px 18px;
    gap: 12px;
  }
  .review-top .el-button {
    height: 36px;
  }
  .review-list-panel {
    border-radius: 14px;
  }
  .cand {
    padding: 15px 16px;
  }
  .cand-page {
    display: none;
  }
  .review-footer {
    padding: 14px 16px;
  }
  .review-footer .el-button {
    width: 100%;
  }
}



/* ===== V0.4 neutral light / dark ===== */
.review { background: var(--vm-bg); }
.review-top { background: var(--vm-surface); backdrop-filter: none; }
.doc-badge { background: var(--vm-surface-2); border-color: var(--vm-line); color: var(--vm-ink-2); }
.review-list-panel, .review-aside, .review-missing { box-shadow: none; }
.cand:hover { background: var(--vm-surface-2); }
.cand.active { background: var(--vm-primary-soft); box-shadow: inset 3px 0 0 var(--vm-primary); }
.review-footer { background: var(--vm-surface-2); }
.review-done .row .el-button { background: var(--vm-surface); }
.aside-steps li > span { background: var(--vm-surface-2); }



/* ===== V0.5 Apple ===== */
.review { background: var(--vm-bg); }
.review-top {
  background: var(--vm-material);
  backdrop-filter: saturate(180%) blur(20px);
  -webkit-backdrop-filter: saturate(180%) blur(20px);
  border-bottom: 0.5px solid var(--vm-line);
}
.review-list-panel, .review-aside, .review-missing {
  border-radius: 24px;
  box-shadow: var(--vm-shadow-soft);
}
.review-toolbar { padding: 14px 20px; }
.cand { padding: 16px 22px; }
.cand:hover { background: var(--vm-control-bg); }
.cand.active { background: var(--vm-primary-soft); box-shadow: inset 3px 0 0 var(--vm-primary); }
.review-done { border-radius: 16px; }
.review-footer { background: var(--vm-control-bg); }

</style>
