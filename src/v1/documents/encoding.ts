export interface V1DecodedText {
  text: string
  encoding: string
  note: string
  simulated: boolean
  ok: boolean
}

function normalizeLabel(label: string): string {
  const value = label.toLowerCase()
  if (['utf-8', 'utf8'].includes(value)) return 'utf-8'
  if (['utf-16le', 'utf16le', 'utf-16'].includes(value)) return 'utf-16le'
  if (['utf-16be', 'utf16be'].includes(value)) return 'utf-16be'
  if (['gbk', 'gb18030'].includes(value)) return value
  return value
}

export function bytesToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  let binary = ''
  const chunk = 0x8000
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk))
  }
  return btoa(binary)
}

export function base64ToBuffer(value: string): ArrayBuffer {
  const binary = atob(value)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index)
  return bytes.buffer
}

export function detectAndDecodeText(buffer: ArrayBuffer, fileName = ''): V1DecodedText {
  const bytes = new Uint8Array(buffer)
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return {
      text: new TextDecoder('utf-8').decode(bytes.subarray(3)),
      encoding: 'UTF-8 BOM',
      note: '检测到 UTF-8 BOM',
      simulated: false,
      ok: true,
    }
  }
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return {
      text: new TextDecoder('utf-16le').decode(bytes.subarray(2)),
      encoding: 'UTF-16 LE BOM',
      note: '检测到 UTF-16 LE BOM',
      simulated: false,
      ok: true,
    }
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return {
      text: new TextDecoder('utf-16be').decode(bytes.subarray(2)),
      encoding: 'UTF-16 BE BOM',
      note: '检测到 UTF-16 BE BOM',
      simulated: false,
      ok: true,
    }
  }
  const lower = fileName.toLowerCase()
  if (lower.includes('utf16')) {
    return {
      text: new TextDecoder('utf-16le').decode(bytes),
      encoding: 'UTF-16 LE',
      note: '按文件名夹具模拟识别 UTF-16 LE',
      simulated: true,
      ok: true,
    }
  }
  if (lower.includes('gb18030')) {
    return {
      text: new TextDecoder('gb18030').decode(bytes),
      encoding: 'GB18030',
      note: '按文件名夹具模拟识别 GB18030',
      simulated: true,
      ok: true,
    }
  }
  if (lower.includes('gbk')) {
    return {
      text: new TextDecoder('gbk').decode(bytes),
      encoding: 'GBK',
      note: '按文件名夹具模拟识别 GBK',
      simulated: true,
      ok: true,
    }
  }
  try {
    return {
      text: new TextDecoder('utf-8', { fatal: true }).decode(bytes),
      encoding: 'UTF-8',
      note: '按 UTF-8 解码',
      simulated: false,
      ok: true,
    }
  } catch {
    // 浏览器可解码 GB18030；这里明确标记为启发式模拟，不声称已完成真实编码识别。
    try {
      return {
        text: new TextDecoder('gb18030').decode(bytes),
        encoding: 'GB18030',
        note: '非 UTF-8；按 GB18030 启发式模拟识别，可手动改编码',
        simulated: true,
        ok: true,
      }
    } catch {
      return { text: '', encoding: '未知', note: '编码识别失败，请手动选择编码', simulated: true, ok: false }
    }
  }
}

export function decodeWithEncoding(buffer: ArrayBuffer, encoding: string): V1DecodedText {
  const label = normalizeLabel(encoding)
  try {
    return {
      text: new TextDecoder(label).decode(buffer),
      encoding: encoding.toUpperCase(),
      note: `手动选择 ${encoding.toUpperCase()} 重新解析；原始字节不变`,
      simulated: true,
      ok: true,
    }
  } catch {
    return {
      text: '',
      encoding: encoding.toUpperCase(),
      note: `浏览器不支持编码 ${encoding}`,
      simulated: true,
      ok: false,
    }
  }
}
