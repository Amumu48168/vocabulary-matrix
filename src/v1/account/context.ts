const ACTIVE_ACCOUNT_KEY = 'vm-v1-active-account-v1'
const SEED_PREFIX = 'vm-v1-account-seeded-v1:'

function safeStorage(): Storage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

export function getActiveAccountId(): string {
  try {
    return safeStorage()?.getItem(ACTIVE_ACCOUNT_KEY) ?? ''
  } catch {
    return ''
  }
}

export function setActiveAccountId(accountId: string | null): void {
  try {
    if (accountId) safeStorage()?.setItem(ACTIVE_ACCOUNT_KEY, accountId)
    else safeStorage()?.removeItem(ACTIVE_ACCOUNT_KEY)
  } catch {
    // 存储不可用时仅当前内存会话有效。
  }
}

/** 业务数据按账户命名空间隔离；设备偏好、V0.9 状态不使用该前缀。 */
export function accountStorageKey(base: string, accountId = getActiveAccountId()): string {
  return `${base}::${accountId || 'guest'}`
}

export function accountIsSeeded(accountId = getActiveAccountId()): boolean {
  if (!accountId) return false
  try {
    return safeStorage()?.getItem(`${SEED_PREFIX}${accountId}`) === '1'
  } catch {
    return false
  }
}

export function setAccountSeeded(accountId: string, seeded: boolean): void {
  try {
    safeStorage()?.setItem(`${SEED_PREFIX}${accountId}`, seeded ? '1' : '0')
  } catch {
    // ignore
  }
}

export function clearAccountScopedStorage(accountId: string): void {
  try {
    const storage = safeStorage()
    if (!storage) return
    const suffix = `::${accountId}`
    const keys: string[] = []
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index)
      if (key && (key.endsWith(suffix) || key === `${SEED_PREFIX}${accountId}`)) keys.push(key)
    }
    for (const key of keys) storage.removeItem(key)
  } catch {
    // ignore
  }
}

export function accountScopedStorageKeys(): string[] {
  const accountId = getActiveAccountId()
  if (!accountId) return []
  const keys: string[] = []
  try {
    const storage = safeStorage()
    if (!storage) return []
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index)
      if (key?.endsWith(`::${accountId}`)) keys.push(key)
    }
  } catch {
    return []
  }
  return keys
}
