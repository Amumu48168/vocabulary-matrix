<template>
  <div class="page growth-page">
    <PageHeader title="成长" :count="`${store.totalWords} 个词`" subtitle="看看这段时间，词汇矩阵如何累积、加深。">
      <template #actions>
        <el-button @click="router.push('/learning')">
          <el-icon><Reading /></el-icon>去学习
        </el-button>
      </template>
    </PageHeader>

    <section class="growth-metrics">
      <div class="growth-metric">
        <span>累计词汇</span>
        <strong>{{ store.totalWords }}</strong>
        <em>个词</em>
      </div>
      <div class="growth-metric">
        <span>本周新增</span>
        <strong>{{ store.newWordsThisWeek }}</strong>
        <em>个词</em>
      </div>
      <div class="growth-metric">
        <span>学习反馈</span>
        <strong>{{ store.totalStudyCount }}</strong>
        <em>次</em>
      </div>
      <div class="growth-metric">
        <span>整体认识率</span>
        <strong>{{ store.accuracy }}</strong>
        <em>%</em>
      </div>
    </section>

    <div class="growth-grid">
      <section class="panel growth-panel growth-levels">
        <div class="growth-panel-head">
          <div>
            <h2>熟练度分布</h2>
            <p>词块底色代表它现在所处的位置，不是分数排名。</p>
          </div>
          <span class="growth-total">{{ store.totalWords }} 个词</span>
        </div>
        <div class="growth-ladder">
          <div v-for="item in levelDistribution" :key="item.level" class="growth-level-row">
            <span class="growth-level-dot" :style="{ background: item.color }"></span>
            <span class="growth-level-label">{{ item.short }} {{ item.label }}</span>
            <span class="growth-level-range">{{ item.min }}–{{ item.max }}</span>
            <div class="growth-level-track">
              <span :style="{ width: `${item.percent}%`, background: item.color }"></span>
            </div>
            <strong>{{ item.count }}</strong>
            <span class="growth-level-percent">{{ item.percent }}%</span>
          </div>
        </div>
        <p class="growth-note">从 L0 到 L5，不是通关任务；你随时可以只是记录和查看。</p>
      </section>

      <section class="panel growth-panel growth-feedback">
        <div class="growth-panel-head">
          <div>
            <h2>最近反馈</h2>
            <p>认识 / 不认识都会让下一次出现时间变化。</p>
          </div>
        </div>
        <div v-if="recentFeedback.length" class="growth-feedback-list">
          <button
            v-for="record in recentFeedback"
            :key="record.id"
            type="button"
            class="feedback-row"
            @click="openWord(record.wordId)"
          >
            <span class="feedback-dot" :class="record.result"></span>
            <span class="feedback-word">{{ record.word?.word ?? '已删除词汇' }}</span>
            <span class="feedback-result">{{ record.result === 'known' ? '认识' : '不认识' }}</span>
            <span class="feedback-time">{{ timeAgo(record.studiedAt) }}</span>
          </button>
        </div>
        <p v-else class="growth-empty">还没有学习反馈，去学习一组卡片吧。</p>
      </section>
    </div>

    <section class="panel growth-trend">
      <div class="growth-panel-head">
        <div>
          <h2>学习反馈趋势</h2>
          <p>每天的学习量，以及其中「认识」的数量。</p>
        </div>
        <div class="growth-range">
          <button type="button" :class="{ active: range === 7 }" @click="range = 7">7 天</button>
          <button type="button" :class="{ active: range === 14 }" @click="range = 14">14 天</button>
        </div>
      </div>
      <ActivityChart :data="rangeData" :height="230" />
      <div class="growth-chart-foot">
        <div><span>区间反馈</span><strong>{{ rangeTotal }} 次</strong></div>
        <div><span>区间认识率</span><strong>{{ rangeAccuracy }}%</strong></div>
        <div><span>平均每天</span><strong>{{ avgDaily }} 次</strong></div>
        <div><span>平均停留</span><strong>{{ avgDuration }} 秒</strong></div>
      </div>
    </section>

    <section class="panel growth-panel growth-notebooks">
      <div class="growth-panel-head">
        <div>
          <h2>单词本的平均熟练度</h2>
          <p>集合只是容器，不改变词本身的进度。</p>
        </div>
        <router-link to="/notebooks" class="text-link">管理单词本<el-icon><ArrowRight /></el-icon></router-link>
      </div>
      <div v-if="notebookStats.length" class="growth-nb-list">
        <button
          v-for="item in notebookStats"
          :key="item.id"
          type="button"
          class="growth-nb-row"
          @click="router.push({ path: '/notebooks', query: { notebook: item.id } })"
        >
          <span class="growth-nb-main">
            <span class="growth-nb-top">
              <strong>{{ item.name }}</strong>
              <span>{{ item.count }} 词 · {{ item.level.short }} {{ item.level.label }}</span>
            </span>
            <span class="growth-nb-track"><span :style="{ width: `${item.avg}%`, background: item.color }"></span></span>
          </span>
          <span class="growth-nb-score">{{ item.avg }}</span>
        </button>
      </div>
      <p v-else class="growth-empty">还没有单词本。</p>
    </section>

    <p class="demo-note"><span class="demo-dot"></span>演示数据 · 成长数字由本地词汇与学习反馈实时计算</p>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ArrowRight, Reading } from '@element-plus/icons-vue'
import { useAppStore } from '@/stores/app'
import { timeAgo } from '@/utils'
import { levelMeta, PROFICIENCY_META, progressOf, scoreToLevel } from '@/utils/progress'
import PageHeader from '@/components/common/PageHeader.vue'
import ActivityChart from '@/components/charts/ActivityChart.vue'

const store = useAppStore()
const router = useRouter()
const range = ref<7 | 14>(14)

const levelDistribution = computed(() => {
  const counts = PROFICIENCY_META.map((meta) => ({
    ...meta,
    count: store.words.filter((word) => scoreToLevel(progressOf(word).score) === meta.level).length,
  }))
  const total = store.totalWords || 1
  return counts.map((item) => ({
    ...item,
    percent: Math.round((item.count / total) * 100),
    color: `var(--vw-prof-l${item.level}-chart)`,
  }))
})

const rangeData = computed(() => store.dailyActivity.slice(-range.value))
const rangeTotal = computed(() => rangeData.value.reduce((sum, item) => sum + item.total, 0))
const rangeKnown = computed(() => rangeData.value.reduce((sum, item) => sum + item.known, 0))
const rangeAccuracy = computed(() => (rangeTotal.value ? Math.round((rangeKnown.value / rangeTotal.value) * 100) : 0))
const avgDaily = computed(() => Math.round(rangeTotal.value / range.value))
const avgDuration = computed(() => {
  if (!store.records.length) return 0
  return Math.round(store.records.reduce((sum, record) => sum + record.durationSec, 0) / store.records.length)
})

const recentFeedback = computed(() =>
  store.records.slice(0, 7).map((record) => ({ ...record, word: store.getWord(record.wordId) })),
)

const notebookStats = computed(() =>
  store.notebooks.map((notebook) => {
    const words = store.wordsOfNotebook(notebook.id)
    const avg = words.length
      ? Math.round(words.reduce((sum, word) => sum + progressOf(word).score, 0) / words.length)
      : 0
    return {
      ...notebook,
      count: words.length,
      avg,
      level: levelMeta(avg),
      color: `var(--vw-prof-l${scoreToLevel(avg)}-chart)`,
    }
  }),
)

function openWord(wordId: string): void {
  router.push({ name: 'home', query: { word: wordId } })
}
</script>

<style scoped>
.growth-page {
  gap: 24px;
}
.growth-metrics {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  border-top: 1px solid var(--vm-line);
  border-bottom: 1px solid var(--vm-line);
}
.growth-metric {
  padding: 18px 20px;
  border-right: 1px solid var(--vm-line);
}
.growth-metric:last-child {
  border-right: 0;
}
.growth-metric span {
  display: block;
  margin-bottom: 6px;
  font-size: 11px;
  color: var(--vm-ink-4);
}
.growth-metric strong {
  display: inline-block;
  font-size: 30px;
  font-weight: 700;
  letter-spacing: -0.04em;
  color: var(--vm-ink);
}
.growth-metric em {
  margin-left: 4px;
  font-size: 10px;
  font-style: normal;
  color: var(--vm-ink-4);
}
.growth-grid {
  display: grid;
  grid-template-columns: 1.15fr 0.85fr;
  gap: 16px;
}
.growth-panel {
  padding: 20px 22px;
}
.growth-panel-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 15px;
}
.growth-panel-head h2 {
  margin: 0;
  font-size: 16px;
  font-weight: 650;
  letter-spacing: -0.02em;
}
.growth-panel-head p {
  margin: 5px 0 0;
  font-size: 11px;
  color: var(--vm-ink-4);
}
.growth-total {
  font-size: 10.5px;
  color: var(--vm-ink-4);
  white-space: nowrap;
}
.growth-ladder {
  display: flex;
  flex-direction: column;
  gap: 11px;
}
.growth-level-row {
  display: grid;
  grid-template-columns: 8px 74px 42px minmax(0, 1fr) 22px 34px;
  align-items: center;
  gap: 8px;
  min-height: 22px;
}
.growth-level-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}
.growth-level-label {
  font-size: 11px;
  font-weight: 600;
  color: var(--vm-ink-2);
  white-space: nowrap;
}
.growth-level-range {
  font-size: 9.5px;
  color: var(--vm-ink-4);
  white-space: nowrap;
}
.growth-level-track {
  height: 7px;
  border-radius: 99px;
  background: var(--vm-surface-3);
  overflow: hidden;
}
.growth-level-track span {
  display: block;
  height: 100%;
  min-width: 2px;
  border-radius: inherit;
  transition: width 220ms ease;
}
.growth-level-row strong {
  text-align: right;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  color: var(--vm-ink);
}
.growth-level-percent {
  text-align: right;
  font-size: 9.5px;
  color: var(--vm-ink-4);
  font-variant-numeric: tabular-nums;
}
.growth-note {
  margin: 16px 0 0;
  padding-top: 12px;
  border-top: 1px solid var(--vm-line);
  font-size: 10px;
  line-height: 1.55;
  color: var(--vm-ink-4);
}
.growth-feedback-list {
  display: flex;
  flex-direction: column;
}
.feedback-row {
  display: grid;
  grid-template-columns: 8px minmax(0, 1fr) auto auto;
  align-items: center;
  gap: 10px;
  min-height: 35px;
  padding: 0 2px;
  border: 0;
  border-bottom: 1px solid var(--vm-line);
  background: transparent;
  text-align: left;
  color: var(--vm-ink);
  font-family: var(--vm-font);
  cursor: pointer;
}
.feedback-row:last-child {
  border-bottom: 0;
}
.feedback-row:hover .feedback-word {
  color: var(--vm-primary);
}
.feedback-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--vm-success);
}
.feedback-dot.unknown {
  background: var(--vm-warning);
}
.feedback-word {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12.5px;
  font-weight: 600;
}
.feedback-result {
  font-size: 10px;
  color: var(--vm-ink-4);
}
.feedback-time {
  font-size: 9.5px;
  color: var(--vm-ink-4);
  white-space: nowrap;
}
.growth-empty {
  margin: 22px 0;
  text-align: center;
  font-size: 11.5px;
  color: var(--vm-ink-4);
}
.growth-trend {
  padding: 20px 22px 16px;
}
.growth-range {
  display: inline-flex;
  gap: 2px;
  padding: 3px;
  border-radius: 8px;
  background: var(--vm-surface-2);
  border: 1px solid var(--vm-line);
}
.growth-range button {
  height: 26px;
  padding: 0 10px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--vm-ink-4);
  font: 500 10.5px/1 var(--vm-font);
  cursor: pointer;
}
.growth-range button.active {
  background: var(--vm-surface);
  color: var(--vm-ink);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.07);
}
.growth-chart-foot {
  display: flex;
  gap: 32px;
  margin-top: 8px;
  padding-top: 12px;
  border-top: 1px solid var(--vm-line);
}
.growth-chart-foot span {
  display: block;
  margin-bottom: 3px;
  font-size: 9.5px;
  color: var(--vm-ink-4);
}
.growth-chart-foot strong {
  font-size: 12px;
  color: var(--vm-ink-2);
}
.growth-notebooks {
  padding-bottom: 14px;
}
.growth-nb-list {
  display: flex;
  flex-direction: column;
}
.growth-nb-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 38px;
  align-items: center;
  gap: 11px;
  min-height: 46px;
  border: 0;
  border-bottom: 1px solid var(--vm-line);
  background: transparent;
  text-align: left;
  color: var(--vm-ink);
  font-family: var(--vm-font);
  cursor: pointer;
}
.growth-nb-row:last-child {
  border-bottom: 0;
}
.growth-nb-main {
  min-width: 0;
}
.growth-nb-top {
  display: flex;
  align-items: baseline;
  gap: 9px;
}
.growth-nb-top strong {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  font-weight: 600;
}
.growth-nb-top span {
  flex: 0 0 auto;
  font-size: 9.5px;
  color: var(--vm-ink-4);
}
.growth-nb-track {
  display: block;
  height: 4px;
  margin-top: 5px;
  border-radius: 99px;
  background: var(--vm-surface-3);
  overflow: hidden;
}
.growth-nb-track span {
  display: block;
  height: 100%;
  border-radius: inherit;
}
.growth-nb-score {
  text-align: right;
  font-size: 12px;
  font-weight: 650;
  font-variant-numeric: tabular-nums;
  color: var(--vm-ink-2);
}
@media (max-width: 900px) {
  .growth-grid {
    grid-template-columns: 1fr;
  }
  .growth-metrics {
    grid-template-columns: 1fr 1fr;
  }
  .growth-metric:nth-child(2) {
    border-right: 0;
  }
  .growth-metric:nth-child(-n + 2) {
    border-bottom: 1px solid var(--vm-line);
  }
}
@media (max-width: 640px) {
  .growth-metric {
    padding: 14px 12px;
  }
  .growth-metric strong {
    font-size: 25px;
  }
  .growth-panel,
  .growth-trend {
    padding: 16px;
  }
  .growth-level-row {
    grid-template-columns: 8px 66px minmax(0, 1fr) 20px 30px;
  }
  .growth-level-range {
    display: none;
  }
  .growth-chart-foot {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
  }
  .growth-panel-head {
    flex-direction: column;
    gap: 10px;
  }
}
</style>
