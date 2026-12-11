<template>
  <V1DataDialogShell :title="task?.status === 'action' ? '导入预览' : '词汇导入'" :wide="Boolean(task)">
  <section class="v1-page v1-import-page v1-a514-data-content" :class="{ 'has-task': task }">
    <p class="v1-form-hint">CSV/JSON 标准模板 · 真实文件解析 · 预览后确认写入共享词库。</p>

    <div class="v1-data-layout">
      <section class="v1-data-panel">
        <h2>选择标准文件</h2>
        <div class="v1-template-actions">
          <button type="button" class="v1-button v1-button--secondary" @click="downloadTemplate('csv')">下载 CSV 模板</button>
          <button type="button" class="v1-button v1-button--secondary" @click="downloadTemplate('json')">下载 JSON 模板</button>
          <span class="v1-form-hint">一次 1 个文件 · 最大 10MB · 最多 10000 行 · 不支持 Excel/Anki</span>
        </div>
        <label class="v1-file-drop">
          <input type="file" accept=".csv,.json" aria-label="选择 CSV 或 JSON 文件" @change="onFileChange" />
          <strong>{{ selectedFile ? selectedFile.name : '选择 CSV 或 JSON 文件' }}</strong>
          <span>{{ selectedFile ? `${formatBytes(selectedFile.size)} · 等待校验` : '字段：term, partOfSpeech, definition' }}</span>
        </label>
        <label class="v1-form-row"><span>目标单词本（可选）</span>
          <select v-model="targetNotebookId">
            <option value="">不加入单词本</option>
            <option v-for="notebook in library.activeNotebooks" :key="notebook.id" :value="notebook.id">{{ notebook.name }}</option>
          </select>
        </label>
        <div v-if="createError" class="v1-data-error">{{ createError }}</div>
        <button type="button" class="v1-button v1-button--primary" :disabled="!selectedFile || Boolean(activeImport)" @click="startImport">
          创建模拟校验任务
        </button>
        <p v-if="activeImport" class="v1-form-hint">
          当前已有进行中的词汇导入；每账户同时只允许一个。
          <button type="button" class="v1-text-button" @click="resumeTask(activeImport.id)">继续处理</button>
        </p>
      </section>

      <section v-if="task" class="v1-data-panel v1-import-preview">
        <div class="v1-data-panel-head">
          <div>
            <h2>2. 预览与确认</h2>
            <p>{{ task.title }} · {{ task.stage }}</p>
          </div>
          <span class="v1-status-badge" :class="task.status">{{ statusLabel(task.status) }}</span>
        </div>

        <div v-if="(task.status === 'waiting' || task.status === 'running') && (task.processedIndex ?? 0) === 0" class="v1-data-loading">
          <div class="v1-progress v1-progress--indeterminate"><span></span></div>
          <span>模拟校验/后台查词中；刷新后从任务中心继续。</span>
        </div>

        <template v-else-if="task.status === 'action' && task.previewRows">
          <p class="v1-form-hint">
            以下是真实解析结果。可编辑词、词性、释义；缺失释义可人工补充或跳过，确认后写入有效词库。
          </p>
          <div v-if="task.previewCounts" class="v1-import-counts">
            <span>新增 {{ task.previewCounts.new }}</span>
            <span>合并 {{ task.previewCounts.merge }}</span>
            <span>重复 {{ task.previewCounts.duplicate }}</span>
            <span>无效 {{ task.previewCounts.invalid }}</span>
            <span>缺释义 {{ task.previewCounts.lookupMissing }}</span>
            <span>回收站冲突 {{ task.previewCounts.trashConflict }}</span>
          </div>
          <div class="v1-import-table-wrap">
            <table class="v1-table v1-import-table">
              <thead><tr><th>#</th><th>词/短语</th><th>词性</th><th>释义</th><th>状态/原因</th></tr></thead>
              <tbody>
                <tr v-for="row in task.previewRows" :key="row.id">
                  <td>{{ row.rowNumber }}</td>
                  <td><input :value="row.term" @input="editRow(row.id, 'term', $event)" /></td>
                  <td><input :value="row.partOfSpeech" @input="editRow(row.id, 'partOfSpeech', $event)" /></td>
                  <td><input :value="row.definition" @input="editRow(row.id, 'definition', $event)" /></td>
                  <td><span class="v1-import-status" :class="row.status">{{ row.status }}</span><small>{{ row.reason }}</small></td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="v1-data-actions">
            <button type="button" class="v1-button v1-button--primary" @click="confirmImport">确认写入词库</button>
            <button type="button" class="v1-button v1-button--ghost" @click="cancelTask">取消（保留预览）</button>
            <span class="v1-form-hint">写入为逐项真实结果；取消保留已成功项，不回滚。</span>
          </div>
        </template>

        <template v-else-if="task.status === 'running' && (task.processedIndex ?? 0) > 0 && task.previewRows">
          <div class="v1-import-counts">
            <span>已处理 {{ task.processedIndex }} / {{ task.previewRows.length }}</span>
            <span>新增 {{ task.resultCounts?.added ?? 0 }}</span>
            <span>合并 {{ task.resultCounts?.merged ?? 0 }}</span>
          </div>
          <div class="v1-progress"><span :style="{ width: `${task.progress ?? 0}%` }"></span></div>
          <button type="button" class="v1-button v1-button--ghost" @click="cancelTask">取消写入（保留已成功项）</button>
        </template>

        <template v-else-if="task.status === 'completed' || task.status === 'failed' || task.status === 'cancelled'">
          <div class="v1-import-result">
            <strong>{{ task.status === 'completed' ? '导入完成' : task.status === 'cancelled' ? '已取消' : '导入失败' }}</strong>
            <p>{{ task.reason }}</p>
            <ul>
              <li>新增：{{ task.resultCounts?.added ?? 0 }}</li>
              <li>合并：{{ task.resultCounts?.merged ?? 0 }}</li>
              <li>重复：{{ task.resultCounts?.duplicate ?? 0 }}</li>
              <li>失败：{{ task.resultCounts?.failed ?? 0 }}</li>
              <li>跳过：{{ task.resultCounts?.skipped ?? 0 }}</li>
            </ul>
            <button v-if="task.status !== 'completed'" type="button" class="v1-button v1-button--secondary" @click="retryTask">重试并重新校验</button>
            <button type="button" class="v1-button v1-button--ghost" @click="resetTask">开始新导入</button>
          </div>
        </template>
      </section>
    </div>

    <section class="v1-data-panel">
      <div class="v1-data-panel-head">
        <h2>最近导入</h2>
        <RouterLink to="/v1/data/export" class="v1-text-button">前往数据导出 →</RouterLink>
      </div>
      <div v-if="imports.length" class="v1-data-history">
        <button v-for="item in imports.slice(0, 6)" :key="item.id" type="button" @click="resumeTask(item.id)">
          <strong>{{ item.fileName }}</strong>
          <span>{{ statusLabel(item.status) }} · {{ formatTime(item.createdAt) }} · {{ item.stage }}</span>
        </button>
      </div>
      <p v-else class="v1-form-hint">尚无词汇导入历史。所有数据为当前账户隔离的合成原型数据。</p>
    </section>
    <div class="v1-page-actions v1-a514-data-footer"><button type="button" class="v1-button v1-button--ghost" @click="openTaskCenter">任务中心</button></div>
  </section>
  </V1DataDialogShell>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import V1DataDialogShell from '@/v1/components/data/V1DataDialogShell.vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { useV1LibraryStore } from '@/v1/stores/library'
import { useV1TaskCenterStore } from '@/v1/tasks/store'
import { IMPORT_CSV_TEMPLATE, IMPORT_JSON_TEMPLATE, parseImportFile } from '@/v1/data/import-file'
import type { V1ImportPreviewRow } from '@/v1/tasks/types'

const library = useV1LibraryStore()
const tasks = useV1TaskCenterStore()
const route = useRoute()
const router = useRouter()
const selectedFile = ref<File | null>(null)
const targetNotebookId = ref('')
const createError = ref('')
const taskId = ref(typeof route.query.task === 'string' ? route.query.task : '')

const task = computed(() => {
  const selected = taskId.value ? tasks.getDataTask(taskId.value) : undefined
  return selected?.kind === 'import' ? selected : undefined
})
const activeImport = computed(() => tasks.activeImport())
const imports = computed(() => tasks.dataTasks.filter((item) => item.kind === 'import'))

onMounted(() => {
  if (!taskId.value) taskId.value = activeImport.value?.id ?? ''
})

watch(
  () => route.query.task,
  (value) => {
    taskId.value = typeof value === 'string' ? value : ''
  },
)

async function openTaskCenter(): Promise<void> {
  await router.replace({ path: '/v1/settings', query: { category: 'data' } })
  window.dispatchEvent(new CustomEvent('vm-v1:open-tasks'))
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

function formatTime(value: string): string {
  return new Intl.DateTimeFormat('zh-CN', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Shanghai' }).format(new Date(value))
}

function statusLabel(status: string): string {
  return { waiting: '等待校验', running: '运行中', action: '待确认', completed: '已完成', failed: '失败', cancelled: '已取消' }[status] ?? status
}

function downloadTemplate(format: 'csv' | 'json'): void {
  const content = format === 'csv' ? IMPORT_CSV_TEMPLATE : IMPORT_JSON_TEMPLATE
  const blob = new Blob([format === 'csv' ? `\uFEFF${content}` : content], {
    type: format === 'csv' ? 'text/csv;charset=utf-8' : 'application/json;charset=utf-8',
  })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `vocabulary-import-template.${format}`
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}

function onFileChange(event: Event): void {
  const input = event.target as HTMLInputElement
  selectedFile.value = input.files?.[0] ?? null
  createError.value = ''
}

async function startImport(): Promise<void> {
  createError.value = ''
  if (!selectedFile.value) return
  const name = selectedFile.value.name.toLowerCase()
  const format = name.endsWith('.json') ? 'json' : name.endsWith('.csv') ? 'csv' : ''
  if (!format) {
    createError.value = '仅支持 .csv 或 .json 标准文件'
    return
  }
  if (selectedFile.value.size > 10 * 1024 * 1024) {
    createError.value = '文件超过 10MB 上限'
    return
  }
  const text = await selectedFile.value.text()
  const parsed = parseImportFile(format, text)
  if (!parsed.ok) {
    createError.value = parsed.reason
    return
  }
  const created = tasks.createImportTask({
    fileName: selectedFile.value.name,
    format,
    rows: parsed.rows,
    targetNotebookId: targetNotebookId.value || null,
  })
  if (created.status === 'failed') {
    createError.value = created.reason
    return
  }
  taskId.value = created.task.id
  await router.replace({ path: '/v1/data/import', query: { task: created.task.id } })
  ElMessage.success('已创建模拟校验任务；完成后进入待确认')
}

function resumeTask(id: string): void {
  taskId.value = id
  void router.replace({ path: '/v1/data/import', query: { task: id } })
}

function editRow(rowId: string, field: keyof Pick<V1ImportPreviewRow, 'term' | 'partOfSpeech' | 'definition'>, event: Event): void {
  if (!task.value) return
  tasks.updateImportRow(task.value.id, rowId, { [field]: (event.target as HTMLInputElement).value })
}

function confirmImport(): void {
  if (!task.value) return
  const result = tasks.confirmImportTask(task.value.id)
  if (result.status === 'failed') ElMessage.warning(result.reason ?? '无法确认导入')
  else ElMessage.success('已开始逐项写入；可在任务中心查看进度')
}

function cancelTask(): void {
  if (!task.value) return
  tasks.cancelDataTask(task.value.id)
  ElMessage.success('已取消；已完成写入项保留')
}

function retryTask(): void {
  if (!task.value) return
  const result = tasks.retryDataTask(task.value.id)
  if (result.status === 'failed') ElMessage.warning(result.reason)
  else if (result.status === 'created') resumeTask(result.task.id)
}

function resetTask(): void {
  taskId.value = ''
  selectedFile.value = null
  createError.value = ''
  void router.replace({ path: '/v1/data/import' })
}
</script>
