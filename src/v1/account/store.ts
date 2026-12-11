import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { makeUniqueId } from '@/v1/utils/id'
import { accountIsSeeded, setAccountSeeded, setActiveAccountId } from './context'
import {
  MOCK_VERIFICATION_CODE,
  activateDevFixtureAccount,
  appendNotification,
  checkVerificationCode,
  clearCurrentSession,
  clearDevFixtureOptout,
  consumeVerificationRequest,
  createEmptyAccount,
  createSession,
  createVerificationRequest,
  devFixtureOptedOut,
  findAccountByChannel,
  getAccount,
  getCurrentSessionId,
  hashPassword,
  markDevFixtureOptout,
  peekSession,
  purgeAccountStorage,
  readAccounts,
  readSessions,
  removeAccountSessions,
  resetVerificationRateLimitForTests,
  sessionsForAccount,
  setCurrentSessionId,
  touchCurrentSession,
  updateAccount,
  validChannelIdentifier,
  validNickname,
  writeSessions,
  type PeekSessionResult,
} from './service'
import type {
  V1Account,
  V1AccountChannel,
  V1AccountOperationResult,
  V1AccountSession,
  V1AuthChannelType,
  V1VerificationRequest,
} from './types'

interface ReauthState {
  token: string
  accountId: string
  expiresAt: number
}

interface VerificationDisplay {
  request: V1VerificationRequest
  fixtureCode: string
}

export const useV1AccountStore = defineStore('v1-account', () => {
  const accounts = ref<V1Account[]>(readAccounts())
  const sessions = ref<V1AccountSession[]>(readSessions())
  const currentAccount = ref<V1Account | null>(null)
  const currentSession = ref<V1AccountSession | null>(null)
  const initialized = ref(false)
  const reauth = ref<ReauthState | null>(null)
  const lastVerification = ref<VerificationDisplay | null>(null)
  const sessionNotice = ref('')

  const isAuthenticated = computed(() => Boolean(currentAccount.value && currentSession.value))
  const channels = computed(() => currentAccount.value?.channels ?? [])
  const canUnbind = computed(() => {
    const account = currentAccount.value
    if (!account) return false
    return account.channels.length > 1 || Boolean(account.passwordHash)
  })
  const reauthValid = computed(
    () => Boolean(reauth.value && reauth.value.accountId === currentAccount.value?.id && reauth.value.expiresAt > Date.now()),
  )

  function refresh(): void {
    accounts.value = readAccounts()
    sessions.value = readSessions()
    const peek = peekSession()
    if (peek.status === 'valid') {
      currentAccount.value = peek.account
      currentSession.value = peek.session
      setActiveAccountId(peek.account.id)
    } else {
      currentAccount.value = null
      currentSession.value = null
    }
  }

  function useFixtureForTests(): string {
    const fixture = activateDevFixtureAccount()
    refresh()
    return fixture.id
  }

  function initialize(): void {
    if (initialized.value) return
    initialized.value = true
    refresh()
  }

  function accountSessions(accountId = currentAccount.value?.id): V1AccountSession[] {
    if (!accountId) return []
    return sessions.value
      .filter((session) => session.accountId === accountId)
      .sort((a, b) => new Date(b.lastActiveAt).getTime() - new Date(a.lastActiveAt).getTime())
  }

  function ensureSessionAlive(): PeekSessionResult {
    const peek = peekSession()
    if (peek.status !== 'valid') {
      currentAccount.value = null
      currentSession.value = null
      if (peek.status === 'expired') {
        clearCurrentSession()
        sessionNotice.value = '会话已过期，请重新认证'
      } else if (peek.status === 'revoked') {
        clearCurrentSession()
        sessionNotice.value = '会话已撤销，请重新登录'
      }
      return peek
    }
    currentAccount.value = peek.account
    currentSession.value = peek.session
    setActiveAccountId(peek.account.id)
    return peek
  }

  function requestVerification(
    type: V1AuthChannelType,
    identifier: string,
    purpose: V1VerificationRequest['purpose'],
  ): { status: 'success'; request: V1VerificationRequest; fixtureCode: string } | { status: 'failed'; reason: string } {
    if (!identifier.trim()) return { status: 'failed', reason: '请输入手机号、邮箱或模拟微信标识' }
    if (!validChannelIdentifier(type, identifier)) {
      return { status: 'failed', reason: type === 'phone' ? '请输入 11 位合成手机号' : type === 'email' ? '请输入合法合成邮箱' : '微信模拟标识需 3–64 位字母/数字/下划线' }
    }
    const result = createVerificationRequest(type, identifier, purpose)
    if (result.status === 'rate-limited') return { status: 'failed', reason: result.reason }
    lastVerification.value = { request: result.request, fixtureCode: MOCK_VERIFICATION_CODE }
    return { status: 'success', request: result.request, fixtureCode: MOCK_VERIFICATION_CODE }
  }

  function applySession(accountId: string, remember: boolean): void {
    clearDevFixtureOptout()
    const session = createSession(accountId, remember)
    currentAccount.value = getAccount(accountId) ?? null
    currentSession.value = session
    sessions.value = readSessions()
    setActiveAccountId(accountId)
    if (currentAccount.value && !accountIsSeeded(accountId)) setAccountSeeded(accountId, false)
    sessionNotice.value = ''
  }

  function loginWithCode(input: {
    requestId: string
    code: string
    remember: boolean
  }): V1AccountOperationResult & { ticketId?: string } {
    const verified = checkVerificationCode(input.requestId, input.code)
    if (verified.status !== 'success') return { status: 'failed', reason: verified.reason }
    const account = findAccountByChannel(verified.request.type, verified.request.identifier)
    if (!account) {
      return { status: 'unbound', ticketId: input.requestId, accountExists: false }
    }
    consumeVerificationRequest(input.requestId)
    applySession(account.id, input.remember)
    return { status: 'success', accountId: account.id, reason: '登录成功（模拟）' }
  }

  async function loginWithPassword(input: {
    type: 'phone' | 'email'
    identifier: string
    password: string
    remember: boolean
  }): Promise<V1AccountOperationResult> {
    const account = findAccountByChannel(input.type, input.identifier)
    if (!account) return { status: 'failed', reason: '渠道未注册；请先用验证码登录或注册' }
    if (!account.passwordHash) return { status: 'failed', reason: '该账户尚未设置密码' }
    const hash = await hashPassword(account.id, input.password)
    if (hash !== account.passwordHash) return { status: 'failed', reason: '模拟密码错误' }
    applySession(account.id, input.remember)
    return { status: 'success', accountId: account.id, reason: '登录成功（模拟）' }
  }

  function wechatDemoIdentifier(): string {
    return 'wx_fixture_demo'
  }

  function simulateWechatLogin(remember: boolean): V1AccountOperationResult & { ticketId?: string } {
    const identifier = wechatDemoIdentifier()
    const account = findAccountByChannel('wechat', identifier)
    if (account) {
      applySession(account.id, remember)
      return { status: 'success', accountId: account.id, reason: '模拟微信授权登录成功' }
    }
    const verification = createVerificationRequest('wechat', identifier, 'login')
    if (verification.status === 'rate-limited') {
      return { status: 'failed', reason: verification.reason }
    }
    lastVerification.value = { request: verification.request, fixtureCode: MOCK_VERIFICATION_CODE }
    return { status: 'unbound', ticketId: verification.request.id, accountExists: false }
  }

  function registerWithVerifiedChannel(input: {
    requestId: string
    code: string
    nickname: string
    remember: boolean
  }): V1AccountOperationResult {
    const verified = checkVerificationCode(input.requestId, input.code)
    if (verified.status !== 'success') return { status: 'failed', reason: verified.reason }
    if (findAccountByChannel(verified.request.type, verified.request.identifier)) {
      return { status: 'failed', reason: '该渠道已经绑定账户，请直接登录' }
    }
    if (!validNickname(input.nickname)) return { status: 'failed', reason: '昵称需为 2–20 位中文、英文、数字或下划线' }
    const channel: V1AccountChannel = {
      type: verified.request.type,
      identifier: verified.request.identifier,
      verifiedAt: new Date().toISOString(),
    }
    const account = createEmptyAccount({ nickname: input.nickname, channel })
    consumeVerificationRequest(input.requestId)
    applySession(account.id, input.remember)
    return { status: 'success', accountId: account.id, reason: '已创建全新空账户' }
  }

  async function bindUnboundToExisting(input: {
    requestId: string
    code: string
    targetAccountId: string
    password: string
    remember: boolean
  }): Promise<V1AccountOperationResult> {
    const verified = checkVerificationCode(input.requestId, input.code)
    if (verified.status !== 'success') return { status: 'failed', reason: verified.reason }
    if (findAccountByChannel(verified.request.type, verified.request.identifier)) {
      return { status: 'failed', reason: '该渠道已被占用，不能绑定' }
    }
    const target = getAccount(input.targetAccountId)
    if (!target) return { status: 'failed', reason: '目标账户不存在' }
    if (!target.passwordHash) return { status: 'failed', reason: '目标账户未设置密码，需先用其已绑定渠道重新验证' }
    const hash = await hashPassword(target.id, input.password)
    if (hash !== target.passwordHash) return { status: 'failed', reason: '目标账户模拟密码验证失败' }
    const channel: V1AccountChannel = {
      type: verified.request.type,
      identifier: verified.request.identifier,
      verifiedAt: new Date().toISOString(),
    }
    updateAccount(target.id, {
      channels: [...target.channels, channel],
      notifications: [
        {
          id: makeUniqueId('v1-security'),
          kind: 'bind' as const,
          channel: '模拟安全通知',
          message: `已绑定 ${verified.request.type} 渠道（模拟，不发送真实消息）`,
          createdAt: new Date().toISOString(),
          simulated: true as const,
        },
        ...target.notifications,
      ].slice(0, 30),
    })
    consumeVerificationRequest(input.requestId)
    applySession(target.id, input.remember)
    refresh()
    return { status: 'success', accountId: target.id, reason: '渠道已绑定到已有账户' }
  }

  function targetChannelsForBinding(accountId: string): Array<{ type: V1AuthChannelType; identifier: string }> {
    const target = getAccount(accountId)
    return target?.channels.map((channel) => ({ type: channel.type, identifier: channel.identifier })) ?? []
  }

  async function bindUnboundToExistingWithChannel(input: {
    requestId: string
    code: string
    targetAccountId: string
    proofType: V1AuthChannelType
    proofRequestId: string
    proofCode: string
    remember: boolean
  }): Promise<V1AccountOperationResult> {
    const verified = checkVerificationCode(input.requestId, input.code)
    if (verified.status !== 'success') return { status: 'failed', reason: verified.reason }
    if (findAccountByChannel(verified.request.type, verified.request.identifier)) {
      return { status: 'failed', reason: '该渠道已被占用，不能绑定' }
    }
    const target = getAccount(input.targetAccountId)
    if (!target) return { status: 'failed', reason: '目标账户不存在' }
    const targetChannel = target.channels.find((channel) => channel.type === input.proofType)
    if (!targetChannel) return { status: 'failed', reason: '目标账户没有该验证渠道' }
    const proof = checkVerificationCode(input.proofRequestId, input.proofCode)
    if (proof.status !== 'success') return { status: 'failed', reason: proof.reason }
    if (
      proof.request.type !== targetChannel.type ||
      proof.request.identifier.toLowerCase() !== targetChannel.identifier.toLowerCase()
    ) {
      return { status: 'failed', reason: '目标账户渠道验证不匹配' }
    }
    updateAccount(target.id, {
      channels: [
        ...target.channels,
        { type: verified.request.type, identifier: verified.request.identifier, verifiedAt: new Date().toISOString() },
      ],
    })
    consumeVerificationRequest(input.requestId)
    consumeVerificationRequest(input.proofRequestId)
    applySession(target.id, input.remember)
    refresh()
    return { status: 'success', accountId: target.id, reason: '渠道已通过已有渠道验证绑定到账户' }
  }

  function requestSensitiveVerification(): string {
    const token = makeUniqueId('v1-reauth')
    if (!currentAccount.value) return ''
    reauth.value = {
      token,
      accountId: currentAccount.value.id,
      expiresAt: Date.now() + 5 * 60 * 1000,
    }
    return token
  }

  async function reauthenticateWithPassword(password: string): Promise<{ status: 'success'; token: string } | { status: 'failed'; reason: string }> {
    const account = currentAccount.value
    if (!account) return { status: 'failed', reason: '未登录' }
    if (!account.passwordHash) return { status: 'failed', reason: '该账户未设置密码，请使用已绑定渠道验证' }
    const hash = await hashPassword(account.id, password)
    if (hash !== account.passwordHash) return { status: 'failed', reason: '模拟密码验证失败' }
    return { status: 'success', token: requestSensitiveVerification() }
  }

  function reauthenticateWithChannel(input: {
    requestId: string
    code: string
  }): { status: 'success'; token: string } | { status: 'failed'; reason: string } {
    const account = currentAccount.value
    if (!account) return { status: 'failed', reason: '未登录' }
    const verified = checkVerificationCode(input.requestId, input.code)
    if (verified.status !== 'success') return { status: 'failed', reason: verified.reason }
    const bound = account.channels.some(
      (channel) =>
        channel.type === verified.request.type && channel.identifier.toLowerCase() === verified.request.identifier.toLowerCase(),
    )
    if (!bound) return { status: 'failed', reason: '验证渠道不属于当前账户' }
    consumeVerificationRequest(input.requestId)
    return { status: 'success', token: requestSensitiveVerification() }
  }

  function requireReauth(token: string | undefined): { ok: true } | { ok: false; reason: string } {
    if (!token || !reauth.value || reauth.value.token !== token) {
      return { ok: false, reason: '敏感操作需要重新验证身份' }
    }
    if (reauth.value.accountId !== currentAccount.value?.id) return { ok: false, reason: '重新验证账户不匹配' }
    if (reauth.value.expiresAt <= Date.now()) return { ok: false, reason: '重新验证已过期' }
    return { ok: true }
  }

  function notifySecurity(
    kind: 'password' | 'bind' | 'unbind' | 'reset',
    message: string,
  ): void {
    const account = currentAccount.value
    if (!account) return
    const hasEmail = account.channels.some((channel) => channel.type === 'email')
    const hasPhone = account.channels.some((channel) => channel.type === 'phone')
    const channel = hasEmail ? '邮箱（模拟）' : hasPhone ? '短信（模拟）' : '微信（无外部通知）'
    appendNotification(account.id, {
      kind,
      channel,
      message: `${message}；${channel}通知为模拟，不发送真实消息`,
    })
    refresh()
  }

  function updateProfile(input: { nickname?: string; avatarDataUrl?: string | null }): V1AccountOperationResult {
    const account = currentAccount.value
    if (!account) return { status: 'failed', reason: '未登录' }
    if (input.nickname !== undefined && !validNickname(input.nickname)) {
      return { status: 'failed', reason: '昵称需为 2–20 位中文、英文、数字或下划线' }
    }
    updateAccount(account.id, {
      nickname: input.nickname !== undefined ? input.nickname.trim() : account.nickname,
      avatarDataUrl: input.avatarDataUrl !== undefined ? input.avatarDataUrl : account.avatarDataUrl,
    })
    refresh()
    return { status: 'success' }
  }

  function bindChannel(input: {
    token: string
    requestId: string
    code: string
  }): V1AccountOperationResult {
    const auth = requireReauth(input.token)
    if (!auth.ok) return { status: 'failed', reason: auth.reason }
    const account = currentAccount.value
    if (!account) return { status: 'failed', reason: '未登录' }
    const verified = checkVerificationCode(input.requestId, input.code)
    if (verified.status !== 'success') return { status: 'failed', reason: verified.reason }
    if (findAccountByChannel(verified.request.type, verified.request.identifier)) {
      return { status: 'failed', reason: '该渠道已被占用，不能绑定' }
    }
    updateAccount(account.id, {
      channels: [
        ...account.channels,
        { type: verified.request.type, identifier: verified.request.identifier, verifiedAt: new Date().toISOString() },
      ],
    })
    consumeVerificationRequest(input.requestId)
    refresh()
    notifySecurity('bind', `已绑定 ${verified.request.type} 渠道`)
    return { status: 'success', reason: '渠道已绑定' }
  }

  function unbindChannel(input: {
    token: string
    type: V1AuthChannelType
  }): V1AccountOperationResult {
    const auth = requireReauth(input.token)
    if (!auth.ok) return { status: 'failed', reason: auth.reason }
    const account = currentAccount.value
    if (!account) return { status: 'failed', reason: '未登录' }
    const remainingChannels = account.channels.filter((channel) => channel.type !== input.type)
    if (!remainingChannels.length && !account.passwordHash) {
      return { status: 'failed', reason: '至少保留一种有效登录方式' }
    }
    updateAccount(account.id, { channels: remainingChannels })
    refresh()
    notifySecurity('unbind', `已解绑 ${input.type} 渠道`)
    return { status: 'success', reason: '渠道已解绑' }
  }

  async function changePassword(input: {
    token: string
    oldPassword: string
    newPassword: string
  }): Promise<V1AccountOperationResult> {
    const auth = requireReauth(input.token)
    if (!auth.ok) return { status: 'failed', reason: auth.reason }
    const account = currentAccount.value
    if (!account) return { status: 'failed', reason: '未登录' }
    if (!account.passwordHash) return { status: 'failed', reason: '账户尚未设置密码，请使用设置密码流程' }
    if (input.newPassword.length < 8) return { status: 'failed', reason: '模拟密码至少 8 位' }
    if (input.newPassword === input.oldPassword) return { status: 'failed', reason: '新密码不能与旧密码相同' }
    const oldHash = await hashPassword(account.id, input.oldPassword)
    if (oldHash !== account.passwordHash) return { status: 'failed', reason: '旧模拟密码错误' }
    const newHash = await hashPassword(account.id, input.newPassword)
    updateAccount(account.id, { passwordHash: newHash })
    const currentId = currentSession.value?.id
    writeSessions(readSessions().filter((session) => session.accountId !== account.id || session.id === currentId))
    refresh()
    notifySecurity('password', '密码已修改，其他会话已撤销')
    return { status: 'success', reason: '密码已修改；当前会话保留，其他会话已撤销' }
  }

  async function setPassword(input: {
    token: string
    newPassword: string
  }): Promise<V1AccountOperationResult> {
    const auth = requireReauth(input.token)
    if (!auth.ok) return { status: 'failed', reason: auth.reason }
    const account = currentAccount.value
    if (!account) return { status: 'failed', reason: '未登录' }
    if (account.passwordHash) return { status: 'failed', reason: '已设置密码，请使用修改密码' }
    if (input.newPassword.length < 8) return { status: 'failed', reason: '模拟密码至少 8 位' }
    updateAccount(account.id, { passwordHash: await hashPassword(account.id, input.newPassword) })
    refresh()
    notifySecurity('password', '已设置密码')
    return { status: 'success', reason: '密码已设置' }
  }

  async function resetPassword(input: {
    requestId: string
    code: string
    newPassword: string
  }): Promise<V1AccountOperationResult> {
    const verified = checkVerificationCode(input.requestId, input.code)
    if (verified.status !== 'success') return { status: 'failed', reason: verified.reason }
    const account = findAccountByChannel(verified.request.type, verified.request.identifier)
    if (!account) return { status: 'failed', reason: '该渠道未绑定账户' }
    if (input.newPassword.length < 8) return { status: 'failed', reason: '模拟密码至少 8 位' }
    const newHash = await hashPassword(account.id, input.newPassword)
    updateAccount(account.id, { passwordHash: newHash })
    consumeVerificationRequest(input.requestId)
    removeAccountSessions(account.id)
    currentAccount.value = null
    currentSession.value = null
    sessionNotice.value = '密码已重置，全部会话已撤销，请重新登录'
    return { status: 'success', reason: sessionNotice.value }
  }

  function revokeSession(sessionId: string): void {
    const account = currentAccount.value
    if (!account) return
    const target = sessions.value.find((session) => session.id === sessionId && session.accountId === account.id)
    if (!target) return
    if (sessionId === currentSession.value?.id) {
      logout(true)
      return
    }
    writeSessions(readSessions().filter((session) => session.id !== sessionId))
    refresh()
  }

  function revokeOtherSessions(): void {
    const account = currentAccount.value
    const currentId = currentSession.value?.id
    if (!account || !currentId) return
    writeSessions(readSessions().filter((session) => session.accountId !== account.id || session.id === currentId))
    refresh()
  }

  function logout(reload = true): void {
    clearCurrentSession()
    currentAccount.value = null
    currentSession.value = null
    sessions.value = readSessions()
    reauth.value = null
    markDevFixtureOptout()
    if (reload) window.location.assign('/v1/login')
  }

  function deleteCurrentAccount(input: { token: string; confirmation: string }): V1AccountOperationResult {
    const auth = requireReauth(input.token)
    if (!auth.ok) return { status: 'failed', reason: auth.reason }
    const account = currentAccount.value
    if (!account) return { status: 'failed', reason: '未登录' }
    if (input.confirmation.trim() !== '注销账户') {
      return { status: 'failed', reason: '请输入“注销账户”以确认' }
    }
    purgeAccountStorage(account.id)
    currentAccount.value = null
    currentSession.value = null
    reauth.value = null
    markDevFixtureOptout()
    return { status: 'success', reason: '账户及该账户业务/偏好数据已清理' }
  }

  function sessionExpiredForTests(): void {
    const current = currentSession.value
    if (!current) return
    writeSessions(
      readSessions().map((session) => (session.id === current.id ? { ...session, expiresAt: new Date(Date.now() - 1000).toISOString() } : session)),
    )
    currentSession.value = { ...current, expiresAt: new Date(Date.now() - 1000).toISOString() }
  }

  function resetVerificationForTests(): void {
    resetVerificationRateLimitForTests()
    lastVerification.value = null
  }

  function clearSessionNotice(): void {
    sessionNotice.value = ''
  }

  function ticketStillAvailable(ticketId: string): boolean {
    return Boolean(ticketId)
  }

  function availableAccountsForBinding(): Array<Pick<V1Account, 'id' | 'nickname'>> {
    return accounts.value.map((account) => ({ id: account.id, nickname: account.nickname }))
  }

  function maskIdentifier(identifier: string): string {
    if (identifier.includes('@')) {
      const [name, domain] = identifier.split('@')
      return `${name.slice(0, 2)}***@${domain}`
    }
    return identifier.length > 7 ? `${identifier.slice(0, 3)}****${identifier.slice(-4)}` : identifier
  }

  return {
    accounts,
    sessions,
    currentAccount,
    currentSession,
    initialized,
    channels,
    canUnbind,
    reauthValid,
    sessionNotice,
    lastVerification,
    isAuthenticated,
    accountSessions,
    initialize,
    ...(import.meta.env.DEV ? { useFixtureForTests } : {}),
    refresh,
    ensureSessionAlive,
    requestVerification,
    requestSensitiveVerification,
    reauthenticateWithPassword,
    reauthenticateWithChannel,
    loginWithCode,
    loginWithPassword,
    simulateWechatLogin,
    wechatDemoIdentifier,
    registerWithVerifiedChannel,
    bindUnboundToExisting,
    bindUnboundToExistingWithChannel,
    targetChannelsForBinding,
    updateProfile,
    bindChannel,
    unbindChannel,
    changePassword,
    setPassword,
    resetPassword,
    revokeSession,
    revokeOtherSessions,
    logout,
    deleteCurrentAccount,
    sessionExpiredForTests,
    resetVerificationForTests,
    clearSessionNotice,
    requireReauth,
    ticketStillAvailable,
    availableAccountsForBinding,
    maskIdentifier,
    touchCurrentSession,
    getCurrentSessionId,
    devFixtureOptedOut,
    accountIsSeeded: () => accountIsSeeded(),
    currentAccountSessions: () => sessionsForAccount(readSessions(), currentAccount.value?.id),
  }
})
