<template>
  <div class="donut-wrap" :style="{ width: `${size}px`, height: `${size}px` }">
    <svg :width="size" :height="size" :viewBox="`0 0 ${size} ${size}`">
      <circle
        :cx="size / 2"
        :cy="size / 2"
        :r="radius"
        fill="none"
        class="donut-track"
        :stroke-width="stroke"
      />
      <circle
        v-for="segment in segmentsWithOffset"
        :key="segment.label"
        :cx="size / 2"
        :cy="size / 2"
        :r="radius"
        fill="none"
        :stroke="segment.color"
        :stroke-width="stroke"
        :stroke-dasharray="`${segment.dash} ${circumference - segment.dash}`"
        :stroke-dashoffset="-segment.offset"
        :transform="`rotate(-90 ${size / 2} ${size / 2})`"
        stroke-linecap="butt"
      />
    </svg>
    <div class="donut-center">
      <slot>
        <strong>{{ total }}</strong>
        <span>{{ centerLabel }}</span>
      </slot>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

export interface DonutSegment {
  label: string
  value: number
  color: string
}

const props = withDefaults(
  defineProps<{
    segments: DonutSegment[]
    size?: number
    stroke?: number
    centerLabel?: string
  }>(),
  { size: 156, stroke: 15, centerLabel: '总计' },
)

const radius = computed(() => props.size / 2 - props.stroke / 2 - 2)
const circumference = computed(() => 2 * Math.PI * radius.value)
const total = computed(() => props.segments.reduce((sum, item) => sum + item.value, 0))

const segmentsWithOffset = computed(() => {
  let offset = 0
  const sum = total.value || 1
  return props.segments
    .filter((segment) => segment.value > 0)
    .map((segment) => {
      const dash = (segment.value / sum) * circumference.value
      const item = { ...segment, dash, offset }
      offset += dash
      return item
    })
})
</script>

<style scoped>
.donut-track {
  stroke: var(--vm-chart-grid);
}

.donut-wrap {
  position: relative;
  flex-shrink: 0;
}
.donut-center {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  pointer-events: none;
}
.donut-center strong {
  font-size: 26px;
  font-weight: 720;
  letter-spacing: -0.03em;
  color: var(--vm-ink);
}
.donut-center span {
  font-size: 10.5px;
  color: var(--vm-ink-4);
}
</style>
