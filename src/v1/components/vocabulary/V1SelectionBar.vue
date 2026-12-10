<template>
  <div class="v1-selection-bar" role="region" aria-label="批量操作">
    <div class="v1-selection-copy">
      <strong>已选择 {{ count }} 项</strong>
      <span>跨页选择会保留，搜索或筛选变化时清空</span>
    </div>
    <div class="v1-selection-actions">
      <button type="button" class="v1-button v1-button--ghost" @click="$emit('clear')">清除选择</button>
      <button type="button" class="v1-button v1-button--danger-ghost" @click="$emit('delete')">批量删除</button>
      <button type="button" class="v1-button v1-button--primary" @click="$emit('batch')">批量加入笔记本</button>
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{ count: number }>()
defineEmits<{ clear: []; batch: []; delete: [] }>()
</script>
