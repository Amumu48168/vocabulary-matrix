<template>
  <div class="v1-status" :class="`v1-status--${type}`" role="status">
    <template v-if="type === 'loading'">
      <div class="v1-skeleton-list" aria-label="正在加载模拟词库">
        <span v-for="index in 6" :key="index" class="v1-skeleton-row">
          <i></i><i></i><i></i><i></i>
        </span>
      </div>
      <p class="v1-status-copy">正在加载模拟数据…</p>
    </template>

    <template v-else>
      <div class="v1-status-icon" aria-hidden="true">
        <el-icon v-if="type === 'error'"><WarningFilled /></el-icon>
        <el-icon v-else-if="type === 'no-match'"><Search /></el-icon>
        <el-icon v-else><Collection /></el-icon>
      </div>
      <h3>{{ title }}</h3>
      <p>{{ description }}</p>
      <button v-if="type === 'error'" type="button" class="v1-button v1-button--secondary" @click="$emit('retry')">
        重新加载
      </button>
      <slot />
    </template>
  </div>
</template>

<script setup lang="ts">
import { Collection, Search, WarningFilled } from '@element-plus/icons-vue'

withDefaults(
  defineProps<{
    type: 'loading' | 'empty' | 'no-match' | 'error'
    title?: string
    description?: string
  }>(),
  {
    title: '',
    description: '',
  },
)

defineEmits<{ retry: [] }>()
</script>
