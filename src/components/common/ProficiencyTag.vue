<template>
  <span class="prof-tag" :class="`level-${level.level}`">
    <i></i>
    {{ level.short }} · {{ level.label }}
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { levelMeta } from '@/utils/progress'

const props = defineProps<{ score: number }>()
const level = computed(() => levelMeta(props.score))
</script>

<style scoped>
.prof-tag {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 23px;
  padding: 0 8px;
  border: 1px solid var(--prof-line, var(--vm-line));
  border-radius: 99px;
  background: var(--prof-bg, var(--vm-surface-2));
  color: var(--prof-ink, var(--vm-ink-2));
  font-size: 10px;
  font-weight: 650;
  white-space: nowrap;
}
.prof-tag i {
  width: 5px;
  height: 5px;
  flex: 0 0 5px;
  border-radius: 50%;
  background: currentColor;
}
.prof-tag.level-0 { --prof-bg: var(--vw-prof-l0-bg); --prof-ink: var(--vw-prof-l0-ink); --prof-line: var(--vw-prof-l0-line); }
.prof-tag.level-1 { --prof-bg: var(--vw-prof-l1-bg); --prof-ink: var(--vw-prof-l1-ink); --prof-line: var(--vw-prof-l1-line); }
.prof-tag.level-2 { --prof-bg: var(--vw-prof-l2-bg); --prof-ink: var(--vw-prof-l2-ink); --prof-line: var(--vw-prof-l2-line); }
.prof-tag.level-3 { --prof-bg: var(--vw-prof-l3-bg); --prof-ink: var(--vw-prof-l3-ink); --prof-line: var(--vw-prof-l3-line); }
.prof-tag.level-4 { --prof-bg: var(--vw-prof-l4-bg); --prof-ink: var(--vw-prof-l4-ink); --prof-line: var(--vw-prof-l4-line); }
.prof-tag.level-5 { --prof-bg: var(--vw-prof-l5-bg); --prof-ink: var(--vw-prof-l5-ink); --prof-line: var(--vw-prof-l5-line); }
</style>
