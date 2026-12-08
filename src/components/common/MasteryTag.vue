<template>
  <span class="mastery" :class="mastery">
    <span class="dot"></span>{{ label }}
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { MasteryLevel } from '@/types'

const props = defineProps<{ mastery: MasteryLevel }>()

const label = computed(() => {
  if (props.mastery === 'mastered') return '已掌握'
  if (props.mastery === 'learning') return '学习中'
  return '新词'
})
</script>

<style scoped>
.mastery {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--vm-ink-3);
  white-space: nowrap;
  font-weight: 450;
}
.mastery .dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--vm-ink-4);
}
.mastery.mastered {
  color: var(--vm-success);
}
.mastery.mastered .dot {
  background: var(--vm-success);
}
.mastery.learning {
  color: var(--vm-warning);
}
.mastery.learning .dot {
  background: var(--vm-warning);
}
</style>
