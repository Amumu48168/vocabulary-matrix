<template>
  <V1DataDialogShell title="数据导出" :wide="Boolean(activeTask)">
  <section class="v1-page v1-export-page v1-a514-data-content" :class="{ 'has-task': activeTask }">


    <div class="v1-data-layout">
      <section class="v1-data-panel">
        <label class="v1-form-row"><span>导出范围</span>
          <select v-model="range" aria-label="导出范围"><option v-for="option in rangeOptions" :key="option.value" :value="option.value">{{ option.label }}</option></select>
        </label>
        <label class="v1-form-row"><span>文件格式</span>
          <select v-model="format" aria-label="文件格式"><option value="csv">CSV</option><option value="json">JSON</option></select>
        </label>
        <p class="v1-form-hint">
          仅有效业务数据；排除回收站/已删除子内容。学习历史保留已删除词汇快照。
          导出不是完整备份，不恢复历史熟练度。CSV 会对公式起始符转义，JSON 可校验。
          文件保留 24 小时，过期不可下载。
        </p>
        <button type="button" class="v1-button v1-button--primary" @click="createExport">生成模拟导出任务</button>
        <p v-if="createError" class="v1-data-error">{{ createError }}</p>
      </section>

      <section v-if="activeTask" class="v1-data-panel">
        <div class="v1-data-panel-head">
          <h2>当前导出任务</h2>
          <button v-if="activeTask" type="button" class="v1-text-button" @click="selectTask('')">关闭</button>
        </div>
        <div v-if="!activeTask" class="v1-form-hint">从左侧生成一个导出任务；所有文件都绑定当前账户与当前会话。</div>
        <template v-else>
          <p><strong>{{ activeTask.title }}</strong> · {{ activeTask.stage }}</p>
          <div v-if="activeTask.status === 'waiting' || activeTask.status === 'running'" class="v1-data-loading">
            <div class="v1-progress v1-progress--indeterminate"><span></span></div>
            <span>模拟生成文件；刷新后从任务中心恢复。</span>
          </div>
          <div v-else-if="activeTask.status === 'completed'" class="v1-export-result">
            <p>文件：{{ activeTask.exportFileName }}</p>
            <p>范围：{{ (activeTask.ranges ?? []).join(', ') }} · 格式：{{ activeTask.exportFormat?.toUpperCase() }}</p>
            <p>过期时间：{{ formatTime(activeTask.expiresAt) }}（24 小时）</p>
            <button type="button" class="v1-button v1-button--primary" @click="download(activeTask.id)">下载真实生成文件</button>
            <button type="button" class="v1-button v1-button--secondary" @click="regenerate(activeTask.id)">重新生成</button>
          </div>
          <div v-else class="v1-data-error">
            {{ activeTask.reason }}
            <button type="button" class="v1-text-button" @click="retry(activeTask.id)">重试</button>
          </div>
        </template>
      </section>
    </div>

    <section class="v1-data-panel">
      <div class="v1-data-panel-head">
        <h2>导出历史</h2>
        <span class="v1-form-hint">文件所有权绑定账户与会话；24 小时后不可下载，历史仍保留。</span>
      </div>
      <div v-if="exports.length" class="v1-data-history">
        <button v-for="item in exports.slice(0, 8)" :key="item.id" type="button" @click="selectTask(item.id)">
          <strong>{{ item.exportFileName ?? item.title }}</strong>
          <span>{{ statusLabel(item.status) }} · {{ formatTime(item.endedAt ?? item.createdAt) }} · {{ item.expiresAt ? `过期 ${formatTime(item.expiresAt)}` : '未生成' }}</span>
        </button>
      </div>
      <p v-else class="v1-form-hint">尚无导出历史。</p>
    </section>
    <div class="v1-page-actions v1-a514-data-footer"><button type="button" class="v1-button v1-button--ghost" @click="openTaskCenter">任务中心</button></div>
  </section>
  </V1DataDialogShell>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import V1DataDialogShell from '@/v1/components/data/V1DataDialogShell.vue'
import { ElMessage } from 'element-plus'
import { useV1TaskCenterStore } from '@/v1/tasks/store'
import type { V1ExportFormat, V1ExportRange } from '@/v1/data/export-file'

const tasks = useV1TaskCenterStore()
const route = useRoute()
const router = useRouter()
const range = ref<V1ExportRange>('words')
const format = ref<V1ExportFormat>('csv')
const activeTaskId = ref(typeof route.query.task === 'string' ? route.query.task : '')
const createError = ref('')

const rangeOptions: Array<{ value: V1ExportRange; label: string; description: string }> = [
  { value: 'words', label: '个人词库', description: '有效词、释义、单词本、分数与来源' },
  { value: 'notebooks', label: '单词本', description: '有效单词本与当前有效词列表' },
  { value: 'learning', label: '学习记录', description: '会话、反馈事件与已删除词快照' },
]
const exports = computed(() => tasks.dataTasks.filter((task) => task.kind === 'export'))
const activeTask = computed(() => {
  const selected = activeTaskId.value ? tasks.getDataTask(activeTaskId.value) : undefined
  return selected?.kind === 'export' ? selected : undefined
})

watch(() => route.query.task, value => {
  activeTaskId.value = typeof value === 'string' ? value : ''
})

function selectTask(id: string): void {
  activeTaskId.value = id
  void router.replace({ path: '/v1/data/export', query: id ? { task: id } : {} })
}

async function openTaskCenter(): Promise<void> {
  await router.replace({ path: '/v1/settings', query: { category: 'data' } })
  window.dispatchEvent(new CustomEvent('vm-v1:open-tasks'))
}

function statusLabel(status: string): string {
  return { waiting: '等待', running: '运行中', action: '待操作', completed: '已完成', failed: '失败', cancelled: '已取消' }[status] ?? status
}

function formatTime(value: string | null | undefined): string {
  if (!value) return '—'
  return new Intl.DateTimeFormat('zh-CN', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Shanghai' }).format(new Date(value))
}

function createExport(): void {
  createError.value = ''
  const result = tasks.createExportTask({ ranges: [range.value], format: format.value })
  if (result.status === 'failed') {
    createError.value = result.reason
    return
  }
  selectTask(result.task.id)
  ElMessage.success('已创建模拟导出任务；完成后可下载')
}

function download(taskId: string): void {
  const result = tasks.downloadExport(taskId)
  if (result.status === 'failed') {
    ElMessage.warning(result.reason)
    return
  }
  const blob = new Blob([result.content], { type: result.mime })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = result.fileName
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}

function regenerate(taskId: string): void {
  const result = tasks.regenerateExport(taskId)
  if (result.status === 'failed') ElMessage.warning(result.reason)
  else selectTask(result.task.id)
}

function retry(taskId: string): void {
  const result = tasks.retryDataTask(taskId)
  if (result.status === 'failed') ElMessage.warning(result.reason)
  else selectTask(result.task.id)
}
</script>
