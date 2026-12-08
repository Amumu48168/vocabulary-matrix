<template>
  <div class="activity-chart">
    <div class="chart-legend">
      <span class="legend-item"><i class="dot primary"></i>学习量</span>
      <span v-if="showKnown" class="legend-item"><i class="dot muted"></i>认识</span>
    </div>
    <div
      ref="plotRef"
      class="plot-area"
      :style="{ height: `${height}px` }"
      @mousemove="onMove"
      @mouseleave="hoverIndex = null"
    >
      <svg v-if="width > 0" :width="width" :height="height" role="img" aria-label="学习趋势折线图">
        <defs>
          <linearGradient :id="gradientId" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" style="stop-color: var(--vm-chart-primary); stop-opacity: 0.18" />
            <stop offset="100%" style="stop-color: var(--vm-chart-primary); stop-opacity: 0" />
          </linearGradient>
        </defs>

        <g class="grid">
          <template v-for="tick in yTicks" :key="tick.value">
            <line
              :x1="padLeft"
              :x2="width - padRight"
              :y1="tick.y"
              :y2="tick.y"
              style="stroke: var(--vm-chart-grid)"
              stroke-width="1"
              :stroke-dasharray="tick.value === 0 ? undefined : '3 5'"
            />
            <text :x="padLeft - 9" :y="tick.y + 3.5" text-anchor="end" class="axis-text">{{ tick.value }}</text>
          </template>
        </g>

        <path v-if="areaPath" :d="areaPath" :fill="`url(#${gradientId})`" />
        <path v-if="linePath" :d="linePath" fill="none" style="stroke: var(--vm-chart-primary)" stroke-width="2.2" stroke-linecap="round" />
        <path
          v-if="showKnown && knownPath"
          :d="knownPath"
          fill="none"
          style="stroke: var(--vm-chart-secondary)"
          stroke-width="1.8"
          stroke-linecap="round"
          stroke-dasharray="4 5"
        />

        <g class="x-labels">
          <text
            v-for="label in xLabels"
            :key="label.index"
            :x="label.x"
            :y="height - 8"
            text-anchor="middle"
            class="axis-text"
          >
            {{ label.text }}
          </text>
        </g>

        <g v-if="hoverPoint">
          <line
            :x1="hoverPoint.x"
            :x2="hoverPoint.x"
            :y1="padTop"
            :y2="height - padBottom"
            style="stroke: var(--vm-chart-grid)"
            stroke-width="1"
            stroke-dasharray="3 4"
          />
          <circle :cx="hoverPoint.x" :cy="hoverPoint.y" r="4.5" style="fill: var(--vm-chart-primary); stroke: var(--vm-surface)" stroke-width="2" />
          <circle
            v-if="showKnown"
            :cx="hoverPoint.x"
            :cy="hoverKnownY"
            r="3.8"
            style="fill: var(--vm-chart-secondary); stroke: var(--vm-surface)"
            stroke-width="1.8"
          />
        </g>
      </svg>
      <div v-if="width === 0" class="chart-loading">图表加载中…</div>

      <div
        v-if="hoverPoint && tooltip"
        class="chart-tooltip"
        :style="{ left: `${tooltip.left}px`, top: '10px' }"
      >
        <span class="tip-date">{{ hoverPoint.label }}</span>
          <span class="tip-row"><i class="dot primary"></i>学习量 <b>{{ hoverPoint.total }}</b></span>
        <span v-if="showKnown" class="tip-row"><i class="dot muted"></i>认识 <b>{{ hoverPoint.known }}</b></span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { clamp } from '@/utils'

export interface ActivityPoint {
  label: string
  total: number
  known?: number
  unknown?: number
}

const props = withDefaults(
  defineProps<{
    data: ActivityPoint[]
    height?: number
    showKnown?: boolean
  }>(),
  { height: 220, showKnown: true },
)

const gradientId = `vm-area-${Math.random().toString(36).slice(2, 8)}`
const plotRef = ref<HTMLElement | null>(null)
const width = ref(0)
const hoverIndex = ref<number | null>(null)

const padLeft = 34
const padRight = 14
const padTop = 18
const padBottom = 26

const plotWidth = computed(() => Math.max(0, width.value - padLeft - padRight))
const plotHeight = computed(() => Math.max(0, props.height - padTop - padBottom))
const maxValue = computed(() => {
  const peak = Math.max(1, ...props.data.map((d) => Math.max(d.total, d.known ?? 0)))
  return Math.max(4, Math.ceil(peak / 4) * 4)
})

function xAt(index: number): number {
  const n = props.data.length
  if (n <= 1) return padLeft + plotWidth.value / 2
  return padLeft + (index / (n - 1)) * plotWidth.value
}
function yAt(value: number): number {
  return padTop + plotHeight.value - (clamp(value, 0, maxValue.value) / maxValue.value) * plotHeight.value
}

const totalPoints = computed(() => props.data.map((d, i) => ({ x: xAt(i), y: yAt(d.total) })))
const knownPoints = computed(() => props.data.map((d, i) => ({ x: xAt(i), y: yAt(d.known ?? 0) })))

function smoothPath(points: Array<{ x: number; y: number }>): string {
  if (!points.length || width.value === 0) return ''
  if (points.length === 1) return `M ${points[0]!.x} ${points[0]!.y}`
  let d = `M ${points[0]!.x} ${points[0]!.y}`
  for (let i = 0; i < points.length - 1; i += 1) {
    const current = points[i]!
    const next = points[i + 1]!
    const midX = (current.x + next.x) / 2
    d += ` C ${midX} ${current.y}, ${midX} ${next.y}, ${next.x} ${next.y}`
  }
  return d
}

const linePath = computed(() => smoothPath(totalPoints.value))
const knownPath = computed(() => smoothPath(knownPoints.value))
const areaPath = computed(() => {
  const points = totalPoints.value
  if (!points.length || width.value === 0) return ''
  const baseY = padTop + plotHeight.value
  return `${smoothPath(points)} L ${points[points.length - 1]!.x} ${baseY} L ${points[0]!.x} ${baseY} Z`
})

const yTicks = computed(() =>
  [0, 0.25, 0.5, 0.75, 1].map((ratio) => ({
    value: Math.round(maxValue.value * ratio),
    y: yAt(maxValue.value * ratio),
  })),
)

const xLabels = computed(() =>
  props.data
    .map((d, i) => ({ index: i, text: d.label, x: xAt(i) }))
    .filter((item) => item.index % 2 === 0 || item.index === props.data.length - 1),
)

const hoverPoint = computed(() => {
  const index = hoverIndex.value
  if (index === null) return null
  const point = props.data[index]
  if (!point) return null
  return {
    index,
    label: point.label,
    total: point.total,
    known: point.known ?? 0,
    x: xAt(index),
    y: yAt(point.total),
  }
})
const hoverKnownY = computed(() => (hoverPoint.value ? yAt(hoverPoint.value.known) : 0))
const tooltip = computed(() => {
  if (hoverPoint.value === null) return null
  return { left: clamp(hoverPoint.value.x + 14, 8, Math.max(8, width.value - 132)) }
})

function onMove(event: MouseEvent) {
  if (!plotRef.value || width.value === 0 || props.data.length === 0) return
  const rect = plotRef.value.getBoundingClientRect()
  const x = event.clientX - rect.left
  const ratio = plotWidth.value === 0 ? 0 : (x - padLeft) / plotWidth.value
  hoverIndex.value = clamp(Math.round(ratio * (props.data.length - 1)), 0, props.data.length - 1)
}

let observer: ResizeObserver | null = null
onMounted(() => {
  if (!plotRef.value) return
  width.value = plotRef.value.clientWidth
  observer = new ResizeObserver((entries) => {
    width.value = Math.max(0, Math.floor(entries[0]?.contentRect.width ?? 0))
  })
  observer.observe(plotRef.value)
})
onBeforeUnmount(() => {
  observer?.disconnect()
})
</script>

<style scoped>
.activity-chart {
  width: 100%;
}
.chart-legend {
  display: flex;
  align-items: center;
  gap: 16px;
  margin-bottom: 6px;
  padding-left: 2px;
}
.legend-item {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 11.5px;
  color: var(--vm-ink-3);
}
.dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  display: inline-block;
}
.dot.primary {
  background: var(--vm-primary);
}
.dot.muted {
  background: var(--vm-chart-secondary);
}
.plot-area {
  position: relative;
  width: 100%;
}
.axis-text {
  font-size: 10px;
  fill: var(--vm-chart-axis);
  font-family: var(--vm-font);
}
.chart-loading {
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--vm-ink-4);
  font-size: 12px;
}
.chart-tooltip {
  position: absolute;
  min-width: 122px;
  padding: 8px 10px;
  border-radius: 10px;
  background: var(--vm-surface);
  border: 1px solid var(--vm-line);
  box-shadow: var(--vm-shadow-pop);
  display: flex;
  flex-direction: column;
  gap: 4px;
  pointer-events: none;
  z-index: 3;
}
.tip-date {
  font-size: 10.5px;
  color: var(--vm-ink-3);
  font-family: var(--vm-mono);
}
.tip-row {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11.5px;
  color: var(--vm-ink-2);
}
.tip-row b {
  margin-left: auto;
  font-size: 12px;
  color: var(--vm-ink);
  font-variant-numeric: tabular-nums;
}
</style>
