<template>
  <div class="page-head">
    <div class="page-head-main">
      <p v-if="eyebrow" class="eyebrow">{{ eyebrow }}</p>
      <h1 class="page-title">
        {{ title }}
        <span v-if="count" class="count">{{ count }}</span>
      </h1>
      <p v-if="subtitle" class="page-sub">{{ subtitle }}</p>
      <slot name="below" />
    </div>
    <div v-if="$slots.actions" class="head-actions">
      <slot name="actions" />
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{
  title: string
  subtitle?: string
  eyebrow?: string
  count?: string
}>()
</script>
