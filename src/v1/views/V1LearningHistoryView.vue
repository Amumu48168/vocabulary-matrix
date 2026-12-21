<template>
  <section v-if="loading" class="v1-page v1-learning-page">
    <V1StatusState type="loading" title="正在加载学习历史" />
  </section>
  <section v-else-if="loadError" class="v1-page v1-learning-page">
    <V1StatusState type="error" title="学习历史加载失败" :description="loadError" @retry="retryLoad" />
  </section>
  <section v-else class="v1-page v1-learning-page">
    <header class="v1-page-head">
      <div>
        <h1>学习历史</h1>
        <p>按会话开始日分组；未完成会话允许继续或提前结束，其余只读。</p>
      </div>
      <div class="v1-page-actions">
        <RouterLink class="v1-button v1-button--ghost" to="/v1/learning">返回学习中心</RouterLink>
        <RouterLink class="v1-button v1-button--ghost" to="/v1/learning/stats">学习统计</RouterLink>
      </div>
    </header>

    <nav class="v1-learning-tabs" aria-label="学习中心分区">
      <RouterLink to="/v1/learning">学习</RouterLink>
      <RouterLink to="/v1/learning/stats">统计</RouterLink>
      <RouterLink to="/v1/learning/history" class="active">历史</RouterLink>
    </nav>

    <div class="v1-history-filters">
      <select v-model="range" aria-label="历史时间范围">
        <option value="all">全部时间</option>
        <option value="7">最近 7 天</option>
        <option value="30">最近 30 天</option>
        <option value="90">最近 90 天</option>
        <option value="custom">自定义</option>
      </select>
      <template v-if="range === 'custom'">
        <input v-model="customStart" type="date" aria-label="历史开始日期" />
        <input v-model="customEnd" type="date" aria-label="历史结束日期" />
      </template>
      <select v-model="statusFilter" aria-label="会话状态">
        <option value="all">全部状态</option>
        <option value="active">未完成</option>
        <option value="completed">已完成</option>
        <option value="ended">提前结束</option>
      </select>
      <select v-model="notebookFilter" aria-label="单词本范围">
        <option value="all">全部单词本</option>
        <option v-for="notebook in notebookOptions" :key="notebook.id" :value="notebook.id">{{ notebook.name }}</option>
      </select>
      <button type="button" class="v1-button v1-button--ghost" @click="resetFilters">重置</button>
      <details v-if="isDev" class="v1-trash-debug">
        <summary>调试</summary>
        <button type="button" class="v1-button v1-button--ghost" @click="simulateLoadFailure">模拟加载失败</button>
      </details>
    </div>
    <div v-if="behaviorDay" class="v1-history-behavior-filter">
      正在查看保存的行为日期 <strong>{{ behaviorDay }}</strong>（含跨日会话）；普通历史仍按会话开始日分组。
      <button type="button" class="v1-text-button" @click="clearBehaviorDay">清除行为日期</button>
    </div>

    <div class="v1-history-layout" :class="{ 'has-detail': selectedSession }">
      <div class="v1-history-list">
        <div v-if="loadError" class="v1-session-error">{{ loadError }}</div>
        <template v-if="groupedSessions.length">
          <section v-for="group in groupedSessions" :key="group.day" class="v1-history-group">
            <h2>{{ group.day }}</h2>
            <button
              v-for="session in group.sessions"
              :key="session.id"
              type="button"
              class="v1-history-row"
              :class="{ active: selectedSession?.id === session.id }"
              @click="selectedSessionId = session.id"
            >
              <span class="v1-history-mode">{{ modeLabel(session.mode) }}</span>
              <span class="v1-history-scope">{{ session.notebookNameSnapshot || '全部个人词库' }}</span>
              <span>{{ Object.keys(session.results).length }} / {{ session.queue.length }} 卡</span>
              <span class="v1-history-status">{{ statusLabel(session) }}</span>
              <span class="v1-history-time">{{ formatTime(session.startedAt, session.timezoneSnapshot) }}</span>
            </button>
          </section>
          <div ref="sentinel" class="v1-history-sentinel">
            <button v-if="hasMore" type="button" class="v1-button v1-button--ghost" @click="loadMore">加载更多</button>
            <span v-else>已经到底了</span>
          </div>
        </template>
        <V1StatusState v-else type="empty" title="暂无学习历史" description="完成或提前结束一次学习会话后会出现在这里。">
          <RouterLink class="v1-button v1-button--primary" to="/v1/learning">去学习</RouterLink>
        </V1StatusState>
      </div>

      <aside v-if="selectedSession" class="v1-history-detail">
        <div class="v1-history-detail-head">
          <div>
            <div class="v1-page-kicker">{{ statusLabel(selectedSession) }} · {{ modeLabel(selectedSession.mode) }}</div>
            <h2>{{ formatSnapshotDay(selectedSession.startDaySnapshot) }}</h2>
            <p>{{ selectedSession.notebookNameSnapshot || '全部个人词库' }} · {{ Object.keys(selectedSession.results).length }} 个有效反馈</p>
          </div>
          <button type="button" class="v1-icon-button" aria-label="关闭学习历史详情" @click="selectedSessionId = ''">×</button>
        </div>
        <div class="v1-history-summary-grid">
          <div><span>开始</span><strong>{{ formatTime(selectedSession.startedAt, selectedSession.timezoneSnapshot) }}</strong></div>
          <div><span>结束</span><strong>{{ selectedSession.endedAt ? formatTime(selectedSession.endedAt, selectedSession.timezoneSnapshot) : '进行中' }}</strong></div>
          <div><span>有效时长</span><strong>{{ formatDuration(selectedSession.status === 'active' ? learning.sessionDurationMs(selectedSession.id) : selectedSession.activeMs) }}</strong></div>
          <div><span>状态</span><strong>{{ statusLabel(selectedSession) }}</strong></div>
        </div>
        <div class="v1-page-actions">
          <RouterLink v-if="selectedSession.status === 'active'" class="v1-button v1-button--primary" :to="`/v1/learning/session/${selectedSession.id}`">继续学习</RouterLink>
          <button v-if="selectedSession.status === 'active'" type="button" class="v1-button v1-button--danger-ghost" @click="endSelected">提前结束</button>
        </div>
        <div class="v1-history-word-list">
          <h3>词汇反馈</h3>
          <div v-for="result in sortedResults" :key="result.wordId" class="v1-history-word">
            <div>
              <strong>{{ result.termSnapshot }}</strong>
              <span>{{ result.notebookNamesSnapshot.join('、') || '未关联单词本快照' }}</span>
            </div>
            <div class="v1-history-word-result">
              <span :class="result.result === 'know' ? 'success' : 'failure'">{{ result.result === 'know' ? '认识' : '不认识' }}</span>
              <span>{{ result.feedbackCount }} 次反馈</span>
              <span>分数 {{ result.scoreBefore }} → {{ result.scoreAfter }}</span>
              <span>阶段 {{ result.stageBefore }} → {{ result.stageAfter }}</span>
            </div>
            <button v-if="library.getWord(result.wordId) && !library.getWord(result.wordId)?.deletedAt" type="button" class="v1-text-button" @click="openWord(result.wordId)">打开词汇</button>
            <span v-else class="v1-history-deleted">已删除，历史保留</span>
          </div>
          <p v-if="!sortedResults.length" class="v1-empty-detail">本次会话没有有效反馈。</p>
        </div>
        <p class="v1-mock-note">快照保留当时拼写/单词本/结果；永久删除不继承新 ID，不提供编辑或清空历史入口。</p>
      </aside>
    </div>

    <p class="v1-history-footnote">范围筛选含已删除单词本快照；返回列表会保留当前筛选和滚动位置。</p>
  </section>
</template>

<script setup lang="ts">
import { useConnection } from '@/v1/api/connection'
const server = useConnection()
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useV1LibraryStore } from '@/v1/stores/library'
import { useV1LearningStore } from '@/v1/stores/learning'
import type { V1LearningSession, V1SessionWordResult } from '@/v1/learning/types'
import { addDaysToDayKey } from '@/v1/learning/time'
import V1StatusState from '@/v1/components/common/V1StatusState.vue'

const isDev = import.meta.env.DEV

const route = useRoute()
const router = useRouter()
const library = useV1LibraryStore()
const learning = useV1LearningStore()

const range = ref('all')
const statusFilter = ref<'all' | 'active' | 'completed' | 'ended'>('all')
const notebookFilter = ref('all')
const behaviorDay = ref('')
const customStart = ref(addDaysToDayKey(learning.today(), -30))
const customEnd = ref(learning.today())
const selectedSessionId = ref('')
const visibleCount = ref(10)
const loading = ref(true)
const loadError = ref('')
const forceFailure = ref(false)
const sentinel = ref<HTMLElement | null>(null)
let observer: IntersectionObserver | null = null

const selectedSession = computed(() => (selectedSessionId.value ? learning.getSession(selectedSessionId.value) : undefined))
const notebookOptions = computed(() => {
  const values = new Map<string, string>()
  for (const notebook of library.activeNotebooks) values.set(notebook.id, notebook.name)
  for (const session of learning.stored.sessions) {
    if (session.notebookId && session.notebookNameSnapshot) values.set(session.notebookId, session.notebookNameSnapshot)
  }
  return [...values.entries()].map(([id, name]) => ({ id, name }))
})

const filteredSessions = computed(() => {
  const today = learning.today()
  let fromDay: string | undefined
  let toDay: string | undefined
  if (range.value === 'custom') {
    fromDay = customStart.value || undefined
    toDay = customEnd.value || undefined
  } else if (range.value !== 'all') {
    fromDay = addDaysToDayKey(today, -(Number(range.value) - 1))
    toDay = today
  }
  return learning
    .listSessions({
      fromDay: behaviorDay.value ? undefined : fromDay,
      toDay: behaviorDay.value ? undefined : toDay,
      behaviorDay: behaviorDay.value || undefined,
      status: statusFilter.value,
    })
    .filter((session) => {
      if (notebookFilter.value === 'all') return true
      return session.notebookId === notebookFilter.value
    })
})

const visibleSessions = computed(() => filteredSessions.value.slice(0, visibleCount.value))
const groupedSessions = computed(() => {
  const groups: Array<{ day: string; sessions: V1LearningSession[] }> = []
  for (const session of visibleSessions.value) {
    const day = formatSnapshotDay(session.startDaySnapshot)
    const last = groups[groups.length - 1]
    if (last && last.day === day) last.sessions.push(session)
    else groups.push({ day, sessions: [session] })
  }
  return groups
})
const hasMore = computed(() => visibleCount.value < filteredSessions.value.length)
const sortedResults = computed(() =>
  selectedSession.value
    ? [...Object.values(selectedSession.value.results)].sort((a, b) => a.occurredAt.localeCompare(b.occurredAt))
    : [],
)

function modeLabel(mode: string): string {
  return { new: '新词学习', due: '到期复习', free: '自由学习' }[mode] ?? mode
}

function statusLabel(session: V1LearningSession): string {
  if (session.status === 'active') return '未完成'
  if (session.status === 'completed') return '已完成'
  return '提前结束'
}

function formatSnapshotDay(day: string): string {
  const [year, month, date] = day.split('-')
  return `${year}年${Number(month)}月${Number(date)}日`
}

function formatTime(value: string, timeZoneSnapshot: string): string {
  return new Intl.DateTimeFormat('zh-CN', { timeStyle: 'short', timeZone: timeZoneSnapshot }).format(new Date(value))
}

function formatDuration(ms: number): string {
  if (server) return '暂未接入'
  const minutes = Math.floor(ms / 60000)
  if (minutes < 60) return `${minutes} 分钟`
  return `${Math.floor(minutes / 60)} 小时 ${minutes % 60} 分`
}

function clearBehaviorDay(): void {
  behaviorDay.value = ''
  range.value = 'all'
  visibleCount.value = 10
}

async function loadHistory(): Promise<void> {
  loading.value = true
  loadError.value = ''
  await new Promise((resolve) => window.setTimeout(resolve, 180))
  if (forceFailure.value) {
    loading.value = false
    loadError.value = '模拟学习历史加载失败：请重试'
    return
  }
  loading.value = false
}

function retryLoad(): void {
  forceFailure.value = false
  void loadHistory()
}

function simulateLoadFailure(): void {
  forceFailure.value = true
  void loadHistory()
}

function resetFilters(): void {
  range.value = 'all'
  statusFilter.value = 'all'
  notebookFilter.value = 'all'
  behaviorDay.value = ''
  customStart.value = addDaysToDayKey(learning.today(), -30)
  customEnd.value = learning.today()
  visibleCount.value = 10
}

function loadMore(): void {
  visibleCount.value += 10
}

function endSelected(): void {
  if (!selectedSession.value) return
  if (server) { void server.study('end', selectedSession.value.id); return }
  learning.endSession(selectedSession.value.id, 'ended-by-user')
  ElMessage.success('会话已提前结束')
}

async function openWord(wordId: string): Promise<void> {
  await ElMessageBox.alert('将跳转到个人词库；可使用该词汇的详情入口继续查看。', '打开词汇', { confirmButtonText: '知道了' }).catch(() => null)
  void router.push({ path: '/v1/vocabulary', query: { wordId } })
}

watch([range, statusFilter, notebookFilter, behaviorDay, customStart, customEnd], () => {
  visibleCount.value = 10
})

onMounted(async () => {
  learning.initialize()
  const day = typeof route.query.day === 'string' ? route.query.day : ''
  if (day) behaviorDay.value = day
  await loadHistory()
  observer = new IntersectionObserver((entries) => {
    if (entries.some((entry) => entry.isIntersecting) && hasMore.value) loadMore()
  })
  if (sentinel.value) observer.observe(sentinel.value)
})

watch(sentinel, (next) => {
  if (!observer) return
  observer.disconnect()
  if (next) observer.observe(next)
})

onBeforeUnmount(() => {
  observer?.disconnect()
})
</script>
