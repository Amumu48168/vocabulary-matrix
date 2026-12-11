<template>
  <section class="v1-page v1-settings-page">
    <header class="v1-page-head">
      <div>
        <h1>系统设置</h1>
        <p>账户、六类偏好与数据存储。设置按账户/设备作用域分别保存，不修改冻结需求。</p>
      </div>
      <div class="v1-page-actions">
        <button type="button" class="v1-button v1-button--ghost" @click="openTaskCenter">任务中心</button>
        <button type="button" class="v1-button v1-button--secondary" @click="logout">退出登录</button>
      </div>
    </header>

    <div class="v1-settings-layout">
      <nav class="v1-settings-nav" aria-label="设置分类">
        <button
          v-for="item in categories"
          :key="item.value"
          type="button"
          :class="{ active: category === item.value }"
          @click="setCategory(item.value)"
        >
          <strong>{{ item.label }}</strong>
          <span>{{ item.description }}</span>
        </button>
      </nav>

      <div class="v1-settings-content">
        <div v-if="saveState === 'failed'" class="v1-settings-save-state failed">
          {{ saveError }} <button type="button" class="v1-text-button" @click="retrySave">重试</button>
          <button type="button" class="v1-text-button" @click="settings.clearSaveFeedback">忽略</button>
        </div>
        <div v-else-if="saveState === 'saving'" class="v1-settings-save-state">保存中…</div>
        <div v-else-if="saveState === 'saved'" class="v1-settings-save-state saved">已保存到当前账户设置</div>

        <section v-if="category === 'account'" class="v1-settings-section">
          <div class="v1-settings-section-head">
            <h2>个人账户</h2>
            <span>注册日期只读 · 无公开社交资料</span>
          </div>
          <div class="v1-account-profile">
            <div class="v1-account-avatar">
              <img v-if="account.currentAccount?.avatarDataUrl" :src="account.currentAccount.avatarDataUrl" alt="账户头像" />
              <span v-else>{{ avatarText }}</span>
            </div>
            <div class="v1-account-avatar-actions">
              <label class="v1-button v1-button--secondary">
                上传头像
                <input type="file" accept="image/jpeg,image/png,image/webp" hidden @change="onAvatarChange" />
              </label>
              <button type="button" class="v1-button v1-button--ghost" @click="resetAvatar">重置头像</button>
              <span class="v1-form-hint">JPG/PNG/WebP · 本地方形裁剪为 256×256；无动画。</span>
            </div>
            <div class="v1-account-profile-form">
              <label class="v1-form-row"><span>昵称</span><input v-model="nicknameDraft" maxlength="20" /></label>
              <p class="v1-form-hint">2–20 位中文、英文、数字或下划线，可与其他账户同名。</p>
              <button type="button" class="v1-button v1-button--primary" @click="saveProfile">保存昵称</button>
              <dl class="v1-account-meta">
                <dt>用户 ID</dt><dd>{{ account.currentAccount?.id }}</dd>
                <dt>注册日期</dt><dd>{{ formatDate(account.currentAccount?.createdAt) }}</dd>
                <dt>登录方式</dt><dd>{{ account.currentAccount?.passwordHash ? '密码 + 渠道' : '渠道验证码（可设置密码）' }}</dd>
              </dl>
            </div>
          </div>

          <div class="v1-social-block">
            <h3>登录渠道</h3>
            <div class="v1-channel-list">
              <div v-for="channel in account.channels" :key="`${channel.type}-${channel.identifier}`" class="v1-channel-item">
                <strong>{{ channelLabel(channel.type) }}</strong>
                <code>{{ account.maskIdentifier(channel.identifier) }}</code>
                <button type="button" class="v1-text-button danger" @click="openSecurity('unbind', channel.type)">解绑</button>
              </div>
            </div>
            <div class="v1-social-actions">
              <button type="button" class="v1-button v1-button--secondary" @click="openSecurity('bind')">绑定新渠道</button>
              <button type="button" class="v1-button v1-button--secondary" @click="openSecurity('password')">
                {{ account.currentAccount?.passwordHash ? '修改密码' : '设置密码' }}
              </button>
            </div>
            <p class="v1-form-hint">至少保留一种有效登录方式；绑定/更换/解绑需当前身份重新验证。敏感操作登录状态不能代替重新验证。</p>
          </div>

          <div class="v1-social-block">
            <h3>登录会话</h3>
            <div class="v1-session-list">
              <div v-for="session in sessionList" :key="session.id" class="v1-session-item">
                <div>
                  <strong>{{ session.device.label }}</strong>
                  <span>{{ session.remember ? '记住 30 天' : '默认 7 天' }} · 最近 {{ formatTime(session.lastActiveAt) }}</span>
                </div>
                <span v-if="session.id === account.currentSession?.id" class="v1-current-badge">当前</span>
                <button v-else type="button" class="v1-text-button danger" @click="revokeSession(session.id)">撤销</button>
              </div>
            </div>
            <div class="v1-social-actions">
              <button type="button" class="v1-button v1-button--ghost" @click="revokeOthers">撤销其他全部会话</button>
              <button type="button" class="v1-button v1-button--danger-ghost" @click="openSecurity('delete')">注销账户</button>
            </div>
            <p class="v1-form-hint">注销立即不可用、无冷静期；需重新验证与二次确认。注销清理该合成账户业务/偏好/临时文件，不影响其他账户或 V0.9。</p>
          </div>

          <div class="v1-social-block">
            <h3>安全通知</h3>
            <div v-if="account.currentAccount?.notifications.length" class="v1-security-list">
              <div v-for="item in account.currentAccount?.notifications ?? []" :key="item.id">
                <strong>{{ item.message }}</strong>
                <span>{{ item.channel }} · {{ formatTime(item.createdAt) }}</span>
              </div>
            </div>
            <p v-else class="v1-form-hint">暂无安全通知。密码/渠道变更会写入模拟通知；微信单渠道无外部通知。</p>
          </div>
        </section>

        <section v-else-if="category === 'appearance'" class="v1-settings-section">
          <div class="v1-settings-section-head"><h2>外观与显示</h2><span>设备级偏好 · 与快速显示设置同步</span></div>
          <div class="v1-settings-grid">
            <fieldset>
              <legend>主题</legend>
              <label><input v-model="preferences.theme" type="radio" value="system" /> 跟随系统（默认）</label>
              <label><input v-model="preferences.theme" type="radio" value="light" /> 浅色</label>
              <label><input v-model="preferences.theme" type="radio" value="dark" /> 深色</label>
            </fieldset>
            <fieldset>
              <legend>密度</legend>
              <label><input v-model="preferences.density" type="radio" value="compact" /> 紧凑（默认）</label>
              <label><input v-model="preferences.density" type="radio" value="standard" /> 标准</label>
              <label><input v-model="preferences.density" type="radio" value="comfortable" /> 宽松</label>
            </fieldset>
            <fieldset>
              <legend>侧栏</legend>
              <label><input :checked="preferences.sidebarCollapsed" type="checkbox" @change="toggleSidebar" /> 折叠侧栏</label>
              <p class="v1-form-hint">中文界面；不新增语言切换、自定义主题色或全局字体。</p>
            </fieldset>
          </div>
          <button type="button" class="v1-button v1-button--secondary" @click="resetCategoryConfirm('appearance')">恢复外观默认</button>
        </section>

        <section v-else-if="category === 'vocabulary'" class="v1-settings-section">
          <div class="v1-settings-section-head"><h2>词汇与词典</h2><span>账户级普通设置</span></div>
          <div class="v1-settings-card">
            <strong>系统管理词典服务（模拟）</strong>
            <span>英汉默认 · 英语释义可展开/手动双语 · 不开放自定义 API key 或服务</span>
            <span class="v1-mock-badge">模拟服务 · 无真实词典接口</span>
          </div>
          <label class="v1-form-row"><span>释义显示</span>
            <select v-model="vocabularyDraft.bilingualMode" @change="saveVocabulary">
              <option value="english-expandable">英文释义 + 可展开/手动双语（默认）</option>
              <option value="bilingual">英汉双语并排</option>
            </select>
          </label>
          <div class="v1-settings-grid">
            <fieldset><legend>发音</legend><span>美式英语 · 1.0x · 模拟音频</span></fieldset>
            <fieldset><legend>查询历史</legend><span>无独立查询历史；手动重查保留旧内容与来源</span></fieldset>
          </div>
          <button type="button" class="v1-button v1-button--secondary" @click="resetCategoryConfirm('vocabulary')">恢复词典默认</button>
          <div v-if="isDev" class="v1-settings-debug">
            <button type="button" class="v1-text-button" @click="settings.simulateNextSaveFailure">模拟保存失败</button>
          </div>
        </section>

        <section v-else-if="category === 'learning'" class="v1-settings-section">
          <div class="v1-settings-section-head"><h2>学习偏好</h2><span>账户级 · 影响新会话，不高频污染已有会话</span></div>
          <div class="v1-settings-grid">
            <fieldset>
              <legend>每日目标</legend>
              <label><input v-model="learningDraft.dailyGoalEnabled" type="checkbox" @change="saveLearning" /> 启用目标</label>
              <label>目标 <input v-model.number="learningDraft.dailyGoal" type="number" min="1" max="200" @change="saveLearning" /></label>
              <p class="v1-form-hint">停用仍计数；重新启用恢复真实当日；历史日期不重算。</p>
            </fieldset>
            <fieldset>
              <legend>默认数量</legend>
              <select v-model="quantityMode" @change="onQuantityModeChange">
                <option value="10">10</option><option value="20">20（默认）</option><option value="50">50</option><option value="100">100</option>
                <option value="all">全部</option><option value="custom">自定义</option>
              </select>
              <label v-if="quantityMode === 'custom'">自定义 <input v-model.number="customQuantity" type="number" min="1" max="10000" @change="saveLearning" /></label>
            </fieldset>
            <fieldset>
              <legend>自动发音</legend>
              <label><input v-model="learningDraft.autoPlay" type="checkbox" @change="saveLearning" /> 新会话自动发音（模拟）</label>
              <label>账户时区
                <select v-model="learningDraft.timezone" @change="saveLearning">
                  <option v-for="zone in timezoneOptions" :key="zone" :value="zone">{{ zone }}</option>
                </select>
              </label>
              <p class="v1-form-hint">初始取设备时区；改动按 P-03 结算当前计时，不重算历史日期。</p>
            </fieldset>
          </div>
          <div v-if="learningSaveError" class="v1-data-error">
            {{ learningSaveError }}
            <button type="button" class="v1-text-button" @click="saveLearning">重试</button>
          </div>
          <button type="button" class="v1-button v1-button--secondary" @click="resetCategoryConfirm('learning')">恢复学习默认</button>
          <div v-if="isDev" class="v1-settings-debug">
            <button type="button" class="v1-text-button" @click="simulateLearningFailure = true">模拟学习设置保存失败</button>
          </div>
        </section>

        <section v-else-if="category === 'documents'" class="v1-settings-section">
          <div class="v1-settings-section-head"><h2>文档与阅读</h2><span>账户默认提取 + 设备阅读偏好</span></div>
          <fieldset class="v1-settings-fieldset">
            <legend>账户默认提取配置（冻结项）</legend>
            <label><input :checked="settings.settings.documents.defaultExtractionConfig.ignoreStopwords" type="checkbox" @change="updateExtraction('ignoreStopwords', $event)" /> 忽略停用词</label>
            <label><input :checked="settings.settings.documents.defaultExtractionConfig.ignoreProperNouns" type="checkbox" @change="updateExtraction('ignoreProperNouns', $event)" /> 忽略专有名词</label>
            <label><input :checked="settings.settings.documents.defaultExtractionConfig.includePhrases" type="checkbox" @change="updateExtraction('includePhrases', $event)" /> 包含词典短语</label>
            <label><input :checked="settings.settings.documents.defaultExtractionConfig.includeInflections" type="checkbox" @change="updateExtraction('includeInflections', $event)" /> 包含屈折形式</label>
            <p class="v1-form-hint">修改默认仅影响新文档；已有文档保留独立快照。</p>
          </fieldset>

          <fieldset class="v1-settings-fieldset">
            <legend>设备阅读偏好（与阅读器双向同步）</legend>
            <label>文本字号 <input :value="documents.readingProfiles.text.fontSize" type="range" min="14" max="24" @input="updateReading('fontSize', $event)" /></label>
            <label>行距 <input :value="documents.readingProfiles.text.lineHeight" type="range" min="1.4" max="2.2" step="0.05" @input="updateReading('lineHeight', $event)" /></label>
            <label>宽度 <input :value="documents.readingProfiles.text.width" type="range" min="520" max="900" step="20" @input="updateReading('width', $event)" /></label>
            <label>PDF 缩放
              <select :value="String(documents.device.pdfZoom ?? 'fit-width')" @change="updatePdfZoom">
                <option value="fit-width">适宽</option>
                <option value="fit-page">适页</option>
                <option value="100">100%</option>
                <option value="125">125%</option>
                <option value="150">150%</option>
              </select>
              <span class="v1-form-hint">与阅读器设备状态双向同步</span>
            </label>
            <label>候选面板宽度 <input :value="documents.device.candidatePanelWidth" type="range" min="285" max="560" step="5" aria-label="候选面板宽度" @input="updateDevice('candidatePanelWidth', $event)" /></label>
            <label><input :checked="documents.device.candidatePanelOpen" type="checkbox" @change="updateDeviceToggle('candidatePanelOpen', $event)" /> 默认展开候选面板</label>
            <label><input :checked="documents.device.highlightEnabled" type="checkbox" @change="updateDeviceToggle('highlightEnabled', $event)" /> 默认显示高亮</label>
            <p class="v1-form-hint">恢复阅读默认不清除文档位置、书签、笔记或候选。</p>
          </fieldset>
          <button type="button" class="v1-button v1-button--secondary" @click="resetCategoryConfirm('documents')">恢复文档与阅读默认</button>
        </section>

        <section v-else class="v1-settings-section">
          <div class="v1-settings-section-head"><h2>数据与存储</h2><span>共享 documents 配额 · 模拟账户存储</span></div>
          <div class="v1-storage-summary">
            <div><span>总量</span><strong>{{ formatBytes(documents.quotaBytes) }}</strong></div>
            <div><span>已用</span><strong>{{ formatBytes(documents.usedBytes) }}</strong></div>
            <div><span>剩余</span><strong>{{ formatBytes(documents.availableBytes) }}</strong></div>
          </div>
          <div class="v1-storage-track"><span :style="{ width: `${usedPercent}%` }"></span></div>
          <div class="v1-storage-categories">
            <div v-for="categoryItem in storageCategories" :key="categoryItem.label">
              <strong>{{ categoryItem.label }}</strong>
              <span>{{ categoryItem.count }} 个 · {{ formatBytes(categoryItem.bytes) }}</span>
            </div>
          </div>
          <p class="v1-form-hint">PDF/TXT/粘贴/回收站互斥分类；回收站占用已计入，永久删除释放。初始 1GB 由系统配置，用户不能任意调大配额。</p>
          <div class="v1-data-actions">
            <RouterLink to="/v1/documents" class="v1-button v1-button--secondary">文档库</RouterLink>
            <RouterLink to="/v1/documents/trash" class="v1-button v1-button--ghost">文档回收站</RouterLink>
            <RouterLink to="/v1/data/import" class="v1-button v1-button--secondary">词汇导入</RouterLink>
            <RouterLink to="/v1/data/export" class="v1-button v1-button--secondary">数据导出</RouterLink>
          </div>
          <p class="v1-form-hint">无一键清空业务数据、完整备份恢复或独立清空学习历史。导出不是恢复历史熟练度的备份。</p>
        </section>

        <div class="v1-settings-footer">
          <button type="button" class="v1-button v1-button--danger-ghost" @click="resetAllConfirm">恢复全部普通偏好默认</button>
          <span class="v1-form-hint">只恢复账户普通设置与设备显示/阅读偏好；不修改业务数据、账户资料、密码、渠道或会话。</span>
        </div>
      </div>
    </div>

    <el-dialog v-model="securityOpen" :title="securityTitle" width="560px" class="v1-dialog" :close-on-click-modal="false">
      <div v-if="!security.token" class="v1-security-step">
        <p>敏感操作需要重新验证当前身份；登录状态本身不能替代。</p>
        <template v-if="account.currentAccount?.passwordHash">
          <label class="v1-form-row"><span>当前密码</span><input v-model="security.password" type="password" /></label>
          <button type="button" class="v1-button v1-button--primary" @click="reauthenticatePassword">验证身份</button>
        </template>
        <template v-else>
          <label class="v1-form-row"><span>当前渠道</span>
            <select v-model="security.reauthChannel">
              <option v-for="channel in account.channels" :key="channel.type" :value="channel.type">{{ channelLabel(channel.type) }} · {{ account.maskIdentifier(channel.identifier) }}</option>
            </select>
          </label>
          <button type="button" class="v1-button v1-button--secondary" @click="requestReauthCode">发送当前账户模拟验证码</button>
          <p v-if="security.reauthRequest" class="v1-form-hint">测试夹具：{{ security.reauthRequest.fixtureCode }}</p>
          <label class="v1-form-row"><span>验证码</span><input v-model="security.reauthCode" maxlength="6" /></label>
          <button type="button" class="v1-button v1-button--primary" @click="reauthenticateChannel">验证身份</button>
        </template>
        <p v-if="security.error" class="v1-data-error">{{ security.error }}</p>
      </div>

      <div v-else class="v1-security-step">
        <p class="v1-form-hint">当前身份已重新验证（5 分钟）</p>
        <template v-if="security.action === 'bind'">
          <label class="v1-form-row"><span>渠道</span>
            <select v-model="security.bindType"><option value="phone">手机号</option><option value="email">邮箱</option><option value="wechat">微信（模拟）</option></select>
          </label>
          <label class="v1-form-row"><span>标识</span><input v-model="security.bindIdentifier" /></label>
          <button type="button" class="v1-button v1-button--secondary" @click="requestBindCode">获取绑定验证码</button>
          <p v-if="security.bindRequest" class="v1-form-hint">测试夹具：{{ security.bindRequest.fixtureCode }}</p>
          <label class="v1-form-row"><span>验证码</span><input v-model="security.bindCode" maxlength="6" /></label>
          <button type="button" class="v1-button v1-button--primary" @click="submitBind">绑定渠道</button>
        </template>
        <template v-else-if="security.action === 'unbind'">
          <p>解绑 {{ channelLabel(security.unbindType) }}？至少保留一种有效方式。</p>
          <button type="button" class="v1-button v1-button--danger-ghost" @click="submitUnbind">确认解绑</button>
        </template>
        <template v-else-if="security.action === 'password'">
          <label v-if="account.currentAccount?.passwordHash" class="v1-form-row"><span>旧密码</span><input v-model="security.oldPassword" type="password" /></label>
          <label class="v1-form-row"><span>新密码</span><input v-model="security.newPassword" type="password" placeholder="至少 8 位模拟密码" /></label>
          <label class="v1-form-row"><span>确认新密码</span><input v-model="security.confirmPassword" type="password" /></label>
          <p class="v1-form-hint">修改密码保留当前会话、撤销其他全部会话；无密码账户设置密码。</p>
          <button type="button" class="v1-button v1-button--primary" @click="submitPassword">保存密码</button>
        </template>
        <template v-else-if="security.action === 'delete'">
          <div class="v1-danger-panel">
            <strong>注销账户不可逆</strong>
            <p>将清理该合成账户的词库、学习、文档、任务、导入导出、偏好与临时文件，撤销全部会话，并解绑渠道。其他账户/V0.9 不受影响；不触碰真实个人文件。</p>
            <p>真实服务端备份与清理重试留 M3；无冷静期。</p>
          </div>
          <label class="v1-form-row"><span>确认输入</span><input v-model="security.confirmText" placeholder="请输入“注销账户”" /></label>
          <button type="button" class="v1-button v1-button--danger" @click="submitDelete">确认注销</button>
        </template>
        <p v-if="security.error" class="v1-data-error">{{ security.error }}</p>
      </div>
      <template #footer>
        <button type="button" class="v1-button v1-button--ghost" @click="securityOpen = false">关闭</button>
      </template>
    </el-dialog>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useV1AccountStore } from '@/v1/account/store'
import { useV1Preferences } from '@/v1/stores/preferences'
import { useV1SettingsStore, type V1SettingsCategory } from '@/v1/stores/settings'
import { useV1LearningStore } from '@/v1/stores/learning'
import { useV1DocumentStore } from '@/v1/stores/documents'
import { useV1TaskCenterStore } from '@/v1/tasks/store'
import type { V1ExtractionConfig } from '@/v1/documents/types'
import type { V1AuthChannelType } from '@/v1/account/types'

const isDev = import.meta.env.DEV

const account = useV1AccountStore()
const preferences = useV1Preferences()
const settings = useV1SettingsStore()
const learning = useV1LearningStore()
const documents = useV1DocumentStore()
const tasks = useV1TaskCenterStore()
const route = useRoute()
const router = useRouter()

const categories = [
  { value: 'account' as const, label: '个人账户', description: '资料、渠道、会话、安全' },
  { value: 'appearance' as const, label: '外观与显示', description: '主题、密度、侧栏' },
  { value: 'vocabulary' as const, label: '词汇与词典', description: '模拟词典、双语、发音' },
  { value: 'learning' as const, label: '学习偏好', description: '目标、数量、时区' },
  { value: 'documents' as const, label: '文档与阅读', description: '提取默认、阅读设备偏好' },
  { value: 'data' as const, label: '数据与存储', description: '配额、导入、导出' },
]
const props = defineProps<{ initialCategory?: V1SettingsCategory }>()
const category = ref<V1SettingsCategory>(props.initialCategory ?? 'account')
const nicknameDraft = ref(account.currentAccount?.nickname ?? '')
const vocabularyDraft = reactive({ ...settings.settings.vocabulary })
const quantityMode = ref<'10' | '20' | '50' | '100' | 'all' | 'custom'>('20')
const customQuantity = ref(20)
const learningDraft = reactive({
  dailyGoalEnabled: learning.preferences.dailyGoalEnabled,
  dailyGoal: learning.preferences.dailyGoal,
  autoPlay: learning.preferences.autoPlay,
  timezone: learning.preferences.timezone,
})
const learningSaveError = ref('')
const simulateLearningFailure = ref(false)
const securityOpen = ref(false)
const security = reactive({
  action: '' as '' | 'bind' | 'unbind' | 'password' | 'delete',
  token: '',
  password: '',
  reauthChannel: 'phone' as V1AuthChannelType,
  reauthCode: '',
  reauthRequest: null as null | { fixtureCode: string; requestId: string },
  bindType: 'email' as V1AuthChannelType,
  bindIdentifier: '',
  bindCode: '',
  bindRequest: null as null | { fixtureCode: string; requestId: string },
  unbindType: 'phone' as V1AuthChannelType,
  oldPassword: '',
  newPassword: '',
  confirmPassword: '',
  confirmText: '',
  error: '',
})

const avatarText = computed(() => (account.currentAccount?.nickname ?? 'V').slice(0, 1).toUpperCase())
const sessionList = computed(() => account.accountSessions())
const usedPercent = computed(() => documents.quotaBytes ? Math.min(100, Math.round((documents.usedBytes / documents.quotaBytes) * 100)) : 0)
const timezoneOptions = computed(() => {
  const supported = (Intl as unknown as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf?.('timeZone') ?? []
  const fallback = ['Asia/Shanghai', 'Asia/Tokyo', 'Asia/Singapore', 'Europe/London', 'America/New_York', 'America/Los_Angeles', 'UTC']
  return [...new Set([...fallback, learning.preferences.timezone, ...supported])].sort()
})
const storageCategories = computed(() => {
  const active = documents.documents.filter((doc) => !doc.deletedAt)
  const trashed = documents.documents.filter((doc) => Boolean(doc.deletedAt))
  return [
    { label: 'PDF', count: active.filter((doc) => doc.kind === 'pdf').length, bytes: active.filter((doc) => doc.kind === 'pdf').reduce((sum, doc) => sum + doc.sizeBytes, 0) },
    { label: 'TXT', count: active.filter((doc) => doc.kind === 'txt').length, bytes: active.filter((doc) => doc.kind === 'txt').reduce((sum, doc) => sum + doc.sizeBytes, 0) },
    { label: '粘贴文本', count: active.filter((doc) => doc.kind === 'paste').length, bytes: active.filter((doc) => doc.kind === 'paste').reduce((sum, doc) => sum + doc.sizeBytes, 0) },
    { label: '回收站', count: trashed.length, bytes: trashed.reduce((sum, doc) => sum + doc.sizeBytes, 0) },
  ]
})
const securityTitle = computed(() => {
  const map: Record<string, string> = {
    bind: '绑定登录渠道',
    unbind: '解绑登录渠道',
    password: account.currentAccount?.passwordHash ? '修改密码' : '设置密码',
    delete: '注销账户',
  }
  return map[security.action] ?? '敏感操作验证'
})
const saveState = computed(() => settings.saveState)
const saveError = computed(() => settings.saveError)

function setCategory(value: V1SettingsCategory): void {
  category.value = value
  void router.replace({ path: '/v1/settings', query: { category: value } })
}

function applyRouteCategory(): void {
  if (props.initialCategory) { category.value = props.initialCategory; return }
  const value = String(route.query.category ?? '')
  if (categories.some((item) => item.value === value)) category.value = value as V1SettingsCategory
}

onMounted(() => {
  account.initialize()
  applyRouteCategory()
  nicknameDraft.value = account.currentAccount?.nickname ?? ''
  const prefs = learning.preferences
  if (prefs.defaultQuantity === 0) quantityMode.value = 'all'
  else if ([10, 20, 50, 100].includes(prefs.defaultQuantity)) quantityMode.value = String(prefs.defaultQuantity) as '10' | '20' | '50' | '100'
  else {
    quantityMode.value = 'custom'
    customQuantity.value = prefs.defaultQuantity
  }
})

watch(() => route.query.category, applyRouteCategory)
watch(
  () => account.currentAccount?.id,
  () => {
    nicknameDraft.value = account.currentAccount?.nickname ?? ''
  },
)
watch(
  () => settings.settings.vocabulary.bilingualMode,
  (value) => { vocabularyDraft.bilingualMode = value },
)
watch(
  () => learning.preferences,
  (prefs) => {
    learningDraft.dailyGoalEnabled = prefs.dailyGoalEnabled
    learningDraft.dailyGoal = prefs.dailyGoal
    learningDraft.autoPlay = prefs.autoPlay
    learningDraft.timezone = prefs.timezone
  },
  { deep: true },
)

function formatDate(value: string | null | undefined): string {
  if (!value) return '—'
  return new Intl.DateTimeFormat('zh-CN', { dateStyle: 'long', timeZone: 'Asia/Shanghai' }).format(new Date(value))
}

function formatTime(value: string | null | undefined): string {
  if (!value) return '—'
  return new Intl.DateTimeFormat('zh-CN', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Shanghai' }).format(new Date(value))
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

function channelLabel(type: V1AuthChannelType): string {
  return { phone: '手机号', email: '邮箱', wechat: '微信' }[type]
}

function toggleSidebar(event: Event): void {
  preferences.setSidebarCollapsed((event.target as HTMLInputElement).checked)
}

function openTaskCenter(): void {
  window.dispatchEvent(new CustomEvent('vm-v1:open-tasks'))
}

async function saveProfile(): Promise<void> {
  const result = account.updateProfile({ nickname: nicknameDraft.value })
  if (result.status === 'failed') ElMessage.warning(result.reason)
  else ElMessage.success('账户昵称已保存（合成）')
}

function onAvatarChange(event: Event): void {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (!file) return
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    ElMessage.warning('仅支持 JPG/PNG/WebP')
    return
  }
  const reader = new FileReader()
  reader.onload = () => {
    const image = new Image()
    image.onload = () => {
      const canvas = document.createElement('canvas')
      canvas.width = 256
      canvas.height = 256
      const context = canvas.getContext('2d')
      if (!context) return
      const size = Math.min(image.width, image.height)
      context.drawImage(image, (image.width - size) / 2, (image.height - size) / 2, size, size, 0, 0, 256, 256)
      account.updateProfile({ avatarDataUrl: canvas.toDataURL('image/png') })
      ElMessage.success('头像已方形裁剪并保存（本地合成）')
    }
    image.src = String(reader.result)
  }
  reader.readAsDataURL(file)
}

function resetAvatar(): void {
  account.updateProfile({ avatarDataUrl: null })
  ElMessage.success('头像已重置为默认')
}

function revokeSession(sessionId: string): void {
  account.revokeSession(sessionId)
  ElMessage.success('已撤销该模拟会话')
}

async function revokeOthers(): Promise<void> {
  const confirmed = await ElMessageBox.confirm('撤销当前账户的其他全部模拟会话？', '撤销其他会话', {
    confirmButtonText: '撤销其他会话',
    cancelButtonText: '取消',
  }).catch(() => false)
  if (!confirmed) return
  account.revokeOtherSessions()
  ElMessage.success('已撤销其他会话，当前会话保留')
}

async function logout(): Promise<void> {
  const confirmed = await ElMessageBox.confirm('退出当前合成账户？未保存的表单不会保留。', '退出登录', {
    confirmButtonText: '退出',
    cancelButtonText: '取消',
  }).catch(() => false)
  if (!confirmed) return
  account.logout()
}

function resetSecurity(): void {
  Object.assign(security, {
    action: '', token: '', password: '', reauthChannel: account.channels[0]?.type ?? 'phone', reauthCode: '',
    reauthRequest: null, bindType: 'email', bindIdentifier: '', bindCode: '', bindRequest: null,
    unbindType: account.channels[0]?.type ?? 'phone', oldPassword: '', newPassword: '', confirmPassword: '',
    confirmText: '', error: '',
  })
}

function openSecurity(action: 'bind' | 'unbind' | 'password' | 'delete', type?: V1AuthChannelType): void {
  resetSecurity()
  security.action = action
  if (type) security.unbindType = type
  securityOpen.value = true
}

async function reauthenticatePassword(): Promise<void> {
  const result = await account.reauthenticateWithPassword(security.password)
  if (result.status === 'failed') security.error = result.reason
  else security.token = result.token
}

function requestReauthCode(): void {
  const result = account.requestVerification(security.reauthChannel, account.channels.find((item) => item.type === security.reauthChannel)?.identifier ?? '', 'reauth')
  if (result.status === 'failed') {
    security.error = result.reason
    return
  }
  security.reauthRequest = { fixtureCode: result.fixtureCode, requestId: result.request.id }
  security.reauthCode = result.fixtureCode
}

function reauthenticateChannel(): void {
  if (!security.reauthRequest) {
    security.error = '请先获取模拟验证码'
    return
  }
  const result = account.reauthenticateWithChannel({ requestId: security.reauthRequest.requestId, code: security.reauthCode })
  if (result.status === 'failed') security.error = result.reason
  else security.token = result.token
}

function requestBindCode(): void {
  if (!security.bindIdentifier.trim()) {
    security.error = '请输入新渠道标识'
    return
  }
  const result = account.requestVerification(security.bindType, security.bindIdentifier, 'bind')
  if (result.status === 'failed') {
    security.error = result.reason
    return
  }
  security.bindRequest = { fixtureCode: result.fixtureCode, requestId: result.request.id }
  security.bindCode = result.fixtureCode
}

function submitBind(): void {
  if (!security.bindRequest) {
    security.error = '请先获取绑定验证码'
    return
  }
  const result = account.bindChannel({ token: security.token, requestId: security.bindRequest.requestId, code: security.bindCode })
  if (result.status === 'failed') security.error = result.reason
  else if (result.status === 'success') {
    ElMessage.success(result.reason ?? '渠道已绑定')
    securityOpen.value = false
  }
}

function submitUnbind(): void {
  const result = account.unbindChannel({ token: security.token, type: security.unbindType })
  if (result.status === 'failed') security.error = result.reason
  else if (result.status === 'success') {
    ElMessage.success(result.reason ?? '渠道已解绑')
    securityOpen.value = false
  }
}

async function submitPassword(): Promise<void> {
  if (security.newPassword !== security.confirmPassword) {
    security.error = '两次新密码不一致'
    return
  }
  const result = account.currentAccount?.passwordHash
    ? await account.changePassword({ token: security.token, oldPassword: security.oldPassword, newPassword: security.newPassword })
    : await account.setPassword({ token: security.token, newPassword: security.newPassword })
  if (result.status === 'failed') security.error = result.reason
  else if (result.status === 'success') {
    ElMessage.success(result.reason ?? '密码已保存')
    securityOpen.value = false
  }
}

function submitDelete(): void {
  const result = account.deleteCurrentAccount({ token: security.token, confirmation: security.confirmText })
  if (result.status === 'failed') security.error = result.reason
  else if (result.status === 'success') {
    ElMessage.success(result.reason ?? '账户已注销')
    window.location.assign('/v1/welcome')
  }
}

async function saveVocabulary(): Promise<void> {
  await settings.setBilingualMode(vocabularyDraft.bilingualMode)
}

function retrySave(): void {
  void settings.retryLastSave()
}

function updateExtraction(key: keyof V1ExtractionConfig, event: Event): void {
  void settings.setDefaultExtractionConfig({ [key]: (event.target as HTMLInputElement).checked })
}

function updateReading(key: 'fontSize' | 'lineHeight' | 'width', event: Event): void {
  documents.updateReadingPrefs({ [key]: Number((event.target as HTMLInputElement).value) }, 'text')
}

function updatePdfZoom(event: Event): void {
  const value = (event.target as HTMLSelectElement).value
  documents.setDevicePrefs({ pdfZoom: value === 'fit-width' || value === 'fit-page' ? value : Number(value) })
}

function updateDevice(key: 'candidatePanelWidth', event: Event): void {
  documents.setDevicePrefs({ [key]: Number((event.target as HTMLInputElement).value) })
}

function updateDeviceToggle(key: 'candidatePanelOpen' | 'highlightEnabled', event: Event): void {
  documents.setDevicePrefs({ [key]: (event.target as HTMLInputElement).checked })
}

function onQuantityModeChange(): void {
  if (quantityMode.value === 'custom') {
    customQuantity.value = learning.preferences.defaultQuantity > 0 ? learning.preferences.defaultQuantity : 20
    return
  }
  saveLearning()
}

function saveLearning(): void {
  learningSaveError.value = ''
  if (learningDraft.dailyGoal < 1 || learningDraft.dailyGoal > 200) {
    learningSaveError.value = '每日目标需在 1–200 之间'
    return
  }
  if (simulateLearningFailure.value) {
    simulateLearningFailure.value = false
    learningSaveError.value = '模拟学习设置保存失败，输入已保留；请重试'
    return
  }
  let defaultQuantity = Number(quantityMode.value === 'custom' ? customQuantity.value : quantityMode.value)
  if (quantityMode.value === 'all') defaultQuantity = 0
  if (quantityMode.value === 'custom' && (!Number.isFinite(defaultQuantity) || defaultQuantity < 1)) {
    learningSaveError.value = '自定义数量至少为 1'
    return
  }
  learning.updatePreferences({
    dailyGoalEnabled: learningDraft.dailyGoalEnabled,
    dailyGoal: Math.max(1, Math.min(200, Math.round(learningDraft.dailyGoal))),
    autoPlay: learningDraft.autoPlay,
    timezone: learningDraft.timezone,
    defaultQuantity,
  })
  ElMessage.success('学习偏好已即时保存到当前账户')
}

async function resetCategoryConfirm(value: V1SettingsCategory): Promise<void> {
  const confirmed = await ElMessageBox.confirm('恢复该分类的普通偏好默认？不会修改业务数据、账户资料、密码、渠道或会话。', '恢复默认', {
    confirmButtonText: '恢复',
    cancelButtonText: '取消',
  }).catch(() => false)
  if (!confirmed) return
  await settings.resetCategory(value)
  if (value === 'learning') {
    const prefs = learning.preferences
    learningDraft.dailyGoalEnabled = prefs.dailyGoalEnabled
    learningDraft.dailyGoal = prefs.dailyGoal
    learningDraft.autoPlay = prefs.autoPlay
    learningDraft.timezone = prefs.timezone
    quantityMode.value = '20'
  }
  ElMessage.success('该分类普通偏好已恢复默认')
}

async function resetAllConfirm(): Promise<void> {
  const confirmed = await ElMessageBox.confirm('恢复全部普通偏好默认？不修改业务数据、账户资料、密码、渠道或会话。', '恢复全部普通偏好', {
    confirmButtonText: '全部恢复',
    cancelButtonText: '取消',
    type: 'warning',
  }).catch(() => false)
  if (!confirmed) return
  await settings.resetAllOrdinary()
  const prefs = learning.preferences
  learningDraft.dailyGoalEnabled = prefs.dailyGoalEnabled
  learningDraft.dailyGoal = prefs.dailyGoal
  learningDraft.autoPlay = prefs.autoPlay
  learningDraft.timezone = prefs.timezone
  quantityMode.value = '20'
  ElMessage.success('普通偏好已恢复默认（不含账户资料/业务/会话）')
}

void tasks
</script>
