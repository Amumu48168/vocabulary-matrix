<template>
  <header class="v1-topbar">
    <div class="v1-topbar-left">
      <button type="button" class="v1-icon-button v1-mobile-menu" aria-label="打开导航" @click="$emit('menu')">
        <el-icon><Menu /></el-icon>
      </button>
      <div class="v1-breadcrumb" aria-label="当前位置">
        <span>V1 原型</span>
        <span class="v1-breadcrumb-sep">/</span>
        <strong>{{ pageTitle }}</strong>
      </div>
    </div>

    <div class="v1-topbar-right">
      <button type="button" class="v1-task-entry" aria-label="打开任务中心" @click="$emit('tasks')">
        <el-icon><Bell /></el-icon>
        <span class="v1-task-entry-label">任务</span>
        <span class="v1-task-badge" title="运行中任务">{{ documentSummary.running }}</span>
        <span class="v1-task-unread" title="未读任务">{{ documentSummary.unread }}</span>
      </button>
      <button type="button" class="v1-avatar" title="账户入口将在 D6 实现">R</button>
    </div>
  </header>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { Bell, Menu } from '@element-plus/icons-vue'
import { useV1DocumentStore } from '@/v1/stores/documents'

defineEmits<{ menu: []; tasks: [] }>()

const route = useRoute()
const documents = useV1DocumentStore()
const pageTitle = computed(() => String(route.meta.title ?? '个人词库'))
const documentSummary = computed(() => documents.taskSummary())
</script>
