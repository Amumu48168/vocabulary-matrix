<template>
  <div class="learn">
    <!-- 顶部只有返回与进度 -->
    <header class="learn-top">
      <button type="button" class="icon-btn" aria-label="退出学习" @click="exit">
        <el-icon><ArrowLeft /></el-icon>
      </button>

      <div class="learn-progress">
        <span class="learn-progress-text">
          {{
            phase === 'learning'
              ? `${Math.min(index + 1, queue.length)} / ${queue.length}`
              : scopeLabel
          }}
        </span>
        <div class="learn-progress-line" role="progressbar" :aria-valuenow="index + 1" :aria-valuemax="queue.length || 1">
          <span :style="{ width: `${queue.length ? ((index + 1) / queue.length) * 100 : 0}%` }"></span>
        </div>
      </div>

      <button
        type="button"
        class="icon-btn learn-theme"
        :aria-label="isDark ? '切换到浅色模式' : '切换到深色模式'"
        @click="toggleTheme"
      >
        <el-icon>
          <Sunny v-if="isDark" />
          <Moon v-else />
        </el-icon>
      </button>
    </header>

    <main v-if="phase === 'learning' && currentWord" class="learn-stage">
      <!-- 词头：单词 / 双音标 / 练习记录 -->
      <section class="learn-word-head">
        <p class="learn-kicker">
          {{ scopeLabel }}
          <span v-if="sessionMix" class="learn-session-mix">· {{ sessionMix }}</span>
        </p>

        <template v-if="mode === 'en-to-zh'">
          <h1 class="learn-word">{{ currentWord.word }}</h1>
          <div class="learn-accents">
            <button
              type="button"
              class="accent us"
              title="播放美式发音"
              aria-label="播放美式发音"
              @click="speakAccent('us')"
            >
              <span class="accent-label">美</span>
              <span class="accent-ipa">{{ usPhonetic }}</span><el-icon class="accent-icon"><Headset /></el-icon>
            </button>
            <span class="accent-divider" aria-hidden="true"></span>
            <button
              type="button"
              class="accent uk"
              title="播放英式发音"
              aria-label="播放英式发音"
              @click="speakAccent('uk')"
            >
              <span class="accent-label">英</span>
              <span class="accent-ipa">{{ ukPhonetic }}</span><el-icon class="accent-icon"><Headset /></el-icon>
            </button>
          </div>
        </template>

        <template v-else>
          <h1 class="learn-word learn-word-zh">{{ currentWord.definition || '暂无释义' }}</h1>
          <p class="learn-recall-hint">回想对应的英文单词，翻转卡片查看答案</p>
        </template>

        <div class="learn-records" :aria-label="`练习记录，共 ${wordRecords.length} 条`">
          <template v-if="wordRecords.length">
            <span
              v-for="record in wordRecords"
              :key="record.id"
              class="record-dot"
              :class="record.result"
              :title="recordTitle(record)"
            ></span>
          </template>
          <span v-else class="record-empty">还没有练习记录</span>
        </div>
      </section>

      <!-- 卡片：正面只有翻转提示，背面展示内容 -->
      <div
        class="learn-card"
        :class="{ flipped }"
        role="button"
        tabindex="0"
        :aria-label="flipped ? '返回卡片正面' : '翻转卡片查看释义'"
        @click="flip"
        @keydown.enter.prevent="flip"
      >
        <section class="learn-face learn-front">
          <span class="front-mark">
            <el-icon><RefreshRight /></el-icon>
          </span>
          <p class="front-title">点击翻转卡片</p>
          <p class="front-sub">{{ mode === 'en-to-zh' ? '看看它的释义与例句' : '看看对应的英文单词' }}</p>
        </section>

        <section class="learn-face learn-back">
          <div class="learn-back-scroll">
            <!-- 中 → 英：答案在背面 -->
            <template v-if="mode === 'zh-to-en'">
              <div class="answer-word">
                <p class="learn-block-label">答案</p>
                <h2 class="answer-word-text">{{ currentWord.word }}</h2>
                <div class="learn-accents in-card">
                  <button type="button" class="accent us" title="播放美式发音" @click.stop="speakAccent('us')">
                    <span class="accent-label">美</span>
                    <span class="accent-ipa">{{ usPhonetic }}</span><el-icon class="accent-icon"><Headset /></el-icon>
                  </button>
                  <span class="accent-divider" aria-hidden="true"></span>
                  <button type="button" class="accent uk" title="播放英式发音" @click.stop="speakAccent('uk')">
                    <span class="accent-label">英</span>
                    <span class="accent-ipa">{{ ukPhonetic }}</span><el-icon class="accent-icon"><Headset /></el-icon>
                  </button>
                </div>
              </div>
              <div class="learn-separator"></div>
            </template>

            <template v-else>
              <p class="learn-block-label">释义</p>
            </template>

            <p class="learn-def">{{ currentWord.definition || '尚未填写释义' }}</p>
            <p v-if="currentWord.definitionEn" class="learn-def-en">{{ currentWord.definitionEn }}</p>

            <div v-if="currentWord.phrases.length" class="learn-phrases">
              <p class="learn-block-label">词组搭配</p>
              <div class="learn-phrase-list">
                <div v-for="phrase in currentWord.phrases.slice(0, 4)" :key="phrase.id" class="learn-phrase">
                  <span>{{ phrase.phrase }}</span>
                  <em>{{ phrase.meaning }}</em>
                </div>
              </div>
            </div>

            <div v-if="currentWord.examples.length" class="learn-examples">
              <p class="learn-block-label">例句</p>
              <div v-for="example in currentWord.examples.slice(0, 2)" :key="example.id" class="learn-example">
                <p class="example-sentence">{{ example.sentence }}</p>
                <p v-if="example.translation" class="example-translation">{{ example.translation }}</p>
              </div>
            </div>
          </div>

          <p class="learn-back-hint">点击卡片返回正面</p>
        </section>
      </div>

      <!-- 反馈：只有翻转后才出现 -->
      <div class="learn-answer-slot">
        <transition name="answer-fade" mode="out-in">
          <p v-if="!flipped" key="hint" class="learn-answer-hint">
            翻转卡片后选择「认识 / 不认识」
          </p>
          <div v-else key="buttons" class="learn-answer">
            <button type="button" class="learn-btn unknown" @click="answer('unknown')">不认识</button>
            <button type="button" class="learn-btn known" @click="answer('known')">认识</button>
          </div>
        </transition>
      </div>

      <!-- 低频操作 -->
      <div class="learn-footer">
        <div class="learn-footer-main">
          <button type="button" class="learn-sub-btn" :disabled="index === 0" @click="prev">上一张</button>
          <span class="learn-sep">·</span>
          <button type="button" class="learn-sub-btn" @click="skip">跳过</button>
        </div>

        <div class="learn-footer-tools">
          <button type="button" class="learn-mode" title="切换学习方向" @click="toggleMode">
            {{ mode === 'en-to-zh' ? '英 → 中' : '中 → 英' }}
          </button>
          <button
            type="button"
            class="learn-tool"
            :class="{ on: store.settings.autoPlayPronunciation }"
            title="自动播放美式发音"
            :aria-pressed="store.settings.autoPlayPronunciation"
            @click="toggleAutoplay"
          >
            <el-icon><Headset /></el-icon>
            <span>自动美音</span>
          </button>
          <span class="learn-kbd">空格翻转 · 1 / 2 作答</span>
          <span class="learn-demo">演示数据</span>
        </div>
      </div>
    </main>

    <!-- 本组结束 -->
    <main v-else-if="phase === 'summary'" class="learn-summary">
      <span class="summary-check"><el-icon><Check /></el-icon></span>
      <h1 class="summary-title">这一组完成了</h1>
      <p class="summary-sub">{{ scopeLabel }} · 每一点积累都算数</p>
      <div class="summary-stats">
        <div><strong>{{ knownCount }}</strong><span>认识</span></div>
        <div><strong>{{ unknownCount }}</strong><span>不认识</span></div>
        <div><strong>{{ skippedCount }}</strong><span>跳过</span></div>
      </div>
      <div class="summary-actions">
        <button type="button" class="btn-ink learn-again" @click="restart">再学一组</button>
        <button type="button" class="btn-quiet" @click="exit">返回首页</button>
      </div>
      <p class="summary-note">学习反馈会更新熟练度与下次复习时间，可在「成长」中查看。</p>
    </main>

    <!-- 没有可学习的词 -->
    <main v-else class="learn-stage learn-empty">
      <EmptyState
        :icon="Reading"
        title="没有可学习的词汇"
        description="当前范围里还没有词汇。先到词汇矩阵记一个词，或换一个单词本。"
      >
        <el-button type="primary" @click="exit">返回首页</el-button>
      </EmptyState>
    </main>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { ArrowLeft, Check, Headset, Moon, Reading, RefreshRight, Sunny } from '@element-plus/icons-vue'
import type { FeedbackResult, VocabWord } from '@/types'
import { useAppStore } from '@/stores/app'
import { shuffle, timeAgo } from '@/utils'
import { progressOf } from '@/utils/progress'
import { speakWord } from '@/utils/display'
import { useTheme } from '@/composables/useTheme'
import EmptyState from '@/components/common/EmptyState.vue'

const store = useAppStore()
const route = useRoute()
const router = useRouter()
const { isDark, toggleTheme } = useTheme()

const MAX_RECORDS = 15

const phase = ref<'learning' | 'summary' | 'empty'>('learning')
const queue = ref<VocabWord[]>([])
const index = ref(0)
const flipped = ref(false)
const answers = ref<Map<string, FeedbackResult>>(new Map())
const sessionMix = ref('')
const mode = ref<'en-to-zh' | 'zh-to-en'>(store.settings.defaultStudyMode)

const notebookId = computed(() => (typeof route.query.notebook === 'string' ? route.query.notebook : ''))
const focusWordId = computed(() => (typeof route.query.word === 'string' ? route.query.word : ''))
const scopeLabel = computed(() => {
  if (notebookId.value) return store.getNotebook(notebookId.value)?.name ?? '单词本'
  return '全部词汇'
})
const currentWord = computed<VocabWord | null>(() => queue.value[index.value] ?? null)
const knownCount = computed(() => [...answers.value.values()].filter((value) => value === 'known').length)
const unknownCount = computed(() => [...answers.value.values()].filter((value) => value === 'unknown').length)
const skippedCount = computed(() => Math.max(0, queue.value.length - answers.value.size))

const usPhonetic = computed(() => currentWord.value?.phonetic || '—')
const ukPhonetic = computed(
  () => currentWord.value?.phoneticUk || currentWord.value?.phonetic || '—',
)
const wordRecords = computed(() => {
  const word = currentWord.value
  if (!word) return []
  return store.learningRecordsOfWord(word.id).slice(0, MAX_RECORDS).reverse()
})

function buildQueue(): VocabWord[] {
  const pool = notebookId.value ? store.wordsOfNotebook(notebookId.value) : [...store.words]
  if (!pool.length) return []

  const now = Date.now()
  const due: VocabWord[] = []
  const fresh: VocabWord[] = []
  const later: VocabWord[] = []
  pool.forEach((word) => {
    const progress = progressOf(word)
    if (progress.lastReviewAt && progress.nextReviewAt) {
      const nextAt = new Date(progress.nextReviewAt).getTime()
      if (Number.isFinite(nextAt) && nextAt <= now) due.push(word)
      else later.push(word)
    } else if (!progress.lastReviewAt) {
      fresh.push(word)
    } else {
      later.push(word)
    }
  })
  due.sort((a, b) => {
    const ap = progressOf(a).nextReviewAt ?? ''
    const bp = progressOf(b).nextReviewAt ?? ''
    return ap < bp ? -1 : ap > bp ? 1 : 0
  })

  const ordered = [...due, ...shuffle(fresh), ...shuffle(later)]
  const size = Math.min(10, ordered.length)
  let list = ordered.slice(0, size)

  if (focusWordId.value) {
    const focus = store.getWord(focusWordId.value)
    if (focus && pool.some((word) => word.id === focus.id)) {
      list = [focus, ...list.filter((word) => word.id !== focus.id)].slice(0, size)
    }
  }

  const dueInList = list.filter((word) => due.some((item) => item.id === word.id)).length
  const freshInList = list.filter((word) => fresh.some((item) => item.id === word.id)).length
  const laterInList = list.length - dueInList - freshInList
  const parts: string[] = []
  if (dueInList) parts.push(`复习 ${dueInList}`)
  if (freshInList) parts.push(`新词 ${freshInList}`)
  if (laterInList) parts.push(`回顾 ${laterInList}`)
  sessionMix.value = parts.join(' · ')
  return list
}

function start() {
  queue.value = buildQueue()
  if (!queue.value.length) {
    phase.value = 'empty'
    return
  }
  index.value = 0
  flipped.value = false
  answers.value = new Map()
  phase.value = 'learning'
  maybeAutoPlay()
}

function maybeAutoPlay() {
  if (mode.value !== 'en-to-zh') return
  if (!store.settings.autoPlayPronunciation) return
  const word = currentWord.value
  if (word) setTimeout(() => speakWord(word.word, 'us'), 240)
}

function flip() {
  flipped.value = !flipped.value
}

function speakAccent(accent: 'us' | 'uk') {
  const word = currentWord.value
  if (!word) return
  if (!speakWord(word.word, accent)) ElMessage.info('当前浏览器不支持语音朗读')
}

function recordTitle(record: { result: FeedbackResult; studiedAt: string }): string {
  return `${record.result === 'known' ? '认识' : '不认识'} · ${timeAgo(record.studiedAt)}`
}

function toggleAutoplay() {
  store.updateSettings({ autoPlayPronunciation: !store.settings.autoPlayPronunciation })
  if (store.settings.autoPlayPronunciation) maybeAutoPlay()
}

function toggleMode() {
  mode.value = mode.value === 'en-to-zh' ? 'zh-to-en' : 'en-to-zh'
  store.updateSettings({ defaultStudyMode: mode.value })
  if (mode.value === 'zh-to-en') window.speechSynthesis?.cancel()
  else maybeAutoPlay()
}

function answer(result: FeedbackResult) {
  const word = currentWord.value
  if (!word) return
  if (!flipped.value) {
    ElMessage.info('先翻转卡片查看释义')
    return
  }
  if (answers.value.has(word.id)) {
    answers.value.delete(word.id)
  }
  store.recordFeedback(word.id, result, {
    notebookId: notebookId.value || undefined,
  })
  answers.value.set(word.id, result)
  advance()
}

function advance() {
  if (index.value >= queue.value.length - 1) {
    phase.value = 'summary'
    return
  }
  index.value += 1
  flipped.value = false
  maybeAutoPlay()
}

function prev() {
  if (index.value === 0) return
  index.value -= 1
  flipped.value = false
}

function skip() {
  if (index.value >= queue.value.length - 1) {
    phase.value = 'summary'
    return
  }
  index.value += 1
  flipped.value = false
  maybeAutoPlay()
}

function restart() {
  start()
}

function exit() {
  router.push('/home')
}

function onKeydown(event: KeyboardEvent) {
  if (phase.value !== 'learning') return
  const tag = (document.activeElement as HTMLElement | null)?.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
  if (event.code === 'Space') {
    event.preventDefault()
    flip()
  } else if (event.key === '1') {
    event.preventDefault()
    answer('unknown')
  } else if (event.key === '2') {
    event.preventDefault()
    answer('known')
  } else if (event.key === 'ArrowLeft') {
    event.preventDefault()
    prev()
  } else if (event.key === 'ArrowRight') {
    event.preventDefault()
    skip()
  }
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
  start()
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
})
</script>

<style scoped>
/* =========================================================
   沉浸式学习页 · 词在上，卡在下，翻转后作答
   ========================================================= */
.learn {
  min-height: 100vh;
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
  background:
    radial-gradient(900px 430px at 50% -160px, rgba(217, 163, 91, 0.16), transparent 65%),
    var(--vm-bg);
  overflow-x: hidden;
}

.learn-top {
  width: 100%;
  max-width: 1180px;
  margin: 0 auto;
  padding: 20px 32px 0;
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  gap: 16px;
}
.learn-top > .icon-btn {
  justify-self: start;
}
.learn-theme {
  justify-self: end;
  border: 1px solid var(--vm-line);
  background: var(--vm-surface);
  color: var(--vm-ink-3);
}
.learn-theme:hover {
  color: var(--vm-primary);
  background: var(--vm-primary-soft);
}
.learn-top-spacer {
  width: 36px;
  justify-self: end;
}
.learn-progress {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}
.learn-progress-text {
  font-size: 13px;
  color: var(--vm-ink-3);
  letter-spacing: 0.02em;
  font-variant-numeric: tabular-nums;
}
.learn-progress-line {
  width: 250px;
  max-width: 52vw;
  height: 3px;
  border-radius: 999px;
  background: var(--vm-surface-3);
  overflow: hidden;
}
.learn-progress-line > span {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, var(--vm-primary), var(--vm-primary));
  transition: width 0.3s ease;
}

/* ---------- 词头 ---------- */
.learn-stage {
  flex: 1;
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 20px 24px 16px;
}
.learn-word-head {
  display: flex;
  flex-direction: column;
  align-items: center;
  width: min(760px, 100%);
  margin-bottom: 20px;
}
.learn-kicker {
  font-size: 12px;
  font-weight: 500;
  letter-spacing: 0.04em;
  color: var(--vm-ink-3);
}
.learn-session-mix {
  color: var(--vm-ink-4);
  font-weight: 400;
  letter-spacing: 0.01em;
}
.learn-word {
  margin-top: 8px;
  max-width: 100%;
  font-family: var(--vm-display);
  font-size: clamp(48px, 6vw, 70px);
  font-weight: 500;
  letter-spacing: -0.025em;
  line-height: 1.05;
  color: var(--vm-ink);
  text-align: center;
  overflow-wrap: break-word;
}
.learn-word-zh {
  font-family: var(--vm-font);
  font-size: clamp(28px, 3.4vw, 38px);
  font-weight: 600;
  letter-spacing: -0.02em;
  line-height: 1.35;
}
.learn-recall-hint {
  margin-top: 8px;
  font-size: 12.5px;
  color: var(--vm-ink-3);
}
.learn-accents {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  margin-top: 10px;
}
.learn-accents.in-card {
  margin-top: 8px;
}
.accent {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-height: 34px;
  padding: 0 10px;
  border: none;
  border-radius: 9px;
  background: transparent;
  color: var(--vm-ink-2);
  font-size: 12.5px;
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease;
}
.accent:hover {
  background: var(--vm-surface-2);
}
.accent-label {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border-radius: 6px;
  font-size: 10.5px;
  font-weight: 600;
}
.accent.us .accent-label {
  background: var(--vm-primary-soft);
  color: var(--vm-primary);
}
.accent.uk .accent-label {
  background: var(--vm-success-soft);
  color: var(--vm-success);
}
.accent-ipa {
  font-family: var(--vm-mono);
  font-size: 12.5px;
  color: var(--vm-ink-2);
  letter-spacing: 0.01em;
}
.accent-divider {
  width: 1px;
  height: 14px;
  background: var(--vm-line-strong);
}
.learn-records {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 20px;
  margin-top: 12px;
  flex-wrap: wrap;
  max-width: 100%;
}
.record-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
}
.record-dot.known {
  background: var(--vm-success);
}
.record-dot.unknown {
  background: var(--vm-danger);
}
.record-empty {
  font-size: 11.5px;
  color: var(--vm-ink-4);
}

/* ---------- 卡片 ---------- */
.learn-card {
  position: relative;
  width: min(720px, 100%);
  height: clamp(340px, 43vh, 420px);
  transform-style: preserve-3d;
  transition: transform 0.5s cubic-bezier(0.2, 0.8, 0.2, 1);
  cursor: pointer;
  outline: none;
}
.learn-card:focus-visible {
  outline: 2px solid var(--vm-primary);
  outline-offset: 6px;
  border-radius: 18px;
}
.learn-card.flipped {
  transform: rotateY(180deg);
}
.learn-face {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 30px 42px;
  background:
    radial-gradient(500px 240px at 100% -30%, rgba(217, 163, 91, 0.1), transparent 70%),
    var(--vm-surface);
  border: 1px solid var(--vm-line);
  border-radius: 18px;
  box-shadow: var(--vm-shadow-soft);
  overflow: hidden;
  backface-visibility: hidden;
  -webkit-backface-visibility: hidden;
}
.learn-back {
  transform: rotateY(180deg);
  align-items: stretch;
  justify-content: flex-start;
  padding: 22px 30px 16px;
  overflow: hidden;
}
.learn-back-scroll {
  flex: 1;
  overflow-y: auto;
  padding-right: 4px;
}
.learn-front .front-mark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 46px;
  height: 46px;
  border-radius: 14px;
  background: var(--vm-accent-soft);
  color: var(--vm-warning);
  font-size: 21px;
  margin-bottom: 14px;
}
.front-title {
  font-size: 18px;
  font-weight: 600;
  color: var(--vm-ink);
}
.front-sub {
  margin-top: 6px;
  font-size: 13px;
  color: var(--vm-ink-3);
}
.learn-back-hint {
  padding-top: 10px;
  text-align: center;
  font-size: 11.5px;
  color: var(--vm-ink-4);
  flex-shrink: 0;
}
.answer-word {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
}
.answer-word-text {
  margin-top: 4px;
  font-family: var(--vm-display);
  font-size: 34px;
  font-weight: 500;
  letter-spacing: -0.02em;
  color: var(--vm-ink);
}
.learn-separator {
  height: 1px;
  background: var(--vm-line);
  margin: 16px 0;
}
.learn-block-label {
  margin-bottom: 6px;
  font-size: 11.5px;
  font-weight: 500;
  letter-spacing: 0.06em;
  color: var(--vm-ink-3);
}
.learn-def {
  margin-top: 4px;
  font-size: clamp(22px, 2.5vw, 29px);
  font-weight: 600;
  letter-spacing: -0.02em;
  line-height: 1.42;
  color: var(--vm-ink);
}
.learn-def-en {
  margin-top: 7px;
  font-size: 13px;
  line-height: 1.6;
  color: var(--vm-ink-3);
}
.learn-phrases {
  margin-top: 16px;
  padding-top: 14px;
  border-top: 1px solid var(--vm-line);
}
.learn-phrase-list {
  display: flex;
  flex-direction: column;
  gap: 7px;
}
.learn-phrase {
  display: flex;
  align-items: baseline;
  gap: 12px;
  font-size: 13.5px;
  line-height: 1.5;
}
.learn-phrase span {
  font-weight: 550;
  color: var(--vm-ink);
}
.learn-phrase em {
  font-style: normal;
  font-size: 12.5px;
  color: var(--vm-ink-3);
}
.learn-examples {
  margin-top: 14px;
  padding-top: 13px;
  border-top: 1px solid var(--vm-line);
}
.learn-example + .learn-example {
  margin-top: 10px;
}
.example-sentence {
  font-size: 12.5px;
  line-height: 1.6;
  color: var(--vm-ink-2);
}
.example-translation {
  margin-top: 2px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--vm-ink-3);
}

/* ---------- 反馈区 ---------- */
.learn-answer-slot {
  width: min(720px, 100%);
  min-height: 76px;
  display: flex;
  align-items: center;
  justify-content: center;
  padding-top: 18px;
}
.learn-answer-hint {
  font-size: 12px;
  color: var(--vm-ink-4);
}
.learn-answer {
  display: flex;
  align-items: center;
  gap: 16px;
  width: 100%;
}
.learn-btn {
  flex: 1;
  height: 60px;
  border: none;
  border-radius: 16px;
  font-size: 16px;
  font-weight: 550;
  letter-spacing: 0.02em;
  cursor: pointer;
  transition: background 0.16s ease, color 0.16s ease, transform 0.16s ease;
}
.learn-btn.unknown {
  background: var(--vm-surface-2);
  color: var(--vm-ink-2);
}
.learn-btn.unknown:hover {
  background: var(--vm-surface-3);
  color: var(--vm-ink);
}
.learn-btn.known {
  background: var(--vm-primary);
  color: #fff9f4;
  box-shadow: 0 14px 26px -18px rgba(37, 99, 235, 0.28);
}
.learn-btn.known:hover {
  background: var(--vm-primary-hover);
  transform: translateY(-1px);
}
.answer-fade-enter-active,
.answer-fade-leave-active {
  transition: opacity 0.18s ease, transform 0.18s ease;
}
.answer-fade-enter-from,
.answer-fade-leave-to {
  opacity: 0;
  transform: translateY(4px);
}

/* ---------- 低频操作 ---------- */
.learn-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  width: min(720px, 100%);
  padding-bottom: 26px;
}
.learn-footer-main,
.learn-footer-tools {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.learn-sub-btn {
  height: 34px;
  padding: 0 10px;
  border: none;
  border-radius: 9px;
  background: transparent;
  color: var(--vm-ink-3);
  font-size: 13px;
  cursor: pointer;
}
.learn-sub-btn:hover:not(:disabled) {
  color: var(--vm-ink);
  background: var(--vm-surface-2);
}
.learn-sub-btn:disabled {
  opacity: 0.45;
  cursor: default;
}
.learn-sep {
  color: var(--vm-ink-4);
  font-size: 11px;
}
.learn-mode {
  height: 34px;
  padding: 0 9px;
  border: none;
  border-radius: 9px;
  background: transparent;
  color: var(--vm-ink-3);
  font-size: 12.5px;
  cursor: pointer;
  white-space: nowrap;
}
.learn-mode:hover {
  color: var(--vm-ink);
  background: var(--vm-surface-2);
}
.learn-tool {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 34px;
  padding: 0 9px;
  border: none;
  border-radius: 9px;
  background: transparent;
  color: var(--vm-ink-3);
  font-size: 12.5px;
  cursor: pointer;
  white-space: nowrap;
}
.learn-tool .el-icon {
  font-size: 14px;
}
.learn-tool:hover {
  color: var(--vm-ink);
  background: var(--vm-surface-2);
}
.learn-tool.on {
  color: var(--vm-primary);
  background: var(--vm-primary-soft);
}
.learn-kbd {
  font-size: 11.5px;
  color: var(--vm-ink-4);
  white-space: nowrap;
}
.learn-demo {
  font-size: 11px;
  color: var(--vm-ink-4);
  white-space: nowrap;
}
.learn-demo::before {
  content: '·';
  margin-right: 8px;
}

/* ---------- 总结 / 空状态 ---------- */
.learn-summary {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 24px;
  text-align: center;
}
.summary-check {
  width: 60px;
  height: 60px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: var(--vm-accent-soft);
  color: var(--vm-warning);
  font-size: 25px;
  margin-bottom: 20px;
}
.summary-title {
  font-size: 32px;
  font-weight: 600;
  letter-spacing: -0.03em;
}
.summary-sub {
  margin-top: 9px;
  font-size: 14px;
  color: var(--vm-ink-2);
}
.summary-stats {
  display: flex;
  gap: 52px;
  margin-top: 36px;
}
.summary-stats > div {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.summary-stats strong {
  font-family: var(--vm-display);
  font-size: 34px;
  font-weight: 500;
  letter-spacing: -0.02em;
}
.summary-stats span {
  font-size: 12.5px;
  color: var(--vm-ink-3);
}
.summary-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 38px;
}
.summary-actions .btn-ink {
  height: 48px;
  padding: 0 24px;
  font-size: 14.5px;
}
.summary-note {
  margin-top: 22px;
  font-size: 12px;
  color: var(--vm-ink-3);
}
.learn-empty {
  width: 100%;
}
.learn-empty .empty-box {
  width: min(560px, 100%);
  margin: 0 auto;
  background: var(--vm-surface);
  border: 1px solid var(--vm-line);
  border-radius: 16px;
  box-shadow: var(--vm-shadow-soft);
}

/* ---------- 移动端 ---------- */
@media (max-width: 900px) {
  .learn-word {
    font-size: clamp(42px, 8vw, 60px);
  }
  .learn-card {
    height: clamp(310px, 43vh, 370px);
  }
}
@media (max-width: 720px) {
  .learn-top {
    padding: 14px 16px 0;
  }
  .learn-progress-line {
    width: 150px;
  }
  .learn-progress-text {
    font-size: 12.5px;
  }
  .learn-stage {
    padding: 12px 16px 10px;
    justify-content: flex-start;
  }
  .learn-word-head {
    margin-top: 6px;
    margin-bottom: 14px;
  }
  .learn-kicker {
    font-size: 11.5px;
  }
  .learn-word {
    margin-top: 4px;
    font-size: clamp(38px, 10vw, 48px);
  }
  .learn-word-zh {
    font-size: clamp(24px, 6.2vw, 30px);
  }
  .learn-accents {
    margin-top: 6px;
    gap: 2px;
    flex-wrap: wrap;
  }
  .accent {
    min-height: 32px;
    padding: 0 7px;
    gap: 5px;
  }
  .accent-label {
    width: 18px;
    height: 18px;
    font-size: 10px;
  }
  .accent-ipa {
    font-size: 11px;
  }
  .accent-divider {
    height: 12px;
  }
  .learn-records {
    margin-top: 8px;
    gap: 5px;
  }
  .record-dot {
    width: 7px;
    height: 7px;
  }
  .learn-card {
    height: clamp(300px, 43vh, 350px);
  }
  .learn-face {
    padding: 24px 20px;
    border-radius: 16px;
  }
  .learn-back {
    padding: 22px 20px 18px;
  }
  .front-title {
    font-size: 16px;
  }
  .learn-def {
    font-size: clamp(21px, 5.4vw, 25px);
  }
  .learn-phrases,
  .learn-examples {
    margin-top: 15px;
    padding-top: 13px;
  }
  .learn-answer-slot {
    min-height: 70px;
    padding-top: 14px;
  }
  .learn-btn {
    height: 54px;
    border-radius: 14px;
    font-size: 15px;
  }
  .learn-footer {
    width: 100%;
    flex-direction: column;
    align-items: stretch;
    gap: 6px;
    margin-top: 4px;
    padding-bottom: 18px;
  }
  .learn-footer-main,
  .learn-footer-tools {
    justify-content: center;
  }
  .learn-kbd,
  .learn-demo {
    display: none;
  }
}
@media (max-width: 380px) {
  .learn-word {
    font-size: 34px;
  }
  .accent-ipa {
    font-size: 10.5px;
  }
}

.accent-icon {
  font-size: 12px;
  color: var(--vm-ink-4);
  transition: color 0.15s ease;
}
.accent:hover .accent-icon {
  color: var(--vm-primary);
}


/* ===== V0.4 neutral light / dark ===== */
.learn-front .front-mark { background: var(--vm-primary-soft); color: var(--vm-primary); }
.learn { background: var(--vm-bg); }
.learn-word {
  font-size: clamp(42px, 5.2vw, 64px);
  font-weight: 650;
  letter-spacing: -0.045em;
}
.learn-word-zh {
  font-size: clamp(25px, 3.1vw, 35px);
  font-weight: 650;
  letter-spacing: -0.03em;
}
.learn-progress-line > span { background: var(--vm-primary); }
.learn-face {
  background: var(--vm-surface);
  border-radius: var(--vm-radius-lg);
  box-shadow: var(--vm-shadow-soft);
}
.front-mark { background: var(--vm-primary-soft); color: var(--vm-primary); }
.learn-btn.known {
  background: var(--vm-primary);
  color: var(--vm-on-primary);
  box-shadow: none;
}
.learn-btn.known:hover {
  background: var(--vm-primary-hover);
  color: var(--vm-on-primary);
}
.learn-btn.unknown { background: var(--vm-surface-2); color: var(--vm-ink-2); }
.learn-btn.unknown:hover { background: var(--vm-surface-3); color: var(--vm-ink); }
.summary-check { background: var(--vm-primary-soft); color: var(--vm-primary); }
.accent.us .accent-label { background: var(--vm-primary-soft); color: var(--vm-primary-ink); }
.accent.uk .accent-label { background: var(--vm-success-soft); color: var(--vm-success); }
.learn-answer-hint { color: var(--vm-ink-4); }
@media (max-width: 720px) {
  .learn-word { font-size: 36px; }
  .learn-word-zh { font-size: 24px; }
}
@media (max-width: 380px) {
  .learn-word { font-size: 31px; }
}



/* ===== V0.5 Apple ===== */
.learn { background: var(--vm-bg); }
.learn-word {
  font-size: clamp(46px, 5.4vw, 68px);
  font-weight: 700;
  letter-spacing: -0.052em;
}
.learn-word-zh { font-size: clamp(26px, 3.2vw, 36px); font-weight: 700; }
.learn-progress-line { height: 3px; }
.learn-progress-line > span { background: var(--vm-primary); }
.learn-face {
  border-radius: 28px;
  background: var(--vm-surface);
  box-shadow: var(--vm-shadow-soft);
}
.learn-front .front-mark {
  width: 48px;
  height: 48px;
  border-radius: 18px;
  background: var(--vm-primary-soft);
  color: var(--vm-primary);
}
.front-title { font-size: 19px; font-weight: 600; letter-spacing: -0.02em; }
.learn-btn {
  height: 56px;
  border-radius: 980px;
  font-size: 16px;
  font-weight: 600;
}
.learn-btn.known { background: var(--vm-primary); color: var(--vm-on-primary); box-shadow: none; }
.learn-btn.known:hover { background: var(--vm-primary-hover); }
.learn-btn.unknown { background: var(--vm-fill-button); color: var(--vm-ink-2); }
.learn-btn.unknown:hover { background: var(--vm-surface-3); }
.learn-mode,
.learn-tool,
.learn-sub-btn { border-radius: 980px; }
.learn-tool.on { background: var(--vm-primary-soft); color: var(--vm-primary); }
.summary-check { background: var(--vm-primary-soft); color: var(--vm-primary); }
.summary-title { font-weight: 700; letter-spacing: -0.045em; }
.answer-word-text { font-weight: 700; letter-spacing: -0.04em; }
.learn-separator { background: var(--vm-line); }
.learn-back-hint { color: var(--vm-ink-4); }
@media (max-width: 720px) {
  .learn-word { font-size: 38px; }
  .learn-word-zh { font-size: 24px; }
  .learn-face { border-radius: 24px; }
}

</style>
