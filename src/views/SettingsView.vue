<template>
  <div class="page">
    <PageHeader
      title="设置"
      subtitle="管理演示账户、学习偏好与本地数据。所有设置仅写入当前浏览器，不会同步到任何服务器。"
    />

    <div class="settings">
      <!-- 个人资料 -->
      <section class="set-section">
        <div class="set-head">
          <div>
            <h2>个人资料</h2>
            <p>仅用于界面展示的演示账户，没有账号体系</p>
          </div>
          <span class="avatar">{{ profileInitial }}</span>
        </div>
        <div class="set-grid3">
          <div class="field">
            <label>昵称</label>
            <el-input v-model="profileForm.displayName" maxlength="16" />
          </div>
          <div class="field">
            <label>邮箱</label>
            <el-input v-model="profileForm.email" />
          </div>
          <div class="field">
            <label>身份描述</label>
            <el-input v-model="profileForm.role" maxlength="30" />
          </div>
        </div>
        <div>
          <el-button type="primary" @click="saveProfile">保存资料</el-button>
        </div>
      </section>

      <!-- 外观 -->
      <section class="set-section">
        <div class="set-head">
          <div>
            <h2>外观</h2>
            <p>主题只保存在当前浏览器，不会同步到任何服务器</p>
          </div>
        </div>

        <div class="pref-row">
          <div class="pref-text">
            <strong>界面主题</strong>
            <span>默认浅色模式，可随时切换深色模式</span>
          </div>
          <div class="theme-options">
            <button
              type="button"
              class="theme-option"
              :class="{ active: theme === 'light' }"
              @click="setTheme('light')"
            >
              <el-icon><Sunny /></el-icon>
              浅色
            </button>
            <button
              type="button"
              class="theme-option"
              :class="{ active: theme === 'dark' }"
              @click="setTheme('dark')"
            >
              <el-icon><Moon /></el-icon>
              深色
            </button>
          </div>
        </div>
      </section>

      <!-- 学习偏好 -->
      <section class="set-section">
        <div class="set-head">
          <div>
            <h2>学习偏好</h2>
            <p>影响首页目标、卡片学习与界面动效</p>
          </div>
        </div>

        <div class="pref-row">
          <div class="pref-text">
            <strong>每日学习目标</strong>
            <span>首页「今日待学习」按此计算，范围 5–100</span>
          </div>
          <el-input-number v-model="prefs.dailyGoal" :min="5" :max="100" :step="5" size="small" controls-position="right" />
        </div>
        <div class="pref-row">
          <div class="pref-text">
            <strong>默认学习方向</strong>
            <span>卡片学习默认使用的方向，学习页可临时切换</span>
          </div>
          <el-radio-group v-model="prefs.defaultStudyMode" size="small">
            <el-radio-button value="en-to-zh">英 → 中</el-radio-button>
            <el-radio-button value="zh-to-en">中 → 英</el-radio-button>
          </el-radio-group>
        </div>
        <div class="pref-row">
          <div class="pref-text">
            <strong>自动朗读英文</strong>
            <span>卡片出现时用浏览器本地语音朗读，不调用在线服务</span>
          </div>
          <el-switch v-model="prefs.autoPlayPronunciation" />
        </div>
        <div class="pref-row">
          <div class="pref-text">
            <strong>减少界面动效</strong>
            <span>关闭页面切换与卡片翻转动画</span>
          </div>
          <el-switch v-model="prefs.reduceMotion" />
        </div>
        <div class="row">
          <el-button type="primary" @click="savePrefs">保存偏好</el-button>
          <el-button text @click="resetPrefs">恢复当前设置</el-button>
        </div>
      </section>

      <!-- 数据 -->
      <section class="set-section">
        <div class="set-head">
          <div>
            <h2>数据</h2>
            <p>演示数据保存在浏览器 localStorage，不会上传</p>
          </div>
        </div>

        <div class="data-row">
          <div class="data-text">
            <strong>最近删除</strong>
            <span>{{ store.trash.length }} 项已删除内容，可恢复</span>
          </div>
          <el-button size="small" @click="openTrash">打开</el-button>
        </div>
        <div class="data-row">
          <div class="data-text">
            <strong>导出演示数据</strong>
            <span>下载包含词汇、单词本、资料与学习记录的 JSON</span>
          </div>
          <el-button size="small" @click="exportData">导出</el-button>
        </div>
        <div class="data-row">
          <div class="data-text">
            <strong>重置演示数据</strong>
            <span>恢复初始演示状态，清除所有本地修改</span>
          </div>
          <el-button size="small" @click="resetDemo">重置</el-button>
        </div>
        <div class="data-row">
          <div class="data-text">
            <strong>清空学习记录</strong>
            <span>只清除学习反馈，词汇与单词本保留，掌握度回到新词</span>
          </div>
          <el-button size="small" @click="clearLearning">清空</el-button>
        </div>

        <p class="storage-note">
          存储位置 <code>localStorage · vm-prototype-state-v1</code>
          <span class="sep">·</span>
          {{ dataSummary }}
        </p>
      </section>

      <!-- 关于 -->
      <section class="set-section">
        <div class="set-head">
          <div>
            <h2>关于本原型</h2>
            <p>Vocabulary Matrix · V0.9 矩阵 · 熟练度 · 待整理 · 成长</p>
          </div>
          <span class="pill">v0.9.0</span>
        </div>

        <p class="about-text">
          面向产品评审的前端原型：把资料变成词汇，再用沉浸式卡片学习记住它们。
          本版收敛了导航层级与视觉噪音，但保留了原有的核心业务能力。
        </p>

        <div class="about-rows">
          <div><span>运行方式</span><code>npm run dev</code></div>
          <div><span>访问地址</span><code>http://127.0.0.1:5173</code></div>
          <div><span>技术栈</span><span class="about-stack">Vue 3 · TypeScript · Vite · Element Plus · Pinia</span></div>
          <div><span>适配</span><span class="about-stack">桌面端优先，窄屏基础适配</span></div>
        </div>

        <div class="secondary-note">
          <p class="secondary-title">二级页面 / 抽屉</p>
          <ul>
            <li v-for="entry in SECONDARY_ENTRIES" :key="entry.label">
              <span>{{ entry.label }}</span>
              <span class="secondary-type">{{ entry.type }}</span>
              <span class="secondary-entry">{{ entry.entry }}</span>
            </li>
          </ul>
        </div>
      </section>

      <!-- 未实现 -->
      <section class="set-section">
        <div class="set-head">
          <div>
            <h2>原型未实现清单</h2>
            <p>以下能力明确不在本版范围内，避免误解</p>
          </div>
        </div>
        <div class="unimplemented">
          <div v-for="item in notImplemented" :key="item.title" class="unimplemented-item">
            <strong>{{ item.title }}<span class="unimplemented-tag">未实现</span></strong>
            <p>{{ item.desc }}</p>
          </div>
        </div>
        <p class="note">
          除以上清单外，页面中的按钮均有可点击的原型反馈；涉及未接入的服务会通过提示说明。
        </p>
      </section>

      <p class="demo-note"><span class="demo-dot"></span>演示数据 · 本页面所有设置仅保存于本浏览器</p>
    </div>

    <TrashDrawer :open="trashOpen" @update:open="handleTrashOpen" />
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Moon, Sunny } from '@element-plus/icons-vue'
import { useAppStore } from '@/stores/app'
import { SECONDARY_ENTRIES } from '@/router/nav'
import { useTheme } from '@/composables/useTheme'
import PageHeader from '@/components/common/PageHeader.vue'
import TrashDrawer from '@/components/trash/TrashDrawer.vue'

const store = useAppStore()
const route = useRoute()
const router = useRouter()
const { theme, setTheme } = useTheme()

const profileForm = reactive({
  displayName: store.settings.displayName,
  email: store.settings.email,
  role: store.settings.role,
})
const prefs = reactive({
  dailyGoal: store.settings.dailyGoal,
  defaultStudyMode: store.settings.defaultStudyMode,
  autoPlayPronunciation: store.settings.autoPlayPronunciation,
  reduceMotion: store.settings.reduceMotion,
})
const trashOpen = ref(false)

const profileInitial = computed(() => profileForm.displayName.slice(0, 1) || 'V')
const dataSummary = computed(
  () => `${store.words.length} 词汇 · ${store.notebooks.length} 单词本 · ${store.documents.length} 资料 · ${store.records.length} 条反馈`,
)

const notImplemented = [
  { title: '真实文件上传与解析', desc: '上传流程为前端模拟，不读取 PDF / Word / Excel 内容。' },
  { title: 'AI 词汇提取与释义生成', desc: '候选词来自本地演示词池，未调用任何 AI 服务。' },
  { title: '后端 API 与数据库', desc: '没有服务器与数据库，全部状态仅存在浏览器。' },
  { title: '账号体系与多设备同步', desc: '没有注册登录；个人资料仅为界面展示字段。' },
  { title: '真实 Excel 导入与去重', desc: '去重规则按产品规则模拟，未实现真实导入。' },
  { title: '真人发音音频', desc: '朗读仅使用浏览器本地 TTS。' },
  { title: '移动端专属布局', desc: '桌面优先，窄屏只做基础适配。' },
]

watch(
  () => route.query.drawer,
  (value) => {
    trashOpen.value = value === 'trash'
  },
  { immediate: true },
)

function openTrash() {
  router.push({ path: '/settings', query: { drawer: 'trash' } })
}

function handleTrashOpen(open: boolean) {
  trashOpen.value = open
  if (!open && route.query.drawer) router.replace('/settings')
}

function saveProfile() {
  if (!profileForm.displayName.trim()) {
    ElMessage.warning('昵称不能为空')
    return
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profileForm.email)) {
    ElMessage.warning('请输入有效的邮箱格式')
    return
  }
  store.updateSettings({
    displayName: profileForm.displayName.trim(),
    email: profileForm.email.trim(),
    role: profileForm.role.trim(),
  })
  ElMessage.success('资料已保存到本地')
}

function savePrefs() {
  const goal = Math.min(100, Math.max(5, Number(prefs.dailyGoal) || 30))
  store.updateSettings({
    dailyGoal: goal,
    defaultStudyMode: prefs.defaultStudyMode,
    autoPlayPronunciation: prefs.autoPlayPronunciation,
    reduceMotion: prefs.reduceMotion,
  })
  prefs.dailyGoal = goal
  ElMessage.success('学习偏好已保存')
}

function resetPrefs() {
  prefs.dailyGoal = store.settings.dailyGoal
  prefs.defaultStudyMode = store.settings.defaultStudyMode
  prefs.autoPlayPronunciation = store.settings.autoPlayPronunciation
  prefs.reduceMotion = store.settings.reduceMotion
  ElMessage.info('已恢复为当前保存的设置')
}

function exportData() {
  store.exportDemoData()
  ElMessage.success('已导出演示数据 JSON')
}

async function resetDemo() {
  try {
    await ElMessageBox.confirm(
      '将恢复初始演示数据：词汇、单词本、资料、学习记录、回收站与设置都会被重置。',
      '重置演示数据',
      { confirmButtonText: '确认重置', cancelButtonText: '取消', type: 'warning' },
    )
  } catch {
    return
  }
  store.resetDemoData()
  ElMessage.success('演示数据已重置')
  router.push('/home')
}

async function clearLearning() {
  try {
    await ElMessageBox.confirm(
      '将清空所有学习反馈，并把词汇掌握度重置为「新词」。词汇与单词本会保留。',
      '清空学习记录',
      { confirmButtonText: '清空记录', cancelButtonText: '取消', type: 'warning' },
    )
  } catch {
    return
  }
  store.resetLearningHistory()
  ElMessage.success('学习记录已清空')
}
</script>

<style scoped>
.settings {
  max-width: 780px;
  display: flex;
  flex-direction: column;
}
.set-section {
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding: 28px 0;
  border-bottom: 1px solid var(--vm-line);
}
.set-section:first-child {
  padding-top: 0;
}
.set-section:last-of-type {
  border-bottom: none;
}
.set-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
}
.set-head h2 {
  font-size: 15px;
  font-weight: 600;
  letter-spacing: -0.01em;
}
.set-head p {
  margin-top: 4px;
  font-size: 11.5px;
  color: var(--vm-ink-3);
}
.set-grid3 {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 14px;
}
.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.field label {
  font-size: 11px;
  color: var(--vm-ink-2);
}
.pref-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  padding-bottom: 16px;
  border-bottom: 1px dashed var(--vm-line);
}
.pref-text {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}
.pref-text strong {
  font-size: 12.5px;
  font-weight: 500;
}
.pref-text span {
  font-size: 10.5px;
  color: var(--vm-ink-3);
  line-height: 1.55;
}
.data-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  padding-bottom: 14px;
  border-bottom: 1px dashed var(--vm-line);
}
.data-row:last-of-type {
  border-bottom: none;
}
.data-text {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}
.data-text strong {
  font-size: 12.5px;
  font-weight: 500;
}
.data-text span {
  font-size: 10.5px;
  color: var(--vm-ink-3);
  line-height: 1.55;
}
.storage-note {
  font-size: 10.5px;
  color: var(--vm-ink-4);
  line-height: 1.7;
}
.storage-note code {
  font-family: var(--vm-mono);
  font-size: 9.5px;
  background: var(--vm-surface-2);
  padding: 2px 5px;
  border-radius: 5px;
}
.storage-note .sep {
  margin: 0 6px;
}
.about-text {
  font-size: 12.5px;
  line-height: 1.75;
  color: var(--vm-ink-2);
}
.about-rows {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.about-rows > div {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 16px;
  font-size: 11px;
}
.about-rows > div > span:first-child {
  color: var(--vm-ink-4);
  flex-shrink: 0;
}
.about-rows code {
  font-family: var(--vm-mono);
  font-size: 9.5px;
  background: var(--vm-surface-2);
  padding: 2px 6px;
  border-radius: 5px;
  color: var(--vm-ink-2);
}
.about-stack {
  color: var(--vm-ink-2);
  text-align: right;
}
.secondary-note {
  padding: 14px 16px;
  border-radius: 12px;
  background: var(--vm-surface-2);
}
.secondary-title {
  font-size: 10.5px;
  color: var(--vm-ink-3);
  margin-bottom: 8px;
}
.secondary-note ul {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 7px;
}
.secondary-note li {
  display: flex;
  align-items: baseline;
  gap: 10px;
  font-size: 10.5px;
}
.secondary-note li > span:first-child {
  width: 76px;
  flex-shrink: 0;
  color: var(--vm-ink);
  font-size: 11px;
}
.secondary-type {
  width: 64px;
  flex-shrink: 0;
  color: var(--vm-ink-3);
}
.secondary-entry {
  color: var(--vm-ink-4);
}
.unimplemented {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px 28px;
}
.unimplemented-item strong {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 11.5px;
  font-weight: 500;
  color: var(--vm-ink);
}
.unimplemented-tag {
  font-size: 9px;
  font-weight: 500;
  color: var(--vm-ink-4);
  border: 1px solid var(--vm-line);
  border-radius: 4px;
  padding: 0 4px;
  line-height: 15px;
}
.unimplemented-item p {
  margin-top: 3px;
  font-size: 10.5px;
  line-height: 1.55;
  color: var(--vm-ink-3);
}
@media (max-width: 860px) {
  .set-grid3 {
    grid-template-columns: 1fr;
  }
  .unimplemented {
    grid-template-columns: 1fr;
  }
  .pref-row {
    flex-direction: column;
    align-items: flex-start;
    gap: 10px;
  }
}

/* ===== V0.3 暖色精修 ===== */
.set-section {
  gap: 20px;
  padding: 30px 0;
}
.set-head h2 {
  font-size: 17px;
  font-weight: 600;
}
.set-head p {
  margin-top: 5px;
  font-size: 12.5px;
}
.set-grid3 {
  gap: 16px;
}
.field label {
  font-size: 12.5px;
}
.pref-row {
  padding-bottom: 17px;
}
.pref-text strong {
  font-size: 13.5px;
}
.pref-text span {
  font-size: 12px;
  color: var(--vm-ink-3);
}
.data-text strong {
  font-size: 13.5px;
}
.data-text span {
  font-size: 12px;
}
.storage-note {
  font-size: 11.5px;
  color: var(--vm-ink-3);
}
.about-text {
  font-size: 13.5px;
}
.about-rows > div {
  font-size: 12px;
}
.about-rows code {
  font-size: 11px;
}
.secondary-note {
  padding: 16px 18px;
  background: var(--vm-surface-2);
  border-radius: 14px;
}
.secondary-title {
  font-size: 11.5px;
  color: var(--vm-ink-3);
}
.secondary-note li {
  font-size: 11.5px;
}
.secondary-note li > span:first-child {
  font-size: 12px;
}
.unimplemented-item strong {
  font-size: 12.5px;
}
.unimplemented-item p {
  margin-top: 4px;
  font-size: 11.5px;
}
.unimplemented-tag {
  color: var(--vm-danger);
  border-color: var(--vm-danger-soft);
  background: var(--vm-danger-soft);
}
.note {
  font-size: 12px;
}
.set-section :deep(.el-button) {
  min-height: 38px;
}
@media (max-width: 640px) {
  .set-section {
    padding: 24px 0;
  }
  .unimplemented {
    gap: 14px;
  }
}


/* ===== V0.3.1 数字输入宽度 ===== */
.pref-row :deep(.el-input-number) {
  width: 132px !important;
  flex: none;
}
@media (max-width: 860px) {
  .pref-row :deep(.el-input-number) {
    width: 140px !important;
  }
}


/* ===== 外观主题切换 ===== */
.theme-options {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px;
  border-radius: 12px;
  background: var(--vm-surface-2);
  border: 1px solid var(--vm-line);
  flex-shrink: 0;
}
.theme-option {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 34px;
  padding: 0 13px;
  border: none;
  border-radius: 9px;
  background: transparent;
  color: var(--vm-ink-3);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease, box-shadow 0.15s ease;
}
.theme-option .el-icon {
  font-size: 15px;
}
.theme-option:hover {
  color: var(--vm-ink);
}
.theme-option.active {
  background: var(--vm-surface);
  color: var(--vm-primary);
  box-shadow: 0 1px 2px rgba(16, 24, 40, 0.08);
}



/* ===== V0.5 Apple ===== */
.settings { gap: 18px; }
.set-section {
  padding: 26px 28px;
  background: var(--vm-surface);
  border: 1px solid var(--vm-line);
  border-radius: 24px;
  box-shadow: var(--vm-shadow-soft);
}
.set-section:first-child { padding-top: 26px; }
.set-section:last-of-type { border-bottom: 1px solid var(--vm-line); }
.set-head h2 { font-size: 19px; font-weight: 650; letter-spacing: -0.03em; }
.set-head p { font-size: 12.5px; color: var(--vm-ink-3); }
.pref-row { padding-bottom: 18px; border-bottom: 1px solid var(--vm-line); }
.field label { font-size: 12.5px; color: var(--vm-ink-3); }
.theme-options {
  padding: 3px;
  border: none;
  border-radius: 11px;
  background: var(--vm-control-bg);
}
.theme-option {
  height: 34px;
  border-radius: 8px;
  color: var(--vm-ink-3);
}
.theme-option.active {
  background: var(--vm-control-active-bg);
  color: var(--vm-control-active-ink);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
}
@media (max-width: 640px) {
  .set-section { padding: 22px 20px; border-radius: 22px; }
}

</style>
