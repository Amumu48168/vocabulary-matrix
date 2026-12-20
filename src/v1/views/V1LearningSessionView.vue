<template>
  <section v-if="!session" class="v1-page">
    <V1StatusState type="empty" title="学习会话不存在" description="会话可能不存在或尚未加载。">
      <RouterLink class="v1-button v1-button--primary" to="/v1/learning">返回学习中心</RouterLink>
    </V1StatusState>
  </section>
  <section v-else-if="session.status !== 'active' && !lostSubmission" class="v1-page v1-session-ended">
    <header class="v1-page-head"><div><h1>{{ sessionTitle }}</h1><p>{{ modeLabel(session.mode) }} · {{ session.queue.length }} 个词汇</p></div></header>
    <div class="v1-session-summary">
      <div><strong>{{ Object.keys(session.results).length }}</strong><span>有效反馈</span></div>
      <div><strong>{{ session.stillSkippedWordIds.length }}</strong><span>仍跳过</span></div>
      <div><strong>{{ endReasonLabel }}</strong><span>结束状态</span></div>
    </div>
    <p class="v1-mock-note">{{ sessionStatusNote }} {{ server ? '' : '当前原型不连接真实服务。' }}</p>
    <div v-if="stillSkippedTerms.length" class="v1-session-still-skipped">
      <strong>仍跳过（不计分/不调度）</strong>
      <span v-for="item in stillSkippedTerms" :key="item.wordId">{{ item.termSnapshot }}</span>
    </div>
    <div v-if="progress.invalid > 0" class="v1-session-still-skipped">
      <strong>自动跳过（失效/无有效释义）</strong>
      <span v-for="item in invalidTerms" :key="item.wordId">{{ item.termSnapshot }}</span>
    </div>
    <div class="v1-page-actions">
      <RouterLink class="v1-button v1-button--secondary" to="/v1/learning/history">查看学习历史</RouterLink>
      <RouterLink class="v1-button v1-button--primary" to="/v1/learning">返回学习中心</RouterLink>
    </div>
  </section>
  <section v-else class="v1-page v1-session-page">
    <header class="v1-session-head">
      <button type="button" class="v1-button v1-button--ghost" :disabled="Boolean(lostSubmission)" @click="leaveSession">← 暂停并返回</button>
      <div class="v1-session-progress">
        <div>
          <span>{{ modeLabel(session.mode) }} · {{ session.notebookNameSnapshot || '全部个人词库' }}</span>
          <strong>{{ progress.processed }} / {{ progress.planned }}</strong>
        </div>
        <div class="v1-progress-track"><span :style="{ width: `${progressPercent}%` }"></span></div>
        <span>
          剩余 {{ progress.remaining }} · 已跳过 {{ progress.stillSkipped }} · 失效 {{ progress.invalid }} ·
          {{ progress.phase === 'review-skipped' ? '复习跳过项' : '主队列' }} · 有效时长 {{ server ? '暂未接入' : durationLabel }}
        </span>
      </div>
      <div class="v1-session-head-actions">
        <span class="v1-session-device">{{ isOwner ? '当前设备' : '只读（已被接管）' }}</span>
      </div>
    </header>

    <div v-if="learning.storageError" class="v1-session-error">
      模拟持久化异常：当前会话可能无法在刷新后恢复；这是本地演示限制，不代表真实存储可靠性。
    </div>
    <div v-if="!isOwner" class="v1-session-error">
      当前设备已被另一设备接管，只读；反馈、翻面、跳过、暂停和结束操作均被拒绝。
      <button v-if="server" class="v1-text-button" @click="claim">接管学习</button>
    </div>
    <div v-else-if="takeoverMessage" class="v1-session-error">{{ takeoverMessage }}</div>
    <div v-else-if="feedbackError" class="v1-session-error">
      {{ feedbackError }}
      <button v-if="lostSubmission" type="button" class="v1-text-button" @click="retryLost">重试确认</button>
      <button v-else type="button" class="v1-text-button" @click="feedbackError = ''">关闭</button>
    </div>

    <div v-if="viewingPrevious && previousResult" class="v1-flashcard v1-previous-card">
      <div class="v1-card-topline">
        <span>回看上一张 · 结果只读</span>
        <button type="button" class="v1-text-button" @click="viewingPrevious = false">返回当前卡</button>
      </div>
      <h1>{{ previousResult.termSnapshot }}</h1>
      <p class="v1-card-pos">{{ previousResult.notebookNamesSnapshot.join('、') || '未关联单词本' }}</p>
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
        <button type="button" class="v1-button v1-button--primary v1-reveal-button" :disabled="!isOwner || Boolean(lostSubmission)" @click="reveal">翻面查看释义</button>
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
          <button type="button" class="v1-button v1-button--danger-ghost" :disabled="!isOwner || savingFeedback" @click="submit('unknown')">不认识</button>
          <button type="button" class="v1-button v1-button--primary" :disabled="!isOwner || savingFeedback" @click="submit('know')">认识</button>
        </div>
        <p class="v1-mock-note">认识 +10 分与连续成功；不认识 −15 分并重置 1 天阶段。{{ server ? '已连接本机测试库。' : '独立模拟保存，不伪造服务成功。' }}</p>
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
      <button type="button" class="v1-button v1-button--ghost" :disabled="progress.processed === 0 || Boolean(lostSubmission)" @click="showPrevious">上一张</button>
      <button type="button" class="v1-button v1-button--ghost" :disabled="!isOwner || savingFeedback || Boolean(lostSubmission)" @click="skip">跳过（不计分）</button>
      <label class="v1-inline-check v1-session-autoplay">
        <input v-model="autoPlay" type="checkbox" :disabled="!!server || !isOwner || Boolean(lostSubmission)" @change="saveAutoPlay" />
        自动播放（会话快照 · 模拟）
      </label>
      <details v-if="isDev" class="v1-session-debug">
        <summary>调试</summary>
        <label class="v1-inline-check">
          <input v-model="simulateFailure" type="checkbox" :disabled="!isOwner" />
          模拟保存失败（不写入）
        </label>
        <label class="v1-inline-check">
          <input v-model="simulateLostResponse" type="checkbox" :disabled="!isOwner" />
          模拟响应丢失（已写入、客户端未收到）
        </label>
      </details>
    </footer>

    <p class="v1-session-keyhelp">键盘：Space 翻面 · 1 认识 · 2 不认识 · S 跳过 · ← 上一张</p>
  </section>
</template>

<script setup lang="ts">
import { useConnection } from '@/v1/api/connection'
const server = useConnection()
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { useV1LibraryStore } from '@/v1/stores/library'
import { useV1LearningStore } from '@/v1/stores/learning'
import type { V1FeedbackResult, V1LearningSession, V1QueueItemSnapshot, V1SessionWordResult } from '@/v1/learning/types'
import V1StatusState from '@/v1/components/common/V1StatusState.vue'

const isDev = import.meta.env.DEV

const route = useRoute()
const router = useRouter()
const library = useV1LibraryStore()
const learning = useV1LearningStore()

const sessionId = computed(() => String(route.params.sessionId ?? ''))
const current = ref<V1QueueItemSnapshot | null>(null)
const viewingPrevious = ref(false)
const previousResult = ref<V1SessionWordResult | null>(null)
const simulateFailure = ref(false)
const simulateLostResponse = ref(false)
const lostSubmission = ref<{ submissionId: string; result: V1FeedbackResult } | null>(null)
const feedbackError = ref('')
const savingFeedback = ref(false)
const autoPlay = ref(false)
const takeoverMessage = ref('')
const durationMs = ref(0)
let idleTimer: ReturnType<typeof setInterval> | null = null
let lastUiActivity = Date.now()

const session = computed<V1LearningSession | undefined>(() => learning.getSession(sessionId.value))
const word = computed(() => (current.value ? library.getWord(current.value.wordId) : undefined))
const activeDefinitions = computed(() => (word.value ? library.activeDefinitions(word.value) : []))
const activePhrases = computed(() => (word.value ? library.activePhrases(word.value) : []))
const activeExamples = computed(() => (word.value ? library.activeExamples(word.value) : []))
const revealed = computed(() => Boolean(session.value && current.value && session.value.revealedWordId === current.value.wordId))
const progress = computed(() =>
  session.value
    ? learning.sessionProgress(session.value.id)
    : { processed: 0, planned: 0, remaining: 0, stillSkipped: 0, invalid: 0, phase: null, mainRemaining: 0, reviewRemaining: 0 },
)
const progressPercent = computed(() =>
  progress.value.planned ? Math.min(100, Math.round((progress.value.processed / progress.value.planned) * 100)) : 0,
)
const isOwner = computed(() => Boolean(session.value && session.value.ownerDeviceId === learning.currentDeviceId))
const durationLabel = computed(() => formatDuration(durationMs.value))
const stillSkippedTerms = computed(() => {
  const active = session.value
  if (!active) return []
  return active.stillSkippedWordIds
    .map((wordId) => active.queue.find((item) => item.wordId === wordId))
    .filter((item): item is V1QueueItemSnapshot => Boolean(item))
})
const invalidTerms = computed(() => {
  const active = session.value
  if (!active) return []
  return active.autoSkippedWordIds
    .map((wordId) => active.queue.find((item) => item.wordId === wordId))
    .filter((item): item is V1QueueItemSnapshot => Boolean(item))
})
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
    'completed-with-invalid': '完成（含失效词）',
    'ended-by-user': '提前结束',
    'remaining-invalid': '剩余词汇失效',
  }
  return map[session.value?.endReason ?? ''] ?? (session.value?.status === 'completed' ? '已完成' : '已结束')
})

function formatDuration(ms: number): string {
  const minutes = Math.floor(ms / 60000)
  if (minutes < 60) return `${minutes} 分`
  return `${Math.floor(minutes / 60)} 时 ${minutes % 60} 分`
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
  refreshDuration()
}

function refreshDuration(): void {
  durationMs.value = session.value ? learning.sessionDurationMs(sessionId.value) : 0
}

function touch(): void {
  lastUiActivity = Date.now()
}

async function claim(): Promise<void> {
  if (window.confirm('确认接管学习？原设备将只读。')) await remoteStep('takeover')
}

async function remoteStep(action: string): Promise<void> {
  if (!server || savingFeedback.value) return
  savingFeedback.value = true
  try {
    const ok = await server.study(action, sessionId.value)
    feedbackError.value = ok ? '' : '操作未确认，请核对当前卡片'
    refresh()
  } finally { savingFeedback.value = false }
}

function reveal(): void {
  if (server) { void remoteStep('reveal'); return }
  touch()
  if (lostSubmission.value) {
    feedbackError.value = '响应丢失待确认：请先重试确认原反馈，不能翻面或推进下一卡'
    return
  }
  if (!session.value || !isOwner.value) {
    takeoverMessage.value = '当前设备已被另一设备接管，只读'
    return
  }
  if (!learning.reveal(sessionId.value)) {
    takeoverMessage.value = '当前设备已被另一设备接管，翻面被拒绝'
    return
  }
  refresh()
}

function stableSubmissionId(result: V1FeedbackResult): string {
  return `${sessionId.value}:${current.value?.wordId ?? 'none'}:${result}`
}

function submit(result: V1FeedbackResult): void {
  if (server) { void remoteStep(result); return }
  touch()
  if (lostSubmission.value && result !== lostSubmission.value.result) {
    feedbackError.value = '响应丢失待确认：请先使用同一提交重试确认'
    return
  }
  if (!session.value || !isOwner.value) {
    takeoverMessage.value = '当前设备已被另一设备接管，只读'
    return
  }
  const submissionId = lostSubmission.value?.submissionId ?? stableSubmissionId(result)
  const submissionResult = lostSubmission.value?.result ?? result
  savingFeedback.value = true
  const outcome = learning.submitFeedback({
    sessionId: sessionId.value,
    submissionId,
    result: submissionResult,
    expectedWordId: lostSubmission.value ? undefined : current.value?.wordId,
    simulateFailure: !lostSubmission.value && simulateFailure.value,
    simulateLostResponse: !lostSubmission.value && simulateLostResponse.value,
  })
  savingFeedback.value = false
  if (outcome.status === 'success') {
    feedbackError.value = ''
    lostSubmission.value = null
    simulateFailure.value = false
    simulateLostResponse.value = false
    refresh()
    return
  }
  if (outcome.status === 'duplicate') {
    // 重试或重复提交：查询到既有结果后只推进 UI，不重复计分。
    feedbackError.value = ''
    lostSubmission.value = null
    simulateFailure.value = false
    simulateLostResponse.value = false
    refresh()
    return
  }
  if (outcome.status === 'lost-response') {
    // 服务端已写入但客户端未收到响应：保留旧卡，提供同一提交 ID 的真实重试入口。
    lostSubmission.value = { submissionId, result: submissionResult }
    feedbackError.value = outcome.message ?? '响应丢失，反馈可能已保存'
    return
  }
  if (outcome.status === 'takeover') {
    takeoverMessage.value = outcome.message ?? '当前设备已被接管'
    return
  }
  feedbackError.value =
    outcome.status === 'failed'
      ? outcome.message ?? '模拟保存失败，当前卡与选择已保留'
      : outcome.message ?? '反馈未提交，请重试'
}

function retryLost(): void {
  if (!lostSubmission.value) return
  submit(lostSubmission.value.result)
}

function skip(): void {
  if (server) { void remoteStep('skip'); return }
  touch()
  if (lostSubmission.value) {
    feedbackError.value = '响应丢失待确认：请先重试确认原反馈，不能跳过或推进下一卡'
    return
  }
  if (!session.value || !isOwner.value) {
    takeoverMessage.value = '当前设备已被另一设备接管，只读'
    return
  }
  if (!learning.skipCurrent(sessionId.value)) {
    takeoverMessage.value = '当前设备已被另一设备接管，跳过被拒绝'
    return
  }
  refresh()
}

function showPrevious(): void {
  if (lostSubmission.value) {
    feedbackError.value = '响应丢失待确认：请先重试确认原反馈'
    return
  }
  const results = [...Object.values(session.value?.results ?? {})].sort((a, b) => a.occurredAt.localeCompare(b.occurredAt))
  previousResult.value = results[results.length - 1] ?? null
  viewingPrevious.value = Boolean(previousResult.value)
}

function simulatePronunciation(): void {
  ElMessage.info('模拟美式发音 · 正常速度 1.0x；没有真实音频服务，不伪造播放成功')
}

function saveAutoPlay(): void {
  if (lostSubmission.value) {
    feedbackError.value = '响应丢失待确认：请先重试确认原反馈'
    autoPlay.value = session.value?.autoPlaySnapshot ?? autoPlay.value
    return
  }
  if (!session.value) return
  if (!learning.setSessionAutoPlay(sessionId.value, autoPlay.value)) {
    takeoverMessage.value = '当前设备已被另一设备接管，自动播放设置被拒绝'
  }
}

function leaveSession(): void {
  if (server) { if (!savingFeedback.value) void router.push('/v1/learning'); return }
  if (lostSubmission.value) {
    feedbackError.value = '响应丢失待确认：请先重试确认原反馈，不能暂停/离开'
    return
  }
  if (session.value?.status !== 'active') {
    void router.push('/v1/learning')
    return
  }
  if (!learning.pauseSession(sessionId.value)) {
    takeoverMessage.value = '当前设备已被另一设备接管，暂停被拒绝'
    return
  }
  void router.push('/v1/learning')
}

function handleKeydown(event: KeyboardEvent): void {
  const target = event.target as HTMLElement | null
  if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return
  if (lostSubmission.value) {
    if (event.key === 'Escape') feedbackError.value = '响应丢失待确认：请先重试确认原反馈'
    return
  }
  if (viewingPrevious.value) {
    if (event.key === 'Escape') viewingPrevious.value = false
    return
  }
  if (!current.value || !isOwner.value) return
  // 仅注册 window 监听，section 不再重复监听，避免一次按键触发两次。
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
    refreshDuration()
    if (!session.value || session.value.status !== 'active' || lostSubmission.value) return
    if (Date.now() - lastUiActivity >= 5 * 60 * 1000) {
      if (learning.pauseSession(sessionId.value)) {
        feedbackError.value = '空闲 5 分钟，已自动暂停；继续交互会恢复计时'
      }
      lastUiActivity = Date.now()
      refreshDuration()
    }
  }, 30 * 1000)
}

function handleVisibility(): void {
  if (server) return
  if (!session.value || session.value.status !== 'active' || lostSubmission.value) return
  if (document.visibilityState === 'hidden') {
    learning.pauseSession(sessionId.value)
    refreshDuration()
  } else if (isOwner.value) {
    // 恢复时从当前时刻继续，不补算后台时间。
    if (!server) learning.resumeSession(sessionId.value)
    lastUiActivity = Date.now()
    refreshDuration()
  }
}

function handlePageHide(): void {
  if (!server && session.value?.status === 'active') learning.pauseSession(sessionId.value)
}

onMounted(() => {
  learning.initialize()
  const active = session.value
  autoPlay.value = active?.autoPlaySnapshot ?? learning.preferences.autoPlay
  if (active && active.status === 'active') {
    if (!server) learning.resumeSession(sessionId.value)
    refresh()
  }
  refreshDuration()
  if (!server) startIdleWatch()
  window.addEventListener('keydown', handleKeydown)
  document.addEventListener('visibilitychange', handleVisibility)
  window.addEventListener('pagehide', handlePageHide)
  window.addEventListener('beforeunload', handlePageHide)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeydown)
  document.removeEventListener('visibilitychange', handleVisibility)
  window.removeEventListener('pagehide', handlePageHide)
  window.removeEventListener('beforeunload', handlePageHide)
  if (idleTimer) clearInterval(idleTimer)
  if (!server && session.value?.status === 'active') learning.pauseSession(sessionId.value)
})
</script>
