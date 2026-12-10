<template>
  <el-drawer
    :model-value="modelValue"
    :with-header="false"
    size="400px"
    direction="rtl"
    class="v1-drawer v1-task-drawer"
    @update:model-value="(value: boolean) => $emit('update:modelValue', value)"
  >
    <div class="v1-drawer-inner">
      <header class="v1-drawer-head">
        <div>
          <h2>任务中心</h2>
          <p>D1 框架 · 模拟任务数据</p>
        </div>
        <button type="button" class="v1-icon-button" aria-label="关闭任务中心" @click="$emit('update:modelValue', false)">
          <el-icon><Close /></el-icon>
        </button>
      </header>

      <div class="v1-task-summary">
        <span><strong>{{ taskSummary.running }}</strong> 运行中</span>
        <span><strong>{{ taskSummary.unread }}</strong> 未读</span>
        <span class="v1-mock-note">模拟任务</span>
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
          {{ tab.label }}
          <span>{{ countFor(tab.value) }}</span>
        </button>
      </div>

      <div v-if="visibleTasks.length" class="v1-task-list">
        <article v-for="task in visibleTasks" :key="task.id" class="v1-task-row">
          <div class="v1-task-row-top">
            <strong>{{ task.title }}</strong>
            <span v-if="task.unread" class="v1-unread-dot" title="未读"></span>
          </div>
          <div class="v1-task-meta">
            <span>{{ task.type }}</span>
            <span>{{ task.stage }}</span>
            <span>{{ task.updatedAt }}</span>
          </div>
          <div v-if="task.progress === null && task.state === 'running'" class="v1-progress v1-progress--indeterminate" aria-label="进度未知">
            <span></span>
          </div>
          <div v-else-if="task.progress !== null" class="v1-progress" :aria-label="`进度 ${task.progress}%`">
            <span :style="{ width: `${task.progress}%` }"></span>
          </div>
          <div class="v1-task-row-foot">
            <span class="v1-task-state">{{ stateLabel(task.state) }}</span>
            <button v-if="task.state !== 'history'" type="button" class="v1-text-button" disabled title="D6 再实现任务操作">
              查看
            </button>
          </div>
        </article>
      </div>
      <div v-else class="v1-task-empty">该分类暂无模拟任务</div>

      <p class="v1-drawer-note">任务中心仅验证 D1 的容器、状态与计数框架；取消、重试、跳转属于 D6。</p>
    </div>
  </el-drawer>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { Close } from '@element-plus/icons-vue'
import { V1_TASKS, V1_TASK_SUMMARY } from '@/v1/data/task.mock'
import type { V1TaskItem } from '@/v1/types'

defineProps<{ modelValue: boolean }>()
defineEmits<{ 'update:modelValue': [value: boolean] }>()

type TaskTab = V1TaskItem['state']

const activeTab = ref<TaskTab>('running')
const tabs: Array<{ value: TaskTab; label: string }> = [
  { value: 'running', label: '运行' },
  { value: 'waiting', label: '等待' },
  { value: 'action', label: '待操作' },
  { value: 'history', label: '历史' },
]
const taskSummary = V1_TASK_SUMMARY

const visibleTasks = computed(() => V1_TASKS.filter((task) => task.state === activeTab.value))

function countFor(state: TaskTab): number {
  return V1_TASKS.filter((task) => task.state === state).length
}

function stateLabel(state: V1TaskItem['state']): string {
  return {
    running: '运行中',
    waiting: '等待中',
    action: '待处理',
    history: '已完成',
  }[state]
}
</script>
