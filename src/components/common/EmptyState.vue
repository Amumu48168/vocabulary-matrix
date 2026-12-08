<template>
  <div class="empty-box">
    <span class="empty-icon">
      <el-icon v-if="icon"><component :is="icon" /></el-icon>
      <span v-else>·</span>
    </span>
    <p class="empty-title">{{ title }}</p>
    <p v-if="description" class="empty-desc">{{ description }}</p>
    <div v-if="$slots.default" class="empty-actions">
      <slot />
    </div>
  </div>
</template>

<script setup lang="ts">
import type { Component } from 'vue'

defineProps<{
  icon?: Component
  title: string
  description?: string
}>()
</script>
