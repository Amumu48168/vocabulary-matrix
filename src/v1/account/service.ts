import { makeUniqueId } from '@/v1/utils/id'
import { hashText } from '@/v1/documents/identity'
import { clearAccountScopedStorage, getActiveAccountId, setAccountSeeded, setActiveAccountId } from './context'
import type {
  V1Account,
  V1AccountChannel,
  V1AccountSession,
  V1AuthChannelType,
  V1SecurityNotification,
  V1VerificationRequest,
} from './types'

const ACCOUNT_KEY = 'vm-v1-account-registry-v1'
const SESSION_KEY = 'vm-v1-account-sessions-v1'
const CURRENT_SESSION_KEY = 'vm-v1-current-session-v1'
const FIXTURE_OPTOUT_KEY = 'vm-v1-dev-fixture-optout-v1'
const ACCOUNT_VERSION = 1
const SESSION_VERSION = 1
export const MOCK_VERIFICATION_CODE = '246810'
const SESSION_DAYS_DEFAULT = 7
const SESSION_DAYS_REMEMBER = 30

interface AccountDisk {
  version: number
  accounts: V1Account[]
}

interface SessionDisk {
  version: number
  sessions: V1AccountSession[]
}

const verificationRequests = new Map<string, V1VerificationRequest>()
const lastVerificationAt = new Map<string, number>()

function storage(): Storage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

function readJson<T>(key: string): T | null {
  try {
    const raw = storage()?.getItem(key)
    if (!raw) return null
    return JSON.parse(raw) as T
  } catch {
    return null
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    storage()?.setItem(key, JSON.stringify(value))
  } catch {
    // 原型存储不可用时仅当前会话有效。
  }
}

export function readAccounts(): V1Account[] {
  const disk = readJson<AccountDisk>(ACCOUNT_KEY)
  return disk && disk.version === ACCOUNT_VERSION && Array.isArray(disk.accounts) ? disk.accounts : []
}

export function writeAccounts(accounts: V1Account[]): void {
  writeJson(ACCOUNT_KEY, { version: ACCOUNT_VERSION, accounts } satisfies AccountDisk)
}

export function getAccount(accountId: string): V1Account | undefined {
  return readAccounts().find((account) => account.id === accountId)
}

export function findAccountByChannel(type: V1AuthChannelType, identifier: string): V1Account | undefined {
  const normalized = identifier.trim().toLowerCase()
  return readAccounts().find((account) =>
    account.channels.some((channel) => channel.type === type && channel.identifier.toLowerCase() === normalized),
  )
}

export function readSessions(): V1AccountSession[] {
  const disk = readJson<SessionDisk>(SESSION_KEY)
  return disk && disk.version === SESSION_VERSION && Array.isArray(disk.sessions) ? disk.sessions : []
}

export function writeSessions(sessions: V1AccountSession[]): void {
  writeJson(SESSION_KEY, { version: SESSION_VERSION, sessions } satisfies SessionDisk)
}

export function getCurrentSessionId(): string {
  try {
    return storage()?.getItem(CURRENT_SESSION_KEY) ?? ''
  } catch {
    return ''
  }
}

export function setCurrentSessionId(sessionId: string | null): void {
  try {
    if (sessionId) storage()?.setItem(CURRENT_SESSION_KEY, sessionId)
    else storage()?.removeItem(CURRENT_SESSION_KEY)
  } catch {
    // ignore
  }
}

export function deviceInfo(): V1AccountSession['device'] {
  const mobile = typeof navigator !== 'undefined' && /Mobi|Android|iPhone/i.test(navigator.userAgent)
  const browser = typeof navigator !== 'undefined'
    ? /Edg\//.test(navigator.userAgent)
      ? 'Edge'
      : /Chrome\//.test(navigator.userAgent)
        ? 'Chrome'
        : /Safari\//.test(navigator.userAgent)
          ? 'Safari'
          : '浏览器'
    : '浏览器'
  return { label: `${browser} · ${mobile ? '移动设备' : '桌面设备'}`, browser, type: mobile ? 'mobile' : 'desktop' }
}

export function createSession(accountId: string, remember: boolean): V1AccountSession {
  const now = Date.now()
  const days = remember ? SESSION_DAYS_REMEMBER : SESSION_DAYS_DEFAULT
  const session: V1AccountSession = {
    id: makeUniqueId('v1-session'),
    accountId,
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + days * 24 * 60 * 60 * 1000).toISOString(),
    remember,
    device: deviceInfo(),
    lastActiveAt: new Date(now).toISOString(),
  }
  writeSessions([...readSessions(), session])
  setCurrentSessionId(session.id)
  setActiveAccountId(accountId)
  return session
}

export type PeekSessionResult =
  | { status: 'valid'; session: V1AccountSession; account: V1Account }
  | { status: 'none' }
  | { status: 'expired'; accountId: string }
  | { status: 'revoked'; accountId: string }

export function peekSession(): PeekSessionResult {
  const sessionId = getCurrentSessionId()
  if (!sessionId) return { status: 'none' }
  const session = readSessions().find((item) => item.id === sessionId)
  if (!session) return { status: 'none' }
  const account = getAccount(session.accountId)
  if (!account) return { status: 'revoked', accountId: session.accountId }
  if (new Date(session.expiresAt).getTime() <= Date.now()) return { status: 'expired', accountId: session.accountId }
  return { status: 'valid', session, account }
}

/** Frontend mock write fence; never a substitute for server authorization. */
export function canWriteAccountScope(accountId: string): boolean {
  if (!accountId || getActiveAccountId() !== accountId) return false
  const session = peekSession()
  return session.status === 'valid' && session.account.id === accountId
}

export function touchCurrentSession(): void {
  const sessionId = getCurrentSessionId()
  if (!sessionId) return
  const sessions = readSessions()
  const session = sessions.find((item) => item.id === sessionId)
  if (!session) return
  session.lastActiveAt = new Date().toISOString()
  writeSessions(sessions)
}

export function clearCurrentSession(): void {
  const sessionId = getCurrentSessionId()
  if (sessionId) {
    writeSessions(readSessions().filter((item) => item.id !== sessionId))
  }
  setCurrentSessionId(null)
  setActiveAccountId(null)
}

export function markDevFixtureOptout(): void {
  try {
    sessionStorage.setItem(FIXTURE_OPTOUT_KEY, '1')
  } catch {
    // ignore
  }
}

export function clearDevFixtureOptout(): void {
  try {
    sessionStorage.removeItem(FIXTURE_OPTOUT_KEY)
  } catch {
    // ignore
  }
}

export function devFixtureOptedOut(): boolean {
  try {
    return sessionStorage.getItem(FIXTURE_OPTOUT_KEY) === '1'
  } catch {
    return false
  }
}

function createFixtureAccount(): V1Account {
  const account: V1Account = {
    id: 'v1-user-fixture',
    nickname: '测试账户',
    avatarDataUrl: null,
    createdAt: '2026-12-10T00:00:00.000Z',
    channels: [
      { type: 'phone', identifier: '13800000000', verifiedAt: '2026-12-10T00:00:00.000Z' },
      { type: 'email', identifier: 'fixture@example.test', verifiedAt: '2026-12-10T00:00:00.000Z' },
      { type: 'wechat', identifier: 'wx_fixture_demo', verifiedAt: '2026-12-10T00:00:00.000Z' },
    ],
    passwordHash: null,
    notifications: [],
  }
  writeAccounts([...readAccounts().filter((item) => item.id !== account.id), account])
  setAccountSeeded(account.id, true)
  return account
}

/**
 * 仅开发环境用于让 D1–D5 既有回归显式获得合成测试账户会话。
 * 生产构建不安装测试桥，也不会调用此函数。用户主动退出后当前标签页不再自动恢复测试账户。
 */
export function activateDevFixtureAccount(): V1Account {
  if (!import.meta.env.DEV) throw new Error('Development fixture is disabled')
  clearDevFixtureOptout()
  const fixture = readAccounts().find((account) => account.id === 'v1-user-fixture') ?? createFixtureAccount()
  setAccountSeeded(fixture.id, true)
  createSession(fixture.id, false)
  return fixture
}

export function ensureDevFixtureSession(): void {
  if (!import.meta.env.DEV) return
  if (devFixtureOptedOut()) return
  const peek = peekSession()
  if (peek.status === 'valid') {
    setActiveAccountId(peek.account.id)
    if (peek.account.id === 'v1-user-fixture') setAccountSeeded(peek.account.id, true)
    return
  }
  const fixture = readAccounts().find((account) => account.id === 'v1-user-fixture') ?? createFixtureAccount()
  setAccountSeeded(fixture.id, true)
  createSession(fixture.id, false)
}

export function validChannelIdentifier(type: V1AuthChannelType, identifier: string): boolean {
  const value = identifier.trim()
  if (type === 'phone') return /^1\d{10}$/.test(value)
  if (type === 'email') return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value)
  return /^[A-Za-z0-9_-]{3,64}$/.test(value)
}

export function normalizeNickname(value: string): string {
  return value.trim()
}

export function validNickname(value: string): boolean {
  const normalized = normalizeNickname(value)
  return normalized.length >= 2 && normalized.length <= 20 && /^[\u4e00-\u9fa5A-Za-z0-9_]+$/.test(normalized)
}

export function createEmptyAccount(input: {
  nickname: string
  channel: V1AccountChannel
}): V1Account {
  const account: V1Account = {
    id: makeUniqueId('v1-user'),
    nickname: normalizeNickname(input.nickname),
    avatarDataUrl: null,
    createdAt: new Date().toISOString(),
    channels: [input.channel],
    passwordHash: null,
    notifications: [],
  }
  writeAccounts([...readAccounts(), account])
  setAccountSeeded(account.id, false)
  return account
}

export function updateAccount(accountId: string, patch: Partial<V1Account>): V1Account | undefined {
  const accounts = readAccounts()
  const index = accounts.findIndex((account) => account.id === accountId)
  if (index < 0) return undefined
  accounts[index] = { ...accounts[index], ...patch, id: accountId }
  writeAccounts(accounts)
  return accounts[index]
}

export function appendNotification(accountId: string, notification: Omit<V1SecurityNotification, 'id' | 'createdAt' | 'simulated'>): void {
  const account = getAccount(accountId)
  if (!account) return
  const next: V1SecurityNotification = {
    ...notification,
    id: makeUniqueId('v1-security'),
    createdAt: new Date().toISOString(),
    simulated: true,
  }
  updateAccount(accountId, { notifications: [next, ...account.notifications].slice(0, 30) })
}

export async function hashPassword(accountId: string, password: string): Promise<string> {
  return hashText(`vm-sim-password|${accountId}|${password}`)
}

export function sessionsForAccount(sessions: V1AccountSession[], accountId?: string): V1AccountSession[] {
  if (!accountId) return []
  return sessions
    .filter((session) => session.accountId === accountId)
    .sort((a, b) => new Date(b.lastActiveAt).getTime() - new Date(a.lastActiveAt).getTime())
}

export function createVerificationRequest(
  type: V1AuthChannelType,
  identifier: string,
  purpose: V1VerificationRequest['purpose'],
): { status: 'success'; request: V1VerificationRequest } | { status: 'rate-limited'; reason: string } {
  const key = `${purpose}:${type}:${identifier.trim().toLowerCase()}`
  const now = Date.now()
  const previous = lastVerificationAt.get(key) ?? 0
  if (now - previous < 60_000) {
    return { status: 'rate-limited', reason: '模拟验证码发送过于频繁，请稍后再试' }
  }
  lastVerificationAt.set(key, now)
  const request: V1VerificationRequest = {
    id: makeUniqueId('v1-verify'),
    type,
    identifier: identifier.trim(),
    purpose,
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + 5 * 60 * 1000).toISOString(),
    attempts: 0,
    consumed: false,
  }
  verificationRequests.set(request.id, request)
  return { status: 'success', request }
}

export function checkVerificationCode(
  requestId: string,
  code: string,
): { status: 'success'; request: V1VerificationRequest } | { status: 'failed'; reason: string } {
  const request = verificationRequests.get(requestId)
  if (!request) return { status: 'failed', reason: '模拟验证码已失效，请重新获取' }
  if (request.consumed) return { status: 'failed', reason: '该验证请求已使用' }
  if (new Date(request.expiresAt).getTime() <= Date.now()) return { status: 'failed', reason: '模拟验证码已过期' }
  if (request.attempts >= 5) return { status: 'failed', reason: '模拟验证码尝试次数过多' }
  if (code.trim() !== MOCK_VERIFICATION_CODE) {
    request.attempts += 1
    return { status: 'failed', reason: `模拟验证码错误（测试夹具 ${MOCK_VERIFICATION_CODE}）` }
  }
  return { status: 'success', request }
}

export function consumeVerificationRequest(requestId: string): void {
  const request = verificationRequests.get(requestId)
  if (request) request.consumed = true
}

/** 注销时清理账户业务/历史/偏好/临时数据，其他账户和 V0.9 不受影响。 */
export function purgeAccountStorage(accountId: string): void {
  setActiveAccountId(null)
  clearAccountScopedStorage(accountId)
  clearCurrentSession()
  writeSessions(readSessions().filter((session) => session.accountId !== accountId))
  writeAccounts(readAccounts().filter((account) => account.id !== accountId))
}

export function removeAccountSessions(accountId: string): void {
  writeSessions(readSessions().filter((session) => session.accountId !== accountId))
  setCurrentSessionId(null)
  setActiveAccountId(null)
}

export function resetVerificationRateLimitForTests(): void {
  lastVerificationAt.clear()
  verificationRequests.clear()
}

export function activeAccountDataSummary(): { activeAccountId: string; seeded: boolean; scopedKeys: string[] } {
  const accountId = getActiveAccountId()
  const keys: string[] = []
  try {
    const store = storage()
    if (store) {
      for (let index = 0; index < store.length; index += 1) {
        const key = store.key(index)
        if (key?.endsWith(`::${accountId}`)) keys.push(key)
      }
    }
  } catch {
    // ignore
  }
  return { activeAccountId: accountId, seeded: false, scopedKeys: keys }
}
