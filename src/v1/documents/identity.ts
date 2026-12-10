/** 浏览器实际输入字节/文本的内容身份。原型不保存大型 PDF 原件。 */
export async function hashBytes(buffer: ArrayBuffer): Promise<string> {
  const cryptoApi = globalThis.crypto as Crypto | undefined
  if (cryptoApi?.subtle) {
    const digest = await cryptoApi.subtle.digest('SHA-256', buffer)
    return `sha256:${[...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')}`
  }
  // 无 SubtleCrypto 时使用确定性内容 FNV 回退；仍不含文件名/大小。
  let hash = 2166136261
  for (const byte of new Uint8Array(buffer)) {
    hash ^= byte
    hash = Math.imul(hash, 16777619)
  }
  return `fnv:${(hash >>> 0).toString(16).padStart(8, '0')}:${buffer.byteLength}`
}

export async function hashText(text: string): Promise<string> {
  return hashBytes(new TextEncoder().encode(text).buffer)
}
