<template>
  <section v-if="!session" class="v1-page">
    <V1StatusState type="empty" title="学习会话不存在" description="会话可能不存在或尚未加载。">
      <RouterLink class="v1-button v1-button--primary" to="/v1/learning">返回学习中心</RouterLink>
    </V1StatusState>
  </section>
  <section v-else-if="session.status !== 'active'" class="v1-page v1-session-ended">
    <header class="v1-page-head"><div><h1>{{ sessionTitle }}</h1><p>{{ modeLabel(session.mode) }} · {{ session.queue.length }} 个词汇</p></div></header>
    <div class="v1-session-summary">
      <div><strong>{{ Object.keys(session.results).length }}</strong><span>有效反馈</span></div>
      <div><strong>{{ session.stillSkippedWordIds.length }}</strong><span>仍跳过</span></div>
      <div><strong>{{ endReasonLabel }}</strong><span>结束状态</span></div>
    </div>
    <p class="v1-mock-note">{{ sessionStatusNote }} 当前原型不连接真实服务。</p>
    <div class="v1-page-actions">
      <RouterLink class="v1-button v1-button--secondary" to="/v1/learning/history">查看学习历史</RouterLink>
      <RouterLink class="v1-button v1-button--primary" to="/v1/learning">返回学习中心</RouterLink>
    </div>
  </section>
  <section v-else class="v1-page v1-session-page" @keydown="handleKeydown">
    <header class="v1-session-head">
      <button type="button" class="v1-button v1-button--ghost" @click="leaveSession">← 暂停并返回</button>
      <div class="v1-session-progress">
        <div>
          <span>{{ modeLabel(session.mode) }} · {{ session.notebookNameSnapshot || '全部个人词库' }}</span>
          <strong>{{ processedCount }} / {{ session.queue.length }}</strong>
        </div>
        <div class="v1-progress-track"><span :style="{ width: `${progressPercent}%` }"></span></div>
        <span>剩余 {{ remainingCount }} · {{ session.phase === 'review-skipped' ? '复习跳过项' : '主队列' }}</span>
      </div>
      <div class="v1-session-head-actions">
        <span class="v1-session-device">设备 {{ shortDevice }}</span>
      </div>
    </header>

    <div v-if="takeoverMessage" class="v1-session-error">{{ takeoverMessage }}</div>
    <div v-else-if="feedbackError" class="v1-session-error">
      {{ feedbackError }}
      <button type="button" class="v1-text-button" @click="feedbackError = ''">关闭</button>
    </div>

    <div v-if="viewingPrevious && previousResult" class="v1-flashcard v1-previous-card">
      <div class="v1-card-topline">
        <span>回看上一张 · 结果只读</span>
        <button type="button" class="v1-text-button" @click="viewingPrevious = false">返回当前卡</button>
      </div>
      <h1>{{ previousResult.termSnapshot }}</h1>
      <p class="v1-card-pos">{{ previousResult.notebookNamesSnapshot.join('、') || '未关联笔记本' }}</p>
      <div class="v1-previous-result">
        <strong>{{ previousResult.result === 'know' ? '认识' : '不认识' }}</strong>
        <span>分数 {{ previousResult.scoreBefore }} → {{ previousResult.scoreAfter }}</span>
        <span>阶段 {{ previousResult.stageBefore }} → {{ previousResult.stageAfter }}</span>
      </div>
      <p class="v1-mock-note">回看不会重复反馈、不会再次计分。</p>
    </div>

    <div v-else-if="word && current" class="v1-flashcard" :class="{ 'is-revealed': revealed }">
      <div class="v1-card-topline">
        <span>{{ current.termSnapshot }} · {{ session.phase === 'review-skipped' ? '复习跳过项' : '当前卡片' }}</span>
        <span v-if="revealed" class="v1-card-revealed-label">已翻面</span>
      </div>
      <h1>{{ word.term }}</h1>
      <div class="v1-card-meta">
        <span>{{ word.partOfSpeech }}</span>
        <span v-for="notebook in current.notebookNamesSnapshot" :key="notebook" class="v1-notebook-tag">{{ notebook }}</span>
      </div>
      <div class="v1-pronunciation-row">
        <button type="button" class="v1-button v1-button--ghost" @click="simulatePronunciation">发音（模拟 1.0x）</button>
        <span class="v1-mock-note">美式英语 · 无真实音频</span>
      </div>

      <div v-if="!revealed" class="v1-card-front">
        <p>先回忆词义，再翻面查看释义。翻面前不能提交认识/不认识。</p>
        <button type="button" class="v1-button v1-button--primary v1-reveal-button" @click="reveal">翻面查看释义</button>
      </div>

      <div v-else class="v1-card-back">
        <div class="v1-learning-definitions">
          <strong>释义</strong>
          <ol>
            <li v-for="definition in activeDefinitions" :key="definition.id">
              <span>{{ definition.text }}</span>
              <em>{{ definition.isSystem ? '系统原文' : definition.source }}</em>
            </li>
          </ol>
          <p v-if="!activeDefinitions.length" class="v1-empty-detail">该词汇没有有效释义。</p>
        </div>
        <div v-if="activePhrases.length" class="v1-learning-example">
          <strong>短语</strong>
          <p v-for="phrase in activePhrases" :key="phrase.id">{{ phrase.phrase }} · {{ phrase.meaning }}</p>
        </div>
        <div v-if="activeExamples.length" class="v1-learning-example">
          <strong>例句</strong>
          <p v-for="example in activeExamples" :key="example.id">{{ example.sentence }}<br /><span>{{ example.translation }}</span></p>
        </div>
        <div class="v1-feedback-actions">
          <button type="button" class="v1-button v1-button--danger-ghost" :disabled="savingFeedback" @click="submit('unknown')">不认识</button>
          <button type="button" class="v1-button v1-button--primary" :disabled="savingFeedback" @click="submit('know')">认识</button>
        </div>
        <p class="v1-mock-note">认识 +10 分与连续成功；不认识 −15 分并重置 1 天阶段。独立模拟保存，不伪造服务成功。</p>
      </div>
    </div>

    <V1StatusState
      v-else
      type="empty"
      title="当前没有可学习卡片"
      description="剩余项目可能全部失效或已结束，会话会自动提前结束并记录原因。"
    >
      <RouterLink class="v1-button v1-button--primary" to="/v1/learning">返回学习中心</RouterLink>
    </V1StatusState>

    <footer v-if="current && !viewingPrevious" class="v1-session-footer">
      <button type="button" class="v1-button v1-button--ghost" :disabled="processedCount === 0" @click="showPrevious">上一张</button>
      <button type="button" class="v1-button v1-button--ghost" :disabled="savingFeedback" @click="skip">跳过（不计分）</button>
      <label class="v1-inline-check v1-session-autoplay">
        <input v-model="autoPlay" type="checkbox" @change="saveAutoPlay" />
        自动播放（模拟）
      </label>
      <details class="v1-session-debug">
        <summary>调试</summary>
        <label class="v1-inline-check">
          <input v-model="simulateFailure" type="checkbox" />
          模拟保存失败
        </label>
      </details>
    </footer>

    <p class="v1-session-keyhelp">键盘：Space 翻面 · 1 认识 · 2 不认识 · S 跳过 · ← 上一张</p>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { useV1LibraryStore } from '@/v1/stores/library'
import { useV1LearningStore } from '@/v1/stores/learning'
import type { V1FeedbackResult, V1LearningSession, V1QueueItemSnapshot, V1SessionWordResult } from '@/v1/learning/types'
import V1StatusState from '@/v1/components/common/V1StatusState.vue'

const route = useRoute()
const router = useRouter()
const library = useV1LibraryStore()
const learning = useV1LearningStore()

const sessionId = computed(() => String(route.params.sessionId ?? ''))
const current = ref<V1QueueItemSnapshot | null>(null)
const viewingPrevious = ref(false)
const previousResult = ref<V1SessionWordResult | null>(null)
const simulateFailure = ref(false)
const feedbackError = ref('')
const savingFeedback = ref(false)
const autoPlay = ref(false)
const takeoverMessage = ref('')
let idleTimer: ReturnType<typeof setInterval> | null = null
let lastUiActivity = Date.now()

const session = computed<V1LearningSession | undefined>(() => learning.getSession(sessionId.value))
const word = computed(() => (current.value ? library.getWord(current.value.wordId) : undefined))
const activeDefinitions = computed(() => (word.value ? library.activeDefinitions(word.value) : []))
const activePhrases = computed(() => (word.value ? library.activePhrases(word.value) : []))
const activeExamples = computed(() => (word.value ? library.activeExamples(word.value) : []))
const revealed = computed(() => Boolean(session.value && current.value && session.value.revealedWordId === current.value.wordId))
const processedCount = computed(() => (session.value ? Object.keys(session.value.results).length : 0))
const remainingCount = computed(() =>
  session.value
    ? Math.max(0, session.value.queue.length - processedCount.value - session.value.skippedWordIds.length - session.value.stillSkippedWordIds.length)
    : 0,
)
const progressPercent = computed(() =>
  session.value && session.value.queue.length ? Math.min(100, Math.round((processedCount.value / session.value.queue.length) * 100)) : 0,
)
const shortDevice = computed(() => currentDeviceLabel())
const autoPlayEnabled = computed(() => learning.preferences.autoPlay)
const sessionTitle = computed(() => (session.value?.status === 'completed' ? '学习会话已完成' : '学习会话已提前结束'))
const sessionStatusNote = computed(() =>
  session.value?.status === 'completed'
    ? '本会话已完成，记录保留在历史。'
    : '提前结束不可继续；已产生的有效反馈仍保留在历史。',
)
const endReasonLabel = computed(() => {
  const map: Record<string, string> = {
    completed: '已完成',
    'completed-with-skipped': '完成（含仍跳过）',
    'ended-by-user': '提前结束',
    'remaining-invalid': '剩余词汇失效',
  }
  return map[session.value?.endReason ?? ''] ?? (session.value?.status === 'completed' ? '已完成' : '已结束')
})

function currentDeviceLabel(): string {
  return window.__VM_V1_TEST__?.learning ? '当前设备' : '本地原型设备'
}

function modeLabel(mode: string): string {
  return { new: '新词学习', due: '到期复习', free: '自由学习' }[mode] ?? mode
}

function refresh(): void {
  if (!session.value) return
  current.value = learning.refreshSession(sessionId.value)
  if (session.value.revealedWordId && current.value && session.value.revealedWordId !== current.value.wordId) {
    session.value.revealedWordId = null
  }
}

function touch(): void {
  lastUiActivity = Date.now()
}

function reveal(): void {
  touch()
  if (!session.value) return
  learning.reveal(sessionId.value)
  refresh()
}

function submit(result: V1FeedbackResult): void {
  touch()
  savingFeedback.value = true
  const outcome = learning.submitFeedback({
    sessionId: sessionId.value,
    submissionId: `ui-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    result,
    simulateFailure: simulateFailure.value,
  })
  savingFeedback.value = false
  if (outcome.status === 'success' || outcome.status === 'duplicate') {
    feedbackError.value = ''
    simulateFailure.value = false
    refresh()
  } else if (outcome.status === 'takeover') {
    takeoverMessage.value = outcome.message ?? '当前设备已被接管'
  } else {
    feedbackError.value = outcome.message ?? '模拟保存失败，可重试'
  }
}

function skip(): void {
  touch()
  if (!session.value) return
  learning.skipCurrent(sessionId.value)
  refresh()
}

function showPrevious(): void {
  const results = [...Object.values(session.value?.results ?? {})].sort((a, b) => a.occurredAt.localeCompare(b.occurredAt))
  previousResult.value = results[results.length - 1] ?? null
  viewingPrevious.value = Boolean(previousResult.value)
}

function simulatePronunciation(): void {
  ElMessage.info('模拟美式发音 · 正常速度 1.0x；没有真实音频服务，不伪造播放成功')
}

function saveAutoPlay(): void {
  learning.updatePreferences({ autoPlay: autoPlay.value })
}

function leaveSession(): void {
  learning.pauseSession(sessionId.value)
  void router.push('/v1/learning')
}

function handleKeydown(event: KeyboardEvent): void {
  const target = event.target as HTMLElement | null
  if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return
  if (viewingPrevious.value) {
    if (event.key === 'Escape') viewingPrevious.value = false
    return
  }
  if (!current.value) return
  if (event.code === 'Space') {
    event.preventDefault()
    if (!revealed.value) reveal()
    return
  }
  if (event.key === '1' && revealed.value) submit('know')
  if (event.key === '2' && revealed.value) submit('unknown')
  if (event.key.toLowerCase() === 's') skip()
  if (event.key === 'ArrowLeft') showPrevious()
  touch()
}

function startIdleWatch(): void {
  idleTimer = setInterval(() => {
    if (!session.value || session.value.status !== 'active') return
    if (Date.now() - lastUiActivity >= 5 * 60 * 1000) {
      learning.pauseSession(sessionId.value)
      feedbackError.value = '空闲 5 分钟，已自动暂停；继续交互会恢复计时'
      lastUiActivity = Date.now()
    }
  }, 30 * 1000)
}

watch(
  () => autoPlayEnabled.value,
  (value) => {
    autoPlay.value = value
  },
  { immediate: true },
)

onMounted(() => {
  learning.initialize()
  const active = session.value
  if (active && active.status === 'active') {
    learning.resumeSession(sessionId.value)
    refresh()
  }
  startIdleWatch()
  window.addEventListener('keydown', handleKeydown)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeydown)
  if (idleTimer) clearInterval(idleTimer)
  if (session.value?.status === 'active') learning.pauseSession(sessionId.value)
})
</script>
