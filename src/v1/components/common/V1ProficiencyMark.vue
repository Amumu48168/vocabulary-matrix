<template>
  <el-tooltip :content="`熟练度：${meta.label} · ${score}/100（模拟）`" placement="top" :show-after="350">
    <span class="v1-prof" :class="`level-${level}`" :aria-label="`熟练度 ${meta.label}，${score} 分`">
      <span class="v1-prof-mark" aria-hidden="true"></span>
      <span class="v1-prof-label">{{ meta.short }}</span>
    </span>
  </el-tooltip>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { proficiencyMeta } from '@/v1/proficiency'
import type { V1ProficiencyLevel } from '@/v1/types'

const props = defineProps<{
  level: V1ProficiencyLevel
  score: number
}>()

const meta = computed(() => proficiencyMeta(props.level))
</script>
