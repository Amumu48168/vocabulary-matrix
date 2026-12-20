<template>
  <section class="v1-page v1-learning-page" :class="{ 'v1-a514-learning-config-page': configuring && !activeSession }">
    <header class="v1-page-head">
      <div>
        <h1>学习中心</h1>
        <p>配置新词、到期复习或自由学习；同一时间只保留一个活动会话。</p>
      </div>
      <div class="v1-page-actions">
        <RouterLink class="v1-button v1-button--ghost" to="/v1/learning/stats">学习统计</RouterLink>
        <RouterLink class="v1-button v1-button--ghost" to="/v1/learning/history">学习历史</RouterLink>
      </div>
    </header>

    <nav v-if="!configuring || activeSession" class="v1-learning-tabs" aria-label="学习中心分区">
      <RouterLink to="/v1/learning" class="active">学习</RouterLink>
      <RouterLink to="/v1/learning/stats">统计</RouterLink>
      <RouterLink to="/v1/learning/history">历史</RouterLink>
    </nav>

    <article v-if="activeSession" class="v1-active-session-card">
      <div>
        <div class="v1-page-kicker">{{ server ? '进行中的会话' : '进行中的模拟会话' }}</div>
        <h2>{{ modeLabel(activeSession.mode) }} · {{ activeSession.notebookNameSnapshot || '全部个人词库' }}</h2>
        <p>
          队列 {{ activeSession.queue.length }} 个词汇 · 已反馈 {{ Object.keys(activeSession.results).length }} 个 ·
          开始于 {{ formatDateTime(activeSession.startedAt) }}
        </p>
        <p class="v1-mock-note">单账户单活动会话；刷新或跨页面会恢复原固定队列。</p>
      </div>
      <div class="v1-page-actions">
        <button type="button" class="v1-button v1-button--primary" @click="continueActive">继续学习</button>
        <button type="button" class="v1-button v1-button--danger-ghost" @click="endActive">提前结束</button>
      </div>
    </article>

    <template v-else-if="!configuring">
      <section class="v1-a514-learning-goal">
        <div v-if="goalProgress.enabled">
          <h3>今日目标</h3>
          <div class="v1-a514-learning-number">{{ goalProgress.actual }} <span>/ {{ goalProgress.goal }}</span></div>
          <div class="v1-a514-learning-bar" role="progressbar" aria-label="今日目标完成度" :aria-valuenow="Math.min(goalProgress.actual, goalProgress.goal)" :aria-valuemax="goalProgress.goal">
            <i :style="{ width: Math.min(100, goalProgress.actual / Math.max(1, goalProgress.goal) * 100) + '%' }"></i>
          </div>
        </div>
        <div v-else>
          <h3>今日学习</h3>
          <div class="v1-a514-learning-number">{{ goalProgress.actual }} <span>个词汇</span></div>
        </div>
        <div>
          <h3>开始学习</h3>
          <p>选择新词、到期复习或自由学习</p>
          <button type="button" class="v1-button v1-button--primary" @click="openConfig()">开始学习</button>
        </div>
      </section>
      <div class="v1-a514-mode-entries">
        <button v-for="item in modes" :key="item.value" type="button" class="v1-a514-mode-entry" @click="openConfig(item.value)">
          <strong>{{ item.label }}</strong>
          <span>{{ item.description }}</span>
          <span>{{ learning.availableCount(item.value, null) }} 个可用</span>
        </button>
      </div>
      <section class="v1-a514-learning-recent">
        <h3>最近学习</h3>
        <div v-for="session in recentSessions" :key="session.id" class="v1-a514-recent-line">
          <div>
            <strong>{{ modeLabel(session.mode) }} · {{ session.notebookNameSnapshot || '全部个人词库' }}</strong>
            <span>{{ Object.keys(session.results).length }} 个反馈 · {{ session.status === 'completed' ? '已完成' : '提前结束' }} · {{ formatDateTime(session.startedAt, session.timezoneSnapshot) }}</span>
          </div>
          <RouterLink class="v1-button v1-button--secondary" :to="'/v1/learning/session/' + session.id">查看</RouterLink>
        </div>
        <p v-if="!recentSessions.length">还没有完成的学习会话。</p>
        <RouterLink v-else class="v1-text-button" to="/v1/learning/history">查看学习历史</RouterLink>
      </section>
    </template>

    <section v-else class="v1-learning-layout v1-a514-config-layout">
      <button type="button" class="v1-button v1-button--ghost v1-a514-config-back" @click="router.push('/v1/learning')">← 学习中心</button>
      <h2 class="v1-a514-config-heading">开始学习</h2>
      <div class="v1-learning-config">
        <div class="v1-learning-section-head">
          <h2>学习模式</h2>
          <span>{{ availableTotal }} 个可学习词汇</span>
        </div>
        <div class="v1-learning-modes">
          <button
            v-for="item in modes"
            :key="item.value"
            type="button"
            class="v1-learning-mode"
            :class="{ active: mode === item.value }"
            @click="mode = item.value"
          >
            <strong>{{ item.label }}</strong>
            <span>{{ item.description }}</span>
            <em>{{ availableCountFor(item.value) }} 个可用</em>
          </button>
        </div>

        <div class="v1-learning-section-head"><h2>学习范围</h2></div>
        <div class="v1-learning-scope">
          <label class="v1-inline-check">
            <input v-model="scope" type="radio" value="all" />
            全部个人词库
          </label>
          <label class="v1-inline-check">
            <input v-model="scope" type="radio" value="notebook" />
            指定单词本
          </label>
          <select v-if="scope === 'notebook'" v-model="notebookId">
            <option value="">请选择有效单词本</option>
            <option v-for="notebook in library.activeNotebooks" :key="notebook.id" :value="notebook.id">{{ notebook.name }}</option>
          </select>
        </div>

        <div class="v1-learning-section-head"><h2>本次数量</h2><span>按实际可用数限制</span></div>
        <div class="v1-learning-quantity">
          <button
            v-for="option in quantityOptions"
            :key="option.value"
            type="button"
            class="v1-quantity-chip"
            :class="{ active: quantity === option.value }"
            @click="selectQuantity(option.value)"
          >{{ option.label }}</button>
          <label v-if="quantity === 'custom'" class="v1-inline-check">
            自定义
            <input v-model.number="customQuantity" type="number" min="1" step="1" class="v1-custom-quantity" />
          </label>
        </div>
        <p class="v1-learning-limits">
          实际可用 {{ availableForSelection }} 个；数量选择与默认偏好分离。
        </p>

        <div v-if="startError || unavailableReason" class="v1-learning-error">
          <strong>{{ startError || unavailableReason }}</strong>
          <button type="button" class="v1-text-button" @click="router.push('/v1/vocabulary')">去个人词库补充释义 / 返回词库</button>
        </div>
        <div class="v1-a514-config-actions">
          <button type="button" class="v1-button v1-button--primary v1-learning-start" :disabled="!canStart" @click="start">
            开始学习
          </button>
        </div>
        <p v-if="!activeSession" class="v1-mock-note">
          队列在开始时固定；刷新后恢复。未结束的旧会话可继续或提前结束，不会自动过期。
        </p>
      </div>

      <details class="v1-learning-side v1-a514-learning-preferences">
        <summary>学习偏好与当前状态</summary>
        <section class="v1-learning-panel">
          <h2>每日目标</h2>
          <label class="v1-inline-check">
            <input v-model="goalEnabled" type="checkbox" @change="saveGoal" />
            启用每日目标
          </label>
          <label class="v1-form-row">
            <span>目标词汇数</span>
            <input v-model.number="goalCount" type="number" min="1" max="999" @change="saveGoal" />
          </label>
          <p>默认 20 个不同词汇；同日去重，停用只隐藏进度，不停止记录。</p>
          <p class="v1-goal-progress">今日 {{ goalProgress.actual }} / {{ goalProgress.goal }} 个不同词汇</p>
        </section>
        <section class="v1-learning-panel">
          <h2>学习偏好</h2>
          <label class="v1-form-row"><span>默认数量</span>
            <select v-model.number="defaultQuantity" @change="saveDefaultQuantity">
              <option v-for="value in [10, 20, 50, 100]" :key="value" :value="value">{{ value }}</option>
            </select>
          </label>
          <label class="v1-inline-check">
            <input v-model="autoPlay" :disabled="!!server" type="checkbox" @change="saveAutoPlay" />
            自动播放发音（模拟）
          </label>
          <p class="v1-mock-note">美式英语 · 正常速度 1.0x；无真实音频服务，不伪造播放成功。</p>
        </section>
        <section class="v1-learning-panel">
          <h2>当前学习状态</h2>
          <p>累计有效反馈 {{ stats.feedbackCount }} 次</p>
          <p>已反馈不同词汇 {{ stats.distinctWords }} 个</p>
          <p>当前连续 {{ stats.currentStreak }} 天 · 最长 {{ stats.longestStreak }} 天</p>
          <RouterLink class="v1-text-button" to="/v1/learning/stats">查看完整统计 →</RouterLink>
        </section>
      </details>
    </section>
  </section>
</template>

<script setup lang="ts">
import { useConnection } from '@/v1/api/connection'
const server = useConnection()
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useV1LibraryStore } from '@/v1/stores/library'
import { useV1LearningStore } from '@/v1/stores/learning'
import { useV1ChromeStore } from '@/v1/stores/chrome'
import type { V1LearningMode } from '@/v1/learning/types'

const library = useV1LibraryStore()
const learning = useV1LearningStore()
const route = useRoute()
const router = useRouter()
const chrome = useV1ChromeStore()

const modes: Array<{ value: V1LearningMode; label: string; description: string }> = [
  { value: 'new', label: '新词学习', description: '从未有有效反馈的合格词汇；随机顺序' },
  { value: 'due', label: '到期复习', description: '到期且未掌握；最长逾期优先' },
  { value: 'free', label: '自由学习', description: '全部合格词汇；包含已掌握' },
]
const quantityOptions: Array<{ value: number | 'all' | 'custom'; label: string }> = [
  { value: 10, label: '10' },
  { value: 20, label: '20（默认）' },
  { value: 50, label: '50' },
  { value: 100, label: '100' },
  { value: 'all', label: '全部' },
  { value: 'custom', label: '自定义' },
]

const mode = ref<V1LearningMode>('new')
const scope = ref<'all' | 'notebook'>('all')
const notebookId = ref('')
const quantity = ref<number | 'all' | 'custom'>(20)
const customQuantity = ref(10)
const startError = ref('')
const goalEnabled = ref(true)
const goalCount = ref(20)
const defaultQuantity = ref(20)
const autoPlay = ref(false)

const activeSession = computed(() => learning.activeSession)
const goalProgress = computed(() => learning.goalProgress)
const stats = computed(() => learning.stats)
const configuring = computed(() => route.query.configure === '1' || typeof route.query.notebookId === 'string')
const recentSessions = computed(() => learning.listSessions().filter(session => session.status !== 'active').slice(0, 3))

function openConfig(nextMode: V1LearningMode = 'new'): void {
  void router.push({ path: '/v1/learning', query: { configure: '1', mode: nextMode } })
}

const quantityValue = computed<number | 'all'>(() => {
  if (quantity.value === 'custom') return Number(customQuantity.value) > 0 ? Number(customQuantity.value) : 1
  return quantity.value
})

function scopeNotebook(): string | null {
  return scope.value === 'notebook' && notebookId.value ? notebookId.value : null
}

function availableCountFor(nextMode: V1LearningMode): number {
  return learning.availableCount(nextMode, scopeNotebook())
}

const availableTotal = computed(() => availableCountFor('free'))
const availableForSelection = computed(() => learning.availableCount(mode.value, scopeNotebook()))
const validScope = computed(() => scope.value === 'all' || Boolean(notebookId.value && library.activeNotebooks.some(notebook => notebook.id === notebookId.value)))
const canStart = computed(() => validScope.value && availableForSelection.value > 0 && !activeSession.value)
const unavailableReason = computed(() => {
  if (activeSession.value) return ''
  if (!validScope.value) return '请选择一个有效单词本'
  if (availableForSelection.value > 0) return ''
  return learning.noEligibleReason(mode.value, scopeNotebook())
})

function selectQuantity(value: number | 'all' | 'custom'): void {
  quantity.value = value
}

function modeLabel(value: V1LearningMode): string {
  return modes.find((item) => item.value === value)?.label ?? value
}

function formatDateTime(value: string, timezone = learning.preferences.timezone): string {
  return new Intl.DateTimeFormat('zh-CN', { dateStyle: 'short', timeStyle: 'short', timeZone: timezone }).format(new Date(value))
}

function hydrateSettings(): void {
  const prefs = learning.preferences
  defaultQuantity.value = prefs.defaultQuantity
  if (prefs.defaultQuantity <= 0) {
    quantity.value = 'all'
  } else if ([10, 20, 50, 100].includes(prefs.defaultQuantity)) {
    quantity.value = prefs.defaultQuantity
  } else {
    quantity.value = 'custom'
    customQuantity.value = prefs.defaultQuantity
  }
  goalEnabled.value = prefs.dailyGoalEnabled
  goalCount.value = prefs.dailyGoal
  autoPlay.value = prefs.autoPlay
  const queryMode = route.query.mode
  mode.value = queryMode === 'due' || queryMode === 'free' ? queryMode : 'new'
  const queryNotebook = typeof route.query.notebookId === 'string' ? route.query.notebookId : ''
  if (queryNotebook && library.getNotebook(queryNotebook) && !library.getNotebook(queryNotebook)?.deletedAt) {
    scope.value = 'notebook'
    notebookId.value = queryNotebook
  }
}

function saveGoal(): void {
  if (server) {
    void server.command('prefs',{goal:goalCount.value,enabled:goalEnabled.value,quantity:defaultQuantity.value})
      .then(ok=>{if(!ok)hydrateSettings()})
    return
  }
  learning.updatePreferences({
    dailyGoalEnabled: goalEnabled.value,
    dailyGoal: Math.max(1, Math.floor(Number(goalCount.value) || 20)),
  })
  ElMessage.success('每日目标已保存（模拟）')
}

function saveDefaultQuantity(): void {
  if (server) { saveGoal(); return }
  learning.updatePreferences({ defaultQuantity: defaultQuantity.value })
}

function saveAutoPlay(): void {
  learning.updatePreferences({ autoPlay: autoPlay.value })
}

async function start(): Promise<void> {
  startError.value = ''
  if (scope.value === 'notebook' && !notebookId.value) {
    startError.value = '请选择一个有效单词本'
    return
  }
  if (scope.value === 'notebook') {
    const notebook = library.getNotebook(notebookId.value)
    if (!notebook || notebook.deletedAt) {
      startError.value = '指定单词本已失效或已删除'
      return
    }
  }
  if (server) {
    const quantity = quantityValue.value === 'all' ? availableForSelection.value : quantityValue.value
    if (await server.command('start', {mode:mode.value,book:scopeNotebook(),quantity})) {
      const started = learning.activeSession
      if (started) void router.push('/v1/learning/session/' + started.id)
    } else startError.value = '未能开始，请核对范围或刷新'
    return
  }
  const result = learning.startSession({
    mode: mode.value,
    notebookId: scopeNotebook(),
    quantity: quantityValue.value,
  })
  if (result.status === 'started') {
    void router.push(`/v1/learning/session/${result.session.id}`)
    return
  }
  if (result.status === 'active-exists') {
    startError.value = '已有未结束会话，请先继续或提前结束'
    return
  }
  startError.value = result.reason
}

function continueActive(): void {
  if (activeSession.value) void router.push(`/v1/learning/session/${activeSession.value.id}`)
}

async function endActive(): Promise<void> {
  if (!activeSession.value) return
  const sessionId = activeSession.value.id
  try {
    await ElMessageBox.confirm('提前结束会保留已产生的有效记录，剩余卡片不可继续。确认结束？', '结束会话', {
      type: 'warning',
      confirmButtonText: '提前结束',
      cancelButtonText: '取消',
    })
  } catch {
    return
  }
  if (server) { if (await server.study('end', sessionId)) openConfig(); return }
  if (!learning.endSession(sessionId, 'ended-by-user')) {
    ElMessage.warning('未结束：会话已变化或当前设备无操作权限')
    return
  }
  ElMessage.success('会话已提前结束')
  openConfig()
}

watch([mode, scope, notebookId], () => {
  startError.value = ''
})

watch(() => route.query, () => {
  if (route.path !== '/v1/learning') return
  scope.value = 'all'
  notebookId.value = ''
  startError.value = ''
  if (configuring.value) hydrateSettings()
}, { deep: true })
watch([configuring, activeSession], () => {
  if (route.path === '/v1/learning') chrome.configure({ title: configuring.value && !activeSession.value ? '学习配置' : '学习中心' })
}, { immediate: true })

onMounted(() => {
  learning.initialize()
  hydrateSettings()
})
</script>
