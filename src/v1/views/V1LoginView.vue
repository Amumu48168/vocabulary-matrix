<template>
  <div class="v1-public-page v1-auth-page">
    <header class="v1-public-nav">
      <RouterLink to="/v1/welcome" class="v1-public-brand">
        <span class="v1-brand-mark">VM</span>
        <span><strong>Vocabulary Matrix</strong><small>V1 原型 · 模拟认证</small></span>
      </RouterLink>
      <RouterLink to="/v1/welcome" class="v1-text-button">返回介绍</RouterLink>
    </header>

    <main class="v1-auth-main">
      <section class="v1-auth-intro">
        <span class="v1-welcome-kicker">统一账户</span>
        <h1>登录或创建合成账户</h1>
        <p>手机、邮箱、微信三个渠道平等；验证码与授权均为测试夹具，不发送真实消息、不采集真实凭据。</p>
        <ul>
          <li>同一渠道进入同一稳定用户 ID。</li>
          <li>新账户是真正空态，不注入演示数据。</li>
          <li>密码仅保存模拟哈希，不保存明文。</li>
        </ul>
      </section>

      <section class="v1-auth-card" aria-label="登录与注册">
        <h1 class="v1-auth-title">登录 / 注册</h1>
        <p class="v1-auth-subtitle">仅使用合成身份。请勿输入真实手机号、邮箱或密码。</p>
        <div v-if="account.isAuthenticated" class="v1-auth-current">
          <h2>当前已登录</h2>
          <p>{{ account.currentAccount?.nickname }} · {{ account.currentAccount?.id }}</p>
          <button type="button" class="v1-button v1-button--primary" @click="continueCurrent">继续使用</button>
          <button type="button" class="v1-button v1-button--secondary" @click="account.logout()">退出并切换账户</button>
        </div>

        <template v-else>
          <div v-if="account.sessionNotice || route.query.reason" class="v1-auth-notice">
            {{ account.sessionNotice || (route.query.reason === 'expired' ? '会话已过期，请重新认证' : '请重新登录') }}
          </div>
          <div v-if="resetMode" class="v1-auth-block">
            <h2>找回 / 重置密码</h2>
            <p class="v1-form-hint">通过已绑定渠道重新认证；成功后撤销全部会话并重新登录。</p>
            <label class="v1-form-row"><span>渠道</span>
              <select v-model="resetChannel">
                <option value="phone">手机号</option>
                <option value="email">邮箱</option>
                <option value="wechat">微信（模拟）</option>
              </select>
            </label>
            <label class="v1-form-row"><span>标识</span><input v-model="resetIdentifier" placeholder="已绑定的手机/邮箱/模拟微信标识" /></label>
            <button type="button" class="v1-button v1-button--secondary" @click="requestResetCode">获取模拟验证码</button>
            <p v-if="resetRequest" class="v1-form-hint">测试夹具：{{ resetRequest.fixtureCode }} · 5 分钟内有效</p>
            <label class="v1-form-row"><span>验证码</span><input v-model="resetCode" inputmode="numeric" maxlength="6" /></label>
            <label class="v1-form-row"><span>新密码</span><input v-model="resetPasswordValue" type="password" placeholder="至少 8 位（模拟密码）" /></label>
            <div class="v1-auth-actions">
              <button type="button" class="v1-button v1-button--primary" @click="submitReset">重置并撤销会话</button>
              <button type="button" class="v1-text-button" @click="resetMode = false">返回登录</button>
            </div>
          </div>

          <template v-else>
            <div class="v1-auth-tabs" role="tablist" aria-label="登录渠道">
              <button type="button" role="tab" :aria-selected="channel === 'email'" :class="{ active: channel === 'email' }" @click="channel = 'email'">邮箱</button>
              <button type="button" role="tab" :aria-selected="channel === 'phone'" :class="{ active: channel === 'phone' }" @click="channel = 'phone'">手机号</button>
              <button type="button" role="tab" :aria-selected="channel === 'wechat'" :class="{ active: channel === 'wechat' }" @click="channel = 'wechat'">微信</button>
            </div>

            <div v-if="channel === 'wechat'" class="v1-auth-wechat">
              <div class="v1-wechat-qr" aria-label="模拟微信二维码">
                <span v-for="index in 49" :key="index" :class="{ filled: (index * 7 + 3) % 5 < 2 }"></span>
              </div>
              <p>模拟微信网页扫码 / 授权</p>
              <code>{{ account.wechatDemoIdentifier() }}</code>
              <button type="button" class="v1-button v1-button--primary" @click="submitWechat">模拟扫码并授权</button>
              <span class="v1-form-hint">不会连接真实微信，不保存真实 openid 或令牌。</span>
            </div>

            <div v-else class="v1-auth-form">
              <label class="v1-form-row">
                <span>{{ channel === 'phone' ? '手机号' : '邮箱' }}</span>
                <input v-model="identifier" :type="channel === 'email' ? 'email' : 'tel'" :placeholder="identifierPlaceholder" autocomplete="username" />
              </label>
              <div class="v1-auth-method">
                <button type="button" :class="{ active: authMethod === 'code' }" @click="authMethod = 'code'">验证码</button>
                <button type="button" :class="{ active: authMethod === 'password' }" @click="authMethod = 'password'">密码</button>
              </div>
              <template v-if="authMethod === 'code'">
                <div class="v1-auth-code-row">
                  <input v-model="code" inputmode="numeric" maxlength="6" placeholder="6 位模拟验证码" />
                  <button type="button" class="v1-button v1-button--secondary" @click="requestLoginCode">获取模拟验证码</button>
                </div>
                <p v-if="loginRequest" class="v1-form-hint">测试夹具：{{ loginRequest.fixtureCode }} · 不发送真实短信/邮件</p>
              </template>
              <label v-else class="v1-form-row">
                <span>密码</span>
                <input v-model="password" type="password" placeholder="模拟密码（非真实凭据）" autocomplete="current-password" />
              </label>
              <label class="v1-auth-remember"><input v-model="remember" type="checkbox" /> 记住 30 天；否则会话默认 7 天</label>
              <button type="button" class="v1-button v1-button--primary v1-auth-submit" @click="submitLogin">
                {{ authMethod === 'code' ? '验证码登录 / 注册' : '密码登录' }}
              </button>
              <p class="v1-form-hint">未注册渠道会先验证，再选择新建账户或绑定已有账户。</p>
            </div>

            <div v-if="unbound" class="v1-auth-block v1-auth-unbound">
              <h2>该渠道尚未绑定账户</h2>
              <p class="v1-form-hint">验证已完成但没有找到账户。不会按昵称/头像自动合并。</p>
              <label class="v1-form-row"><span>新账户昵称</span><input v-model="newNickname" maxlength="20" /></label>
              <button type="button" class="v1-button v1-button--primary" @click="createFromUnbound">创建全新空账户</button>
              <details class="v1-auth-bind">
                <summary>改为绑定已有账户</summary>
                <label class="v1-form-row"><span>目标账户</span>
                  <select v-model="bindTargetId">
                    <option value="">选择已有合成账户</option>
                    <option v-for="item in account.availableAccountsForBinding()" :key="item.id" :value="item.id">{{ item.nickname }} · {{ item.id }}</option>
                  </select>
                </label>
                <label class="v1-form-row"><span>目标账户密码（如已设置）</span><input v-model="bindPassword" type="password" placeholder="需目标账户已设置密码" /></label>
                <button type="button" class="v1-button v1-button--secondary" @click="bindToExisting">用密码验证并绑定</button>
                <div class="v1-auth-proof">
                  <p class="v1-form-hint">目标账户无密码时，用其任一已绑定渠道重新验证：</p>
                  <label class="v1-form-row"><span>目标渠道</span>
                    <select v-model="bindProofType">
                      <option value="">选择渠道</option>
                      <option v-for="channel in bindTargetChannels" :key="channel.type" :value="channel.type">{{ channelLabel(channel.type) }} · {{ account.maskIdentifier(channel.identifier) }}</option>
                    </select>
                  </label>
                  <button type="button" class="v1-button v1-button--ghost" @click="requestBindProofCode">获取目标渠道验证码</button>
                  <p v-if="bindProofRequest" class="v1-form-hint">目标验证夹具：{{ bindProofRequest.fixtureCode }}</p>
                  <label class="v1-form-row"><span>目标验证码</span><input v-model="bindProofCode" maxlength="6" /></label>
                  <button type="button" class="v1-button v1-button--secondary" @click="bindToExistingWithChannel">用渠道验证并绑定</button>
                </div>
              </details>
              <button type="button" class="v1-text-button" @click="unbound = null">取消</button>
            </div>

            <div class="v1-auth-links">
              <button type="button" class="v1-text-button" @click="startReset">找回密码</button>
              <RouterLink to="/v1/welcome" class="v1-text-button">了解产品</RouterLink>
            </div>
          </template>
        </template>
      </section>
    </main>

    <footer class="v1-public-footer">
      <span>模拟认证 · 不连接微信/短信/邮箱 · 不保存明文密码</span>
      <span>会话与账户隔离为前端原型，不是服务端安全边界</span>
    </footer>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage } from 'element-plus'
import { useV1AccountStore } from '@/v1/account/store'
import type { V1AccountOperationResult, V1AuthChannelType, V1VerificationRequest } from '@/v1/account/types'

const account = useV1AccountStore()
const route = useRoute()
const channel = ref<'wechat' | 'phone' | 'email'>('email')
const authMethod = ref<'code' | 'password'>('code')
const identifier = ref('')
const code = ref('')
const password = ref('')
const remember = ref(false)
const loginRequest = ref<null | { fixtureCode: string; request: V1VerificationRequest }>(null)
const resetMode = ref(false)
const resetChannel = ref<V1AuthChannelType>('phone')
const resetIdentifier = ref('')
const resetCode = ref('')
const resetPasswordValue = ref('')
const resetRequest = ref<null | { fixtureCode: string; request: V1VerificationRequest }>(null)
const unbound = ref<null | { requestId: string; type: V1AuthChannelType; identifier: string; code: string }>(null)
const newNickname = ref('')
const bindTargetId = ref('')
const bindPassword = ref('')
const bindProofType = ref<V1AuthChannelType | ''>('')
const bindProofCode = ref('')
const bindProofRequest = ref<null | { fixtureCode: string; requestId: string }>(null)
const bindTargetChannels = computed(() => account.targetChannelsForBinding(bindTargetId.value))

const identifierPlaceholder = computed(() =>
  channel.value === 'phone' ? '例如：13800000000（合成号码）' : '例如：fixture@example.test（合成邮箱）',
)

onMounted(() => {
  account.initialize()
  const mode = String(route.query.mode ?? '')
  if (mode === 'wechat') channel.value = 'wechat'
  if (mode === 'email') channel.value = 'email'
  if (!unbound.value) newNickname.value = `新用户${Math.floor(Math.random() * 900 + 100)}`
})

function redirectTarget(accountId: string): string {
  const expected = typeof route.query.expected === 'string' ? route.query.expected : ''
  const redirect = typeof route.query.redirect === 'string' && route.query.redirect.startsWith('/v1/')
    ? route.query.redirect
    : '/v1/home'
  if (expected && expected !== accountId) return '/v1/home'
  if (redirect.startsWith('/v1/login') || redirect.startsWith('/v1/welcome')) return '/v1/home'
  return redirect
}

function finish(accountId: string): void {
  ElMessage.success('模拟登录成功，正在加载该账户隔离数据')
  window.location.assign(redirectTarget(accountId))
}

function continueCurrent(): void {
  window.location.assign('/v1/home')
}

function channelLabel(type: V1AuthChannelType): string {
  return { phone: '手机号', email: '邮箱', wechat: '微信' }[type]
}

function requestLoginCode(): void {
  if (channel.value === 'wechat') return
  const result = account.requestVerification(channel.value, identifier.value, 'login')
  if (result.status === 'failed') {
    ElMessage.warning(result.reason)
    return
  }
  loginRequest.value = { fixtureCode: result.fixtureCode, request: result.request }
  code.value = result.fixtureCode
}

function showUnbound(type: V1AuthChannelType, requestId: string, identifierValue: string, codeValue: string): void {
  unbound.value = { requestId, type, identifier: identifierValue, code: codeValue }
  if (!newNickname.value) newNickname.value = `新用户${Math.floor(Math.random() * 900 + 100)}`
}

function applyLoginResult(result: V1AccountOperationResult): void {
  if (result.status === 'success' && result.accountId) {
    finish(result.accountId)
    return
  }
  if (result.status === 'unbound' && unbound.value === null) {
    showUnbound(
      channel.value === 'wechat' ? 'wechat' : channel.value,
      result.ticketId,
      channel.value === 'wechat' ? account.wechatDemoIdentifier() : identifier.value,
      code.value || MOCK_FALLBACK_CODE,
    )
    return
  }
  if (result.status === 'failed') ElMessage.warning(result.reason)
}

const MOCK_FALLBACK_CODE = '246810'

function submitLogin(): void {
  if (channel.value === 'wechat') {
    submitWechat()
    return
  }
  if (authMethod.value === 'password') {
    if (!identifier.value.trim() || !password.value) {
      ElMessage.warning('请输入合成渠道标识和模拟密码')
      return
    }
    void account.loginWithPassword({
      type: channel.value,
      identifier: identifier.value,
      password: password.value,
      remember: remember.value,
    }).then((result) => applyLoginResult(result))
    return
  }
  if (!identifier.value.trim()) {
    ElMessage.warning(`请输入${channel.value === 'phone' ? '手机号' : '邮箱'}`)
    return
  }
  if (!loginRequest.value) {
    ElMessage.warning('请先获取模拟验证码')
    return
  }
  applyLoginResult(account.loginWithCode({ requestId: loginRequest.value.request.id, code: code.value, remember: remember.value }))
}

function submitWechat(): void {
  const result = account.simulateWechatLogin(remember.value)
  if (result.status === 'unbound' && result.ticketId) {
    showUnbound('wechat', result.ticketId, account.wechatDemoIdentifier(), MOCK_FALLBACK_CODE)
    return
  }
  applyLoginResult(result)
}

function createFromUnbound(): void {
  if (!unbound.value) return
  const result = account.registerWithVerifiedChannel({
    requestId: unbound.value.requestId,
    code: unbound.value.code,
    nickname: newNickname.value,
    remember: remember.value,
  })
  if (result.status === 'success' && result.accountId) {
    finish(result.accountId)
    return
  }
  if (result.status === 'failed') ElMessage.warning(result.reason)
}

function bindToExisting(): void {
  if (!unbound.value) return
  if (!bindTargetId.value || !bindPassword.value) {
    ElMessage.warning('请选择已有账户并输入其模拟密码')
    return
  }
  void account.bindUnboundToExisting({
    requestId: unbound.value.requestId,
    code: unbound.value.code,
    targetAccountId: bindTargetId.value,
    password: bindPassword.value,
    remember: remember.value,
  }).then((result) => {
    if (result.status === 'success' && result.accountId) finish(result.accountId)
    else if (result.status === 'failed') ElMessage.warning(result.reason)
  })
}

function requestBindProofCode(): void {
  if (!bindProofType.value) {
    ElMessage.warning('请选择目标账户渠道')
    return
  }
  const channel = bindTargetChannels.value.find((item) => item.type === bindProofType.value)
  if (!channel) {
    ElMessage.warning('目标账户渠道不存在')
    return
  }
  const result = account.requestVerification(channel.type, channel.identifier, 'reauth')
  if (result.status === 'failed') {
    ElMessage.warning(result.reason)
    return
  }
  bindProofRequest.value = { fixtureCode: result.fixtureCode, requestId: result.request.id }
  bindProofCode.value = result.fixtureCode
}

function bindToExistingWithChannel(): void {
  if (!unbound.value || !bindTargetId.value || !bindProofType.value || !bindProofRequest.value) {
    ElMessage.warning('请选择目标账户、渠道并获取验证码')
    return
  }
  void account.bindUnboundToExistingWithChannel({
    requestId: unbound.value.requestId,
    code: unbound.value.code,
    targetAccountId: bindTargetId.value,
    proofType: bindProofType.value,
    proofRequestId: bindProofRequest.value.requestId,
    proofCode: bindProofCode.value,
    remember: remember.value,
  }).then((result) => {
    if (result.status === 'success' && result.accountId) finish(result.accountId)
    else if (result.status === 'failed') ElMessage.warning(result.reason)
  })
}

function startReset(): void {
  resetMode.value = true
  resetChannel.value = channel.value === 'wechat' ? 'phone' : channel.value
  resetIdentifier.value = identifier.value
}

function requestResetCode(): void {
  if (!resetIdentifier.value.trim()) {
    ElMessage.warning('请输入已绑定的渠道标识')
    return
  }
  const result = account.requestVerification(resetChannel.value, resetIdentifier.value, 'reset')
  if (result.status === 'failed') {
    ElMessage.warning(result.reason)
    return
  }
  resetRequest.value = { fixtureCode: result.fixtureCode, request: result.request }
  resetCode.value = result.fixtureCode
}

function submitReset(): void {
  if (!resetRequest.value) {
    ElMessage.warning('请先获取模拟验证码')
    return
  }
  void account.resetPassword({
    requestId: resetRequest.value.request.id,
    code: resetCode.value,
    newPassword: resetPasswordValue.value,
  }).then((result) => {
    if (result.status === 'success') {
      resetMode.value = false
      loginRequest.value = null
      resetPasswordValue.value = ''
      ElMessage.success(result.reason ?? '密码已重置')
    } else if (result.status === 'failed') {
      ElMessage.warning(result.reason)
    }
  })
}

void channelLabel
import { useV1PublicTheme } from '@/v1/composables/useV1PublicTheme'

useV1PublicTheme()
</script>
