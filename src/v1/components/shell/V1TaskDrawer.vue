<template>
  <el-drawer
    :model-value="modelValue"
    :with-header="false"
    size="430px"
    direction="rtl"
    class="v1-drawer v1-task-drawer"
    @update:model-value="(value: boolean) => $emit('update:modelValue', value)"
  >
    <div class="v1-drawer-inner">
      <header class="v1-drawer-head">
        <div>
          <h2>任务中心</h2>
          <p>文档解析/提取 · 隔离模拟任务</p>
        </div>
        <button type="button" class="v1-icon-button" aria-label="关闭任务中心" @click="$emit('update:modelValue', false)">
          <el-icon><Close /></el-icon>
        </button>
      </header>

      <div class="v1-task-summary">
        <span><strong>{{ summary.running }}</strong> 运行中</span>
        <span><strong>{{ summary.waiting }}</strong> 等待</span>
        <span><strong>{{ summary.unread }}</strong> 未读</span>
      </div>

      <div class="v1-task-filter">
        <select v-model="typeFilter" aria-label="任务类型筛选">
          <option value="all">全部类型</option>
          <option value="parse">解析</option>
          <option value="extract">提取</option>
        </select>
        <span class="v1-mock-note">刷新后恢复；浏览器关闭不执行后台任务</span>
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
            <strong>{{ task.documentName }}</strong>
            <span v-if="task.unread" class="v1-unread-dot" title="未读"></span>
          </div>
          <div class="v1-task-meta">
            <span>{{ task.type === 'parse' ? '解析' : '提取' }}</span>
            <span>{{ task.stage }}</span>
            <span>{{ formatTaskTime(task) }}</span>
          </div>
          <div v-if="task.status === 'running' && task.progress === null" class="v1-progress v1-progress--indeterminate" aria-label="进度未知"><span></span></div>
          <div v-else-if="task.progress !== null" class="v1-progress" :aria-label="`进度 ${task.progress}%`"><span :style="{ width: `${task.progress}%` }"></span></div>
          <p v-if="task.failureReason" class="v1-task-failure">{{ task.failureReason }}</p>
          <div class="v1-task-row-foot">
            <span class="v1-task-state">{{ stateLabel(task) }}</span>
            <div>
              <button v-if="task.status === 'running' || task.status === 'waiting'" type="button" class="v1-text-button" @click="cancel(task.id)">取消</button>
              <button
                v-if="(task.status === 'failed' || task.status === 'cancelled') && !isTaskDocDeleted(task)"
                type="button"
                class="v1-text-button"
                @click="retry(task)"
              >重试</button>
              <span v-if="isTaskDocDeleted(task)" class="v1-task-deleted">关联已删除</span>
              <button
                v-else-if="store.getDocument(task.documentId, true)"
                type="button"
                class="v1-text-button"
                @click="open(task)"
              >打开文档</button>
            </div>
          </div>
        </article>
      </div>
      <div v-else class="v1-task-empty">该分类暂无任务</div>

      <p class="v1-drawer-note">历史按结束时间保留 30 天；活跃任务不清除。取消/重试会重新校验文档有效性；不伪造 ETA 或日志。</p>
    </div>
  </el-drawer>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { Close } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import { useV1DocumentStore } from '@/v1/stores/documents'
import type { V1DocumentTask } from '@/v1/documents/types'

const props = defineProps<{ modelValue: boolean }>()
defineEmits<{ 'update:modelValue': [value: boolean] }>()

const store = useV1DocumentStore()
const router = useRouter()
const activeTab = ref<'running' | 'waiting' | 'action' | 'history'>('running')
const typeFilter = ref<'all' | 'parse' | 'extract'>('all')
const tabs = [
  { value: 'running' as const, label: '运行' },
  { value: 'waiting' as const, label: '等待' },
  { value: 'action' as const, label: '待操作' },
  { value: 'history' as const, label: '历史' },
]

const summary = computed(() => store.taskSummary())
const visibleTasks = computed(() =>
  store.tasks
    .filter((task) => {
      if (typeFilter.value !== 'all' && task.type !== typeFilter.value) return false
      if (activeTab.value === 'running') return task.status === 'running'
      if (activeTab.value === 'waiting') return task.status === 'waiting'
      if (activeTab.value === 'action') return false
      return task.status === 'completed' || task.status === 'failed' || task.status === 'cancelled'
    })
    .slice()
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
)

watch(
  () => props.modelValue,
  (open) => {
    if (!open) return
    // 打开已有事件即读；新完成事件仍会标记未读。
    store.markTasksRead()
  },
)

function countFor(tab: 'running' | 'waiting' | 'action' | 'history'): number {
  return store.tasks.filter((task) => {
    if (typeFilter.value !== 'all' && task.type !== typeFilter.value) return false
    if (tab === 'running') return task.status === 'running'
    if (tab === 'waiting') return task.status === 'waiting'
    if (tab === 'action') return false
    return task.status === 'completed' || task.status === 'failed' || task.status === 'cancelled'
  }).length
}

function stateLabel(task: V1DocumentTask): string {
  if (task.status === 'running') return '运行中'
  if (task.status === 'waiting') return '等待中'
  if (task.status === 'completed') return '已完成'
  if (task.status === 'failed') return '失败'
  return '已取消'
}

function formatTaskTime(task: V1DocumentTask): string {
  return new Intl.DateTimeFormat('zh-CN', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Shanghai' }).format(
    new Date(task.endedAt ?? task.startedAt ?? task.createdAt),
  )
}

function cancel(taskId: string): void {
  store.cancelTask(taskId)
  ElMessage.success('已取消模拟任务')
}

function isTaskDocDeleted(task: V1DocumentTask): boolean {
  const doc = store.getDocument(task.documentId, true)
  return task.docDeleted || !doc || Boolean(doc.deletedAt)
}

function retry(task: V1DocumentTask): void {
  const doc = store.getDocument(task.documentId, true)
  if (!doc || doc.deletedAt) {
    ElMessage.warning('关联文档已删除，不能重试')
    return
  }
  if (task.type === 'parse') store.retryParse(task.documentId)
  else store.retryExtract(task.documentId)
  ElMessage.success('已创建新的模拟任务')
}

function open(task: V1DocumentTask): void {
  const doc = store.getDocument(task.documentId, true)
  if (!doc || doc.deletedAt) {
    ElMessage.warning('关联文档已删除，不能跳转')
    return
  }
  void router.push(`/v1/documents/${doc.id}/reader`)
}
</script>
