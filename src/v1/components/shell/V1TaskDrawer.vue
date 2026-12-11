<template>
  <el-drawer
    :model-value="modelValue"
    :with-header="false"
    :modal="false"
    size="460px"
    direction="rtl"
    class="v1-drawer v1-task-drawer"
    @update:model-value="(value: boolean) => $emit('update:modelValue', value)"
  >
    <div class="v1-drawer-inner">
      <header class="v1-drawer-head">
        <div>
          <h2>任务中心</h2>
          <p>解析/提取/导入/导出 · 账户级模拟任务</p>
        </div>
        <button type="button" class="v1-icon-button" aria-label="关闭任务中心" @click="$emit('update:modelValue', false)">
          <el-icon><Close /></el-icon>
        </button>
      </header>

      <div class="v1-task-summary">
        <span><strong>{{ summary.running }}</strong> 运行中</span>
        <span><strong>{{ summary.waiting }}</strong> 等待</span>
        <span><strong>{{ summary.action }}</strong> 待操作</span>
        <span><strong>{{ summary.unread }}</strong> 未读</span>
      </div>

      <div class="v1-task-filter">
        <select v-model="typeFilter" aria-label="任务类型筛选">
          <option value="all">全部类型</option>
          <option value="parse">解析</option>
          <option value="extract">提取</option>
          <option value="import">导入</option>
          <option value="export">导出</option>
        </select>
        <span class="v1-mock-note">刷新后恢复；浏览器关闭不是真实服务器执行</span>
      </div>

      <div class="v1-task-tabs" role="tablist" aria-label="任务分类">
        <button
          v-for="tab in tabs"
          :key="tab.value"
          type="button"
          role="tab"
          :aria-selected="activeTab === tab.value"
          :class="{ active: activeTab === tab.value }"
          @click="activeTab = tab.value"
        >
          {{ tab.label }} <span>{{ countFor(tab.value) }}</span>
        </button>
      </div>

      <div v-if="visibleTasks.length" class="v1-task-list">
        <article v-for="task in visibleTasks" :key="task.id" class="v1-task-row">
          <div class="v1-task-row-top">
            <strong>{{ task.title }}</strong>
            <span v-if="task.unread" class="v1-unread-dot" title="未读"></span>
          </div>
          <div class="v1-task-meta">
            <span>{{ kindLabel(task.kind) }}</span>
            <span>{{ task.stage }}</span>
            <span>{{ formatTaskTime(task) }}</span>
          </div>
          <div v-if="task.status === 'running' && task.progress === null" class="v1-progress v1-progress--indeterminate" aria-label="进度未知"><span></span></div>
          <div v-else-if="task.progress !== null" class="v1-progress" :aria-label="`进度 ${task.progress}%`"><span :style="{ width: `${task.progress}%` }"></span></div>
          <p v-if="task.reason" class="v1-task-failure">{{ task.reason }}</p>
          <div class="v1-task-row-foot">
            <span class="v1-task-state">{{ stateLabel(task) }}</span>
            <div>
              <button v-if="task.status === 'running' || task.status === 'waiting'" type="button" class="v1-text-button" @click="cancel(task.id)">取消</button>
              <button v-if="task.status === 'action' && task.kind === 'import'" type="button" class="v1-text-button" @click="openImport(task.id)">继续导入</button>
              <button v-if="task.status === 'action'" type="button" class="v1-text-button" @click="cancel(task.id)">取消</button>
              <button
                v-if="(task.status === 'failed' || task.status === 'cancelled') && !task.relationDeleted"
                type="button"
                class="v1-text-button"
                @click="retry(task)"
              >重试</button>
              <span v-if="task.relationDeleted" class="v1-task-deleted">关联已删除</span>
              <button
                v-if="task.kind === 'export' && task.status === 'completed'"
                type="button"
                class="v1-text-button"
                @click="download(task.id)"
              >下载</button>
              <button
                v-if="task.kind === 'export' && (task.status === 'completed' || task.status === 'failed' || task.status === 'cancelled')"
                type="button"
                class="v1-text-button"
                @click="regenerate(task.id)"
              >重新生成</button>
              <button
                v-if="(task.kind === 'parse' || task.kind === 'extract') && (task.status === 'completed' || task.status === 'failed') && !task.relationDeleted"
                type="button"
                class="v1-text-button"
                @click="open(task)"
              >打开文档</button>
              <button
                v-if="isHistory(task)"
                type="button"
                class="v1-text-button danger"
                @click="removeHistory(task.id)"
              >删除历史</button>
            </div>
          </div>
        </article>
      </div>
      <div v-else class="v1-task-empty">该分类暂无任务</div>

      <div class="v1-task-history-actions">
        <button type="button" class="v1-text-button" @click="clearHistory">清空结束历史</button>
      </div>

      <p class="v1-drawer-note">历史按结束时间保留 30 天；活跃/待操作任务不清理。取消导入保留已成功写入项，不回滚；不伪造 ETA 或详细日志。</p>
    </div>
  </el-drawer>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { Close } from '@element-plus/icons-vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useV1TaskCenterStore } from '@/v1/tasks/store'
import { useV1DocumentStore } from '@/v1/stores/documents'
import type { V1UnifiedTask, V1UnifiedTaskKind } from '@/v1/tasks/types'

const props = defineProps<{ modelValue: boolean }>()
defineEmits<{ 'update:modelValue': [value: boolean] }>()

const tasks = useV1TaskCenterStore()
const documents = useV1DocumentStore()
const router = useRouter()
const activeTab = ref<'running' | 'waiting' | 'action' | 'history'>('running')
const typeFilter = ref<'all' | V1UnifiedTaskKind>('all')
const tabs = [
  { value: 'running' as const, label: '运行' },
  { value: 'waiting' as const, label: '等待' },
  { value: 'action' as const, label: '待操作' },
  { value: 'history' as const, label: '历史' },
]

const summary = computed(() => tasks.summary)
const visibleTasks = computed(() => tasks.tasksFor(activeTab.value, typeFilter.value))

watch(
  () => props.modelValue,
  (open) => {
    if (!open) return
    tasks.markAllRead()
  },
)

function countFor(tab: 'running' | 'waiting' | 'action' | 'history'): number {
  return tasks.tasksFor(tab, typeFilter.value).length
}

function kindLabel(kind: V1UnifiedTaskKind): string {
  return { parse: '解析', extract: '提取', import: '导入', export: '导出' }[kind]
}

function stateLabel(task: V1UnifiedTask): string {
  if (task.status === 'running') return '运行中'
  if (task.status === 'waiting') return '等待中'
  if (task.status === 'action') return '待操作'
  if (task.status === 'completed') return '已完成'
  if (task.status === 'failed') return '失败'
  return '已取消'
}

function isHistory(task: V1UnifiedTask): boolean {
  return task.status === 'completed' || task.status === 'failed' || task.status === 'cancelled'
}

function formatTaskTime(task: V1UnifiedTask): string {
  return new Intl.DateTimeFormat('zh-CN', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Shanghai' }).format(
    new Date(task.endedAt ?? task.startedAt ?? task.createdAt),
  )
}

function cancel(taskId: string): void {
  const ok = tasks.cancelUnified(taskId)
  if (ok) ElMessage.success('已取消模拟任务')
  else ElMessage.warning('该任务当前不可取消')
}

function openImport(taskId: string): void {
  void router.push({ path: '/v1/data/import', query: { task: taskId } })
}

function open(task: V1UnifiedTask): void {
  if (!task.documentId) return
  const doc = documents.getDocument(task.documentId, true)
  if (!doc || doc.deletedAt) {
    ElMessage.warning('关联文档已删除，不能跳转')
    return
  }
  void router.push(`/v1/documents/${doc.id}/reader`)
}

function retry(task: V1UnifiedTask): void {
  const result = tasks.retryUnified(task.id)
  if (result.status === 'failed') ElMessage.warning(result.reason ?? '重试失败')
  else ElMessage.success('已创建新的模拟任务记录')
}

function regenerate(taskId: string): void {
  const result = tasks.regenerateExport(taskId)
  if (result.status === 'failed') ElMessage.warning(result.reason)
  else ElMessage.success('已重新生成导出任务，旧历史保留')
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

async function removeHistory(taskId: string): Promise<void> {
  const confirmed = await ElMessageBox.confirm('仅删除该条结束历史，不影响业务数据。', '删除任务历史', {
    confirmButtonText: '删除',
    cancelButtonText: '取消',
  }).catch(() => false)
  if (!confirmed) return
  tasks.removeHistory(taskId)
}

async function clearHistory(): Promise<void> {
  const confirmed = await ElMessageBox.confirm('清空所有已结束任务历史，不影响词库、文档、学习或导出文件。', '清空任务历史', {
    confirmButtonText: '清空历史',
    cancelButtonText: '取消',
    type: 'warning',
  }).catch(() => false)
  if (!confirmed) return
  const removed = tasks.clearHistory()
  ElMessage.success(`已清理 ${removed} 条结束历史`)
}
</script>
