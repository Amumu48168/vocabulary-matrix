let fallbackCounter = 0

/**
 * 同步可用的高熵 ID；现代浏览器优先 crypto.randomUUID，
 * 同一毫秒内连续新建也不会碰撞。
 */
export function makeUniqueId(prefix: string): string {
  const cryptoApi = globalThis.crypto as Crypto | undefined
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') {
    return `${prefix}-${cryptoApi.randomUUID()}`
  }
  fallbackCounter += 1
  const random = Math.random().toString(36).slice(2, 10)
  return `${prefix}-${Date.now().toString(36)}-${fallbackCounter.toString(36)}-${random}`
}
