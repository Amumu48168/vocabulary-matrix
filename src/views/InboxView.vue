<template>
  <div class="page inbox-page">
    <PageHeader title="待整理" :count="`${store.documents.length} 份资料`" subtitle="把资料变成自己的词：上传 → 校对 → 收录。">
      <template #actions>
        <el-button type="primary" @click="pickFile">
          <el-icon><Upload /></el-icon>上传资料
        </el-button>
      </template>
    </PageHeader>

    <!-- 紧凑上传区：不抢资料列表的注意力 -->
    <section
      class="upload-zone"
      :class="{ dragging }"
      @click="pickFile"
      @dragover.prevent="dragging = true"
      @dragleave.prevent="dragging = false"
      @drop.prevent="handleDrop"
    >
      <input
        ref="fileInput"
        type="file"
        class="file-input"
        accept=".pdf,.docx,.xlsx,.csv,.txt"
        @change="handleFileChange"
      />
      <span class="upload-icon"><el-icon><UploadFilled /></el-icon></span>
      <div class="upload-copy">
        <p class="upload-title">把资料放进待整理</p>
        <p class="upload-sub">拖入 PDF / Word / Excel / TXT，或选择本地文件</p>
      </div>
      <div class="upload-actions" @click.stop>
        <el-button type="primary" plain @click="pickFile">选择文件</el-button>
        <el-button text @click="useDemoFile">使用演示文件</el-button>
      </div>
      <p class="upload-note">原型演示：不会真实上传或解析；重复词条会自动跳过。</p>
    </section>

    <section v-if="uploads.length" class="task-list" aria-label="上传任务">
      <div v-for="task in uploads" :key="task.id" class="task-row">
        <span class="task-name">{{ task.fileName }}</span>
        <div class="task-bar"><span :style="{ width: `${task.progress}%` }" :class="{ failed: task.failed }"></span></div>
        <span class="task-message" :class="{ failed: task.failed }">{{ task.message }}</span>
        <button v-if="task.result" type="button" class="text-link primary" @click="goReview(task.result.docId)">
          去校对
        </button>
        <button v-else-if="!task.failed" type="button" class="task-close" aria-label="移除任务" @click="removeUpload(task.id)">
          <el-icon><Close /></el-icon>
        </button>
        <button v-else type="button" class="text-link" @click="removeUpload(task.id)">移除</button>
      </div>
    </section>

    <section class="inbox-section">
      <div class="inbox-section-head">
        <div>
          <h2 class="inbox-title">资料</h2>
          <p class="inbox-sub">点击资料进入校对工作区；收录后的词才进入词汇矩阵。</p>
        </div>
        <div class="inbox-tabs" role="tablist" aria-label="资料状态">
          <button
            v-for="tab in statusTabs"
            :key="tab.value"
            type="button"
            :class="{ active: statusFilter === tab.value }"
            role="tab"
            :aria-selected="statusFilter === tab.value"
            @click="statusFilter = tab.value"
          >
            {{ tab.label }}
            <span>{{ tab.count }}</span>
          </button>
        </div>
      </div>

      <div v-if="filteredDocuments.length" class="doc-list panel">
        <div
          v-for="doc in filteredDocuments"
          :key="doc.id"
          class="doc-row"
          role="button"
          tabindex="0"
          @click="openDocument(doc)"
          @keydown.enter="openDocument(doc)"
        >
          <span class="doc-type">{{ DOC_TYPE_META[doc.type].label }}</span>
          <div class="doc-main">
            <p class="doc-name">{{ doc.name }}</p>
            <p class="doc-meta">
              {{ formatSize(doc.sizeKB) }}
              <span v-if="doc.pages"> · {{ doc.pages }} 页</span>
              · {{ timeAgo(doc.uploadedAt) }}
            </p>
          </div>
          <div class="doc-extract">
            <strong>{{ doc.status === 'reviewed' ? doc.acceptedCount : doc.candidateCount }}</strong>
            <span>{{ doc.status === 'reviewed' ? '已收录' : '候选词' }}</span>
          </div>
          <span class="doc-status" :class="doc.status"><span class="status-dot"></span>{{ DOC_STATUS_META[doc.status].label }}</span>
          <el-dropdown trigger="click" @click.stop>
            <button type="button" class="icon-btn sm" aria-label="更多操作" @click.stop>
              <el-icon><MoreFilled /></el-icon>
            </button>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item @click="openDocument(doc)">打开校对工作区</el-dropdown-item>
                <el-dropdown-item v-if="doc.status === 'failed'" @click="showFailure(doc)">查看失败原因</el-dropdown-item>
                <el-dropdown-item divided @click="removeDocument(doc)">删除资料</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
          <el-icon class="doc-chevron"><ArrowRight /></el-icon>
        </div>
      </div>

      <EmptyState
        v-else-if="!store.documents.length"
        :icon="Files"
        title="待整理还是空的"
        description="上传一份资料，系统会提取候选词，等你校对后收入词汇矩阵。"
      >
        <el-button type="primary" @click="pickFile">选择文件</el-button>
        <el-button @click="useDemoFile">使用演示文件</el-button>
      </EmptyState>

      <div v-else class="inbox-empty panel">
        <p>这个状态下没有资料</p>
        <button type="button" class="text-link primary" @click="statusFilter = 'all'">查看全部</button>
      </div>
    </section>

    <p class="demo-note"><span class="demo-dot"></span>演示数据 · 资料不会上传到任何服务器</p>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { ArrowRight, Close, Files, MoreFilled, Upload, UploadFilled } from '@element-plus/icons-vue'
import type { DocFile, DocFileType, UploadStage } from '@/types'
import { useAppStore } from '@/stores/app'
import { formatSize, timeAgo, uid } from '@/utils'
import { DOC_STATUS_META, DOC_TYPE_META } from '@/utils/display'
import PageHeader from '@/components/common/PageHeader.vue'
import EmptyState from '@/components/common/EmptyState.vue'

interface UploadTask {
  id: string
  fileName: string
  fileType: DocFileType
  sizeKB: number
  progress: number
  stage: UploadStage
  message: string
  failed: boolean
  result: { docId: string; candidateCount: number; duplicateCount: number } | null
}

type StatusFilter = 'all' | DocFile['status']

const store = useAppStore()
const router = useRouter()

const fileInput = ref<HTMLInputElement | null>(null)
const dragging = ref(false)
const uploads = ref<UploadTask[]>([])
const timers = new Map<string, ReturnType<typeof setInterval>>()
const demoIndex = ref(0)
const statusFilter = ref<StatusFilter>('all')

const demoFiles: Array<{ name: string; type: DocFileType; sizeKB: number }> = [
  { name: '雅思阅读-新题源.pdf', type: 'pdf', sizeKB: 1620 },
  { name: '课程词汇-第四周.xlsx', type: 'xlsx', sizeKB: 58 },
  { name: '会议表达补充.docx', type: 'docx', sizeKB: 86 },
]

const sortedDocuments = computed(() =>
  [...store.documents].sort((a, b) => (a.uploadedAt < b.uploadedAt ? 1 : -1)),
)

const filteredDocuments = computed(() =>
  statusFilter.value === 'all'
    ? sortedDocuments.value
    : sortedDocuments.value.filter((doc) => doc.status === statusFilter.value),
)

const statusTabs = computed(() => {
  const counts = store.documents.reduce<Record<string, number>>((acc, doc) => {
    acc[doc.status] = (acc[doc.status] ?? 0) + 1
    return acc
  }, {})
  return [
    { value: 'all' as const, label: '全部', count: store.documents.length },
    { value: 'pending' as const, label: '待校对', count: counts.pending ?? 0 },
    { value: 'reviewed' as const, label: '已校对', count: counts.reviewed ?? 0 },
    { value: 'failed' as const, label: '失败', count: counts.failed ?? 0 },
  ]
})

function pickFile() {
  fileInput.value?.click()
}

function detectType(fileName: string): DocFileType | null {
  const ext = fileName.split('.').pop()?.toLowerCase() ?? ''
  if (['pdf', 'docx', 'xlsx', 'csv', 'txt'].includes(ext)) return ext as DocFileType
  return null
}

function handleFileChange(event: Event) {
  const target = event.target as HTMLInputElement
  const file = target.files?.[0]
  target.value = ''
  if (file) handleIncomingFile(file.name, Math.round(file.size / 1024))
}

function handleDrop(event: DragEvent) {
  dragging.value = false
  const file = event.dataTransfer?.files?.[0]
  if (file) handleIncomingFile(file.name, Math.round(file.size / 1024))
}

function handleIncomingFile(fileName: string, sizeKB: number) {
  const type = detectType(fileName)
  if (!type) {
    ElMessage.warning('暂不支持该格式，请选择 PDF / DOCX / XLSX / CSV / TXT')
    return
  }
  if (sizeKB > 20 * 1024) {
    ElMessage.warning('演示上限为 20 MB，请选择更小的文件')
    return
  }
  startUpload(fileName, type, Math.max(1, sizeKB))
}

function useDemoFile() {
  const file = demoFiles[demoIndex.value % demoFiles.length]
  demoIndex.value += 1
  if (file) startUpload(file.name, file.type, file.sizeKB)
}

function startUpload(fileName: string, fileType: DocFileType, sizeKB: number) {
  const task: UploadTask = {
    id: uid('up'),
    fileName,
    fileType,
    sizeKB,
    progress: 6,
    stage: 'uploading',
    message: '上传中…',
    failed: false,
    result: null,
  }
  uploads.value.unshift(task)
  const steps: Array<{ progress: number; stage: UploadStage; message: string }> = [
    { progress: 30, stage: 'uploading', message: '上传中…' },
    { progress: 55, stage: 'parsing', message: '解析文档…' },
    { progress: 78, stage: 'extracting', message: '提取候选词…' },
    { progress: 92, stage: 'deduping', message: '与词库去重…' },
  ]
  let index = 0
  const timer = setInterval(() => {
    index += 1
    if (index <= steps.length) {
      const step = steps[index - 1]
      if (!step) return
      task.progress = step.progress
      task.stage = step.stage
      task.message = step.message
      return
    }
    clearInterval(timer)
    timers.delete(task.id)
    const result = store.simulateUpload(fileName, fileType, sizeKB)
    task.progress = 100
    if (!result) {
      task.failed = true
      task.stage = 'error'
      task.message = '演示词池已用完，可在设置中重置演示数据'
      ElMessage.warning('演示词池已用完，请在设置中重置演示数据')
      return
    }
    task.stage = 'done'
    task.message = `已完成 · ${result.candidateCount} 个候选词，跳过 ${result.duplicateCount} 个重复项`
    task.result = {
      docId: result.document.id,
      candidateCount: result.candidateCount,
      duplicateCount: result.duplicateCount,
    }
    ElMessage.success(`「${fileName}」解析完成，点击资料开始校对`)
  }, 560)
  timers.set(task.id, timer)
}

function removeUpload(id: string) {
  const timer = timers.get(id)
  if (timer) clearInterval(timer)
  timers.delete(id)
  uploads.value = uploads.value.filter((task) => task.id !== id)
}

function openDocument(doc: DocFile) {
  if (doc.status === 'processing') {
    ElMessage.info('演示数据：该资料为静态「提取中」状态，不会真实解析。')
    return
  }
  if (doc.status === 'failed') {
    showFailure(doc)
    return
  }
  router.push({ name: 'document-review', params: { documentId: doc.id } })
}

function goReview(documentId: string) {
  router.push({ name: 'document-review', params: { documentId } })
}

function showFailure(doc: DocFile) {
  ElMessageBox.alert(doc.errorMessage ?? '该资料处理失败，未生成候选词。', `处理失败 · ${doc.name}`, {
    confirmButtonText: '知道了',
    type: 'error',
  })
}

async function removeDocument(doc: DocFile) {
  try {
    await ElMessageBox.confirm(
      `「${doc.name}」将移入最近删除，可随时恢复。原型不会删除任何真实文件。`,
      '删除资料',
      { confirmButtonText: '删除', cancelButtonText: '取消', type: 'warning' },
    )
  } catch {
    return
  }
  store.deleteDocument(doc.id)
  ElMessage.success('已移入最近删除')
}

onBeforeUnmount(() => {
  timers.forEach((timer) => clearInterval(timer))
  timers.clear()
})
</script>

<style scoped>
.inbox-page {
  gap: 24px;
}
.upload-zone {
  position: relative;
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 16px 18px;
  border: 1.5px dashed var(--vm-line-strong);
  border-radius: 18px;
  background: var(--vm-surface);
  cursor: pointer;
  transition: border-color 0.18s ease, background 0.18s ease;
}
.upload-zone:hover,
.upload-zone.dragging {
  border-color: var(--vm-primary);
  background: var(--vm-surface-2);
}
.file-input {
  display: none;
}
.upload-icon {
  width: 42px;
  height: 42px;
  flex: 0 0 42px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 12px;
  background: var(--vm-surface-2);
  color: var(--vm-ink-2);
  font-size: 19px;
}
.upload-copy {
  min-width: 0;
}
.upload-title {
  margin: 0;
  font-size: 14.5px;
  font-weight: 650;
  letter-spacing: -0.01em;
}
.upload-sub {
  margin: 4px 0 0;
  font-size: 11.5px;
  color: var(--vm-ink-3);
}
.upload-actions {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-left: auto;
  flex: 0 0 auto;
}
.upload-note {
  margin: 0;
  max-width: 180px;
  font-size: 10px;
  line-height: 1.45;
  color: var(--vm-ink-4);
  text-align: right;
}
.task-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.task-row {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 38px;
  padding: 0 12px;
  border-radius: 10px;
  background: var(--vm-surface);
  border: 1px solid var(--vm-line);
  font-size: 11px;
}
.task-name {
  min-width: 0;
  flex: 0 1 180px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--vm-ink-2);
}
.task-bar {
  flex: 1;
  height: 4px;
  border-radius: 99px;
  background: var(--vm-surface-3);
  overflow: hidden;
}
.task-bar span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--vm-primary);
  transition: width 220ms ease;
}
.task-bar span.failed {
  background: var(--vm-danger);
}
.task-message {
  flex: 1 1 220px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--vm-ink-4);
}
.task-message.failed {
  color: var(--vm-danger);
}
.task-close {
  border: 0;
  background: transparent;
  color: var(--vm-ink-4);
  cursor: pointer;
  padding: 4px;
}
.inbox-section {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.inbox-section-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 18px;
}
.inbox-title {
  margin: 0;
  font-size: 18px;
  font-weight: 650;
  letter-spacing: -0.02em;
}
.inbox-sub {
  margin: 5px 0 0;
  font-size: 11.5px;
  color: var(--vm-ink-4);
}
.inbox-tabs {
  display: inline-flex;
  gap: 2px;
  padding: 3px;
  border-radius: 10px;
  background: var(--vm-surface-2);
  border: 1px solid var(--vm-line);
  flex: 0 0 auto;
}
.inbox-tabs button {
  height: 30px;
  padding: 0 10px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: var(--vm-ink-3);
  font: 500 11px/1 var(--vm-font);
  cursor: pointer;
  white-space: nowrap;
}
.inbox-tabs button span {
  margin-left: 4px;
  color: var(--vm-ink-4);
  font-variant-numeric: tabular-nums;
}
.inbox-tabs button.active {
  background: var(--vm-surface);
  color: var(--vm-ink);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
}
.inbox-tabs button.active span {
  color: var(--vm-ink-3);
}
.doc-list {
  padding: 0 18px;
  border-radius: 20px;
  overflow: hidden;
}
.doc-row {
  display: grid;
  grid-template-columns: 42px minmax(0, 1fr) 92px 92px 30px 16px;
  align-items: center;
  gap: 14px;
  min-height: 72px;
  border-bottom: 1px solid var(--vm-line);
  cursor: pointer;
  transition: background 160ms ease;
}
.doc-row:last-child {
  border-bottom: 0;
}
.doc-row:hover {
  background: var(--vm-surface-2);
}
.doc-type {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border-radius: 9px;
  background: var(--vm-surface-2);
  color: var(--vm-ink-3);
  font-size: 8.5px;
  font-weight: 700;
  letter-spacing: 0.02em;
}
.doc-main {
  min-width: 0;
}
.doc-name {
  margin: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 13.5px;
  font-weight: 600;
  color: var(--vm-ink);
}
.doc-meta {
  margin: 5px 0 0;
  font-size: 10.5px;
  color: var(--vm-ink-4);
}
.doc-extract {
  text-align: right;
}
.doc-extract strong {
  display: block;
  font-size: 15px;
  font-weight: 650;
  color: var(--vm-ink);
  font-variant-numeric: tabular-nums;
}
.doc-extract span {
  display: block;
  margin-top: 2px;
  font-size: 9.5px;
  color: var(--vm-ink-4);
}
.doc-status {
  justify-self: start;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 24px;
  padding: 0 8px;
  border-radius: 99px;
  background: var(--vm-surface-2);
  color: var(--vm-ink-3);
  font-size: 10px;
  white-space: nowrap;
}
.status-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: currentColor;
  opacity: 0.7;
}
.doc-status.pending {
  background: rgba(255, 159, 10, 0.12);
  color: var(--vm-warning);
}
.doc-status.processing {
  background: var(--vm-primary-soft);
  color: var(--vm-primary-ink);
}
.doc-status.reviewed {
  background: var(--vm-success-soft);
  color: var(--vm-success);
}
.doc-status.failed {
  background: var(--vm-danger-soft);
  color: var(--vm-danger);
}
.doc-chevron {
  color: var(--vm-ink-4);
}
.inbox-empty {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 18px 20px;
  border-radius: 18px;
  font-size: 12px;
  color: var(--vm-ink-3);
}
.inbox-empty p {
  margin: 0;
}
.demo-note {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 10.5px;
  color: var(--vm-ink-4);
}
@media (max-width: 900px) {
  .upload-zone {
    flex-wrap: wrap;
  }
  .upload-actions {
    margin-left: 56px;
  }
  .upload-note {
    flex-basis: 100%;
    max-width: none;
    text-align: left;
    padding-left: 56px;
  }
  .inbox-section-head {
    flex-direction: column;
    align-items: flex-start;
  }
  .doc-row {
    grid-template-columns: 36px minmax(0, 1fr) 72px 24px 14px;
    gap: 10px;
  }
  .doc-type {
    width: 30px;
    height: 30px;
  }
  .doc-status {
    display: none;
  }
  .inbox-tabs {
    width: 100%;
    overflow-x: auto;
  }
  .inbox-tabs button {
    flex: 1;
  }
}
@media (max-width: 640px) {
  .upload-zone {
    padding: 14px;
  }
  .upload-icon {
    width: 36px;
    height: 36px;
    flex-basis: 36px;
  }
  .upload-actions {
    margin-left: 50px;
    flex-wrap: wrap;
  }
  .upload-note {
    display: none;
  }
  .doc-list {
    padding: 0 12px;
  }
  .doc-row {
    grid-template-columns: 30px minmax(0, 1fr) 20px;
    gap: 8px;
    min-height: 64px;
  }
  .doc-extract {
    display: none;
  }
  .doc-chevron {
    display: none;
  }
  .task-row {
    flex-wrap: wrap;
    padding: 8px 10px;
  }
  .task-name {
    flex-basis: 100%;
  }
  .task-message {
    flex-basis: 100%;
  }
}
</style>
