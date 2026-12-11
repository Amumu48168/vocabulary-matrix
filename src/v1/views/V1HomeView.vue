<template>
  <section class="v1-page v1-home-page v1-chrome-page">
    <header class="v1-page-head v1-home-head">
      <div>
        <h1>首页</h1>
        <p>今日目标、共享统计与最近学习记录；所有数字都来自当前词库、学习与文档状态。</p>
      </div>
      <details v-if="isDev" class="v1-home-debug">
        <summary>调试</summary>
        <div>
          <button type="button" @click="simulateStatsFailure">模拟统计局部失败</button>
          <button type="button" @click="simulateRecentFailure">模拟最近记录失败</button>
        </div>
      </details>
    </header>

    <div class="v1-home-greeting">
      <h1>{{ greetingText }}</h1>
      <p>{{ todayLabel }}</p>
    </div>

    <section class="v1-home-today" aria-label="今日目标与继续学习">
      <div class="v1-home-today-copy">
        <span class="v1-home-kicker">今日学习</span>
        <h2 v-if="goalEnabled" class="v1-a514-goal-number"><span>{{ goal.actual }}</span><small> / {{ goal.goal }} 个词汇</small></h2>
        <h2 v-else>每日目标已停用</h2>
        <p v-if="goalEnabled">有效反馈同日按词汇去重；完成目标不限制继续学习。</p>
        <p v-else>目标已停用，学习记录仍在继续；可前往学习中心重新启用。</p>
        <div v-if="goalEnabled" class="v1-home-goal-track" role="progressbar" :aria-valuenow="goal.actual" :aria-valuemin="0" :aria-valuemax="goal.goal">
          <span :style="{ width: `${goalPercent}%` }"></span>
        </div>
        <p v-if="goalEnabled && goal.actual > goal.goal" class="v1-home-goal-over">已超额 {{ goal.actual - goal.goal }} 个</p>
      </div>
      <div class="v1-home-today-action">
        <template v-if="activeSession">
          <span>未完成 · {{ modeLabel(activeSession.mode) }} · {{ activeSession.notebookNameSnapshot || '全部个人词库' }}</span>
          <strong>{{ sessionProcessed }} / {{ activeSession.queue.length }} 卡</strong>
          <button type="button" class="v1-button v1-button--primary" @click="continueSession">继续学习</button>
          <button type="button" class="v1-text-button" @click="endSessionAndConfigure">提前结束并新建</button>
        </template>
        <template v-else>
          <span>没有未完成会话</span>
          <strong>{{ goalEnabled && goal.actual >= goal.goal ? '今日目标已完成' : '随时开始下一轮' }}</strong>
          <button type="button" class="v1-button v1-button--primary" @click="startLearning">开始学习</button>
          <RouterLink class="v1-text-button" to="/v1/learning/stats">查看学习统计</RouterLink>
        </template>
      </div>
    </section>

    <section class="v1-home-quick" aria-label="快捷入口">
      <button type="button" class="v1-home-quick-item" @click="addWordOpen = true">
        <el-icon><Plus /></el-icon>
        <span><strong>添加词汇</strong><small>复用个人词库添加弹窗</small></span>
      </button>
      <button type="button" class="v1-home-quick-item" @click="startLearning">
        <el-icon><Reading /></el-icon>
        <span><strong>开始学习</strong><small>{{ activeSession ? '存在未完成会话' : '共享学习配置与队列' }}</small></span>
      </button>
      <button type="button" class="v1-home-quick-item" @click="importOpen = true">
        <el-icon><UploadFilled /></el-icon>
        <span><strong>导入文档</strong><small>PDF/TXT/粘贴 · 默认未分类</small></span>
      </button>
      <button type="button" class="v1-home-quick-item" @click="goPendingCandidates">
        <el-icon><DocumentChecked /></el-icon>
        <span><strong>候选审核</strong><small>{{ pendingCandidateTotal }} 个待审核</small></span>
      </button>
    </section>

    <section class="v1-home-section" data-a514-metrics aria-label="共享统计">
      <div class="v1-home-section-head">
        <h2>当前概况</h2>
        <span>实时共享数据</span>
      </div>
      <div v-if="statsLoading" class="v1-home-module-state">正在读取本地共享状态…</div>
      <div v-else-if="statsError" class="v1-home-module-state is-error">
        统计暂时不可用：{{ statsError }}
        <button type="button" class="v1-text-button" @click="retryStats">重试</button>
      </div>
      <div v-else class="v1-home-stats">
        <button type="button" class="v1-home-stat" @click="goVocabulary()">
          <span>个人词库</span>
          <strong>{{ metrics.effectiveWords }}</strong>
          <small>有效去重词汇</small>
        </button>
        <button type="button" class="v1-home-stat" @click="goMasteredWords">
          <span>已掌握</span>
          <strong>{{ metrics.masteredWords }}</strong>
          <small>独立掌握状态，不是高熟悉等级</small>
        </button>
        <button type="button" class="v1-home-stat" @click="goNotebooks">
          <span>有效单词本</span>
          <strong>{{ metrics.activeNotebooks }}</strong>
          <small>未删除的单词本</small>
        </button>
        <button type="button" class="v1-home-stat" @click="goPendingCandidates">
          <span>文档待审核</span>
          <strong>{{ pendingCandidateTotal }}</strong>
          <small>跨文档候选合计，不跨文档去重</small>
          <span class="v1-home-stat-sublink" role="link" tabindex="0" @click.stop="goLinkPendingCandidates" @keydown.enter.stop="goLinkPendingCandidates">
            关联待处理 {{ linkPendingCandidateTotal }} 个 →
          </span>
        </button>
      </div>
    </section>

    <section class="v1-home-section" aria-label="熟练度分布">
      <div class="v1-home-section-head">
        <h2>熟练度分布</h2>
        <span>{{ metrics.effectiveWords }} 个有效词汇 · 已掌握状态独立</span>
      </div>
      <div class="v1-home-proficiency">
        <div class="v1-home-proficiency-bar" :class="{ empty: !metrics.effectiveWords }">
          <template v-if="metrics.effectiveWords">
            <button
              v-for="bucket in buckets.filter((item) => item.count > 0)"
              :key="bucket.level"
              type="button"
              class="v1-home-segment"
              :class="`level-${bucket.level}`"
              :style="{ width: `${bucket.percent}%` }"
              :title="`${proficiencyMeta(bucket.level).label} ${bucket.count} 个 · ${bucket.percent}%`"
              :aria-label="`${proficiencyMeta(bucket.level).label}，${bucket.count} 个，占比 ${bucket.percent}%`"
              @click="goProficiency(bucket.level)"
            ></button>
          </template>
          <span v-else class="v1-home-proficiency-empty">暂无有效词汇，不展示假比例</span>
        </div>
        <div class="v1-home-proficiency-legend">
          <button
            v-for="bucket in buckets"
            :key="bucket.level"
            type="button"
            :aria-label="`${proficiencyMeta(bucket.level).label}，${bucket.count} 个，占比 ${bucket.percent}%；查看词库筛选`"
            @click="goProficiency(bucket.level)"
          >
            <i :class="`level-${bucket.level}`"></i>
            <span>{{ proficiencyMeta(bucket.level).label }} {{ bucket.count }} · {{ bucket.percent }}%</span>
          </button>
        </div>
        <p v-if="!metrics.effectiveWords" class="v1-home-inline-empty">词库暂无有效词汇；分布会随共享数据实时更新。</p>
      </div>
    </section>

    <section class="v1-home-recent" aria-label="最近记录">
      <div class="v1-home-recent-column">
        <div class="v1-home-section-head">
          <h2>最近单词本</h2>
          <RouterLink class="v1-text-button" to="/v1/notebooks">查看全部 →</RouterLink>
        </div>
        <div v-if="recentLoading" class="v1-home-module-state">正在读取最近访问…</div>
        <div v-else-if="recentError" class="v1-home-module-state is-error">
          最近记录暂时不可用：{{ recentError }}
          <button type="button" class="v1-text-button" @click="retryRecent">重试</button>
        </div>
        <div v-else-if="recentNotebooksList.length" class="v1-home-list">
          <button v-for="notebook in recentNotebooksList" :key="notebook.id" type="button" class="v1-home-list-item" @click="openNotebook(notebook.id)">
            <span class="v1-home-item-icon" :style="{ background: notebook.color }">
              <el-icon><component :is="iconOf(notebook.icon)" /></el-icon>
            </span>
            <span class="v1-home-item-copy">
              <strong>{{ notebook.name }}</strong>
              <small>{{ library.notebookWordCount(notebook.id) }} 个有效词汇 · 访问于 {{ formatTime(notebook.lastVisitedAt) }}</small>
            </span>
          </button>
        </div>
        <div v-else class="v1-home-inline-empty">
          尚无最近访问的单词本。
          <RouterLink to="/v1/notebooks">去单词本列表</RouterLink>
        </div>
      </div>

      <div class="v1-home-recent-column">
        <div class="v1-home-section-head">
          <h2>最近文档</h2>
          <RouterLink class="v1-text-button" to="/v1/documents">查看全部 →</RouterLink>
        </div>
        <div v-if="recentLoading" class="v1-home-module-state">正在读取最近阅读…</div>
        <div v-else-if="recentError" class="v1-home-module-state is-error">
          最近记录暂时不可用：{{ recentError }}
          <button type="button" class="v1-text-button" @click="retryRecent">重试</button>
        </div>
        <div v-else-if="recentDocumentsList.length" class="v1-home-list">
          <button v-for="doc in recentDocumentsList" :key="doc.id" type="button" class="v1-home-list-item" @click="openRecentDocument(doc)">
            <span class="v1-home-item-icon doc"><el-icon><Document /></el-icon></span>
            <span class="v1-home-item-copy">
              <strong>{{ doc.displayName }}</strong>
              <small>{{ kindLabel(doc) }} · {{ positionLabel(doc) }} · {{ formatTime(doc.lastReadAt) }}</small>
            </span>
          </button>
        </div>
        <div v-else class="v1-home-inline-empty">
          尚无最近阅读文档。
          <RouterLink to="/v1/documents">去文档库</RouterLink>
        </div>
      </div>
    </section>

    <V1AddWordDialog v-model="addWordOpen" @saved="handleWordSaved" />
    <V1DocumentImportDialog v-model="importOpen" :target-folder-id="null" @imported="handleImported" />
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useV1AccountStore } from '@/v1/account/store'
import { useV1ChromeStore } from '@/v1/stores/chrome'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  Collection,
  Document,
  DocumentChecked,
  FolderOpened,
  Notebook,
  Plus,
  Reading,
  UploadFilled,
} from '@element-plus/icons-vue'
import { useV1LibraryStore } from '@/v1/stores/library'
import { useV1LearningStore } from '@/v1/stores/learning'
import { useV1DocumentStore } from '@/v1/stores/documents'
import { proficiencyMeta } from '@/v1/proficiency'
import {
  homeVocabularyMetrics,
  proficiencyBuckets,
  recentDocuments,
  recentNotebooks,
} from '@/v1/home/selectors'
import type { V1Document } from '@/v1/documents/types'
import type { V1Notebook } from '@/v1/types'
import V1AddWordDialog from '@/v1/components/vocabulary/V1AddWordDialog.vue'
import V1DocumentImportDialog from '@/v1/components/documents/V1DocumentImportDialog.vue'

const isDev = import.meta.env.DEV

const library = useV1LibraryStore()
const learning = useV1LearningStore()
const documents = useV1DocumentStore()
const router = useRouter()
const account = useV1AccountStore()
const chrome = useV1ChromeStore()

const addWordOpen = ref(false)
const importOpen = ref(false)
const statsLoading = ref(true)
const statsError = ref('')
const recentLoading = ref(true)
const recentError = ref('')
let forceStatsFailure = false
let forceRecentFailure = false

const activeSession = computed(() => learning.activeSession)
const goal = computed(() => learning.goalProgress)
const goalEnabled = computed(() => goal.value.enabled)
const goalPercent = computed(() =>
  goal.value.goal > 0 ? Math.min(100, Math.round((goal.value.actual / goal.value.goal) * 100)) : 0,
)
const sessionProcessed = computed(() =>
  activeSession.value ? Object.keys(activeSession.value.results).length : 0,
)
const metrics = computed(() => homeVocabularyMetrics(library.words, library.notebooks))
const buckets = computed(() => proficiencyBuckets(library.words))
const pendingDocuments = computed(() => documents.pendingReviewAcrossDocuments())
const linkPendingDocuments = computed(() => documents.linkPendingAcrossDocuments())
const pendingCandidateTotal = computed(() =>
  pendingDocuments.value.reduce((sum, document) => sum + document.pending, 0),
)
const linkPendingCandidateTotal = computed(() =>
  linkPendingDocuments.value.reduce((sum, document) => sum + document.pending, 0),
)
const recentNotebooksList = computed(() => recentNotebooks(library.notebooks))
const recentDocumentsList = computed(() => recentDocuments(documents.documents))

const greetingText = computed(() => `${account.currentAccount?.nickname ?? 'Reader'}，今天也来积累一点。`)
const todayLabel = computed(() => {
  const now = new Date()
  return `${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, '0')}/${String(now.getDate()).padStart(2, '0')}`
})

onMounted(() => {
  chrome.configure({ title: '首页' })
  learning.initialize()
  learning.reconcileDecay()
  void loadStats()
  void loadRecent()
})

async function loadStats(): Promise<void> {
  statsLoading.value = true
  statsError.value = ''
  await new Promise((resolve) => window.setTimeout(resolve, 140))
  if (forceStatsFailure) {
    statsError.value = '模拟共享统计读取失败'
    statsLoading.value = false
    return
  }
  statsLoading.value = false
}

async function loadRecent(): Promise<void> {
  recentLoading.value = true
  recentError.value = ''
  await new Promise((resolve) => window.setTimeout(resolve, 140))
  if (forceRecentFailure) {
    recentError.value = '模拟最近记录读取失败'
    recentLoading.value = false
    return
  }
  recentLoading.value = false
}

function simulateStatsFailure(): void {
  forceStatsFailure = true
  void loadStats()
}

function simulateRecentFailure(): void {
  forceRecentFailure = true
  void loadRecent()
}

function retryStats(): void {
  forceStatsFailure = false
  void loadStats()
}

function retryRecent(): void {
  forceRecentFailure = false
  void loadRecent()
}

function modeLabel(mode: string): string {
  return { new: '新词学习', due: '到期复习', free: '自由学习' }[mode] ?? mode
}

function kindLabel(doc: V1Document): string {
  return { pdf: 'PDF', txt: 'TXT', paste: '粘贴文本' }[doc.kind]
}

function positionLabel(doc: V1Document): string {
  if (doc.pages.length <= 1) return '全文'
  return `读至 ${doc.pages[doc.readingPosition.pageIndex]?.label ?? `P${doc.readingPosition.pageIndex + 1}`}`
}

function formatTime(value: string | null | undefined): string {
  if (!value) return '—'
  return new Intl.DateTimeFormat('zh-CN', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: learning.preferences.timezone,
  }).format(new Date(value))
}

function iconOf(name: string) {
  const map: Record<string, unknown> = { Collection, Notebook, Reading, Document, FolderOpened }
  return map[name] ?? Collection
}

function continueSession(): void {
  if (!activeSession.value) return
  void router.push(`/v1/learning/session/${activeSession.value.id}`)
}

async function startLearning(): Promise<void> {
  if (!activeSession.value) {
    void router.push({ path: '/v1/learning', query: { configure: '1' } })
    return
  }
  const sessionId = activeSession.value.id
  const confirmed = await ElMessageBox.confirm(
    '存在未完成学习会话。继续原会话，或提前结束并打开学习配置？',
    '存在未完成会话',
    {
      confirmButtonText: '继续原会话',
      cancelButtonText: '提前结束并新建',
      distinguishCancelAndClose: true,
      type: 'warning',
    },
  ).then(() => true).catch((action) => action === 'cancel' ? false : null)
  if (confirmed === null) return
  if (confirmed) {
    continueSession()
    return
  }
  endBoundSession(sessionId)
}

function endBoundSession(sessionId: string): void {
  const ended = learning.endSession(sessionId, 'ended-by-user')
  if (!ended) {
    ElMessage.warning('未结束：会话已变化、已完成或当前设备不是原会话 owner')
    return
  }
  void router.push({ path: '/v1/learning', query: { configure: '1' } })
}

async function endSessionAndConfigure(): Promise<void> {
  if (!activeSession.value) return
  const sessionId = activeSession.value.id
  const confirmed = await ElMessageBox.confirm(
    '提前结束当前未完成会话？已完成的结果会保留，之后可重新开始。',
    '提前结束学习会话',
    {
      confirmButtonText: '结束并新建',
      cancelButtonText: '取消',
      distinguishCancelAndClose: true,
      type: 'warning',
    },
  ).then(() => true).catch(() => false)
  if (!confirmed) return
  endBoundSession(sessionId)
}

function goVocabulary(): void {
  void router.push('/v1/vocabulary')
}

function goMasteredWords(): void {
  void router.push({ path: '/v1/vocabulary', query: { mastered: '1' } })
}

function goProficiency(level: number): void {
  void router.push({ path: '/v1/vocabulary', query: { proficiency: String(level) } })
}

function goNotebooks(): void {
  void router.push('/v1/notebooks')
}

function goPendingCandidates(): void {
  void router.push({ path: '/v1/documents', query: { candidate: 'pending' } })
}

function goLinkPendingCandidates(): void {
  void router.push({ path: '/v1/documents', query: { candidate: 'link-pending' } })
}

function openNotebook(notebookId: string): void {
  void router.push(`/v1/notebooks/${notebookId}`)
}

function openRecentDocument(doc: V1Document): void {
  void router.push({ path: `/v1/documents/${doc.id}/reader`, query: { from: 'home' } })
}

function handleWordSaved(): void {
  addWordOpen.value = false
  ElMessage.success('词汇已写入共享词库，首页统计同步更新')
}

function handleImported(): void {
  importOpen.value = false
  ElMessage.success('文档已创建模拟任务，首页待审核统计会在提取后同步')
}

</script>
