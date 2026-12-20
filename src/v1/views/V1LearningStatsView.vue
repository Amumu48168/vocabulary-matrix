<template>
  <section class="v1-page v1-learning-page">
    <header class="v1-page-head">
      <div>
        <h1>学习统计</h1>
        <p>{{ server ? '按服务端有效反馈统计，当前测试时区为上海。' : '由共享模拟反馈事件与有效时长推导；删除词汇仍保留历史统计。' }}</p>
      </div>
      <div class="v1-page-actions">
        <RouterLink class="v1-button v1-button--ghost" to="/v1/learning">返回学习中心</RouterLink>
        <RouterLink class="v1-button v1-button--ghost" to="/v1/learning/history">学习历史</RouterLink>
      </div>
    </header>

    <nav class="v1-learning-tabs" aria-label="学习中心分区">
      <RouterLink to="/v1/learning">学习</RouterLink>
      <RouterLink to="/v1/learning/stats" class="active">统计</RouterLink>
      <RouterLink to="/v1/learning/history">历史</RouterLink>
    </nav>

    <section class="v1-stat-grid" aria-label="累计指标">
      <article v-for="item in metricCards" :key="item.label" class="v1-stat-card">
        <span>{{ item.label }}</span>
        <strong>{{ item.value }}</strong>
        <em>{{ item.note }}</em>
      </article>
    </section>

    <section class="v1-learning-panel v1-goal-panel">
      <div>
        <h2>每日目标</h2>
        <p>{{ goalProgress.enabled ? `今日 ${goalProgress.actual} / ${goalProgress.goal} 个不同词汇` : '每日目标已停用；记录仍在继续' }}</p>
      </div>
      <div class="v1-goal-bar">
        <span :style="{ width: `${goalPercent}%` }"></span>
      </div>
      <label class="v1-inline-check">
        <input v-model="goalEnabled" type="checkbox" @change="saveGoal" />
        启用目标
      </label>
      <input v-model.number="goalCount" type="number" min="1" max="999" class="v1-goal-input" @change="saveGoal" />
    </section>

    <section class="v1-learning-panel">
      <div class="v1-learning-section-head">
        <h2>学习趋势</h2>
        <div class="v1-trend-controls">
          <select v-model="trendRange" aria-label="趋势范围">
            <option value="7">最近 7 天</option>
            <option value="30">最近 30 天</option>
            <option value="90">最近 90 天</option>
            <option value="365">最近 365 天</option>
            <option value="custom">自定义</option>
          </select>
          <select v-model="trendMetric" aria-label="趋势指标">
            <option value="words">每日去重词汇</option>
            <option value="feedback">反馈次数</option>
            <option :disabled="!!server" value="duration">有效时长</option>
          </select>
          <template v-if="trendRange === 'custom'">
            <input v-model="customStart" type="date" aria-label="趋势开始日期" />
            <input v-model="customEnd" type="date" aria-label="趋势结束日期" />
          </template>
        </div>
      </div>
      <div class="v1-trend-bars" role="img" aria-label="学习趋势柱状图">
        <div v-for="point in trendPoints" :key="point.day" class="v1-trend-bar-wrap">
          <div class="v1-trend-scale"><div class="v1-trend-bar" :style="{ height: `${barHeight(point.value)}%` }" :title="`${point.day} · ${trendMetricLabel} ${formatMetric(point.value)}`"></div></div>
          <span>{{ point.day.slice(5) }}</span>
        </div>
      </div>
      <p class="v1-mock-note">范围只影响趋势；历史日期不随时区变更重算。空日期补齐为 0。</p>
    </section>

    <section class="v1-learning-panel">
      <div class="v1-learning-section-head">
        <h2>年度热力图</h2>
        <select v-model.number="heatmapYear" aria-label="热力年份">
          <option v-for="year in availableYears" :key="year" :value="year">{{ year }}</option>
        </select>
      </div>
      <div class="v1-heatmap" role="img" aria-label="年度学习热力图">
        <button
          v-for="(cell, index) in heatmapCells"
          :key="cell?.day ?? `blank-${index}`"
          type="button"
          class="v1-heat-cell"
          :class="cell ? heatLevel(cell.words) : 'blank'"
          :title="cell ? `${cell.day} · 词汇 ${cell.words} · 反馈 ${cell.feedback} · ${formatDuration(cell.durationMs)}` : ''"
          :disabled="!cell"
          @click="selectDay(cell)"
        ></button>
      </div>
      <div class="v1-heatmap-scale"><span>0</span><span>1–10</span><span>11–30</span><span>31–50</span><span>≥51</span></div>
      <div v-if="selectedDay" class="v1-day-detail">
        <strong>{{ selectedDay.day }}</strong>
        <span>去重词汇 {{ selectedDay.words }} · 反馈 {{ selectedDay.feedback }} · 有效时长 {{ formatDuration(selectedDay.durationMs) }}</span>
        <RouterLink class="v1-text-button" :to="{ path: '/v1/learning/history', query: { day: selectedDay.day } }">查看当天学习行为 →</RouterLink>
      </div>
      <p class="v1-mock-note">颜色档位为 0 / 1–10 / 11–30 / 31–50 / ≥51 个词汇，与目标/熟练度颜色独立。</p>
    </section>
  </section>
</template>

<script setup lang="ts">
import { useConnection } from '@/v1/api/connection'
const server = useConnection()
import { computed, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { useV1LearningStore } from '@/v1/stores/learning'
import { addDaysToDayKey } from '@/v1/learning/time'

const learning = useV1LearningStore()
const trendRange = ref('7')
const trendMetric = ref<'words' | 'feedback' | 'duration'>('words')
const customStart = ref(addDaysToDayKey(learning.today(), -29))
const customEnd = ref(learning.today())
const heatmapYear = ref(Number(learning.today().slice(0, 4)))
const selectedDay = ref<{ day: string; words: number; feedback: number; durationMs: number } | null>(null)
const goalEnabled = ref(learning.preferences.dailyGoalEnabled)
const goalCount = ref(learning.preferences.dailyGoal)

const goalProgress = computed(() => learning.goalProgress)
const stats = computed(() => learning.stats)
const goalPercent = computed(() =>
  goalProgress.value.goal > 0 ? Math.min(100, Math.round((goalProgress.value.actual / goalProgress.value.goal) * 100)) : 0,
)

const metricCards = computed(() => [
  { label: '有效反馈不同词汇', value: stats.value.distinctWords, note: '按历史 ID 去重，删除仍保留' },
  { label: '累计反馈次数', value: stats.value.feedbackCount, note: '跳过与衰减不计入' },
  { label: '累计有效时长', value: formatDuration(stats.value.durationMs), note: '跨日按自然日分摊' },
  { label: '学习天数', value: stats.value.learningDays, note: '有反馈或有效时长的自然日' },
  { label: '当前连续天数', value: stats.value.currentStreak, note: '截至今天或昨天' },
  { label: '最长连续天数', value: stats.value.longestStreak, note: '历史最长连续' },
])

const trendRangeDays = computed(() => {
  if (trendRange.value === 'custom') {
    const start = customStart.value || addDaysToDayKey(learning.today(), -29)
    const end = customEnd.value || learning.today()
    return { start, end }
  }
  return { start: addDaysToDayKey(learning.today(), -(Number(trendRange.value) - 1)), end: learning.today() }
})

const trendPoints = computed(() => learning.trend(trendMetric.value, trendRangeDays.value.start, trendRangeDays.value.end))
const maxTrend = computed(() => Math.max(1, ...trendPoints.value.map((point) => point.value)))
const trendMetricLabel = computed(() => ({ words: '词汇', feedback: '反馈', duration: '时长' })[trendMetric.value])

const availableYears = computed(() => {
  const years = new Set<number>([Number(learning.today().slice(0, 4))])
  for (const event of learning.stored.events) {
    years.add(Number(event.effectiveDay.slice(0, 4)))
  }
  return [...years].sort((a, b) => b - a)
})

const heatmapCells = computed(() => {
  const records = learning.heatmap(heatmapYear.value)
  const firstDay = new Date(`${heatmapYear.value}-01-01T00:00:00Z`).getUTCDay()
  const padded: Array<(typeof records)[number] | null> = Array(firstDay).fill(null)
  return [...padded, ...records]
})

function heatLevel(words: number): string {
  if (words === 0) return 'level-0'
  if (words >= 51) return 'level-4'
  if (words >= 31) return 'level-3'
  if (words >= 11) return 'level-2'
  return 'level-1'
}

function formatMetric(value: number): string {
  return trendMetric.value === 'duration' ? formatDuration(value) : String(value)
}

function barHeight(value: number): number {
  return (value / maxTrend.value) * 100
}

function formatDuration(ms: number): string {
  if (server) return '暂未接入'
  const minutes = Math.floor(ms / 60000)
  if (minutes < 60) return `${minutes} 分钟`
  const hours = Math.floor(minutes / 60)
  return `${hours} 小时 ${minutes % 60} 分`
}

function selectDay(cell: {
  day: string
  words: number
  feedback: number
  durationMs: number
} | null): void {
  if (!cell) return
  selectedDay.value = cell
  const detail = learning.dayDetail(cell.day)
  selectedDay.value = { ...cell, words: detail.words.length }
}

function saveGoal(): void {
  if (server) {
    void server.command('prefs',{enabled:goalEnabled.value,goal:goalCount.value,quantity:learning.preferences.defaultQuantity})
      .then(ok=>{
        if (ok) ElMessage.success('每日目标已保存')
        else {goalEnabled.value=learning.preferences.dailyGoalEnabled;goalCount.value=learning.preferences.dailyGoal}
      })
    return
  }
  learning.updatePreferences({ dailyGoalEnabled: goalEnabled.value, dailyGoal: Math.max(1, Number(goalCount.value) || 20) })
  ElMessage.success('每日目标已保存（模拟）')
}

learning.initialize()
</script>
